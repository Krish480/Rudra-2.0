/**
 * Request Validation & Error Hardening Helpers
 * Rudra 2.0
 */

import { NextResponse } from "next/server";

/**
 * Maximum allowed request body size in bytes (64 KB).
 * This is generous for all Rudra endpoints (largest valid payload is a 4000-char
 * chat message ≈ ~4 KB of JSON) while blocking multi-MB abuse payloads that
 * waste CPU/memory during JSON parsing.
 */
const MAX_BODY_BYTES = 64 * 1024;

/**
 * Safely parses JSON from a request body with size enforcement.
 *
 * Guards:
 * 1. Rejects requests whose Content-Length header exceeds MAX_BODY_BYTES.
 * 2. Catches SyntaxError (malformed JSON or empty body) and returns a standard 400 response.
 * 3. Validates the parsed result is a plain object (not an array or primitive).
 *
 * @param {Request} req
 * @returns {Promise<{ data?: object, errorResponse?: NextResponse }>}
 */
export async function parseJsonBody(req) {
  try {
    // Check Content-Length header first (cheap guard before any body I/O)
    const contentLength = req.headers.get("content-length");
    if (contentLength !== null) {
      const size = parseInt(contentLength, 10);
      if (!Number.isNaN(size) && size > MAX_BODY_BYTES) {
        return {
          errorResponse: NextResponse.json(
            { message: "Request body too large" },
            { status: 413 }
          ),
        };
      }
    }

    const data = await req.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return {
        errorResponse: NextResponse.json(
          { message: "Invalid JSON payload: Expected a JSON object" },
          { status: 400 }
        ),
      };
    }
    return { data };
  } catch {
    return {
      errorResponse: NextResponse.json(
        { message: "Invalid or malformed JSON payload" },
        { status: 400 }
      ),
    };
  }
}

/**
 * Validates a positive integer ID.
 * Returns positive integer or null if invalid.
 *
 * @param {any} value
 * @returns {number | null}
 */
export function validatePositiveInt(value) {
  if (value === null || value === undefined) return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

/**
 * Validates string input type, trimming, and bounds.
 * Returns trimmed string or null if invalid.
 *
 * @param {any} value
 * @param {{ minLength?: number, maxLength?: number }} options
 * @returns {string | null}
 */
export function validateString(value, { minLength = 1, maxLength = Infinity } = {}) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length < minLength || trimmed.length > maxLength) return null;
  return trimmed;
}

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,30}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Validates a username (3–30 alphanumeric or underscore characters).
 *
 * @param {any} value
 * @returns {string | null}
 */
export function validateUsername(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!USERNAME_REGEX.test(trimmed)) return null;
  return trimmed;
}

/**
 * Validates and normalizes an email address (lowercase, max 255 chars).
 *
 * @param {any} value
 * @returns {string | null}
 */
export function validateEmail(value) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (normalized.length < 5 || normalized.length > 255) return null;
  if (normalized.includes("..") || !EMAIL_REGEX.test(normalized)) return null;
  return normalized;
}

/**
 * Validates that state-changing requests originate from the same origin.
 * Checks Origin and Referer headers against Host / X-Forwarded-Host header.
 *
 * @param {Request} req
 * @returns {boolean}
 */
export function validateSameOrigin(req) {
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0].trim();
  const host = forwardedHost || req.headers.get("host");
  if (!host) return false;

  const origin = req.headers.get("origin");
  if (origin) {
    try {
      const originUrl = new URL(origin);
      return originUrl.host.toLowerCase() === host.toLowerCase();
    } catch {
      return false;
    }
  }

  const referer = req.headers.get("referer");
  if (referer) {
    try {
      const refererUrl = new URL(referer);
      return refererUrl.host.toLowerCase() === host.toLowerCase();
    } catch {
      return false;
    }
  }

  const method = (req.method || "").toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    return false;
  }

  return true;
}
