import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import config from "@backend/config/env";
import { validatePositiveInt, validateSameOrigin } from "@backend/middleware/validation";

export function verifyToken(token) {
  try {
    return jwt.verify(token, config.jwt.secret);
  } catch {
    return null;
  }
}

/**
 * Parses and verifies a JWT from the request.
 *
 * Token resolution order:
 *   1. HttpOnly cookie named "rudra_token" (primary — secure, not accessible to JS)
 *   2. Authorization: Bearer <token> header (fallback for backward compatibility)
 *
 * Returns one of:
 *   { decoded: <JWT payload> }          — success
 *   { error: <string>, status: 401 }    — authentication failure
 *
 * @param {import('next/server').NextRequest} req
 * @returns {{ decoded: object } | { error: string, status: number }}
 */
export function authenticateRequest(req) {
  let token = null;

  // 1. Try HttpOnly cookie first (primary method)
  const cookie = req.cookies?.get("rudra_token");
  if (cookie?.value) {
    token = cookie.value;
  }

  // 2. Fall back to Authorization header for backward compatibility
  if (!token) {
    const authHeader = req.headers.get("authorization");
    if (authHeader) {
      const parts = authHeader.split(" ");
      if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") {
        return { error: "Malformed authorization header", status: 401 };
      }
      token = parts[1];
    }
  }

  if (!token) {
    return { error: "No token provided", status: 401 };
  }

  const decoded = verifyToken(token);
  if (!decoded) {
    return { error: "Invalid or expired token", status: 401 };
  }

  return { decoded };
}

/**
 * Authenticates a request and optionally enforces SameOrigin protection.
 * Returns `{ userId, decoded }` on success or `{ errorResponse }` on failure.
 *
 * @param {import('next/server').NextRequest} req
 * @param {{ sameOrigin?: boolean }} [options]
 * @returns {{ userId: number, decoded: object } | { errorResponse: NextResponse }}
 */
export function requireAuthenticatedUser(req, { sameOrigin = false } = {}) {
  if (sameOrigin && !validateSameOrigin(req)) {
    return {
      errorResponse: NextResponse.json(
        { message: "Cross-origin request forbidden" },
        { status: 403 }
      ),
    };
  }

  const auth = authenticateRequest(req);
  if (auth.error) {
    return {
      errorResponse: NextResponse.json(
        { message: auth.error },
        { status: auth.status || 401 }
      ),
    };
  }

  const userId = validatePositiveInt(auth.decoded.id);
  if (!userId) {
    return {
      errorResponse: NextResponse.json(
        { message: "Invalid user token identity" },
        { status: 401 }
      ),
    };
  }

  return { userId, decoded: auth.decoded };
}

/**
 * Sets the `rudra_token` HttpOnly authentication cookie on a NextResponse.
 *
 * @param {import('next/server').NextResponse} response
 * @param {string} token
 */
export function setAuthCookie(response, token) {
  response.cookies.set("rudra_token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60, // 7 days
  });
}
