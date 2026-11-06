# Phase 7 — Unified Consumer, Seller and Admin email delivery

> Final acceptance update: the owner subsequently confirmed real Google SMTP verification and login for Consumer, Seller and privately provisioned Admin, then disabled restricted SMTP. See [owner acceptance](phase-7-real-email-acceptance.md). Earlier pending statements below describe their historical verification point; other notification types and external/mobile acceptance remain unverified individually.

> Publication privacy note: sender identity is redacted in this report. The original exact approved-sender security guard remains unchanged; credentials and approved recipient lists remain private.

৬ নভেম্বর ২০২৬। **একটি shared outbox/transport implementation; default Mailpit। Restricted Google mode prepared, নতুন role-specific real Inbox acceptance pending।**

## Baseline ও current evidence

Existing Git history ও সব uncommitted Phase 7/security changes preserved। Native/base staging environment, applied migrations 1–21, encrypted payload key, JWT/pickup keys, media, accounts ও sessions reset/replace করা হয়নি। কোনো নতুন migration প্রয়োজন হয়নি।

Owner ordinary Google SMTP test mail পাওয়ার কথা নিশ্চিত করেছেন; existing protected credential file ও basic-server-acceptance record পাওয়া গেছে। Credential file-এর ACL শুধু owner/SYSTEM/Administrators। **Password value পড়া/প্রদর্শন/কপি করা হয়নি এবং credential file overwrite করা হয়নি।** Ordinary test আবার পাঠানো হয়নি। এই evidence-কে Consumer/Seller/Admin verification delivery-এর প্রমাণ বলা হচ্ছে না।

## Shared architecture

Existing application services → transactional encrypted `notifications` outbox → existing worker → one shared SMTP primitive। [Worker factory](../internal/maildelivery/unified.go) একমাত্র background delivery-mode selector; প্রতি role-এর জন্য আলাদা SMTP system নয়। [Transport/outbox](../internal/maildelivery/outbox.go)-এর TLS, encrypted payload extraction, retry state এবং row-lock concurrency ব্যবহৃত হয়েছে।

| Role | Existing eligible events ও invariants |
|---|---|
| Consumer | Registration/resend verification link; existing Claim/post-change/moderation/report notifications, কেবল operator-selected existing types। Required email, optional phone ও verified-email login unchanged। |
| Seller | Registration verification link, existing shop decision/reservation/moderation notifications। Email verified হওয়া Seller/KYC approval নয়; publishing approval এখনও প্রয়োজন। |
| Admin | Existing private provisioning-এর email verification। Public Admin signup নেই। Already verified Admin-এর নতুন token/forced verification নেই। কোনো নতুন Admin transactional event বানানো হয়নি; external Admin eligibility শুধু existing verification event। |

Transport decision authorization বা role পরিবর্তন করে না। Recipient database account-এর registered normalized email-এর সঙ্গে মিলতে হয়। Frontend-এ SMTP chooser, credentials, allowlist বা SMTP diagnostics নেই। Existing English-only forms/verification/login UI ও pickup OTP/QR unchanged।

## Mode A — Mailpit, ordinary startup default

Unset/`mailpit` mode local SMTP sink ব্যবহার করে, Google credential প্রয়োজন হয় না। Accidental Google host/credential injection into Mailpit mode rejected। Base local staging startup শুধু Mailpit worker চালায়; credentials overlay বা external network নেয় না।

Unapproved recipient, old queue, out-of-window ID অথবা operator-excluded supported template **Mailpit-only fallback** পায়। Status `sent` মানে ঐ selected local transport accept করেছে; real delivery দাবি নয়। Existing delivery history-তে transport metadata না থাকলে operator status `legacy_or_mailpit` বলে, fabricated Google attribution নয়। Unsupported/invented templates Google-তে যায় না।

## Mode B — explicitly approved restricted Google staging window

Sender/username **APPROVED_SENDER_ADDRESS**, host **smtp.gmail.com**, port **587**, STARTTLS with normal certificate verification। Existing SMTP variables ও protected credential file runtime-এ কেবল authorized sender worker পায়। Diagnostic one-shot tool আলাদা explicit diagnostic-ই থাকে; unrestricted background sender করা হয়নি।

Operator প্রথমে exact recipient list, existing message types, bounded notification-ID slots ও activation lifetime approve করেন। Default শুধু `email_verification`; অন্যান্য existing events স্পষ্টভাবে নির্বাচন করতে হয়। Wildcard inbox/domain নেই। Existing one-shot recipient approval automatically broader worker approval নয়।

Activation worker pause করে **actual staging server UUID, current maximum notification ID ও database UTC timestamp** capture করে। Immutable private policy সর্বোচ্চ **10টি পরবর্তী global notification-ID slot**, সর্বোচ্চ **60 minutes** অনুমোদন করে; default 3 slots/30 minutes। গ্যাপ/অন্য notifications-ও slot consume করতে পারে, তাই এটি mail count guarantee নয়। Historical IDs বা activation-এর আগের creation time external eligible নয়। Restart একই watermark/expiration রাখে; automatic window renewal হয় না।

প্রতি external attempt-এর আগে exact recipient, selected existing type, registered account/role, unverified-active condition for verification, actual server identity, ID/time bounds ও delivery state পরীক্ষা হয়। Verification link-এর origin/hash/current unused expiration-ও যাচাই হয়। Transactional messages-এর existing business event/template body অপরিবর্তিত।

## Durable state, concurrency ও uncertainty

- Existing `FOR UPDATE SKIP LOCKED` row claims বজায় আছে। Dedicated SQL connection-এ MySQL named lock external attempts serialize করে, including multiple workers। Runtime CRUD account-এ lock/release permission বাস্তবে 1/1 result দিয়ে পরীক্ষা হয়েছে।
- Encrypted `payload.sealed` অপরিবর্তিত থাকে। Existing JSON payload-এ non-content `delivery` metadata যোগ হয়: private policy fingerprint, transport ও attempt phase। Schema payload ইতিমধ্যে JSON object অনুমোদন করে, তাই migration নেই।
- Network call-এর **আগে** `prepared` metadata commit হয়। SMTP accept-এর পর status `sent` ও `accepted` metadata লেখা হয়। Crash/ambiguous DATA acceptance হলে stale prepared attempt review-required হয়; automatic external resend নয়। Mode rollback-ও review-required rows-কে fabricated success বানায় না।
- Known pre-acceptance failures existing one-minute retry schedule ও আট-attempt ceiling ব্যবহার করে। Invalid Google authentication প্রথম failure-এর পর policy freeze করে; পরের eligible messages provider authentication আবার চেষ্টা করে না। Operator unresolved auth failure থাকলে নতুন activation-ও refused।
- SMTP DATA acceptance authoritative; পরে QUIT disconnect already accepted mail-এর automatic duplicate cause নয়। SMTP exactly-once guarantee দেওয়া হয়নি। Review-required rows manual owner/provider investigation ছাড়া release/reset করা হয় না।

## Existing message types supported

`email_verification`, `seller_verification`, `post_material_edit`, `post_cancelled`, `claim_reserved`, `claim_cancelled`, `claim_status`, `claim_reminder`, `moderation_warning`, `moderation_reactivated`, `moderation_suspended`, `report_submitted`, `report_reviewed`, `moderation_cancelled`, `moderation_post_hidden`।

এগুলি existing outbox event keys; নতুন trigger বা business notification নেই। Operator allowlist default-এ সবগুলি enable হয় না। Admin-এর জন্য fabricated review/report/operational email নেই। Private reporter evidence/KYC attachments বা credentials যোগ করা হয়নি।

## Operator workflow — same Windows script

Repository root থেকে:

```powershell
./deploy/scripts/real-smtp.ps1 status
./deploy/scripts/real-smtp.ps1 worker-status
./deploy/scripts/real-smtp.ps1 allowlist
```

`allowlist` exact owned/approved real inboxes, approved template keys ও bounded limits স্থানীয় prompt-এ নেয়, private JSON-এ রাখে; **কোনো mail পাঠায় না বা mode enable করে না**। নতুন Consumer/Seller/Admin-এর জন্য distinct unused approved inbox/alias প্রয়োজন। Existing email uniqueness ভাঙা বা alias invent করা যাবে না। Existing verified Consumer/Seller/Admin স্বাভাবিকভাবেই থাকবে।

সব local checks ও explicit recipient approval-এর পরে, owner-controlled activation:

```powershell
./deploy/scripts/real-smtp.ps1 build
./deploy/scripts/real-smtp.ps1 enable
./deploy/scripts/real-smtp.ps1 worker-status
./deploy/scripts/real-smtp.ps1 delivery-status
```

`enable` একবারেই normal shared worker-কে restricted mode-এ নেয়; প্রতি registration-এ manual send command লাগে না। এখন approved NEW Consumer/Seller existing frontend forms দিয়ে register করবেন। New Admin দরকার হলে:

```powershell
./deploy/scripts/real-smtp.ps1 provision-admin
```

এটি exact approved inbox ও explicit private-staging authorization নেয়; নতুন Admin password masked local prompt-এ নিয়ে separate ignored file-এ রাখে। Existing `seed-admin` utility ব্যবহার হয়, public endpoint নয়। Provisioner শুধু internal network-এ থাকে এবং Google credential পায় না। Existing verified Admin পুনরায় verify হয় না; conflicting Consumer/Seller address refused।

Credentials আগে configure করা থাকলে আবার App Password চাইবে না/overwrite করবে না। Credential অনুপস্থিত হলে existing masked `configure` workflow আছে—chat/arguments-এ secret নয়। Policy renewal কেবল explicit NEW-BOUNDED-WINDOW approval-এর পর, old policy privately archived ও fresh watermarkসহ; পুরোনো messages replay নয়।

Disable/rollback:

```powershell
./deploy/scripts/real-smtp.ps1 disable
# Full diagnostic cleanup plus the same Mailpit restoration:
./deploy/scripts/real-smtp.ps1 rollback
./deploy/scripts/local-staging.ps1 stop
```

Google credential file, policy/history, users, sessions, notifications ও volumes preserve হয়। Restricted worker-এর automatic restart বন্ধ; ordinary staging start base Mailpit configuration-এ ফিরে যায়। No `down -v`, native SQL/Redis reset বা credential rotation। In-flight external acceptance undo করা যায় না; pending review records blind resend নয়।

## Docker/network boundary

[Unified overlay](../../deploy/compose.unified-email.yml) শুধু worker-কে Google runtime credentials ও normal `smtp_egress` bridge দেয়। **এটি Google-only network firewall নয়**; destination restriction application policy-তে enforce হয়। Backend/frontend/MySQL/Redis-এর internal boundary বদলায় না। New public ports/host networking নেই। Mailpit UI loopback-only।

[Operator helpers](../../deploy/compose.email-tools.yml) internal-only, read-only-root/non-root image: policy tool safe aggregate status/snapshot দেয়; private Admin provisioner existing encrypted verification queues করে। এগুলি Google App Password পায় না। Allowed email identities/notification payloads/status bodies frontend-এ expose হয় না।

## Executed tests ও acceptance levels

| Check | Actual result |
|---|---|
| Targeted unified policy/outbox tests | **Passed**; fake mailers + real isolated MySQL, 12.522s integration package |
| Three-role verification | **Passed in isolated tests**; actual Consumer/Seller registration ও private Admin provisioning → shared outbox → fake external sender → real verification POST/replay/login |
| Seller/Admin restrictions | **Passed**; Seller remains pending, Consumer/Seller Admin access denied, no public Admin registration, existing Admin provisioning idempotent |
| Recipient/type/old queue/window | **Passed**; unapproved/historical/out-of-bound messages not external |
| Concurrency/restart/crash | **Passed**; at most one simultaneous external attempt, no same-message concurrent send; stale prepared attempt quarantined |
| Auth failure/known failure | **Passed**; one failed AUTH policy freeze; safe pre-acceptance retry respects backoff and recovers |
| Full Go suite + vet | **Passed**, integration package **184.304s** |
| New worker image / Mailpit rollback | **Passed**; actual default worker healthy and reports `mailpit` |
| Actual local TLS/Mailpit acceptance | **Passed**; intended sender, encrypted outbox, fragment link, explicit verification, replay rejection, email/phone login, pending Seller restriction, Admin login, CSRF/diagnostic gates |
| TypeScript ও ESLint | **Passed** |
| Production frontend image | **Passed**, unchanged source-এর cached layers; backend/worker images new source থেকে built |
| Fresh full Playwright | **9 passed (1.5m)** on latest isolated backend; targeted rerun-কে full pass বলা হয়নি |
| Default worker credential isolation | **Passed**, actual worker reports Mailpit এবং তার SMTP password empty; Google credential file default worker পায় না |
| Restricted overlay topology | **Passed**, only worker gets added egress, no DB/Redis/backend host publication |
| Secret scanning | **0 findings** in current working source and 3-commit Git history; protected Google secret file scanner input-এ নেয়া হয়নি |
| Preservation | Native/base staging environment hashes unchanged; original account role/status/verified/password digests preserved; migration 21 retained |
| Ordinary Google message | **Owner-confirmed received**, existing server-acceptance record present; নতুন করে পাঠানো হয়নি |
| Unified role-specific real Inbox acceptance | **Pending**, new explicit inbox approval/activation/receipt/link confirmation নেই |

Full Go tests আলাদা `lastbite_schema_test` infrastructure ও test Redis namespaces ব্যবহার করেছে, native/staging data নয়। Actual local Mailpit acceptance শুধু synthetic staging accounts তৈরি করেছে; existing account reset নয়। Role-aware tests fake provider protocol/transport evidence-কে real Google role delivery বলা হচ্ছে না।

### Level A — implementation readiness

**Implementation ready**, listed test scope-এর মধ্যে। Shared architecture, default Mailpit, restricted mode, supported events, approval filters, backend, frontend ও infrastructure checks passed। Actual Google worker activation নিজে এখনও চালানো হয়নি—exact inbox approval নেই।

### Level B — real email verified

**এখনো অর্জিত নয়।** Each role/type-এর Google acceptance, actual registered Inbox receipt, correct sender/content, owner-clicked verification link ও frontend login আলাদাভাবে record করতে হবে। ইতিমধ্যে verified Admin-এর কোনো verification event না হলে সেটি not applicable; নতুন event বানানো যাবে না। Approved inbox পাওয়া না গেলে pending থাকবে।

### Level C — external/mobile

**Not included।** Local links `https://localhost:3443` এই staging computer-এই খুলতে হবে; অন্য ফোনের localhost নয়। Local CA trust existing runbook অনুযায়ী; SMTP TLS/secure cookies disable নয়। Cloudflare/public URL বা physical-device acceptance চালানো হয়নি। Production Ready দাবি নয়।

## Changed files ও remaining state

- [Policy/factory](../internal/maildelivery/unified.go), [policy tests](../internal/maildelivery/unified_test.go), [shared outbox](../internal/maildelivery/outbox.go), [server worker wiring](../cmd/server/main.go)।
- [Read-only metadata command](../cmd/email-policy/main.go), [Docker command build](../Dockerfile), [role/concurrency integration tests](../tests/integration/unified_email_test.go)।
- [Unified worker overlay](../../deploy/compose.unified-email.yml), [internal operator overlay](../../deploy/compose.email-tools.yml), [extended existing operator script](../../deploy/scripts/real-smtp.ps1)।
- এই report ও updated [Phase 7 overview](zero-cost-staging-phase-7.md), [local runbook](phase-7-local-staging-runbook.md), [earlier SMTP evidence](phase-7-real-smtp-verification.md)।

আগের uncommitted Phase 7, SMTP diagnostic ও security work preserved। **No commit/push, no history/visibility change, no paid service, no public tunnel।** Google credential remains private; actual restricted activation is pending explicit recipient approval। Remaining risks: provider limits/permission changes, actual spam/inbox behavior, operator review of ambiguous SMTP outcomes, finite test window, local CA trust ও later separately approved mobile testing।

## ৬ নভেম্বর — activation clock regression investigation

Owner approved 30 minutes / 3 notification-ID slots; প্রথম restricted worker activation-এর পর immediately expired status দেখা যায়। এই পরবর্তী investigation-এ কোনো recipient address বা credential প্রকাশ হয়নি।

| Observation | Verified timestamp |
|---|---|
| Policy file creation UTC | `2026-11-05T23:52:37.815Z` |
| Stored activation UTC | `2026-11-05T17:52:37.0000000+00:00` |
| Stored expiration UTC | `2026-11-05T18:22:37.0000000+00:00` |
| Owner observation | `2026-11-06T05:57:32+06:00` = `2026-11-05T23:57:32Z` |
| Windows timezone | Bangladesh Standard Time, UTC+06:00 |

Windows UTC, worker UTC ও MySQL UTC clocks প্রায় একই second-এ মিলেছে। Clock drift নয়। **Verified PowerShell conversion bug:** `ConvertFrom-Json` snapshot timestamp-কে UTC `DateTime` বানায়; `[DateTimeOffset]::Parse($snapshot.since)` implicit culture-dependent string conversion করে timezone ও fractional precision হারায়। String আবার Dhaka local time ধরে parse হওয়ায় stored instant ছয় ঘণ্টা পিছিয়ে যায়। Exact reproduction-এ old conversion `23:52:37.123Z` → `17:52:37Z`; fixed conversion original UTC instant ও milliseconds সংরক্ষণ করে।

Go worker stored timestamp ঠিকমতো তুলনা করেছে; তার কাছে policy সত্যিই expired ছিল। Intended UTC window হওয়া উচিত ছিল প্রায় `23:52`–`00:22` (Dhaka `05:52`–`06:22`), কিন্তু সেই intended time পুরোনো policy-তে retroactively লেখা হয়নি। `worker-status`-এর একই unsafe parse path-ও সরানো হয়েছে; এখন explicit activation/expiration/current UTC fields দেখায়।

Fix: [typed UTC helper](../../deploy/scripts/email-policy-time.ps1) `DateTimeOffset`, timezone-aware `DateTime` ও explicit-offset RFC3339 strings আলাদাভাবে handle করে। Unspecified timezone reject হয়। Activation ও status উভয় জায়গায় helper ব্যবহৃত; already-expired snapshot activation refused। Existing approval lifetime/slot limits, ID fence, recipient/type checks, credential protection ও fail-closed Go comparison unchanged।

Executed relevant tests:

- [PowerShell regression](../../deploy/scripts/test-email-policy-time.ps1): PowerShell 7.6.9 **18 passed**, Windows PowerShell 5.1 **17 passed**। UTC/Dhaka equivalent instants, default JSON typed dates/string parsing, en-US/en-GB/bn-BD cultures, milliseconds, expiry boundary, old expired policy ও timezone-missing refusal covered।
- Updated [Go policy regression](../internal/maildelivery/unified_test.go) plus entire maildelivery package: **Passed (2.346s)**; package `go vet` passed। Go accepts equivalent UTC/Dhaka instants and still rejects exact expiry/old incorrectly generated policy।
- PowerShell syntax checks passed। Full unrelated Go/frontend suites পুনরায় চালানো হয়নি; application transport/business code বদলায়নি।

Existing policy file byte hash unchanged across investigation/rollback; no policy extended, no historical notification replay, no delivery-state reset। Expired worker restored to healthy **Mailpit** via existing disable command; native MySQL/Redis, credentials ও public tunnel settings untouched।

### Fresh authorization required

The source fix permits safe future activation, **বর্তমান expired approval usable করা হয়নি**। Same approved recipient/type/30-minute/3-slot draft ব্যবহার করতে owner নিজে চালাবেন:

```powershell
./deploy/scripts/real-smtp.ps1 worker-status
./deploy/scripts/real-smtp.ps1 enable
# Explicitly type NEW-BOUNDED-WINDOW at the existing approval prompt.
./deploy/scripts/real-smtp.ps1 worker-status
```

Existing mechanism archives the old policy privately, takes a fresh staging UTC/max-ID snapshot and creates a new bounded window only after explicit approval। Verify `WindowStarted=True`, `WindowExpired=False` and expiration approximately 30 minutes ahead before new frontend registrations। Old queued IDs are not eligible for Google replay। Inbox/type changes require `allowlist` approval first; already verified accounts are not reverified and a new account needs an unused approved address। No image rebuild needed for this host-side PowerShell calculation fix。
