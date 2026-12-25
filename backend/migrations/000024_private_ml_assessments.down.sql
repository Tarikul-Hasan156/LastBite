-- Removing populated assessment metadata would discard evidence: refuse it.
CREATE TEMPORARY TABLE ml24_down_guard(id INT PRIMARY KEY);
INSERT INTO ml24_down_guard VALUES(1);
INSERT INTO ml24_down_guard SELECT 1 FROM ml_reports WHERE generation IS NOT NULL LIMIT 1;
DROP TEMPORARY TABLE ml24_down_guard;
ALTER TABLE ml_reports DROP CHECK chk_ml_probability,DROP CHECK chk_ml_raw_confidence,
 DROP INDEX uq_ml_generation,DROP INDEX idx_ml_dispatch,
 DROP COLUMN generation,DROP COLUMN produce,DROP COLUMN image_sha,DROP COLUMN is_current,
 DROP COLUMN p_rotten,DROP COLUMN raw_confidence,DROP COLUMN notice,DROP COLUMN attempts,
 DROP COLUMN next_attempt_at,DROP COLUMN lease_until,DROP COLUMN work_token;
