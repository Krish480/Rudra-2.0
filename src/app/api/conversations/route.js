import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { authenticateRequest } from "@/lib/auth";

// Create a new conversation for the authenticated user
export async function POST(req) {
    try {
        const auth = authenticateRequest(req);
        if (auth.error) {
            return NextResponse.json({ message: auth.error }, { status: auth.status });
        }
        const decoded = auth.decoded;

        const [result] = await pool.query(
            "INSERT INTO conversations (user_id, title) VALUES (?, ?)",
            [decoded.id, "New Chat"]
        );

        return NextResponse.json({
            conversationId: result.insertId
        });

    } catch (error) {
        console.error("Create Conversation Error:", error);
        return NextResponse.json({ message: "Failed to create conversation due to a server error." }, { status: 500 });
    }
}

// Get all conversations for the authenticated user
export async function GET(req) {
    try {
        const auth = authenticateRequest(req);
        if (auth.error) {
            return NextResponse.json({ message: auth.error }, { status: auth.status });
        }
        const decoded = auth.decoded;

        const [rows] = await pool.query(
            "SELECT * FROM conversations WHERE user_id = ? ORDER BY created_at DESC",
            [decoded.id]
        );

        return NextResponse.json(rows);

    } catch (error) {
        console.error("Get Conversations Error:", error);
        return NextResponse.json({ message: "Failed to fetch conversations due to a server error." }, { status: 500 });
    }
}