CREATE TEMPORARY TABLE lastbite_phase3_down_guard(id INT PRIMARY KEY);
INSERT INTO lastbite_phase3_down_guard VALUES(1);
INSERT INTO lastbite_phase3_down_guard SELECT 1 FROM post_images WHERE thumbnail_storage_key IS NOT NULL LIMIT 1;
INSERT INTO lastbite_phase3_down_guard SELECT 1 FROM claims WHERE cancel_without_penalty=TRUE OR material_change_post_version IS NOT NULL LIMIT 1;
INSERT INTO lastbite_phase3_down_guard SELECT 1 FROM post_edit_logs WHERE actor_kind='system' LIMIT 1;
DROP TEMPORARY TABLE lastbite_phase3_down_guard;
ALTER TABLE post_edit_logs DROP CHECK chk_edit_actor,DROP COLUMN actor_kind,MODIFY edited_by BIGINT UNSIGNED NOT NULL;
ALTER TABLE claims DROP CHECK chk_claims_material_version,DROP COLUMN cancel_without_penalty,DROP COLUMN material_change_post_version;
ALTER TABLE post_images DROP CHECK chk_images_thumbnail,DROP INDEX uq_images_thumbnail_storage,DROP COLUMN thumbnail_storage_key;
