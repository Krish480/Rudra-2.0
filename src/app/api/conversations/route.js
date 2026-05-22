import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { verifyToken } from "@/lib/auth";

// Create a new conversation for the authenticated user
export async function POST(req) {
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