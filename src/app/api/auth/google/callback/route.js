import { NextResponse } from "next/server";
import config, { isGoogleAuthConfigured } from "@backend/config/env";
import { authenticateRequest, setAuthCookie } from "@backend/middleware/auth";
import { validatePositiveInt } from "@backend/middleware/validation";
import { logger } from "@backend/utils/logger";
import { linkGoogleAccount, loginOrRegisterWithGoogle } from "@backend/services/authService";
import { exchangeCodeForGoogleProfile, verifyOAuthState } from "@backend/services/googleOAuthService";

const OAUTH_STATE_COOKIE = "rudra_oauth_state";
const OAUTH_COOKIE_PATH = "/api/auth/google";

function redirectWithClearedState(path) {
  const response = NextResponse.redirect(new URL(path, config.appUrl));
  response.cookies.set(OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: OAUTH_COOKIE_PATH,
    maxAge: 0,
  });
  return response;
}

export async function GET(req) {
  const requestId = logger.generateRequestId();

  if (!isGoogleAuthConfigured()) {
    return redirectWithClearedState("/login?error=google_auth_failed");
  }

  const oauthError = req.nextUrl.searchParams.get("error");
  const code = req.nextUrl.searchParams.get("code");
  const receivedState = req.nextUrl.searchParams.get("state");

  let parsedCookie = null;
  try {
    const rawCookie = req.cookies?.get(OAUTH_STATE_COOKIE)?.value;
    if (rawCookie) parsedCookie = JSON.parse(rawCookie);
  } catch {
    parsedCookie = null;
  }

  const mode = parsedCookie?.mode === "link" ? "link" : "login";
  const failRedirect = mode === "link" ? "/profile?error=google_link_failed" : "/login?error=google_auth_failed";

  if (oauthError || !code || !parsedCookie?.state || !verifyOAuthState(receivedState, parsedCookie.state)) {
    logger.warn("Google OAuth state/consent validation failed", { requestId, mode, hasError: Boolean(oauthError) });
    return redirectWithClearedState(failRedirect);
  }

  try {
    const googleProfile = await exchangeCodeForGoogleProfile(code);

    if (mode === "link") {
      const auth = authenticateRequest(req);
      const currentUserId = auth.decoded ? validatePositiveInt(auth.decoded.id) : null;

      if (auth.error || !currentUserId || currentUserId !== parsedCookie.userId) {
        return redirectWithClearedState("/login?error=auth_required");
      }

      const linkResult = await linkGoogleAccount({
        userId: currentUserId,
        googleId: googleProfile.googleId,
        email: googleProfile.email,
        avatarUrl: googleProfile.avatarUrl,
      });

      if (!linkResult.ok) {
        return redirectWithClearedState(`/profile?error=${encodeURIComponent(linkResult.error)}`);
      }

      logger.info("Google account linked", { requestId, userId: currentUserId });
      return redirectWithClearedState("/profile?linked=google");
    }

    const authResult = await loginOrRegisterWithGoogle(googleProfile);
    logger.info("Google OAuth login/register successful", { requestId, userId: authResult.userId });

    const response = redirectWithClearedState("/");
    setAuthCookie(response, authResult.token);
    return response;
  } catch (error) {
    logger.error("Google OAuth Callback Error", {
      requestId,
      route: "/api/auth/google/callback",
      error: error.message,
    });
    return redirectWithClearedState(failRedirect);
  }
}
