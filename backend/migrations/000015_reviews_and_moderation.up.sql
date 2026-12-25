CREATE TABLE reviews(
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 claim_id BIGINT UNSIGNED NOT NULL,consumer_user_id BIGINT UNSIGNED NOT NULL,seller_user_id BIGINT UNSIGNED NOT NULL,
 rating TINYINT UNSIGNED NOT NULL,body TEXT NULL,
 status ENUM('visible','hidden') NOT NULL DEFAULT 'visible',
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
 UNIQUE KEY uq_reviews_claim(claim_id),KEY idx_reviews_seller(seller_user_id,status,created_at),
 CONSTRAINT fk_reviews_claim_consumer FOREIGN KEY(claim_id,consumer_user_id) REFERENCES claims(id,consumer_id) ON DELETE RESTRICT,
 CONSTRAINT fk_reviews_consumer FOREIGN KEY(consumer_user_id) REFERENCES users(id) ON DELETE RESTRICT,
 CONSTRAINT fk_reviews_seller FOREIGN KEY(seller_user_id) REFERENCES seller_profiles(user_id) ON DELETE RESTRICT,
 CONSTRAINT chk_reviews_rating CHECK(rating BETWEEN 1 AND 5)
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TRIGGER reviews_collected_only BEFORE INSERT ON reviews FOR EACH ROW
BEGIN
 IF NOT EXISTS(SELECT 1 FROM claims c JOIN posts p ON p.id=c.post_id WHERE c.id=NEW.claim_id AND c.status='collected' AND c.consumer_id=NEW.consumer_user_id AND p.seller_id=NEW.seller_user_id) THEN
 SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Review requires the matching collected order';
 END IF;
END;
CREATE TRIGGER reviews_identity_immutable BEFORE UPDATE ON reviews FOR EACH ROW
BEGIN
 IF OLD.claim_id<>NEW.claim_id OR OLD.consumer_user_id<>NEW.consumer_user_id OR OLD.seller_user_id<>NEW.seller_user_id THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Review ownership is immutable'; END IF;
END;
CREATE TABLE reports(
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 reporter_user_id BIGINT UNSIGNED NOT NULL,target_type ENUM('post','user') NOT NULL,
 target_post_id BIGINT UNSIGNED NULL,target_user_id BIGINT UNSIGNED NULL,
 reason VARCHAR(100) NOT NULL,description TEXT NULL,
 status ENUM('open','in_review','resolved','dismissed') NOT NULL DEFAULT 'open',
 resolved_by BIGINT UNSIGNED NULL,resolution_notes TEXT NULL,resolved_at DATETIME(3) NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
 KEY idx_reports_queue(status,created_at),KEY idx_reports_post(target_post_id,status),KEY idx_reports_user(target_user_id,status),
 CONSTRAINT fk_reports_reporter FOREIGN KEY(reporter_user_id) REFERENCES users(id) ON DELETE RESTRICT,
 CONSTRAINT fk_reports_post FOREIGN KEY(target_post_id) REFERENCES posts(id) ON DELETE RESTRICT,
 CONSTRAINT fk_reports_user FOREIGN KEY(target_user_id) REFERENCES users(id) ON DELETE RESTRICT,
 CONSTRAINT fk_reports_resolver FOREIGN KEY(resolved_by) REFERENCES users(id) ON DELETE RESTRICT,
 CONSTRAINT chk_reports_target CHECK((target_type='post' AND target_post_id IS NOT NULL AND target_user_id IS NULL) OR (target_type='user' AND target_user_id IS NOT NULL AND target_post_id IS NULL)),
 CONSTRAINT chk_reports_resolution CHECK(status NOT IN ('resolved','dismissed') OR (resolved_by IS NOT NULL AND resolved_at IS NOT NULL))
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE user_suspensions(
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,reason_code VARCHAR(80) NOT NULL,reason_text VARCHAR(500) NULL,
 starts_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),ends_at DATETIME(3) NULL,lifted_at DATETIME(3) NULL,
 created_by_admin_id BIGINT UNSIGNED NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 KEY idx_suspensions_user(user_id,lifted_at,ends_at),
 CONSTRAINT fk_suspensions_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE RESTRICT,
 CONSTRAINT fk_suspensions_admin FOREIGN KEY(created_by_admin_id) REFERENCES users(id) ON DELETE RESTRICT,
 CONSTRAINT chk_suspensions_window CHECK(ends_at IS NULL OR ends_at>starts_at),
 CONSTRAINT chk_suspensions_lifted CHECK(lifted_at IS NULL OR lifted_at>=starts_at)
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
