ALTER TABLE post_edit_logs
 MODIFY field_name VARCHAR(80) NOT NULL,
 ADD old_value_json JSON NULL,ADD new_value_json JSON NULL,
 ADD edit_tier TINYINT UNSIGNED NULL,ADD post_version_after INT UNSIGNED NULL,
 MODIFY created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 DROP FOREIGN KEY fk_edit_logs_post,
 ADD CONSTRAINT fk_edit_logs_post_retained FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE RESTRICT,
 ADD CONSTRAINT chk_edit_tier CHECK(edit_tier IS NULL OR edit_tier IN (1,2,3)),
 ADD CONSTRAINT chk_edit_version CHECK(post_version_after IS NULL OR post_version_after>0);
CREATE TABLE notifications(
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,
 channel ENUM('email','sms') NOT NULL,
 recipient VARCHAR(320) NOT NULL,
 preferred_language ENUM('en','bn') NOT NULL DEFAULT 'en',
 template_key VARCHAR(100) NOT NULL,payload JSON NOT NULL,
 dedupe_key VARCHAR(160) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 status ENUM('queued','sending','sent','failed') NOT NULL DEFAULT 'queued',
 attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0,
 provider_message_id VARCHAR(160) NULL,last_error_code VARCHAR(80) NULL,
 next_attempt_at DATETIME(3) NULL,sent_at DATETIME(3) NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
 UNIQUE KEY uq_notifications_dedupe(dedupe_key),
 KEY idx_notifications_retry(status,next_attempt_at,id),KEY idx_notifications_user(user_id,created_at),
 CONSTRAINT fk_notifications_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE RESTRICT,
 CONSTRAINT chk_notifications_payload CHECK(JSON_TYPE(payload)='OBJECT'),
 CONSTRAINT chk_notifications_recipient CHECK(CHAR_LENGTH(TRIM(recipient))>0 AND CHAR_LENGTH(TRIM(dedupe_key))>0),
 CONSTRAINT chk_notifications_sent CHECK(status<>'sent' OR sent_at IS NOT NULL)
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE admin_audit_logs(
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 admin_user_id BIGINT UNSIGNED NOT NULL,action VARCHAR(100) NOT NULL,
 entity_type VARCHAR(80) NOT NULL,entity_id BIGINT UNSIGNED NOT NULL,
 before_state JSON NULL,after_state JSON NULL,request_id VARCHAR(64) NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 KEY idx_admin_audit_actor(admin_user_id,created_at),KEY idx_admin_audit_entity(entity_type,entity_id,created_at),
 CONSTRAINT fk_admin_audit_actor FOREIGN KEY(admin_user_id) REFERENCES users(id) ON DELETE RESTRICT
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TRIGGER post_edit_logs_no_update BEFORE UPDATE ON post_edit_logs FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Edit history is append-only';
CREATE TRIGGER post_edit_logs_no_delete BEFORE DELETE ON post_edit_logs FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Edit history is retained';
CREATE TRIGGER admin_audit_logs_no_update BEFORE UPDATE ON admin_audit_logs FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Admin history is append-only';
CREATE TRIGGER admin_audit_logs_no_delete BEFORE DELETE ON admin_audit_logs FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Admin history is retained';
