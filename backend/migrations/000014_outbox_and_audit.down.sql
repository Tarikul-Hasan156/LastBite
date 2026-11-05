CREATE TEMPORARY TABLE lastbite_audit_down_guard(id INT PRIMARY KEY);
INSERT INTO lastbite_audit_down_guard VALUES(1);
INSERT INTO lastbite_audit_down_guard SELECT 1 FROM notifications LIMIT 1;
INSERT INTO lastbite_audit_down_guard SELECT 1 FROM admin_audit_logs LIMIT 1;
INSERT INTO lastbite_audit_down_guard SELECT 1 FROM post_edit_logs LIMIT 1;
DROP TEMPORARY TABLE lastbite_audit_down_guard;
DROP TRIGGER admin_audit_logs_no_delete;DROP TRIGGER admin_audit_logs_no_update;
DROP TRIGGER post_edit_logs_no_delete;DROP TRIGGER post_edit_logs_no_update;
DROP TABLE admin_audit_logs;DROP TABLE notifications;
ALTER TABLE post_edit_logs DROP CHECK chk_edit_tier,DROP CHECK chk_edit_version,
 DROP COLUMN old_value_json,DROP COLUMN new_value_json,DROP COLUMN edit_tier,DROP COLUMN post_version_after,
 DROP FOREIGN KEY fk_edit_logs_post_retained,
 ADD CONSTRAINT fk_edit_logs_post FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE RESTRICT;
