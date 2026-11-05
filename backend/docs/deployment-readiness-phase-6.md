# LastBite — Deployment readiness, Phase 6

> Publication note: local server identifiers and private machine/archive paths have been generalized. Original local evidence is retained outside this source repository.

**৫ নভেম্বর ২০২৬ — local hardening ও feasible QA সম্পন্ন; public deployment করা হয়নি।**

| Readiness level | যাচাইকৃত অবস্থা |
|---|---|
| A — Local QA Verified | **Verified**, নিচের সীমা ও residual findings-সহ |
| B — Staging Ready | **Staging configuration prepared; hosted deployment not yet verified.** Compose validation, backend/frontend image builds ও production frontend smoke verified |
| C — Controlled Pilot Ready | **এখনো ready নয়** — hosting/HTTPS, real verification email, approved Admin, recovery/operations ও device acceptance প্রয়োজন |
| D — Production Ready | **দাবি করা হচ্ছে না** — external operational/security/capacity/privacy evidence বাকি |

Core Marketplace Pilot Readiness এবং Full Original PRD MVP Completion আলাদা। Core functionality locally verified; pilot-এর operational gates এখনো বাকি। Original PRD-এর ML Visual Freshness implemented নয়; latest approved scope অনুযায়ী ML, SMS, password reset, payments/delivery ও অন্য excluded features deferred। Phase 7 শুরু করা হয়নি।

## Baseline ও সংরক্ষিত কাজ

Existing Go/Gin Handler → Service → Repository, MySQL 8, Redis/Asynq, encrypted outbox এবং Next.js UI অক্ষত রেখে কাজ হয়েছে। [Phase 2](authentication-phase-2.md), [Phase 3](seller-posts-phase-3.md), [Phase 4](consumer-claims-phase-4.md), [Phase 5](ratings-reports-phase-5.md), PRD/TRD/schema/UI references ও actual code/configuration পরীক্ষা করা হয়েছে। Git metadata পাওয়া যায়নি; Git initialize/reset/commit বা hosted CI run বানিয়ে বলা হয়নি।

Native Workbench server UUID `YOUR_VERIFIED_SERVER_UUID`, loopback 3306, MySQL 8.0.42, `lastbite` database শুরুতে clean version **20** ছিল। Existing domain tables শূন্য ছিল এবং শেষেও শূন্য আছে। কোনো native test account/Admin/Claim seed, duplicate application database, native Redis reset বা key rotation হয়নি।

## Security ও reliability পরিবর্তন

- Staging/production HTTPS, explicit SMTP configuration এবং pickup key validation; unknown environment/process/proxy configuration safe rejection। Existing dev/test behaviour ও keys সংরক্ষিত।
- Confirmed broad-readable Windows ACL fix: private environment contents অপরিবর্তিত রেখে owner/SYSTEM/Administrators access; native private storage-ও restricted। Original ACL recovery descriptors private archive-এ রাখা হয়েছে।
- Private/env/media/key files Docker contexts থেকে বাদ; backend non-root UID/GID 10001 এবং frontend node user। Legacy MySQL binding loopback-only; isolated staging DB/Redis publicly exposed নয়।
- Native-target E2E safety: default isolated frontend, actual SQL/Redis scope attestation এবং native/arbitrary targets reject। Test-only fresh counter namespace-এ একই limits বজায়; native counters/queues reset হয়নি। পুরোনো misleading demo/setup README-ও সংশোধিত।
- Safe generated request IDs ও structured route/status/duration logs, secret-free panic handling; `/live` বনাম generic dependency `/ready`। Protected Admin operational counters দিয়ে outbox backlog/failures/exhaustion ও DB pool দেখা যায়। Worker processing status অতিরঞ্জিত করে healthy দেখায় না।
- Compatible CSP, nosniff, no-referrer, frame/permission restrictions এবং HTTPS-only conditional HSTS। Local HTTP-এ HSTS নেই। Static Next framework-এর প্রয়োজনীয় inline scripts/styles permitted; strict nonce-CSP দাবি নয়।
- Opt-in web/worker separation; default all mode বজায়। Shutdown-এ HTTP drain এবং outbox/Asynq completion wait। Real worker restart/replay verified।
- Camera method change-এ scanner cleanup ও stale errors clear; accessible dialog titles। English-only existing design/theme/layout বজায় আছে।
- Initial private Admin provisioning transaction-এ audit event যুক্ত; required mailbox verification ও idempotency বজায়। Real native Admin তৈরি করা হয়নি।
- Scoped Go toolchain/dependency fixes; no framework/auth/database replacement। Go 1.26.10 এবং compatible advisory-fixed image/network/QUIC dependencies ব্যবহার করা হয়েছে।

## Migration ও recovery

Actual restore rehearsal প্রথমে audit trigger dump syntax error-এ **failed** হয়। সেই confirmed recovery defect-এর জন্য শুধু [migration 21](../migrations/000021_dump_safe_audit_triggers.up.sql) যোগ হয়েছে: একই append-only SIGNAL rules BEGIN/END bodies-এ রাখা হয়েছে। Applied migrations 1–20 edit হয়নি; tables/records delete হয়নি। [Down migration](../migrations/000021_dump_safe_audit_triggers.down.sql) একই আচরণ রেখে dump-safe bodies সংরক্ষণ করে।

দুটি disposable isolated schema-তে real mysqldump/mysql restore পরে **passed**: migration metadata, relationships, review aggregate, immutable snapshot এবং encrypted pickup credential recovery verified। Native target identity ও restricted backup নিয়ে migration **20 → 21** apply হয়েছে। Schema checker **clean / Verified=true**; native row counts অপরিবর্তিত। Media/KYC backup ও checksum manifest প্রস্তুত; matching encryption keys আলাদা approved secret store-এ recoverable থাকা আবশ্যক। Production-size/offsite disaster recovery ও agreed RPO/RTO এখনো verified নয়।

## Actual verification

| Verification | Result |
|---|---|
| Full Go regression | **Passed**, final integration **246.982 seconds** |
| Final targeted security/config/recovery/infrastructure | **Passed**, latest integration **25.874 seconds** |
| Private Admin CLI / protected operational counters | **Passed**, isolated creation/idempotency/email verification/privacy; native Admin তৈরি হয়নি |
| Actual worker restart/replay | **Passed**, package **5.615 seconds**, ২ completed tasks, ১ no-show mutation |
| `go vet ./...` | **Passed** |
| TypeScript + explicit ESLint | **Passed** |
| Production build / backend ও frontend Docker builds | **Passed**; Linux backend runtime/SQL/Redis/public API/UID 10001/read-only filesystem ও SIGTERM exit 0 verified |
| Full real-API Chrome suite | **9/9 passed**, final isolation-attested rerun **1.6 minutes** |
| Production frontend container smoke | **1/1 passed**, **7.6 seconds**; page/API rewrite 200, production CSP-তে unsafe-eval নেই |
| Native schema / hardened readiness | **Version 21 clean/verified**, native/test dependencies ready |
| Staging Compose / CI YAML | **Validation passed**; hosted stack ও actual GitHub Actions **Not executed** |
| Go vulnerability scan | **0 reachable / 0 affected imported packages**; ৩ module-only advisory বাকি |
| npm runtime audit | **0 findings**; development lint chain-এ ৮ moderate finding বাকি |

Consumer/Seller/Admin workflows, email verification/phone login, refresh replay, CSRF/roles/IDOR, Seller approval/private documents, real uploads/publishing/editing, stock/idempotency, OTP/QR ও explicit handover, cancellation/no-show/restoration, reviews/aggregates, reports/privacy এবং moderation/session revocation-এর regression অক্ষত আছে। Permanent earlier-pickup restriction পরিবর্তন হয়নি। Detailed evidence ও actual command boundaries: [QA report](phase-6-qa-report.md)।

Bounded local read experiment: ৭২ requests, concurrency ৮, one-post dataset; p50 **15.286 ms**, p95 **29.822 ms**, maximum **59.581 ms**, errors **0**। Sixteen Consumers-এর final-packet race-এ একজনই সফল হয়েছে; oversell হয়নি। এগুলো production-scale capacity বা সব endpoint-এর latency guarantee নয়।

## Device, accessibility ও mail-এর সীমা

320/360/390/768/1440 viewport-এ sampled public/registration layouts, keyboard focus, dialog labels, rating keyboard support এবং ticket light/dark layouts verified। Headless camera permission-denial ও unsupported-feature fallback এবং real QR credential API flow passed। **Physical camera capture, actual Android/iPhone/Safari/Firefox ও formal accessibility/contrast certification verified নয়।**

Mailpit-এ existing verification flows ও encrypted outbox/retry/recipient/privacy behaviour tested। **Real provider SMTP delivery, sender-domain authentication ও bounce monitoring Not Verified।** আটটি npm moderate finding development-only minimatch/lint dependency chain; incompatible major downgrade করা হয়নি। Go module-only HTML/OpenPGP paths imported/called নয়। বিস্তারিত risk classification: [security review](phase-6-security-review.md)।

## Staging, CI ও operations

Reproducible isolated [staging Compose](../../deploy/compose.staging.yml), [placeholder environment](../../deploy/staging.env.example), [Caddy configuration](../../deploy/Caddyfile), least-privilege [DB grants](../../deploy/mysql-init.sql) এবং [quality workflow](../../.github/workflows/quality.yml) প্রস্তুত। CI-তে production secrets বা deployment step নেই। Native DB/Redis পুনর্নির্মাণ করা হয়নি।

Startup/shutdown/restart, migration target checks, safe backup/isolated restore, Admin provisioning, SMTP outage/backlog, monitoring, rollback, encryption-key recovery এবং moderation incident response-এর ব্যবহারযোগ্য নির্দেশনা [deployment runbook-এ](phase-6-deployment-runbook.md) আছে। Public deployment/DNS/paid service/real Admin/key rotation/destructive restore owner authorization ছাড়া করা হয়নি।

## Owner-এর কাছ থেকে পরবর্তী operational inputs

1. Approved staging host/access, hostname/DNS ও public deployment authorization।
2. Real STARTTLS SMTP provider/sender settings এবং actual delivery verification।
3. Approved initial Admin name/email ও private credential provisioning authorization।
4. Encrypted storage/backup destination, separate key-vault/recovery controls, RPO/RTO ও operational/incident ownership।
5. Physical-device pickup acceptance এবং target pilot load/capacity validation।
6. Privacy/food-safety terms, KYC retention ও প্রয়োজনীয় qualified legal review।

**Recommended next action:** owner-approved isolated hosted staging deploy করে HTTPS → real email verification → Admin provisioning → device pickup → backup/monitoring acceptance সম্পন্ন করা। তারপর controlled pilot-এর সিদ্ধান্ত নেওয়া যাবে। Local verification-কে Production Ready বলা হচ্ছে না।

## পরিবর্তিত file তালিকা

Backend:

- [server](../cmd/server/main.go), [scoped migration runner](../cmd/db-migrate/main.go), [schema checker](../cmd/db-schema-check/main.go)।
- [auth configuration](../internal/config/auth.go), [pickup configuration](../internal/config/claims.go), [runtime configuration](../internal/config/runtime.go), [security config tests](../internal/config/security_test.go)।
- [request logging middleware](../internal/middleware/observability.go), [logging tests](../internal/middleware/observability_test.go), [health handler](../internal/handler/health.go), [router](../internal/router/router.go)।
- [Admin provisioning service](../internal/service/admin.go), [operational service](../internal/service/moderation.go), [operational handler](../internal/handler/moderation.go), [outbox](../internal/maildelivery/outbox.go), [worker lifecycle](../internal/jobs/posts.go), [guarded rate-counter namespaces](../internal/ratelimit/redis.go)।
- [recovery tests](../tests/integration/phase6_recovery_test.go), [infrastructure tests](../tests/integration/phase6_infrastructure_test.go), [bounded load tests](../tests/integration/phase6_load_test.go)।
- [backup script](../scripts/backup-native.ps1), [migration up](../migrations/000021_dump_safe_audit_triggers.up.sql), [migration down](../migrations/000021_dump_safe_audit_triggers.down.sql), [go.mod](../go.mod), [go.sum](../go.sum), [Dockerfile](../Dockerfile), [Docker ignore](../.dockerignore)।

Frontend/configuration:

- [Next configuration](../../frontend/next.config.ts), [dialog accessibility](../../frontend/src/components/ui.tsx), [pickup camera lifecycle](../../frontend/src/components/reservations.tsx)।
- [expanded Claim browser scenario](../../frontend/tests/claims.spec.ts), [security/mobile browser scenario](../../frontend/tests/security.spec.ts), [isolation bootstrap](../../frontend/tests/global-setup.ts), [Playwright guard](../../frontend/playwright.config.ts), [frontend Dockerfile](../../frontend/Dockerfile), [frontend Docker ignore](../../frontend/.dockerignore)।
- [root setup guide](../../README.md), [frontend guide](../../frontend/README.md)।
- [legacy Compose binding](../../docker-compose.yml), [Git ignore](../../.gitignore), [CI quality gates](../../.github/workflows/quality.yml), [staging files](../../deploy/)।
- এই completion report এবং [security review](phase-6-security-review.md), [QA report](phase-6-qa-report.md), [deployment runbook](phase-6-deployment-runbook.md)।

Private environment contents/keys অপরিবর্তিত; শুধু confirmed insecure local ACL harden হয়েছে। No required external execution result fabricated; remaining gates উপরে স্পষ্টভাবে আলাদা করা হয়েছে।
