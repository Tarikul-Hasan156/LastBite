-- Additive Phase 4 support; existing Claim snapshots and history are preserved.
ALTER TABLE claims
 ADD otp_verifier BINARY(32) NULL,
 ADD qr_verifier BINARY(32) NULL,
 ADD handover_proof_hash BINARY(32) NULL,
 ADD handover_proof_expires_at DATETIME(3) NULL,
 ADD handover_post_version INT UNSIGNED NULL,
 ADD KEY idx_claims_reminders(status,post_id,id),
 ADD CONSTRAINT chk_claims_verifiers CHECK((otp_verifier IS NULL AND qr_verifier IS NULL) OR (otp_verifier IS NOT NULL AND qr_verifier IS NOT NULL)),
 ADD CONSTRAINT chk_claims_handover CHECK((handover_proof_hash IS NULL AND handover_proof_expires_at IS NULL AND handover_post_version IS NULL) OR (handover_proof_hash IS NOT NULL AND handover_proof_expires_at IS NOT NULL AND handover_post_version>0));
CREATE TABLE claim_events(
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 claim_id BIGINT UNSIGNED NOT NULL,
 event_type VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 actor_id BIGINT UNSIGNED NULL,
 old_status VARCHAR(32) NULL,
 new_status VARCHAR(32) NOT NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 UNIQUE KEY uq_claim_event(claim_id,event_type),
 KEY idx_claim_events_history(claim_id,id),
 CONSTRAINT fk_claim_event_claim FOREIGN KEY(claim_id) REFERENCES claims(id) ON DELETE RESTRICT,
 CONSTRAINT fk_claim_event_actor FOREIGN KEY(actor_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TRIGGER claims_idempotency_immutable BEFORE UPDATE ON claims FOR EACH ROW
BEGIN
 IF NOT(OLD.idempotency_key<=>NEW.idempotency_key) OR NOT(OLD.request_fingerprint<=>NEW.request_fingerprint) OR NOT(OLD.pickup_code_key_version<=>NEW.pickup_code_key_version) THEN
 SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Claim idempotency and key metadata are immutable';
 END IF;
END;
