import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@backend/middleware/auth";
import { logger } from "@backend/utils/logger";
import { unlinkGoogleAccount } from "@backend/services/authService";

export async function POST(req) {
  const requestId = logger.generateRequestId();

  try {
    const auth = requireAuthenticatedUser(req, { sameOrigin: true });
    if (auth.errorResponse) return auth.errorResponse;

    const result = await unlinkGoogleAccount(auth.userId);
    if (!result.ok) {
      return NextResponse.json({ message: result.message }, { status: result.status });
    }

    logger.info("Google account unlinked", { requestId, userId: auth.userId });
    return NextResponse.json({ message: "Google account unlinked successfully." });
  } catch (error) {
    logger.error("Unlink Google API Error", {
      requestId,
      route: "/api/auth/google/unlink",
      error: error.message || error.code,
    });
    return NextResponse.json({ message: "Failed to unlink Google account." }, { status: 500 });
  }
}
