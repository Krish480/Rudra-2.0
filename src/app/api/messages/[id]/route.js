import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { authenticateRequest } from "@/lib/auth";
import { validatePositiveInt } from "@/lib/validation";
import { logger } from "@/lib/logger";

export async function GET(req, context) {
    const requestId = logger.generateRequestId();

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

        const { id } = await context.params;
        const conversationId = validatePositiveInt(id);
        if (!conversationId) {
            return NextResponse.json({ message: "Invalid conversation ID" }, { status: 400 });
        }

        // Verify conversation ownership
        const [conversations] = await pool.query(
            "SELECT id FROM conversations WHERE id = ? AND user_id = ?",
            [conversationId, userId]
        );

        if (conversations.length === 0) {
            return NextResponse.json({ message: "Conversation not found" }, { status: 404 });
        }

        // Fetch messages for authorized conversation
        const [messages] = await pool.query(
            "SELECT id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
            [conversationId]
        );

        return NextResponse.json(messages);

    } catch (error) {
        logger.error("Get Messages API Error", { requestId, route: "/api/messages", error: error.message || error.code });
        return NextResponse.json({ message: "Failed to fetch messages" }, { status: 500 });
    }
}