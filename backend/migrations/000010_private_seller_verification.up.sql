-- Preserve the established seller_profiles.id PK and unique user_id relationship.
ALTER TABLE seller_profiles
  ADD COLUMN shop_phone VARCHAR(20) NULL,
  ADD COLUMN city VARCHAR(120) NULL,
  ADD COLUMN area VARCHAR(120) NULL,
  MODIFY COLUMN verified_at DATETIME(3) NULL,
  MODIFY COLUMN created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  MODIFY COLUMN updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  DROP FOREIGN KEY fk_seller_user,
  ADD CONSTRAINT fk_seller_user_retained FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT;
CREATE TABLE seller_verification_documents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  seller_user_id BIGINT UNSIGNED NOT NULL,
  document_type ENUM('trade_license','nid') NOT NULL,
  private_storage_key VARCHAR(512) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL,
  submitted_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  archived_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_verification_storage (private_storage_key),
  KEY idx_verification_seller (seller_user_id, archived_at, submitted_at),
  CONSTRAINT fk_verification_seller FOREIGN KEY (seller_user_id) REFERENCES seller_profiles(user_id) ON DELETE RESTRICT,
  CONSTRAINT chk_verification_size CHECK (size_bytes > 0),
  CONSTRAINT chk_verification_key CHECK (
    private_storage_key LIKE 'verification/%' AND
    LOCATE('..',private_storage_key)=0 AND LOCATE(':',private_storage_key)=0 AND
    LOCATE(CHAR(92),private_storage_key)=0 AND CHAR_LENGTH(private_storage_key)>13),
  CONSTRAINT chk_verification_archive CHECK (archived_at IS NULL OR archived_at >= submitted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Legacy nid/license_no are retained unchanged pending the approved privacy backfill.

