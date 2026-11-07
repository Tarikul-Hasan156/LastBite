# Phase 7 — Protected tunnel GitHub synchronization

তারিখ: ৭ নভেম্বর ২০২৬। উদ্দেশ্য: অবশিষ্ট reviewed Phase 7 source, tests ও sanitized acceptance documentation নিরাপদে existing Private repository-তে প্রকাশ। এটি deployment বা নতুন public/SMTP test নয়।

## Repository এবং publication evidence

| বিষয় | যাচাই করা তথ্য |
|---|---|
| Repository | [Tarikul-Hasan156/LastBite](https://github.com/Tarikul-Hasan156/LastBite) |
| Visibility / branch | Authenticated API: **Private**, `main`, সঠিক owner account ও push permission |
| Origin | `https://github.com/Tarikul-Hasan156/LastBite.git` |
| শুরুতে local / remote SHA | `bcc117e87e13e9f4aff6313a7d847b11f8f76c98`, fetch-এর পরে identical; ahead/behind **0/0** |
| নতুন commit / push | নিরাপদ commit ও post-push remote verification-এর পরে নিচে actual evidence যুক্ত হবে |

Owner-এর configured Git identity ও existing Conventional Commit style ব্যবহৃত হবে; force push, reset, clean, amend, history rewrite, release, visibility change বা manual CI dispatch করা হবে না। এই report-ও intended commit/push-এর অন্তর্ভুক্ত।

## Uploaded scope এবং file inventory

Reviewed মোট **9টি distinct file**: 3টি previously tracked file পরিবর্তিত, 6টি নতুন। অন্য existing source বাদ দেওয়া বা delete করা হয়নি।

1. [Protected tunnel controller](../../deploy/scripts/quick-tunnel.ps1): private exact-email approval, explicit local activation, closed gate, exact-origin runtime overlay, sanitized diagnostics, owned process cleanup ও restoration।
2. [Policy/process helpers](../../deploy/scripts/tunnel-policy.ps1): exact-email/origin checks, canonical executable, exact UTC/FILETIME identity, pinned digest, PID-reuse rejection, fail-safe shutdown sequence।
3. [Policy/lifecycle tests](../../deploy/scripts/test-tunnel-policy.ps1): focused offline ও harmless local child-process regressions।
4. [Local HTTPS smoke](../../deploy/scripts/test-tunnel-local.cjs): trusted TLS, closed gate, provenance markers, protected API, CSRF, cookie/header checks।
5. [Caddy protected gate](../../deploy/Caddyfile.tunnel): closed 503 before routing, exact-host forwarding, hidden diagnostics, privacy-filtered access logs ও response markers।
6. [Exact-origin overlay](../../deploy/compose.protected-tunnel.yml): শুধু private runtime `APP_ORIGIN`; original environment file বা keys overwrite নয়।
7. [Tunnel runbook](phase-7-quick-tunnel-runbook.md)।
8. [Mobile acceptance ও incident report](phase-7-protected-mobile-testing.md)।
9. এই synchronization report।

Phase 1–6 implementation এবং migrations **1–21** সংরক্ষিত। কোনো application business-rule, frontend design, public Admin registration/navigation, OTP/QR policy বা applied migration পরিবর্তন নেই।

## Owner-confirmed external/mobile acceptance

এই ফলাফল owner-এর latest instruction থেকে নথিভুক্ত; synchronization-এর সময় agent নতুন live browser/mobile পরীক্ষা করেনি।

| পরীক্ষা | Evidence |
|---|---|
| Anonymous access | Cloudflare PIN challenge — **OWNER CONFIRMED PASS** |
| Unauthorized email | Access denied — **OWNER CONFIRMED PASS** |
| Approved visitor | Real PIN-এর পরে marker-bearing closed **503** — **OWNER CONFIRMED PASS** |
| App gate | Explicit owner security attestation-এর পরে opened — **OWNER CONFIRMED PASS** |
| Desktop | Temporary protected HTTPS-এ LastBite homepage — **OWNER CONFIRMED PASS** |
| Android | Actual mobile-data homepage access — **OWNER CONFIRMED PASS** |
| Consumer | Initial successful login observed, owner-provided evidence |
| iPhone | Consumer login — **OWNER REPORTED PASS** |
| Shutdown | Connector/optional edge stopped, localhost restored — **OWNER CONFIRMED PASS** |
| Real Gmail | পূর্বের Consumer/Seller/private Admin email verification/login [OWNER VERIFIED](phase-7-real-email-acceptance.md); repeated নয় |

**Initial entry/login ≠ stable authenticated session।** প্রায় **পাঁচ সেকেন্ডে Cloudflare session expiry** এবং repeated authentication challenge **UNRESOLVED**। [cloudflared issue #1752](https://github.com/cloudflare/cloudflared/issues/1752)-এ একই ধরনের symptom আছে; identical root cause বা fixed provider behavior দাবি নয়। LastBite session lifetime, CSRF/CSP/cookies বা Cloudflare authentication শিথিল করা হয়নি। Long-duration external login verified নয়।

## Current synchronization-time validation

| পরীক্ষা | Actual result |
|---|---|
| PowerShell syntax | সমস্ত deployment PowerShell script parse **Passed** |
| Tunnel policy/lifecycle | **43 passed**; JSON DateTime round-trip, timezone/FILETIME, path/digest/PID guards, actual harmless local child termination, already-exited/repeated stop, injected cleanup failures ও gate-order checks |
| Local HTTPS / closed gate | **21 passed**, CA verification বজায় রেখে; কোনো public connector নয় |
| Caddy / Compose | **Passed**, local gate ও exact-origin overlay validated |
| Backend security | `go test ./internal/middleware ./internal/config -count=1` **Passed** — 1.741s / 1.083s |
| Backend static checks | Matching `go vet` **Passed** |
| Schema/readiness/isolation | **Passed**, existing isolated staging; internal services unpublished, loopback-only edge |
| Optional-edge cleanup | **Passed**, `connector=already-exited`, edge stopped, localhost restored, **0 cloudflared processes** |
| Source/history/private-value scans | নিচে audit evidence; staged/new commits publication-এর আগে scan করা হয় |

Full Go suite, frontend build বা full Playwright এই script/documentation-only synchronization-এ পুনরায় চালানো হয়নি; [আগের report](phase-7-github-sync-report.md)-এর ফলাফল historical baseline, current execution নয়। Physical Ctrl+C/mobile/Cloudflare behavior-কে offline mocks দিয়ে verified বলা হয়নি।

## Security, privacy এবং data preservation

Private runtime directory Git-ignored থাকে। Sensitive material বাদ রাখা হয়েছে:

- SMTP, MySQL, Redis এবং Admin-এর private credentials।
- JWT signing material এবং application encryption material।
- Visitor allowlist, actual temporary hostname, Cloudflare PIN ও cookies।
- Verification tokens, private certificates, KYC/media এবং database backup।
- Browser state এবং runtime logs।

Examples/tests-এ `.test` identities ও synthetic hostname strings actual visitor/live URL নয়।

Existing local Gitleaks দিয়ে proposed working source, staged content ও committed history পরীক্ষা; private known-secret, visitor ও actual runtime hostname comparison শুধু memory-তে হয়। কোনো secret value print, report বা scanner service-এ পাঠানো হয় না। Scan finding থাকলে publication বন্ধ হবে; zero findings unknown secret absence-এর absolute guarantee নয়।

Native `lastbite`, isolated `lastbite_staging`, Redis, accounts/verification statuses, Claim/listing data, credentials ও Docker volumes reset/delete/alter করা হয়নি। Publication-time baseline hash দিয়ে original private credential/certificate/visitor files ও **42 migration SQL files** যাচাই করা হয়; indexed migration blobs-ও original bytes-এর সঙ্গে মেলানো হয়। Routine optional-edge state transitions ছাড়া application data mutation নেই।

**Mailpit default**। Real Google SMTP mode enable হয়নি, নতুন external email পাঠানো হয়নি। Public tunnel start হয়নি; validation-এর সময় শুধু closed loopback edge উঠিয়ে আবার stop করা হয়েছে। No deployment, purchase, domain, paid service বা paid CI activation।

## GitHub Actions

Existing workflow `workflow_dispatch`-only; trigger অপরিবর্তিত। কোনো manual dispatch বা paid CI enable হয়নি। Authenticated baseline API-তে বর্তমান baseline commit-এর **0 runs**; historical initial run `41991499607` ছিল **failure**, সেটি নতুন source-এর ফলাফল নয়। নতুন commit-এর actual hosted status post-push evidence-এ থাকবে; hosted CI passed দাবি করা হচ্ছে না।

## Remaining work এবং next step

- Cloudflare access session expiry-এর supported secure diagnosis/fix বা আলাদা owner-approved secure alternative; unrestricted tunnel নয়।
- Stable long-duration external login/session acceptance।
- Full Consumer workflow, complete Seller/Admin mobile acceptance।
- Physical QR/camera, pickup OTP fallback, lock/replay/wrong-Seller, explicit handover ও inventory acceptance।
- Hosted CI allowance verification, final production deployment ও operational readiness gates।

পরবর্তী কাজ: আলাদা owner-controlled window-তে sanitized session-expiry diagnostics এবং upstream issue review; protection/CSP/CSRF/TLS weaken না করে supported সমাধান নির্ধারণ। Initial mobile login সফল হলেও Phase 7 বা Production Ready ঘোষণা নয়।

## Post-push verification

Pending actual source commit, staged/history scan, ordinary push এবং authenticated remote SHA/tree comparison। Report-bearing evidence commit-ও ordinary push ও final verification-এর অন্তর্ভুক্ত হবে।
