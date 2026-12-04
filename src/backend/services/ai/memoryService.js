/**
 * Persistent User Memory Extraction & Context Formatting Service
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] Memory service must only be accessed on the server side.");
}

import pool from "@backend/db/db";
import { logger } from "@backend/utils/logger";
import { createChatCompletion } from "@backend/services/ai/openRouterClient";

const ALLOWED_MEMORY_TYPES = ["name", "goal", "interest", "topic", "preference"];

/**
 * Formats stored user memories into a system prompt context block.
 *
 * @param {Array<{ memory_type: string, content: string }>} memories
 * @returns {string}
 */
export function formatMemoriesContext(memories) {
  if (!Array.isArray(memories) || memories.length === 0) {
    return "";
  }

  return (
    "\n[USER PROFILE MEMORY]: Here is what you remember about this user from previous chats:\n" +
    memories.map((m) => `- ${m.memory_type.toUpperCase()}: ${m.content}`).join("\n")
  );
}

/**
 * Lists all stored memories for a user, most recently updated first.
 *
 * @param {number} userId
 * @returns {Promise<Array<{ id: number, memory_type: string, content: string, created_at: Date, updated_at: Date }>>}
 */
export async function listUserMemories(userId) {
  const [rows] = await pool.query(
    `SELECT id, memory_type, content, created_at, updated_at
     FROM memories
     WHERE user_id = ?
     ORDER BY updated_at DESC, id DESC`,
    [userId]
  );
  return rows;
}

/**
 * Updates a single memory's content if owned by `userId`.
 * Returns the updated memory row or null if not found/not owned.
 *
 * @param {{ userId: number, memoryId: number, content: string }} params
 * @returns {Promise<{ id: number, memory_type: string, content: string, created_at: Date, updated_at: Date } | null>}
 */
export async function updateUserMemory({ userId, memoryId, content }) {
  const [result] = await pool.query(
    "UPDATE memories SET content = ? WHERE id = ? AND user_id = ?",
    [content, memoryId, userId]
  );

  if (result.affectedRows === 0) {
    return null;
  }

  const [rows] = await pool.query(
    "SELECT id, memory_type, content, created_at, updated_at FROM memories WHERE id = ? AND user_id = ?",
    [memoryId, userId]
  );
  return rows[0] || null;
}

/**
 * Deletes a single memory if owned by `userId`.
 *
 * @param {{ userId: number, memoryId: number }} params
 * @returns {Promise<boolean>}
 */
export async function deleteUserMemory({ userId, memoryId }) {
  const [result] = await pool.query(
    "DELETE FROM memories WHERE id = ? AND user_id = ?",
    [memoryId, userId]
  );
  return result.affectedRows > 0;
}

/**
 * Deletes all stored memories for `userId`.
 *
 * @param {number} userId
 * @returns {Promise<number>} Number of deleted rows
 */
export async function clearUserMemories(userId) {
  const [result] = await pool.query(
    "DELETE FROM memories WHERE user_id = ?",
    [userId]
  );
  return result.affectedRows;
}

/**
 * Asynchronously extracts durable personal facts from a user message
 * and upserts them into the `memories` table.
 *
 * @param {number} userId
 * @param {string} userMessage
 * @param {string} requestId
 * @returns {Promise<void>}
 */
export async function extractAndSaveMemory(userId, userMessage, requestId) {
  try {
    let content = (
      await createChatCompletion({
        model: "openrouter/free",
        timeoutMs: 6000,
        messages: [
          {
            role: "system",
            content: `You are a memory extraction utility. Analyze the user's message and identify any personal facts, preferences, names, interests, or long-term goals.
                        If any are found, respond ONLY with a JSON array of objects representing the memories to save.
                        Each object must have "type" (one of: 'name', 'goal', 'interest', 'topic', 'preference') and "content" (the detailed fact to remember).
                        If no personal information is being shared or declared, respond with exactly: []
                        Do not explain, do not add markdown code blocks, do not output any other text than raw JSON.`,
          },
          { role: "user", content: userMessage },
        ],
      })
    ).trim();

    if (content.includes("```")) {
      const matches = content.match(/\[[\s\S]*\]/);
      if (matches) content = matches[0];
    }

    const extracted = JSON.parse(content);

    if (Array.isArray(extracted) && extracted.length > 0) {
      for (const item of extracted) {
        if (!ALLOWED_MEMORY_TYPES.includes(item.type) || !item.content) {
          continue;
        }

        await pool.query(
          `INSERT INTO memories (user_id, memory_type, content)
           VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE
               content = VALUES(content)`,
          [userId, item.type, item.content]
        );
      }
    }
  } catch (e) {
    logger.warn("Background memory extraction skipped", {
      requestId,
      route: "/api/chat",
      error: e.message,
      provider: "openrouter",
    });
  }
}
