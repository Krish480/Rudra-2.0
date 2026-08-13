import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { authenticateRequest } from "@/lib/auth";

export async function GET(req, { params }) {
    try {
        const auth = authenticateRequest(req);
        if (auth.error) {
            return NextResponse.json({ message: auth.error }, { status: auth.status });
        }
        const decoded = auth.decoded;

        const conversationId = params.id;

        if (!conversationId) {
            return NextResponse.json({ message: "Conversation ID required" }, { status: 400 });
        }

        // Verify conversation ownership
        const [conversations] = await pool.query(
            "SELECT * FROM conversations WHERE id = ? AND user_id = ?",
            [conversationId, decoded.id]
        );

        if (conversations.length === 0) {
            return NextResponse.json({ message: "Conversation not found or unauthorized access" }, { status: 403 });
        }

        const [rows] = await pool.query(
            "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
            [conversationId]
        );

        return NextResponse.json(rows);

    } catch (error) {
        console.error("Fetch Messages Error:", error);
        return NextResponse.json({ message: "An unexpected server error occurred." }, { status: 500 });
    }
}