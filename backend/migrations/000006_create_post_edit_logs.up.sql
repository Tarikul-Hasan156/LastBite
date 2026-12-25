CREATE TABLE post_edit_logs (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  post_id     BIGINT UNSIGNED NOT NULL,
  edited_by   BIGINT UNSIGNED NOT NULL,
  field_name  VARCHAR(60) NOT NULL,
  old_value   TEXT NULL,
  new_value   TEXT NULL,
  is_material TINYINT(1) NOT NULL DEFAULT 0,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_edit_logs_post (post_id, created_at),
  CONSTRAINT fk_edit_logs_post FOREIGN KEY (post_id)   REFERENCES posts(id) ON DELETE CASCADE,
  CONSTRAINT fk_edit_logs_user FOREIGN KEY (edited_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
