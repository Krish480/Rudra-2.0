/**
 * Authentication, Google OAuth & User Profile Service
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] Auth service must only be accessed on the server side.");
}

import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import pool from "@backend/db/db";
import config from "@backend/config/env";

// Pre-generated bcrypt hash used to perform a constant-time comparison
// when the user doesn't exist or has no local password, preventing timing enumeration.
const DUMMY_HASH = bcrypt.hashSync("__rudra_dummy_timing_pad__", 10);

export function signUserToken({ id, username }) {
  return jwt.sign(
    { id, username },
    config.jwt.secret,
    { algorithm: "HS256", expiresIn: "7d" }
  );
}

/**
 * Verifies user credentials (by email or username) in constant time and issues a signed HS256 JWT.
 *
 * @param {{ identifier: string, password: string }} params
 * @returns {Promise<{ ok: true, userId: number, token: string } | { ok: false, status: number, message: string }>}
 */
export async function loginUser({ identifier, password }) {
  const normalizedEmail = identifier.trim().toLowerCase();
  const trimmedUsername = identifier.trim();

  const [users] = await pool.query(
    "SELECT id, username, email, password, auth_provider FROM users WHERE email = ? OR username = ? LIMIT 1",
    [normalizedEmail, trimmedUsername]
  );

  const user = users.length > 0 ? users[0] : null;
  const hashToCompare = user?.password ? user.password : DUMMY_HASH;
  const isMatch = await bcrypt.compare(password, hashToCompare);

  if (user && !user.password) {
    return {
      ok: false,
      status: 400,
      message: "This account uses Google Sign-In. Please continue with Google.",
    };
  }

  if (!user || !isMatch) {
    return { ok: false, status: 401, message: "Invalid credentials" };
  }

  const token = signUserToken({ id: user.id, username: user.username });
  return { ok: true, userId: user.id, token };
}

/**
 * Registers a new local email/password user account with bcrypt hashing.
 *
 * @param {{ username: string, email: string, password: string }} params
 * @returns {Promise<{ ok: true, userId: number } | { ok: false, status: number, field?: string, message: string }>}
 */
export async function registerUser({ username, email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const trimmedUsername = username.trim();

  const [existingUsers] = await pool.query(
    "SELECT id, username, email FROM users WHERE username = ? OR email = ?",
    [trimmedUsername, normalizedEmail]
  );

  if (existingUsers.length > 0) {
    const usernameTaken = existingUsers.some(
      (u) => u.username && u.username.toLowerCase() === trimmedUsername.toLowerCase()
    );
    if (usernameTaken) {
      return {
        ok: false,
        status: 409,
        field: "username",
        message: "This username is already taken. Please choose another.",
      };
    }

    return {
      ok: false,
      status: 409,
      field: "email",
      message: "An account with this email already exists.",
    };
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const [result] = await pool.query(
    "INSERT INTO users (username, email, password, auth_provider) VALUES (?, ?, ?, 'local')",
    [trimmedUsername, normalizedEmail, hashedPassword]
  );

  return { ok: true, userId: result.insertId };
}

/**
 * Fetches authenticated user profile metrics and connected-account status.
 *
 * @param {number} userId
 * @returns {Promise<object | null>}
 */
export async function getUserProfile(userId) {
  const [users] = await pool.query(
    "SELECT id, username, email, avatar_url, auth_provider, google_id, created_at FROM users WHERE id = ?",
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
    email: user.email || null,
    avatarUrl: user.avatar_url || null,
    authProvider: user.auth_provider || "local",
    googleLinked: Boolean(user.google_id),
    joinedAt: user.created_at,
    totalConversations: convCount[0].total,
  };
}

function sanitizeUsernameSeed(name, email) {
  const raw = (name || email.split("@")[0] || "rudra_user")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");

  let seed = raw.slice(0, 20);
  if (seed.length < 3) {
    seed = `user_${seed || "rudra"}`.slice(0, 20);
  }
  return seed;
}

async function generateUniqueUsername(seed) {
  const [exact] = await pool.query("SELECT id FROM users WHERE username = ? LIMIT 1", [seed]);
  if (exact.length === 0) return seed;

  for (let i = 1; i <= 20; i++) {
    const candidate = `${seed}_${i}`.slice(0, 30);
    const [rows] = await pool.query("SELECT id FROM users WHERE username = ? LIMIT 1", [candidate]);
    if (rows.length === 0) return candidate;
  }

  return `${seed.slice(0, 20)}_${crypto.randomBytes(3).toString("hex")}`;
}

/**
 * Authenticates or registers a user via a verified Google OAuth profile.
 *
 * @param {{ googleId: string, email: string, name?: string, avatarUrl?: string }} profile
 * @returns {Promise<{ userId: number, username: string, token: string }>}
 */
export async function loginOrRegisterWithGoogle({ googleId, email, name, avatarUrl }) {
  const normalizedEmail = email.trim().toLowerCase();

  // 1. Existing user matched by google_id
  const [byGoogle] = await pool.query(
    "SELECT id, username, email, avatar_url FROM users WHERE google_id = ? LIMIT 1",
    [googleId]
  );

  if (byGoogle.length > 0) {
    const existing = byGoogle[0];
    if (avatarUrl && avatarUrl !== existing.avatar_url) {
      await pool.query("UPDATE users SET avatar_url = ? WHERE id = ?", [avatarUrl, existing.id]);
    }
    const token = signUserToken({ id: existing.id, username: existing.username });
    return { userId: existing.id, username: existing.username, token };
  }

  // 2. Existing local user matched by verified email → link automatically
  const [byEmail] = await pool.query(
    "SELECT id, username, password FROM users WHERE email = ? LIMIT 1",
    [normalizedEmail]
  );

  if (byEmail.length > 0) {
    const existing = byEmail[0];
    const nextProvider = existing.password ? "both" : "google";
    await pool.query(
      "UPDATE users SET google_id = ?, avatar_url = COALESCE(?, avatar_url), auth_provider = ? WHERE id = ?",
      [googleId, avatarUrl || null, nextProvider, existing.id]
    );
    const token = signUserToken({ id: existing.id, username: existing.username });
    return { userId: existing.id, username: existing.username, token };
  }

  // 3. Brand-new Google user
  const seed = sanitizeUsernameSeed(name, normalizedEmail);
  const username = await generateUniqueUsername(seed);

  const [result] = await pool.query(
    "INSERT INTO users (username, email, password, google_id, avatar_url, auth_provider) VALUES (?, ?, NULL, ?, ?, 'google')",
    [username, normalizedEmail, googleId, avatarUrl || null]
  );

  const token = signUserToken({ id: result.insertId, username });
  return { userId: result.insertId, username, token };
}

/**
 * Links a verified Google account to an already authenticated local user.
 *
 * @param {{ userId: number, googleId: string, email: string, avatarUrl?: string }} params
 * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
 */
export async function linkGoogleAccount({ userId, googleId, email, avatarUrl }) {
  const normalizedEmail = email.trim().toLowerCase();

  const [googleOwner] = await pool.query(
    "SELECT id FROM users WHERE google_id = ? AND id <> ? LIMIT 1",
    [googleId, userId]
  );
  if (googleOwner.length > 0) {
    return { ok: false, error: "google_already_linked" };
  }

  const [users] = await pool.query(
    "SELECT id, email, password FROM users WHERE id = ? LIMIT 1",
    [userId]
  );
  if (users.length === 0) {
    return { ok: false, error: "user_not_found" };
  }

  const user = users[0];
  let emailToSet = user.email;

  if (!emailToSet) {
    const [emailOwner] = await pool.query(
      "SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1",
      [normalizedEmail, userId]
    );
    if (emailOwner.length === 0) {
      emailToSet = normalizedEmail;
    }
  }

  const nextProvider = user.password ? "both" : "google";
  await pool.query(
    "UPDATE users SET google_id = ?, email = ?, avatar_url = COALESCE(?, avatar_url), auth_provider = ? WHERE id = ?",
    [googleId, emailToSet, avatarUrl || null, nextProvider, userId]
  );

  return { ok: true };
}

/**
 * Unlinks a Google account from a user, requiring a local password to prevent lockout.
 *
 * @param {number} userId
 * @returns {Promise<{ ok: true } | { ok: false, status: number, message: string }>}
 */
export async function unlinkGoogleAccount(userId) {
  const [users] = await pool.query(
    "SELECT id, password, google_id FROM users WHERE id = ? LIMIT 1",
    [userId]
  );

  if (users.length === 0) {
    return { ok: false, status: 404, message: "User not found" };
  }

  const user = users[0];
  if (!user.google_id) {
    return { ok: false, status: 400, message: "No Google account is currently linked." };
  }

  if (!user.password) {
    return {
      ok: false,
      status: 400,
      message: "Set a local password before unlinking Google so you don't get locked out.",
    };
  }

  await pool.query(
    "UPDATE users SET google_id = NULL, auth_provider = 'local' WHERE id = ?",
    [userId]
  );

  return { ok: true };
}
