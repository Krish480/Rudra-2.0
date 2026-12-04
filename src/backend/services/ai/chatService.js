/**
 * Core AI Chat Turn Orchestration Service (JSON & SSE Streaming)
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] Chat service must only be accessed on the server side.");
}

import pool from "@backend/db/db";
import { logger } from "@backend/utils/logger";
import { DEFAULT_AI_MODEL } from "@backend/config/allowlists";
import { createChatCompletion, streamChatCompletion } from "@backend/services/ai/openRouterClient";
import { extractAndSaveMemory, formatMemoriesContext } from "@backend/services/ai/memoryService";
import { buildFallbackTitle, generateAndSaveTitle } from "@backend/services/ai/titleService";

function buildSystemPrompt({ isPresence, memoriesContext }) {
  if (isPresence) {
    return `You are Rudra, a friendly and intelligent voice assistant having a real-time spoken conversation.
${memoriesContext}

CRITICAL VOICE RESPONSE RULES:
- Respond in 1 to 3 short sentences maximum.
- Speak naturally, as if talking to a friend — warm, clear, and concise.
- NEVER use markdown formatting: no headings, no bullet points, no bold, no code blocks, no lists.
- NEVER include code snippets or examples unless the user explicitly asks you to write code.
- If the topic is complex, give a brief summary and offer to explain more.
- Use plain conversational English. Avoid technical jargon unless the user used it first.
- Do not start with "Sure!" or "Great question!" — just answer directly.
- Remember user preferences and context naturally without mentioning your memory system.`;
  }

  return `You are Rudra 2.0, a premium, highly helpful and intelligent virtual assistant. Speak clearly, politely, and professionally. Support standard markdown formatting in your answers.
${memoriesContext}
Ensure you remember these user preferences, goals, and interests, referencing them naturally if appropriate. Do not explicitly say 'According to my database' or 'As you told me before' unless it fits the context naturally.`;
}

/**
 * Validates ownership, builds LLM messages, saves user message,
 * and triggers async title & memory background tasks.
 */
async function prepareChatTurn({ userId, conversationId, message, isPresence, requestId }) {
  const [
    [conversations],
    [existingMsgs],
    [memories],
    [historyRows],
  ] = await Promise.all([
    pool.query("SELECT id FROM conversations WHERE id = ? AND user_id = ?", [conversationId, userId]),
    pool.query("SELECT id FROM messages WHERE conversation_id = ? LIMIT 1", [conversationId]),
    pool.query("SELECT memory_type, content FROM memories WHERE user_id = ?", [userId]),
    pool.query("SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 10", [conversationId]),
  ]);

  if (conversations.length === 0) {
    return { ok: false, status: 404, message: "Conversation not found" };
  }

  const isFirstMessage = existingMsgs.length === 0;
  let returnedTitle = null;
  if (isFirstMessage) {
    returnedTitle = buildFallbackTitle(message);
    generateAndSaveTitle(conversationId, userId, message, requestId);
  }

  const saveUserMsgPromise = pool.query(
    "INSERT INTO messages (user_id, role, content, conversation_id) VALUES (?, ?, ?, ?)",
    [userId, "user", message, conversationId]
  );
  extractAndSaveMemory(userId, message, requestId);

  const memoriesContext = formatMemoriesContext(memories);
  const messageHistory = historyRows.reverse().map((row) => ({
    role: row.role,
    content: row.content,
  }));
  messageHistory.push({ role: "user", content: message });

  const systemPrompt = buildSystemPrompt({ isPresence, memoriesContext });

  return {
    ok: true,
    returnedTitle,
    saveUserMsgPromise,
    messages: [{ role: "system", content: systemPrompt }, ...messageHistory],
  };
}

/**
 * Executes a standard non-streaming JSON chat turn (used for Presence Mode).
 */
export async function processChatTurn({
  userId,
  conversationId,
  message,
  model = DEFAULT_AI_MODEL,
  isPresence = false,
  requestId,
}) {
  const prep = await prepareChatTurn({ userId, conversationId, message, isPresence, requestId });
  if (!prep.ok) return prep;

  let aiReply;
  try {
    aiReply = await createChatCompletion({
      timeoutMs: 15000,
      model,
      messages: prep.messages,
    });
  } catch (apiError) {
    if (apiError.code === "EMPTY_RESPONSE") {
      return { ok: false, status: 502, message: "No response received from Rudra AI service." };
    }
    logger.error("OpenRouter API Error", {
      requestId,
      route: "/api/chat",
      model,
      error: apiError.message,
      provider: "openrouter",
    });
    return {
      ok: false,
      status: 502,
      message: "Failed to connect to Rudra AI service. Please try again later.",
    };
  }

  await prep.saveUserMsgPromise;
  await pool.query(
    "INSERT INTO messages (user_id, role, content, conversation_id) VALUES (?, ?, ?, ?)",
    [userId, "assistant", aiReply, conversationId]
  );

  return { ok: true, reply: aiReply, title: prep.returnedTitle };
}

/**
 * Executes a streaming SSE chat turn for standard text chat.
 * Falls back transparently to non-streaming completion if the upstream model rejects
 * `stream: true` or fails mid-stream.
 */
export async function streamChatTurn({
  userId,
  conversationId,
  message,
  model = DEFAULT_AI_MODEL,
  requestId,
  signal,
}) {
  const prep = await prepareChatTurn({
    userId,
    conversationId,
    message,
    isPresence: false,
    requestId,
  });
  if (!prep.ok) return prep;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (payload) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };

      let finalReply = "";

      try {
        const result = await streamChatCompletion({
          messages: prep.messages,
          model,
          timeoutMs: 25000,
          signal,
          onToken: (token) => {
            sendEvent({ token });
          },
        });
        finalReply = result.content;
      } catch (streamErr) {
        if (signal?.aborted) {
          controller.close();
          return;
        }

        const emittedContent = streamErr.emittedContent || "";
        logger.warn("OpenRouter streaming failed; falling back to non-streaming completion", {
          requestId,
          route: "/api/chat",
          model,
          hadPartialOutput: emittedContent.length > 0,
          error: streamErr.message,
        });

        try {
          const fallbackReply = await createChatCompletion({
            messages: prep.messages,
            model,
            timeoutMs: 15000,
          });
          finalReply = fallbackReply;

          if (!emittedContent) {
            sendEvent({ token: fallbackReply });
          } else if (fallbackReply.startsWith(emittedContent)) {
            const remainder = fallbackReply.slice(emittedContent.length);
            if (remainder) sendEvent({ token: remainder });
          } else {
            sendEvent({ replace: fallbackReply });
          }
        } catch (fallbackErr) {
          logger.error("OpenRouter fallback API Error", {
            requestId,
            route: "/api/chat",
            model,
            error: fallbackErr.message,
            provider: "openrouter",
          });
          sendEvent({ error: "Failed to connect to Rudra AI service. Please try again later." });
          controller.close();
          return;
        }
      }

      try {
        await prep.saveUserMsgPromise;
        await pool.query(
          "INSERT INTO messages (user_id, role, content, conversation_id) VALUES (?, ?, ?, ?)",
          [userId, "assistant", finalReply, conversationId]
        );
        sendEvent({
          done: true,
          conversationId,
          title: prep.returnedTitle,
        });
      } catch (dbErr) {
        logger.error("Failed to save streamed assistant message", {
          requestId,
          route: "/api/chat",
          error: dbErr.message || dbErr.code,
        });
        sendEvent({ error: "Failed to save response. Please try again." });
      } finally {
        controller.close();
      }
    },
  });

  return { ok: true, stream };
}
