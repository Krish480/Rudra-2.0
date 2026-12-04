/**
 * Conversation & Message Persistence Service
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] Conversation service must only be accessed on the server side.");
}

import pool from "@backend/db/db";

export const MAX_CONVERSATIONS_PER_USER = 100;

/**
 * Creates a new conversation for the given user if under the per-user quota.
 *
 * @param {number} userId
 * @returns {Promise<{ ok: true, conversationId: number } | { ok: false, status: number, message: string }>}
 */
export async function createConversation(userId) {
  const [[countRow]] = await pool.query(
    "SELECT COUNT(*) AS total FROM conversations WHERE user_id = ?",
    [userId]
  );

  if (countRow.total >= MAX_CONVERSATIONS_PER_USER) {
    return {
      ok: false,
      status: 403,
      message: `Conversation limit reached (max ${MAX_CONVERSATIONS_PER_USER}). Please delete older chats first.`,
    };
  }

  const [result] = await pool.query(
    "INSERT INTO conversations (user_id, title) VALUES (?, ?)",
    [userId, "New Chat"]
  );
  return { ok: true, conversationId: result.insertId };
}

/**
 * Lists all conversations belonging to the given user, newest first.
 *
 * @param {number} userId
 * @returns {Promise<Array<{ id: number, title: string, created_at: Date }>>}
 */
export async function listConversations(userId) {
  const [rows] = await pool.query(
    "SELECT id, title, created_at FROM conversations WHERE user_id = ? ORDER BY created_at DESC",
    [userId]
  );
  return rows;
}

/**
 * Renames an owned conversation. Returns false if not found or not owned.
 *
 * @param {{ userId: number, conversationId: number, title: string }} params
 * @returns {Promise<boolean>}
 */
export async function renameConversation({ userId, conversationId, title }) {
  const [result] = await pool.query(
    "UPDATE conversations SET title = ? WHERE id = ? AND user_id = ?",
    [title, conversationId, userId]
  );
  return result.affectedRows > 0;
}

/**
 * Deletes an owned conversation (messages cascade via FK). Returns false if not found or not owned.
 *
 * @param {{ userId: number, conversationId: number }} params
 * @returns {Promise<boolean>}
 */
export async function deleteConversation({ userId, conversationId }) {
  const [result] = await pool.query(
    "DELETE FROM conversations WHERE id = ? AND user_id = ?",
    [conversationId, userId]
  );
  return result.affectedRows > 0;
}

/**
 * Fetches all messages for an owned conversation in chronological order.
 * Returns null if the conversation does not exist or is not owned by `userId`.
 *
 * @param {{ userId: number, conversationId: number }} params
 * @returns {Promise<Array<{ id: number, role: string, content: string, created_at: Date }> | null>}
 */
export async function getConversationMessages({ userId, conversationId }) {
  const [conversations] = await pool.query(
    "SELECT id FROM conversations WHERE id = ? AND user_id = ?",
    [conversationId, userId]
  );

  if (conversations.length === 0) {
    return null;
  }

  const [messages] = await pool.query(
    "SELECT id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
    [conversationId]
  );

  return messages;
}
