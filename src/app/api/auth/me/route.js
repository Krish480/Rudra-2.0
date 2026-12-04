import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@backend/middleware/auth";
import { logger } from "@backend/utils/logger";
import { getUserProfile } from "@backend/services/authService";

export async function GET(req) {
  const requestId = logger.generateRequestId();

  try {
    const auth = requireAuthenticatedUser(req);
    if (auth.errorResponse) return auth.errorResponse;

    const profile = await getUserProfile(auth.userId);
    if (!profile) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    return NextResponse.json(profile);
  } catch (error) {
    logger.error("Auth Me API Error", { requestId, route: "/api/auth/me", error: error.message || error.code });
    return NextResponse.json({ message: "An unexpected server error occurred." }, { status: 500 });
  }
}
