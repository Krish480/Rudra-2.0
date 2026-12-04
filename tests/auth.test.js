import { describe, it } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import config, { isGoogleAuthConfigured } from "@backend/config/env";
import {
  authenticateRequest,
  requireAuthenticatedUser,
  verifyToken,
} from "@backend/middleware/auth";
import {
  buildGoogleAuthUrl,
  generateOAuthState,
  verifyOAuthState,
} from "@backend/services/googleOAuthService";

function makeReq({ method = "GET", cookieToken = null, headers = {} } = {}) {
  const headerMap = new Map(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)])
  );
  return {
    method,
    cookies: {
      get: (name) => (name === "rudra_token" && cookieToken ? { value: cookieToken } : undefined),
    },
    headers: {
      get: (name) => headerMap.get(name.toLowerCase()) ?? null,
    },
  };
}

describe("auth middleware", () => {
  it("verifies valid HS256 JWTs and rejects invalid or expired ones", () => {
    const valid = jwt.sign({ id: 7, username: "rudra_user" }, config.jwt.secret, {
      algorithm: "HS256",
      expiresIn: "1h",
    });
    const decoded = verifyToken(valid);
    assert.equal(decoded.id, 7);
    assert.equal(decoded.username, "rudra_user");

    assert.equal(verifyToken("not.a.jwt"), null);

    const wrongSecret = jwt.sign({ id: 7 }, "different_secret_that_is_also_long_enough_123456");
    assert.equal(verifyToken(wrongSecret), null);

    const expired = jwt.sign({ id: 7 }, config.jwt.secret, { expiresIn: -10 });
    assert.equal(verifyToken(expired), null);
  });

  it("extracts token from HttpOnly cookie first, then Bearer header", () => {
    const cookieJwt = jwt.sign({ id: 10 }, config.jwt.secret);
    const headerJwt = jwt.sign({ id: 20 }, config.jwt.secret);

    const fromCookie = authenticateRequest(
      makeReq({ cookieToken: cookieJwt, headers: { authorization: `Bearer ${headerJwt}` } })
    );
    assert.equal(fromCookie.decoded.id, 10);

    const fromHeader = authenticateRequest(
      makeReq({ headers: { authorization: `Bearer ${headerJwt}` } })
    );
    assert.equal(fromHeader.decoded.id, 20);
  });

  it("rejects missing, malformed, or invalid tokens with 401", () => {
    assert.deepEqual(authenticateRequest(makeReq()), { error: "No token provided", status: 401 });
    assert.deepEqual(
      authenticateRequest(makeReq({ headers: { authorization: "Basic abc" } })),
      { error: "Malformed authorization header", status: 401 }
    );
    assert.deepEqual(
      authenticateRequest(makeReq({ cookieToken: "bad.token.value" })),
      { error: "Invalid or expired token", status: 401 }
    );
  });

  it("enforces SameOrigin and positive integer userId in requireAuthenticatedUser", () => {
    const validJwt = jwt.sign({ id: 5, username: "alice" }, config.jwt.secret);

    const crossOrigin = requireAuthenticatedUser(
      makeReq({
        method: "POST",
        cookieToken: validJwt,
        headers: { host: "localhost:3000", origin: "https://evil.com" },
      }),
      { sameOrigin: true }
    );
    assert.equal(crossOrigin.errorResponse.status, 403);

    const badUserIdJwt = jwt.sign({ id: 0, username: "bad" }, config.jwt.secret);
    const invalidIdentity = requireAuthenticatedUser(
      makeReq({
        method: "POST",
        cookieToken: badUserIdJwt,
        headers: { host: "localhost:3000", origin: "http://localhost:3000" },
      }),
      { sameOrigin: true }
    );
    assert.equal(invalidIdentity.errorResponse.status, 401);

    const ok = requireAuthenticatedUser(
      makeReq({
        method: "POST",
        cookieToken: validJwt,
        headers: { host: "localhost:3000", origin: "http://localhost:3000" },
      }),
      { sameOrigin: true }
    );
    assert.equal(ok.userId, 5);
    assert.equal(ok.decoded.username, "alice");
  });

  it("validates Google OAuth state tokens and configuration helper", () => {
    const state = generateOAuthState();
    assert.equal(state.length, 64);
    assert.equal(verifyOAuthState(state, state), true);
    assert.equal(verifyOAuthState(state, "different"), false);
    assert.equal(verifyOAuthState("", ""), false);

    assert.equal(typeof isGoogleAuthConfigured(), "boolean");
    const url = new URL(buildGoogleAuthUrl({ state }));
    assert.equal(url.origin, "https://accounts.google.com");
    assert.equal(url.searchParams.get("state"), state);
    assert.equal(url.searchParams.get("scope"), "openid email profile");
  });
});
