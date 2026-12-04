import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@backend/middleware/auth";
import { validatePositiveInt } from "@backend/middleware/validation";
import { logger } from "@backend/utils/logger";
import { getConversationMessages } from "@backend/services/conversationService";

export async function GET(req, context) {
  const requestId = logger.generateRequestId();

  try {
    const auth = requireAuthenticatedUser(req);
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const conversationId = validatePositiveInt(id);
    if (!conversationId) {
      return NextResponse.json({ message: "Invalid conversation ID" }, { status: 400 });
    }

    const messages = await getConversationMessages({
      userId: auth.userId,
      conversationId,
    });

    if (messages === null) {
      return NextResponse.json({ message: "Conversation not found" }, { status: 404 });
    }

    return NextResponse.json(messages);
  } catch (error) {
    logger.error("Get Messages API Error", { requestId, route: "/api/messages", error: error.message || error.code });
    return NextResponse.json({ message: "Failed to fetch messages" }, { status: 500 });
  }
}
