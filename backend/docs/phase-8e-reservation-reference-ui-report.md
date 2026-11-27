# Phase 8E — Consumer reservation reference UI

তারিখ: ১৪ নভেম্বর ২০২৬। **Implementation এবং Owner Visual Acceptance আলাদা; নতুন চারটি screen-এর owner acceptance Pending।** Owner-এর latest Phase8E instruction অনুযায়ী Food Details ইতোমধ্যে approved; সেটি redesign করা হয়নি। Existing Phase8A/B/C/D changes preserved; no reset/clean/discard/stage/commit/push.

## Four references and actual implementation

| Screen | Existing integration এবং reference treatment |
|---|---|
| Reservation Success | Centered cream native dialog, dimmed backdrop, green check, prominent heading, snapshot food image/Shop/quantity/exact amount, current pickup/location, reminder, amber **View pickup ticket** এবং secondary **Go to My Reservations**। Fresh success remains mounted when the final portion sells out; closing refreshes public inventory. Replay/lost-response recovery still navigates the existing ticket, never creates another Claim merely by viewing a modal. |
| Active Reservations | Actual `/orders`; header, real-route Active/History navigation, server total, multiple responsive cards, original quantity/amount, current operational pickup/location, status, reminder, ticket action এবং eligible cancellation। Pagination এবং backend maximum-three-active policy unchanged. |
| Reservation History | Actual `/history`; snapshot image/title/Shop, pickup, quantity/amount, semantic status and **View details**। Uses existing collected/cancelled/provider-cancelled/edit-cancelled/no_show/expired states and moderation marker; no invented backend states. |
| Pickup Ticket | Native scrollable modal from list/history plus existing direct `/ticket/:id` route। Both reuse the same authenticated `PickupTicket` component, branded perforated ticket, exact amount, backend OTP/QR, current pickup/location/payment, expandable original information, Refresh এবং eligible Cancel। Full route link remains available from popup. |

### Explicit security-preserving reference difference

Active list-এর right-side preview keeps the ticket-card visual structure but shows **Private pickup code & QR** and a lock instruction instead of automatically fetching/showing credentials. The owner explicitly allowed this choice. Only **View ticket** or the existing private direct route fetches the owner-scoped detail endpoint. Success popup never displays credentials.

Ticket credentials require reserved status, unexpired current pickup end, an elapsed verification lock and actual backend-provided values. The client periodically rechecks its clock; terminal/expired/locked states hide both OTP and QR. Backend ownership, signature, status, eligibility, wrong-Seller, shared five-attempt/15-minute lock, two-step verification and explicit handover remain authoritative and unchanged. The QR uses the actual backend value with a four-module quiet zone; screenshot credentials are explicitly synthetic fixtures, never the reference example or owner credentials. Physical scanning acceptance remains pending.

### Routes, cancellation and snapshots

`/orders` and `/history` are real links with `aria-current`, not duplicated stateful pages. Closing a popup restores focus and refreshes list status; opening the full route uses normal browser history. Shared cancellation code retains the existing explicit native confirmation, CSRF-protected endpoint, busy/error handling and server refresh. Buttons require a reserved Claim before current pickup end; the backend makes the final eligibility decision. Cancellation never modifies local stock optimistically or edits history. Existing exactly-once stock restoration and terminal-state rules remain server-side.

Amounts use the original exact decimal response, not recalculated current food prices. Current operational window is shown via the existing cross-date-safe Asia/Dhaka formatter; expanded original information uses immutable snapshot values. The shared pickup display now includes the end date on cross-day windows; Seller verification/collection logic was not changed.

## Actual screenshot review

Each screen was captured separately at1024×768 for reference comparison. Ticket also has an additional893px-height expanded-content view. Each screen has390px mobile and dark-mode captures. Reference/implementation side-by-side sheets are created individually, not inferred from a single screen. Settled screenshots use reduced-motion rendering; inactive dark-tab contrast is explicitly checked at≥4.5:1, rather than capturing an intermediate color transition.

The first captures exposed inherited ticket top/code margins, oversized original-information `dt` margins, misleading button contrast and an unnecessary refresh-toolbar gap. Scoped CSS corrected these; screenshots were repeated. A new320px test caught12px header overflow with a long signed-in first name. Only these reservation pages at widths≤360px truncate the account label, preserving its full accessible text and notification/menu controls; no global header component was replaced. Scroll/focus tests verify bottom actions at320×568 and844×390, and512px reflow approximates1024px at200% zoom.

Remaining intentional differences: existing global header/logo/footer and established font are preserved; actual photos/content vary; active credentials require View ticket; ticket includes a direct-route link and a larger readable QR with quiet zone; semantic status copy retains **Cancelled by LastBite moderation** and explicitly labels **Cancelled by Consumer**. Decorative leaves are simple local icons rather than copied illustration assets. Longer addresses/cross-date windows/history/statuses naturally wrap. Expanded ticket content is taller than the reference and needs internal scrolling at768px height; bottom actions remain reachable by scroll/keyboard, explicitly tested at narrower/shorter viewports. No pixel equivalence, physical-device or actual OS/browser200% zoom certification is claimed.

## Modified files in this task

- [Reservation UI](../../frontend/src/components/reservation-ui.tsx): shared summary/status/location/cancellation helpers, Success content and Consumer Active/History views.
- [Reservations](../../frontend/src/components/reservations.tsx): integrates shared Success, real Consumer pages, common full/modal ticket and expiry/lock presentation; preserves Seller workflow.
- [Scoped styles](../../frontend/src/app/globals.css): four reference surfaces and responsive/dark/accessibility refinements.
- [Claim response type](../../frontend/src/lib/claims.tsx): optional existing backend `verification_locked_until` field; no new API contract or database field.
- [Phase8E tests](../../frontend/tests/phase8e.spec.ts): eight reference/functional/privacy/status/modal/responsive cases and screenshots.
- [Existing Claim E2E](../../frontend/tests/claims.spec.ts): approved **View pickup ticket** and **Cancelled by Consumer** copy assertions; authorization/stock/OTP/QR/handover assertions retained.
- This report. No backend source, database migration, global header or Food Details component changes.

## Executed tests and failures

| Check | Actual result |
|---|---|
| Targeted Phase8E |8/8 passed22.9s after refinements, including three active cards, denied detail access, all existing terminal states, native cancel dismissal/acceptance, snapshots and cross-date ranges |
| Relevant real Go reservation/security suite |42 passed,0 failed/skipped; integration58.359s. Includes atomic final packet/idempotency/limits, actual HTTP ownership/roles, QR/OTP/two-step/lockout, cancellation/collection races, snapshots/no-shows/updated windows/reminders |
| `go vet ./...` |Passed |
| TypeScript / default ESLint |Passed; no rule suppression |
| Next.js production build |Passed through existing frontend-only Docker staging build |
| Full existing frontend suite |43/43 passed2.7m, including real auth, QR/manual verification, explicit handover, cancellation, exact amounts, previous Food Details and last-portion success regressions |
| Production HTTPS UI |22/22 passed36.3s against refreshed production frontend with synthetic role/UI data; no real registration/reset/owner mutation |
| Final settled visual/contrast rerun |8/8 passed13.9s in production after adding exact-size comparison and reduced-motion/contrast capture assertions; application source unchanged after full43-case run |
| Trusted HTTPS security |10/10 read-only checks passed; TLS/CSRF/role protections retained |

Earlier6-case runs passed before coverage expansion. The expanded suite initially7/8 failed the real320px overflow assertion; initial80px account-label cap remained insufficient with the notification bell. Computed sizing identified the actual offending header/menu bounds;56px cap resolved it, with all controls retained and the assertion unchanged. Existing E2E assertions were adjusted solely for approved display copy. No test limits, ownership checks or business/security rules were weakened.

Local evidence stays outside source control under `D:/LastBite/tmp/`: `phase8e-go.jsonl`, `phase8e-vet.log`, `phase8e-targeted-delivery.log`, `phase8e-tsc-delivery.log`, `phase8e-lint-delivery.log`, `phase8e-staging.log`. Screenshot/contact-sheet directory: `phase8e-visual/`. No private credentials, browser sessions or runtime data are proposed for publication.

## Preservation and Owner retests

Existing documented staging workflow performed a private ignored backup and frontend-only rebuild/recreate. MySQL/Redis/Mailpit identities, user/Claim/post counts and protected account/Seller/KYC/draft comparisons were equal across refresh; schema23 clean/verified and readiness passed. Native database, existing Claim history, account records, migration files and signing/encryption keys were not reset or rotated. Mailpit remains default; no Google SMTP, tunnel, public access, paid service or ML activation. Automated state-changing tests use isolated synthetic fixtures only.

Owner retests, each **Passed / Failed / Pending / Blocked** with optional comment:

| Case | Status | Optional comment |
|---|---|---|
| Success reference appearance; last portion; both navigation actions |Pending| |
| Active cards with multiple reservations, current window and exact original amount |Pending| |
| History card layout, cancellation reasons and immutable original details |Pending| |
| Ticket popup versus direct route; close/Escape/focus and Refresh |Pending| |
| Deliberate synthetic cancellation confirmation and history transition |Pending| |
| Mobile portrait/landscape, dark mode, keyboard and actual200% zoom |Pending| |
| Physical QR/manual OTP, wrong Seller, lockout and explicit handover |Pending; physical access prerequisite remains| |

These tests do not authorize public access or changes to real owner/customer accounts. Owner approval is required before marking the four designs accepted. Food Details approval recorded in the latest instruction is preserved.

## Completion addendum

All approved functional UI integrations are implemented and the scoped automated checks above passed. The four individual comparison sheets were opened and visually reviewed; mobile/dark captures were also inspected. Remaining design differences are documented rather than treated as accepted. No critical business-policy decision was invented; physical/manual acceptance remains Pending.

Food Details component and existing market formatter match the pre-task file hashes. Final Git branch is `main`, HEAD `50446bebc9bd40bcd8b0e7144290830b51a0741e` unchanged.94 status entries include preserved earlier work and stat-only entries;91 content-changed/new files (46 tracked changes,45 untracked),0 staged. Counts describe the whole existing working tree, not files newly authored in8E. No commit/push, history rewrite or destructive Git operation.

Final redacted scan (`phase8e-security.log`):302 source files,14 known private credential values compared with0 matches,0 private/runtime paths, Gitleaks0 findings; original private baseline hashes and43 historical migration-directory entries preserved. Frontend Bengali scan0; `git diff --check` passed. Cloudflared process count0 and optional edge3444 stopped. No new migration or key rotation. Only verified task-owned test frontend/API processes are stopped after verification; test fixtures, databases, volumes, logs and Mailpit inboxes retained. Healthy owner staging remains at `https://localhost:3443`.
