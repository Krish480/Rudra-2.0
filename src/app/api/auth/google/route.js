import { NextResponse } from "next/server";
import config, { isGoogleAuthConfigured } from "@backend/config/env";
import { authenticateRequest } from "@backend/middleware/auth";
import { validatePositiveInt } from "@backend/middleware/validation";
import { buildGoogleAuthUrl, generateOAuthState } from "@backend/services/googleOAuthService";

const OAUTH_STATE_COOKIE = "rudra_oauth_state";
const OAUTH_COOKIE_PATH = "/api/auth/google";

export async function GET(req) {
  if (!isGoogleAuthConfigured()) {
    return NextResponse.json(
      { message: "Google Sign-In is not configured on this server yet. Please use email and password." },
      { status: 503 }
    );
  }

  // Preflight check used by client buttons to surface 503 cleanly inline
  if (req.nextUrl.searchParams.get("check") === "1") {
    return NextResponse.json({ configured: true }, { status: 200 });
  }

  const requestedMode = req.nextUrl.searchParams.get("mode") === "link" ? "link" : "login";
  let linkUserId = null;

  if (requestedMode === "link") {
    const auth = authenticateRequest(req);
    const validId = auth.decoded ? validatePositiveInt(auth.decoded.id) : null;
    if (auth.error || !validId) {
      return NextResponse.redirect(new URL("/login?error=auth_required", config.appUrl));
    }
    linkUserId = validId;
  }

  const state = generateOAuthState();
  const statePayload = JSON.stringify({
    state,
    mode: requestedMode,
    userId: linkUserId,
  });

  const redirectUrl = buildGoogleAuthUrl({ state });
  const response = NextResponse.redirect(redirectUrl);

  response.cookies.set(OAUTH_STATE_COOKIE, statePayload, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: OAUTH_COOKIE_PATH,
    maxAge: 60 * 10, // 10 minutes
  });

  return response;
}
