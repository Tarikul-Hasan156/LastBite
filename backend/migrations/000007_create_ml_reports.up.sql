-- শুধু fruit_vegetable পোস্টের জন্য row তৈরি হবে।
-- ছবি বদলালে নতুন row তৈরি হবে এবং পুরোনোটির is_visible = 0 হবে।
CREATE TABLE ml_reports (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  post_id       BIGINT UNSIGNED NOT NULL,
  image_id      BIGINT UNSIGNED NOT NULL,
  model_version VARCHAR(40) NULL,
  label         ENUM('fresh','rotten') NULL,
  confidence    DECIMAL(5,4) NULL,
  status        ENUM('pending','assessed','low_confidence','failed') NOT NULL DEFAULT 'pending',
  is_visible    TINYINT(1) NOT NULL DEFAULT 1,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ml_post (post_id, is_visible),
  KEY idx_ml_status (status),
  CONSTRAINT fk_ml_post  FOREIGN KEY (post_id)  REFERENCES posts(id) ON DELETE CASCADE,
  CONSTRAINT fk_ml_image FOREIGN KEY (image_id) REFERENCES post_images(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
