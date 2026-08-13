"use strict";

/**
 * READ-ONLY Index Audit Script — Rudra 2.0
 * Runs SHOW INDEX and EXPLAIN on the actual query patterns in use.
 * No writes. No DDL. No credentials printed.
 *
 * Usage: node scripts/audit-indexes.js
 */

const fs    = require("fs");
const path  = require("path");
const mysql = require("mysql2/promise");

// ── Load .env.local ───────────────────────────────────────────────────────────
const envPath = path.resolve(__dirname, "../.env.local");
if (!fs.existsSync(envPath)) { console.error("[ERROR] .env.local not found"); process.exit(1); }

const envVars = {};
for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
  const t = line.trim();
  if (!t || t.startsWith("#")) continue;
  const eq = t.indexOf("=");
  if (eq === -1) continue;
  envVars[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
}
const DB_NAME = envVars["DB_NAME"];

(async () => {
  let conn;
  try {
    conn = await mysql.createConnection({
      host: envVars["DB_HOST"], user: envVars["DB_USER"],
      password: envVars["DB_PASSWORD"], database: DB_NAME,
    });
    console.log(`[OK] Connected → ${envVars["DB_HOST"]} / ${DB_NAME}\n`);
  } catch (e) { console.error("[ERROR] Connection failed:", e.message); process.exit(1); }

  const sep = () => console.log("─".repeat(70));

  // ── 1. SHOW INDEX on all four tables ────────────────────────────────────────
  for (const table of ["users", "conversations", "messages", "memories"]) {
    sep();
    console.log(`SHOW INDEX FROM ${table}`);
    sep();
    const [idx] = await conn.query(`SHOW INDEX FROM ${table};`);
    console.table(idx.map(r => ({
      Key_name: r.Key_name, Column_name: r.Column_name,
      Non_unique: r.Non_unique, Seq_in_index: r.Seq_in_index,
      Cardinality: r.Cardinality, Null: r.Null,
    })));
  }

  // ── 2. EXPLAIN each real query ───────────────────────────────────────────────
  const EXPLAIN_QUERIES = [
    {
      label: "GET /api/conversations — list user conversations",
      // file: src/app/api/conversations/route.js:59
      sql: "EXPLAIN SELECT * FROM conversations WHERE user_id = 1 ORDER BY created_at DESC",
    },
    {
      label: "GET /api/conversations — COUNT for /api/auth/me",
      // file: src/app/api/auth/me/route.js:37
      sql: "EXPLAIN SELECT COUNT(*) AS total FROM conversations WHERE user_id = 1",
    },
    {
      label: "GET /api/messages/[id] — ownership check",
      // file: src/app/api/messages/[id]/route.js:27-29
      sql: "EXPLAIN SELECT * FROM conversations WHERE id = 1 AND user_id = 1",
    },
    {
      label: "GET /api/messages/[id] — load full conversation messages",
      // file: src/app/api/messages/[id]/route.js:36-38
      sql: "EXPLAIN SELECT * FROM messages WHERE conversation_id = 1 ORDER BY created_at ASC",
    },
    {
      label: "POST /api/chat — ownership check",
      // file: src/app/api/chat/route.js:95-97
      sql: "EXPLAIN SELECT * FROM conversations WHERE id = 1 AND user_id = 1",
    },
    {
      label: "POST /api/chat — first-message check",
      // file: src/app/api/chat/route.js:105-107
      sql: "EXPLAIN SELECT id FROM messages WHERE conversation_id = 1 LIMIT 1",
    },
    {
      label: "POST /api/chat — fetch memories for system prompt",
      // file: src/app/api/chat/route.js:177-179
      sql: "EXPLAIN SELECT memory_type, content FROM memories WHERE user_id = 1",
    },
    {
      label: "POST /api/chat — fetch last 10 messages (DESC by id)",
      // file: src/app/api/chat/route.js:189-191
      sql: "EXPLAIN SELECT role, content FROM messages WHERE conversation_id = 1 ORDER BY id DESC LIMIT 10",
    },
    {
      label: "POST /api/auth/login — lookup user by username",
      // file: src/app/api/auth/login/route.js:18-20
      sql: "EXPLAIN SELECT * FROM users WHERE username = 'testuser'",
    },
    {
      label: "POST /api/auth/register — check username exists",
      // file: src/app/api/auth/register/route.js:16-18
      sql: "EXPLAIN SELECT * FROM users WHERE username = 'testuser'",
    },
    {
      label: "GET /api/auth/me — lookup user by id",
      // file: src/app/api/auth/me/route.js:24-26
      sql: "EXPLAIN SELECT id, username, created_at FROM users WHERE id = 1",
    },
  ];

  for (const q of EXPLAIN_QUERIES) {
    sep();
    console.log(`QUERY: ${q.label}`);
    console.log(`  SQL: ${q.sql}`);
    sep();
    try {
      const [rows] = await conn.query(q.sql);
      console.table(rows.map(r => ({
        id: r.id, select_type: r.select_type, table: r.table,
        type: r.type, possible_keys: r.possible_keys, key: r.key,
        key_len: r.key_len, ref: r.ref, rows: r.rows, Extra: r.Extra,
      })));
    } catch (e) {
      console.error("  [EXPLAIN FAILED]", e.message);
    }
  }

  await conn.end();
  console.log("\n[DONE] Audit complete. No writes performed.");
})();
