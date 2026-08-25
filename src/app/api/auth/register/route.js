import { NextResponse } from "next/server";
import pool from "@/lib/db";
import bcrypt from "bcryptjs";
import { parseJsonBody, validateString, validateSameOrigin } from "@/lib/validation";
import { createRateLimiter, rateLimitResponse } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

// Rate limiter: 3 registration attempts per fingerprint per hour.
// Keyed by a coarse client fingerprint (Origin + User-Agent) because registration
// is pre-authentication and no reliable IP is available without trusted proxy config.
// This is a best-effort application-level guard; production environments should
// add infrastructure-level rate limiting (CDN, WAF, or reverse proxy).
const registerLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, maxAttempts: 3 });

/**
 * Derive a coarse client fingerprint for rate-limiting pre-auth endpoints.
 * NOT cryptographically meaningful — just a best-effort key to slow automated abuse.
 */
function deriveClientFingerprint(req) {
  const origin = req.headers.get("origin") || "unknown";
  const ua = req.headers.get("user-agent") || "unknown";
  return `register:${origin}:${ua}`;
}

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

    // Rate-limit check (after validation, before expensive bcrypt hashing)
    const fingerprint = deriveClientFingerprint(req);
    const limit = registerLimiter.check(fingerprint);
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterMs);
    }

    const [existingUser] = await pool.query(
      "SELECT id FROM users WHERE username = ?",
      [username]
    );

    if (existingUser.length > 0) {
      logger.warn("Registration failed: username exists", { requestId, route: "/api/auth/register" });
      return NextResponse.json(
        { message: "Registration failed. Please try a different username." },
        { status: 409 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const [result] = await pool.query(
      "INSERT INTO users (username, password) VALUES (?, ?)",
      [username, hashedPassword]
    );

    logger.info("Registration successful", { requestId, route: "/api/auth/register", userId: result.insertId });

    return NextResponse.json(
      {
        message: "User registered successfully",
        userId: result.insertId
      },
      { status: 201 }
    );

  } catch (error) {
    logger.error("Register API Error", { requestId, route: "/api/auth/register", error: error.message || error.code });
    return NextResponse.json(
      { message: "An unexpected server error occurred." },
      { status: 500 }
    );
  }
}