-- Refuse to discard populated canonical/verification metadata. Prefer an app rollback.
-- A duplicate primary-key error is an intentional downgrade guard; inspect the runbook.
CREATE TEMPORARY TABLE lastbite_identity_down_guard (id INT PRIMARY KEY);
INSERT INTO lastbite_identity_down_guard VALUES (1);
INSERT INTO lastbite_identity_down_guard
  SELECT 1 FROM users WHERE email_normalized IS NOT NULL OR phone_normalized IS NOT NULL
  OR identity_normalized_at IS NOT NULL OR email_verified_at IS NOT NULL
  OR phone_verified_at IS NOT NULL OR preferred_language <> 'en' LIMIT 1;
DROP TEMPORARY TABLE lastbite_identity_down_guard;
ALTER TABLE users
  DROP CHECK chk_users_canonical_contact,
  DROP CHECK chk_users_contact_nonblank,
  DROP INDEX uq_users_email_normalized,
  DROP INDEX uq_users_phone_normalized,
  DROP COLUMN email_normalized, DROP COLUMN phone_normalized,
  DROP COLUMN identity_normalized_at, DROP COLUMN preferred_language,
  DROP COLUMN email_verified_at, DROP COLUMN phone_verified_at;
-- DATETIME(3) deliberately remains: do not truncate timestamps on rollback.
