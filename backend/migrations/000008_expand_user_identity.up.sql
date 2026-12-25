-- Expand only. Run the read-only identity preflight before upgrading existing data.
-- Canonical columns remain NULL for legacy rows until an explicit reviewed backfill.
ALTER TABLE users
  ADD COLUMN email_normalized VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin NULL,
  ADD COLUMN phone_normalized VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NULL,
  ADD COLUMN identity_normalized_at DATETIME(3) NULL,
  ADD COLUMN preferred_language ENUM('en','bn') NOT NULL DEFAULT 'en',
  ADD COLUMN email_verified_at DATETIME(3) NULL,
  ADD COLUMN phone_verified_at DATETIME(3) NULL,
  ADD UNIQUE KEY uq_users_email_normalized (email_normalized),
  ADD UNIQUE KEY uq_users_phone_normalized (phone_normalized),
  MODIFY COLUMN created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  MODIFY COLUMN updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  ADD CONSTRAINT chk_users_contact_nonblank CHECK (
    (email IS NULL OR CHAR_LENGTH(TRIM(email)) > 0) AND
    (phone IS NULL OR CHAR_LENGTH(TRIM(phone)) > 0)),
  ADD CONSTRAINT chk_users_canonical_contact CHECK (
    identity_normalized_at IS NULL OR email_normalized IS NOT NULL OR phone_normalized IS NOT NULL);
