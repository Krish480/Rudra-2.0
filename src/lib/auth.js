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
 * Parses and verifies a Bearer token from the Authorization header.
 *
 * Returns one of:
 *   { decoded: <JWT payload> }          — success
 *   { error: <string>, status: 401 }    — authentication failure
 *
 * Routes call this once, then check for auth.error before proceeding.
 * Never throws — all error cases return a structured result.
 *
 * @param {Request} req - The incoming Next.js request object.
 * @returns {{ decoded: object } | { error: string, status: number }}
 */
export function authenticateRequest(req) {
  const authHeader = req.headers.get("authorization");

  if (!authHeader) {
    return { error: "No token provided", status: 401 };
  }

  const parts = authHeader.split(" ");
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") {
    return { error: "Malformed authorization header", status: 401 };
  }

  const decoded = verifyToken(parts[1]);
  if (!decoded) {
    return { error: "Invalid or expired token", status: 401 };
  }

  return { decoded };
}