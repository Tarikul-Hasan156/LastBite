CREATE TEMPORARY TABLE lastbite_images_down_guard(id INT PRIMARY KEY);
INSERT INTO lastbite_images_down_guard VALUES(1);
INSERT INTO lastbite_images_down_guard SELECT 1 FROM post_images LIMIT 1;
DROP TEMPORARY TABLE lastbite_images_down_guard;
ALTER TABLE post_images DROP CHECK chk_images_reference,DROP CHECK chk_images_storage,DROP CHECK chk_images_size,DROP CHECK chk_images_dimensions,DROP CHECK chk_images_archive,
 DROP INDEX uq_images_storage,DROP INDEX idx_images_gallery,DROP INDEX uq_images_id_post,
 DROP COLUMN storage_key,DROP COLUMN mime_type,DROP COLUMN size_bytes,DROP COLUMN width_px,DROP COLUMN height_px,DROP COLUMN sha256,DROP COLUMN archived_at,
 MODIFY image_url VARCHAR(500) NOT NULL,MODIFY sort_order INT NOT NULL DEFAULT 0,
 DROP FOREIGN KEY fk_images_post_retained,
 ADD CONSTRAINT fk_images_post FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE RESTRICT;
