# Phase 3 — Seller verification and food posts

> Publication note: local server identifiers and private machine/archive paths have been generalized. Original local evidence is retained outside this source repository.

Implemented on 2026-11-03. Existing authentication, native MySQL server and applied migrations 1–17 were preserved. This workspace has no Git metadata; no repository reset or initialization was performed.

## Implemented behavior

- Sellers view/update their own shop contact/location information and see pending, approved or rejected status and rejection reason. Approved shop name/address changes are refused pending an approved re-verification policy.
- Admins list applications with pagination, review details and existing private documents, and approve/reject pending applications. Rejection requires a reason. Decisions, audit records and encrypted notification outbox entries commit together. Repeated identical decisions do not duplicate notifications. Reapplication is not implemented.
- Real drafts, publishing, Sell/Free posts and all five database categories. Publishing requires an active email-verified approved Seller, complete required food/pickup/storage/consume-within information, positive exact decimal Sell price and at least one image. Cooked food requires preparation time. Free per-user limit defaults to one. Draft location is refreshed from the shop profile until publication; published pickup locations remain historical snapshots.
- Food photos are validated by decoded content (JPEG/PNG/WebP), bounded by byte/pixel limits, oriented and re-encoded to remove metadata, resized, compressed and thumbnailed. Random public media keys are separate from private KYC. Failed database writes discard only their newly created files; removed image metadata/files remain archived for history. Draft/archived images require owner/Admin access. Public media requires an active verified approved Seller.
- Full replacement post edits require the current version. Transactions lock consumers (ascending IDs), Seller account/profile, post and existing claims, retrying deadlocks and changes to the reservation lock set. Ownership is checked before image processing.
- Tier 1 changes preserve order snapshots. Tier 2 changes preserve reserved/collected commitments and per-user commitments. Tier 3 is locked inclusively from pickup start minus 30 minutes. Material edits record the Edited marker, reserved-claim cancellation eligibility and durable deduplicated email notifications. Collected orders are not changed.
- Sell/Free becomes immutable after any Claim. Remaining stock derives from the quantity delta without floating-point money arithmetic. Sold-out status follows zero remaining stock; eligible stock restoration has a reusable reopening contract for the next Claim module.
- Seller cancellation transitions existing reserved claims to provider-cancelled without penalty, restores each reservation's stock only once, notifies affected consumers and preserves collected records. Delete without reserved claims soft-deletes. Delete with reserved claims cancels first and preserves the post.
- An Asynq worker/scheduler uses the existing Redis connection. Every minute it closes expired live/sold-out posts in bounded batches, with system audit records. The operation is idempotent. Public inventory excludes expired, cancelled, closed, hidden and draft posts even before the worker runs.
- Seller dashboard/profile/editor, image management, Admin review queue/audit viewer and public browsing/details now use APIs. No Claim creation or pickup action is simulated by the new food detail screen. English UI, existing colors/layout and light/dark theme remain.
- ML stays disabled. No predictions or fake ML reports are generated.

## Endpoints

All paths below use `/api/v1` and existing session, role and CSRF middleware as applicable.

| Method | Path | Purpose |
|---|---|---|
| GET, PUT | `/seller/profile` | Own profile |
| GET, POST | `/seller/posts` | Own paginated list, create draft |
| GET, PUT, DELETE | `/seller/posts/:id` | Own detail, versioned edit, soft delete/cancel |
| POST | `/seller/posts/:id/cancel` | Versioned cancellation |
| POST | `/seller/posts/:id/images` | Multipart `image` plus `version` |
| DELETE | `/seller/posts/:id/images/:image?version=N` | Archive image |
| GET | `/admin/sellers?status=pending&page=1&limit=20` | Paginated applications |
| GET | `/admin/sellers/:seller` | Application and private document links |
| POST | `/admin/sellers/:seller/approve` | Approve, JSON `{}` |
| POST | `/admin/sellers/:seller/reject` | Reject, JSON `reason` |
| GET | `/admin/sellers/:seller/documents/:document` | Existing private document endpoint |
| GET | `/admin/posts/:id/edit-logs` | Admin audit values and metadata |
| GET | `/posts` | Public paginated available inventory and filters |
| GET | `/posts/:id` | Public non-draft detail, including unavailable status |
| GET | `/media/posts/:name` | Authorized media serving |

Post PUT is a full representation, not PATCH. Include current `version`; price is a decimal JSON string or null. Optional `image_order` lists every active image ID once. API outputs BIGINT identifiers as strings. Version conflicts return 409. No endpoints create Consumer reservations.

## Database/configuration

[Migration 18](../migrations/000018_seller_posts_support.up.sql) adds thumbnail references, Claim material-change/cancel eligibility metadata and explicit system/user audit actor information. Prior migration files were not edited. Its down migration refuses removal when new metadata/system records are populated.

Native Workbench server: `127.0.0.1:3306`, MySQL 8.0.42, `lastbite`, UUID `YOUR_VERIFIED_SERVER_UUID`. Migration 18 was applied after a local backup; the read-only schema checker reported version 18, clean history and verified indexes/constraints/foreign keys. Native domain tables were empty; no test users/claims were inserted there. Browser and integration fixtures use isolated MySQL schemas only.

Configuration examples are in the root `.env.example`: `PUBLIC_MEDIA_ROOT`, `MAX_IMAGE_BYTES` (5242880), `MAX_POST_IMAGES` (5), `MAX_IMAGE_SIDE` (1600), `THUMBNAIL_SIDE` (400), `ML_ENABLED=false`. Retain existing JWT, encryption key, database and Redis settings. Private secrets belong in ignored environment settings. Public media is ignored by version control and must be backed up together with database references. Existing private KYC storage remains separate.

Notification delivery reuses the encrypted database outbox and configurable SMTP provider. Local Mailpit is a development inbox. Production SMTP/domain credentials and delivery monitoring are still required. Outbox dispatch tests use a test mail provider; browser verification uses Mailpit.

## Important next-phase contracts

The Claim module must use the same transaction lock order, recheck post eligibility/version, snapshot current price/food data, atomically consume stock and set sold-out at zero. Restore stock once using `stock_restored_at`; use `RestoredPostState` only when the Seller/account/post remain eligible. Honour `cancel_without_penalty` and `material_change_post_version`. This phase does not implement Consumer cancellation UI/API, reservation creation or pickup collection.

An exact anchor and lead time for an approaching consume-within warning are not specified. No threshold was invented. The approved cooked-food/room-temperature warning beyond four hours and clear allergen display are implemented; Seller declarations do not establish food safety. Approved identity-change/re-verification and rejected-Seller reapplication policies also remain pending.

## Main source changes

- Backend model/config: `internal/model/market.go`, `internal/config/market.go`.
- Persistence/domain: `internal/repository/market.go`, `internal/service/market.go`, `internal/service/posts.go`, `internal/service/post_lifecycle.go`.
- HTTP/security: `internal/handler/market.go`, `internal/router/router.go`, `internal/middleware/auth.go`.
- Processing/delivery: `internal/storage/images.go`, `internal/jobs/posts.go`, `internal/maildelivery/outbox.go`, `internal/ml/client.go`, `cmd/server/main.go`.
- Metadata verification: `cmd/db-schema-check/main.go`, migrations `000018_seller_posts_support.up.sql`/`.down.sql`.
- Frontend: `src/lib/market.tsx`, `src/lib/auth.tsx`, `src/lib/data.ts`, `src/components/seller.tsx`, `admin.tsx`, `browse.tsx`, `food-details.tsx`, `lastbite.tsx`, `ui.tsx`, `src/app/globals.css`.
- Tests: `internal/storage/images_test.go`, `internal/service/market_test.go`, `tests/integration/market_test.go`, updated authentication integration harness, frontend `tests/auth.spec.ts`/`frontend.spec.ts`.

See the final validation record below for executed results. The core next development module is Consumer Claims and Pickup; the policy/configuration items above remain explicit prerequisites for their affected features and production launch.

## Executed validation

- `go test ./... -count=1 -timeout=120s`: passed, including real isolated MySQL integration schemas and existing authentication tests. The final full integration run completed in about 58 seconds.
- `go vet ./...`: passed. Additional targeted integration tests passed after the Admin audit response was expanded.
- Upload tests passed for JPEG, PNG and WebP, invalid/oversized content, pixel/resize/thumbnail handling, EXIF/GPS marker removal, safe paths and rollback cleanup. The WebP fixture is from the Go x/image test data with its BSD license retained alongside it.
- Publication tests passed for every supported category, exact decimal prices, Free default limit, invalid price/quantity/window, required safety fields and the approved four-hour warning.
- Isolated MySQL tests passed for approval/rejection, approval idempotency, audit/outbox writes and delivery abstraction, approved identity protection, ownership, optimistic conflicts (including simultaneous editors), commitment preservation, material cancellation eligibility, one-time cancellation restoration, collected-order preservation, expiry idempotency and migration 18 down/up on empty fixtures.
- `npm run typecheck`, `npm run lint`, `npm run build`: passed. These checks compile the real API screens and preserve the established Next.js build.
- `LASTBITE_E2E_URL=http://localhost:3001 npx playwright test`: all six Chrome scenarios passed (47.7 seconds), including registration/email verification/refresh/logout, role-spoof rejection, pending-Seller restrictions/private documents, English-only auth, Admin approval → upload → publish → public detail → cancel, and real API browsing/saved-food/mobile widths 390/320.
- An extra browser scenario extends the Seller workflow to the Admin post audit viewer; its final result is recorded below.
- Native `http://localhost:3000` returned 200; its `/api/v1/posts` proxy returned the expected empty inventory from native `lastbite`. Updated backend runs on 8080, isolated test backend on 18080. No synthetic users, posts or claims were inserted in native `lastbite`.

Limits of verification: production SMTP/deliverability and long-duration worker scheduling under production load are not verified. Worker startup and the idempotent closing operation are checked; upcoming Claim/Pickup integrations remain deferred. Repeated browser runs exhausted the isolated Redis DB 1 rate counters once; only that database's `lastbite:auth:limit:*` test counters were removed before a clean successful suite. Native Redis DB 0, sessions, queues and security limits were preserved.

Final additional Chrome check: the Seller workflow plus Admin audit viewer passed (1 scenario, 18.4 seconds). The viewer displays actor, material-change indicator and previous/new values. The final running backend includes this endpoint. Initial native Admin provisioning still requires the owner's private `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` settings through the existing seed command; browser-test Admin credentials are isolated fixtures and are not native accounts.
