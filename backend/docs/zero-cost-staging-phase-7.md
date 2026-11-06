# LastBite — Phase 7: Zero-cost local staging

> Subsequent owner acceptance: Consumer, Seller and private Admin real-email verification/login passed, as [reported by the owner](phase-7-real-email-acceptance.md). Restricted SMTP was disabled after testing. External/mobile, physical camera and production gates remain pending.

> Publication privacy note: sender identity is redacted in this report. The original exact approved-sender security guard remains unchanged; credentials and approved recipient lists remain private.

৬ নভেম্বর ২০২৬। **Local staging implemented ও tested; real external SMTP এবং public/mobile acceptance pending। Production Ready দাবি নয়।**

## Baseline ও preserved work

Existing HEAD `18455b3723428e472ec64edd6533444236838b55`; Go/Gin Handler → Service → Repository, Next.js, MySQL migrations 1–21, Redis/Asynq ও encrypted SMTP outbox সংরক্ষিত। PRD/TRD/UI/schema PDF-এর extracted requirements, Phase 2–6 reports/runbooks, authentication/cookie/CSRF/proxy/test setup ও existing staging configuration review করা হয়েছে। Latest approved English-only UI ও link-verification policy পুরোনো conflicting requirements-এর ওপর প্রাধান্য পেয়েছে।

আগের local workflow-security hardening ও audit report সংরক্ষিত। Native root environment-এর before/after SHA-256 অভিন্ন; staging secrets-এর সঙ্গে native settings-এর reuse match নেই। Native MySQL, Redis DB 0, sessions, encryption keys, media/KYC বা applied migrations পরিবর্তন করা হয়নি। নতুন test accounts শুধু disposable test/staging infrastructure-এ।

## Implemented staging

- Phase 6 [Compose](../../deploy/compose.staging.yml)-এর ওপর [local overlay](../../deploy/compose.local-staging.yml); fixed project `lastbite-local-staging`। নতুন competing native stack নয়।
- Dedicated MySQL `lastbite_staging`, CRUD-only runtime account, distinct migration identity, private named data/media volumes; authenticated dedicated Redis এবং পৃথক worker। Data network internal; শুধু local TLS edge ও Mailpit UI loopback publication-এর network পায়।
- Production Next.js ও Go container images বাস্তবে build/start হয়েছে। Backend non-root/read-only-root controls ও existing authentication rules অপরিবর্তিত।
- Application **https://localhost:3443**; Mailpit **http://127.0.0.1:18025**। Backend, worker, MySQL, Redis ও internal frontend-এর host ports নেই।
- [Initializer](../cmd/local-staging-init/main.go) independent random credentials ও signed local certificates বানায়; private state ignored folder-এ ও restricted Windows ACL-এ থাকে। Existing private state overwrite প্রত্যাখ্যান করে। CA private key retain করা হয় না।
- [PowerShell lifecycle script](../../deploy/scripts/local-staging.ps1): init/start/status/check/stop/restart, explicit rebuild, private topology validation ও UUID-scoped forward migrations। Normal shutdown volumes রাখে।
- [Caddy local edge](../../deploy/Caddyfile.local) HTTPS, sanitized forwarding ও operational-diagnostic blocking দেয়; arbitrary trusted-proxy networks যোগ করা হয়নি।

## Schema, isolation ও lifecycle verification

Owned staging MySQL-এর actual UUID পড়ে existing migration runner-এ explicit `lastbite_staging` identity দেওয়া হয়েছে। **MySQL 8.0.46, migration 21, dirty=false, Verified=true**; schema checker 16 domain tables ও required foreign keys, unique/other indexes, checks ও audit triggers যাচাই করেছে। Native `lastbite` migration runner চালানো হয়নি।

Backend ও worker readiness সফল। Stop/start বাস্তবে হয়েছে; populated staging accounts, database identity/schema ও persistent Redis/SQL volumes সংরক্ষিত, final HTTPS 200 ও readiness সফল। No reset, no volume removal, no native credentials copied। Runtime account ও staging root password আলাদা random values।

## Email sender ও verification

Existing `SMTP_FROM` ব্যবহার করে local staging sender **APPROVED_SENDER_ADDRESS**। প্রতিটি synthetic account-এর registration email-এ তার নিজস্ব link Mailpit-এ গেছে; কোনো বাস্তব customer address ব্যবহার হয়নি। Link origin exact `https://localhost:3443`, token fragment-এ, configurable 30-minute expiration template, encrypted outbox ও hash-only token flow অক্ষত। Email OTP চালু হয়নি; pickup OTP/QR আলাদা ও অপরিবর্তিত।

Container Mailpit-এ signed TLS certificate দিয়ে STARTTLS চালু; backend/worker generated CA trust করে। Existing production/staging TLS requirement বা certificate validation bypass করা হয়নি। Mailpit-এ relay configured নেই।

Actual local acceptance-এ intended sender, encrypted sent outbox, correct link/origin, GET-এ verification না হওয়া, explicit confirmation, replay rejection, Consumer email/phone login, secure cookies, Seller registration/pending publishing rejection, Admin email verification/login ও wrong-origin CSRF rejection যাচাই হয়েছে। Ordinary request logging পূর্বের মতো bodies/query/tokens log করে না; existing logging/outbox safety tests পাস করেছে।

Real SMTP failure drill-এ শুধু owned staging Mailpit বন্ধ করা হয়। New synthetic verification notification **failed/attempt 1/retry scheduled** হয়; Mailpit restore-এর পর natural retry-তে **sent/attempt 2** হয়। Retry time বা queues/counters পরিবর্তন করা হয়নি।

## Actual test results

| Check | Executed result |
|---|---|
| Full `go test ./... -count=1 -timeout=10m` | **Passed**, isolated MySQL integration package **324.495s**; migration/history, email expiry/resend/encryption, roles, claims/concurrency, pickup, moderation/recovery tests অন্তর্ভুক্ত |
| `go vet ./...` | **Passed** |
| New staging initializer test | **Passed**, signed CA/hostname verification, unapproved-host rejection ও existing-secret overwrite protection |
| TypeScript `tsc --noEmit` | **Passed** |
| Explicit frontend ESLint | **Passed** |
| Production Next.js build ও Go Docker image build | **Passed**, actual Compose images started |
| Existing Playwright suite | প্রথম run: **8 passed, 1 failed**; test invocation-এ name-এর বদলে hexadecimal container ID প্রয়োজন ছিল |
| Corrected Claim Playwright rerun | **1 passed (1.2m)**; manual/QR pickup, explicit handover, cancellation ও UI regression। আগের failure-কে pass বলা হয়নি; সব 9 scenario-এর successful evidence রয়েছে, এক fresh all-green suite invocation দাবি নয় |
| Local HTTPS acceptance script | **Passed**; separate certificate-chain check + real API/Mailpit/browser flows |
| Additional internal staging client | **Passed**; actual Seller registration/link/profile/publish rejection, unverified Admin rejection, Admin link/login, generic resend |
| Real staging SMTP outage/retry | **Passed**, natural recovery, no counter/queue reset |
| Compose/YAML ও PowerShell syntax | **Passed**; internal topology, ignored secrets, restricted publications |
| Optional tunnel gate | Default ও forged-host request উভয়ে **503**; Caddy configuration/reload successful |
| Secret scanning | **3-commit history ও current source scan: 0 findings**; available native/staging-এর 12টি non-placeholder secret value-এর working-source comparison-এ 0 matches |
| Actual token/log comparison | Restart-এর পর 2টি delivered synthetic verification token memory-তে backend/worker ordinary logs-এর সঙ্গে তুলনা: **0 matches**, values output হয়নি |
| External SMTP delivery | **Not Verified / not attempted**, credentials ও approved real test inbox নেই |
| Physical Android/iPhone camera acceptance | **Not Verified**, public access অনুমোদিত/চালু হয়নি |

Full Go suite-এর পরে initializer-specific test যোগ করে targeted test চালানো হয়েছে। Full suite দিয়ে unrelated completed modules পুনর্নির্মাণ করা হয়নি। Browser regression পুরোনো established isolated `lastbite_schema_test`/Redis scopes-এ হয়েছে; new staging acceptance আলাদা staging project-এ। Hosted GitHub Actions চালানো হয়নি—billing/free usage verification এখনো pending।

Restart-এর পর complete local acceptance script আবার **Passed**। Windows PowerShell script parsing, documentation-link validation এবং final `go vet`/initializer/config tests সফল। Frontend source-এর Bengali-range scan-এ শুধু existing Taka currency symbol পাওয়া গেছে; Bengali UI text বা language switcher যোগ করা হয়নি।

## Investigated failures ও corrections

- Initial Windows ACL application child files readable রাখেনি; per-file owner/SYSTEM/Administrators grants দিয়ে নতুন private staging files ঠিক করা হয়েছে। Native private ACL/settings পরিবর্তন নয়।
- Docker internal-only network-এ host publications কার্যকর হয়নি; data network internal রেখে শুধু edge/Mailpit-এর জন্য separate local-facing network যোগ করা হয়েছে। Internal database ports প্রকাশ করা হয়নি।
- New acceptance harness-এ browser `Response.ok` property-কে ভুল করে function ডাকা হয়েছিল; test harness সংশোধন হয়েছে, authentication নয়। Empty Seller post input-এর validation failure-কে publishing-policy rejection বলা হয়নি; valid policy-triggering input দিয়ে restriction পরে যাচাই হয়েছে।
- Repeated debug registrations shared browser IP-এর real staging rate limit সক্রিয় করেছে। No reset/limit reduction/IP-header spoofing; synthetic registration tests disposable internal clients-এর independent actual source IP ব্যবহার করেছে। Browser session tests HTTPS edge দিয়েই হয়েছে।
- Initial Caddy directive order-এ forged disabled Host route পেতে পারত; ordered route-এর explicit disabled gate দিয়ে ঠিক করে দুইটি 503 retest হয়েছে। কোনো public tunnel ছিল না।
- Initial Playwright container argument invalid ছিল; actual inspected ID দিয়ে failing scenario rerun হয়েছে।

## Cloudflare preparation

Official Windows cloudflared **2026.10.7**, official release digest verified; installed CLI help-এ `--allowed-mail`, `--origin-ca-pool`, `--http-host-header` আছে। [Official Quick Tunnel documentation](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) ও installed behavior/help review করা হয়েছে।

[Preparation script](../../deploy/scripts/quick-tunnel.ps1) কোনো public launch action দেয় না। Optional loopback-only gate tested, তারপর stop করা হয়েছে; `TUNNEL_ENABLED` default false। Exact generated hostname ও separately approved email allowlist ছাড়া activation নয়। Verification-email sender কোনো automatic access allowlist নয়। No wildcard-origin trust, no arbitrary Host-based email-link generation। [Tunnel runbook](phase-7-quick-tunnel-runbook.md)-এ bootstrap closed-gate → exact-origin activation → protected-access checks → stop procedure আছে।

**No cloudflared process, no public tunnel, no temporary public URL, no paid resource।** Real external access/allowlist enforcement ও physical mobile behavior ভবিষ্যতের approved test, বর্তমান pass নয়।

## SMTP authorization boundary ও remaining limitations

Available native private settings local SMTP sink ব্যবহার করে; external SMTP username/password নেই। আগের project-এর authorized exact config path বা approved real inbox পাওয়া যায়নি। Previous project-এর successful sending বর্তমান provider permission-এর প্রমাণ নয়। University provider hostname/account invent, arbitrary domain spoof, security bypass বা external test করা হয়নি।

Real delivery-এর জন্য current provider authorization, permitted From identity, secure transport/authentication, SPF/DKIM/DMARC compatibility ও sending restrictions যাচাই করতে হবে; তারপর approved test inbox-এ controlled delivery। বর্তমান internal backend network external SMTP egress দেয় না—future controlled test-এর জন্য explicit reviewed configuration দরকার। **Mailpit success ও actual external delivery আলাদা ফল।**

Local CA user trust automatically install হয়নি; synthetic browser context-এর certificate exception physical browser acceptance নয়। Certificates expire in 90 days; certificate-only renewal procedure প্রয়োজন, populated environment-এর encryption keys regenerate করা যাবে না। Docker images supporting tags ব্যবহার করে; digest-pinned release/image-OS security certification দাবি নয়। Existing Phase 6 operational/privacy/capacity gates বহাল।

## Files ও final state

Phase 7 additions/changes:

- [Initializer](../cmd/local-staging-init/main.go), [security test](../cmd/local-staging-init/main_test.go)।
- [Local Compose](../../deploy/compose.local-staging.yml), [local TLS edge](../../deploy/Caddyfile.local), [disabled tunnel edge](../../deploy/Caddyfile.tunnel), [ignore rules](../../.gitignore)।
- [Lifecycle](../../deploy/scripts/local-staging.ps1), [local acceptance](../../deploy/scripts/verify-local-staging.cjs), [internal acceptance](../../deploy/scripts/verify-staging-internal.cjs), [SMTP retry test](../../deploy/scripts/verify-staging-retry.ps1), [tunnel preflight](../../deploy/scripts/quick-tunnel.ps1)।
- এই report, [local runbook](phase-7-local-staging-runbook.md), [tunnel runbook](phase-7-quick-tunnel-runbook.md) ও root README reference।

আগের uncommitted workflow hardening ও [credential audit](workflow-credential-security-audit.md) preserved। Phase 7 changes **uncommitted/unpushed**; repository visibility/history পরিবর্তন হয়নি। Private generated configuration source control/build images-এর বাইরে। No phone/email OTP, payment, ML বা unrelated feature যোগ করা হয়নি; UI English-only।

**Ready:** owner-এর local-only staging acceptance ও পরবর্তী explicitly approved protected external-testing preparation। **Pending:** real SMTP authorization/delivery, exact tunnel visitor allowlist ও launch approval, actual protected external access, physical devices এবং বাকি operational gates। Production/pilot release অনুমোদিত বা certified নয়।

পরবর্তী approved Google SMTP preparation ও তার independent actual verification status [real SMTP report](phase-7-real-smtp-verification.md)-এ আছে। পূর্বের Mailpit ফলাফলকে real Google delivery-এর প্রমাণ ধরা হয়নি।

Consumer/Seller/Admin shared restricted worker implementation ও separate real-inbox acceptance levels এখন [unified email report](phase-7-unified-real-email-delivery.md)-এ আছে। Mailpit এখনও ordinary startup default; owner-confirmed ordinary Google message-কে role-specific verification acceptance বলা হয়নি।
