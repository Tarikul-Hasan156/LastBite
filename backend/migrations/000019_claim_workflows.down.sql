CREATE TEMPORARY TABLE lastbite_claim_down_guard(id INT PRIMARY KEY);
INSERT INTO lastbite_claim_down_guard VALUES(1);
INSERT INTO lastbite_claim_down_guard SELECT 1 FROM claim_events LIMIT 1;
INSERT INTO lastbite_claim_down_guard SELECT 1 FROM claims WHERE otp_verifier IS NOT NULL OR handover_proof_hash IS NOT NULL LIMIT 1;
DROP TEMPORARY TABLE lastbite_claim_down_guard;
DROP TRIGGER claims_idempotency_immutable;
DROP TABLE claim_events;
ALTER TABLE claims DROP CHECK chk_claims_handover,DROP CHECK chk_claims_verifiers,DROP KEY idx_claims_reminders,DROP COLUMN otp_verifier,DROP COLUMN qr_verifier,DROP COLUMN handover_proof_hash,DROP COLUMN handover_proof_expires_at,DROP COLUMN handover_post_version;
