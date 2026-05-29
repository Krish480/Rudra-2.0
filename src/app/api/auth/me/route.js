import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { verifyToken } from "@/lib/auth";

export async function GET(req) {
    try {
        const authHeader = req.headers.get("authorization");
        if (!authHeader) {
            return NextResponse.json({ message: "No token provided" }, { status: 401 });
        }

        const tokenParts = authHeader.split(" ");
        if (tokenParts.length !== 2 || tokenParts[0].toLowerCase() !== "bearer") {
            return NextResponse.json({ message: "Malformed authorization header" }, { status: 401 });
        }

        const token = tokenParts[1];
        const decoded = verifyToken(token);
        if (!decoded) {
            return NextResponse.json({ message: "Invalid or expired token" }, { status: 401 });
        }

        // Fetch user basic info
        const [users] = await pool.query(
            "SELECT id, username, created_at FROM users WHERE id = ?",
            [decoded.id]
        );

        if (users.length === 0) {
            return NextResponse.json({ message: "User not found" }, { status: 404 });
        }

        const user = users[0];

        // Fetch count of total conversations
        const [convCount] = await pool.query(
            "SELECT COUNT(*) as total FROM conversations WHERE user_id = ?",
            [decoded.id]
        );

        return NextResponse.json({
            id: user.id,
            username: user.username,
            email: `${user.username.toLowerCase()}@rudra.ai`,
            joinedAt: user.created_at,
            totalConversations: convCount[0].total
        });

    } catch (error) {
        console.error("Auth Me API Error:", error);
        return NextResponse.json({ message: "An unexpected server error occurred." }, { status: 500 });
    }
}
