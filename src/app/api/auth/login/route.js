import { NextResponse } from "next/server";
import pool from "@/lib/db";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import config from "@/lib/config";
import { parseJsonBody, validateString, validateSameOrigin } from "@/lib/validation";
import { createRateLimiter, rateLimitResponse } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

// Rate limiter: 5 login attempts per username per 15 minutes.
// Keyed by username (not IP) because IP identity is unreliable without
// a trusted proxy boundary, and brute-force attacks target specific accounts.
const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 5 });

// Pre-generated bcrypt hash used to perform a constant-time comparison
// when the username doesn't exist, preventing timing-based enumeration.
const DUMMY_HASH = bcrypt.hashSync("__rudra_dummy_timing_pad__", 10);

export async function POST(req) {
  const requestId = logger.generateRequestId();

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

    // Rate-limit check (after validation, before any expensive work)
    const limit = loginLimiter.check(username.toLowerCase());
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterMs);
    }

    const [users] = await pool.query(
      "SELECT id, username, password FROM users WHERE username = ?",
      [username]
    );

    const user = users.length > 0 ? users[0] : null;

    // Always run bcrypt.compare regardless of whether user exists.
    // This prevents timing-based username enumeration: an attacker
    // cannot distinguish "user not found" from "wrong password" by
    // measuring response time.
    const hashToCompare = user ? user.password : DUMMY_HASH;
    const isMatch = await bcrypt.compare(password, hashToCompare);

    if (!user || !isMatch) {
      logger.warn("Login failed: invalid credentials", { requestId, route: "/api/auth/login" });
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

    logger.info("Login successful", { requestId, route: "/api/auth/login", userId: user.id });

    response.cookies.set("rudra_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60, // 604800 seconds = 7 days
    });

    return response;

  } catch (error) {
    logger.error("Login API Error", { requestId, route: "/api/auth/login", error: error.message || error.code });
    return NextResponse.json(
      { message: "An unexpected server error occurred." },
      { status: 500 }
    );
  }
}