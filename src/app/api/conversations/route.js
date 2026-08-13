import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { authenticateRequest } from "@/lib/auth";
import { validatePositiveInt } from "@/lib/validation";

// Create a new conversation for the authenticated user
export async function POST(req) {
    try {
        const auth = authenticateRequest(req);
        if (auth.error) {
            return NextResponse.json({ message: auth.error }, { status: auth.status });
        }
        const decoded = auth.decoded;

        const userId = validatePositiveInt(decoded.id);
        if (!userId) {
            return NextResponse.json({ message: "Invalid user token identity" }, { status: 401 });
        }

        const [result] = await pool.query(
            "INSERT INTO conversations (user_id, title) VALUES (?, ?)",
            [userId, "New Chat"]
        );

        return NextResponse.json({
            conversationId: result.insertId
        });

    } catch (error) {
        console.error("Create Conversation API Error:", error);
        return NextResponse.json({ message: "Failed to create conversation" }, { status: 500 });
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

        const userId = validatePositiveInt(decoded.id);
        if (!userId) {
            return NextResponse.json({ message: "Invalid user token identity" }, { status: 401 });
        }

        const [rows] = await pool.query(
            "SELECT id, title, created_at FROM conversations WHERE user_id = ? ORDER BY created_at DESC",
            [userId]
        );

        return NextResponse.json(rows);

    } catch (error) {
        console.error("Get Conversations API Error:", error);
        return NextResponse.json({ message: "Failed to fetch conversations" }, { status: 500 });
    }
}