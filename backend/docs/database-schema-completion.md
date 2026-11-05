# Database schema completion and Authentication readiness

> Publication note: local server identifiers and private machine/archive paths have been generalized. Original local evidence is retained outside this source repository.

Completed: 2026-11-03. The remaining forward migrations 000011-000016 have been applied to the existing native `lastbite` database. No server or duplicate database was created during this upgrade.

## Verified native target

- Host: 127.0.0.1:3306, MySQL 8.0.42.
- Server UUID: YOUR_VERIFIED_SERVER_UUID, matching the previously verified local Workbench server.
- Database: lastbite. Migration version: 16. Dirty state: false. Session timezone: +00:00.
- Go db-check succeeded and the running backend /health returned {"database":"up","status":"ok"}.
- Pre-upgrade backup: workspace temporary file `<private-local-directory>/lastbite-before-v16.sql`. This is a local development backup of an empty business dataset; production backups must follow encrypted storage/restore policies.
- Read-only baseline before upgrade: version 10, all nine existing business tables had zero rows. After upgrade those row counts remain zero. No other database was changed.

## Completed inventory

Fourteen domain tables plus schema_migrations (15 total):

| Area | Tables |
|---|---|
| Identity | users, seller_profiles, seller_verification_documents, refresh_tokens |
| Food listings | posts, post_images |
| Reservations | claims |
| Trust/moderation | reviews, reports, user_suspensions |
| Audit/delivery | post_edit_logs, admin_audit_logs, notifications |
| Deferred ML | ml_reports |

The native metadata check verified required named indexes, all 24 foreign-key relationships with non-cascading retention, 38 enforced CHECK constraints and eight integrity triggers. There are 68 named indexes including primary, explicit and FK-support indexes. Every domain table uses InnoDB and utf8mb4.

Run the reproducible read-only verification from backend/ after loading private environment settings:

```powershell
. .\scripts\import-env.ps1
go run ./cmd/db-schema-check --expected-server-uuid=YOUR_VERIFIED_SERVER_UUID
```

The checker returns counts and metadata only, not account/contact/token/identity-document contents. Workbench can display the same tables after refreshing its existing local connection.

## Incremental migration contents

- 000011: ownership-only drafts, published-listing validation, Sell/Free price rules, pickup address/city/area, hidden state, positive limits/version, browse/expiry indexes, seller-profile FK.
- 000012: private storage-key metadata, MIME/size/dimensions/hash, archived image versions and retention-safe references; legacy image_url remains available.
- 000013: encrypted code/key version, idempotency/fingerprint, attempts/lockout, restoration/expiry metadata and widened totals. Order snapshots and terminal status are protected by update triggers. New claim inserts require encrypted-code, idempotency and expiry fields; existing legacy rows retain their original values during upgrade.
- 000014: durable notification/outbox records, dedupe/retry indexes, admin audit and typed/versioned edit-log expansion. Audit history is append-only. Existing TEXT audit values are retained without unsafe JSON casts.
- 000015: collected-order-only reviews, rating/unique-claim/ownership guards, reports with exactly one real FK target, moderation queues and suspension-history metadata.
- 000016: image/post-consistent ML references, result/confidence checks, assessment/failure metadata and retention-safe FKs. No prediction or ML row is generated; ML remains disabled.

Historical migrations 000001-000010 were not rewritten. All new down paths are guarded against discarding populated data; precision/widened money/retention protections may intentionally remain during downgrade. Do not downgrade this native database without a separate reviewed recovery plan.

## Executed validation

- `go test ./... -count=1` passed with actual isolated MySQL integration tests (integration package: 11.118 seconds).
- `go vet ./...` passed.
- Fresh 1->16 SQL migration application passed in isolated schemas.
- Empty-schema 16->10->16 SQL round-trip passed, and legacy version-10 records survived forward upgrade with original URLs, code values and audit text preserved.
- Actual golang-migrate runner applied 10->16 successfully on the isolated server before native application. Its empty isolated schema 16->10->16 round-trip also passed.
- Constraint tests rejected invalid publish, Free prices, missing cooked time, excess stock, wrong seller references, invalid media/storage metadata, bad claim totals, duplicate idempotency, snapshot mutation, excessive attempts, premature reviews, duplicate reviews, invalid report targets, incomplete resolutions, duplicate notification events, audit rewriting/deletion, wrong-image ML links and out-of-range confidence.
- Collected review insertion succeeded. Authentication service registration and phone login passed against the fully upgraded schema. Disabled ML remained empty.
- Native 10->16 application succeeded, then the independent schema checker returned Verified=true and version=16/dirty=false. Go connection and /health checks succeeded against the intended native server.

## Authentication readiness conclusion

**The database is ready for the Authentication module.** Identity/contact uniqueness, account roles/status, pending Seller profiles, private verification-document metadata, hash-only rotating refresh sessions, supporting audit/outbox tables and UTC connections are present and tested.

This is database readiness, not a claim that production HTTP Authentication is complete. Route handlers, JWT/cookies, CSRF, rate limiting, secure admin provisioning, endpoint authorization, notification dispatch and frontend integration still require their module implementation. Claims cap/stock transactions, OTP cryptography/collection, tiered edit services and workers must use the schema contract; schema tests alone do not certify those future services. KYC retention, image limits and other pending business policies remain pending. No payment tables or inference service were introduced.
