CREATE TABLE email_verification_tokens (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,
 token_hash BINARY(32) NOT NULL,
 expires_at DATETIME(3) NOT NULL,
 used_at DATETIME(3) NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 UNIQUE KEY uq_email_verification_hash(token_hash),
 KEY idx_email_verification_user(user_id,used_at,expires_at),
 CONSTRAINT fk_email_verification_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE RESTRICT,
 CONSTRAINT chk_email_verification_expiry CHECK(expires_at>created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Latest product decision: required email for new accounts; retain any legacy phone-only rows.
CREATE TRIGGER users_email_required BEFORE INSERT ON users FOR EACH ROW
BEGIN
 IF NEW.email IS NULL OR NEW.email_normalized IS NULL OR CHAR_LENGTH(TRIM(NEW.email_normalized))=0 THEN
 SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Email is required for new accounts';
 END IF;
END;
CREATE TRIGGER users_role_immutable BEFORE UPDATE ON users FOR EACH ROW
BEGIN
 IF OLD.role<>NEW.role THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Account role is immutable'; END IF;
END;
