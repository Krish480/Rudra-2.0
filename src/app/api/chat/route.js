// API route for handling chat messages

import { NextResponse } from "next/server";
import axios from "axios";
import pool from "@/lib/db";
import { verifyToken } from "@/lib/auth";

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

        const { message, conversationId } = await req.json();

        if (!message || !conversationId) {
            return NextResponse.json({ message: "Message and Conversation ID are required" }, { status: 400 });
        }

        // Verify conversation ownership
        const [conversations] = await pool.query(
            "SELECT * FROM conversations WHERE id = ? AND user_id = ?",
            [conversationId, decoded.id]
        );

        if (conversations.length === 0) {
            return NextResponse.json({ message: "Conversation not found or unauthorized access" }, { status: 403 });
        }

        // Save user message
        await pool.query(
            "INSERT INTO messages (user_id, role, content, conversation_id) VALUES (?, ?, ?, ?)",
            [decoded.id, "user", message, conversationId]
        );

        // OpenRouter API Call
        let response;
        try {
            response = await axios.post(
                "https://openrouter.ai/api/v1/chat/completions",
                {
                    model: "openrouter/free",
                    messages: [
                        {
                            role: "system",
                            content:
                                "You are Rudra, a highly helpful and intelligent virtual assistant. Speak clearly and professionally like a human. No emojis. No markdown. Answer like an expert."
                        },
                        { role: "user", content: message }
                    ]
                },
                {
                    headers: {
                        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
                        "Content-Type": "application/json",
                        "HTTP-Referer": "http://localhost:3000",
                        "X-Title": "Rudra 2.0"
                    },
                    timeout: 15000 // 15 seconds timeout
                }
            );
        } catch (apiError) {
            console.error("OpenRouter API Error:", apiError.message);
            return NextResponse.json(
                { message: "Failed to connect to Rudra AI service. Please try again later." },
                { status: 502 }
            );
        }

        if (!response.data || !response.data.choices || response.data.choices.length === 0) {
            return NextResponse.json(
                { message: "No response received from Rudra AI service." },
                { status: 502 }
            );
        }

        const aiReply = response.data.choices[0].message.content;

        // Save AI reply linked with the conversation_id
        await pool.query(
            "INSERT INTO messages (user_id, role, content, conversation_id) VALUES (?, ?, ?, ?)",
            [decoded.id, "assistant", aiReply, conversationId]
        );

        return NextResponse.json({ reply: aiReply });

    } catch (error) {
        console.error("Chat Server Error:", error);
        return NextResponse.json({ message: "An unexpected server error occurred." }, { status: 500 });
    }
}