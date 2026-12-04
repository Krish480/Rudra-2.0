-- =============================================================================
-- Rudra 2.0 — Schema Patch 001
-- Add UNIQUE constraint on memories(user_id, memory_type)
--
-- When to run:
--   Apply ONCE against the live `rudra_db` database before deploying the
--   updated chat route that uses INSERT ... ON DUPLICATE KEY UPDATE.
--
-- Safety pre-check (run first, should return 0 rows):
--   SELECT user_id, memory_type, COUNT(*) AS n
--   FROM memories
--   GROUP BY user_id, memory_type
--   HAVING n > 1;
--
-- If the above returns ANY rows, stop and deduplicate first.
-- If it returns 0 rows, proceed with the ALTER TABLE below.
--
-- How to apply:
--   mysql -u <user> -p rudra_db < src/backend/db/scripts/patch-001-memories-unique.sql
-- =============================================================================

ALTER TABLE memories
    ADD UNIQUE KEY uk_memories_user_type (user_id, memory_type);
