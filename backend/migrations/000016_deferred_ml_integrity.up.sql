-- Structure only. No inference, prediction jobs or report rows are created here.
ALTER TABLE ml_reports
 ADD failure_code VARCHAR(80) NULL,ADD assessed_at DATETIME(3) NULL,
 MODIFY created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 MODIFY updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
 DROP FOREIGN KEY fk_ml_post,DROP FOREIGN KEY fk_ml_image,
 ADD CONSTRAINT fk_ml_post_retained FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE RESTRICT,
 ADD CONSTRAINT fk_ml_image_post FOREIGN KEY(image_id,post_id) REFERENCES post_images(id,post_id) ON DELETE RESTRICT,
 ADD INDEX idx_ml_visible_version(post_id,is_visible,created_at),
 ADD CONSTRAINT chk_ml_confidence CHECK(confidence IS NULL OR confidence BETWEEN 0 AND 1),
 ADD CONSTRAINT chk_ml_result CHECK(status NOT IN ('assessed','low_confidence') OR (label IS NOT NULL AND confidence IS NOT NULL AND model_version IS NOT NULL AND CHAR_LENGTH(TRIM(model_version))>0 AND assessed_at IS NOT NULL));
