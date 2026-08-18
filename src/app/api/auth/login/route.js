import { NextResponse } from "next/server";
import pool from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import config from "@/lib/config";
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

    const username = validateString(data.username, { minLength: 1, maxLength: 255 });
    const password = typeof data.password === "string" ? data.password : null;

    if (!username || !password || password.length === 0 || password.length > 1024) {
      return NextResponse.json(
        { message: "All fields are required" },
        { status: 400 }
      );
    }

    const [users] = await pool.query(
      "SELECT id, username, password FROM users WHERE username = ?",
      [username]
    );

    if (users.length === 0) {
      return NextResponse.json(
        { message: "Invalid credentials" },
        { status: 401 }
      );
    }

    const user = users[0];

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return NextResponse.json(
        { message: "Invalid credentials" },
        { status: 401 }
      );
    }

    const token = jwt.sign(
      { id: user.id, username: user.username },
      config.jwt.secret,
      { algorithm: "HS256", expiresIn: "7d" }
    );

    const response = NextResponse.json(
      { message: "Login successful" },
      { status: 200 }
    );

    response.cookies.set("rudra_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60, // 604800 seconds = 7 days
    });

    return response;

  } catch (error) {
    console.error("Login API Error:", error);
    return NextResponse.json(
      { message: "An unexpected server error occurred." },
      { status: 500 }
    );
  }
}