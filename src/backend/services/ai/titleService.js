/**
 * Conversation Title Generation Service
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] Title service must only be accessed on the server side.");
}

import pool from "@backend/db/db";
import { logger } from "@backend/utils/logger";
import { createChatCompletion } from "@backend/services/ai/openRouterClient";

/**
 * Builds an immediate deterministic fallback title from the first message.
 *
 * @param {string} message
 * @returns {string}
 */
export function buildFallbackTitle(message) {
  let fallbackTitle = message.trim().substring(0, 30);
  if (message.length > 30) fallbackTitle += "...";
  return fallbackTitle;
}

/**
 * Asynchronously generates a clean conversation title via OpenRouter
 * and persists it, falling back to a truncated message title on failure.
 *
 * @param {number} conversationId
 * @param {number} userId
 * @param {string} message
 * @param {string} requestId
 * @returns {Promise<void>}
 */
export async function generateAndSaveTitle(conversationId, userId, message, requestId) {
  try {
    let generatedTitle = (
      await createChatCompletion({
        model: "openrouter/free",
        timeoutMs: 5000,
        messages: [
          {
            role: "system",
            content: `You are a conversation title generator. Analyze the user's message and generate a highly clean, short, professional title.
                        Follow these rules:
                        1. Maximum 4 to 5 words (30-40 characters).
                        2. Do NOT use quotes, emojis, or punctuation.
                        3. Use standard Title Case.
                        4. Output ONLY the raw title text. Do not explain.`,
          },
          { role: "user", content: message },
        ],
      })
    ).trim();

    generatedTitle = generatedTitle.replace(/^["']|["']$/g, "").replace(/`/g, "").trim();
    if (generatedTitle.length > 50) {
      generatedTitle = generatedTitle.substring(0, 47) + "...";
    }

    await pool.query(
      "UPDATE conversations SET title = ? WHERE id = ? AND user_id = ?",
      [generatedTitle, conversationId, userId]
    );
  } catch (titleError) {
    logger.warn("Background title generation failed, using fallback", {
      requestId,
      route: "/api/chat",
      error: titleError.message,
    });
    const fallbackTitle = buildFallbackTitle(message);
    try {
      await pool.query(
        "UPDATE conversations SET title = ? WHERE id = ? AND user_id = ?",
        [fallbackTitle, conversationId, userId]
      );
    } catch (dbErr) {
      logger.error("Fallback title update failed", {
        requestId,
        route: "/api/chat",
        error: dbErr.message || dbErr.code,
      });
    }
  }
}
