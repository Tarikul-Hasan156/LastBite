CREATE TEMPORARY TABLE freshness_guard(id INT PRIMARY KEY);
INSERT INTO freshness_guard VALUES(1);
INSERT INTO freshness_guard SELECT 1 FROM posts WHERE ml_produce IS NOT NULL LIMIT 1;
INSERT INTO freshness_guard SELECT 1 FROM ml_reports WHERE publication_granted=1 LIMIT 1;
DROP TEMPORARY TABLE freshness_guard;
ALTER TABLE ml_reports DROP INDEX idx_ml_public,DROP COLUMN publication_granted;
ALTER TABLE posts DROP CHECK chk_post_produce,DROP COLUMN ml_produce;
