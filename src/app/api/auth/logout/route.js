import { NextResponse } from "next/server";
import { validateSameOrigin } from "@/lib/validation";
import { logger } from "@/lib/logger";

export async function POST(req) {
  const requestId = logger.generateRequestId();

  if (req && !validateSameOrigin(req)) {
    return NextResponse.json(
      { message: "Cross-origin request forbidden" },
      { status: 403 }
    );
  }

  const response = NextResponse.json(
    { message: "Logged out successfully" },
    { status: 200 }
  );

  logger.info("Logout successful", { requestId, route: "/api/auth/logout" });

  response.cookies.set("rudra_token", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  return response;
}

