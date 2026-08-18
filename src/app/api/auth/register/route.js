import { NextResponse } from "next/server";
import pool from "@/lib/db";
import bcrypt from "bcryptjs";
import { parseJsonBody, validateString, validateSameOrigin } from "@/lib/validation";

export async function POST(req) {
  try {
    if (!validateSameOrigin(req)) {
      return NextResponse.json(
        { message: "Cross-origin request forbidden" },
        { status: 403 }
      );
    }

    const { data, errorResponse } = await parseJsonBody(req);
    if (errorResponse) return errorResponse;

    const username = validateString(data.username, { minLength: 3, maxLength: 255 });
    const password = typeof data.password === "string" ? data.password : null;

    if (!username || !password) {
      return NextResponse.json(
        { message: "All fields are required" },
        { status: 400 }
      );
    }

    if (password.length < 6 || password.length > 1024) {
      return NextResponse.json(
        { message: "Password must be between 6 and 1024 characters long" },
        { status: 400 }
      );
    }

    const [existingUser] = await pool.query(
      "SELECT id FROM users WHERE username = ?",
      [username]
    );

    if (existingUser.length > 0) {
      return NextResponse.json(
        { message: "Username already exists" },
        { status: 409 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const [result] = await pool.query(
      "INSERT INTO users (username, password) VALUES (?, ?)",
      [username, hashedPassword]
    );

    return NextResponse.json(
      {
        message: "User registered successfully",
        userId: result.insertId
      },
      { status: 201 }
    );

  } catch (error) {
    console.error("Register API Error:", error);
    return NextResponse.json(
      { message: "An unexpected server error occurred." },
      { status: 500 }
    );
  }
}