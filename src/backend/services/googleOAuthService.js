/**
 * Native Google OAuth 2.0 Service (fetch + node:crypto)
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] Google OAuth service must only be accessed on the server side.");
}

import crypto from "node:crypto";
import config from "@backend/config/env";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";

export function getGoogleCallbackUrl() {
  return `${config.appUrl}/api/auth/google/callback`;
}

export function generateOAuthState() {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Constant-time comparison for OAuth CSRF state tokens.
 */
export function verifyOAuthState(receivedState, expectedState) {
  if (
    typeof receivedState !== "string" ||
    typeof expectedState !== "string" ||
    receivedState.length === 0 ||
    receivedState.length !== expectedState.length
  ) {
    return false;
  }

  return crypto.timingSafeEqual(
    Buffer.from(receivedState, "utf8"),
    Buffer.from(expectedState, "utf8")
  );
}

/**
 * Builds the Google OAuth 2.0 authorization consent URL.
 */
export function buildGoogleAuthUrl({ state }) {
  const params = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: getGoogleCallbackUrl(),
    response_type: "code",
    scope: "openid email profile",
    state,
    access_type: "online",
    prompt: "select_account",
  });

  return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
}

/**
 * Exchanges an authorization code for a verified Google user profile.
 *
 * @param {string} code
 * @returns {Promise<{ googleId: string, email: string, name: string, avatarUrl: string | null }>}
 */
export async function exchangeCodeForGoogleProfile(code) {
  const tokenController = new AbortController();
  const tokenTimeout = setTimeout(() => tokenController.abort(), 10000);

  let tokenData;
  try {
    const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: config.google.clientId,
        client_secret: config.google.clientSecret,
        redirect_uri: getGoogleCallbackUrl(),
        grant_type: "authorization_code",
      }),
      signal: tokenController.signal,
    });

    if (!tokenRes.ok) {
      throw new Error(`Google token exchange failed (${tokenRes.status})`);
    }
    tokenData = await tokenRes.json();
  } finally {
    clearTimeout(tokenTimeout);
  }

  if (!tokenData?.access_token) {
    throw new Error("Missing access_token in Google OAuth response");
  }

  const userController = new AbortController();
  const userTimeout = setTimeout(() => userController.abort(), 10000);

  let profile;
  try {
    const userRes = await fetch(GOOGLE_USERINFO_ENDPOINT, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      signal: userController.signal,
    });

    if (!userRes.ok) {
      throw new Error(`Google userinfo fetch failed (${userRes.status})`);
    }
    profile = await userRes.json();
  } finally {
    clearTimeout(userTimeout);
  }

  if (!profile?.sub || !profile?.email || profile.email_verified !== true) {
    throw new Error("Google account must provide a verified email address");
  }

  return {
    googleId: String(profile.sub),
    email: String(profile.email).trim().toLowerCase(),
    name: typeof profile.name === "string" ? profile.name.trim() : "",
    avatarUrl: typeof profile.picture === "string" ? profile.picture : null,
  };
}
