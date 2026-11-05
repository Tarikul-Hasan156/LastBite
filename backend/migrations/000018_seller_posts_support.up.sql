-- Additive metadata only; preserve all applied migrations and existing records.
ALTER TABLE post_images
 ADD thumbnail_storage_key VARCHAR(512) CHARACTER SET ascii COLLATE ascii_bin NULL,
 ADD UNIQUE KEY uq_images_thumbnail_storage(thumbnail_storage_key),
 ADD CONSTRAINT chk_images_thumbnail CHECK(thumbnail_storage_key IS NULL OR (thumbnail_storage_key LIKE 'posts/%' AND LOCATE('..',thumbnail_storage_key)=0 AND LOCATE(':',thumbnail_storage_key)=0 AND LOCATE(CHAR(92),thumbnail_storage_key)=0));
ALTER TABLE claims
 ADD cancel_without_penalty BOOLEAN NOT NULL DEFAULT FALSE,
 ADD material_change_post_version INT UNSIGNED NULL,
 ADD CONSTRAINT chk_claims_material_version CHECK(material_change_post_version IS NULL OR material_change_post_version>0);
ALTER TABLE post_edit_logs
 MODIFY edited_by BIGINT UNSIGNED NULL,
 ADD actor_kind ENUM('user','system') NOT NULL DEFAULT 'user',
 ADD CONSTRAINT chk_edit_actor CHECK((actor_kind='user' AND edited_by IS NOT NULL) OR (actor_kind='system' AND edited_by IS NULL));
