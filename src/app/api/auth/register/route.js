import { NextResponse } from "next/server";
import { parseJsonBody, validateString, validateSameOrigin } from "@backend/middleware/validation";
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

    const username = validateString(data.username, { minLength: 3, maxLength: 255 });
    const password = typeof data.password === "string" ? data.password : null;

    if (!username || !password) {
      return NextResponse.json({ message: "All fields are required" }, { status: 400 });
    }

    if (password.length < 6 || password.length > 1024) {
      return NextResponse.json(
        { message: "Password must be between 6 and 1024 characters long" },
        { status: 400 }
      );
    }

    const limit = registerLimiter.check(deriveClientFingerprint(req));
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterMs);
    }

    const result = await registerUser({ username, password });
    if (!result.ok) {
      logger.warn("Registration failed: username exists", { requestId, route: "/api/auth/register" });
      return NextResponse.json({ message: result.message }, { status: result.status });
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
