CREATE TEMPORARY TABLE lastbite_claims_down_guard(id INT PRIMARY KEY);
INSERT INTO lastbite_claims_down_guard VALUES(1);
INSERT INTO lastbite_claims_down_guard SELECT 1 FROM claims LIMIT 1;
DROP TEMPORARY TABLE lastbite_claims_down_guard;
DROP TRIGGER claims_secure_insert;DROP TRIGGER claims_snapshot_immutable;
ALTER TABLE claims DROP CHECK chk_claims_money,DROP CHECK chk_claims_snapshot,DROP CHECK chk_claims_code_storage,DROP CHECK chk_claims_code_attempts,DROP CHECK chk_claims_idempotency,DROP CHECK chk_claims_restoration,DROP CHECK chk_claims_collected,
 DROP INDEX uq_claims_id_consumer,DROP INDEX uq_claims_idempotency,DROP INDEX idx_claims_consumer_post,DROP INDEX idx_claims_expiry,
 DROP COLUMN pickup_code_ciphertext,DROP COLUMN pickup_code_key_version,DROP COLUMN pickup_code_attempts,DROP COLUMN code_locked_until,DROP COLUMN idempotency_key,DROP COLUMN request_fingerprint,DROP COLUMN stock_restored_at,DROP COLUMN expires_at,DROP COLUMN expired_at,DROP COLUMN no_show_at,
 MODIFY pickup_code CHAR(6) NOT NULL;
-- Keep widened totals and timestamp precision; never narrow data on rollback.

