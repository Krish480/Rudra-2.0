import { NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import config from "@/lib/config";
import { parseJsonBody, validateString, validatePositiveInt, validateSameOrigin } from "@/lib/validation";
import { createRateLimiter, rateLimitResponse } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

// Rate limiter: 10 voice generation requests per authenticated user per 15 minutes.
// TTS is expensive (ElevenLabs quota + CPU for audio buffering).
const voiceLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 10 });

export async function POST(req) {
    const requestId = logger.generateRequestId();

    try {
        if (!validateSameOrigin(req)) {
            return NextResponse.json({ message: "Cross-origin request forbidden" }, { status: 403 });
        }
        const auth = authenticateRequest(req);
        if (auth.error) {
            return NextResponse.json({ message: auth.error }, { status: auth.status });
        }
        const decoded = auth.decoded;

        const userId = validatePositiveInt(decoded.id);
        if (!userId) {
            return NextResponse.json({ message: "Invalid user token identity" }, { status: 401 });
        }

        const { data, errorResponse } = await parseJsonBody(req);
        if (errorResponse) return errorResponse;

        const text = validateString(data.text, { minLength: 1, maxLength: 2000 });
        if (!text) {
            return NextResponse.json({ message: "Valid text (max 2000 characters) is required for voice generation" }, { status: 400 });
        }

        // Rate-limit check (after auth + validation, before external API calls)
        const limit = voiceLimiter.check(`voice:${userId}`);
        if (!limit.allowed) {
            return rateLimitResponse(limit.retryAfterMs);
        }

        // Retrieve available voices dynamically to bypass voice-library/premade deprecations and account restrictions
        const voicesController = new AbortController();
        const voicesTimeout = setTimeout(() => voicesController.abort(), 5000);

        let voiceId = "21m00Tcm4TlvDq8ikWAM"; // Fallback default ID

        try {
            const voicesResponse = await fetch("https://api.elevenlabs.io/v1/voices", {
                headers: {
                    "xi-api-key": config.elevenLabs.apiKey
                },
                signal: voicesController.signal
            });

            if (voicesResponse.ok) {
                const voicesData = await voicesResponse.json();
                if (voicesData.voices && voicesData.voices.length > 0) {
                    voiceId = voicesData.voices[0].voice_id;
                }
            }
        } catch {
            // Voice list fetch failed or timed out — continue with fallback voiceId
        } finally {
            clearTimeout(voicesTimeout);
        }

        // TTS API call with timeout
        const ttsController = new AbortController();
        const ttsTimeout = setTimeout(() => ttsController.abort(), 15000);

        let response;
        try {
            response = await fetch(
                `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "xi-api-key": config.elevenLabs.apiKey
                    },
                    body: JSON.stringify({
                        text: text,
                        model_id: "eleven_multilingual_v2"
                    }),
                    signal: ttsController.signal
                }
            );
        } catch {
            return NextResponse.json(
                { message: "Voice generation service is currently unavailable. Please try again later." },
                { status: 502 }
            );
        } finally {
            clearTimeout(ttsTimeout);
        }

        if (!response.ok) {
            logger.error("ElevenLabs API returned non-OK status", { requestId, route: "/api/voice", status: response.status });
            return NextResponse.json(
                { message: "Voice generation service failed. Please try again later." },
                { status: 502 }
            );
        }

        const audioBuffer = await response.arrayBuffer();

        return new Response(audioBuffer, {
            headers: {
                "Content-Type": "audio/mpeg"
            }
        });

    } catch (error) {
        logger.error("Voice Generation Error", { requestId, route: "/api/voice", error: error.message || error.code });
        return NextResponse.json({ message: "Failed to process voice request. Please try again later." }, { status: 500 });
    }
}