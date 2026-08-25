import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { authenticateRequest } from "@/lib/auth";
import { validatePositiveInt } from "@/lib/validation";
import { logger } from "@/lib/logger";

export async function GET(req) {
    const requestId = logger.generateRequestId();

    try {
        const auth = authenticateRequest(req);
        if (auth.error) {
            return NextResponse.json({ message: auth.error }, { status: auth.status || 401 });
        }
        const decoded = auth.decoded;

        const userId = validatePositiveInt(decoded.id);
        if (!userId) {
            return NextResponse.json({ message: "Invalid user token identity" }, { status: 401 });
        }

        // Fetch user basic info
        const [users] = await pool.query(
            "SELECT id, username, created_at FROM users WHERE id = ?",
            [userId]
        );

        if (users.length === 0) {
            return NextResponse.json({ message: "User not found" }, { status: 404 });
        }

        const user = users[0];

        // Fetch count of total conversations
        const [convCount] = await pool.query(
            "SELECT COUNT(*) as total FROM conversations WHERE user_id = ?",
            [userId]
        );

        return NextResponse.json({
            id: user.id,
            username: user.username,
            email: `${user.username.toLowerCase()}@rudra.ai`,
            joinedAt: user.created_at,
            totalConversations: convCount[0].total
        });

    } catch (error) {
        logger.error("Auth Me API Error", { requestId, route: "/api/auth/me", error: error.message || error.code });
        return NextResponse.json({ message: "An unexpected server error occurred." }, { status: 500 });
    }
}
