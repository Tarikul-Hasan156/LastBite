# Phase 8L — Reviews, Reporting and Global Page Transitions

Date: 2026-11-20. Implementation and automated checks are distinct from **Owner Visual Pending**, **Owner Manual Pending** and physical-device acceptance. No production-readiness claim is made.

## Baseline and approved scope

Repository `D:/LastBite/lastbite`, branch `main`, HEAD `50446bebc9bd40bcd8b0e7144290830b51a0741e`. Baseline: 130 Git status entries, zero staged. Existing uncommitted Phase 8A–K work is retained. Source hashes/status were saved before edits in `../../../tmp/phase8l-baseline/`.

The supplied five original references were identified by content: A Write a Review, B Review Submitted, C Report Food, D Report Seller, E Report Submitted. The attached instruction snapshot, Phase 8E/H/J/K reports, actual review/report handlers/services/models, reservation/history integration, public Shop, Next routing/layout and installed Next template documentation were inspected. A template-based remount was deliberately avoided because it would reset client state and persistent navigation.

No new backend subsystem, business rule, migration, authentication scheme, dependency or generated mockup image was introduced. No commit/push/reset/clean, database reset, Redis flush, volume deletion, signing-key rotation, Gmail SMTP, Cloudflare activation, public deployment, paid service or ML work was performed.

## Five independent UI states

| Reference | Implementation / actual integration | Deliberate differences and acceptance |
|---|---|---|
| A — Write a Review | Authenticated Consumer `/reviews/:claimID`, reached through the existing collected ticket's eligibility-aware action. Original food snapshot/photo/title/shop/pickup, actual collected timestamp where returned, five native radio stars, optional text, submit/cancel/back. | Existing approved Header preserved. Actual metadata and full Dhaka pickup dates replace illustrative values. Existing 10,000-character UI review limit is retained rather than pretending the reference's 500 is the backend contract. Owner Visual/Manual Pending. |
| B — Review Submitted | Centered confirmation, actual returned/owner-reconciled rating and body, rating-only message when body is blank, original food image and Shop, Reservations and actual canonical public Shop links. Refresh reads the existing owner review; it never creates another record. | Safe public Shop can subsequently become unavailable and shows its existing unavailable state. A hidden own review remains viewable privately with an explicit hidden-status note; public moderation policy is unchanged. Owner Visual/Manual Pending. |
| C — Report Food | Native scrollable cream dialog over the actual approved Food Details page; real public food/Shop summary, reason radios, optional comments, pending/error, cancel/close, submit. | No reason preselected initially; selection is required. Verified marker identifies the Seller beside Shop name, not a food-safety certification. Report input contract is one 100-character reason string; comments share that limit. Owner Visual/Manual Pending. |
| D — Report Seller | Same reporting implementation over the actual Phase 8K Shop, real name/photo/public pickup area/verification, two-column desktop reasons and one-column mobile, comments and actions. Also retains the existing Seller-report entry on Food Details. | Unsupported rescued totals, followers, response speed and trust scores omitted. No redesign of the Shop hero/listings/reviews. Owner Visual/Manual Pending. |
| E — Report Submitted | Authoritative API success opens centered shield/check confirmation in the existing dialog lifecycle, actual target type and returned numeric report ID if supplied, relevant Back to Food/Shop/Home actions. | Confirmation remains a modal state so the originating context/focus can be restored; it is not a new disconnected page or persisted local success URL. Numeric `#ID` is shown without an invented reference prefix. No reference is shown if absent. No guaranteed investigation deadline. Owner Visual/Manual Pending. |

Statuses A–E: **Implemented**. Automated evidence and final staging captures are recorded below. Owner approval is required separately for every image.

## Review security, publication and recovery

Existing `GET/POST /consumer/claims/:id/review` and the owner-only claim detail are reused. `SessionGate` protects the Consumer route; the backend remains authoritative for role, ownership, active/verified account, collected status, integer 1–5 and one-review-per-claim. The existing ticket action checks the owner review projection and offers Write/View only when eligible or an own review already exists. Invalid IDs show a safe error; unauthorized detail failures do not expose a form.

Native radio inputs support touch/click, arrow keys and accessible “N out of 5 stars” names; focus is visible. Text is optional and safely rendered as React text, including strings that resemble HTML. In-flight ref locks prevent repeated same-tick POSTs in addition to disabled controls. Failures preserve rating/body. A lost or duplicate response is reconciled through an owner-only GET, without automatically repeating the POST; only a returned existing review or successful creation record produces success.

Public visibility is immediate under the existing policy. No new moderation waiting stage exists. Admin hide and exclusion from public review averages are unchanged, covered by existing backend/full browser moderation tests. Snapshot pickup is displayed as original pickup; current inventory/operational edits are not substituted into historical review context.

## Reporting contract and privacy

The actual API accepts `{target_type, target_id, reason}`; there is no separate detail/evidence field or enum. Food reasons are Incorrect information, Unsafe or suspicious food, Spam or duplicate listing, Inappropriate photo, Other. Seller reasons are Fraud or suspicious activity, Abusive behavior, Fake shop or misleading identity, Policy violation, Spam, Other. These descriptive labels are safely mapped into the existing free-text reason, with optional `: comments`, keeping the complete value within 100 characters. The UI shows the available detail length. No backend classification meaning, size limit or moderation policy was changed.

The existing API/DB enforce authentication, verification, no self-report and one simultaneously unresolved report per reporter/target. Self-target/Admin report actions remain hidden as a UI convenience; server enforcement is preserved. Only the submitted report's safe returned ID/status is used for confirmation. No reporter identity, KYC, private evidence, internal note or investigation metadata is rendered to a Seller/public user. Submitting does not hide food or suspend anyone.

The backend has no reporter-owned open-report reconciliation endpoint. Therefore an ambiguous network/server response does not fabricate success or retry indefinitely: it explains that receipt could not be confirmed. A subsequent server `REPORT_ALREADY_OPEN` gives a clear existing-report message rather than a new success state. This limitation is explicit; no privacy-sensitive listing endpoint was invented merely for reconciliation.

Dialogs retain native top-layer semantics, Escape/backdrop close and focus restoration. Report dialogs opt into explicit first/last Tab cycling; the shared Modal default remains unchanged for approved interfaces. Pending reports ignore close/Escape until their request resolves. On small screens dialog contents scroll; submit/cancel are reachable. Keyboard and 320px/landscape checks exercise this behavior.

## LB-UX-038 architecture

A lightweight client observer in the persistent root layout uses the current pathname and the browser's native Web Animations API. It animates only the existing `main`: opacity 0.35 → 1, translateY(8px) → 0, **250ms**, ease-out. No animation library, route interception, navigation timeout, artificial loading state, animation-dependent fetch or keyed page remount is added.

Header, Seller/Admin sidebars and navigation remain outside the animated element. A child-list observer handles a guarded workspace whose main appears after identity loads, but does not restart on ordinary mutations of the same main. Path changes clean up the prior observer/animation. Search/query-only changes, typing, validation and modal states do not cause animation loops. Reduced-motion preference skips the animation; changing to reduce cancels an active animation. CSS also retains reduced-motion safeguards.

The effect does not modify focus, scroll positions, history or authentication. Existing Next route announcer/focus/scroll semantics remain. Browser Back/Forward, direct loads, ordinary internal links, nested Consumer/Seller/Admin routes and safe authentication redirects are tested. Slow data uses existing real loading/error states while the visual transition finishes independently. This is an animation-duration guarantee, **not** an under-one-second network/navigation guarantee.

Browser evidence is recorded at `../../../tmp/phase8l-production-visual/LB-UX-038-animation-evidence.json`: actual native keyframes, target, timing, completion and final animation time. Final observed results are recorded in the verification addendum.

## Modified files

- [reviews.tsx](../../frontend/src/components/reviews.tsx): eligibility entry plus A/B shared review flow.
- [report-action.tsx](../../frontend/src/components/report-action.tsx): C/D/E, existing API mapping, duplicate/pending/error/privacy behavior.
- [public-reviews.tsx](../../frontend/src/components/public-reviews.tsx): re-exports the single report implementation; existing public/Admin review rendering remains.
- [food-details.tsx](../../frontend/src/components/food-details.tsx), [public-marketplace.tsx](../../frontend/src/components/public-marketplace.tsx): only public target-summary props for existing actions.
- [lastbite.tsx](../../frontend/src/components/lastbite.tsx), [catch-all route](../../frontend/src/app/[locale]/[[...path]]/page.tsx): protected review route.
- [route-transition.tsx](../../frontend/src/components/route-transition.tsx), [root layout](../../frontend/src/app/layout.tsx): global content-only transition.
- [ui.tsx](../../frontend/src/components/ui.tsx): optional report-only focus cycling; legacy default preserved.
- [globals.css](../../frontend/src/app/globals.css): scoped review/report styling, small-screen Header handling only for these flows, reduced-motion safeguard.
- [phase8l.spec.ts](../../frontend/tests/phase8l.spec.ts): independent screenshots, keyboard, actual response data, recovery, privacy, role, pending locks, navigation/timing/reduced-motion and responsive tests.
- [claims.spec.ts](../../frontend/tests/claims.spec.ts): real backend workflow follows the new eligible review link, radio reasons and combined reason text. Stored content, duplicates, ownership, XSS, publication and Admin hide/average assertions remain.
- This report. Backend source, schema and business policies were not changed.

## Verification and transparent failure history

Initial focused run: 2 passed, 7 failed. It exposed 320px Header overflow with a long account name, missing Shop summary wiring, duplicate success headings and ambiguous network feedback; these were corrected. Some selectors also matched the Next route announcer or textarea value text; stable scoped alert/textbox roles now retain the same assertions.

Subsequent focused run: 7 passed, 2 failed. The screenshot helper waited for a nonexistent Submit button in the success state, corrected with an explicit existence check. Native dialog Tab behavior did not satisfy explicit first/last cycling; report-only trapping was implemented and verified. Desktop dialog spacing/width, photo proportions, centered shield, Seller badge placement and normal-weight textarea copy were corrected through visual inspection. All failed attempts remain in local logs.

Focused suite: **11/11 passed**, 59.2s, including optional blank review, failure input retention, lost-response review reconciliation, no report retry/false success, missing reference, self-target/role UI, double POST locks, pending Escape, slow data/error and guest redirect. Full browser and production results follow in the addendum.

Full Go suite: **177 passing test/subtest events, 0 failed, 3 skipped**; integration package 323.853s. The three infrastructure tests initially lacked Redis/client-path environment variables. They were rerun against established isolated Redis DB 2 and temporary MySQL test schemas with the installed MySQL binaries. Follow-up: **3/3 passed**, 26.174s. Thus all 180 distinct test/subtest events have passing coverage across the full run and targeted follow-up; the skip history is not hidden. `go vet ./...` passed. TypeScript and ESLint passed; final checks are recorded below.

Existing full backend review tests cover integer bounds, blank/comment body, collection/ownership, replay uniqueness, suspended/unverified users, immediate public review projection, hidden average exclusion, report validation/self-report/open-report constraints, reporter privacy and unchanged moderation effects. State-changing browser tests run only against the attested isolated API/MySQL configuration, not owner staging. Infrastructure failure/recovery tests use only their existing isolated namespaces/temp schemas.

## Five visual comparisons and responsive checks

Actual running frontend captures use isolated synthetic API fixtures, not owner data or hardcoded product content. Each screen has desktop 1024×768, mobile 390×844 and dark screenshots; each is compared separately to its corresponding original attachment. Dialog captures use the actual viewport over approved Food Details/Shop; review pages use full-page capture. Geometry checks cover 320px portrait and 844px landscape; existing 200% text-reflow tests remain. Physical devices and actual browser zoom acceptance remain pending.

| Reference | Original/application side-by-side |
|---|---|
| A | [Write a Review](../../../tmp/phase8l-production-visual/A-write-review-comparison.png) |
| B | [Review Submitted](../../../tmp/phase8l-production-visual/B-review-submitted-comparison.png) |
| C | [Report Food](../../../tmp/phase8l-production-visual/C-report-food-comparison.png) |
| D | [Report Seller](../../../tmp/phase8l-production-visual/D-report-seller-comparison.png) |
| E | [Report Submitted](../../../tmp/phase8l-production-visual/E-report-submitted-comparison.png) |

Visual fidelity means matched structure, hierarchy, cards/reason treatment and cream/amber/charcoal language, not identical sample data or an Owner Acceptance claim. Existing Header brand/size, supported limits, actual dates/records and omission of unsupported metrics are intentional differences. Review/Report pages do not introduce promotional sections.

## Data and approved UI preservation

Guarded refresh targets only protected local frontend/backend containers. Existing MySQL/Redis/Mailpit container identities and private signing/key baselines are checked. The wrapper additionally compares exact private dump hashes for claims, claim events, posts/images, reviews/reports, post-edit/Admin audit history and refresh-token sessions. Existing runbook checks accounts, Seller approvals/KYC metadata, drafts/status/version and migration cleanliness. No owner authentication or mutation is used by production fixture regression.

Native `lastbite` is not targeted. Staging remains `https://localhost:3443`, Mailpit-only. Migration 23 is expected and checked rather than reapplied. No data services, volumes, historical records or session keys are reset. Final preservation/HTTPS/secret results follow below.

Approved Food Details, reservation/pickup/handover, Seller management, Account/Auth, LB-BUG-037 Notifications, Admin/KYC/moderation and Phase 8K discovery/Shop layouts are preserved. Minimal action props and a visual-only main transition are the authorized integrations. Full existing reference suites exercise those boundaries.

## Dependency observation

Installed Next remains **16.4.4**. Current `npm audit --omit=dev`: **1 Moderate, 0 High, 0 Critical**. The [official GHSA-mfr8-8qww-v76h advisory](https://github.com/vercel/next.js/security/advisories/GHSA-mfr8-8qww-v76h), checked 2026-11-20, lists patch **16.4.5**. No upgrade was performed in this UI task. A separately reviewed minimal maintenance patch/regression remains pending; no production-readiness claim is made.

## Final verification addendum

Final checks are recorded separately so broad runs, focused corrections and final visual changes are not combined into a misleading clean-run total.

- Full isolated Playwright: **120 executed; 119 passed, 1 failed**, 12.7 minutes. The remaining failure was an exact Admin heading expectation still using comments alone instead of the newly combined `Other: comments` reason. Its stored-reason assertion had already passed. The exact heading expectation was corrected (not loosened); the complete real Consumer reservation/manual+QR verification/explicit handover/review/report/Admin hide workflow was rerun: **1/1 passed**, 59.3s. All 120 scenarios therefore have passing coverage across the full run and focused correction; this is not described as a single clean 120/120 run.
- Guarded frontend/backend **production build passed**, including TypeScript. MySQL/Redis/Mailpit container identities, accounts, KYC metadata, drafts and migration **23 / clean** passed the existing runbook.
- The additional all-history/session hash guard **stopped the subsequent test pipeline** because live refresh tokens rotated during the build. No data was restored, reset or silently ignored. Private pre/post SQL comparison confirmed **every business/history/account/KYC/notification table identical**, with zero removed rows. Only **two refresh-token parent rows** changed `revoked_at`/`replaced_by_id`, and **two valid same-user successor tokens** were added. Each replacement chain was verified locally, with no unrelated revocation/deletion. This is normal live session rotation, not a session reset or historical-data change. The anonymized result is in `../../../tmp/phase8l-session-preservation.json`; private SQL backups stay ignored and are not published. Production fixture regression was continued only after that investigation passed.
- Final trusted local HTTPS security smoke: **10/10 passed**. It verifies TLS trust, CSP/HSTS, camera origin, protected endpoint denial, hidden operations, Secure host-only SameSite Strict CSRF cookie and forged-origin rejection; no owner login.
- HTTPS production reference regression: **104/104 passed**, 3.9 minutes. Includes all selected approved Food Details, reservation, Seller management, Account/Notifications (LB-BUG-037), Admin/KYC, Phase 8K and eleven new Phase 8L scenarios. All production mutations are intercepted fixtures; actual owner records are not edited.
- Final mobile inspection made the report form action row sticky on small/short viewports so the Seller form's submit/cancel controls remain visible while the contents scroll. The final guarded production rebuild **passed**. New geometry assertion verifies the mobile submit button is inside the dialog without first scrolling to it. Final capture/regression: **11/11 passed**, 23.8s.
- Final browser animation evidence: `computedDuration=250ms`, completed `currentTime=250ms`, observed completion callback **259.3ms** after start, main-only keyframes opacity 0.35→1 / translateY(8px)→0. No navigation delay is inserted. Reduced-motion test records no page animation; changing preference also cancels active motion. Earlier production observation was 277.2ms; these are browser observations, not network-latency claims.
- All five final desktop side-by-side comparisons, mobile and dark captures were inspected independently. The final mobile Seller dialog shows its actions continuously; A/B retain original metadata and actual review data; C/D retain approved contextual backdrops; E uses a real ID only. States A–E and LB-UX-038 are **Implemented / Automated Verified**, with **Owner Visual Pending / Owner Manual Pending**. No unresolved implementation **Failed** or **Blocked** check remains after the documented focused retests.
- Final private pre/post comparison after the last rebuild: all business tables equal; zero session rows removed, zero session changes/new tokens during that interval; valid chains. Earlier live rotations remain explicitly documented above. Signing/key hashes and existing data-service identities are retained; migration 23 remains clean.
- Final TypeScript and ESLint: **exit 0**. No backend source or business rule changed. Working-tree secret precheck: **336 eligible files, 14 known credential comparisons, zero matches/private paths/private visitor hostnames; Gitleaks clean**. Protected hashes and 43 migration files preserved. Final post-report scan is repeated before delivery.
- Final Git state: **135 status entries (baseline 130), zero staged**, same branch/HEAD; no commit/push. The task-created isolated API/dev server were stopped after executable/command identity checks. Ports 18080/3001 are no longer listening; owner loopback HTTPS **3443 remains running**. No test database, Redis namespace, volume, media or historical evidence was deleted.

## Owner retest pending

Independently inspect A–E in light/dark/mobile, star keyboard/touch, blank-comment and error recovery, real collected history, actual Shop links and report reason/detail constraints. Confirm report success means receipt only, without automatic content/account penalty. Retest LB-UX-038 across Consumer/Seller/Admin links, Back/Forward and reduced motion on a physical device and at actual browser 200% zoom. Earlier cross-city Batch 16E remains pending and is not relabeled by this phase. Owner Visual/Manual/Physical Device Acceptance remains pending until explicit confirmation.
