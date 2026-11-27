# Phase 8H — Consumer Account, Authentication and Notifications

তারিখ: ১৭ নভেম্বর ২০২৬। **A/B/C/D/E/F Owner Visual Acceptance পৃথকভাবে Pending।** আগের16টি Food Details/Consumer Reservation/Seller Workspace/Food Management interfaces owner-approved হিসেবে সংরক্ষিত। এই report automated implementation evidence এবং manual acceptance আলাদা রাখে; production readiness ঘোষণা নয়।

## Baseline and architecture

Root `D:/LastBite/lastbite`, branch `main`, baseline HEAD `50446bebc9bd40bcd8b0e7144290830b51a0741e`। Initial106 Git status entries,0 staged; পূর্বের Phase8A–G tracked/untracked কাজ preserved। No reset/clean/revert/stash/discard/commit/push or CI trigger। Baseline source hashes/status এবং modified account files privately captured outside the Git tree before editing.

Actual [8D](phase-8d-global-frontend-modernization-report.md), [8E](phase-8e-reservation-reference-ui-report.md), [8F](phase-8f-seller-workspace-reference-ui-report.md), [8G](phase-8g-seller-food-management-reference-ui-report.md), [authentication](authentication-phase-2.md), account/recovery/notification code, routes, SQL projection, existing tests and local Next.js documentation reviewed. Go/Gin Handler → Service → Repository, existing MySQL8/Redis, Next.js/TypeScript and `/api/v1` retained.

## Six references and real capabilities

| Reference | Actual implementation | Intentional limits |
|---|---|---|
| A Your Profile | Consumer-only dashboard; actual identity/role/verified email, polished initial avatar, personal-information link, secure sign-out, reset/security actions, authoritative total/active reservation counts, existing browser Saved Food count/links | **No Recent Notifications preview/list/card.** Empty legacy Account updates card removed through opt-in hiding; actual mandatory moderation warnings remain Account status notices, not a duplicate notifications center. No fabricated pickup preference/default30minutes. Saved count explicitly says Saved on this browser. |
| B Personal Information | Same authenticated identity, left initial-avatar summary/right readonly account fields, verified email context, Back to profile, clear capability explanation | Existing backend has no Consumer personal-profile mutation API. Name/email/role remain read-only; no fake Save Changes, photo upload, phone/bio/preferences field. This is a capability-limited truthful interface, not a claim of editable profile CRUD. |
| C Account Security | Verified email, real reset request, actual30-minute single-use policy, security status, session-reset explanation, recovery guidance and profile navigation | No fabricated device names/locations/login history, remote-device logout, working2FA or unsupported deactivation. Admin public password recovery remains excluded. No new deactivation/session policy or endpoint. |
| D Notifications | Existing stored owner events, All/Reservations/Account/Moderation server filters, read/unread markers, Dhaka timestamps, single-read and mark-all, server pagination, loading/empty/errors/retry/refresh | Only existing allowlisted notification templates. No Promotions/back-in-stock events. Safe generic titles; no decrypted body, recipient, credentials, reset/verification link or OTP. No persisted-delivery preferences API, therefore no fake interactive toggles. |
| E Authentication modal | Existing logo, rounded cream native dialog, dimmed/blurred background, Sign in/Create account controls, email/registered-phone login, password visibility, forgot-password, guest/Seller onboarding, keyboard trap/Escape/focus restore | Existing registration/KYC/email verification/session endpoints reused. No Admin public navigation/registration, social/OTP login, Remember me checkbox or browser-token persistence. Direct login/register/Admin routes retained. |
| F Check Your Email | Centered envelope/leaf confirmation, submitted email context, actual30-minute policy, generic eligible-account status, resend, sign-in/change-email navigation | Unknown and eligible addresses have the same confirmation/action availability. No email/token in query string; transient tab-memory handoff only. Reload without handoff safely offers Enter email to resend. Default `/check-email` still serves registration verification; reset confirmation uses `?purpose=password-reset`. |

Profile edits, phone/email changes, pickup/communication preferences, profile-photo storage, bio, session enumeration and self-deactivation are explicitly **not implemented**, because the owner said illustrative fields do not authorize new account capabilities. No silent verified-email overwrite, invented defaults or marketing consent.

## API and security changes

Existing `/me`, Consumer Claim totals, browser Saved Food, `/auth/login`, public Consumer/Seller registration, email verification, logout, `/auth/password/reset-request`, `/auth/password/reset`, `/me/notifications` and single-read endpoint reused.

Additive notification behavior only:

- GET `/api/v1/me/notifications?page=N&category=...` now accepts validated optional `reservations`, `account`, `moderation`; existing calls without category remain compatible. `category` is derived from the existing safe template allowlist. No encrypted payload decryption or new event generation.
- POST `/api/v1/me/notifications/read-all` marks only this authenticated owner's allowlisted unread events. One parameterized atomic SQL update, idempotent repeats,20/user/minute rate limit, existing session/CSRF/origin middleware. It never changes another user's rows or private password-reset/email-verification records.
- `read_at` alone changes; mandatory email delivery status/payload is untouched. Existing single-read behavior/ownership and page size20 preserved.

No new account field or schema/migration. Existing schema23, immutable account roles, verified-email gates, suspension checks, password hashing/policy, rotating refresh families, token hashes/single use/expiry/session revocation, secure cookies, anti-enumeration and existing reset rate limits retained. No auto-consumption by preview GET; reset/verification remain explicit POST actions. Recovery email is not put in URLs/localStorage/analytics/logs. Auth submission and reset/notification mutations have synchronous duplicate guards.

Consumer Profile styling is scoped to `ah-` pages and a stable account-route marker, including loading states; existing global header navigation retained. Compact header bell keeps its prior markup/behavior with a full-page navigation link. The shared moderation-notices component gains opt-in empty hiding/heading; default Seller/Admin behavior is unchanged. Generic shared Modal remains unchanged; the auth-specific keyboard boundary listener is installed only while that dialog exists. Successful modal login/registration and guest navigation explicitly close the modal even when navigating to the same public URL; direct-route Auth callers retain their normal behavior.

## Visual and accessibility checks

Each actual screen is captured independently at1024×768,390px mobile and dark mode; corresponding owner-image/application side-by-side sheets are retained outside Git. Synthetic fixtures are used for visual capture, not copied into owner staging. Existing logo, Anek typeface and cream/amber/charcoal/dark tokens retained; decorative leaves/envelope are code-native icons, not another generated mockup.

First captures exposed an empty legacy account-update panel on A, oversized inherited spacing, auth password-row clipping/focus escape and a narrow mobile recovery row/header. Scoped layout fixes hide the empty panel, compact page/header spacing, stack the reset row on mobile, truncate only account-page header labels at small widths and keep password visibility inside the control. Actual security warnings remain visible. Forms use readonly semantics for unsupported edits, accessible labels, server errors, focus-visible styling and touch targets.320px portrait,512px reflow and844px landscape are tested. These checks do not claim physical-device or actual200% browser-zoom acceptance.

Six independent side-by-side review exposed extra Profile card header spacing; A alone now groups heading/subtitle beside its icon, with more compact bottom cards. Decorative leaves/envelope retain code-native forms. A controlled delayed-response test later reproduced349px document width at320px while large Loading… counters were displayed. Loading/error counters now use readable placeholder typography and bounded wrapping, while real numeric counts retain their numeric emphasis. No fake zero or overflow-hiding workaround was introduced.

Remaining deliberate visual differences: unsupported cards/fields/toggles/actions are omitted or replaced by truthful explanations; generic private event descriptions replace illustrative detailed messages; initial avatars replace photos; native date/input/role controls and existing branding remain. No pixel-perfect equivalence or owner acceptance is claimed.

## Executed tests and failures

- Full Go: **178 passed,0 failed,0 skipped tests**.15 packages have no test files; they are not178 test failures/skips. Integration package166.960s. New category/read-all test verifies foreign-owner rejection, idempotence, three safe category projections, invalid category rejection, private payload omission and unchanged other-owner/private-security read state. Existing real expired/reused reset-token, enumeration, session-revocation, authentication, KYC, claims/stock/concurrency and moderation tests executed.
- `go vet ./...`: passed.
- Initial Phase8H browser run:6/10. Fixed actual auth keyboard escape and mobile overflow, exact readonly email label, and redirect assertion to accept the existing guarded `/login?next=/profile` path. Repeat: **10/10 passed**.
- First full79-case run:76 passed/3 failed. Seller upload helper selected a file before the disabled configured-limit control was ready; it now waits for enabled state. Mandatory warning test now checks the intentional Account status heading and still checks actual warning text. Admin no-raw-JSON assertion is scoped to `.dashboard-main pre`, excluding Next development tooling while preserving the product assertion. No Seller/Admin application implementation was changed for these test fixes.
- Full79-case rerun passed after those fixes. Initial production matrix57/58 exposed a responsive loading-state check; strict element-bound diagnostics and settled-font/layout frames were added, with5/5 standalone repeats passing. Two separately executed same-route guest/login tests first failed against the old production build, confirming persistent modal state; explicit completion/guest callbacks fixed them. Modal registration also verifies no session before email verification.
- Full82-case regression then passed **82/82,4.8m**. A subsequently added controlled slow/error-counter test reproduced349px overflow before the display-only correction. Focused suite: **14/14,31s**. A further full-bounds mobile test confirmed the last action extended to516.9px behind navigation beginning at504px; scoped account safe-area padding corrected that13px overlap. The two explicit slow-counter/full-action tests then passed2/2. The82-case run is not relabeled as a one-shot84-case run; the final production matrix exercises all15 Phase8H cases after these display corrections.
- Final production/build/secret/preservation results recorded in the handoff section. No timeout is reported as success. Anti-enumeration wording/action availability and existing generic backend responses are tested; a formal network timing-side-channel certification is not claimed.

## Verified dependency advisory — unresolved maintenance item

The first dev start stopped with a Next.js security notice; normal retry continued without disabling security controls or changing dependency versions. `npm audit --omit=dev --json` confirms **one Moderate runtime advisory** for the installed Next.js16.4.4;0 High/0 Critical at this audit. Maintainer advisory [GHSA-mfr8-8qww-v76h](https://github.com/vercel/next.js/security/advisories/GHSA-mfr8-8qww-v76h) identifies16.4.5 as patched and describes disclosure when the same root-param-reading `use cache` function is called through `unstable_cache()` and directly during rendering.

Application-source search found no `use cache` directive or `unstable_cache` usage. This is a limited source observation, not an exploitability/production-safety certification. No automatic dependency upgrade was performed inside this interface task. A separately reviewed Next.js security patch remains recommended before public deployment. Secret-scanning results must not be confused with dependency-vulnerability results.

## Modified files

- [Account references](../../frontend/src/components/account-reference.tsx), [Notifications reference](../../frontend/src/components/notification-reference.tsx), [account integration](../../frontend/src/components/account-center.tsx), [authentication/recovery route](../../frontend/src/components/account.tsx).
- [App personal-information route](../../frontend/src/components/lastbite.tsx), [opt-in moderation status](../../frontend/src/components/moderation.tsx), [scoped CSS](../../frontend/src/app/globals.css).
- [Notification handler](../internal/handler/account_updates.go), [service](../internal/service/account_updates.go), [router](../internal/router/router.go), [owner/category/read-all integration test](../tests/integration/phase8h_notifications_test.go).
- [Phase8H browser tests](../../frontend/tests/phase8h.spec.ts), focused selector/readiness changes in [auth](../../frontend/tests/auth.spec.ts), [claims](../../frontend/tests/claims.spec.ts), [8D](../../frontend/tests/phase8d.spec.ts).
- This report. Earlier uncommitted work is retained.

## Handoff verification and preservation

| Check | Actual final result |
|---|---|
| Full Go |178 passed,0 failed,0 skipped tests; isolated MySQL/Redis, integration166.960s |
| `go vet ./...` | Passed |
| Full development browser regression |82/82 passed,4.8m, after the functional fixes and before the two extra display-state cases |
| Final production HTTPS browser regression |**63/63 passed,1.7m**, including all15 Phase8H cases plus approved Food Details/Consumer Reservation/Seller Workspace/Food Management/KYC/account regressions |
| Final focused mobile geometry |2/2 passed; both loading/error counts and the whole last control remain visible/reachable |
| TypeScript / ESLint | Passed on final source/tests;0 remaining warnings/errors |
| Next.js production build | Passed; initial backend/frontend refresh and later frontend-only refinements used the established preservation guard |
| Trusted HTTPS/security checks |10/10 passed after final refresh; trusted certificate validation, CSP/HSTS, host-only Secure SameSite Strict CSRF cookie and forged-origin rejection retained |
| English-only source |0 Bengali UI-copy matches, excluding the existing BDT currency character |
| Approved-interface preservation | Baseline hashes for approved Food Details, Consumer reservations, Seller Dashboard/Orders/Details/Verification/Handover/Food Management components and shared market/claims/UI helpers unchanged |

Visual verification: all6 desktop1024×768 comparisons independently inspected; all6 dark/mobile captures reviewed through individual captures and overview sheets. E modal uses viewport capture to match its reference; other pages retain full-page detail. Final comparison files and evidence remain under private workspace-adjacent `D:/LastBite/tmp/phase8h-*`, outside the Git tree. Screenshots use synthetic fixtures; **real account/registration/KYC/publish/Claim/password-reset mutations ran only against the attested isolated test database/Redis/Mailpit**. Owner-staging production screenshot tests intercept their mutation APIs. No successful test claim is based on a timeout or a previous-project email delivery result.

The safe local refresh validated internal/loopback topology and Mailpit-only configuration, created an ignored private backup, and preserved MySQL/Redis/Mailpit container identities. User/Claim/post totals and exact user/Shop/KYC metadata and saved draft identifiers/status/version matched before/after refresh. Existing keys, documents, images, audit/recovery/session records were not reset, deleted or replaced. Normal runtime session maintenance is not described as a bitwise freeze of every table. Native MySQL/Workbench configuration untouched. Schema remains **23, clean and verified, UTC**; **no migration added or edited**.

Working-tree secret/private-value scan: **319 source files,14 known credential values privately compared,0 matches,0 private paths; Gitleaks0 findings**. Existing private key/certificate baselines and historical43 migration entries preserved, including prior additional22/23 work. No secret values are printed. Dependency advisory above remains distinct from secret-scanning findings.

Git handoff: `main`, HEAD `50446bebc9bd40bcd8b0e7144290830b51a0741e`,106→111 status entries,0 staged. This task modified/created16 source/test/report files; all earlier work retained. No commit, push, force operation, history rewrite, source deletion or CI trigger.

Only task-owned test frontend/API processes are stopped after verification; isolated accounts, media, test data, Redis namespaces and logs retained. Owner staging remains available at **https://localhost:3443**, Mailpit remains the default, real Gmail SMTP remains disabled, Cloudflare remains stopped. No paid service, ML or public deployment. Owner visual approval, physical-device checks, actual200% browser zoom and the separately reviewed Next.js security patch remain pending.

## Independent Owner Visual Acceptance

- [ ] A — revised Your Profile, without Recent Notifications.
- [ ] B — Personal Information, readonly capability boundary.
- [ ] C — Account Security and actual recovery action.
- [ ] D — Notifications categories/read state/pagination.
- [ ] E — Sign In/Create Account modal and keyboard/mobile behavior.
- [ ] F — generic Check Your Email and resend/change-email flow.
- [ ] Physical-device interaction and actual200% browser zoom.

Future profile edits/preferences/devices/deactivation require established backend semantics and separate scope; they are not represented as completed features here.

## LB-BUG-037 — Notification Navigation & UI Inconsistency (2026-11-17)

### নিশ্চিত root cause ও targeted fix

Header-এর `NotificationCenter compact` branch পুরোনো `CompactNotificationCenter` modal (`Account updates`) খুলত। অন্যদিকে Seller Recent Activity-এর `/notifications` link এবং direct route একই approved `NotificationReference` render করত। ফলে route নয়, Header-এর legacy render branch inconsistency তৈরি করেছিল।

Shared Header bell এখন accessible `/notifications` Link; একই unread badge এবং authenticated owner-scoped polling বজায় আছে। পুরোনো duplicate modal/list branch সরানো হয়েছে। Consumer ও Seller Header, Consumer account mobile Updates এবং Seller Recent Activity একই canonical page খোলে। Direct load/refresh এবং guest-এর safe `/login?next=%2Fnotifications` redirect verified। Approved Reference D component/CSS, Profile Dashboard এবং অন্যান্য approved interfaces পরিবর্তন করা হয়নি; Profile-এ Recent Notifications যোগ হয়নি।

এই fix-এর files:
- [account-center.tsx](../../frontend/src/components/account-center.tsx)
- [phase8h.spec.ts](../../frontend/tests/phase8h.spec.ts)
- এই report।

### যাচাই

- Production Playwright: existing suite সহ **70 tests passed**, যার মধ্যে নতুন navigation cases 7টি। Consumer/Seller Header desktop/mobile, Seller activity, account Updates, direct refresh এবং guest guard অন্তর্ভুক্ত। API fixtures synthetic এবং intercepted; owner account/session mutation হয়নি।
- Targeted Phase8H browser suite: **22 passed**। Category filtering, pagination, read actions, empty/error states এবং auth regressions বজায় আছে। Read-state reload assertion-এর final rerun নিচে recorded।
- Actual Go integration `TestPhase8HNotificationCategoriesAndOwnerScopedReadAll`: **PASS (6.280s)**; isolated database-এ unauthenticated rejection, owner isolation, server category filtering এবং idempotent read-all verified। Full Go suite এই frontend-only fix-এ পুনরায় চালানো হয়নি।
- TypeScript: PASS। Full ESLint: PASS, zero warnings after removing obsolete import। Go vet: PASS; initial sandbox cache-access failure-এর পর normal cache access দিয়ে সফল rerun।
- Next.js production build এবং frontend-only staging update: PASS। Existing data/metadata preservation checks passed; schema23 retained। HTTPS/CSRF read-only checks **10/10 PASS**।
- Working-tree secret scan: **319 files, known private secret matches 0, Gitleaks findings 0**; private baseline keys এবং migrations preserved।
- Actual browser screenshots: `D:/LastBite/tmp/bug037-visual/bug037-consumer-desktop.png`, `bug037-consumer-mobile.png`, `bug037-seller-desktop.png`, `bug037-seller-mobile.png`। Synthetic own-role fixtures দিয়ে real frontend render capture; Consumer mobile এবং Seller desktop screenshots visually inspected। Physical-device/owner account acceptance হিসেবে দাবি করা হচ্ছে না।

### Preservation ও owner retest

Native/staging MySQL, Redis, Mailpit, KYC, accounts, reservations, private keys এবং পূর্ববর্তী Git changes preserved। Real Google SMTP enabled হয়নি; Cloudflare activation/public deployment/commit/push হয়নি। Existing Next.js Moderate advisory unchanged; separate reviewed dependency patch remains pending before public deployment।

Owner-কে https://localhost:3443-এ Consumer ও Seller login করে Header bell, Seller Recent Activity এবং mobile Updates retest করতে হবে। **LB-BUG-037 implementation verified; Owner Acceptance pending**, বিশেষত Header Notification Button-এর owner verification।

Final verification: read-state refresh assertion যোগ করার পর targeted browser suite **22/22 PASS (40.7s)**; final TypeScript ও targeted ESLint আবার PASS। Final production rebuild/frontend refresh PASS এবং staging ready/Mailpit-only। Git status111 entries,0 staged; prior work preserved। Cloudflare process absent।
