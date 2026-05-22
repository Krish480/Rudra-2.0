import { NextResponse } from "next/server";
import { ElevenLabsClient } from "elevenlabs";
import { verifyToken } from "@/lib/auth";

const client = new ElevenLabsClient({
    apiKey: process.env.ELEVENLABS_API_KEY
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

        const response = await fetch(
            "https://api.elevenlabs.io/v1/text-to-speech/CwhRBWXzGAHq8TQ4Fs17",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "xi-api-key": process.env.ELEVENLABS_API_KEY
                },
                body: JSON.stringify({
                    text: text,
                    model_id: "eleven_monolingual_v1"
                })
            }
        );

        if (!response.ok) {
            console.error("ElevenLabs API Response status:", response.status);
            throw new Error("Failed to generate speech from ElevenLabs service.");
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