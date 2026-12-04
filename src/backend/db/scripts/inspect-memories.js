/**
 * READ-ONLY Database Inspection Script
 * Rudra 2.0 — memories table safety audit
 *
 * Purpose: Determine whether UNIQUE(user_id, memory_type) is safe to add.
 * Queries executed: SELECT, SHOW, DESCRIBE only.
 * No INSERT, UPDATE, DELETE, ALTER, CREATE, DROP, or TRUNCATE.
 *
 * Uses ONLY built-in Node.js modules + project's existing `mysql2` dependency.
 * Does NOT require dotenv. Parses .env.local manually via fs.
 *
 * Usage:
 *   node src/backend/db/scripts/inspect-memories.js
 */

"use strict";

const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

// ─────────────────────────────────────────────
// 1. Parse .env.local manually (no dotenv needed)
// ─────────────────────────────────────────────
const envPath = path.resolve(__dirname, "../../../../.env.local");

if (!fs.existsSync(envPath)) {
  console.error("[ERROR] .env.local not found at:", envPath);
  process.exit(1);
}

const envContent = fs.readFileSync(envPath, "utf-8");
const envVars = {};

for (const line of envContent.split(/\r?\n/)) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const eqIdx = trimmed.indexOf("=");
  if (eqIdx === -1) continue;
  const key = trimmed.slice(0, eqIdx).trim();
  const val = trimmed.slice(eqIdx + 1).trim();
  envVars[key] = val;
}

// ─────────────────────────────────────────────
// 2. Validate required variables exist
// ─────────────────────────────────────────────
const REQUIRED = ["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME"];
const missing = REQUIRED.filter((k) => !envVars[k]);
if (missing.length > 0) {
  console.error("[ERROR] Missing required variables in .env.local:", missing.join(", "));
  process.exit(1);
}

// ─────────────────────────────────────────────
// 3. Run inspection (async IIFE, CommonJS compat)
// ─────────────────────────────────────────────
(async () => {
  let connection;

  try {
    connection = await mysql.createConnection({
      host: envVars["DB_HOST"],
      user: envVars["DB_USER"],
      password: envVars["DB_PASSWORD"],
      database: envVars["DB_NAME"],
    });
  } catch (err) {
    console.error("[ERROR] Could not connect to MySQL:", err.message);
    process.exit(1);
  }

  const DB_NAME = envVars["DB_NAME"];

  console.log("\n========================================================");
  console.log(" Rudra 2.0 — memories Table Read-Only Inspection");
  console.log(" Host   :", envVars["DB_HOST"]);
  console.log(" User   :", envVars["DB_USER"]);
  console.log(" Database:", DB_NAME);
  console.log("========================================================\n");

  // ── 1. List all tables
  console.log("── [1] All Tables in Database ──");
  const [tables] = await connection.query("SHOW TABLES;");
  console.table(tables);

  // ── 2. Check memories table exists
  const tableNames = tables.map((r) => Object.values(r)[0]);
  if (!tableNames.includes("memories")) {
    console.log("[RESULT] memories table does NOT exist.\n");
    await connection.end();
    process.exit(0);
  }
  console.log("[RESULT] memories table EXISTS.\n");

  // ── 3. DESCRIBE memories
  console.log("── [2] memories Table Columns (DESCRIBE) ──");
  const [columns] = await connection.query("DESCRIBE memories;");
  console.table(columns);

  // ── 4. Full CREATE TABLE definition
  console.log("── [3] Full CREATE TABLE Definition ──");
  const [createDef] = await connection.query("SHOW CREATE TABLE memories;");
  console.log(createDef[0]["Create Table"]);
  console.log();

  // ── 5. Indexes
  console.log("── [4] Indexes on memories ──");
  const [indexes] = await connection.query("SHOW INDEX FROM memories;");
  console.table(
    indexes.map((r) => ({
      Key_name: r.Key_name,
      Column_name: r.Column_name,
      Non_unique: r.Non_unique,
      Seq_in_index: r.Seq_in_index,
      Null: r.Null,
    }))
  );

  // ── 6. Total row count
  console.log("── [5] Total Row Count ──");
  const [[countRow]] = await connection.query(
    "SELECT COUNT(*) AS total_rows FROM memories;"
  );
  console.log("Total rows:", countRow.total_rows, "\n");

  // ── 7. Duplicate (user_id, memory_type) combinations
  console.log("── [6] Duplicate (user_id, memory_type) Groups ──");
  const [dupes] = await connection.query(`
    SELECT
      user_id,
      memory_type,
      COUNT(*) AS occurrences
    FROM memories
    GROUP BY user_id, memory_type
    HAVING COUNT(*) > 1
    ORDER BY occurrences DESC;
  `);
  if (dupes.length === 0) {
    console.log(
      "[RESULT] No duplicates found. All (user_id, memory_type) pairs are unique.\n"
    );
  } else {
    console.log("[RESULT]", dupes.length, "duplicate group(s) found:\n");
    console.table(dupes);
  }

  // ── 8. NULL / invalid value analysis
  console.log("── [7] NULL / Invalid Value Analysis ──");
  const [[nullCheck]] = await connection.query(`
    SELECT
      SUM(user_id IS NULL)     AS null_user_id,
      SUM(memory_type IS NULL) AS null_memory_type,
      SUM(memory_type = '')    AS empty_memory_type,
      SUM(content IS NULL)     AS null_content,
      SUM(content = '')        AS empty_content
    FROM memories;
  `);
  console.table([nullCheck]);

  // ── 9. Distinct memory_type values
  console.log("── [8] Distinct memory_type Values Present ──");
  const [memTypes] = await connection.query(`
    SELECT DISTINCT memory_type, COUNT(*) AS count
    FROM memories
    GROUP BY memory_type
    ORDER BY count DESC;
  `);
  console.table(memTypes);

  // ── 10. Rows per user
  console.log("── [9] Rows Per User ──");
  const [perUser] = await connection.query(`
    SELECT user_id, COUNT(*) AS memory_count
    FROM memories
    GROUP BY user_id
    ORDER BY user_id ASC;
  `);
  console.table(perUser);

  // ── 11. Foreign keys
  console.log("── [10] Foreign Key Constraints (information_schema) ──");
  const [fks] = await connection.query(
    `
    SELECT
      CONSTRAINT_NAME,
      COLUMN_NAME,
      REFERENCED_TABLE_NAME,
      REFERENCED_COLUMN_NAME
    FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = ?
      AND TABLE_NAME = 'memories'
      AND REFERENCED_TABLE_NAME IS NOT NULL;
  `,
    [DB_NAME]
  );
  console.table(fks);

  // ── Summary verdict
  const hasDupes = dupes.length > 0;
  const hasNullUserId = parseInt(nullCheck.null_user_id, 10) > 0;
  const hasNullMemType = parseInt(nullCheck.null_memory_type, 10) > 0;
  const hasEmptyMemType = parseInt(nullCheck.empty_memory_type, 10) > 0;

  console.log("\n========================================================");
  console.log(" SUMMARY VERDICT");
  console.log("========================================================");
  console.log(
    "Duplicates present            :",
    hasDupes ? "YES — cleanup required" : "NO — safe"
  );
  console.log(
    "NULL user_id rows             :",
    hasNullUserId ? "YES — cleanup required" : "NO — safe"
  );
  console.log(
    "NULL memory_type rows         :",
    hasNullMemType ? "YES — cleanup required" : "NO — safe"
  );
  console.log(
    "Empty string memory_type rows :",
    hasEmptyMemType ? "YES — cleanup required" : "NO — safe"
  );
  console.log();

  const safe = !hasDupes && !hasNullUserId && !hasNullMemType && !hasEmptyMemType;
  if (safe) {
    console.log(
      "[VERDICT] UNIQUE(user_id, memory_type) is SAFE to add immediately."
    );
  } else {
    console.log(
      "[VERDICT] UNIQUE(user_id, memory_type) is NOT safe yet. Cleanup required first."
    );
  }
  console.log();

  await connection.end();
})();
