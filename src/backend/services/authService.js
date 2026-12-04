/**
 * Authentication & User Profile Service
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] Auth service must only be accessed on the server side.");
}

import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import pool from "@backend/db/db";
import config from "@backend/config/env";

// Pre-generated bcrypt hash used to perform a constant-time comparison
// when the username doesn't exist, preventing timing-based enumeration.
const DUMMY_HASH = bcrypt.hashSync("__rudra_dummy_timing_pad__", 10);

/**
 * Verifies user credentials in constant time and issues a signed HS256 JWT.
 *
 * @param {{ username: string, password: string }} params
 * @returns {Promise<{ ok: true, userId: number, token: string } | { ok: false }>}
 */
export async function loginUser({ username, password }) {
  const [users] = await pool.query(
    "SELECT id, username, password FROM users WHERE username = ?",
    [username]
  );

  const user = users.length > 0 ? users[0] : null;
  const hashToCompare = user ? user.password : DUMMY_HASH;
  const isMatch = await bcrypt.compare(password, hashToCompare);

  if (!user || !isMatch) {
    return { ok: false };
  }

  const token = jwt.sign(
    { id: user.id, username: user.username },
    config.jwt.secret,
    { algorithm: "HS256", expiresIn: "7d" }
  );

  return { ok: true, userId: user.id, token };
}

/**
 * Registers a new user account with bcrypt hashing.
 *
 * @param {{ username: string, password: string }} params
 * @returns {Promise<{ ok: true, userId: number } | { ok: false, status: number, message: string }>}
 */
export async function registerUser({ username, password }) {
  const [existingUser] = await pool.query(
    "SELECT id FROM users WHERE username = ?",
    [username]
  );

  if (existingUser.length > 0) {
    return {
      ok: false,
      status: 409,
      message: "Registration failed. Please try a different username.",
    };
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const [result] = await pool.query(
    "INSERT INTO users (username, password) VALUES (?, ?)",
    [username, hashedPassword]
  );

  return { ok: true, userId: result.insertId };
}

/**
 * Fetches authenticated user profile metrics.
 *
 * @param {number} userId
 * @returns {Promise<object | null>}
 */
export async function getUserProfile(userId) {
  const [users] = await pool.query(
    "SELECT id, username, created_at FROM users WHERE id = ?",
    [userId]
  );

  if (users.length === 0) {
    return null;
  }

  const user = users[0];
  const [convCount] = await pool.query(
    "SELECT COUNT(*) as total FROM conversations WHERE user_id = ?",
    [userId]
  );

  return {
    id: user.id,
    username: user.username,
    email: `${user.username.toLowerCase()}@rudra.ai`,
    joinedAt: user.created_at,
    totalConversations: convCount[0].total,
  };
}
