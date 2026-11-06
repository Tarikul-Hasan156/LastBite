# Phase 7 — Controlled Google SMTP preparation and verification

> Final owner acceptance supersedes the earlier pending real-inbox status for the three account-verification/login workflows only: [acceptance record](phase-7-real-email-acceptance.md). SMTP was disabled afterward; publication does not send additional real mail.

> Publication privacy note: sender identity is redacted in this report. The original exact approved-sender security guard remains unchanged; credentials and approved recipient lists remain private.

৬ নভেম্বর ২০২৬। **Secure implementation prepared; real Google SMTP authentication, server acceptance এবং real inbox receipt এখনো Not Verified।** App Password বা approved inbox এই report-এ নেই।

## Architecture ও existing account safety

Existing SMTP client, encrypted notification outbox, hash-only single-use email token, explicit verification POST, existing retries এবং local HTTPS origin সংরক্ষিত। Default backend ও worker এখনও Mailpit ব্যবহার করে। Pickup OTP/QR বা authentication business rules পরিবর্তন হয়নি।

এই implementation সব staging notifications-কে external SMTP-তে switch করে না। নতুন **one-shot tool container** একটি exact approved inbox-এ সর্বোচ্চ একটি SMTP attempt করতে পারে। Basic test outbox পড়ে না; verification test শুধু ওই run-এ actual registration endpoint দিয়ে তৈরি new unverified Consumer-এর exact notification ID নির্বাচন করে। Unrelated/older messages, অন্য recipient/template, expired token, already-sent notification এবং verified account বাদ পড়ে।

Existing Consumer account-এর email verification, role, password, Claims ও sessions পরিবর্তন করার কোনো command নেই। Registration tool আগে account existence পরীক্ষা করে; যে কোনো existing account পেলে mutation/token creation-এর আগে refusal দেয়। নতুন account-এর link owner নিজে receive/click করার আগে tool সেটি consume বা verified mark করে না।

## Google SMTP configuration ও secure input

Approved host **smtp.gmail.com**, port **587**, **STARTTLS**, sender/username **APPROVED_SENDER_ADDRESS**। Google-এর [SMTP settings](https://support.google.com/mail/answer/7104828) ও [App Password guidance](https://support.google.com/mail/answer/185833) review করা হয়েছে। বর্তমান university/Workspace policy actual SMTP authorization অনুমোদন করে কিনা এখনও পরীক্ষা হয়নি। App Password তৈরি হওয়া একা sending permission বা deliverability প্রমাণ করে না।

Owner নিজের PowerShell terminal-এ repository root থেকে চালাবেন:

```powershell
./deploy/scripts/real-smtp.ps1 configure
```

Script exact approved real test inbox ও explicit approval নেয়, তারপর Google **App Password** masked prompt-এ নেয়; normal Google password নয়। Spaces বাদ দিয়ে 16-character format validate করে। কোনো password command argument, shell history, stdout বা source file-এ যায় না। Existing credential file overwrite করা হয় না।

Credential শুধু ignored `deploy/.local-staging/.env.smtp-test`-এ থাকে; ACL owner/SYSTEM/Administrators-এ সীমিত। এটি plaintext runtime configuration protected by ACL, encrypted secret vault বলে দাবি নয়। BSTR buffer zero করা হয়; file/build arguments/logs বা report-এ value দেখানো হয় না। Agent credential file-এর actual value inspect করবে না; runtime SMTP process-ই এটি consume করবে। Docker administrators container environment দেখতে সক্ষম—এই machine-এর Docker access trusted হতে হবে।

একই inbox-এ দুইটি test করতে হলে সেটি staging-এ আগে registered থাকা চলবে না। Existing verified owner inbox-এ ordinary SMTP test করা যায়, কিন্তু পরে একই account-কে নতুন বা unverified বানানো যাবে না। আলাদা inbox/alias প্রয়োজন হলে owner-কে exact address আলাদাভাবে approve করতে হবে; alias invent করা হয়নি।

## Mode A — default Mailpit

[Local staging configuration](../../deploy/compose.local-staging.yml) অপরিবর্তিতভাবে Mailpit-এ যায়। Backend/worker internal network-এ থাকে, external SMTP credentials পায় না। Existing worker retries সাধারণ Mailpit notifications-এর জন্য চালু থাকে। Local capture বাস্তব external delivery নয়।

## Mode B — opt-in, one-attempt real SMTP

[SMTP tool overlay](../../deploy/compose.smtp-test.yml) শুধু profiled `smtp-test` service যোগ করে। Standard start command এটি চালায় না। এর image build/application deployment আলাদা:

```powershell
./deploy/scripts/real-smtp.ps1 build
./deploy/scripts/real-smtp.ps1 status
./deploy/scripts/real-smtp.ps1 test
```

`configure` নিজে mail পাঠায় না। `test` exactly one ordinary non-sensitive message পাঠানোর চেষ্টা করে। Durable exclusive attempt marker parallel/repeated invocation আটকায়। Authentication/network failure বা uncertain acceptance হলে automatic external retry নেই। Authentication failure-এ university policy bypass, alternative credentials বা repeated guessing করা যাবে না। Existing marker delete/overwrite করে blind retry নয়; owner-approved investigation দরকার।

SMTP server DATA acceptance হলে tool safe acceptance code দেয়; Inbox/Spam receipt-এর প্রমাণ দেয় না। Accepted DATA-এর পর QUIT disconnect হলে ইতিমধ্যে accepted message-কে failure ধরে duplicate automatic retry করা হয় না। DATA acknowledgement uncertain হলে safe uncertainty code পাওয়া যায় এবং attempt marker বহাল থাকে। কোনো raw provider response/auth exchange/password log হয় না।

## Network boundary

শুধু short-lived SMTP tool existing internal data network ও আলাদা ordinary Docker `smtp_egress` network-এ যুক্ত। MySQL, Redis, normal backend/worker-এর egress topology বদলায়নি। নতুন host/backend/DB/Redis/Mailpit port publish হয়নি; host networking নেই।

**এই egress network Google-only firewall নয়**: সাধারণ outbound connectivity দেয়। Tool-এর validated application policy exact Google host/587/TLS/sender ও approved recipient enforce করে। DNS/TLS certificate validation চালু থাকে; no insecure transport fallback। Database scope actual `lastbite_staging`, host `mysql`, runtime user `lastbite_staging` যাচাই হয়।

## Basic receipt → new Consumer verification

প্রথম ordinary email real Inbox/Spam-এ সঠিক sender থেকে এসেছে কিনা owner confirm না করা পর্যন্ত দ্বিতীয় test হবে না। Mailbox programmatic access অনুমোদিত নয়; owner confirmation প্রয়োজন।

```powershell
# Only after actual ordinary-message receipt:
./deploy/scripts/real-smtp.ps1 configure-verification
# Masked NEW synthetic Consumer password; existing account password নয়।
./deploy/scripts/real-smtp.ps1 verification
```

`configure-verification` actual receipt ও new-account approval-এর local confirmations নেয় এবং আলাদা ignored file-এ test password রাখে। `verification` কেবল owned staging worker সাময়িক pause করে, actual API দিয়ে নতুন Consumer register করে, encrypted fresh notification নির্বাচন করে এবং one-shot allowed sender দিয়ে পাঠায়। `finally`-তে Mailpit worker ফের শুরু হয়, failure হলেও। পুরোনো queues/records delete বা sent mark করা হয় না; unrelated records external sender নির্বাচন করতে পারে না।

Origin exact **https://localhost:3443**; raw token console/chat-এ নয়। Received link এই staging computer-এর browser-এ খুলে **Verify email** click করুন। অন্য phone/computer-এর localhost এই app নয়। Local CA trust প্রয়োজন হলে [existing TLS runbook](phase-7-local-staging-runbook.md) অনুসরণ করুন; SMTP certificate validation/secure cookies disable নয়। No public tunnel।

```powershell
# Only after receiving the verification email AND explicitly verifying its link:
./deploy/scripts/real-smtp.ps1 confirm-link
./deploy/scripts/real-smtp.ps1 verify
```

শেষ command শুধু ওই new run-এর already owner-verified account পরীক্ষা করে, consumed token POST replay প্রত্যাখ্যাত হয় কিনা দেখে ও approved password দিয়ে actual login পরীক্ষা করে। Unverified account হলে অপেক্ষা করে; DB update দিয়ে verification fake করে না। Existing verified Consumer-এর জন্য নতুন token বানায় না।

## Executed evidence

| Check | Actual result |
|---|---|
| STARTTLS refusal before credentials | **Passed**, isolated fake SMTP server; কোনো external Google connection নয় |
| Untrusted certificate rejection | **Passed**, AUTH পাঠানোর আগেই reject |
| Auth failure handling | **Passed**, safe stage code, one AUTH attempt, no message/retry |
| Accepted DATA + failed QUIT | **Passed**, accepted message duplicate retry নয় |
| Context cancellation | **Passed**, waiting connection বন্ধ হয় |
| Controlled host/port/origin/account/recipient/attempt checks | **Passed**, wrong scope/recipient ও repeated attempt rejected |
| Scoped outbox integration | **Passed**, isolated MySQL; unrelated queued rows untouched, expiry/replay/concurrency/failure scheduling ও verified-account protection |
| Atomic attempt journal ও inbox-bound acceptance | **Passed**, concurrent claims-এ একটিমাত্র attempt |
| Full Go suite | **Passed**, integration package **152.176s**; latest safety refinements targeted unit tests দিয়ে পুনরায় checked |
| `go vet ./...` | **Passed** |
| PowerShell syntax, ignored private paths ও Compose topology | **Passed**; only tool has added egress, normal backend/worker SMTP host remains Mailpit |
| Local secret scans | **Passed**, current working source ও 3-commit history-তে 0 findings; private Google credential file পড়া হয়নি |
| SMTP tool Docker image | **Passed**; one-shot status smoke ও private-state write permission probe successful; running application containers recreate করা হয়নি |
| Disabled real mode, actual container | **Rejected as expected**, no basic-attempt marker, no email/authentication attempt |
| Frontend typecheck / ESLint | **Passed**, pagination test correction-এর পরও repeat checks successful |
| Production frontend build | **Passed**, fresh no-cache Docker build; running frontend unchanged |
| Playwright registration/verification/roles/claims | প্রথম full run **8 passed, 1 failed**; accumulated Seller queue pagination test assumption ঠিক করে affected scenario **1 passed (19.6s)**। এক fresh all-green suite invocation দাবি নয় |
| Real Google TLS/authentication/server acceptance | **Not attempted**, secure owner input pending |
| Real Inbox receipt / sender / content | **Not Verified**, SMTP acceptance হলেও owner confirmation লাগবে |
| New real-inbox Consumer verification | **Not attempted**, basic acceptance + actual receipt + new approved account required |

Fake SMTP server-এর tests protocol/security behavior যাচাই করে; Google provider success বলে দাবি নয়। Existing local Mailpit evidence [Phase 7 report](zero-cost-staging-phase-7.md)-এ আছে।

Test failure-এ data reset করা হয়নি: পুরোনো pending Sellers first page পূরণ করায় নতুন Seller পরের page-এ ছিল। Existing UI pagination দিয়ে test-কে সঠিক application পর্যন্ত নেওয়া হয়েছে; application behavior বা approval/security policy বদলায়নি। Latest isolated test backend current SMTP source দিয়ে rebuild/start করা হয়েছে; native ও owner staging backend restart হয়নি।

Final preservation check-এ native/base staging private configuration hashes অপরিবর্তিত এবং existing staging accounts-এর role/status/verified timestamp/password digest baseline অভিন্ন। Pending outbox count baseline-এ 0 ছিল; কোনো queue erase হয়নি। Local HTTPS final smoke **200**। Actual Google App Password এখনও দেওয়া হয়নি, তাই তার file ACL application বা provider authentication সফল হয়েছে বলে দাবি নয়।

## Rollback

```powershell
./deploy/scripts/real-smtp.ps1 rollback
```

এটি real mode disabled করে, শুধু owned SMTP tool containers stop করে এবং normal Mailpit worker start রাখে। Credentials, private keys, verified users, sessions, notifications, Claims ও volumes রাখে। In-flight provider acceptance undo করা যায় না; interrupted attempt-এর marker মুছে automatic resend করা যাবে না। No `down -v`, migration reset বা Redis reset।

## Files ও completion boundary

- [SMTP transport/outbox](../internal/maildelivery/outbox.go), [controlled wrapper](../internal/maildelivery/controlled.go), [protocol tests](../internal/maildelivery/smtp_test.go)।
- [One-shot command](../cmd/staging-smtp-test/main.go), [journal tests](../cmd/staging-smtp-test/main_test.go), [image command build](../Dockerfile)।
- [Scoped integration tests](../tests/integration/controlled_smtp_test.go), [origin-configurable existing test harness](../tests/integration/auth_test.go)।
- [Browser test pagination correction](../../frontend/tests/auth.spec.ts)।
- [SMTP Compose overlay](../../deploy/compose.smtp-test.yml), [secure operator script](../../deploy/scripts/real-smtp.ps1), এই report এবং Phase 7 references।

আগের uncommitted Phase 7/security changes preserved; নতুন commit/push, Git history/visibility change, paid infrastructure বা public deployment হয়নি। Native MySQL/Redis/application keys untouched। Real SMTP credential-dependent operations paused; only owner local input, approved inbox ও actual receipt confirmation বাকি। External HTTPS/mobile acceptance pending; Production Ready দাবি নয়।

## Subsequent unified-worker update

Owner ordinary Google message receipt নিশ্চিত করেছেন; protected credential file ও basic acceptance record এখন present, ACL verified। উপরের missing-credential/Not attempted statements initial preparation-এর historical evidence। Normal Consumer/Seller/Admin flows-এর জন্য নতুন shared restricted worker ও exact fresh-recipient authorization [unified email report](phase-7-unified-real-email-delivery.md)-এ documented। Ordinary receipt তিন role-এর real verification acceptance নয়।

`real-smtp.ps1 rollback` এখন existing credential file rewrite না করে base Mailpit worker recreate/restore করে। Legacy one-shot verification diagnostic-এর বদলে unified frontend registration flows ব্যবহার করুন যখন unified policy exists। কোনো credential নতুন করে print/copy/rotate হয়নি।
