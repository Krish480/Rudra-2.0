import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@backend/middleware/auth";
import { parseJsonBody, validatePositiveInt, validateString } from "@backend/middleware/validation";
import { logger } from "@backend/utils/logger";
import {
  clearUserMemories,
  deleteUserMemory,
  listUserMemories,
  updateUserMemory,
} from "@backend/services/ai/memoryService";

export async function GET(req) {
  const requestId = logger.generateRequestId();

  try {
    const auth = requireAuthenticatedUser(req);
    if (auth.errorResponse) return auth.errorResponse;

    const memories = await listUserMemories(auth.userId);
    return NextResponse.json({ memories });
  } catch (error) {
    logger.error("Get Memories API Error", { requestId, route: "GET /api/memories", error: error.message || error.code });
    return NextResponse.json({ message: "Failed to load memories" }, { status: 500 });
  }
}

export async function PUT(req) {
  const requestId = logger.generateRequestId();

  try {
    const auth = requireAuthenticatedUser(req, { sameOrigin: true });
    if (auth.errorResponse) return auth.errorResponse;

    const { data, errorResponse } = await parseJsonBody(req);
    if (errorResponse) return errorResponse;

    const memoryId = validatePositiveInt(data.id);
    const content = validateString(data.content, { minLength: 1, maxLength: 500 });

    if (!memoryId || !content) {
      return NextResponse.json(
        { message: "Valid memory ID and content (1 to 500 characters) are required" },
        { status: 400 }
      );
    }

    const updated = await updateUserMemory({
      userId: auth.userId,
      memoryId,
      content,
    });

    if (!updated) {
      return NextResponse.json({ message: "Memory not found" }, { status: 404 });
    }

    return NextResponse.json({ memory: updated });
  } catch (error) {
    logger.error("Update Memory API Error", { requestId, route: "PUT /api/memories", error: error.message || error.code });
    return NextResponse.json({ message: "Failed to update memory" }, { status: 500 });
  }
}

export async function DELETE(req) {
  const requestId = logger.generateRequestId();

  try {
    const auth = requireAuthenticatedUser(req, { sameOrigin: true });
    if (auth.errorResponse) return auth.errorResponse;

    const { searchParams } = new URL(req.url);
    if (searchParams.get("all") === "true") {
      const deletedCount = await clearUserMemories(auth.userId);
      return NextResponse.json({ message: "All memories cleared", deletedCount });
    }

    const memoryId = validatePositiveInt(searchParams.get("id"));
    if (!memoryId) {
      return NextResponse.json(
        { message: "Valid memory id or all=true query parameter is required" },
        { status: 400 }
      );
    }

    const deleted = await deleteUserMemory({
      userId: auth.userId,
      memoryId,
    });

    if (!deleted) {
      return NextResponse.json({ message: "Memory not found" }, { status: 404 });
    }

    return NextResponse.json({ message: "Memory deleted" });
  } catch (error) {
    logger.error("Delete Memory API Error", { requestId, route: "DELETE /api/memories", error: error.message || error.code });
    return NextResponse.json({ message: "Failed to delete memory" }, { status: 500 });
  }
}
