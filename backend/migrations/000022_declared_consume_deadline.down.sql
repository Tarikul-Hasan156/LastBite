-- Preserve declared data: an operator must export/resolve it before downgrade.
DROP TEMPORARY TABLE IF EXISTS lastbite_deadline_down_guard;
CREATE TEMPORARY TABLE lastbite_deadline_down_guard(id INT PRIMARY KEY);
INSERT INTO lastbite_deadline_down_guard VALUES(1);
INSERT INTO lastbite_deadline_down_guard SELECT 1 FROM posts WHERE consume_by IS NOT NULL LIMIT 1;
DROP TEMPORARY TABLE lastbite_deadline_down_guard;
ALTER TABLE posts DROP COLUMN consume_by;
