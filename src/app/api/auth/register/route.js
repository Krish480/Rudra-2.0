import { NextResponse } from "next/server";
import {
  parseJsonBody,
  validateEmail,
  validateSameOrigin,
  validateUsername,
} from "@backend/middleware/validation";
import { createRateLimiter, rateLimitResponse } from "@backend/middleware/rate-limit";
import { logger } from "@backend/utils/logger";
import { registerUser } from "@backend/services/authService";

const registerLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, maxAttempts: 3 });

function deriveClientFingerprint(req) {
  const origin = req.headers.get("origin") || "unknown";
  const ua = req.headers.get("user-agent") || "unknown";
  return `register:${origin}:${ua}`;
}

export async function POST(req) {
  const requestId = logger.generateRequestId();

  try {
    if (!validateSameOrigin(req)) {
      return NextResponse.json({ message: "Cross-origin request forbidden" }, { status: 403 });
    }

    const { data, errorResponse } = await parseJsonBody(req);
    if (errorResponse) return errorResponse;

    const username = validateUsername(data.username);
    const email = validateEmail(data.email);
    const password = typeof data.password === "string" ? data.password : null;

    if (!username) {
      return NextResponse.json(
        { field: "username", message: "Username must be 3–30 characters (letters, numbers, or underscores)." },
        { status: 400 }
      );
    }

    if (!email) {
      return NextResponse.json(
        { field: "email", message: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (!password || password.length < 8 || password.length > 1024) {
      return NextResponse.json(
        { field: "password", message: "Password must be between 8 and 1024 characters long." },
        { status: 400 }
      );
    }

    const limit = registerLimiter.check(deriveClientFingerprint(req));
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterMs);
    }

    const result = await registerUser({ username, email, password });
    if (!result.ok) {
      logger.warn("Registration failed: conflict", { requestId, route: "/api/auth/register", field: result.field });
      return NextResponse.json(
        { message: result.message, field: result.field },
        { status: result.status }
      );
    }

    logger.info("Registration successful", { requestId, route: "/api/auth/register", userId: result.userId });

    return NextResponse.json(
      { message: "User registered successfully", userId: result.userId },
      { status: 201 }
    );
  } catch (error) {
    logger.error("Register API Error", { requestId, route: "/api/auth/register", error: error.message || error.code });
    return NextResponse.json({ message: "An unexpected server error occurred." }, { status: 500 });
  }
}
