import jwt from "jsonwebtoken";
import config from "@/lib/config";

export function verifyToken(token) {
  try {
    return jwt.verify(token, config.jwt.secret);
  } catch (error) {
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