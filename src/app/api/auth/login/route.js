import { NextResponse } from "next/server";
import { parseJsonBody, validateString, validateSameOrigin } from "@backend/middleware/validation";
import { setAuthCookie } from "@backend/middleware/auth";
import { createRateLimiter, rateLimitResponse } from "@backend/middleware/rate-limit";
import { logger } from "@backend/utils/logger";
import { loginUser } from "@backend/services/authService";

const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 5 });

export async function POST(req) {
  const requestId = logger.generateRequestId();

  try {
    if (!validateSameOrigin(req)) {
      return NextResponse.json({ message: "Cross-origin request forbidden" }, { status: 403 });
    }

    const { data, errorResponse } = await parseJsonBody(req);
    if (errorResponse) return errorResponse;

    const identifier = validateString(data.identifier ?? data.username, {
      minLength: 1,
      maxLength: 255,
    });
    const password = typeof data.password === "string" ? data.password : null;

    if (!identifier || !password || password.length === 0 || password.length > 1024) {
      return NextResponse.json({ message: "Email/username and password are required" }, { status: 400 });
    }

    const limit = loginLimiter.check(identifier.toLowerCase());
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterMs);
    }

    const result = await loginUser({ identifier, password });
    if (!result.ok) {
      logger.warn("Login failed", { requestId, route: "/api/auth/login", status: result.status });
      return NextResponse.json({ message: result.message }, { status: result.status });
    }

    logger.info("Login successful", { requestId, route: "/api/auth/login", userId: result.userId });

    const response = NextResponse.json({ message: "Login successful" }, { status: 200 });
    setAuthCookie(response, result.token);
    return response;
  } catch (error) {
    logger.error("Login API Error", { requestId, route: "/api/auth/login", error: error.message || error.code });
    return NextResponse.json({ message: "An unexpected server error occurred." }, { status: 500 });
  }
}
