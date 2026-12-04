-- =============================================================================
-- Rudra 2.0 — Schema Patch 003
-- Idempotent migration for real email accounts & Google OAuth 2.0 on `users`
--
-- Safe to run multiple times on MySQL 8.0+ without duplicate column/index errors.
--
-- How to apply:
--   mysql -u <user> -p rudra_db < src/backend/db/scripts/patch-003-google-auth.sql
-- =============================================================================

SET @db := DATABASE();

-- 1. Add `email` column
SET @sql := (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email'
        ),
        'SELECT 1',
        'ALTER TABLE users ADD COLUMN email VARCHAR(255) NULL AFTER username'
    )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Add `google_id` column
SET @sql := (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'users' AND COLUMN_NAME = 'google_id'
        ),
        'SELECT 1',
        'ALTER TABLE users ADD COLUMN google_id VARCHAR(255) NULL AFTER password'
    )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Add `avatar_url` column
SET @sql := (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'users' AND COLUMN_NAME = 'avatar_url'
        ),
        'SELECT 1',
        'ALTER TABLE users ADD COLUMN avatar_url TEXT NULL AFTER google_id'
    )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. Add `auth_provider` column
SET @sql := (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'users' AND COLUMN_NAME = 'auth_provider'
        ),
        'SELECT 1',
        'ALTER TABLE users ADD COLUMN auth_provider VARCHAR(32) NOT NULL DEFAULT ''local'' AFTER avatar_url'
    )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. Allow NULL passwords for Google-only accounts
SET @sql := (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'users' AND COLUMN_NAME = 'password' AND IS_NULLABLE = 'YES'
        ),
        'SELECT 1',
        'ALTER TABLE users MODIFY COLUMN password VARCHAR(255) NULL'
    )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 6. Add UNIQUE constraint on `email`
SET @sql := (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.STATISTICS
            WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email' AND NON_UNIQUE = 0
        ),
        'SELECT 1',
        'ALTER TABLE users ADD UNIQUE KEY uk_users_email (email)'
    )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 7. Add lookup index on `email`
SET @sql := (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.STATISTICS
            WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_email'
        ),
        'SELECT 1',
        'ALTER TABLE users ADD INDEX idx_users_email (email)'
    )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 8. Add UNIQUE constraint on `google_id`
SET @sql := (
    SELECT IF(
        EXISTS(
            SELECT 1 FROM information_schema.STATISTICS
            WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'users' AND COLUMN_NAME = 'google_id' AND NON_UNIQUE = 0
        ),
        'SELECT 1',
        'ALTER TABLE users ADD UNIQUE KEY uk_users_google_id (google_id)'
    )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
