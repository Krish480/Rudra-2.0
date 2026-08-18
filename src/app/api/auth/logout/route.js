import { NextResponse } from "next/server";
import { validateSameOrigin } from "@/lib/validation";

export async function POST(req) {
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

  response.cookies.set("rudra_token", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  return response;
}

