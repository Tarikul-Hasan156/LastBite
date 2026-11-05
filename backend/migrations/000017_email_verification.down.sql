CREATE TEMPORARY TABLE lastbite_email_down_guard(id INT PRIMARY KEY);
INSERT INTO lastbite_email_down_guard VALUES(1);
INSERT INTO lastbite_email_down_guard SELECT 1 FROM email_verification_tokens LIMIT 1;
DROP TEMPORARY TABLE lastbite_email_down_guard;
DROP TRIGGER users_role_immutable;DROP TRIGGER users_email_required;
DROP TABLE email_verification_tokens;

