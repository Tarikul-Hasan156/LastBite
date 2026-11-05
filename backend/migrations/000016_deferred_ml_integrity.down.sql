CREATE TEMPORARY TABLE lastbite_ml_down_guard(id INT PRIMARY KEY);
INSERT INTO lastbite_ml_down_guard VALUES(1);
INSERT INTO lastbite_ml_down_guard SELECT 1 FROM ml_reports LIMIT 1;
DROP TEMPORARY TABLE lastbite_ml_down_guard;
ALTER TABLE ml_reports DROP CHECK chk_ml_confidence,DROP CHECK chk_ml_result,
 DROP INDEX idx_ml_visible_version,DROP FOREIGN KEY fk_ml_image_post,DROP FOREIGN KEY fk_ml_post_retained,
 DROP COLUMN failure_code,DROP COLUMN assessed_at,
 ADD CONSTRAINT fk_ml_post FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE RESTRICT,
 ADD CONSTRAINT fk_ml_image FOREIGN KEY(image_id) REFERENCES post_images(id) ON DELETE RESTRICT;
