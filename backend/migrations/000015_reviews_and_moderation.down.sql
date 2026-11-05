CREATE TEMPORARY TABLE lastbite_moderation_down_guard(id INT PRIMARY KEY);
INSERT INTO lastbite_moderation_down_guard VALUES(1);
INSERT INTO lastbite_moderation_down_guard SELECT 1 FROM reviews LIMIT 1;
INSERT INTO lastbite_moderation_down_guard SELECT 1 FROM reports LIMIT 1;
INSERT INTO lastbite_moderation_down_guard SELECT 1 FROM user_suspensions LIMIT 1;
DROP TEMPORARY TABLE lastbite_moderation_down_guard;
DROP TRIGGER reviews_identity_immutable;DROP TRIGGER reviews_collected_only;
DROP TABLE user_suspensions;DROP TABLE reports;DROP TABLE reviews;
