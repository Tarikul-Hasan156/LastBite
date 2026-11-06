# GitHub Workflow Credential Security Audit

তারিখ: ৫ নভেম্বর ২০২৬। Audited HEAD: `18455b3723428e472ec64edd6533444236838b55`। এই report-এ কোনো credential value নেই।

## Credential classification

| Credential বা setting | শ্রেণি | কারণ ও সীমা |
|---|---|---|
| Workflow MySQL service root password; একই value test DSN ও application DB configuration-এ | **A — disposable CI-only** | প্রতি job-এর MySQL 8 service container ও `lastbite_schema_test` database-এর জন্য; CI root privilege সেই disposable server-এর মধ্যে সীমিত। Available native private configuration-এর সঙ্গে match নেই। |
| Workflow seeded Admin password | **A — disposable CI-only** | Browser-test database-এ test Admin seed করার fixture; native Admin provisioning নয়। Available private configuration-এর সঙ্গে match নেই। |
| JWT secret, email key, pickup key | **A — runtime-generated CI-only** | OpenSSL random generation থেকে job environment-এ যায়; static reusable key committed নেই। |
| CI Redis credentials | **প্রযোজ্য নয়** | Redis service-এ authentication password নেই; runner-local disposable service, DB 1/2। DB number authorization boundary নয়; native Redis-এর সঙ্গে একই server নয়। |
| Mailpit credentials | **প্রযোজ্য নয়** | Local development SMTP sink; external SMTP login নেই। |
| GitHub workflow token | **A — platform-managed job credential** | GitHub-managed ephemeral token; literal token committed নেই; workflow permission `contents: read`। Credential helper-এর token output বা report-এ প্রকাশ করা হয়নি। |
| Safe environment-template placeholders | **প্রযোজ্য নয়** | Configuration instructions/placeholders, provisioned credential নয়। Test Compose ও test setup-এর fixtures একই isolated-test purpose-এ; operational secret হিসেবে ব্যবহার করা উচিত নয়। |
| অন্য privileged MySQL account বা বাস্তব staging/production credentials, যা available private configuration-এ নেই | **D — unknown** | External secret inventory দেওয়া নেই। এসব credential সম্পর্কে তুলনা বা reuse না হওয়ার universal guarantee দেওয়া সম্ভব নয়। |

পরীক্ষিত workflow credentials-এর মধ্যে **B বা C পাওয়া যায়নি**। Static fixture values শুধু পরিচিত disposable environment-এ গ্রহণযোগ্য; native/staging/production-এ reuse করা যাবে না।

## Private comparison ও history evidence

- Private local environment থেকে পাঁচটি non-placeholder password/key/secret memory-তে compare করা হয়েছে; values log/report-এ লেখা হয়নি। Workflow-এর দুইটি historical revision ও tracked files-এ **0 matches**।
- Native `lastbite`-এর available configured credential-এর সঙ্গে committed workflow value মেলেনি। Available configuration-এর বাইরে কোনো account password audit করা হয়নি। Password authentication attempt বা privilege alteration করা হয়নি।
- Gitleaks 8.30.1 দিয়ে সম্পূর্ণ local Git history: **3 commits scanned, 0 findings**, সফল exit। Current committed workflow ও existing workflow history review করা হয়েছে। Pattern scan unknown reusable secret-এর সম্পূর্ণ absence প্রমাণ করে না।
- Private environment file, applied migrations, MySQL ও Redis data অপরিবর্তিত।

## Isolation review

Workflow-এর MySQL/Redis/Mailpit GitHub-hosted runner-এর service containers। Connections runner loopback-এ; native desktop MySQL server বা external infrastructure-এর endpoint নেই। Native server-এ পৌঁছানোর tunnel/VPN/deployment step নেই। এই topology এবং available private credential comparison-এ native access-এর evidence নেই; অন্য কোথাও একই fixture password reuse হয়েছে কি না অজানা।

Go test database helper exact test base name ও loopback target পরীক্ষা করে; unique test schema তৈরি/cleanup করে। Browser tests অনুমোদিত local test port ও backend isolation attestation দাবি করে। Test-rate namespace native database/Redis DB 0 configuration প্রত্যাখ্যান করে। Redis infrastructure tests loopback DB 2 পরীক্ষা করে; একটি legacy rate-limit test loopback DB 1-এ random short-lived key ব্যবহার করে। এই guards সব সম্ভাব্য manual misconfiguration-এর বিরুদ্ধে network firewall নয়; test execution-এ disposable infrastructure ব্যবহার করতেই হবে। এই audit-এ কোনো database-dependent test চালানো হয়নি।

## Safe local changes ও verification

- Workflow MySQL, Redis ও Mailpit published ports এখন শুধু `127.0.0.1`-এ bound; default all-interface host exposure সরানো হয়েছে।
- MySQL ও seeded Admin fixture-এর পাশে explicit disposable-only comments যোগ করা হয়েছে।
- Static service password রাখা হয়েছে যাতে GitHub service provisioning ও client configuration reproducible থাকে, নতুন reusable GitHub Secret বা persistent credential প্রয়োজন না হয়। Service startup steps-এর আগে হয়; runtime randomization-এর জন্য service lifecycle rewrite প্রয়োজন, যা এই audit-এর সীমিত correction নয়। Publicly known test fixtures operational security credential হিসেবে গণ্য করা হয়নি।
- YAML parse, manual-only trigger assertion ও all service ports loopback assertion: **Passed**।
- `go test ./internal/config -count=1`: **Passed**; native database/Redis scope rejection checks অন্তর্ভুক্ত।
- Git history Gitleaks: **Passed, 0 findings**। Hosted workflow dispatch ও full integration suite এই audit-এ চালানো হয়নি; free billing verification আগের মতো unresolved।

## Decision

Available evidence অনুযায়ী actual native/staging/production credential exposure পাওয়া যায়নি; তাই credential rotation বা Git history remediation প্রয়োজন বলে শনাক্ত হয়নি। ভবিষ্যতে unknown external account-এ fixture reuse ধরা পড়লে সেই credential compromised হিসেবে গণ্য করে controlled rotation-এর owner approval নিতে হবে; নতুন commit historical exposure মুছে দেয় না।

Workflow hardening ও এই report **local, uncommitted এবং unpushed** রাখা হয়েছে। Owner-এর review-এর আগে push করা হয়নি। GitHub-এ continued development-এর জন্য এই audit-এ নতুন secret-exposure blocker পাওয়া যায়নি; hosted CI/billing ও পূর্বের operational readiness gates বাকি। Phase 7 শুরু করা হয়নি এবং তার readiness এই credential audit একা certify করে না।
