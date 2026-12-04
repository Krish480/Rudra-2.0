import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@backend/middleware/auth";
import { parseJsonBody, validateString, validatePositiveInt } from "@backend/middleware/validation";
import { createRateLimiter, rateLimitResponse } from "@backend/middleware/rate-limit";
import { logger } from "@backend/utils/logger";
import { validateAiModel } from "@backend/config/allowlists";
import { processChatTurn, streamChatTurn } from "@backend/services/ai/chatService";

// Rate limiter: 20 chat messages per authenticated user per 15 minutes.
const chatLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxAttempts: 20 });

export async function POST(req) {
  const requestId = logger.generateRequestId();

  try {
    const auth = requireAuthenticatedUser(req, { sameOrigin: true });
    if (auth.errorResponse) return auth.errorResponse;

    const { data, errorResponse } = await parseJsonBody(req);
    if (errorResponse) return errorResponse;

    const message = validateString(data.message, { minLength: 1, maxLength: 4000 });
    const conversationId = validatePositiveInt(data.conversationId);
    const isPresence = data.isPresence === true;

    if (!message || !conversationId) {
      return NextResponse.json(
        { message: "Valid message (max 4000 characters) and Conversation ID are required" },
        { status: 400 }
      );
    }

    const modelCheck = validateAiModel(data.model);
    if (!modelCheck.valid) {
      return NextResponse.json(
        { message: "Invalid or unsupported AI model selected" },
        { status: 400 }
      );
    }

    const limit = chatLimiter.check(`chat:${auth.userId}`);
    if (!limit.allowed) {
      return rateLimitResponse(limit.retryAfterMs);
    }

    // Presence Mode uses compact JSON for minimal TTS turn latency
    if (isPresence) {
      const result = await processChatTurn({
        userId: auth.userId,
        conversationId,
        message,
        model: modelCheck.model,
        isPresence: true,
        requestId,
      });

      if (!result.ok) {
        return NextResponse.json(
          { message: result.message, code: result.code },
          { status: result.status }
        );
      }

      return NextResponse.json({
        reply: result.reply,
        title: result.title,
        model: result.model,
        fallbackNotice: result.fallbackNotice || null,
      });
    }

    // Standard chat mode uses Server-Sent Events (SSE) token streaming
    const streamResult = await streamChatTurn({
      userId: auth.userId,
      conversationId,
      message,
      model: modelCheck.model,
      requestId,
      signal: req.signal,
    });

    if (!streamResult.ok) {
      return NextResponse.json(
        { message: streamResult.message, code: streamResult.code },
        { status: streamResult.status }
      );
    }

    return new Response(streamResult.stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    logger.error("Chat Server Error", { requestId, route: "/api/chat", error: error.message || error.code });
    return NextResponse.json({ message: "An unexpected server error occurred." }, { status: 500 });
  }
}
