# Phase 8F — Seller Workspace reference UI

তারিখ: ১৫ নভেম্বর ২০২৬। Status: implementation and verification handoff; **A/B/C/D/E প্রত্যেকটির Owner Visual Approval পৃথকভাবে Pending**। Owner-এর latest instruction-এ approved Food Details এবং Phase8E Consumer designs সংরক্ষিত। No ML, public deployment, Gmail SMTP, Cloudflare, paid services or Git publication.

## Initial repository and architecture

Root `D:/LastBite/lastbite`, branch `main`, HEAD `50446bebc9bd40bcd8b0e7144290830b51a0741e`। Initial94 Git status entries included all existing uncommitted Phase8A/B/C/D/E changes; nothing reset, cleaned, reverted, discarded or staged. Existing [8B](phase-8b-implementation-report.md), [8C](phase-8c-admin-kyc-review-fix.md), [8D](phase-8d-global-frontend-modernization-report.md), [8E](phase-8e-reservation-reference-ui-report.md) reports, Seller/Consumer components, routes, API contracts, claim services/repositories and tests reviewed.

Existing architecture remains Go/Gin Handler → Service → Repository, MySQL8, Redis, Next.js/TypeScript, `/api/v1`, existing local HTTPS staging and schema23. **No backend source/API/schema/migration change** was required. Frontend local types reuse existing Claim lifecycle timestamps, attempt/lock metadata and verification-proof response fields.

## Five references — implemented independently

| Reference | Actual implementation | Data/security boundary |
|---|---|---|
| A Dashboard | Seller-only branded header/sidebar; welcome/Shop status, two-column overview/schedule/activity versus quick actions/Shop/tips; six responsive metrics, loading/empty/errors/refresh | Existing `/seller/today` is authoritative for Dhaka-overlap Reserved/Collected/Cancelled/No-show/reserved portions. Current live-post count uses existing owned status query. Shop totals use server totals, not the displayed page length. Activity uses safe actual account notifications. |
| B Orders & Reservations | Shop totals, All/Active/Collected/History tabs, explicit search, status/from/through/window/sort, responsive rows/cards, snapshot thumbnail/reference/quantity/exact amount/current pickup/status, View Details and pagination/Clear | Existing parameterized owner-scoped search retained: food title and actual reservation reference only. No customer name/phone/email search or client-only filtering of incomplete pages. |
| C Reservation Details | Breadcrumb/header, food/Shop summary and status/action cards, two-column reservation/pickup/timeline/food information | Actual immutable snapshot amount/food details plus current operational pickup. Timeline contains only existing recorded lifecycle timestamp fields. No invented Consumer name, map, future event or individual Seller Claim-cancel permission. |
| D Pickup Verification | Actual state-driven OTP/QR method controls, six visual digits backed by one accessible input, scanner, loading/invalid/verified/locked/unavailable/offline states and refresh/fallback | Existing owner/Seller/window/status/attempt/lock checks remain server-authoritative. Verification returns a short-lived proof and leaves Claim Reserved. No auto-Collect when typing or decoding QR. |
| E Food Handover | Sequential verified-result → handover summary → explicit native confirmation dialog → server-confirmed success; original quantity/amount/current pickup/location and actual collected timestamp | Full quantity only; `/collect` receives existing confirmation proof, not an editable quantity. No optimistic success or automatic replay. Ambiguous response is reconciled by authenticated GET; unknown state requires refresh/reverification. |

### Supported values instead of fabricated capabilities

- No earnings, growth trends, unsupported remaining-inventory aggregate, Analytics or Export button. Current/live, Today and all-time reservation scopes are labeled distinctly; zero is displayed as0 only after a real successful response. Missing/error data is not fabricated as0.
- Shop avatar uses an existing Store icon because the profile contract does not expose a Shop image. No sample Shop photo or customer identity was inserted into staging. Public browsing/Shop editing/reviews/account-security/verification-status links use real existing routes; no fabricated public-Shop URL.
- Recent Activity is explicitly account notification activity, not an invented detailed order-event feed. Shop metrics are actual server list totals. The history summary includes all terminal states, including collected, and is labeled History rather than pretending to be a combined Cancelled/No-show aggregate.
- Today/Active always retains `status=reserved`. Grouped History uses explicit pickup date bounds; selecting History clears/disables the relative Today shortcut because the existing API has one grouped `filter` value. Individual terminal status + Today and explicit History date ranges remain available. This avoids silently broadening or dropping submitted semantics. Native date bounds align with existing backend-supported years.
- No per-Claim Seller cancellation API exists. Details links to the existing food-post management flow; existing whole-post cancellation/authorization remains untouched. No map or flashlight control was faked.

## Routes and reusable implementation

- `/seller`: actual Dashboard.
- `/seller/orders`: shared owned Orders list.
- `/seller/collect`: the same list focused on active pickup/handover.
- `/seller/reservations/:id`: authorized read-only/details view.
- `/seller/reservations/:id/verify`: the same Claim controller's verification/handover states.
- Existing `/seller/posts`, `/seller/new`, `/seller/edit/:id`, `/seller/profile`, personal account and security routes retained; `/seller/reviews` reuses existing public Seller reviews for the approved Shop. Business Verification navigates to the actual profile status section.

Seller shell is a Seller-only branch; Consumer/Admin global chrome remains on its existing branch. Context shares Shop identity/approval, refreshes it and updates it after profile saves. Old active Seller verification code was replaced by one controller; camera logic moved into one native scanner component. No duplicate verification/handover implementation was introduced.

## Security and business preservation

All reads/mutations use existing authenticated APIs, CSRF/origin protections and backend authorization. No Consumer identity projection was added. Seller detail API does not return Consumer pickup secrets; the interface accepts the code/QR presented by the Consumer. No proof/OTP/QR is stored in browser persistence, URLs, analytics or application logs. Proof remains in component memory and cannot cross Claim navigation.

The backend's five-invalid-attempt shared15-minute OTP/QR lock is retained. Attempts/lock deadline are refreshed from authenticated detail responses after rejection; switching methods never resets them. Countdown uses the actual deadline, with correct ceiling-based minute/second formatting, and never extends it. Rate limiting remains enforced. Proof expiry/current pickup/status/approval gates disable handover; final backend proof/version/ownership validation remains authoritative.

Verification success explicitly says the Claim is still Reserved. A separate Continue/Confirm/Yes sequence is required. Busy guards prevent duplicate clicks. Success requires a real Collected response or reconciled Collected record; the confirmed record is retained against a late stale GET. If reconciliation fails, proof is cleared and further verification requires a status refresh. Historical terminal states never offer another collection.

Existing maximum-three-active, cumulative Reserved+Collected quantity, atomic stock/idempotency, full-quantity handover, exactly-once collection/restoration, cancellation/no-show, updated pickup/snapshot audit/reminders and earlier-pickup restriction remain unchanged. Pending Seller publishing still fails server-side; existing pending-verification guidance is retained.

## Actual visual verification and remaining differences

All five desktop surfaces were rendered by the actual frontend at1152px width, with corresponding390px mobile and dark-mode captures. Verification default/entering/loading/scanner/invalid/locked/verified and all three handover states are separate real UI states; the collage references were not implemented as permanent simultaneous panels. Each reference has its own comparison sheet; D/E additionally include separately captured state views.

Screenshot review corrected pickup-table text overlap, hero-photo proportions, empty timeline stretching, success-summary typography, concise Seller copy and spacing. Existing cream/amber/charcoal theme tokens, rounded cards, sidebar/navigation, status badges and icon hierarchy retained. Original global branding/font and legal/account structure were not redesigned.

Remaining differences are deliberate or pending owner review: unsupported reference metrics/actions/private customer fields are omitted/replaced as above; native date controls and explicit two-row filters preserve established query behavior; real data/long addresses and extra snapshot safety information can increase card/page height; illustration assets are represented by existing icons; verification and handover are sequential rather than the reference's multi-state presentation sheet. No pixel-perfect equivalence or Owner Visual Approval is claimed.

Mobile portrait320×568,390×844, landscape844×390 and576px reflow were exercised. Keyboard focus, native dialog Escape/focus restoration, visible OTP focus, reduced motion and light/dark captures tested. Physical camera/device and actual browser/OS200% zoom acceptance remain owner checks; emulation is not physical acceptance.

## Actual tests and failures

| Check | Actual result |
|---|---|
| Full Go suite |176 passed,0 failed,0 skipped; integration175.258s on existing isolated test schemas and Redis namespaces |
| `go vet ./...` |Passed |
| Phase8F plus preserved033/034 regression |12/12 passed50.8s before final extra scanner race case; named log retained, not relabeled as a later larger suite |
| First Phase8F UI run |6 passed/5 failed: ambiguous metric note, exact select names, Next route-announcer alert selection and incorrect StrictMode stream-count assumptions |
| First full frontend run |52 passed/2 failed: old Seller header first-name assertion; fixed to verify actual authenticated session and owned Shop identity, with pending guidance retained |
| Full frontend rerun before final scanner case |54/54 passed3.5m; subsequent final result below includes the extra scanner regression |
| Scanner close/decode race |New deferred-detector regression failed before fix; minimal post-await `stopped` guard passed1/1 afterward and preserves positive fresh decode without auto-verification |
| Active/Today and History queries |Targeted query assertions passed; History resets incompatible shortcut and uses explicit dates. Native disabled option property is checked directly because this Playwright option matcher reported enabled despite an actual disabled DOM option. |
| Full frontend after scanner/filter additions |55/55 passed4.0m; includes original43 plus12 Seller cases. A subsequent Seller-only duplicate-navigation styling guard was then checked on mobile and in production; final preservation run recorded below. |
| Final production UI |34/34 passed1.2m, real production build/TLS/CSP with synthetic UI data and intercepted mutations; real registration/reset excluded from owner staging |
| Trusted HTTPS security |10/10 read-only checks passed; Secure SameSite CSRF cookie, wrong-origin rejection and unauthenticated role denial retained |
| Final source checks |TypeScript/default ESLint/production build passed after final styling; no rule suppression or dependency upgrade |
| Final complete preservation run |55/55 passed4.0m on current final code, after the Seller-only duplicate-navigation guard and strengthened synchronization; `phase8f-full-browser-handoff.log` |

No security/value assertions were suppressed. All synthetic camera tracks must be stopped, including StrictMode-created streams; tests compare stopped versus created tracks rather than assuming one initialization. Existing E2E now follows real Details/verification routes and the explicit second confirmation while preserving actual backend status/stock/QR/OTP/authorization assertions.

One later55-case run had54 passed/1 failed in the preexisting public sorting test, an intermittent case already observed before8F. Its readiness condition could match live SSR card counts, while its response predicate also matched the unrelated last-chance query. It now waits for the exact client fixture titles and the intended `limit=20` sorting response. Selected-sort and chronological-order assertions remain; three isolated repeats passed and the subsequent complete55-case run passed. Approved Browse/Consumer application source was not changed.

Mobile visual review also found the old global fixed bottom navigation duplicated the new Seller menu. A `body:has(.sf-shell)`-scoped rule hides that duplicate only for Seller pages, with a narrow/landscape assertion; Consumer navigation stays unchanged. A comparison-sheet assembly attempt initially referenced `D-verifying-desktop.png` instead of the existing `D-verifying.png`; only the evidence script was corrected and the five sheets regenerated. This was not an application-test pass or failure.

## Changed files

- [Seller shell/Dashboard](../../frontend/src/components/seller-workspace.tsx)
- [Seller Orders](../../frontend/src/components/seller-orders.tsx)
- [Details/verification/handover controller](../../frontend/src/components/seller-reservation.tsx)
- [Shared Seller presentation/types](../../frontend/src/components/seller-ui.tsx)
- [Native scanner](../../frontend/src/components/pickup-scanner.tsx)
- [Seller route integration/profile refresh](../../frontend/src/components/seller.tsx)
- [Seller-only shell branch](../../frontend/src/components/lastbite.tsx)
- [Seller entry integration; Consumer bodies unchanged](../../frontend/src/components/reservations.tsx)
- [Scoped styles](../../frontend/src/app/globals.css)
- [Phase8F UI regressions](../../frontend/tests/phase8f.spec.ts)
- Existing [auth](../../frontend/tests/auth.spec.ts), [Claim](../../frontend/tests/claims.spec.ts), [033/034](../../frontend/tests/phase8d.spec.ts) regression navigation/accessibility assertions
- [Existing discovery regression](../../frontend/tests/discovery-audit.spec.ts): stronger fixture/hydration readiness and exact request predicate; Consumer application unchanged
- This report. Backend source, migrations, dependencies, credentials and private deployment configuration were not changed by8F.

## Staging and preservation

Only the documented existing frontend refresh workflow was used, with ignored private backups, localhost/internal-network/Mailpit validation and before/after comparisons. MySQL/Redis/Mailpit container identities, user/Claim/post counts and protected account/Seller/KYC/draft comparisons remained equal across refreshes; schema23 clean/verified and readiness successful. Native MySQL was not migrated or reset. Existing owner data can evolve through normal owner actions/jobs; the claim is equal comparisons across this refresh, not restoration to older reports' counts.

Approved Food Details, Consumer reservation UI, public reviews and common market/claim files match their pre-task hashes. Consumer ReserveFood/Orders/PickupTicket source sections also compare unchanged after removing only the obsolete Seller controller from the mixed file. No Redis flush, volume/data deletion, key rotation, real SMTP, tunnel/LAN exposure, paid service or ML activation.

## Independent owner retests

For every row choose **Passed / Failed / Pending / Blocked**; comment optional. Approval of one reference does not approve or request redesign of the others.

| Reference / check | Status | Optional comment |
|---|---|---|
| A Dashboard visual proportions, zero/nonzero Today counts, schedule and working actions |Pending| |
| B Orders visual/table/mobile cards, title/reference search, explicit filters/sort/pages/Clear |Pending| |
| C Details visual, original amount, cross-date pickup and real timeline |Pending| |
| D OTP/QR default/loading/error/lockout/verified states and fallback |Pending| |
| E Review → explicit confirmation → actual Collected success and timestamp |Pending| |
| Actual physical camera/OTP/wrong-Seller/lockout/full handover |Pending; separately authorized safe physical setup required| |
| Tablet/mobile portrait/landscape, dark mode, actual200% zoom and keyboard |Pending| |

These retests do not authorize owner-record mutations, public access, Gmail SMTP or deployment. Existing Consumer/Food Details approvals and prior owner evidence remain intact.

## Completion evidence

All five desktop comparisons were opened and reviewed independently. Mobile/dark captures and verification/handover state captures were also inspected. Evidence is local under `D:/LastBite/tmp/phase8f-visual/`: A-dashboard, B-orders, C-details, D-verification and E-handover comparison sheets; D/E include separate real state screenshots, not one permanent multi-state application view. These use synthetic values in the actual frontend; real isolated Go and browser scenarios independently verify backend integration. Owner data was not inserted or modified to match the images.

Logs: `phase8f-go.jsonl`, `phase8f-vet.log`, `phase8f-full-browser-verified.log`, `phase8f-full-browser-handoff.log`, `phase8f-production.log`, `phase8f-https.log`, `phase8f-tsc-handoff.log`, `phase8f-lint-handoff.log`, `phase8f-staging-handoff.log`, `phase8f-security-pre-final.log`. Private logs/backups are not proposed for publication.

Final branch `main`, HEAD `50446bebc9bd40bcd8b0e7144290830b51a0741e` unchanged;101 status entries include earlier work/stat-only entries,98 content-changed/new files (46 tracked modifications,52 untracked),0 staged. This is the whole existing working tree, not an attribution of all changes to8F. No commit, push, history rewrite or hosted CI dispatch. The source/key/migration scan and final test-process cleanup are recorded after completion below.

Final redacted audit (`phase8f-security-final.log`):309 source files,14 known private credential values compared with0 matches,0 private/runtime paths, Gitleaks0 findings; original private key/certificate baselines and43 historical migration-directory entries preserved. New task did not edit migration22/23 either. Frontend Bengali scan0; `git diff --check` passed. Cloudflared count0, optional3444 edge stopped; effective local staging transport Mailpit-only. No Google credentials or private recipient values were printed or changed.

The final complete55-test run, production34-test UI run, trusted HTTPS10 checks, full Go176 tests/vet and source checks all passed within their stated scopes. Final comparison sheets were opened independently for A/B/C/D/E; mobile/dark and real state transitions were also reviewed. No implementation blocker remains in the approved scope, but physical/manual acceptance and any further visual refinements require the owner's individual review. Unsupported illustrative capabilities listed above were deliberately not fabricated.

Only verified task-owned isolated API/frontend processes are stopped after verification. Fixture data/containers/volumes, screenshots/logs and private backups are retained; healthy owner staging remains available at `https://localhost:3443`. No uncommitted work was discarded and no source was published.
