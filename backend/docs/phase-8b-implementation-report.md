# Phase 8B — Non-ML implementation and verification

তারিখ: ৮ নভেম্বর ২০২৬। Baseline `50446bebc9bd40bcd8b0e7144290830b51a0741e`, branch `main`। **কোনো commit/push হয়নি। Owner Manual Pending; ML blocked।** Phase 8A-এর আটটি uncommitted file ও পাঁচটি সংশোধন সংরক্ষিত।

## ফলাফল ও requirement mapping

| Required increment | বর্তমান implementation / evidence |
|---|---|
| B03/B04/B05, PH8-G01 | Eligible public City/Area, dependent reset; All/Sell/Free; optional explicit price ceiling; validated UTC strict nonempty pickup interval overlap; boundary-only contact excluded; exact Dhaka display; composed filters and page reset |
| B08/U07, PH8-G08 | Detail verified-Seller badge, shop link, gallery count/thumbnails/previous/next/swipe/keyboard; last-chance SQL pickup_end in (now,now+2h], no expired/hidden/out-of-stock inclusion |
| B09, PH8-G02 | Dynamic server routes fetch only eligible public projection; titles in raw browse/detail HTML; no forwarded client cookies/authorization; no-store SSR, safe fallback/client revalidation; stable server render-year seed prevents clock-related hydration differences |
| S15, PH8-G03 | Redis public browse cache: TTL 15s, 256 direct-mapped slots per opaque server/database scope, 256KiB entry bound, first five pages only; stable validated filter key; content revision verified before/after hits and before storing; relative two-hour query bypasses cache |
| U06, PH8-G07 | Seller Today counts from actual Seller-owned Claims/current effective pickup windows overlapping the Dhaka day; reusable today reservation list, cross-midnight schedule, no fabricated analytics |
| PH8-G09 | Public shop retrieval uses existing posts endpoint seller_id + server pagination; more than 50 listings across Sellers tested; drafts/media/eligibility restrictions retained |
| P16, PH8-G04 | Explicit nullable Seller consume_by; warning during [deadline−1h,deadline), passed message at/after deadline, live client threshold update; existing room-temperature warning retained; no safety certification or eligibility rewrite |
| S12, PH8-G05 | Embedded auditable offline common-password denylist, 12–72 UTF-8 bytes and bcrypt; new Consumer/Seller/password-setting Admin provisioning only; existing weak account login not blocked by new setting policy |
| U04, PH8-G06 | Unauthenticated route redirects preserve safe intended relative paths; encoded control/backslash/network paths and login loops rejected; role-safe return routing; direct private Admin login, no public Admin navigation |
| PH8-S01 | Test Go listener 127.0.0.1 and Next test listener 127.0.0.1; actual ports 18080/3001 loopback; native and staging origin/security separate; no LAN edge |

The local staging start script also now rebuilds backend, worker and migration-runner image tags together; a shared Compose build context alone had left the latter two stale. Actual migration/readiness recheck confirms the fix.

**117 scoped criteria: 105 V / 12 U / 0 P / 0 M.** Eleven former P/M rows have bounded implementation and automated evidence. This is not a completion percentage or whole-product acceptance. Twelve manual/NFR/owner-dependent criteria remain U; none is upgraded by emulation or adjacent tests. Required code gaps identified in Phase 8A are addressed; owner acceptance, legal/operational certification and device checks remain.

## Important decisions and compatibility

- Nullable migration **000022** adds only posts.consume_by DATETIME(3). Legacy rows stay NULL; no deadline inferred from preparation, pickup or consume_within_hours. Existing migrations 1–21 are unchanged. Schema 21 remains compatible for reads/ordinary post writes; saving a nonempty deadline requires 22. Down migration refuses if declared values exist; no owner downgrade was run.
- Optional declaration is conservative compatibility behavior, not approval to require every legacy/new post to supply a deadline. If mandatory declaration or automatic marketplace exclusion after consume_by is wanted, obtain a separate owner decision. Current eligibility remains the approved operational pickup/stock/status policy.
- Cache prioritizes correctness over latency: bounded database revision reads still happen on hits; this is not a claimed speedup/capacity SLA. More than 10,000 revision rows bypass cache. Visibility, stock, publication, edit, profile/account moderation and review state influence the content stamp. Redis outage falls back to database for public discovery, but authentication rate limits remain fail-closed. Reservations always use existing authoritative transactions, never cache stock.
- Existing lock ordering, immutable Claim snapshots, earlier-pickup prohibition, OTP/QR lock, explicit handover and cancellation/no-show policies remain intact. A declared-deadline change is audited as a material edit; legacy snapshots are not rewritten.
- Common-password list is a curated offline baseline, not an exhaustive breached-password service. Review it in future security maintenance; no external password API or recovery feature introduced.

## Actual automated verification

| Check | Observed result |
|---|---|
| Full Go suite, isolated MySQL/Redis | **167 tests passed, 0 failed, 0 skipped tests**; 13 tested packages, integration 144.295s. Packages with no test files are not counted as skipped tests |
| go vet ./... | Passed |
| Focused new discovery/cache/deadline/password tests | Passed; included again in full Go run |
| TypeScript and ESLint | Passed, including final fixture synchronization changes |
| Next.js production build | Passed; public home/detail routes dynamic SSR, no application build error |
| Full Playwright suite | **20/20 passed, 0 skipped, 2.7m**, single worker with real isolated API/MySQL/Redis/Mailpit plus explicitly mocked discovery/UX cases |
| govulncheck official module/symbol analysis | Executed successfully; **0 reachable findings**, 3 module-only advisories: GO-2026-5932, GO-2026-6860, GO-2026-6866. Not zero total advisories |
| npm dependency review | Fresh runtime audit: **0 findings, exit 0**. Full audit: **8 moderate, 0 high/critical, exit 1**, development lint chain. No suppression or uncontrolled upgrade. Suggested automatic fix downgrades eslint-config-next to major 15 while app uses Next 16; not applied. Plan a separately reviewed compatible lint-chain update with tsc/lint/build/E2E, not audit --force |
| Final local staging / HTTPS / secret checks | Recorded in final infrastructure verification below; do not infer from Go/browser success |

### Failed attempts and fixes — not concealed

An initial new cache test accidentally published a fixture before exercising the draft transition; the fixture was corrected to use the real draft path. Earlier browser runs exposed missing synthetic eligible SSR inventory and a mobile-hidden theme selector; fixtures/visible-navigation selector were corrected. The 20-test run initially had **15 passed / 5 failed**, with registration HTTP 503. Exactly two manually inserted synthetic SSR Seller fixtures lacked identity_normalized_at. Existing repository fail-closed legacy-identity readiness check correctly blocked registration. Those two isolated fixture markers were repaired with exact synthetic-name/email/hash predicates; fixture creation now sets the marker. No production check was weakened and no owner row changed. The first local staging refresh still reported migration 21 because the existing helper rebuilt only the backend image. The helper was corrected to build all three role images and actual preparation repeated with another private backup. A custom readiness probe initially incorrectly expected the worker to return JSON; its documented endpoint returns empty HTTP 200. The HTTP/status check confirms healthy readiness; no service change was required.

The next full run had **18 passed / 2 failed**: old mocked discovery tests inspected legitimate initial SSR seed content before browser revalidation. Tests now await the expected mocked title(s), then assert the original exact minute/order requirements. The final complete run passed **20/20**; no assertion or rate limit was relaxed. Only the isolation-attested test API was restarted into a fresh existing TEST_RATE_NAMESPACE, with unchanged caps; no Redis reset.

### Test inventory and limits

- [Phase 8 discovery/cache integration](../tests/integration/phase8_discovery_test.go): overlap boundaries, timezone/year validation, dynamic eligible geography, Sell/Free/last chance, Seller-scoped >50 inventory, Dhaka Today/cross-midnight, cache hit/expiry/publication/edit/reserve/cancel/reopen/moderation/suspension/concurrent changes/outage, HTTP weak-password feedback and existing-account weak-login compatibility.
- [Deadline tests](../internal/service/deadline_test.go), [password tests](../internal/authn/password_test.go), [browser Phase 8B tests](../../frontend/tests/phase8b.spec.ts), [preserved discovery regressions](../../frontend/tests/discovery-audit.spec.ts), existing auth/Claim/hydration/security suites all retained.
- Raw HTML/privacy and hydration exercise the actual public API with synthetic public data. Mocked gallery/filter/clock/Unicode browser cases isolate presentation; they are not physical-camera acceptance or a production load test. Existing real-browser auth and Claim suite continues to test verification, approval, reservations, independent QR/OTP and explicit handover against the isolated backend.

## Security and preserved resources

Integration tests use owned disposable schemas under the existing isolated MySQL service; browser tests use lastbite_schema_test, not native lastbite or owner lastbite_staging. Redis uses existing bounded test namespaces/DBs; no FLUSH. Native database and owner accounts were not used to satisfy tests. Existing fixture signing/encryption material was reused privately for compatibility; independent test-secret migration remains an owner-approved follow-up, not an automatic rotation. Dedicated staging has its own preserved keys.

Mailpit remains the only transport used here. No Google SMTP activation or external recipient delivery. No cloudflared/public tunnel, LAN/firewall opening, paid service, hosted CI dispatch or public deployment. Cloudflare approximately five-second session expiry remains unresolved external infrastructure behavior; initial owner-reported access is not stable-session certification.

Production runtime npm findings and development-tool advisories must be distinguished. Legal terms/privacy/retention, Seller re-verification policy and production monitoring/capacity remain owner-dependent; no legal promises, auto-suspension or new business rules invented.

## Owner manual acceptance and next action

[Mandatory Bengali owner checklist](phase-8-owner-manual-testing-checklist.md): **37 cases in 15 groups**, desktop **Owner Manual Pending**, physical camera/device prerequisites explicitly **Blocked** until a separately approved trusted phone HTTPS path exists. Exact English UI labels, account roles, prerequisites, synthetic data, navigation/actions, expected/actual fields, status, bug ID and restoration guidance are included. Existing owner accounts must not be auto-approved/reset.

After final staging readiness is confirmed below, start M01 on **https://localhost:3443**, keep Mailpit private at **http://127.0.0.1:18025**, and use separate browser profiles per role. Do not treat another tab as another account session. Record actual outcomes and report reproducible issues for fix → regression → owner retest. Physical QR/iPhone/Android long-session/Seller/Admin acceptance, legal/operational gates remain. **ML must not begin.**

## Modified files

**49 working-tree files**, including the preserved Phase 8A work: 30 tracked modified + 19 new source/test/docs files. Nothing staged, committed or pushed. Private ignored backups/logs/artifacts are not part of this list.

- [backend/cmd/db-schema-check/main.go](../cmd/db-schema-check/main.go)
- [backend/cmd/server/main.go](../cmd/server/main.go)
- [backend/docs/phase-8-non-ml-functionality-audit.md](../docs/phase-8-non-ml-functionality-audit.md)
- [backend/docs/phase-8-non-ml-test-report.md](../docs/phase-8-non-ml-test-report.md)
- [backend/docs/phase-8-owner-manual-testing-checklist.md](../docs/phase-8-owner-manual-testing-checklist.md)
- [backend/docs/phase-8-remaining-work-roadmap.md](../docs/phase-8-remaining-work-roadmap.md)
- [backend/docs/phase-8b-implementation-report.md](../docs/phase-8b-implementation-report.md)
- [backend/internal/authn/common-passwords.txt](../internal/authn/common-passwords.txt)
- [backend/internal/authn/password.go](../internal/authn/password.go)
- [backend/internal/authn/password_test.go](../internal/authn/password_test.go)
- [backend/internal/handler/auth.go](../internal/handler/auth.go)
- [backend/internal/handler/market.go](../internal/handler/market.go)
- [backend/internal/model/market.go](../internal/model/market.go)
- [backend/internal/repository/claims.go](../internal/repository/claims.go)
- [backend/internal/repository/market.go](../internal/repository/market.go)
- [backend/internal/router/router.go](../internal/router/router.go)
- [backend/internal/service/admin.go](../internal/service/admin.go)
- [backend/internal/service/auth.go](../internal/service/auth.go)
- [backend/internal/service/authentication.go](../internal/service/authentication.go)
- [backend/internal/service/deadline_test.go](../internal/service/deadline_test.go)
- [backend/internal/service/discovery.go](../internal/service/discovery.go)
- [backend/internal/service/market.go](../internal/service/market.go)
- [backend/internal/service/posts.go](../internal/service/posts.go)
- [backend/internal/service/public_cache.go](../internal/service/public_cache.go)
- [backend/migrations/000022_declared_consume_deadline.down.sql](../migrations/000022_declared_consume_deadline.down.sql)
- [backend/migrations/000022_declared_consume_deadline.up.sql](../migrations/000022_declared_consume_deadline.up.sql)
- [backend/tests/integration/phase8_discovery_test.go](../tests/integration/phase8_discovery_test.go)
- [deploy/compose.staging.yml](../../deploy/compose.staging.yml)
- [deploy/scripts/local-staging.ps1](../../deploy/scripts/local-staging.ps1)
- [frontend/package.json](../../frontend/package.json)
- [frontend/src/app/[locale]/[[...path]]/page.tsx](../../frontend/src/app/[locale]/[[...path]]/page.tsx)
- [frontend/src/app/globals.css](../../frontend/src/app/globals.css)
- [frontend/src/app/page.tsx](../../frontend/src/app/page.tsx)
- [frontend/src/components/account.tsx](../../frontend/src/components/account.tsx)
- [frontend/src/components/browse.tsx](../../frontend/src/components/browse.tsx)
- [frontend/src/components/food-details.tsx](../../frontend/src/components/food-details.tsx)
- [frontend/src/components/lastbite.tsx](../../frontend/src/components/lastbite.tsx)
- [frontend/src/components/reservations.tsx](../../frontend/src/components/reservations.tsx)
- [frontend/src/components/seller.tsx](../../frontend/src/components/seller.tsx)
- [frontend/src/components/ui.tsx](../../frontend/src/components/ui.tsx)
- [frontend/src/lib/market.tsx](../../frontend/src/lib/market.tsx)
- [frontend/src/lib/navigation.ts](../../frontend/src/lib/navigation.ts)
- [frontend/src/lib/public-data.tsx](../../frontend/src/lib/public-data.tsx)
- [frontend/src/lib/public-server.ts](../../frontend/src/lib/public-server.ts)
- [frontend/tests/auth.spec.ts](../../frontend/tests/auth.spec.ts)
- [frontend/tests/claims.spec.ts](../../frontend/tests/claims.spec.ts)
- [frontend/tests/discovery-audit.spec.ts](../../frontend/tests/discovery-audit.spec.ts)
- [frontend/tests/frontend.spec.ts](../../frontend/tests/frontend.spec.ts)
- [frontend/tests/phase8b.spec.ts](../../frontend/tests/phase8b.spec.ts)

## Final infrastructure verification

- Existing local staging refreshed from current source after private ignored logical backups. Native lastbite was not migrated. Owner staging **lastbite_staging: migration 22, Dirty=false, Verified=true**, UTC session, all 16 required tables/constraints/index checks pass.
- Actual backend and worker readiness **HTTP 200**, Docker health healthy. Worker intentionally returns an empty 200 body; JSON is not its contract. Frontend serves **https://localhost:3443** with verified local CA.
- Existing MySQL/Redis/Mailpit container IDs unchanged; user, Claim and post row counts unchanged before/after the additive migration. No account reset, volume deletion, Redis flush, media/KYC deletion or key rotation. No existing consume_by values backfilled.
- **10 read-only trusted local HTTPS checks passed**: frontend 200/CSP/camera policy/HSTS, private-role 401, hidden operations 404, host-only Secure SameSite CSRF cookie and valid-token/wrong-origin 403. Tests neither logged into owner accounts nor printed CSRF values.
- **43 offline tunnel policy/lifecycle checks passed**. No connector launched. cloudflared process count **0**; optional edge remains stopped. Compose merged topology validated privately; Caddy configuration valid; PowerShell parser **0 syntax errors**. Test listeners verified 127.0.0.1:3001/18080.
- Source/private-value audit: **0 Gitleaks findings**, **0 matches** against 14 known private credential values; private visitor/runtime hostname comparisons clear, **0 private paths** in proposed tree. Full Git history: **7 commits scanned, 0 findings**. Original private credential/certificate/visitor hashes and 43 historical migration-directory entries (42 SQL files for versions 1–21 plus marker) unchanged. Backups remain ignored under the private staging directory; contents never printed or included in source reports.
- Frontend English-only static scan: **0 Bengali source files**, excluding the approved currency symbol. No visible Bengali UI introduced.
- Git HEAD remains **50446bebc9bd40bcd8b0e7144290830b51a0741e**, main. **49 uncommitted files; nothing staged, committed or pushed.** Git diff whitespace validation passed. No GitHub Actions dispatch or claimed hosted CI success.
- **Owner testing can begin on desktop local staging** using M01 and subsequent checklist dependencies. Physical tests remain Blocked pending separately approved trusted access. All owner outcomes remain Pending/Blocked; production readiness and ML readiness are not granted.
