CREATE TEMPORARY TABLE lastbite_refresh_down_guard (id INT PRIMARY KEY);
INSERT INTO lastbite_refresh_down_guard VALUES (1);
INSERT INTO lastbite_refresh_down_guard SELECT 1 FROM refresh_tokens LIMIT 1;
DROP TEMPORARY TABLE lastbite_refresh_down_guard;
DROP TABLE refresh_tokens;
