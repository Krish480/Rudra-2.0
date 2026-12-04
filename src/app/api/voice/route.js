import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@backend/middleware/auth";
import { parseJsonBody, validateString } from "@backend/middleware/validation";
import { createRateLimiter, rateLimitResponse } from "@backend/middleware/rate-limit";
import { logger } from "@backend/utils/logger";
import { generateSpeech, TTSError } from "@backend/services/tts/ttsProvider";
import { validateTtsProvider, validateTtsVoice } from "@backend/config/allowlists";

// Rate limiter: 30 voice generation/preview requests per authenticated user per 15 minutes.
const voiceLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 30 });

export async function POST(req) {
  const requestId = logger.generateRequestId();

  try {
    const auth = requireAuthenticatedUser(req, { sameOrigin: true });
    if (auth.errorResponse) return auth.errorResponse;

    const { data, errorResponse } = await parseJsonBody(req);
    if (errorResponse) return errorResponse;

    const text = validateString(data.text, { minLength: 1, maxLength: 2000 });
    if (!text) {
      return NextResponse.json(
        { message: "Valid text (max 2000 characters) is required for voice generation" },
        { status: 400 }
      );
    }

    const providerCheck = validateTtsProvider(data.provider);
    if (!providerCheck.valid) {
      return NextResponse.json({ message: "Invalid TTS provider selected" }, { status: 400 });
    }

    const voiceCheck = validateTtsVoice(data.voiceId);
    if (!voiceCheck.valid) {
      return NextResponse.json({ message: "Invalid voice ID selected" }, { status: 400 });
    }

    const limit = voiceLimiter.check(`voice:${auth.userId}`);
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterMs);
    }

    const result = await generateSpeech({
      text,
      provider: providerCheck.provider,
      voiceId: voiceCheck.voiceId || undefined,
    });

    return new Response(result.audioBuffer, {
      headers: {
        "Content-Type": result.contentType,
      },
    });
  } catch (error) {
    if (error instanceof TTSError) {
      logger.error("TTS Provider Error", {
        requestId,
        route: "/api/voice",
        provider: error.provider,
        code: error.code,
        status: error.status,
        retryable: error.retryable,
        fallbackEligible: error.fallbackEligible,
        error: error.message,
      });

      const clientStatus = (error.status === 401 || error.status === 403)
        ? 500
        : (error.status && error.status >= 500) || error.code === "network_error" || error.code === "timeout"
        ? 502
        : 400;

      const clientMessage = (error.code === "network_error" || error.code === "timeout" || (error.status && error.status >= 500))
        ? "Voice generation service is currently unavailable. Please try again later."
        : `Voice generation service failed (Status ${error.status || 500}). Please try again later.`;

      return NextResponse.json({ message: clientMessage }, { status: clientStatus });
    }

    logger.error("Voice Generation Error", { requestId, route: "/api/voice", error: error.message || error.code });
    return NextResponse.json({ message: "Failed to process voice request. Please try again later." }, { status: 500 });
  }
}
