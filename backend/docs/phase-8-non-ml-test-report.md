# Phase 8 — Non-ML test report

## Phase8D current evidence — 14 November 2026

[Global modernization report](phase-8d-global-frontend-modernization-report.md) records all LB items, failures/fixes, migration23 and actual results. Resumed full browser **32/32 passed (2.9m)**, including last-portion success receipt persistence; final TypeScript/ESLint/build passed. Patched **Go1.26.11 full suite176 passed,0 failed/skipped tests**, vet passed; scanner reachable0 with three module-only advisories. New reachable standard-library finding was fixed with a minimal verified patch rather than suppressed. Final staging/security evidence is in that report.

Previous Phase8A/B/C evidence below is preserved. Owner Batch18A–E and8C passes remain owner-reported Passed; new8D manual/physical/cross-city acceptance is separate in the [32-case retest sheet](phase-8d-owner-manual-retest.md).

## Phase 8C — Admin KYC repair, 13 November 2026

LB-UX-009, LB-BUG-010 and LB-BUG-011 targeted repair: [root causes, implementation, actual tests and M11 retest](phase-8c-admin-kyc-review-fix.md). Full Go **172 passed / 0 failed / 0 skipped tests**, final targeted KYC rerun and vet passed. Canvas PDF rendering, private Blob lifecycle and responsive review UI replace immediate download-only behavior. Earlier Phase 8A/8B evidence below is preserved. Final isolated browser **24/24 passed (2.5m)**, production-mode local HTTPS mocked KYC **4/4 passed (6.7s)**, trusted HTTPS security **10/10 passed**. Schema22 clean/verified; protected account/application/KYC metadata and saved-draft comparisons unchanged. Runtime npm findings0, development7 moderate; source/private secret scan0. M11 stays **Owner Manual Pending**; detailed results and limits are recorded in the linked report.


## Phase 8B current verification — 8 November 2026

**167 Go tests passed, 0 failed / skipped tests; go vet passed. TypeScript, ESLint and production build passed. Full browser suite: 20/20 passed (2.7m).** Failed attempts, exact fixture corrections, current security/advisory results and infrastructure evidence: [Phase 8B implementation report](phase-8b-implementation-report.md). Local staging migration 22 clean/verified, backend/worker HTTP 200, **10 trusted HTTPS checks** and **43 offline policy checks** passed; runtime npm findings 0, development 8 moderate; source/history scan 0 findings. Native data/keys preserved. New [owner checklist](phase-8-owner-manual-testing-checklist.md) remains Pending/Blocked. No owner acceptance, ML, commit/push or public deployment.

The sections below preserve Phase 8A execution history; previous “current” counts/gaps describe that baseline, not the Phase 8B final implementation.

## Phase 8A historical record

তারিখ: ৭ নভেম্বর ২০২৬। Baseline `50446bebc9bd40bcd8b0e7144290830b51a0741e`, `main`। Current execution, historical acceptance ও manual gaps আলাদা রাখা হয়েছে। [Traceability matrix](phase-8-non-ml-functionality-audit.md) ও [roadmap](phase-8-remaining-work-roadmap.md) এই report-এর অংশীদার evidence।

## Safe test environment

- Existing isolated MySQL 8 service, loopback port **60670**, base fixture schema **lastbite_schema_test**। Integration helper rejects non-isolated DSN; প্রতিটি test নিজস্ব unique disposable schema বানায় এবং শুধু নিজের schema cleanup করে। Native `lastbite`, owner `lastbite_staging` বা existing fixture base reset/drop হয়নি। Migration up/down/restore কেবল disposable owned schemas-এ।
- Redis integration uses DB **2**, random test keys/Asynq namespace; one existing limiter test uses DB **1** with random short-lived key। Browser API uses DB **1** and a permitted test-only rate namespace। DB **0** এবং staging Redis untouched; কোনো FLUSH/reset নয়।
- Browser target **http://localhost:3001**, API **18080**। Existing global setup requires backend `X-LastBite-Test-Isolation: v1`; exact isolated MySQL container ID supplied to fixture helper। Synthetic identities/documents/posts/Claims/reviews only। Browser fixture clock positioning does not mutate owner records or bypass the public earlier-edit rule.
- Mailpit SMTP **1025**, private test inbox **8025**। No external Google SMTP or real email recipients। Owner staging app **https://localhost:3443** was inspected read-only for TLS/readiness/schema; optional edge **3444** was closed throughout local tests and stopped afterward.
- Existing E2E listeners were already bound on broad host interfaces (frontend `0.0.0.0:3001`, API `:18080`). No new LAN edge or port forwarding was enabled. Actual remote reachability/firewall was not tested. This inherited development exposure is an open hardening item; do not treat test listeners as an approved physical-device access method.
- Existing test signing/encryption material and fixture storage were reused privately for compatibility; original private environment files/keys were not rewritten. This does not certify independent development-versus-test secrets. Dedicated staging separation remains verified. Before any pilot, use genuinely environment-specific secrets through an approved preservation/migration procedure, not automatic rotation.

## Current executed results

| Check | Actual result |
|---|---|
| Full `go test -json ./... -count=1 -timeout=12m` | **159 tests passed**, **0 failed**, **0 skipped**, 13 tested packages; integration **293.602s** |
| `go vet ./...` | **Passed** |
| Auth/Seller/Claim/pickup/moderation/notification/recovery/concurrency | Included in the successful full Go run; fresh schemas, real MySQL and Redis fixtures |
| Twenty concurrent last-packet requests | Current `TestClaimsFinalPacketConcurrency/20` passed; exactly one winner, stock zero/sold-out; not a production capacity claim |
| TypeScript `tsc --noEmit` | **Passed** on final changes |
| ESLint `src tests next.config.ts playwright.config.ts eslint.config.mjs` | **Passed** on final changes |
| Next.js production build | **Passed**, final build compiled in 3.1s, TypeScript 5.7s; static/dynamic routes generated. No deployment/container rebuild |
| Initial complete browser run | **12/12 passed (1.9m)** before final copy/minute-display additions |
| Repeated 14-test run on accumulated rate scope | **12 passed / 2 failed**: synthetic Admin's retained initial mail was absent; following Seller registration returned **429**. Not a pass; see investigation below |
| First fresh-namespace 14-test run | **13 passed / 1 failed**: isolated rate issue removed; stale Admin initial-email fixture dependency remained |
| Final complete browser run, fresh permitted namespace | **14/14 passed (1.6m)** after fixture/CSRF correction; no skipped scenario or relaxed application assertion |
| Read-only trusted local HTTPS | **21 passed**: closed/forged Host, origin markers, private paths, role 401, operations 404, secure CSRF cookie and wrong-origin 403 |
| Tunnel policy/lifecycle regression | **43 passed**, no cloudflared public process; harmless local child ownership/stop regression only |
| Local staging schema/readiness | **Passed**, MySQL 8.0.46, migration **21**, clean/Verified=true, 16 required tables, UTC session, backend/worker ready |
| Original applied migration integrity | Full historical migration test passed; all 42 migration files checked separately at final audit |
| Runtime `npm audit --omit=dev --json` | **0 findings**, command exit 0 |
| Full `npm audit --json` | **8 moderate**, 0 high/critical; nonzero exit faithfully retained; development lint chain, not runtime findings |
| Raw public HTML data probe | Isolated synthetic food existed; its title absent from homepage and detail HTML — **confirmed SSR requirement gap**, not a passing SSR test |
| English-only static scan | **0 Bengali source files** after excluding the approved currency symbol; selected browser screens also checked |
| Secret/history/private-value scan | Final execution and findings recorded in final verification section |

Full Go logs are private scratch evidence; named test files are linked in the traceability matrix. Generated screenshots, Mailpit contents, JWT/QR values, tokens and private runtime state are not publication artifacts. All actual successful executions above are current, not copied from earlier phase reports.

## Investigation of failed/repeated checks

The first three discovery reproductions exposed two test-selector problems: FoodCard titles are `.food-name`, not `h3`; wrapped select labels need the combobox accessible role rather than exact label text including option descendants. The sorting reproduction also needed to await loaded cards and the actual sort request instead of accepting a pre-hydration view. Those failed attempts were not treated as proof of three application defects. With corrected selectors/hydration synchronization, original-code price/page regressions failed, the isolated original-code sorting test failed, and fixed discovery regressions passed. Task-owned fixed bytes were restored in `finally` after original-baseline reproduction.

The initial full 12-test run passed. Repetition then exhausted the established API rate scope: a later registration received HTTP **429**. No counter was reset and no limit/assertion weakened. Only the isolation-attested **test API** was restarted with a fresh existing `TEST_RATE_NAMESPACE`, freshly built current backend binary, the same fixture keys/storage and same scoped database/Redis. Native/staging processes were not restarted.

The remaining missing-message failure was traced to `mailLink` for the **already verified synthetic Admin**, not the newly registered Seller. Mailpit search for that fixture inbox returned **0 messages**. The exact mail-deletion/retention cause was not established, and no Mailpit delivery bug is claimed. The test had unnecessarily depended on a retained, historical initial verification email. **PH8-T01 (P2 test reliability)** fixes this: probe the existing private Admin login, assert `role=admin` and `email_verified=true`, logout and still execute the normal UI login. Only an actually unverified fixture (login 401) must retrieve its initial link and successfully verify (200). No account status is changed by direct SQL, verification is not bypassed, and no owner Admin is touched.

The first fixture correction used the pre-login CSRF token for logout and correctly failed under the application's CSRF rotation. It now obtains a fresh token after login; the protection was not weakened. An additional reused-scope run again reached registration 429. One command-launch attempt used the wrong working directory and started no tests; that invocation was corrected. The final full run used one fresh guarded test namespace, unchanged caps and the corrected fixture, and **all 14 passed in 1.6m**. Earlier **13/14**, **12/14** and selector failures remain failed attempts, not clean results. Gate E is passed only for the stated automated scope after this final execution.

## Minimal confirmed bug fixes

| ID / severity | Reproduction, expected versus actual | Root cause / exact fix / coverage | Status |
|---|---|---|---|
| **PH8-B01 / P2** — hidden valid inventory | Default All food with a valid 750-unit-priced synthetic post; expected visible, previously absent | [browse](../../frontend/src/components/browse.tsx) always submitted `max_price=400`; now default has no ceiling and numeric ceiling is explicit. Existing server price rules unchanged. Price/filter/reset regression in [discovery tests](../../frontend/tests/discovery-audit.spec.ts) | Fixed, local automated coverage |
| **PH8-B02 / P2** — stale result page | Navigate Page 2, change Neighborhood/sort in modal; expected Page 1, previously Page 2 | Missing pagination reset on multiple controls; reset page for filter/sort/clear/reset actions. Dedicated modal pagination regression | Fixed, local automated coverage |
| **PH8-B03 / P2** — wrong cross-day pickup ordering | Earlier evening pickup followed chronologically by next-day morning; expected API chronological order, previously reversed | Client re-sorted only a displayed hour, losing date/minutes. Preserve server ordering after complete-inventory filtering/pagination. Regression awaits sorted API response and asserts exact title order | Fixed, local automated coverage |
| **PH8-B04 / P2** — truncated pickup minutes | Backend UTC 15:40 → Dhaka 21:40; expected 21:40, old strip displayed 21:00 | `floor(end)` on integer-hour adapter; display existing explicit Dhaka `pickupEnd`. Synthetic minute-precision regression | Fixed, local automated coverage |
| **PH8-B05 / P3** — obsolete public copy | Open Terms; implementation supports reservation/pickup but text said planned for later | [ui.tsx](../../frontend/src/components/ui.tsx) copy updated to actual reserve/pickup flow and direct payment. [Public copy regression](../../frontend/tests/frontend.spec.ts). No legal policy invented | Fixed, local automated coverage |

No applied migration, Go business logic, auth policy, quantity/stock rule, Seller approval state, pickup security or English-only design was changed. New price input preserves the existing form layout and backend decimal bounds; no new pricing business limit was introduced.

## Scope of E2E evidence

Existing real-API browser scenarios cover Consumer link confirmation/phone login/session refresh/logout; unverified/role-spoof protection; Seller registration/private documents/pending restriction; Admin approval; actual image upload/publish/browse/cancel; reservation lost-response retry; private ticket; forbidden earlier pickup edit; two-step OTP/independent QR API verification; explicit handover; cancellation/history; review and selected moderation; sampled mobile layouts/keyboard/camera denial fallback; hydration/theme and English-only screens.

The **four discovery audit scenarios use mocked synthetic inventory**, plus one read-only real-page copy scenario. They isolate frontend defects; they are not real inventory end-to-end tests or physical camera acceptance. The rest of the suite uses the actual isolated Go/MySQL/Redis/Mailpit path. Physical QR, mobile Seller/Admin workflows, full accessibility/legal certification, production performance and external session stability are not established by these checks.

## Security findings and limits

- No confirmed application P0/P1 auth bypass or corruption emerged from the executed regression set. This is a bounded code/test audit, not a comprehensive penetration test.
- **Open P2:** common-password rejection is absent beyond existing 12–72-byte+bcrypt validation (TRD §11); an explicit rejection-policy decision is needed. Do not improvise complexity rules.
- **Open P2 environment hardening:** broad-bound inherited test listeners and test-key independence are not production security evidence. Keep testing on loopback, avoid unapproved LAN access, and plan environment-specific secrets safely.
- Full npm development findings affect the TypeScript ESLint/parser/type-utils/utils/type-estree chain, `eslint-config-next`, `typescript-eslint` and `minimatch`. No incompatible major update or automatic audit fix was applied. Current runtime scan is clear.
- Fresh `govulncheck` was not executed: no existing executable was located in the checked local tool locations. Prior Phase 6 Go advisory results are historical; fresh Go advisory review remains pending rather than reported passed.
- Cloudflare's reported approximately five-second external access-session expiry remains an infrastructure blocker. No live tunnel test or broker diagnosis was performed; LastBite JWTs were not blamed or weakened.

## Files changed and preservation

Implementation: [browse.tsx](../../frontend/src/components/browse.tsx), [ui.tsx](../../frontend/src/components/ui.tsx).

Tests: [discovery-audit.spec.ts](../../frontend/tests/discovery-audit.spec.ts) (4 new focused scenarios), [frontend.spec.ts](../../frontend/tests/frontend.spec.ts) (uncapped API expectation + 1 new public-copy check), [auth.spec.ts](../../frontend/tests/auth.spec.ts) (verified persistent Admin fixture no longer requires old email).

Deliverables: [functionality audit](phase-8-non-ml-functionality-audit.md), this report, [remaining-work roadmap](phase-8-remaining-work-roadmap.md).

All **8 files** remain uncommitted/unpushed. No application keys/environment files rewritten, no owner account modifications, native/staging database reset, Redis clear, destructive Git operation, external SMTP or tunnel activation. Disposable test fixture cleanup is limited to schemas created by that specific test.

## Final verification record

- Final fresh-scope full browser suite: **14 passed (1.6m)**. Current full Go: **159 passed / 0 fail / 0 skip**, `go vet` passed; final frontend typecheck/lint and actual production build passed. No backend business source changed after the full Go run.
- Existing Gitleaks scanned proposed working source and all **7 committed history entries**: **0 findings** after rephrasing a confirmed prose-only generic-token false positive. No scanner suppression or weakening. In-memory comparison against **14 known private credential values** found **0 matches**; actual visitor identities/runtime tunnel hostnames were absent. No secret values printed.
- Original private credentials/certificates/visitor configuration and migration bytes match the existing integrity baseline. The helper counts **43 migration-directory entries**, which are **42 SQL up/down files (versions 1–21) plus `.gitkeep`**, not an extra migration. All original entries are preserved.
- Three reports have valid local references; the matrix has **117 unique rows**, with **94 V / 12 U / 8 P / 3 M**, checked arithmetically. No completion percentage or blanket all-features claim.
- Local staging remains healthy/readiness verified, worker Mailpit, public connector absent, optional edge stopped, localhost restored. No new LAN edge/firewall opening or real SMTP.
- `git diff --check` passed; **8 intended changed/new files**, no staged commit or push; HEAD remains the original baseline. No owner account/data or environment-key writes were performed.
