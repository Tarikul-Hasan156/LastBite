# Schema gap analysis and implementation plan

Date: 2026-11-03
Status: Approved review baseline. Subsequent first-batch implementation and executed test results are documented in [database-batch-1.md](database-batch-1.md). The original review itself made no application/schema changes.

## 1. Authority and scope

Sources: `Documents/LastBite_Backend_Database_Schema_v1_1_Approved_Decisions.pdf` (10 pages) and its companion Agent Instructions, read in full. These supersede earlier contradictory business defaults. The user's later English-only product decision supersedes the PDF's older bilingual UI baseline. This work does not change frontend architecture.

Binding decisions:

1. Email and/or phone registration; login with either normalized identifier; exactly one role; no public admin registration.
2. At most three `reserved` claims per consumer, checked in a transaction under consumer-row serialization.
3. Omitted Free `max_per_user` defaults to 1; cumulative per-post enforcement prevents splitting reservations to bypass it.
4. Restore stock exactly once on eligible reservation termination; reopen only eligible `sold_out` posts before pickup end. Never reopen closed, cancelled, hidden, or deleted posts.
5. Preserve immutable claim snapshots, private verification evidence, single-use pickup codes, tiered edits and audit records. ML remains disabled and must not block publishing or claiming.

This is a repository review, not certification of the running schema. No database reset, migration execution, production deployment, or schema replacement is authorized by this plan.

## 2. Evidence and current architecture

- Backend is Go 1.25 / Gin / `database/sql` with `go-sql-driver/mysql`.
- `cmd/server/main.go` initializes config, MySQL, router and graceful HTTP shutdown.
- `internal/config/config.go` loads a small environment configuration; no validation, refresh/OTP key configuration, worker configuration or ML flag exists.
- `internal/database/mysql.go` constructs a DSN with string interpolation, enables `parseTime`, sets `loc=UTC`, configures a 25/10 connection pool and retries ping.
- `internal/handler/health.go` checks MySQL; `internal/router/router.go` exposes `/health` and an empty `/api/v1` group.
- `internal/model`, `internal/repository`, `internal/service`, and `internal/middleware` contain placeholders only. No auth, claim, stock restoration, pickup, edit, ML client, or worker implementation exists.
- No existing Go test files were found.
- Compose defines MySQL 8.0, Redis 7, `golang-migrate` and backend. Migration startup is automatic when the full stack starts. There is a named MySQL volume: absence of a running container does not prove absence of stored data.
- MySQL charset/collation is `utf8mb4` / `utf8mb4_unicode_ci`; existing PKs are `BIGINT UNSIGNED AUTO_INCREMENT`.
- Migration history contains seven ordered up/down pairs, 000001 through 000007. Preserve every historical file unchanged.
- No project scaffold ZIP was found outside tooling/dependency directories. The existing checkout is the compatibility baseline.
- No Git repository metadata was found at the project root. Version-control history and a clean commit baseline cannot currently be verified.

Live inspection limits: Docker Desktop's Linux engine pipe was unavailable, including outside the sandbox. Therefore `schema_migrations.version`, dirty state, actual `SHOW CREATE TABLE`, effective MySQL version, row counts, volume contents, data collisions and drift remain unverified. Do not infer that migrations are unused.

Baseline validation: `go test ./...` reported all existing packages with `[no test files]`. This checks compilation, not behavior. `go vet ./...` completed successfully with no diagnostics. No MySQL integration test or migration has been executed during this review.

## 3. Existing migration inventory

| ID | Table | Existing keys and invariants | Important omissions or conflicts |
|---|---|---|---|
| 000001 | users | BIGINT PK; unique nullable email/phone; role/status enums; role-status index; contact CHECK | No normalization implementation; empty strings pass contact CHECK; no preferred language or identifier verification dates; second-precision timestamps |
| 000002 | seller_profiles | Separate PK `id`; unique `user_id`; pending/approved/rejected; verifier FK; verification index | Plaintext `nid`/`license_no`; no private document entity, shop phone/city/area; user FK cascades deletion; address differs from reference naming |
| 000003 | posts | Seller FK to users; sell/free; five categories; DECIMAL price; quantity/window CHECKs; version; soft delete; browse/seller/category indexes | Default live; NOT NULL fields prevent ownership-only drafts; no hidden state; Free can have non-null price; consume-within nullable for live posts; cooked-time rule absent; missing pickup address/city/area and material edit time |
| 000004 | post_images | Post FK; image_url; sort order; cascade on post delete | Public URL instead of versioned storage metadata; no archive, dimensions, MIME, size or fingerprint; cascade conflicts with snapshot retention |
| 000005 | claims | Consumer/post FKs; all required base statuses; JSON snapshot; DECIMAL snapshots; quantity > 0; consumer/post status indexes | Plaintext code; code UNIQUE per post; no attempts/lockout, encryption version, idempotency/fingerprint, stock-restoration marker, expiry date or transactional behavior; total only DECIMAL(10,2) |
| 000006 | post_edit_logs | Actor/post FKs; material flag; post/time index | TEXT before/after; no tier, post version or redaction writer; post deletion cascades audit history |
| 000007 | ml_reports | Specific post/image FKs; states/labels; confidence; model version; visibility | Cascading retention; no confidence-range CHECK, failure code or assessed timestamp; no application feature flag/client yet |

All seven tables use InnoDB and utf8mb4. Existing timestamps are `DATETIME` with `CURRENT_TIMESTAMP`, not `DATETIME(3)`. Existing `loc=UTC` controls Go time parsing; it does not configure the MySQL session time zone.

Missing P0 tables: `seller_verification_documents`, `refresh_tokens`, `reviews`, `reports`, `notifications`, `admin_audit_logs`. `user_suspensions` remains P1 unless the initial suspension workflow needs full history.

## 4. Compatibility and data-risk decisions

### Keep established identifiers and avoid cosmetic rewrites

Retain BIGINT UNSIGNED IDs and the unique `seller_profiles.user_id` relationship. A surrogate seller-profile `id` does not violate one-profile-per-seller semantics; replacing that PK adds unnecessary risk. Preserve `seller_id`, `consumer_id`, `pickup_start`, `pickup_end`, `food_category` and existing JSON `allergens` unless a functional requirement needs a rename. Document mappings to reference names; the reference SQL example must use repository names.

Use the existing collation initially. The PDF proposes `utf8mb4_0900_ai_ci`; a blanket conversion can change comparison/uniqueness behavior and table-lock/rebuild costs. Evaluate identifier collations explicitly after normalization collision analysis. Authentication normalization must not be delegated to a general-purpose collation.

### Expand, backfill, validate, then contract

Do not add restrictive checks/FKs or convert columns until existing rows are checked. Preflight must flag empty contacts, normalized duplicates, Free prices, invalid live-post metadata, invalid snapshots, orphaned/mis-typed actor links, invalid JSON-like audit text and plaintext secrets. Do not print identifying values in diagnostic output; return counts and internal IDs only.

Normalization conflicts require a resolution report, not automatic account merging. Missing pickup/safety metadata cannot be guessed from a seller's present address when historical order context differs. Legacy rows that cannot be safely backfilled need an explicit remediation decision.

Move legacy OTPs to encrypted fields using an application backfill with externally supplied keys. Never embed keys in migration SQL or logs. Keep the old column temporarily for compatibility, cut over readers/writers only after validation, and schedule plaintext removal as a separate reviewed contract migration. Rollback must not recreate plaintext secrets.

Do not blindly cast arbitrary historical audit TEXT to JSON. Preserve the old text and either add typed JSON columns or encode it as JSON strings with a documented representation. Retain before/after history and add redaction rules to future writers.

### Retention and money

Replace cascading evidence deletion with restrictive references where retention requires it. Soft deletion is the normal business operation. Preserve image versions referenced by snapshots; archiving is distinct from deleting files.

Keep unit prices DECIMAL(10,2), widen claim totals to DECIMAL(12,2). Go uses integer minor units or an exact decimal value type, never float64. Check aggregate multiplication/range bounds explicitly. Free post unit_price is NULL; a Free order's accounting snapshot/total is zero, with the type preserved in JSON.

## 5. Ordered implementation batches

Numbering below is proposed, not applied. Recheck the actual database version and any new migrations before reserving IDs. Every batch gets its own up/down pair, compatibility notes and tests. Do not start the full Compose stack to inspect migration status after adding files: its migrate service would apply them automatically.

### Batch 0: Preflight and safe test environment

- Confirm backup/restore procedure and identify development, staging and production environments.
- Start Docker only when available; inspect `schema_migrations` version/dirty flag, MySQL version/settings, `SHOW CREATE TABLE`, indexes and FK definitions read-only.
- Run privacy-safe data preflight checks and compare schema to migration files.
- Establish an isolated MySQL 8 integration database/Compose project with a dedicated disposable volume and explicitly distinct database name. Never reuse the application volume or test via `down -v` on the normal stack.
- Record existing migration checksums; introduce Git/version control before production rollout if not already managed externally.

Exit: known applied history, no unexplained drift, data issues documented, isolated test environment ready.

### Batch 1: Identity and private verification (proposed 000008-000010)

- 000008: additive identity metadata and millisecond timestamp changes after compatibility assessment. Reject empty/whitespace identifiers; design canonical normalized identifiers and uniqueness without silently merging users. Default any language metadata to English for the current product.
- 000009: refresh token family/hash/expiry/revocation/replacement-chain records. Unique token hash; self-reference for replacements; indexes for owner/family/expiry. Enforce single-use rotation transactionally and revoke a reused token's family.
- 000010: private verification document metadata, seller location/shop phone additions, and retention-safe seller/user references. Keep legacy sensitive columns until a reviewed migration/backfill policy permits removing or encrypting them.
- Go: config validation, structured MySQL DSN using driver config, UTC session on every pooled connection, close failed DB handles, exact identity normalization and typed domain models. No raw secrets in serialization or logs.

Exit: fresh/upgrade migrations pass; normalized collisions are handled deliberately; private docs have no public URL path.

### Batch 2: Listings and versioned media (proposed 000011-000012)

- 000011: draft default, nullable incomplete draft fields, hidden state, pickup location snapshot source and material edit timestamp; conditional published-state CHECKs for type/price, quantity/window, storage, consumption time, cooked-time rules.
- Require nonempty mandatory data for published states. Remember MySQL CHECK expressions evaluating UNKNOWN can pass: use explicit `IS NOT NULL` guards rather than nullable comparisons alone.
- Preserve `max_per_user` default 1; validate overrides rather than clamping silently.
- Validate/reconcile seller ownership before strengthening FK to the established unique seller-profile user key; role and approval remain transaction-level checks.
- 000012: storage key/MIME/size/dimensions/archive metadata; gallery index `(post_id, archived_at, sort_order)`; retain legacy image URL during storage-key backfill. Guard snapshot references from cascade deletion.

Exit: incomplete drafts work; invalid publish is rejected; all categories work with ML disabled.

### Batch 3: Reservations and security (proposed 000013)

- Add idempotency key + request fingerprint; unique scope `(consumer_id, idempotency_key)` and define key validity rules. Add encrypted code/nonce/key-version support, attempt count/lockout, restoration marker, terminal times and claim expiry snapshot.
- Widen money totals; validate row-level quantities, nonnegative totals, state/time invariants as supported by MySQL 8.
- Keep old code column until secure application backfill and reader/writer cutover. Do not derive recoverable six-digit codes from unsalted hashes or expose a hash for offline guessing.
- Index consumer/status and consumer/post/status cumulative queries, post/status, and expiry `(status, expires_at, id)` after query-plan validation.

Exit: legacy rows preserved, code conversion strategy tested, idempotency conflict behavior specified.

### Batch 4: Durable domain events and audit (proposed 000014-000015)

- 000014: notifications with unique dedupe key, explicit language, safe payload allowlist, attempts/status/retry timing; append-oriented admin audit records with request correlation; extend post edit logs with tier/version/JSON representation and retention-safe FKs.
- Treat the MySQL notification row as a durable outbox. Commit it with the domain change, then enqueue/send after commit with a retryable dispatcher. Redis enqueue failure must not lose a committed notification or roll back food unnecessarily.
- External SMS/email cannot be assumed exactly once after a timeout; use provider idempotency where available and record uncertain outcomes.
- 000015: reviews with UNIQUE claim, rating bounds and eligibility checks; reports with real conditional target FKs and exactly-one-target CHECK; moderation/status/actor audit.
- Runtime privileges: application can append but not arbitrarily rewrite/delete audit history; schema migration credentials stay separate. Audit data uses an allowlist, not full domain-object serialization.

Exit: moderation and review invariants tested; failed dispatch can resume without duplicate domain events.

### Batch 5: Deferred ML integrity (proposed 000016)

- Add failure/assessment metadata, confidence bounds and version-aware image relationships; remove evidence-destroying cascades where needed.
- Enforce image/report post consistency with a suitable composite FK or explicit same-transaction checks.
- Add `ML_ENABLED=false` default and Noop MLClient; create no predictions or ml_reports rows while disabled. No inference service or model training in this workstream.

### Batch 6: Transactional Go repositories/services

Keep handler > service > repository layering. Domain rules are service operations; all participating repository calls receive the same transaction. Use parameterized SQL, bounded contexts and typed errors.

1. Registration/login: normalize identifiers; reject duplicates safely; hash passwords; no public admin role; seed admin separately; enforce suspended users and seller approval on backend.
2. Claim: lock consumer; resolve idempotent retry and fingerprint mismatch; count reserved claims; enforce cumulative post cap; lock/revalidate seller and post/time; guarded stock decrement; immutable snapshot + secure code + claim + notification outbox; commit together.
3. Terminal transitions: claim must still be reserved; update status/marker and restore exact quantity once. Restore inventory accounting independently from whether reopening is permitted. Reopen only if seller/post/time eligibility still holds. Ended or hidden listings must never become live.
4. Collection: authenticate actual seller owner, lock/revalidate claim, reject lockout, commit invalid-attempt counters even when returning a domain rejection, compare code safely and allow one whole-order transition. Never restore collected stock.
5. Edits: freeze type after first claim, preserve order snapshots; floor total quantity at commitments; optimistic version checks and stock locks; enforce Tier 3 cutoff; append logs and claimant notifications in the same transaction.
6. Reviews/reports/moderation: enforce actor ownership/eligibility; audit approvals, hiding and suspension without exposing private fields.
7. Workers: idempotent expiry/close/dispatch, deterministic notification dedupe and retry. Redis is advisory; no cache-only inventory or active-claim counters.

Before SQL implementation, define one canonical lock order across claim/edit/cancel/collect/approval/suspension, including seller state. Recheck eligibility under locks. Retry recognized deadlocks with a bounded policy and the original idempotency key, not all errors indiscriminately.

## 6. Decisions still requiring explicit treatment

| Topic | Classification | Proposed treatment |
|---|---|---|
| BIGINT IDs | Safe repository-compatible default | Keep existing IDs; ownership checks mandatory |
| UI language | Latest explicit user decision | English-only; do not reintroduce Bengali screens |
| Collation conversion | Engineering proposal / data risk | Keep current general collation pending identifier and collision tests |
| KYC document acceptance/retention | Pending product/legal policy | Model private versioned evidence; no invented deletion schedule or public URLs |
| Images <=5 files, <=5 MB | Proposed policy, not confirmed | Make configurable; confirm before launch; do not hardcode as approved business policy |
| OTP storage | Engineering choice | Propose AES-256-GCM with random nonce, key version, claim-bound authenticated data; separate key from DB/JWT; test rotation and ticket redisplay |
| OTP lockout duration | Unspecified | Configurable; propose 15 minutes for review, not an approved fixed rule |
| Per-post cumulative limit | Text ambiguity | PDF dictionary/workflow mentions reserved quantity; handoff says cumulative across reservations. Propose reserved + collected; cancelled terminal claims release the allowance. Confirm before claim implementation |
| Expired vs no_show | Policy ambiguity | Both release active slot and restore exactly once; distinguish by explicit cancellation/expiry policy, not an invented punitive rule |
| Expiry after material pickup edit | Unspecified | Preserve original snapshot; define whether existing reservation expiry follows its snapshot or edited listing before implementing workers |
| Five failed attempts | Binding threshold, unspecified reset | Specify lockout reset/retry semantics and rate limits before implementing pickup service |

## 7. Migration and rollback contract

- Historical migrations stay byte-for-byte unchanged. No `migrate force`, reset, table recreation, or application-volume deletion to bypass dirty state.
- Each batch is tested from a fresh empty database and from a seeded version-7 legacy schema with representative data.
- MySQL DDL has implicit-commit/operation-specific behavior: do not claim a whole migration is rolled back by a surrounding SQL transaction. Review each ALTER's locking/rebuild impact and test failures on the target version.
- Preflight/backfill can abort on unresolved data instead of discarding it. Make backfill restartable, batched and privacy-safe; restrict writes or use staged dual writes where required.
- Up/down pairs do not imply every rollback is non-destructive. Additive tables with real rows cannot be dropped without explicit data-loss approval; contract/security migrations should refuse an unsafe downgrade with a clear documented guard.
- Prefer application rollback compatible with expanded schema; use a forward corrective migration after production data changes. Do not silently truncate millisecond timestamps or narrow totals on downgrade.
- Take encrypted DB and media backups, verify restore in isolation, record schema version and key availability, and run post-migration row-count/integrity checks before approving production rollout.

## 8. Required test gates

1. Baseline: Go build/tests/vet; actual MySQL 8 version and enforced CHECK support; clean version/dirty state.
2. Fresh up/down/up and legacy-7 upgrade with representative users/posts/claims/media/audit; duplicate-normalization and bad-data preflight failures; row preservation and downgrade refusal where destructive.
3. Email-only, phone-only, both, normalized duplicates, login via either, no public admin, suspended/ownership guards.
4. Three concurrent active reservations allowed, fourth rejected; terminal slot release; Free default 1 and repeated same-post cap.
5. Twenty concurrent consumers for one packet: exactly one reservation, stock never negative. Retry same idempotency key returns same claim; changed payload conflicts.
6. Repeated cancellation/expiry jobs restore once; eligible sold-out reopening; no reopening after time cutoff or for hidden/closed/cancelled/deleted/ineligible seller.
7. Race cancellation/collection and claim/edit; no partial collection; snapshot immutability after price or schedule edits; tier cutoff/audit/outbox.
8. OTP redisplay after encryption, random code generation, five invalid attempts, temporary lockout, correct owner, one successful handover, redacted responses/logs.
9. Collected-only review, one review per claim, report target CHECK, admin role enforcement, private KYC access and audit redaction.
10. ML disabled: zero ml_reports creation, all food categories publish/claim; notification/ML outage does not break core flow.
11. EXPLAIN for browse, per-consumer/post caps, expiry and queues; measured indexes and load results rather than unverified performance claims.

## 9. Review checkpoint

This document is the requested first deliverable. No migration or database-layer implementation is part of this review. Review the compatibility/defaults and ordered batches, then begin with Batch 0 and the first additive migration batch. Seek separate explicit approval only for destructive/irreversible actions and unresolved binding product policies; do not conflate routine reversible coding with production migration authorization.
