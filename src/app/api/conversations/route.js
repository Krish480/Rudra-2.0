import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { authenticateRequest } from "@/lib/auth";
import { validatePositiveInt, validateSameOrigin } from "@/lib/validation";
import { logger } from "@/lib/logger";

// Create a new conversation for the authenticated user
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

        const [result] = await pool.query(
            "INSERT INTO conversations (user_id, title) VALUES (?, ?)",
            [userId, "New Chat"]
        );

        return NextResponse.json({
            conversationId: result.insertId
        });

    } catch (error) {
        logger.error("Create Conversation API Error", { requestId, route: "POST /api/conversations", error: error.message || error.code });
        return NextResponse.json({ message: "Failed to create conversation" }, { status: 500 });
    }
}

// Get all conversations for the authenticated user
export async function GET(req) {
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

        const [rows] = await pool.query(
            "SELECT id, title, created_at FROM conversations WHERE user_id = ? ORDER BY created_at DESC",
            [userId]
        );

        return NextResponse.json(rows);

    } catch (error) {
        logger.error("Get Conversations API Error", { requestId, route: "GET /api/conversations", error: error.message || error.code });
        return NextResponse.json({ message: "Failed to fetch conversations" }, { status: 500 });
    }
}