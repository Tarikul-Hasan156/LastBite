# Phase 8D — Global frontend modernization and acceptance preparation

তারিখ: ১৪ নভেম্বর ২০২৬। **নতুন implementation-এর automated verification এবং owner acceptance আলাদা। Final MVP/production/ML acceptance দেওয়া হয়নি।**

পরবর্তী Food Details reference-fidelity work (LB-UX-035) এবং confirmed pickup end-date display fix (LB-BUG-036): [implementation ও visual verification report](food-details-reference-implementation.md)। নিচের Phase8D test counts সেই historical completion-এর evidence; follow-up-এর actual results নতুন report-এ পৃথক। Owner design acceptance এখনও Pending।

## Executive summary and baseline

Existing Go/Gin, MySQL/Redis এবং Next.js/TypeScript application-এ consolidated improvements হয়েছে; rebuild বা framework rewrite নয়। Baseline branch `main`, HEAD `50446bebc9bd40bcd8b0e7144290830b51a0741e`। পূর্ববর্তী Phase8A/B/C uncommitted work preserved; কোনো reset/clean/stash/discard/stage/commit/push নয়।

Authority: latest owner Phase8D decisions; existing [roadmap](phase-8-remaining-work-roadmap.md), [8B report](phase-8b-implementation-report.md), [8C report](phase-8c-admin-kyc-review-fix.md), [requirements audit](phase-8-non-ml-functionality-audit.md), [owner checklist](phase-8-owner-manual-testing-checklist.md), [local staging runbook](phase-7-local-staging-runbook.md), existing PRD/TRD/schema and later approved rules. The owner explicitly supersedes earlier password-reset/in-app-notification deferrals; SMS/social login/online payments/ML remain excluded.

Shared visual system now covers existing public, Consumer, Seller and Admin pages. Actual integrated features include auth dialogs, Account Center, password recovery, notifications, explicit discovery search, reservation success, exact reservation-card totals, Seller search/counts and readable Admin discovery/history. Existing SSR/cache/gallery/KYC/pickup/transaction safeguards retained. No new mockup images, copied proprietary branding, paid services or external document/notification providers.

## Complete issue register

“Automated Verified” means the named scoped test evidence; exhaustive design, physical-device and formal WCAG certification remain owner tests. Previously owner-passed results are not revoked.

| ID | Actual implementation / classification | Evidence / boundary |
|---|---|---|
| LB-BUG-001 | Blank Sign in-এর unconditional verify message removed; resend guidance contextual; generic auth errors retained | Auth/dialog tests; no account enumeration |
| LB-UX-002 | Consumer/Seller Sign in/Create account modal tabs from public header; functional direct routes retained | Dialog/direct-route tests; private Admin unchanged |
| LB-UX-003 | Account Center: own name/verified email, account shortcuts, notices, Orders/History/Saved/Security; no demo reset | Account/notification UI and actual moderation-warning regression |
| LB-FEAT-004 | Consumer/Seller single-use email-link recovery, 30min expiry, policy reuse, session revocation | Actual Mailpit E2E, Go expiry/race/CSRF/Admin-exclusion tests |
| LB-UX-005 | Own-event notification bell, unread/read, paging and refresh; safe metadata only | Ownership/IDOR/read-idempotency and UI tests |
| LB-UX-006 | `/history` initial history view separate from `/orders` active view; historical records unchanged | Existing Claim/history E2E; new shortcut owner retest |
| LB-UX-007 | Generic check-email guidance includes existing-account sign-in/reset options | Duplicate API regression; no existence disclosure |
| LB-UX-008 | Logout revokes session and routes to `/login` through Next router | Real auth/logout E2E |
| LB-UX-009, LB-BUG-010/011 | Owner-verified Phase8C KYC dialog, private canvas PDF/image/full-size and typed Download preserved | Four KYC regressions and production-CSP smoke |
| LB-UX-012 | Private Personal account distinct from My Shop/Shop Details/Business Verification/Posts/Orders | Role/route evidence; approved identity restrictions preserved |
| LB-UX-013 | Clear My Shop action and coherent Seller workspace; shared theme control | Source/route review; owner navigation retest |
| LB-UX-014 | Guest For businesses → Seller registration; signed-in Seller → workspace | Direct route/navigation contract retained |
| LB-BUG-015/019 | Semantic select/option colors, color-scheme and focus across themes/roles | Responsive/security regression; actual OS dropdown checks manual |
| LB-SEC-016 | Owner-repaired trusted-root setup preserved; no TLS bypass | Trusted local HTTPS and Caddy checks |
| LB-UX-018 | Sole document auto-preview, no redundant Review button; multi-document switching retained | Real single-document approval and multi-document KYC tests |
| LB-UX-020 | Precise publication errors, first invalid field/step focus, preserved values/native constraints | Whitespace-title validation/focus test and real publication flow |
| LB-UX-021 | Read-only Dhaka times use12h AM/PM; machine datetime-local values stay24h for UTC conversion | Minute/time-range/Claim regressions; timestamps unchanged |
| LB-UX-022 | Prominent gallery, Seller/context/safety/reviews, sticky reservation card with exact computed total | SSR/gallery and BDT20.10×2=40.20 tests |
| LB-UX-023 | Query draft separated from submitted search; Search/Enter/Clear and composed filters/page reset | Explicit-submit and discovery regressions |
| LB-UX-024 | Private ticket hierarchy/imagery/status/snapshot amounts/current window/OTP/QR/controls retained | Real pickup/Claim E2E; physical acceptance pending |
| LB-UX-025 | Fresh success dialog → View Full Ticket/My Reservations; replay opens existing ticket, failed/ambiguous attempts no false success | Fresh booking and lost-response/idempotency E2E |
| LB-UX-026 | Shared global tokens/shell/forms/cards/buttons/dialogs/status/loading/error/empty themes, plus working new routes | Full suite and production role smoke; exhaustive owner/AA retest pending |
| LB-UX-027 | Review/report context and structured readable history replace primary raw JSON | Existing moderation flows and Admin timeline UI |
| LB-UX-028 | Distinct labeled/spaced Report food post and Report Seller actions; explicit form submission retained | Existing self-report/privacy/report tests |
| LB-UX-029 | Admin-only paginated title/Shop post search/selection; direct Post ID fallback retained | Actual Admin/non-Admin Go tests and UI picker |
| LB-UX-030 | Readable actor/action/time/version/previous-current fields; immutable records unchanged | Audit/append-only regressions and readable timeline test |
| LB-UX-031 | Global Admin warning/moderation history with actual action keys and target/action filters | Actual user_warning persistence/auth/filter and UI tests |
| LB-BUG-032 | Withdrawn by owner; no speculative login fix | Not a confirmed defect |
| LB-BUG-033 | Visible zero/nonzero Today metric cards, independent loading/errors, live refresh and schedule | Actual SQL Dhaka-boundary tests + metric UI fixtures; Batch16C retest |
| LB-UX-034 | Seller-owned server search, status/date/sort/page/Clear Filters | Parameterized/injection/ownership/reference tests + UI query composition |

## Root causes and decisions

**Seller Today:** Seller identity, ownership predicate, current-window Dhaka overlap, API response and UI were traced. No incorrect timezone or cross-Seller aggregation was demonstrated. Previous display was an inline sentence rather than dedicated count cards, without independent user refresh/live summary. New cards display Reserved/Collected/Cancelled/No-show and reserved packets, including zero; failed/missing responses are not fabricated successful zeroes. The historical exact owner screen/build cannot be reconstructed; the confirmed presentation gap is repaired and actual SQL/fixture counts tested. Batch16C remains owner retest Pending.

**Reservation search:** only active/history/today existed. Existing endpoint now accepts compatible optional filters. Mandatory owner predicate remains. Search uses immutable displayed food title and already-visible reservation reference; customer names/emails/phones or hidden global Consumer IDs are not exposed/inferred. Broader customer-field search is not invented without an authorized projection.

**Only Dhaka:** current trusted staging public location API returned HTTP200 with `eligibleCities=[Dhaka]`. Actual isolated Dhaka/Chattogram SQL fixtures passed; hiding the second city's listing removed that city. Current one-city data is not evidence of a hardcoded UI bug. Owner Shop locations were not changed. Batch16E remains partly Pending/Blocked until legitimate eligible multi-city data exists for manual retest.

Other confirmed causes: unconditional verification copy, profile-view logout, per-keystroke query state, incomplete native-option styling, redundant single-document action and raw audit values were addressed in existing components. Existing Phase8B SSR/cache/Shop completeness and Phase8C secure preview were improved/preserved, not recreated.

## Global page and design coverage

| Area | Integrated routes and surfaces |
|---|---|
| Public | Discover `/`, Search/Filters, `/food/:id`, `/shops/:id`, informational/Terms pages, header/footer/mobile navigation |
| Auth | Sign in/Create account dialogs; `/login`, `/register`, `/check-email`, `/verify-email`, `/forgot-password`, `/reset-password`; private `/admin/login` |
| Account/Consumer | `/profile`, `/security`, `/orders`, `/history`, `/saved`, `/ticket/:id`, `/notifications`; review/report/account-notice flows |
| Seller | Personal account versus `/seller` Today, `/seller/profile` shop/KYC, posts/new/edit, orders and collect |
| Admin | Overview, verification, users, reports, reviews, post search/audit, `/admin/history`, consequential-action dialogs and private KYC |

Warm cream/neutral surfaces, amber identity, ink text, semantic dark theme, spacing/radius tokens, consistent controls/cards/badges/dialogs and restrained motion. Keyboard focus/touch targets, reduced-motion support, wrapping, errors/loading/empty states, native modal inertness/Escape/opener restoration retained. Real mobile Search/header overflow was corrected, not hidden by weaker tests. Native date pickers follow browser/OS presentation; canonical editing values are unchanged. Actual200% browser zoom, physical touch and full AA/contrast certification remain manual.

Money remains exact decimal strings/BigInt calculation; historical amounts never use a newly edited current price. Core read-only times use Asia/Dhaka AM/PM; backend UTC storage, snapshots, reminders and eligibility stay unchanged.

## APIs and additive migration

- Existing Seller `GET /api/v1/seller/claims`: optional search/status/sort and RFC3339 pickup_from/pickup_to, validated values, parameterized predicates, allowed SQL ordering and bounded pagination. Selected date range includes the chosen through-date via exclusive next-day end; SQL uses nonempty current-window overlap.
- New `POST /api/v1/auth/password/reset-request` and `/api/v1/auth/password/reset`. Active, verified Consumer/Seller only; generic unknown/ineligible response. No phone/OTP/public Admin recovery.
- Secured `GET /api/v1/me/notifications?page=...` and `POST /api/v1/me/notifications/:id/read`. Safe existing event type/time/read metadata only; no payload/recipient/OTP/QR/KYC/reporter identity. Ownership-scoped idempotent read, focus/30s/explicit refresh. Email delivery status is independent. Past rows start unread because no prior in-app read evidence exists.
- Admin-only `GET /api/v1/admin/posts?search=...&page=...` and `/api/v1/admin/audit-history?action=...&entity=...&page=...`; existing resource-specific APIs remain. Reuses append-only admin_audit_logs.
- `/me` session projection adds only the authenticated account's own email. Public food HTML/cache gains no private account fields.
- [Migration23](../migrations/000023_account_recovery_notifications.up.sql) adds hash-only password_reset_tokens with expiry/indexes/restrictive FK and nullable notifications.read_at. Migrations1–22 were not edited; old data is not deleted/rebuilt. [Down migration](../migrations/000023_account_recovery_notifications.down.sql) refuses automatic destructive downgrade pending explicit archival review.
- Native `lastbite` is not migrated. Existing staging/test schema now23; schema checker validates new columns/indexes/FK. No duplicate database/server.

## Security

Reset uses cryptographic32-byte randomness, only SHA256 token hashes in storage, encrypted existing outbox payload, explicit30min single-use expiry and prior-unused-link invalidation. Confirmation reuses the12–72-byte/common-password/bcrypt policy, locks user then token, rechecks current active/verified/non-Admin eligibility and atomically updates hash, consumes reset tokens and revokes all refresh families. Existing middleware also rejects access JWTs from revoked families. Client session state reloads after success; fragment token is removed. No password/token logging or query-string secrets.

New reset throttles:5 requests/IP/hour,3/normalized-identifier/hour (hashed limiter key),10 confirmations/IP/hour. Existing auth/registration/cookie/CSRF/origin/replay/rate controls remain. Mailpit only; public Admin authentication/provisioning/roles unchanged. Existing pending-Seller publish, quantity/commitment, atomic stock, snapshots, cancellation/no-show, QR/OTP lock, explicit handover and moderation/audit rules remain regression-covered.

Fresh scanner found **GO-2026-6859 / CVE-2026-97054** reachable in Go1.26.10. JSON-mode exit0 was not treated as absence of vulnerabilities. Official [Go issue82563](https://go.dev/issue/82563) and [release history](https://go.dev/doc/devel/release#go1.26) confirm the HTTP/1 header-race fix in1.26.11. Minimal patch applied to [toolchain](../go.mod), [Docker build](../Dockerfile) and [manual CI version](../../.github/workflows/quality.yml). No major/module-wide upgrade or CI dispatch. **Post-patch Go1.26.11 scanner: zero reachable advisories; three module-only advisories remain: GO-2026-5932, GO-2026-6860, GO-2026-6866.**

Npm runtime audit:0 findings. Full audit:7 moderate development-tool findings,0 high/critical; no suppression/forced remediation. Existing test-key compatibility/separation follow-up remains operator-reviewed; no automatic credential/key rotation. No comprehensive penetration/legal certification is claimed.

## Executed tests and failed attempts

| Check | Actual result |
|---|---|
| Full final patched Go suite | **176 passed,0 failed,0 skipped tests**, Go1.26.11, integration139.649s; parsed final handoff JSON evidence rechecked after resume |
| Final vet | Passed |
| Password/reset/search/notification/warning-history tests | Actual MySQL-owned disposable schemas; concurrent single-use reset, expiry/invalid policy, session revocation, Admin exclusion, CSRF, notification IDOR/idempotency, SQL scope/injection/reference/paging and actual warning filters passed |
| Two-city data | Actual eligible Dhaka/Chattogram fixtures and hidden-data exclusion passed; no owner geographic edits |
| Frozen full browser | **32/32 passed,2.9m** after resume; real auth/KYC/Claim/moderation plus Mailpit reset, session revocation, Seller counts/search, notifications, Admin timeline, validation focus, exact total and last-portion receipt persistence |
| TypeScript / ESLint / production build | Passed on frozen frontend |
| Targeted checks | Admin/validation2/2, exact-total1/1, responsive/security3/3 passed; not extra feature-completion counts |
| Trusted production-mode role/KYC UI smoke | Final patched outcome recorded below; synthetic mocks only, real registration/reset excluded from owner-staging smoke |
| Security/dependency scans | Post-patch reachable0/module-only3; npm runtime0/dev7 moderate; final private-value/source scan recorded below |

Earlier full Go runs174/175 passed before final cases/security patch; they are not relabeled as176. First28-test UI run21 passed/7 failed: outdated theme/KYC assertions, real mobile overflow and missing recovery route allowlist. Later27/28 found a real Account Center omission of moderation notices; the notices were restored without weakening the assertion. Wrapped-select exact-label mismatch was corrected to the actual accessible combobox name. Cold route timeout was recorded and rerun with established60s UI timeout. Final31 passed with role/CSRF/stock/warning/privacy assertions intact. No Redis reset or cap reduction; only attested test API restarted into a fresh existing test namespace.

Mocks isolate UI states; actual isolated Go/API/Mailpit suites prove server behavior. Production mock smoke never logs into/decides an owner application. Emulation does not certify physical cameras, OS file handling, native dropdowns or actual browser zoom.

## Owner evidence and remaining acceptance

Owner-reported successful flows through Batch18 are preserved: registration/verification/auth/KYC, shop changes, authorization, publication/discovery/reservations/tickets, manual OTP/wrong-Seller/lock/full handover, reviews/reports/moderation/warning/suspend/reactivate, no automatic unhide/restoration, edits/no-show/cancel/reopening/limits/amount snapshots, galleries/Shop/last-chance/safety/reminders/reporter privacy. **18A–18E remain Passed, no new Batch18 bug.** Phase8C KYC fixes are owner-verified; LB-BUG-032 stays withdrawn. These are previous owner results, not new Codex physical tests.

New Phase8D acceptance remains **Owner Manual Pending**. Batch16C counts/search and16E cross-city need retest; M25/M26/M35, actual mobile session stability/gallery/orientation/uploads/native controls/200% zoom remain Pending/Blocked. Cloudflare short-session issue remains external/unresolved; no tunnel/LAN/firewall exposure was enabled.

Legal Terms/Privacy/retention/contact, approved identity re-verification, monitoring/capacity/public deployment and test-key transition remain owner decisions. No legal/retention/cleanup promise invented. Saved Food retains the existing local/current-page convenience scope; no unsupported backend wishlist promise. Notifications intentionally expose safe summaries rather than arbitrary decrypted message bodies. Public password recovery supports Consumer/Seller, not Admin. **No ML, final production/MVP acceptance or public deployment.**

## Local staging preservation

Private ignored backups before refreshes. Same MySQL/Redis/Mailpit container IDs retained; before/after user/Claim/post counts equal; protected account/Seller-profile/document metadata dumps and saved-draft ID/status/version equal. Existing keys/certs/private SMTP preserved. No owner auto-approval/rejection/suspension, volume deletion, Redis flush, native migration or real-customer mutation. Migration23 clean/verified; final post-patch readiness/security evidence below.

## Owner next action and modified files

Use the [grouped retest sheet](phase-8d-owner-manual-retest.md): individual Passed/Failed/Pending/Blocked choice and optional Comment. Start desktop auth/account, Seller Today/search, Consumer details/success/ticket and Admin history/KYC. Reuse existing verified synthetic accounts in separate browser profiles; keep secrets/credentials out of reports. Physical/cross-city prerequisites are explicit. Bugs follow reproduction → minimal fix → regression → owner retest.

Main8D source changes: shared [Account Center/recovery/notifications](../../frontend/src/components/account-center.tsx), [Admin history/picker](../../frontend/src/components/admin-history.tsx), existing role components/styles/time/API helpers; [Seller query repository](../internal/repository/claims.go), [reset service](../internal/service/password_reset.go), [event-read service](../internal/service/account_updates.go), [Admin discovery](../internal/service/admin_discovery.go), corresponding handlers/router; migration23; [Go regressions](../tests/integration/phase8d_account_search_test.go), [UI tests](../../frontend/tests/phase8d.spec.ts); three-file minimal Go patch; reports/owner evidence. Final inventory includes preserved earlier work and is not all attributed as newly written8D.

## Final evidence

| Final observation | Result |
|---|---|
| Running staging binary | Actual copied Linux server build-info reports **go1.26.11**; not merely a changed source pin |
| Patched full Go/vet/scanner | **176 passed,0 failed,0 skipped tests**; integration139.649s; vet passed; scanner reachable0, three module-only findings retained. Backend unchanged by final frontend-only receipt/lint fixes |
| Frozen frontend | Full32/32 browser passed2.9m after resume; final TypeScript/ESLint/build and production smoke results are recorded in the resume addendum below |
| Post-patch production HTTPS UI | **11/11 passed12.8s**, real production CSP/TLS with synthetic mocked role/document data, including last-portion receipt; actual owner registration/reset/approval excluded |
| Post-patch HTTPS security | **10/10 passed**; CSP/HSTS, unauthenticated role denial, Secure SameSite CSRF, wrong-origin403 |
| Staging schema/readiness | Migration23 clean/Verified=true, UTC; new recovery columns/indexes/FK validated; backend and worker HTTP readiness successful |
| Preservation | Private backups retained; MySQL/Redis/Mailpit container IDs unchanged. Protected account/application/KYC metadata and saved-draft comparisons equal; user/Claim/post counts equal across refresh. No owner decisions or native migration |
| Runtime mail/public access | Effective worker Mailpit-only, unauthenticated local sink; no Google SMTP. Connector count0 and optional3444 edge stopped; no public/LAN access |
| Source/private integrity | Gitleaks0 findings;14 known private values compared with0 matches; no private/runtime paths, private visitor identities or live tunnel names. Original private key/cert/visitor hashes and43 historical migration-directory entries unchanged; migrations1–22 not edited |
| Frontend language | Static frontend scan0 Bengali source files, excluding approved currency symbol |
| Git/CI | main, HEAD50446bebc9bd40bcd8b0e7144290830b51a0741e unchanged;0 staged files, no commit/push/force/history rewrite. Manual workflow version updated only; no hosted CI dispatch or claimed hosted success |
| Cleanup | Only owned test web/API processes stopped; existing fixture schemas/data/containers/volumes/log evidence kept. Healthy owner HTTPS staging remains available |

## Resumed interruption — final verification addendum

Interrupted source edits and the original approved prompt were rechecked against Git, new files, test logs and this register. No prior changes were discarded. The oversized documentation command previously failed with Windows error206 before writing; existing reports were preserved. Reservation search now uses case-insensitive escaped title matching plus the already-visible reference (including `#`); typing a search draft does not reset Page2 until submission. These changes were already present and were not recreated.

The final last-packet regression exposed a genuine lifecycle bug: immediate public stock reload unmounted the success receipt when the last portion became sold out. Fresh success now remains visible; closing it refreshes stock, while ticket/reservation links navigate normally. No stock, Claim status, snapshot or API transaction rules changed. The before-fix regression failed; an intermediate fixed-version assertion incorrectly assumed exactly one initial GET under development StrictMode. It now compares with the captured pre-reservation read baseline and still rejects any premature refresh. Targeted1/1 and final full32/32 passed.

The resumed default ESLint run failed on generated `.next-phase8c-*` framework output (1305 errors/30755 warnings), not project source. The existing generated-build ignore was generalized to `.next-*/**`; no application rule, test assertion or source directory was excluded. Final default ESLint, production build and TypeScript all passed. Full browser32/32 passed2.9m; refreshed production HTTPS synthetic smoke11/11 passed12.8s; read-only HTTPS security10/10 passed. Final Go source was unchanged by these client/config fixes; its recorded exact-source full176-test run, vet and scanner were rechecked, not fabricated as a new execution.

Only the existing staging frontend was rebuilt/recreated after the receipt fix. A private ignored logical backup was taken; MySQL/Redis/Mailpit identities, user/Claim/post counts, protected account/Seller/KYC metadata and draft comparisons remained equal. Schema23 remains clean/verified and readiness passed. No native migration or account mutation was performed. Password-reset delivery is verified through isolated Mailpit only; restricted Google template authorization was not broadened and real external recovery delivery remains unverified. Google SMTP and Cloudflare remain disabled.

Evidence logs remain outside the source tree under the owner's local temporary directory: `phase8d-resume-browser.log`, `phase8d-resume-lint-final.log`, `phase8d-resume-build.log`, `phase8d-resume-tsc-final.log`, `phase8d-resume-staging.log`, `phase8d-resume-production-smoke.log`, `phase8d-resume-https.log`; exact backend evidence is `phase8d-handoff-go.jsonl` and `phase8d-handoff-vet.log`. Logs are not proposed for publication. New owner/manual acceptance remains Pending/Blocked as recorded in the separate retest sheet; initial31-case historical successes above are superseded by this final32-case result.

Final redacted source audit (`phase8d-resume-security.log`):297 safe source files,14 known private credential values compared with0 matches,0 private/runtime paths, Gitleaks0 findings; original private baseline hashes and43 historical migration-directory entries preserved. Frontend Bengali scan0 and `git diff --check` passed. Exactly43 tracked content modifications plus40 new files remain uncommitted,0 staged; HEAD unchanged. Only verified task-owned test processes were stopped. Cleanup initially rejected an unexpected child before any broad termination; inspection identified Windows console host, and only the verified frontend parent was subsequently stopped. No arbitrary process or owner service was terminated.

## বাংলা completion summary

অনুমোদিত Phase8D-এর interface এবং functional changes existing application-এই যুক্ত হয়েছে। Consumer, Seller ও Admin-এর shared design/controls এক করা হয়েছে; নতুন auth dialog, Account Center, email-link password recovery, notification bell, explicit food search, modern Food Details/reservation card, success dialog, ticket/history এবং readable Admin search/audit/history কাজ করছে। Seller Today-তে actual zero/nonzero counts আলাদা cards-এ দৃশ্যমান এবং server-side own-reservation search/status/date/sort/pagination রয়েছে। আগের auth/KYC/stock/OTP/QR/handover/moderation business rules বদলানো হয়নি।

শুধু tests সবুজ করতে assertions বা security checks কমানো হয়নি। বাস্তব mobile overflow, missing recovery route এবং Account Center থেকে পুরোনো moderation notices বাদ পড়ার regression পাওয়া ও সংশোধন হয়েছে। Fresh scanner-এর নতুন reachable Go advisory-ও compatible1.26.11 patch দিয়ে ঠিক করে actual binary/test/scanner যাচাই করা হয়েছে। Npm runtime findings0; development7 moderate এবং Go module-only3 advisory এখনও maintenance follow-up।

Native database, owner accounts, KYC, drafts, Claims, keys, Mailpit এবং migration history সংরক্ষিত। নতুন23 migration additive; private backup/readiness/preservation evidence যাচাই করা হয়েছে। Public tunnel, real Gmail SMTP, paid service, production deployment, ML, Git commit/push হয়নি। Owner Batch18A–E এবং Phase8C passes অক্ষত; নতুন8D manual acceptance এখনো Pending। Physical QR/mobile/actual200% zoom/cross-city manual coverage এবং legal/operational সিদ্ধান্ত বাকি।

পরবর্তী কাজ: [32-case grouped sheet](phase-8d-owner-manual-retest.md)-এ existing synthetic accounts দিয়ে desktop retest, বিশেষত D-F01/D-F02 counts/search, তারপর নতুন Consumer/Admin flows। প্রত্যেক row-এ Passed/Failed/Pending/Blocked এবং optional Comment রয়েছে। Actual confirmation ছাড়া Owner Manual Passed বা ML/production readiness দেওয়া হয়নি।


## Final whole working-tree inventory

83 content-changed/new files (43 tracked modifications, 40 new), including preserved earlier phases;0 staged. Stat-only Git entries may increase the displayed status count. This inventory is not a claim that all files were newly authored in8D.

- [.github/workflows/quality.yml](../../.github/workflows/quality.yml)
- [backend/cmd/db-schema-check/main.go](../cmd/db-schema-check/main.go)
- [backend/cmd/server/main.go](../cmd/server/main.go)
- [backend/Dockerfile](../Dockerfile)
- [backend/docs/phase-8-non-ml-functionality-audit.md](../docs/phase-8-non-ml-functionality-audit.md)
- [backend/docs/phase-8-non-ml-test-report.md](../docs/phase-8-non-ml-test-report.md)
- [backend/docs/phase-8-owner-manual-testing-checklist.md](../docs/phase-8-owner-manual-testing-checklist.md)
- [backend/docs/phase-8-remaining-work-roadmap.md](../docs/phase-8-remaining-work-roadmap.md)
- [backend/docs/phase-8b-implementation-report.md](../docs/phase-8b-implementation-report.md)
- [backend/docs/phase-8c-admin-kyc-review-fix.md](../docs/phase-8c-admin-kyc-review-fix.md)
- [backend/docs/phase-8d-global-frontend-modernization-report.md](../docs/phase-8d-global-frontend-modernization-report.md)
- [backend/docs/phase-8d-owner-manual-retest.md](../docs/phase-8d-owner-manual-retest.md)
- [backend/go.mod](../go.mod)
- [backend/internal/authn/common-passwords.txt](../internal/authn/common-passwords.txt)
- [backend/internal/authn/password_test.go](../internal/authn/password_test.go)
- [backend/internal/authn/password.go](../internal/authn/password.go)
- [backend/internal/handler/account_updates.go](../internal/handler/account_updates.go)
- [backend/internal/handler/admin_discovery.go](../internal/handler/admin_discovery.go)
- [backend/internal/handler/auth.go](../internal/handler/auth.go)
- [backend/internal/handler/claims.go](../internal/handler/claims.go)
- [backend/internal/handler/market.go](../internal/handler/market.go)
- [backend/internal/handler/password_reset.go](../internal/handler/password_reset.go)
- [backend/internal/maildelivery/outbox.go](../internal/maildelivery/outbox.go)
- [backend/internal/model/claims.go](../internal/model/claims.go)
- [backend/internal/model/market.go](../internal/model/market.go)
- [backend/internal/repository/admin_discovery.go](../internal/repository/admin_discovery.go)
- [backend/internal/repository/claims.go](../internal/repository/claims.go)
- [backend/internal/repository/market.go](../internal/repository/market.go)
- [backend/internal/router/private_test.go](../internal/router/private_test.go)
- [backend/internal/router/private.go](../internal/router/private.go)
- [backend/internal/router/router.go](../internal/router/router.go)
- [backend/internal/service/account_updates.go](../internal/service/account_updates.go)
- [backend/internal/service/admin_discovery.go](../internal/service/admin_discovery.go)
- [backend/internal/service/admin.go](../internal/service/admin.go)
- [backend/internal/service/auth.go](../internal/service/auth.go)
- [backend/internal/service/authentication.go](../internal/service/authentication.go)
- [backend/internal/service/claims.go](../internal/service/claims.go)
- [backend/internal/service/deadline_test.go](../internal/service/deadline_test.go)
- [backend/internal/service/discovery.go](../internal/service/discovery.go)
- [backend/internal/service/market.go](../internal/service/market.go)
- [backend/internal/service/password_reset.go](../internal/service/password_reset.go)
- [backend/internal/service/posts.go](../internal/service/posts.go)
- [backend/internal/service/public_cache.go](../internal/service/public_cache.go)
- [backend/migrations/000022_declared_consume_deadline.down.sql](../migrations/000022_declared_consume_deadline.down.sql)
- [backend/migrations/000022_declared_consume_deadline.up.sql](../migrations/000022_declared_consume_deadline.up.sql)
- [backend/migrations/000023_account_recovery_notifications.down.sql](../migrations/000023_account_recovery_notifications.down.sql)
- [backend/migrations/000023_account_recovery_notifications.up.sql](../migrations/000023_account_recovery_notifications.up.sql)
- [backend/tests/integration/kyc_security_test.go](../tests/integration/kyc_security_test.go)
- [backend/tests/integration/phase8_discovery_test.go](../tests/integration/phase8_discovery_test.go)
- [backend/tests/integration/phase8d_account_search_test.go](../tests/integration/phase8d_account_search_test.go)
- [deploy/compose.staging.yml](../../deploy/compose.staging.yml)
- [deploy/scripts/local-staging.ps1](../../deploy/scripts/local-staging.ps1)
- [frontend/package-lock.json](../../frontend/package-lock.json)
- [frontend/eslint.config.mjs](../../frontend/eslint.config.mjs)
- [frontend/package.json](../../frontend/package.json)
- [frontend/src/app/[locale]/[[...path]]/page.tsx](../../frontend/src/app/[locale]/[[...path]]/page.tsx)
- [frontend/src/app/globals.css](../../frontend/src/app/globals.css)
- [frontend/src/app/page.tsx](../../frontend/src/app/page.tsx)
- [frontend/src/components/account-center.tsx](../../frontend/src/components/account-center.tsx)
- [frontend/src/components/account.tsx](../../frontend/src/components/account.tsx)
- [frontend/src/components/admin-history.tsx](../../frontend/src/components/admin-history.tsx)
- [frontend/src/components/admin.tsx](../../frontend/src/components/admin.tsx)
- [frontend/src/components/browse.tsx](../../frontend/src/components/browse.tsx)
- [frontend/src/components/food-details.tsx](../../frontend/src/components/food-details.tsx)
- [frontend/src/components/kyc-preview.tsx](../../frontend/src/components/kyc-preview.tsx)
- [frontend/src/components/lastbite.tsx](../../frontend/src/components/lastbite.tsx)
- [frontend/src/components/moderation.tsx](../../frontend/src/components/moderation.tsx)
- [frontend/src/components/private-pdf.tsx](../../frontend/src/components/private-pdf.tsx)
- [frontend/src/components/reservations.tsx](../../frontend/src/components/reservations.tsx)
- [frontend/src/components/seller.tsx](../../frontend/src/components/seller.tsx)
- [frontend/src/components/ui.tsx](../../frontend/src/components/ui.tsx)
- [frontend/src/lib/auth.tsx](../../frontend/src/lib/auth.tsx)
- [frontend/src/lib/market.tsx](../../frontend/src/lib/market.tsx)
- [frontend/src/lib/navigation.ts](../../frontend/src/lib/navigation.ts)
- [frontend/src/lib/public-data.tsx](../../frontend/src/lib/public-data.tsx)
- [frontend/src/lib/public-server.ts](../../frontend/src/lib/public-server.ts)
- [frontend/tests/auth.spec.ts](../../frontend/tests/auth.spec.ts)
- [frontend/tests/claims.spec.ts](../../frontend/tests/claims.spec.ts)
- [frontend/tests/discovery-audit.spec.ts](../../frontend/tests/discovery-audit.spec.ts)
- [frontend/tests/frontend.spec.ts](../../frontend/tests/frontend.spec.ts)
- [frontend/tests/kyc-review.spec.ts](../../frontend/tests/kyc-review.spec.ts)
- [frontend/tests/phase8b.spec.ts](../../frontend/tests/phase8b.spec.ts)
- [frontend/tests/phase8d.spec.ts](../../frontend/tests/phase8d.spec.ts)
