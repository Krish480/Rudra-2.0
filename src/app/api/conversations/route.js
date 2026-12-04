import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@backend/middleware/auth";
import { createRateLimiter, rateLimitResponse } from "@backend/middleware/rate-limit";
import { logger } from "@backend/utils/logger";
import { createConversation, listConversations } from "@backend/services/conversationService";

// Rate limiter: 20 conversation creations per authenticated user per 15 minutes.
const createConversationLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 20 });

export async function POST(req) {
  const requestId = logger.generateRequestId();

  try {
    const auth = requireAuthenticatedUser(req, { sameOrigin: true });
    if (auth.errorResponse) return auth.errorResponse;

    const limit = createConversationLimiter.check(`conv-create:${auth.userId}`);
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterMs);
    }

    const result = await createConversation(auth.userId);
    if (!result.ok) {
      return NextResponse.json({ message: result.message }, { status: result.status });
    }

    return NextResponse.json({ conversationId: result.conversationId });
  } catch (error) {
    logger.error("Create Conversation API Error", { requestId, route: "POST /api/conversations", error: error.message || error.code });
    return NextResponse.json({ message: "Failed to create conversation" }, { status: 500 });
  }
}

export async function GET(req) {
  const requestId = logger.generateRequestId();

  try {
    const auth = requireAuthenticatedUser(req);
    if (auth.errorResponse) return auth.errorResponse;

    const conversations = await listConversations(auth.userId);
    return NextResponse.json(conversations);
  } catch (error) {
    logger.error("Get Conversations API Error", { requestId, route: "GET /api/conversations", error: error.message || error.code });
    return NextResponse.json({ message: "Failed to fetch conversations" }, { status: 500 });
  }
}
