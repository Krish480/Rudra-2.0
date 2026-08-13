import { NextResponse } from "next/server";
import { ElevenLabsClient } from "elevenlabs";
import { verifyToken } from "@/lib/auth";
import config from "@/lib/config";

const client = new ElevenLabsClient({
    apiKey: config.elevenLabs.apiKey
});

export async function POST(req) {
    try {
        const authHeader = req.headers.get("authorization");

        if (!authHeader) {
            return NextResponse.json({ message: "No token provided" }, { status: 401 });
        }

        const token = authHeader.split(" ")[1];
        const decoded = verifyToken(token);

        if (!decoded) {
            return NextResponse.json({ message: "Invalid token" }, { status: 401 });
        }

        const { text } = await req.json();

        if (!text) {
            return NextResponse.json({ message: "Text required for voice generation" }, { status: 400 });
        }

        // Retrieve available voices dynamically to bypass voice-library/premade deprecations and account restrictions!
        const voicesResponse = await fetch("https://api.elevenlabs.io/v1/voices", {
            headers: {
                "xi-api-key": config.elevenLabs.apiKey
            }
        });

        let voiceId = "21m00Tcm4TlvDq8ikWAM"; // Fallback default ID

        if (voicesResponse.ok) {
            const voicesData = await voicesResponse.json();
            if (voicesData.voices && voicesData.voices.length > 0) {
                // Dynamically pick the first voice authorized and active on this API key!
                voiceId = voicesData.voices[0].voice_id;
                console.log(`Using dynamically retrieved voice ID: ${voiceId} (${voicesData.voices[0].name})`);
            }
        }

        const response = await fetch(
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
                })
            }
        );

        if (!response.ok) {
            const errorDetails = await response.json().catch(() => ({}));
            console.error("ElevenLabs API Response Error details:", errorDetails);
            const errMsg = errorDetails?.detail?.message || `ElevenLabs API error (Status: ${response.status}).`;
            throw new Error(errMsg);
        }

        const audioBuffer = await response.arrayBuffer();

        return new Response(audioBuffer, {
            headers: {
                "Content-Type": "audio/mpeg"
            }
        });

    } catch (error) {
        console.error("Voice Generation Error:", error);
        return NextResponse.json({ message: error.message || "Voice service error." }, { status: 500 });
    }
}