import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@backend/middleware/auth";
import { parseJsonBody, validatePositiveInt, validateString } from "@backend/middleware/validation";
import { logger } from "@backend/utils/logger";
import { deleteConversation, renameConversation } from "@backend/services/conversationService";

export async function PATCH(req, context) {
  const requestId = logger.generateRequestId();

  try {
    const auth = requireAuthenticatedUser(req, { sameOrigin: true });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const conversationId = validatePositiveInt(id);
    if (!conversationId) {
      return NextResponse.json({ message: "Invalid conversation ID" }, { status: 400 });
    }

    const { data, errorResponse } = await parseJsonBody(req);
    if (errorResponse) return errorResponse;

    const title = validateString(data.title, { minLength: 1, maxLength: 100 });
    if (!title) {
      return NextResponse.json(
        { message: "Valid title (1 to 100 characters) is required" },
        { status: 400 }
      );
    }

    const updated = await renameConversation({
      userId: auth.userId,
      conversationId,
      title,
    });

    if (!updated) {
      return NextResponse.json({ message: "Conversation not found" }, { status: 404 });
    }

    return NextResponse.json({ id: conversationId, title });
  } catch (error) {
    logger.error("Rename Conversation API Error", { requestId, route: "PATCH /api/conversations/[id]", error: error.message || error.code });
    return NextResponse.json({ message: "Failed to rename conversation" }, { status: 500 });
  }
}

export async function DELETE(req, context) {
  const requestId = logger.generateRequestId();

  try {
    const auth = requireAuthenticatedUser(req, { sameOrigin: true });
    if (auth.errorResponse) return auth.errorResponse;

    const { id } = await context.params;
    const conversationId = validatePositiveInt(id);
    if (!conversationId) {
      return NextResponse.json({ message: "Invalid conversation ID" }, { status: 400 });
    }

    const deleted = await deleteConversation({
      userId: auth.userId,
      conversationId,
    });

    if (!deleted) {
      return NextResponse.json({ message: "Conversation not found" }, { status: 404 });
    }

    return NextResponse.json({ message: "Conversation deleted" });
  } catch (error) {
    logger.error("Delete Conversation API Error", { requestId, route: "DELETE /api/conversations/[id]", error: error.message || error.code });
    return NextResponse.json({ message: "Failed to delete conversation" }, { status: 500 });
  }
}
