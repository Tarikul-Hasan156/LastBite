# Phase 4 — Consumer reservations and secure pickup

> Publication note: local server identifiers and private machine/archive paths have been generalized. Original local evidence is retained outside this source repository.

Status: Phase 4 core and the permanent pickup-window advancement restriction are finalized and verified as of 5 November 2026. See the resumed final verification below.

## Approved policies

- At most three active (`reserved`) Claims per Consumer.
- Per-post quantity commitments count both Reserved and Collected Claims, matching Phase 3.
- Five failed pickup attempts lock both OTP and QR verification for exactly 15 minutes per Claim. Shared Redis rate limits supplement the database lock.
- Updated post pickup windows govern collection, reminders and normal no-show processing. Original reservation snapshots remain immutable.
- Missing pickup transitions to `no_show`, never `expired`. No automatic suspension, cancellation fees or penalties are implemented.
- Permanent approved rule: when any active Reserved Claim exists, the Seller cannot advance pickup start or move pickup end earlier. The transactional service returns HTTP 409 `PICKUP_WINDOW_ADVANCEMENT_FORBIDDEN`: "This pickup time cannot be moved earlier because customers have already reserved this food." Without active Reserved Claims, otherwise valid earlier changes remain permitted. Later changes retain notifications, immutable snapshots, penalty-free cancellation and updated scheduling.

## Reservations and inventory

[Claims service](../internal/service/claims.go) reuses the Market transaction/retry helper and the established Consumer → Seller account → Seller profile → Post → Claim lock order. Current locking reads are used after lock acquisition to avoid stale MySQL REPEATABLE READ snapshots. The Consumer row serializes active-count/idempotency operations; the Post row serializes stock and edits. Failed transactions leave stock, snapshots, credentials, audits and outbox events unchanged.

Durable idempotency is scoped by authenticated Consumer plus Idempotency-Key using the existing unique constraint. The fingerprint includes post, quantity and displayed version. Same-key/same-payload retries return the original Claim and credentials; different payloads return 409. A new Service instance reads the same durable records. Frontend pending idempotency metadata is kept in account/post-scoped sessionStorage to recover a lost response across reloads; it contains only a request key, quantity and version, never pickup or authentication secrets.

Prices use decimal strings and checked integer minor-unit multiplication. Snapshots retain post/Seller IDs, food/title/category/type, quantity, exact prices, original pickup window/location, image IDs/URLs, ingredients/allergens/storage/preparation/consume-within declarations and a null ML reference. No ML service is called.

Consumer cancellation and no-show processing restore stock once using `stock_restored_at`, preserve Collected Claims and use the existing reopening helper. Restored stock is publicly available only while the post, account, approval and pickup window remain eligible. Ineligible sold-out inventory becomes Closed rather than violating the database's sold-out stock constraint. No-show inventory is retained for accounting with a Closed post after the pickup window ends. Seller cancellation reuses Phase 3 and records Claim events.

## Pickup security and explicit handover

[Pickup cryptography](../internal/pickup/credentials.go) generates a crypto-random six-digit OTP and a separate random 256-bit QR secret. Verifiers are HMAC-SHA256 values bound to Claim ID and credential kind. Ticket credentials are AES-GCM encrypted with Claim-bound authenticated data; encryption and verifier keys use separate derivation domains from the private pickup key. Plaintext pickup codes are never stored.

Only the owning Consumer's authenticated ticket endpoint returns pickup credentials for a still-reserved, unexpired pickup window. Seller lists/details never include them. QR values contain a Claim ID and secret in a non-URL payload, with no Consumer personal information.

Both verification methods use one [pickup service](../internal/service/claim_pickup.go), the same database attempt counter/15-minute lock and Seller ownership checks. Successful verification leaves the Claim Reserved and returns an in-memory handover confirmation token. Only its keyed hash is stored; it expires after five minutes or at pickup end, whichever is earlier, and is bound to the current post version. The Seller must explicitly confirm complete handover in a second POST. Concurrent/replayed, expired, stale-version and terminal-state confirmations fail safely. No partial collection or electronic payment verification is implemented.

Private historical food photos remain available to the authorized Consumer when their immutable Claim snapshot contains that image ID. This does not make archived images public and does not alter private KYC access.

## Background jobs and notifications

The existing Redis/Asynq worker registers bounded Claim maintenance alongside post closing. No-show processing rechecks state/window under compatible locks and writes inventory, Claim status, event audit and encrypted outbox entries atomically. It never suspends the Consumer.

Reminders are due about one hour before the updated pickup start for reservations made early enough. A durable event/dedupe key includes the operational pickup start, allowing a genuinely rescheduled reminder while preventing duplicate processing for the same window. Late reservations receive confirmation rather than an invented reminder timer.

The existing encrypted SMTP outbox handles Consumer/Seller confirmations, collection/cancellation receipts, reminders and no-show status notifications. Phase 3 edit/provider-cancellation notifications are preserved. No OTP, QR secret or handover token is emailed. Business events are deduplicated; SMTP delivery remains at least once in the event of an uncertain external send, as documented in Phase 2.

## API endpoints

All paths use `/api/v1` and the existing secure-cookie, session, role and CSRF middleware.

| Method | Endpoint | Access |
|---|---|---|
| POST | `/posts/:id/claims` | Consumer; Idempotency-Key, quantity, post_version |
| GET | `/consumer/claims` | Own paginated Active/History |
| GET | `/consumer/claims/:id` | Own private Pickup Ticket |
| POST | `/consumer/claims/:id/cancel` | Own eligible Reserved Claim |
| GET | `/seller/claims` | Own Incoming/History/Today |
| GET | `/seller/claims/:id` | Own reservation detail, no pickup secrets |
| POST | `/seller/claims/:id/verify` | Own Claim; OTP or QR verification |
| POST | `/seller/claims/:id/collect` | Own Claim; explicit handover confirmation token |

The old limited Consumer detail route was replaced rather than duplicated. Errors retain `{error:{code,message,details:{}}}` and never disclose SQL or secrets. Failed attempts commit before returning the safe error response; they are not rolled back accidentally.

## Database and configuration

[Migration 19](../migrations/000019_claim_workflows.up.sql) adds protected verifier/handover metadata, a narrow maintenance index, retained `claim_events` history and immutable idempotency/key metadata enforcement. Its guarded [down migration](../migrations/000019_claim_workflows.down.sql) refuses to discard populated Phase 4 records. Applied migrations 1–18 were not changed.

`PICKUP_SECRET_KEY` is a separate base64-encoded 32-byte secret in ignored private environment settings. `PICKUP_KEY_VERSION=v1`, `PICKUP_LOCK_MINUTES=15`, `CLAIM_COMMITMENT_POLICY=reserved_collected`, `CLAIM_WINDOW_POLICY=current` reflect approved policy; conflicting policies are rejected. Keep this key backed up and stable for existing reservations. Key-ring rotation/re-encryption is not automated; do not replace a live key without a deliberate migration. Missing pickup configuration fails closed for new reservations/pickup while existing Authentication/Post modules remain available.

Development uses the existing native MySQL Workbench server/database. Unit/integration tests use temporary isolated schemas in the existing test MySQL instance; Chrome uses `lastbite_schema_test`, Redis database 1 and Mailpit. No synthetic native accounts, food posts or Claims are created.

## Frontend and modified files

- New shared data/polling/status mapping: [claims.tsx](../../frontend/src/lib/claims.tsx).
- Quantity/confirmation, My Reservations/history, private ticket, cancellation, Incoming Reservations, Today's Pickup Schedule, OTP/QR verification and explicit handover: [reservations.tsx](../../frontend/src/components/reservations.tsx).
- Existing screens connected through [food-details.tsx](../../frontend/src/components/food-details.tsx), [seller.tsx](../../frontend/src/components/seller.tsx), [lastbite.tsx](../../frontend/src/components/lastbite.tsx), [auth.tsx](../../frontend/src/lib/auth.tsx), [market.tsx](../../frontend/src/lib/market.tsx) and [globals.css](../../frontend/src/app/globals.css).
- Backend additions: [config](../internal/config/claims.go), [model](../internal/model/claims.go), [repository](../internal/repository/claims.go), [reservation service](../internal/service/claims.go), [pickup/cancellation service](../internal/service/claim_pickup.go), [maintenance](../internal/service/claim_jobs.go), [handler](../internal/handler/claims.go), [cryptography](../internal/pickup/credentials.go).
- Integrations: [router](../internal/router/router.go), [media handler](../internal/handler/market.go), [image locking reads](../internal/repository/market.go), [post editing](../internal/service/posts.go), [Seller cancellation](../internal/service/post_lifecycle.go), [Asynq](../internal/jobs/posts.go), [outbox](../internal/maildelivery/outbox.go), [server](../cmd/server/main.go), [schema verifier](../cmd/db-schema-check/main.go).
- Tests: [functional/concurrency](../tests/integration/claims_test.go), [HTTP/security](../tests/integration/claims_http_test.go), [crypto](../internal/pickup/credentials_test.go), [money/transitions](../internal/service/claims_unit_test.go), [Chrome workflows](../../frontend/tests/claims.spec.ts); existing authentication/post test harness and browser assertions updated for the implemented reservation feature.

The existing English-only Haldi/cream/ink design, ticket styling, navigation, mobile layouts and themes are retained. Camera QR scanning uses the browser BarcodeDetector/media APIs when supported and falls back to manual OTP. Camera permissions/device scanning cannot be fully verified in headless tests; QR credential verification and manual entry are tested separately.

## Deferred scope and deployment verification

- Earlier-pickup policy is finalized: active Reserved Claims permanently prevent advancement. No automatic cancellation, Claim-status change, new penalty or special no-show grace timer is introduced.
- Production SMTP/domain delivery and native initial Admin private provisioning remain deployment configuration requirements.
- No payment gateway, platform settlement/refunds/commission, delivery, ML inference, SMS/phone OTP, password reset, automated no-show suspension or unrelated analytics.
- Physical camera scanning and production-load/long-duration worker operation require deployment/device validation.

## Executed verification

Final results and native migration verification are recorded in the Bengali completion report below.

## চূড়ান্ত completion report — ৪ নভেম্বর ২০২৬

**মূল Phase 4 functionality এবং final approved permanent pickup-window restriction implemented। Final verification results নিচে সংরক্ষিত।**

1. **Reservation:** eligible Consumer quantity বেছে Sell/Free food reserve করতে পারে। Active Claim limit ৩ এবং per-post Reserved + Collected cumulative quantity limit backend-এ enforced।
2. **Atomic inventory:** compatible row locks, current reads, version checks ও transactional writes ব্যবহার করা হয়েছে। ২ জন এবং ২০ জন একই শেষ প্যাকেট reserve করার পরীক্ষায় ঠিক একজন সফল হয়েছে। Stock negative হয়নি।
3. **Idempotency:** Consumer-scoped durable key/fingerprint একই request-এর পুনরাবৃত্তিতে একই Claim ফিরিয়ে দেয়। Conflicting payload rejected। Browser-এ server commit হওয়ার পর response হারিয়ে যাওয়ার simulation-এ retry করে duplicate ছাড়াই আগের ticket ফিরে পাওয়া গেছে।
4. **OTP/QR:** crypto-random OTP এবং আলাদা random QR secret, keyed Claim-bound verifier ও authenticated encryption রয়েছে। পাঁচবার ভুল হলে দুই পদ্ধতিই ১৫ মিনিট locked থাকে।
5. **Collection:** credential verification-এর পর Claim Reserved থাকে। Seller আলাদা Confirm handover action করলে Collected হয়। Wrong Seller, replay, expired proof, stale post version ও concurrent double collection rejected।
6. **Consumer cancellation:** শুধু owner-এর eligible Reserved Claim cancel হয়। Material edit cancellation-এ `cancelled_due_to_edit` ব্যবহার হয়; fee/penalty নেই। Seller এবং Consumer notification outbox-এ যায়।
7. **Restoration:** stock একবারই ফেরে। Valid Sold-out post Live হয়; expired, hidden, cancelled, deleted বা ineligible Seller-এর inventory পুনরায় প্রকাশিত হয় না। Collected commitment অক্ষত থাকে।
8. **Lifecycle:** approved labels অনুযায়ী Reserved, Collected, Cancelled, Missed Pickup, Cancelled by Seller এবং Cancelled After Update ব্যবহৃত হয়। `expired` নতুন কোনো timer-এ ব্যবহার করা হয়নি।
9. **No-show:** pickup end পেরিয়ে Reserved Claim `no_show` হয়। Repeated processing idempotent; collected/cancelled order পরিবর্তিত হয় না; Consumer স্বয়ংক্রিয়ভাবে suspended হয় না।
10. **Notifications:** confirmation, new reservation, cancellation, collection, one-hour reminder, material edit, provider cancellation ও missed-pickup status events existing encrypted outbox-এ যুক্ত। SMTP failure-এ core reservation rollback হয় না; queued delivery retry হয়। Updated pickup start-এর reminder নতুন dedupe key পায়।
11. **Files:** backend/frontend modified files-এর clickable তালিকা উপরের section-এ আছে। Existing modules rebuild করা হয়নি। এই workspace-এ Git metadata নেই; কোনো destructive Git operation করা হয়নি।
12. **Database:** backup-এর পর existing native MySQL 8.0.42 `lastbite`-এ migration **19** applied। Server UUID `YOUR_VERIFIED_SERVER_UUID`; schema verifier `Verified=true`, `Dirty=false` জানিয়েছে। Existing migration 1–18 পরিবর্তন করা হয়নি। Native domain tables এখনো empty; কোনো synthetic native users/posts/Claims যোগ করা হয়নি।
13. **APIs:** Consumer create/list/detail/cancel এবং Seller list/detail/verify/collect routes complete। আগের placeholder route প্রতিস্থাপন করা হয়েছে; duplicate route নেই। Endpoint table উপরে দেওয়া আছে।
14. **Executed tests:** `go test ./... -count=1 -timeout=180s` passed; final full integration package **123.868 seconds**। `go vet ./...`, frontend typecheck, ESLint source/tests/config scan এবং production build passed। Full Chrome suite **৮/৮ passed**, প্রায় **১.৮ মিনিট**। Manual OTP, QR verification, explicit handover, cancellation, response-loss recovery, English UI, desktop/mobile layout, Light/Dark modes এবং prior Authentication/Post/hydration regressions covered। Reminder retry/rescheduling, migration rollback/reapply, historical photo access ও HTTP authorization পরীক্ষাও passed।
15. **Blocked / unverified:** Active Reserved Claim থাকলে pickup start বা end আগে এগিয়ে নেওয়া স্থায়ীভাবে নিষিদ্ধ; এই policy-তে approval আর বাকি নেই। Physical camera/device scanning এবং production SMTP deliverability/production-load worker soak testing unverified। Native initial Admin provisioning-এর private account settings ও production SMTP configuration প্রয়োজন।
16. **Next phase readiness:** tested core reservation, inventory ও handover foundation পরবর্তী development module-এর জন্য প্রস্তুত। Production launch-এর আগে deployment/device configuration validation শেষ করতে হবে। Payment gateway, commission/refunds, delivery, ML, SMS/phone OTP, password reset, automated no-show suspension ও unrelated analytics deferred/excluded।

### Final runtime checks

- Native backend: `http://127.0.0.1:8080/health` → database up, status ok.
- Frontend: `http://localhost:3000` → HTTP 200.
- Frontend API proxy: `/api/v1/posts` → successful empty native inventory response.
- Updated backend is running with the existing native database and Redis infrastructure. The separate browser-test backend remains isolated on port 18080/database `lastbite_schema_test`/Redis DB 1.

### Verification boundaries

Automated tests do not prove physical camera capture or production deliverability/load. Chrome tests verify manual OTP and QR credential submission, not a hardware camera. No production email provider or payment system was configured. Full-suite fixture failures from exhausted isolated rate counters and old development inbox pagination were corrected at the test layer: only isolated Redis DB 1 auth test counters were reset, and mail lookup now searches by test recipient. Native Redis DB 0, sessions, queues, data and security limits were preserved.

## Interrupted finalization audit — 5 November 2026

The interrupted work was inspected before further changes. Git metadata is absent in this workspace. The permanent service guard, stable HTTP 409 code `PICKUP_WINDOW_ADVANCEMENT_FORBIDDEN`, Seller editor message, timestamp-preservation fix, atomicity/concurrency tests and precise `.form-error[role=alert]` browser assertion were already present and were preserved. The last guard adjustment also covers any retained draft record with active reservations, before the ordinary draft material-edit early return.

Previous attempts are not treated as proof of completion: one full Go run during parallel checks timed out after four minutes; that run did not pass. Browser attempts initially encountered timing/selector failures; the subsequent sequential run passed all eight scenarios. The prior production build passed. The unfinished requirement was final full verification of the preserved source and recording its results.

On resumption, targeted MySQL policy/race/Tier 2 integration tests passed in 20.029 seconds. They cover earlier start/end rejection, unchanged snapshots/status/cancellation flags and audit/outbox counts on rejection, permitted earlier edits when no Reserved Claims remain (including Cancelled/Collected history), concurrent Claim/edit serialization, later edits, material-edit cancellation and reminder rescheduling. The successful final full-suite results are recorded below.

## Final approved pickup-window policy — verified 5 November 2026

**Phase 4 pickup-window finalization is complete. No product-policy approval remains pending.**

### Permanent behavior

- One or more active `reserved` Claims prohibit advancing the existing pickup start **or** moving pickup end earlier. HTTP 409 uses `PICKUP_WINDOW_ADVANCEMENT_FORBIDDEN` and the English message: "This pickup time cannot be moved earlier because customers have already reserved this food."
- The check runs within the existing Post transaction after compatible account/profile/Post/Claim locking. A changed reservation lock set is retried. Version validation and the Claim-creation transaction prevent an earlier edit and an incompatible reservation from both committing.
- With no active Reserved Claims, otherwise-valid earlier edits remain allowed. Cancelled/Collected history alone does not trigger the advancement restriction. Existing quantity commitments and other validation still apply.
- Rejected changes roll back atomically: Post version/window, Claim status/snapshot/cancellation flags, audit/event counts and notification/outbox counts remain unchanged. There is no automatic cancellation, new no-show penalty or grace timer.
- Permitted later pickup edits retain immutable original snapshots, updated operational windows, affected-Consumer notifications, penalty-free cancellation and reminder rescheduling.
- The Seller editor displays the stable English rejection and preserves stored seconds/milliseconds when a datetime-local field is untouched. An ordinary save therefore cannot accidentally advance a stored pickup time through rounding.

### Finalization files

The interrupted implementation in these files was inspected and retained; this resume did not recreate completed modules or rewrite the working source.

| File | Finalization change |
|---|---|
| [posts.go](../internal/service/posts.go) | Permanent transactional guard and stable business error; no pending-policy branch |
| [claims_test.go](../tests/integration/claims_test.go) | Start/end rejection, atomic side effects, no-Reserved cases and simultaneous reservation/edit tests |
| [seller.tsx](../../frontend/src/components/seller.tsx) | English rejection and untouched timestamp precision |
| [claims.spec.ts](../../frontend/tests/claims.spec.ts) | Specific form-error selector, unchanged reservation assertions, successful untouched save and exact submitted timestamp checks |
| [consumer-claims-phase-4.md](./consumer-claims-phase-4.md) | Preserved Phase 4 report, interrupted-run audit and final executed results |

### Actual verification after resuming

Heavy checks were run sequentially. Tests used temporary isolated MySQL schemas or the existing browser-test database/Redis DB 1; native application data was not modified or reset. No migration was added or edited, and Phase 5 was not started.

| Check | Result |
|---|---|
| Targeted policy, reservation/edit races, later edits, material cancellation and reminder scheduling | **Passed**; integration package 20.029 seconds |
| `go test ./... -count=1 -timeout=10m` | **Passed**, all packages; full integration package 91.788 seconds |
| `go vet ./...` | **Passed** |
| `npm run typecheck` | **Passed** |
| `npm run lint` | **Passed**; explicit application/test/config ESLint scan also passed |
| `npm run build` | **Passed**; production compilation, TypeScript and page generation completed |
| Full Chrome suite on `http://localhost:3001` | **8/8 passed**, approximately 1.1 minutes |

Chrome verification includes the real forbidden Seller edit, unchanged Claim/window, successful save without timestamp rounding, Consumer/Seller authentication, private documents, post publishing, reservation response-loss recovery, OTP/QR handover, cancellation, public browsing/mobile layout and hydration/theme regression.

The earlier four-minute Go timeout remains a failed/incomplete historical attempt, not a passed test. It was superseded by the successful full run above. During this resume an additional build invocation was refused because the original build already held the Next.js build lock; the running build was left intact and its successful completion was verified. That refusal was not counted as a successful build.

The current source was compiled into the isolated test backend before the final Chrome run. No synthetic native data, destructive Git/database operation, applied-migration rewrite or Native MySQL reset occurred. Git metadata remains absent, so no Git diff/commit was fabricated.

### Final completion summary (বাংলা)

- Interruption-এর আগেই permanent guard, stable error, editor timestamp fix এবং policy/browser tests লেখা হয়েছিল। সেগুলো অক্ষত রাখা হয়েছে।
- Resume-এর পর targeted tests, full Go suite, vet, typecheck, ESLint, production build এবং সর্বশেষ binary-তে ৮/৮ Chrome tests সফলভাবে সম্পন্ন হয়েছে। Actual results এই report-এ সংরক্ষিত।
- Active Reserved Claim থাকলে pickup start/end আগে নেওয়া স্থায়ীভাবে নিষিদ্ধ। Reserved Claim না থাকলে অন্যান্য নিয়ম মেনে earlier edit করা যায়। Permitted later edits ও existing notification/cancellation/scheduling behavior কাজ করছে।
- Snapshot, Claim status বা native application data পরিবর্তন করা হয়নি; নতুন migration প্রয়োজন হয়নি।
- **Phase 4 implementation ও pickup-window policy finalization সম্পূর্ণ।** এই policy-তে unresolved issue নেই। আগের deployment limitations—physical camera/device validation, production SMTP deliverability, native Admin private provisioning এবং production-load worker validation—আলাদা deployment কাজ হিসেবে বহাল আছে; সেগুলোর unverified status পরিবর্তন করা হয়নি।
