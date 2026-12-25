-- Preserve append-only semantics while making trigger bodies dump/restore-safe.
DROP TRIGGER IF EXISTS post_edit_logs_no_update;
CREATE TRIGGER post_edit_logs_no_update BEFORE UPDATE ON post_edit_logs FOR EACH ROW BEGIN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Edit history is append-only'; END;
DROP TRIGGER IF EXISTS post_edit_logs_no_delete;
CREATE TRIGGER post_edit_logs_no_delete BEFORE DELETE ON post_edit_logs FOR EACH ROW BEGIN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Edit history is retained'; END;
DROP TRIGGER IF EXISTS admin_audit_logs_no_update;
CREATE TRIGGER admin_audit_logs_no_update BEFORE UPDATE ON admin_audit_logs FOR EACH ROW BEGIN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Admin history is append-only'; END;
DROP TRIGGER IF EXISTS admin_audit_logs_no_delete;
CREATE TRIGGER admin_audit_logs_no_delete BEFORE DELETE ON admin_audit_logs FOR EACH ROW BEGIN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Admin history is retained'; END;
