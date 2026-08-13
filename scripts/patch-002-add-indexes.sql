-- =============================================================================
-- Rudra 2.0 — Schema Patch 002
-- Add performance indexes on conversations and messages tables
--
-- Indexes added:
--   1. conversations: idx_conv_user_created (user_id, created_at)
--      Eliminates filesort on sidebar load query:
--        SELECT * FROM conversations WHERE user_id = ? ORDER BY created_at DESC
--
--   2. messages: idx_msg_conv_created (conversation_id, created_at)
--      Eliminates filesort on chat history load query:
--        SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC
--
-- When to run:
--   Apply ONCE against the live `rudra_db` database.
--   Safe to run on a live database — online DDL, no table rebuild required
--   on MySQL 8 InnoDB (ALGORITHM=INPLACE, LOCK=NONE).
--
-- How to apply:
--   node scripts/run-patch-002.js
--   (or: mysql -u <user> -p rudra_db < scripts/patch-002-add-indexes.sql)
--
-- Idempotency:
--   The runner (run-patch-002.js) checks for index existence before applying.
--   Running this SQL file directly twice will error on duplicate index name
--   -- use the runner for idempotent execution.
-- =============================================================================

ALTER TABLE conversations
    ADD INDEX idx_conv_user_created (user_id, created_at);

ALTER TABLE messages
    ADD INDEX idx_msg_conv_created (conversation_id, created_at);
