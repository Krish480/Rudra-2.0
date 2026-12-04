/**
 * Core AI Chat Turn Orchestration Service (JSON & SSE Streaming)
 * Supports Direct Google Gemini (with Live Google Search Grounding) & OpenRouter with Auto-Fallback.
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] Chat service must only be accessed on the server side.");
}

import pool from "@backend/db/db";
import { logger } from "@backend/utils/logger";
import { isGeminiConfigured } from "@backend/config/env";
import { DEFAULT_AI_MODEL, getAiModelConfig } from "@backend/config/allowlists";
import { createChatCompletion, streamChatCompletion } from "@backend/services/ai/openRouterClient";
import { createGeminiCompletion, streamGeminiCompletion } from "@backend/services/ai/geminiClient";
import { AIProviderError } from "@backend/services/ai/aiError";
import { extractAndSaveMemory, formatMemoriesContext } from "@backend/services/ai/memoryService";
import { buildFallbackTitle, generateAndSaveTitle } from "@backend/services/ai/titleService";

function buildSystemPrompt({ isPresence, memoriesContext, webSearchEnabled = false }) {
  const currentDateTime = new Date().toUTCString();
  const dateLine = `Current Date & Time (UTC): ${currentDateTime}.`;
  const searchNote = webSearchEnabled
    ? " You have live Google Search grounding enabled — use up-to-date search results whenever answering about recent news, live events, releases, or current facts."
    : "";

  if (isPresence) {
    return `${dateLine}
You are Rudra, a friendly and intelligent voice assistant having a real-time spoken conversation.${searchNote}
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

  return `${dateLine}
You are Rudra 2.0, a premium, highly helpful and intelligent virtual assistant.${searchNote} Speak clearly, politely, and professionally. Support standard markdown formatting in your answers.
${memoriesContext}
Ensure you remember these user preferences, goals, and interests, referencing them naturally if appropriate. Do not explicitly say 'According to my database' or 'As you told me before' unless it fits the context naturally.`;
}

function getFallbackModels(primaryModel) {
  const candidates = [];

  if (primaryModel === "gemini-2.5-pro") {
    if (isGeminiConfigured()) candidates.push("gemini-2.5-flash");
    candidates.push(DEFAULT_AI_MODEL);
  } else if (primaryModel === "gemini-2.5-flash") {
    candidates.push(DEFAULT_AI_MODEL);
  } else if (primaryModel === DEFAULT_AI_MODEL) {
    if (isGeminiConfigured()) candidates.push("gemini-2.5-flash");
  } else {
    // Specific OpenRouter free model: retry once with Auto Router or Gemini 2.5 Flash
    candidates.push(DEFAULT_AI_MODEL);
    if (isGeminiConfigured()) {
      candidates.push("gemini-2.5-flash");
    }
  }

  return candidates.filter((candidate, idx) => candidate !== primaryModel && candidates.indexOf(candidate) === idx);
}

function isFallbackEligibleError(err) {
  if (err instanceof AIProviderError) {
    return err.fallbackEligible || err.status === 429 || err.status === 404 || err.status === 503 || err.status === 402;
  }
  const status = err?.status || err?.response?.status;
  return status === 429 || status === 404 || status === 503 || status === 402;
}

function formatFallbackNotice({ primaryModel, fallbackModel, error }) {
  const primaryLabel = getAiModelConfig(primaryModel)?.label || primaryModel;
  const fallbackLabel = getAiModelConfig(fallbackModel)?.label || fallbackModel;

  let reason = "unavailable";
  if (error?.code === "QUOTA_EXCEEDED" || error?.status === 402) {
    reason = "quota exceeded";
  } else if (error?.code === "RATE_LIMITED" || error?.status === 429) {
    reason = "rate-limited";
  } else if (error?.status === 404 || error?.status === 503 || error?.code === "MODEL_UNAVAILABLE") {
    reason = `unavailable (${error.status || 503})`;
  }

  return `${primaryLabel} was ${reason} — answered via ${fallbackLabel}.`;
}

async function runSingleCompletion({ model, messages, timeoutMs = 15000 }) {
  const meta = getAiModelConfig(model);
  if (meta.provider === "gemini") {
    return await createGeminiCompletion({ messages, model: meta.id, timeoutMs });
  }
  const content = await createChatCompletion({ messages, model: meta.id, timeoutMs });
  return { content, modelUsed: meta.id, fallbackNotice: null };
}

async function runSingleStream({ model, messages, timeoutMs = 25000, onToken, onFallbackNotice, signal }) {
  const meta = getAiModelConfig(model);
  if (meta.provider === "gemini") {
    return await streamGeminiCompletion({
      messages,
      model: meta.id,
      timeoutMs,
      onToken,
      onFallbackNotice,
      signal,
    });
  }
  const result = await streamChatCompletion({ messages, model: meta.id, timeoutMs, onToken, signal });
  return { content: result.content, modelUsed: meta.id, fallbackNotice: null };
}

/**
 * Validates ownership, prepares history + dynamic message builder, saves user message,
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

  const buildMessages = (targetModel) => {
    const modelMeta = getAiModelConfig(targetModel);
    const systemPrompt = buildSystemPrompt({
      isPresence,
      memoriesContext,
      webSearchEnabled: Boolean(modelMeta?.webSearch),
    });
    return [{ role: "system", content: systemPrompt }, ...messageHistory];
  };

  return {
    ok: true,
    returnedTitle,
    saveUserMsgPromise,
    buildMessages,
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
  let answeredModel = model;
  let fallbackNotice = null;

  try {
    const primaryRes = await runSingleCompletion({
      timeoutMs: 20000,
      model,
      messages: prep.buildMessages(model),
    });
    aiReply = primaryRes.content;
    answeredModel = primaryRes.modelUsed || model;
    fallbackNotice = primaryRes.fallbackNotice || null;
  } catch (primaryErr) {
    const fallbacks = isFallbackEligibleError(primaryErr) ? getFallbackModels(model) : [];
    let resolved = false;

    for (const candidateModel of fallbacks) {
      try {
        logger.warn("Primary AI model failed; retrying with fallback model", {
          requestId,
          route: "/api/chat",
          primaryModel: model,
          fallbackModel: candidateModel,
          code: primaryErr.code,
          status: primaryErr.status,
        });
        const candidateRes = await runSingleCompletion({
          timeoutMs: 20000,
          model: candidateModel,
          messages: prep.buildMessages(candidateModel),
        });
        aiReply = candidateRes.content;
        answeredModel = candidateRes.modelUsed || candidateModel;
        fallbackNotice = formatFallbackNotice({
          primaryModel: model,
          fallbackModel: answeredModel,
          error: primaryErr,
        });
        resolved = true;
        break;
      } catch (candidateErr) {
        logger.warn("Fallback AI model attempt failed", {
          requestId,
          route: "/api/chat",
          fallbackModel: candidateModel,
          error: candidateErr.message,
        });
      }
    }

    if (!resolved) {
      logger.error("AI Completion Error", {
        requestId,
        route: "/api/chat",
        model,
        code: primaryErr.code,
        status: primaryErr.status,
        error: primaryErr.message,
      });

      const status =
        primaryErr instanceof AIProviderError && primaryErr.status
          ? primaryErr.status
          : 502;
      return {
        ok: false,
        status,
        code: primaryErr?.code || "UPSTREAM_ERROR",
        message: primaryErr?.message || "Failed to connect to Rudra AI service.",
      };
    }
  }

  await prep.saveUserMsgPromise;
  await pool.query(
    "INSERT INTO messages (user_id, role, content, conversation_id) VALUES (?, ?, ?, ?)",
    [userId, "assistant", aiReply, conversationId]
  );

  return {
    ok: true,
    reply: aiReply,
    title: prep.returnedTitle,
    model: answeredModel,
    fallbackNotice,
  };
}

/**
 * Executes a streaming SSE chat turn for standard text chat.
 * Handles direct Gemini Search Grounding, OpenRouter SSE streaming,
 * non-streaming fallback, and cross-model automatic fallback on 429/404/503.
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
      let answeredModel = model;
      let fallbackNotice = null;

      try {
        const result = await runSingleStream({
          messages: prep.buildMessages(model),
          model,
          timeoutMs: 30000,
          signal,
          onFallbackNotice: (notice, activeModel) => {
            fallbackNotice = notice;
            sendEvent({ fallbackNotice: notice, model: activeModel });
          },
          onToken: (token) => {
            sendEvent({ token });
          },
        });
        finalReply = result.content;
        answeredModel = result.modelUsed || model;
        if (result.fallbackNotice) {
          fallbackNotice = result.fallbackNotice;
        }
      } catch (streamErr) {
        if (signal?.aborted) {
          controller.close();
          return;
        }

        const emittedContent = streamErr.emittedContent || "";
        logger.warn("Primary streaming failed; attempting recovery", {
          requestId,
          route: "/api/chat",
          model,
          code: streamErr.code,
          status: streamErr.status,
          hadPartialOutput: emittedContent.length > 0,
          error: streamErr.message,
        });

        let recovered = false;

        // 1. If stream rejected `stream: true` on non-quota/non-404 errors, try non-streaming on same model first
        const sameModelEligible =
          emittedContent.length > 0 || !isFallbackEligibleError(streamErr);

        if (sameModelEligible && streamErr.code !== "INVALID_API_KEY") {
          try {
            const nonStreamRes = await runSingleCompletion({
              messages: prep.buildMessages(model),
              model,
              timeoutMs: 20000,
            });
            finalReply = nonStreamRes.content;
            answeredModel = nonStreamRes.modelUsed || model;
            fallbackNotice = nonStreamRes.fallbackNotice || null;
            if (fallbackNotice) {
              sendEvent({ fallbackNotice, model: answeredModel });
            }
            if (!emittedContent) {
              sendEvent({ token: finalReply });
            } else if (finalReply.startsWith(emittedContent)) {
              const remainder = finalReply.slice(emittedContent.length);
              if (remainder) sendEvent({ token: remainder });
            } else {
              sendEvent({ replace: finalReply });
            }
            recovered = true;
          } catch (sameErr) {
            logger.warn("Same-model non-streaming recovery failed", {
              requestId,
              route: "/api/chat",
              model,
              code: sameErr.code,
              status: sameErr.status,
              error: sameErr.message,
            });
          }
        }

        // 2. If zero tokens emitted and primary failed with 429/404/503/402, auto-fallback to another model
        if (!recovered && !emittedContent && isFallbackEligibleError(streamErr)) {
          const candidates = getFallbackModels(model);

          for (const candidateModel of candidates) {
            let emittedFallbackNotice = false;
            try {
              const candidateResult = await runSingleStream({
                messages: prep.buildMessages(candidateModel),
                model: candidateModel,
                timeoutMs: 30000,
                signal,
                onToken: (token) => {
                  if (!emittedFallbackNotice) {
                    emittedFallbackNotice = true;
                    const notice = formatFallbackNotice({
                      primaryModel: model,
                      fallbackModel: candidateModel,
                      error: streamErr,
                    });
                    fallbackNotice = notice;
                    sendEvent({ fallbackNotice: notice, model: candidateModel });
                  }
                  sendEvent({ token });
                },
              });

              finalReply = candidateResult.content;
              answeredModel = candidateResult.modelUsed || candidateModel;
              if (!emittedFallbackNotice) {
                fallbackNotice = formatFallbackNotice({
                  primaryModel: model,
                  fallbackModel: answeredModel,
                  error: streamErr,
                });
                sendEvent({ fallbackNotice, model: answeredModel });
              }
              recovered = true;
              break;
            } catch (fallbackErr) {
              if (signal?.aborted) {
                controller.close();
                return;
              }
              const partialFallback = fallbackErr.emittedContent || "";
              if (!partialFallback) {
                try {
                  const directFallback = await runSingleCompletion({
                    messages: prep.buildMessages(candidateModel),
                    model: candidateModel,
                    timeoutMs: 20000,
                  });
                  finalReply = directFallback.content;
                  answeredModel = directFallback.modelUsed || candidateModel;
                  fallbackNotice = formatFallbackNotice({
                    primaryModel: model,
                    fallbackModel: answeredModel,
                    error: streamErr,
                  });
                  sendEvent({ fallbackNotice, model: answeredModel });
                  sendEvent({ token: finalReply });
                  recovered = true;
                  break;
                } catch {
                  // Continue to next candidate
                }
              }
              logger.warn("Fallback AI stream failed", {
                requestId,
                route: "/api/chat",
                fallbackModel: candidateModel,
                error: fallbackErr.message,
              });
            }
          }
        }

        if (!recovered) {
          logger.error("All AI completion paths failed", {
            requestId,
            route: "/api/chat",
            model,
            code: streamErr.code,
            status: streamErr.status,
            error: streamErr.message,
          });
          sendEvent({
            error: streamErr.message || "Failed to connect to Rudra AI service. Please try again later.",
            code: streamErr.code || "UPSTREAM_ERROR",
          });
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
          model: answeredModel,
          fallbackNotice,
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
