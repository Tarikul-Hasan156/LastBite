-- Expand encrypted-code storage without rewriting or discarding legacy plaintext codes.
ALTER TABLE claims
 MODIFY pickup_code CHAR(6) NULL,
 MODIFY total_price DECIMAL(12,2) NOT NULL DEFAULT 0,
 ADD pickup_code_ciphertext VARBINARY(255) NULL,
 ADD pickup_code_key_version VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
 ADD pickup_code_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
 ADD code_locked_until DATETIME(3) NULL,
 ADD idempotency_key VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NULL,
 ADD request_fingerprint BINARY(32) NULL,
 ADD stock_restored_at DATETIME(3) NULL, ADD expires_at DATETIME(3) NULL,
 ADD expired_at DATETIME(3) NULL,ADD no_show_at DATETIME(3) NULL,
 MODIFY reserved_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 MODIFY collected_at DATETIME(3) NULL,MODIFY cancelled_at DATETIME(3) NULL,
 MODIFY created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 MODIFY updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
 ADD UNIQUE KEY uq_claims_id_consumer(id,consumer_id),
 ADD UNIQUE KEY uq_claims_idempotency(consumer_id,idempotency_key),
 ADD INDEX idx_claims_consumer_post(consumer_id,post_id,status),
 ADD INDEX idx_claims_expiry(status,expires_at,id),
 ADD CONSTRAINT chk_claims_money CHECK(unit_price_snapshot>=0 AND total_price>=0 AND total_price=unit_price_snapshot*quantity),
 ADD CONSTRAINT chk_claims_snapshot CHECK(JSON_TYPE(post_snapshot)='OBJECT'),
 ADD CONSTRAINT chk_claims_code_storage CHECK((pickup_code IS NOT NULL AND CHAR_LENGTH(pickup_code)=6) OR (pickup_code_ciphertext IS NOT NULL AND OCTET_LENGTH(pickup_code_ciphertext)>=34 AND pickup_code_key_version IS NOT NULL AND CHAR_LENGTH(pickup_code_key_version)>0)),
 ADD CONSTRAINT chk_claims_code_attempts CHECK(pickup_code_attempts<=5),
 ADD CONSTRAINT chk_claims_idempotency CHECK((idempotency_key IS NULL AND request_fingerprint IS NULL) OR (idempotency_key IS NOT NULL AND CHAR_LENGTH(TRIM(idempotency_key))>0 AND request_fingerprint IS NOT NULL)),
 ADD CONSTRAINT chk_claims_restoration CHECK(stock_restored_at IS NULL OR status IN ('cancelled','expired','no_show','cancelled_by_provider','cancelled_due_to_edit')),
 ADD CONSTRAINT chk_claims_collected CHECK(status<>'collected' OR collected_at IS NOT NULL);
CREATE TRIGGER claims_snapshot_immutable BEFORE UPDATE ON claims FOR EACH ROW
BEGIN
 IF NOT (OLD.post_id<=>NEW.post_id) OR NOT (OLD.consumer_id<=>NEW.consumer_id) OR NOT (OLD.quantity<=>NEW.quantity) OR NOT (OLD.unit_price_snapshot<=>NEW.unit_price_snapshot) OR NOT (OLD.total_price<=>NEW.total_price) OR NOT (OLD.post_snapshot<=>NEW.post_snapshot) THEN
 SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Claim ownership, quantity and order snapshot are immutable';
 END IF;
 IF OLD.status<>'reserved' AND NEW.status<>OLD.status THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Terminal claim status is immutable'; END IF;
END;

-- Legacy rows survive upgrade, but no new plaintext-code reservations are accepted.
CREATE TRIGGER claims_secure_insert BEFORE INSERT ON claims FOR EACH ROW
BEGIN
 IF NEW.pickup_code IS NOT NULL OR NEW.pickup_code_ciphertext IS NULL OR NEW.pickup_code_key_version IS NULL OR NEW.idempotency_key IS NULL OR NEW.request_fingerprint IS NULL OR NEW.expires_at IS NULL THEN
 SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='New claims require encrypted code, idempotency and expiry metadata';
 END IF;
END;
