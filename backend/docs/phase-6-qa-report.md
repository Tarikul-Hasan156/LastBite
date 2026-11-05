# Phase 6 — QA evidence

Date: 5 November 2026. Heavy suites were sequenced rather than running Go integration, Chrome and image compilation simultaneously. This report distinguishes engineering/local evidence from external staging, physical hardware and production assertions.

## Environment and isolation

- Windows development host; native Workbench MySQL 8.0.42 on loopback 3306, `lastbite`, verified UUID. Native domain tables remained empty; no synthetic native accounts/Claims were created.
- Existing Docker MySQL 8.0.46 test instance, loopback port 60670, base `lastbite_schema_test`. Integration helpers create/drop only unique `lastbite_schema_test_<timestamp>` schemas and reject native/non-loopback targets.
- Browser backend on 18080, frontend on 3001, safe Mailpit SMTP 1025/API 8025, Redis test DB 1. Phase 6 dependency/worker tests use explicitly guarded loopback Redis DB 2 with uniquely owned rate keys and owned worker lifecycle; no native Redis DB 0 reset.
- Go 1.26.10 selected through go.mod toolchain; Node 24.22.2 local portable installation. Existing Chrome/Playwright used, one browser worker. Production-image smoke used a separate loopback-only disposable frontend container on 3002.

## Commands and observed results

| Command/check | Observed result |
|---|---|
| `go test ./... -count=1 -timeout=10m` with isolated DSN/recovery client/Redis DB 2 | **Passed**, all packages, final integration **246.982 seconds** (earlier baseline run: 239.048 seconds) |
| `go vet ./...` | **Passed**, including subsequent final-source check |
| Final targeted security/recovery/infrastructure suite | **Passed**, latest integration **25.874 seconds**; config and log-redaction tests passed |
| Actual private Admin CLI + protected operations endpoint | **Passed** in an owned disposable schema; creation once, repeat no-op, verification gate, safe output, anonymous operational access rejected |
| Actual `TestPhaseSixWorkerRestartReplay` | **Passed**, package **5.615 seconds**; two completed tasks/restarts, one no-show mutation, graceful completion observed |
| Official `govulncheck@v1.9.0` final/verbose | **0 reachable, 0 affected imported packages**; 3 module-only findings detailed below |
| `npm audit --omit=dev` | **0 runtime findings** |
| Full `npm audit` | **8 moderate dev-tool findings**, no high/critical finding; no unsafe major downgrade applied |
| `tsc --noEmit` | **Passed** |
| Explicit ESLint scan of `src tests next.config.ts playwright.config.ts eslint.config.mjs` | **Passed** |
| Production Next.js build inside deterministic `npm ci` Docker build | **Passed**, Next 16.4.4 compiled, typechecked and generated routes; build stage **38.4 seconds** |
| Backend Docker build/runtime | **Passed** for final source; Linux container SQL/Redis readiness, public API 200, UID 10001/read-only root filesystem, SIGTERM exit 0, labelled cleanup |
| Frontend Docker build | **Passed**; runtime user `node` |
| Native target / backend scope negative tests | **Passed**, rejected before mutations; positive isolated bootstrap + security browser test **1/1 passed**, **5.9 seconds** |
| Staging `docker compose ... config --no-env-resolution --quiet` | **Passed**, no services deployed or private env loaded |
| GitHub quality workflow YAML parse | **Passed**; actual GitHub Actions run **Not executed** (no Git repository/remote) |
| Full Chrome suite on isolated real API | **9/9 passed**, initial **2.6 minutes**, then final isolation-attested rerun **1.6 minutes** |
| Production frontend container public/security/mobile smoke | **1/1 passed**, **7.6 seconds**; HTTP/API rewrite both 200; production CSP omits unsafe-eval; separate configuration checks passed for HTTPS-only HSTS |
| Native schema checker | **Migration 21, clean, Verified=true**, required keys/FKs/CHECKs/triggers and preserved row counts |
| Native and isolated hardened `/ready` | **Ready**, dependencies connected |

The full Go run preceded the final explicit secure-SMTP startup guard and the separate worker-restart test. Those final changes/cases were verified by subsequent targeted suites, `go vet` and final binary builds. The frozen release source subsequently passed another complete Go run (246.982 seconds), go vet, and the final backend image build, including the isolation/rate-namespace guards. No timeout was counted as a passed check.

## Recovery failure, fix and rehearsal

The first actual isolated restore failed with MySQL ERROR 1064 at a dumped single-statement append-only trigger. Investigation printed only relevant synthetic schema/comment lines, never data/pickup secrets. The behavior was traced to mysqldump executable-comment output containing the single-statement trigger terminator.

Migration 21 retains exactly the same four audit SIGNAL restrictions using BEGIN/END bodies; migrations 1–20 remain unchanged. A real mysqldump export and mysql-client import into a second owned disposable schema then passed. Recovery data includes a Reserved Claim, a Collected Claim/review, images/relations, encrypted notifications and migration metadata. The restored service decrypted the same pickup credential, preserved the snapshot, returned the real review aggregate and rejected snapshot tampering. One recorded run exported 63,288 bytes with SHA-256 `f7d3f5ad7bd4db00675ccdd696845ba0face4fb174f3eef15e28220f6d3bdb98`; digests/bytes naturally vary with randomized synthetic tokens/timestamps.

Native backup script ran before and after version 21 with owner/SYSTEM ACLs and integrity manifests. Native data was not imported elsewhere. The configured native private-storage path was verified to match the hardened directory; private environment content hash remained unchanged after ACL restriction. Separate secret/key recovery and production-size/time objectives remain owner/deployment work; the rehearsal is not proof that losing keys or production storage is recoverable without the approved vault/media backup process.

## Dependency and outage reliability

- Real Redis rate limiter allowed two requests and rejected the next under a unique test key. A refused loopback connection returned failure rather than bypassing the limiter. Native Redis was not stopped.
- Liveness stayed available while readiness returned 503 for the isolated failed dependency. Readiness recovered with reachable Redis and rejected a closed isolated database connection.
- Injected SMTP failure preserved the committed Reserved Claim, stored generic delivery failure/retry state, and later delivered the two unique business notification entries once under the test mailer. No SMTP error contents or recipients were logged.
- Actual Asynq server/scheduler startup, queued maintenance completion, cancellation/join, restart and replay were observed in Redis DB 2. No-show history/restoration remained exactly once. This is stronger than treating a queued task as completed processing.
- Existing refresh replay, CSRF, suspension/session revocation, role/IDOR, pickup-lock, handover replay, stock/edit/moderation races and append-only tests remained in the full regression.

## Functional and browser coverage

The real-API suite covers Consumer email verification/phone login/session rotation/logout; unverified/role spoof restrictions; Seller private documents and pending publishing restrictions; Admin approval; real image upload/post creation/browse/edit/cancel; stock and durable lost-response reservation retry; OTP and QR credential verification with explicit handover; cancellation/history; private review submission and escaped feedback; public rating/count; report post and Seller submission/duplicates; Admin hiding and aggregate exclusion; active-Claim moderation cancellation/ticket credential removal; warnings, session revocation and safe reactivation. Remaining detailed negative/concurrency cases are integration tests rather than fictitious browser tests for each branch.

Physical QR capture was **not** performed. Chrome simulated both unsupported BarcodeDetector and camera permission denial, verified clear manual fallback and camera unmount on changing method, then submitted an actual server-validated QR credential. No simulated camera is described as a real mobile camera test.

## Mobile/accessibility/theme scope

- Public navigation/registration checked at widths **320, 360, 390, 768 and 1440**, with no unintended document overflow in the sampled routes.
- Reservation tickets checked at 320/390 in both established themes; broader desktop flows run at 1440.
- Form labels and keyboard focus progression checked; review native-radio keyboard selection remains covered. Dialogs now expose their visible title through aria-labelledby and preserve native modal focus handling.
- CSP/security-header checks passed; local HTTP does not receive HSTS. Production CSP/hydration/public API rewrite tested inside the built image.
- These are practical sampled checks. Full screen-reader/manual contrast audit, exhaustive long-content/table layouts, real Android/iPhone/Safari/Firefox and WCAG certification are **not claimed**. Device acceptance steps are in the runbook; physical device coverage remains a launch gate.

## Bounded performance experiment

Observed isolated test (one post, 23 test account rows; 8 concurrent read clients, 72 requests across real list/detail/review endpoints):

| Metric | Measured |
|---|---|
| p50 | **15.286 ms** |
| p95 | **29.822 ms** |
| maximum | **59.581 ms** |
| total measured interval | **174 ms** |
| errors | **0** |
| open pooled connections observed | **8**, pool cap 25 |
| pool wait count observed | **0** |

Sixteen Consumers also raced for one packet: **one successful reservation, zero remaining stock, one Reserved Claim, no oversell**. Existing duplicate-report/review races, pickup-versus-moderation, multi-Claim and twelve-post suspension cases remain passing. Functional concurrency tests are not a production throughput benchmark. No production-like capacity, sustained login/SMTP/worker load SLA or CPU/memory capacity was inferred. Query access/indexes and pool limits were reviewed; no controlled production slow-query capture was performed or native global slow-query settings changed.

## Supply-chain residual inventory

Module-only, unimported/unreached packages in the final official Go scan:

- [GO-2026-6866](https://pkg.go.dev/vuln/GO-2026-6866): x/net/html raw-text ancestor namespace handling; fixed upstream in x/net 0.62.0. LastBite does not use the affected HTML parser package.
- [GO-2026-6860](https://pkg.go.dev/vuln/GO-2026-6860): x/net/html text coalescing complexity; same upstream fix and absent package path.
- [GO-2026-5932](https://pkg.go.dev/vuln/GO-2026-5932): unmaintained x/crypto/openpgp; LastBite uses bcrypt rather than OpenPGP. Scanner suggests an upstream prerelease fix; no unnecessary module-wide upgrade was made to erase an unimported-package notice.

Development-only npm chain: [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), minimatch globparts amplification, propagated through lint tooling. Eight moderate npm entries are one dependency chain rather than eight demonstrated HTTP exploits. The automated proposed eslint-config-next major downgrade was not applied.

## Historical attempts and limitations

Initial incremental worker callback/test imports required compilation corrections before the recorded successful runs. Initial restore attempts failed and are retained above as evidence, not marked successful. No Phase 6 full-suite timeout occurred; the full integration run was slower than Phase 5 after the toolchain/dependency rebuild and remained within its explicit ten-minute bound.

Hosted staging, public DNS/TLS, production SMTP delivery/domain authentication/bounce handling, real initial Admin provisioning, physical camera/device acceptance, external encrypted/offsite recovery and sustained capacity testing remain **Not Verified / require owner-approved access**. GitHub Actions configuration is prepared but not remotely executed. Final browser isolation tests rejected native URL collection and native backend attestation before writes; the positive attested suite passed 9/9. A guarded fresh test-only rate namespace preserved all caps/TTLs without resetting any native/live counters, sessions or queues. No dedicated container-OS CVE scan or formal penetration test was run; application dependency analysis is not an image/security certification. No external deployment, key rotation, native Redis reset, destructive restore, payment/SMS/ML feature or next phase was performed.
