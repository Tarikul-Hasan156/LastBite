# Database batch 1: identity and private-verification foundation

Status: implemented for review; application database not migrated. This batch covers 000008-000010 and foundation code only. Posts/claims/collection/moderation/outbox/ML schema work remains in later reviewed batches.

## What changed

- Historical migrations 000001-000007 remain unchanged; [checksum inventory](migration-history.sha256) is verified by a test.
- 000008 adds canonical email/phone keys, verification/language metadata and millisecond user timestamps. Existing raw contact values are preserved; canonical fields remain NULL until reviewed backfill. New registration is blocked while any legacy account is still unnormalized.
- 000009 adds hash-only refresh sessions, expiry/revocation/replacement chains. The repository serializes rotation on the user row. A replay revokes the family, including its replacement token. Raw tokens are not stored.
- 000010 adds private verification metadata and seller contact/location fields. Retains existing profile PK and unique user ID. User deletion is RESTRICT rather than CASCADE; old NID/license columns remain untouched pending a privacy migration.
- MySQL uses structured driver configuration, UTC for every pooled connection, charset options, bounded startup/IO timeouts and cleanup of failed connections. Runtime multi-statements remain disabled; migration/test connections alone enable them.
- Identity normalization, protected domain models, public-account repository and bcrypt authentication service are implemented. No HTTP auth/JWT/cookie/admin endpoint is exposed by this batch.
- Read-only preflight reports only metadata/counts, never raw email/phone/NID/token values. Explicit identity backfill defaults to dry-run and preserves original identifiers.

## Engineering choices

- Canonical email is trimmed and lowercased, ASCII-only, parsed as a bare mailbox; no provider-specific dot/plus rewriting. Internationalized mailboxes require a future explicit policy.
- Bangladesh local mobile numbers normalize to +880. Structurally valid international E.164 is accepted. This is format normalization, not proof that a number exists or is verified.
- Canonical email uses binary utf8mb4 collation; phone uses ascii_bin. General tables keep their existing collation. The existing raw unique indexes remain as additional constraints in this expansion phase.
- Passwords currently use bcrypt cost 12 and 12-72 bytes. This is an engineering default for review, not a historical product decision. Rate limits, token delivery and full HTTP authorization are later work.
- Refresh token hash is SHA-256 in BINARY(32), equivalent to a 64-character hex hash with less storage. Caller must generate raw tokens with crypto/rand; repository rejects short tokens. Session issuance rejects inactive/nonexistent users.
- Supporting both KYC document type values does not finalize which documents the business accepts. There is no upload or approval endpoint yet; acceptance and retention policy remain pending.
- No OTP ciphertext migration, predictions, claim logic or frontend changes are included in this batch.

## Safe local test workflow

Use the separate [compose.test.yml](../compose.test.yml), never the application's Compose file:

```powershell
docker compose -f compose.test.yml up -d --wait
$testPort = (docker compose -f compose.test.yml port mysql-test 3306).Trim().Split(':')[-1]
$env:LASTBITE_TEST_DSN = "root:lastbite-isolated-test-only@tcp(127.0.0.1:$testPort)/lastbite_schema_test?parseTime=true"
go test ./... -count=1
go vet ./...
docker compose -f compose.test.yml --profile tools run --rm migrate-test up
docker compose -f compose.test.yml --profile tools run --rm migrate-test version
```

The test password is deliberately public and only for an isolated test container. MySQL binds a random loopback port, uses tmpfs and has a distinct Compose project. Stopping/removing that test container discards only its ephemeral test data. Do not put real data in it. Tests reject non-loopback/non-test DSNs, create uniquely named test schemas, and clean up only the exact schema created by that test. Unit tests run without Docker; MySQL tests explicitly skip without LASTBITE_TEST_DSN.

## Existing-environment rollout: NOT executed

1. Confirm target environment, backup/restore drill, clean migration version and absence of drift. Ensure MySQL supports the requested checks/collations. Inspect actual schema, constraints and indexes, not just migration filenames.
2. Do not run the normal `docker compose up` casually after adding migrations: its migrate service automatically applies all pending files. Deploy through a deliberate maintenance workflow.
3. Supply DB_HOST/PORT/USER/PASSWORD/NAME securely to the process. Do not pass secrets in shell arguments or print them. Run `go run ./cmd/db-preflight`. Use a read-only account for this command where possible. Resolve invalid contacts/normalization collisions without automatic account merging.
4. Review new migrations. Apply the reviewed forward set through the migration runner using a separate DDL account and private environment configuration. Runtime DB users should not have DDL grants.
5. Stop all identity writers before backfill. `go run ./cmd/identity-backfill` is a no-write dry-run, but uses row locks to validate consistently. It requires a clean migration version >=8. For this initial dataset it scans/locks all users in one transaction; do not run unbounded on a large live dataset. A larger deployment needs a separately reviewed batched strategy.
6. After the dry-run report and backup review, run `go run ./cmd/identity-backfill --apply` in the same maintenance window. It rejects invalid/colliding identifiers and rolls back rather than merging or partially fixing accounts. Restarting after success is safe and returns zero pending rows. Keep legacy display fields unchanged.
7. Run preflight again; require no pending legacy rows, no collision and a clean migration version. Verify application connection UTC, row counts and login behavior before enabling new auth handlers in a later batch.
8. Historical plaintext KYC and OTP fields have NOT been remediated yet. Do not treat this foundation as a production security launch or expose the scaffold as a complete auth API.

## Rollback contract

- Prefer rolling back application code while keeping additive schema.
- Down 000010 refuses to drop populated private documents or non-null added seller metadata. Down 000009 refuses to drop any token rows. Down 000008 refuses to discard canonical/verification/language metadata once populated. A deliberate duplicate-PK error from a `lastbite_*_down_guard` temporary table is the data-loss guard.
- Down migrations retain DATETIME(3) precision and RESTRICT semantics; they deliberately do not restore weaker historical behavior. Up again remains supported.
- MySQL DDL is not one transactional bundle. A guard failure through golang-migrate may leave a dirty migration version; a failed DDL can have partial effects. Stop, inspect actual schema and logs privately, and use a reviewed recovery procedure. Never blindly `migrate force` to bypass the guard.
- Destructive rollback after real data exists requires a separate explicit decision and tested restore plan. No original migration was edited to make rollback easier.

## Test coverage and limits

Covers fresh migrations and guarded down/up, legacy raw data retention, normalization and collisions, email-only/phone-only/both accounts, either-identifier login, public admin rejection, pending seller defaults, suspension rejection, dry-run/backfill idempotence, canonical duplicate protection, private document URL/path constraints, deletion restrictions, domain JSON redaction, hash-only refresh rotation/replay, concurrent rotation replay, per-connection UTC, and historical migration checksums.

These tests do not certify later claim cap/concurrency, sold-out reopening, OTP lockout, tiered edits, notifications, HTTP authorization or production backup/restore. Those remain mandatory later-batch gates from [the approved plan](schema-gap-analysis.md).

## Executed validation record (2026-11-03)

- Docker initial read-only inventory showed no application containers/volumes in the active engine context. This is not proof that no external/other-context production database exists.
- Isolated MySQL server version: 8.0.46. Application Compose was never started and no application database migration was applied.
- `go test ./... -count=1`: passed, including the final blank-contact preflight regression, historical checksum test and MySQL integration scenarios (integration package: 14.640s).
- `go vet ./...`: passed.
- Actual migrate/migrate:v4.17.1 runner: fresh 1->10 passed; empty isolated test schema down 10->7 and up 7->10 passed.
- Read-only preflight command reported migration version 10, dirty=false, time_zone=+00:00 and no private data in its output.
- `go run ./cmd/identity-backfill` on the empty isolated test schema reported `identity_rows=0 applied=false`.
- Early test failures exposed a compile error, a same-ALTER FK-name collision and an incorrectly configured driver charset parameter. Those were corrected before the successful runs. They were not hidden or bypassed by editing historical migrations.
