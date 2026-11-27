# Phase 8 — Owner manual testing checklist

## Latest owner evidence — 14 November 2026

Owner-reported Batch18 **18A/18B/18C/18D/18E Passed**, no new Batch18 bug; Phase8C KYC modal/preview/download owner-verified. এগুলো observed scopes-এর পুরোনো Pending worksheet language supersede করে; নতুন Codex physical tests নয়। নিচের পুরোনো worksheet historical detail হিসেবে retained, confirmed owner passes বাতিল নয়।

নতুন modernization retest আলাদা: [Phase8D grouped sheet](phase-8d-owner-manual-retest.md), [implementation/evidence](phase-8d-global-frontend-modernization-report.md)। Batch16C, cross-city16E completion এবং M25/M26/M35/mobile stability এখনও Pending/Blocked। No final MVP/ML/production acceptance.

তারিখ: ৮ নভেম্বর ২০২৬। **এই checklist owner নিজে পূরণ করবেন। কোনো test Owner Manual Passed নয়।** Automated Verified মানে মানুষের/physical-device acceptance নয়। Source/automatic results: [Phase 8B implementation report](phase-8b-implementation-report.md), [test report](phase-8-non-ml-test-report.md)।

## শুরু করার আগে

1. [Existing local staging runbook](phase-7-local-staging-runbook.md) অনুযায়ী healthy local HTTPS frontend ব্যবহার করুন: **https://localhost:3443**। Certificate warning থাকলে **Blocked**—TLS bypass নয়। Current Phase 8B source/images ও nullable migration **22** local staging-এ verified; migration 1–21 rewrite নয়। Native database নয়। Operator-এর verified backup/migration/readiness evidence implementation report-এ দেখুন।
2. Private Mailpit **http://127.0.0.1:18025**; inbox আগে থেকে যা আছে clear করবেন না। Google SMTP ও Cloudflare Tunnel বন্ধ থাকবে। New local synthetic registration-এর verification link Mailpit থেকে operator privately খুলবেন; বাস্তব Gmail delivery দাবি নয়। Existing verified Consumer/Seller/Admin reuse করলে reverify নয়।
3. C-A/C-B Consumer, S-A/S-B/S-R Seller এবং A-A existing privately provisioned verified Admin-এর alias ব্যবহার করুন। নতুন synthetic emails-এ `manual8b-<unique>@example.test`, shops/posts-এ `Manual 8B <unique>` prefix। Password, personal email/phone, PIN, JWT, QR, document contents এখানে লিখবেন না। প্রয়োজন হলে নিজের approved phone; অন্যের নম্বর নয়।
4. Roles **আলাদা browser profiles বা ভিন্ন browsers**-এ রাখুন। একই profile-এর tabs/একই incognito session আলাদা account session নয়। Admin শুধু direct **/admin/login**; কোনো public Admin signup বা public Login navigation যোগ করা হয়নি। Existing owner accounts approve/suspend করবেন না।
5. Fixtures UI দিয়েই বানান: **P-LATER** (pickup +90min…+150min, edit tests), **P-NOW** (+5min…+90min, pickup tests), **P-ONE** (stock 1, reopening), **P-SHORT** (short permitted future window, no-show), cap cases-এর জন্য চারটি পৃথক eligible posts। Form করতে দেরি হলে future times এগিয়ে দিন; server clock/stock/DB row manually পরিবর্তন নয়। Free default **per-consumer maximum 1**, total stock Seller-এর declared value।
6. Registration limit **10/IP/hour**, existing login/resend/pickup limits অপরিবর্তিত। Reuse accounts; quota হলে record Blocked/cooldown, Redis clear বা cap কমানো নয়। Snapshot/collected/audit records retain করুন।
7. Deadline optional compatibility field: legacy hours থেকে timestamp infer হয় না। Explicit deadline দিলে final-hour warning, deadline পার হলে passed warning। Marketplace cutoff এখনও pickup window; নতুন food-safety certification/automatic eligibility extension নেই। Mandatory declaration/after-deadline eligibility change চাইলে আলাদা owner decision দরকার।
8. Physical tests **M25/M26/M35 Blocked** যতক্ষণ আলাদা approved trusted phone HTTPS access নেই। Phone-এর localhost desktop নয়। Cloudflare session issue unresolved; এই checklist tunnel/LAN activation অনুমতি নয়। [Trusted-LAN proposal](phase-8-remaining-work-roadmap.md) শুধু plan, স্বয়ংক্রিয়ভাবে চালানো যাবে না।

## Result rules

Allowed status: `Automated Verified`, `Owner Manual Pending`, `Owner Manual Passed`, `Owner Manual Failed`, `Blocked`। নিচে desktop cases Pending এবং device prerequisites-বিহীন physical cases Blocked। কেবল owner-এর observed confirmation-এ status বদলান। Bug হলে `OWN8B-<ID>` দিন, device/browser, safe steps, expected/actual/status লিখুন; secrets নয়। Fix → automated regression → একই manual ID retest → owner confirms—এই ক্রম বাধ্যতামূলক।

## Run record

- Owner/test date: __________
- Local build / schema version: __________
- Browser profiles/device/browser versions: __________
- Synthetic fixture IDs/aliases (কোনো credentials নয়): __________
- Overall owner decision: **Owner Manual Pending**

## 1. Consumer registration, verification, login/logout

### M01 — Consumer registration এবং link verification

- **Role:** Guest → Consumer
- **Prerequisites:** Mailpit local, C-A নেই
- **Safe data:** C-A synthetic email, নিজের গোপন strong passphrase
- **Navigation / actual English labels:** /register → Check your email

**Owner actions:**

1. Full name ও Email address দিন।
2. Phone number (optional) কেবল নিজের অনুমোদিত নম্বর হলে দিন।
3. Password দিয়ে Create account চাপুন।
4. private Mailpit-এ C-A খুঁজে link খুলুন।
5. Verify email চাপুন।

**Expected:** GET link-এ নিজে verification নয়; explicit confirmation-এ email verified; এরপর Sign in সম্ভব।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** C-A রেখে দিন; token/PIN/password Actual result-এ লিখবেন না।

### M02 — Weak/Unicode bounds এবং duplicate privacy

- **Role:** Guest
- **Prerequisites:** M01 অথবা নতুন disposable identity
- **Safe data:** short input; common phrase; 12-byte Unicode local test
- **Navigation / actual English labels:** /register

**Owner actions:**

1. ক্ষুদ্র password দিয়ে Create account চেষ্টা করুন।
2. এরপর common password দিয়ে চেষ্টা করুন।
3. গোপন unique passphrase দিয়ে positive path করুন।
4. আগে-registered C-A email দিয়ে generic duplicate response পরীক্ষা করুন।

**Expected:** 12–72-byte bounds; common password-এ English validation; duplicate existence leak নয়; existing login অক্ষত।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** নতুন অপ্রয়োজনীয় accounts নয়; registration 10/hour সীমা হলে cooldown, Redis reset নয়।

### M03 — Email/phone login, refresh এবং logout

- **Role:** C-A
- **Prerequisites:** Email verified; phone নিজের হলে registered
- **Safe data:** শুধু C-A
- **Navigation / actual English labels:** /login → /orders → /profile

**Owner actions:**

1. Email or phone ও Password দিয়ে Sign in।
2. নিজের registered phone থাকলে একইভাবে পরীক্ষা।
3. 16 মিনিট পরে protected page refresh।
4. Profile থেকে Sign out।
5. আবার My orders খুলুন।

**Expected:** Verified login, refresh/session কাজ করে; logout-এর পরে Sign in redirect; phone ownership/recovery দাবি নয়।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** শেষে signed out; নিজের phone না থাকলে phone scenario Blocked লিখুন।

## 2. Discovery, filters ও food details

### M04 — Dynamic City/Area এবং All/Sell/Free

- **Role:** Consumer বা Guest
- **Prerequisites:** Public eligible posts অন্তত দুই area/city থাকলে cross-city case
- **Safe data:** P-LATER, P-NOW; অতিরিক্ত geography কেবল নিজের legitimate synthetic Seller data
- **Navigation / actual English labels:** / → Filters

**Owner actions:**

1. Offer type-এ All/Sell/Free বেছে নিন।
2. City বদলে Neighborhood options দেখুন।
3. City বদলালে area reset হচ্ছে দেখুন।
4. Maximum price ফাঁকা ও explicit value দিয়ে দেখুন।
5. Reset filters চাপুন।

**Expected:** শুধু eligible public data থেকে options; draft/private location নয়; hidden default ceiling নেই; page 1 হয়।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** নিজের প্রয়োজনীয় filters clear করুন; দ্বিতীয় city না থাকলে সেই অংশ Pending, invented geo নয়।

### M05 — Strict pickup overlap ও cross-midnight

- **Role:** Consumer বা Guest
- **Prerequisites:** জানা pickup window-সহ eligible posts
- **Safe data:** P-LATER এবং একটি overnight synthetic post
- **Navigation / actual English labels:** / → Filters

**Owner actions:**

1. Pickup from (Dhaka) ও Pickup to (Dhaka) দিন।
2. boundary-only touch, সামান্য overlap এবং cross-midnight range চেষ্টা।
3. একটিমাত্র time বা reversed range দিয়ে দেখুন।

**Expected:** Nonempty overlap-ই match; boundary-only নয়; ভুল range-এ clear error/disabled apply; exact Dhaka presentation।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Reset filters; system clock বা DB time বদলাবেন না।

### M06 — Search, sort ও pagination composition

- **Role:** Consumer বা Guest
- **Prerequisites:** একাধিক eligible listing/page
- **Safe data:** নিজ synthetic title/shop
- **Navigation / actual English labels:** /

**Owner actions:**

1. Search food or shops-এ title/shop লিখুন।
2. Sort food-এ Pickup time/Lowest price দিন।
3. Next/Previous।
4. Filters বদলান।

**Expected:** Backend order cross-day-তেও ঠিক; filter বদলালে Page 1; search/city/offer/time/price compose করে।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Search ও filters clear করুন।

### M07 — Details, badge, gallery ও complete shop inventory

- **Role:** Consumer বা Guest
- **Prerequisites:** Approved S-A, দুই food photo; >50 case automated evidence আছে
- **Safe data:** P-LATER; নিজের photos
- **Navigation / actual English labels:** / → food card → shop name link

**Owner actions:**

1. Food details-এ Verified seller badge, Image count, Previous image/Next image ও thumbnail দেখুন।
2. keyboard-এ চালান।
3. shop link খুলে Next/Previous ব্যবহার করুন।

**Expected:** Gallery index/labels ঠিক; private drafts/expired/hidden items নয়; shop-এ scoped inventory, global first page দিয়ে omission নয়।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** শুধু নিজ synthetic data; physical swipe আলাদা M30।

### M08 — Last-chance two hours ও safety warning

- **Role:** Consumer + S-A
- **Prerequisites:** দুটি controlled pickup end; explicit deadline
- **Safe data:** P-NOW/P-LATER
- **Navigation / actual English labels:** / এবং food details; Seller Edit food post

**Owner actions:**

1. একটি end এখন থেকে <2h এবং অন্যটি >2h রেখে strip দেখুন।
2. Consume-within deadline (Dhaka, optional) স্পষ্ট দিন।
3. final hour ও deadline পার হলে details দেখুন।

**Expected:** সঠিক eligible two-hour strip ও minutes; approaching → passed text; existing handling warning থাকে; safety certification নয়।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** কোনো artificial clock/expiry extension নয়; at-deadline claim eligibility নতুনভাবে block করা হয়নি—আলাদা owner policy decision।

## 3. Seller registration, verification ও KYC

### M09 — Seller registration ও private KYC

- **Role:** Guest → S-A pending
- **Prerequisites:** নতুন synthetic Seller; private Mailpit
- **Safe data:** S-A, synthetic marked-test PDF/JPEG
- **Navigation / actual English labels:** /register?role=seller

**Owner actions:**

1. Account পূরণ।
2. Continue।
3. Shop name/Shop address।
4. Continue।
5. Verification document দিন।
6. Create account।
7. Mailpit link-এ Verify email।
8. Sign in।

**Expected:** Email verification আলাদা; pending Seller drafts/dashboard পায়, publish পায় না; docs public URL নয়।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** S-A pending রাখুন যতক্ষণ M11-এ স্পষ্ট approve না করেন; real document screenshot নয়।

### M10 — Seller profile ও rejected state

- **Role:** S-A অথবা S-R
- **Prerequisites:** S-R rejection M12-তে; নাম/address policy বর্তমানই
- **Safe data:** City/Area এবং contact নিজের data
- **Navigation / actual English labels:** /seller/profile

**Owner actions:**

1. Shop profile দেখুন।
2. City/Area/Shop contact phone বদলে Save profile।
3. approved identity name/address বদলালে guard দেখুন।
4. rejected reason পরীক্ষা করুন।

**Expected:** নিজের profile-ই; approved identity locked থাকে; reason পরিষ্কার; public reapplication invent হয়নি।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Contact আগের value-তে UI দিয়ে ফেরান; rejected account DB দিয়ে reset নয়।

## 4. Private Admin Seller approval/rejection

### M11 — Private Admin approval

- **Role:** A-A
- **Prerequisites:** Existing privately provisioned verified Admin; S-A pending
- **Safe data:** শুধু S-A application
- **Navigation / actual English labels:** /admin/login → Seller verification

**Owner actions:**

1. Direct Admin login করুন।
2. public navigation-এ Admin Login নেই দেখুন।
3. S-A row Review application।
4. **Review nid** / **Review trade license** দিয়ে secure image/PDF preview, **View full size** এবং separate **Download** পরীক্ষা করুন। Filename extension এবং Windows-এ actual file খুলে যাচাই করুন।
5. Sections/scroll, narrow viewport, actual 200% browser zoom এবং keyboard/Escape/focus ফেরত পরীক্ষা করুন।
6. কেবল intended S-A নিশ্চিত হলে **Approve Seller** → **Confirm approval**।
7. আলাদা Seller session-এ approved status এবং পূর্ববর্তী saved draft অক্ষত আছে কিনা দেখুন।

Phase 8C bugs LB-UX-009 / LB-BUG-010 / LB-BUG-011: [repair report এবং বিস্তারিত retest](phase-8c-admin-kyc-review-fix.md)। **Owner Manual Passed (owner-reported Phase8C; new8D retest D-G01 Pending)**; owner application স্বয়ংক্রিয় approve করা হয়নি।

**Expected:** Approved state/audit/notification একবার; email verification bypass নয়; S-A publish করতে পারে।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Passed (owner-reported Phase8C; new8D retest D-G01 Pending) | LB-UX-009 / LB-BUG-010 / LB-BUG-011: retest pending |

**Cleanup/restoration:** Existing owner Seller-কে ভুল করে approve নয়; নতুন synthetic S-A-ই নিন।

### M12 — Rejection reason ও privacy

- **Role:** A-A
- **Prerequisites:** নতুন S-R pending; নিজ proof
- **Safe data:** S-R synthetic application
- **Navigation / actual English labels:** /admin/verification

**Owner actions:**

1. Review application।
2. reason ফাঁকা থাকলে Reject application blocked।
3. Rejection reason দিয়ে reject।
4. S-R sign in করে reason দেখুন।
5. Consumer দিয়ে private URL/route চেষ্টা।

**Expected:** Reason বাধ্যতামূলক, rejected state; Consumer access denied; no public Admin registration।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** S-R rejected রেখে audit রাখুন; owner real account পরিবর্তন নয়।

## 5. Seller Today dashboard ও posting

### M13 — Seller Today বাস্তব workload

- **Role:** S-A
- **Prerequisites:** Approved; আজ/overnight reserved test Claims
- **Safe data:** P-NOW, C-A reservation
- **Navigation / actual English labels:** /seller

**Owner actions:**

1. Today’s pickup workload ও date/count দেখুন।
2. Today's Pickup Schedule নির্বাচিত list দেখুন।
3. কোনো reservation না থাকা Seller হলে empty state দেখুন।

**Expected:** Dhaka day overlap অনুযায়ী real reserved/packet/collected counts; fabricated analytics নয়; pending Seller still restricted।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** নিজ case IDs নোট করুন; stats জোর করে DB দিয়ে বানাবেন না।

### M14 — Sell post create/publish

- **Role:** S-A
- **Prerequisites:** Approved profile; local test image
- **Safe data:** P-LATER: 6 packs, unit price 20.10, max 2; future pickup
- **Navigation / actual English labels:** /seller → New post

**Owner actions:**

1. Food photo upload।
2. Continue।
3. Food name/Category/Unit price (BDT)/Total quantity/Maximum per consumer।
4. Continue।
5. food information।
6. Continue।
7. pickup।
8. Publish post।

**Expected:** Draft-first, decoded image, complete validation, correct live/stock/decimal amount; SSR public data পাওয়া যায়।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Testing শেষ হলে নিজ post-এর Cancel; collected records মুছবেন না।

### M15 — Free default, photo handling ও form errors

- **Role:** S-A
- **Prerequisites:** Approved; synthetic photos
- **Safe data:** P-NOW free; default per-consumer 1, total stock Seller নির্ধারণ করে
- **Navigation / actual English labels:** /seller/new

**Owner actions:**

1. Share for free দিন।
2. price নেই দেখুন।
3. required fields ফাঁকা/invalid দিয়ে দেখুন।
4. ছবি reorder/remove।
5. Save draft ও পরে Publish post।

**Expected:** Default max-per-consumer one; no unsafe price; required errors/processing/success; metadata/public/private separation।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** নিজ draft/archive action only; original owner media অক্ষত।

## 6. Post editing ও pickup-window restrictions

### M16 — Tiered edits ও immutable history

- **Role:** S-A + C-A + A-A
- **Prerequisites:** P-LATER শুরু >30min পরে; reserved claim
- **Safe data:** নিজ P-LATER
- **Navigation / actual English labels:** /seller/posts → Edit post; /ticket/<own Claim ID>

**Owner actions:**

1. নাম/দাম বদলে Save changes।
2. original ticket totals/snapshot দেখুন।
3. permitted later pickup edit করুন।
4. notification/cancel eligibility দেখুন।
5. Admin edit audit দেখুন।

**Expected:** Old snapshot immutable; new claims new price; later current pickup governs operations/reminders; material edit record ও free cancellation।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** নিজ Claim cancel করুন প্রয়োজন হলে; original owner posts নয়।

### M17 — Earlier pickup ও cutoff rejection

- **Role:** S-A
- **Prerequisites:** Active reserved Claim; separate imminent-start test post
- **Safe data:** P-LATER ও P-LOCK
- **Navigation / actual English labels:** Edit food post

**Owner actions:**

1. Reserved থাকা অবস্থায় pickup start বা end আগে নেওয়ার চেষ্টা।
2. safety fields-এ cutoff পরীক্ষা।
3. rejected edit-এর পরে ticket/state আবার দেখুন।

**Expected:** Permanent earlier-window English rejection; no Claim cancellation/no penalty/no notification from rejected edit; 30min Tier 3 guard থাকে।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Rejected edits-এর পরে কোনো DB restoration নয়; unchanged state নোট করুন।

## 7. Consumer Claims/reservations

### M18 — Reserve quantity, ticket ও idempotent retry

- **Role:** C-A
- **Prerequisites:** Eligible P-NOW; account active verified
- **Safe data:** 1 packet/known price
- **Navigation / actual English labels:** Food details → Reserve food → Confirm reservation

**Owner actions:**

1. Quantity ঠিক করে reserve।
2. ticket code/QR/window/amount দেখুন।
3. page refresh ও My orders দেখুন।
4. network loss হলে same confirmation retry আচরণ নোট করুন।

**Expected:** এক reservation/এক stock decrement; private ticket; correct amount, no partial reservation corruption।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Record শুধু Claim ID/status, secret code নয়; পরে cancel/collect legitimate path।

### M19 — Maximum three active ও cumulative limit

- **Role:** C-A/C-B
- **Prerequisites:** চারটি আলাদা eligible synthetic posts; no existing reserved Claims
- **Safe data:** P-CAP1…4; max policy মতো quantities
- **Navigation / actual English labels:** Food details → My orders

**Owner actions:**

1. তিনটি active reserve।
2. চতুর্থ চেষ্টা।
3. একটি cancel করে আবার দেখুন।
4. collected quantity সহ per-post cumulative cap পরীক্ষা করুন।

**Expected:** চতুর্থ rejected; terminal slot release; Reserved + Collected cumulative maximum preserved।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** নিজ active reservations Cancel reservation দিয়ে clear; stock হাতে বাড়ানো নয়।

## 8. Cancellation, inventory restoration/reopening

### M20 — Cancel ও sold-out reopening

- **Role:** C-A + S-A
- **Prerequisites:** এক-stock eligible post reserve করে sold-out
- **Safe data:** P-ONE
- **Navigation / actual English labels:** /orders → Pickup Ticket

**Owner actions:**

1. Before cutoff Cancel reservation।
2. confirmation accept।
3. Seller post ও discovery refresh।
4. আবার একই terminal ticket-এ cancellation repeat চেষ্টা।

**Expected:** Exactly once restoration; eligible sold_out → live; cancelled/hidden/expired post reopen নয়।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** নিজ synthetic stock/state রেখে history অক্ষত।

### M21 — Provider cancellation

- **Role:** S-A + C-A
- **Prerequisites:** নিজ reserved test Claim; no collected mutation
- **Safe data:** P-CANCEL
- **Navigation / actual English labels:** /seller/posts → ওই post-এর Cancel

**Owner actions:**

1. Cancel confirmation পড়ুন ও accept।
2. Consumer history ও Mailpit update দেখুন।

**Expected:** Reserved provider-cancelled, notification; collected unchanged; no no-show suspension।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Retain cancellation/audit records, no direct reset।

## 9. QR/OTP verification

### M22 — Manual OTP verification without collection

- **Role:** S-A + C-A
- **Prerequisites:** Pickup window এখন খোলা; own reserved Claim
- **Safe data:** P-NOW own Claim
- **Navigation / actual English labels:** /seller/orders → View reservation অথবা Verify pickup

**Owner actions:**

1. Verification method Manual pickup code।
2. Six-digit pickup code privately নিন।
3. Verify pickup।
4. handover এখনও চাপবেন না।
5. Consumer status refresh।

**Expected:** Summary/proof আসে, Claim এখনও reserved; no partial collection।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Proof expiry হলে Verify again; wrong Seller নয়।

### M23 — Invalid methods ও shared lockout

- **Role:** S-A
- **Prerequisites:** Disposable Claim, window অন্তত আরও 20min
- **Safe data:** নিজ dedicated lock-test Claim
- **Navigation / actual English labels:** Verify pickup → View reservation

**Owner actions:**

1. ভুল OTP/QR মিলিয়ে মোট পাঁচবার চেষ্টা।
2. valid method-ও lock থাকা অবস্থায় চেষ্টা।
3. 15min বাস্তব সময় অপেক্ষা করুন।

**Expected:** Shared five-attempt 15min lock; parallel method দিয়ে bypass নয়; পরে permitted verification।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** কখনো Redis/DB attempts reset নয়; lock-test Claim শেষে cancel/collect; real order lock নয়।

### M24 — Wrong Seller ও wrong Claim credential

- **Role:** S-B
- **Prerequisites:** আলাদা synthetic Seller; C-B ticket
- **Safe data:** শুধু own test IDs
- **Navigation / actual English labels:** S-B direct /seller/collect ও own permitted reservation UI

**Owner actions:**

1. অন্য Seller/Claim-এর credential ভুল target-এ ব্যবহার চেষ্টা।
2. private resource route ও error দেখুন।

**Expected:** Ownership/auth guard; victim lock বা stock পরিবর্তন নয়; no credential leakage।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Secret values লিখবেন না; S-B accounts unchanged।

### M25 — Physical QR camera, permission ও fallback

- **Role:** S-A + C-A physical devices
- **Prerequisites:** Separately approved trusted phone HTTPS; two screens
- **Safe data:** নিজ valid test ticket
- **Navigation / actual English labels:** Verify pickup → Verification method QR credential → Scan QR with camera

**Owner actions:**

1. Permission grant।
2. Consumer screen QR scan।
3. Stop camera।
4. navigate away।
5. deny/unavailable branch।
6. Manual pickup code fallback।

**Expected:** Actual camera capture, cleanup, clear denied/unsupported UX; valid verification only, not collected।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Blocked | — |

**Cleanup/restoration:** Camera বন্ধ/permission revoke যেখানে প্রয়োজন; token/QR screenshot report-এ নয়।

### M26 — Expired/replayed physical QR

- **Role:** S-A + C-A physical devices
- **Prerequisites:** নিজ collected বা expired disposable Claim; trusted HTTPS
- **Safe data:** নিজ retained private ticket only
- **Navigation / actual English labels:** Verify pickup

**Owner actions:**

1. পুরোনো consumed/expired QR চেষ্টা।
2. independent OTP fallbackও status rules মানে কিনা দেখুন।

**Expected:** Replay/expired rejected; no second stock/handover change।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Blocked | — |

**Cleanup/restoration:** Private copy মুছতে হলে কেবল নিজের disposable copy; database history অক্ষত।

## 10. Explicit Seller handover

### M27 — Explicit whole-order handover

- **Role:** S-A + C-A
- **Prerequisites:** M22 verified; actual local test handover ready
- **Safe data:** নিজ reserved quantity
- **Navigation / actual English labels:** Confirm food handover → Confirm handover

**Owner actions:**

1. পূর্ণ quantity handover করুন।
2. Sell হলে agreed direct payment।
3. তারপর Confirm handover।
4. Consumer Refresh status/history।
5. repeat attempt।

**Expected:** Exactly once collected, all portions; no online payment processing or partial collection।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Collected record retain; cash test বাস্তব ব্যবসায়িক লেনদেন নয়, synthetic exercise স্পষ্ট রাখুন।

## 11. Reviews ও ratings

### M28 — Collected-only rating ও optional text

- **Role:** C-A
- **Prerequisites:** নিজ collected Claim M27
- **Safe data:** Integer 1–5; harmless review
- **Navigation / actual English labels:** /ticket/<own collected ID> → Rate your collected order

**Owner actions:**

1. Your rating বেছে Written review (optional) দিন/ফাঁকা রাখুন।
2. Submit review।
3. duplicate এবং reserved Claim eligibility দেখুন।

**Expected:** Collected-only, integer range, one review; clear status/error; no review for uncollected।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Review/audit retain; owner real review edit নয়।

### M29 — Hidden review ও public aggregate

- **Role:** A-A + C-A
- **Prerequisites:** নিজ synthetic visible review
- **Safe data:** M28 test review
- **Navigation / actual English labels:** /admin/reviews → Inspect review

**Owner actions:**

1. Moderation reason দিয়ে Hide review।
2. public Seller reviews/rating refresh।
3. history দেখুন।

**Expected:** Hidden review aggregate থেকে বাদ; private Consumer/Claim IDs public নয়।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Hidden state retain; unsupported unhide/DB restoration নয়।

## 12. Reports/moderation/audit

### M30 — Report workflow ও reporter privacy

- **Role:** C-A + A-A
- **Prerequisites:** নিজ synthetic target; no real complaint
- **Safe data:** P-REPORT harmless reason
- **Navigation / actual English labels:** Food details → Report food post → Submit report; /admin/reports

**Owner actions:**

1. Report reason দিয়ে submit।
2. duplicate open report চেষ্টা।
3. Admin Review report → Start review → Resolution outcome/Resolution notes → Record resolution।

**Expected:** Privacy, controlled transitions/audit; resolution নিজে hide/suspend করে না।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Retain resolved report; reporter identity অন্য user-কে নয়।

### M31 — Warn/suspend/reactivate ও safety impact

- **Role:** A-A
- **Prerequisites:** Disposable C-B/S-B only; own synthetic records
- **Safe data:** নিজ warning/suspension reason
- **Navigation / actual English labels:** /admin/users

**Owner actions:**

1. Issue warning → Warning reason → Record warning।
2. Suspend account reason/confirm।
3. affected login/session দেখুন।
4. Reactivate account reason/confirm।
5. post visibility/history দেখুন।

**Expected:** RBAC/audit; session revoked; safety cancellation rules; collected intact; no auto republish।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** শুধু disposable target reactivate legitimate UI দিয়ে; owner real account কখনো নয়।

## 13. No-show/expiry

### M32 — Real-time no-show/expiry worker

- **Role:** C-B + S-A
- **Prerequisites:** নিজ short future pickup post; reserve, no handover
- **Safe data:** P-SHORT; normal server clock
- **Navigation / actual English labels:** /orders ও /seller/orders

**Owner actions:**

1. ঘোষিত end বাস্তবে পার হতে দিন।
2. scheduler-এর অন্তত এক minute পরে Refresh status।
3. inventory/account status দেখুন।

**Expected:** Missed Pickup/no_show; no automatic account suspension; no reopening past deadline; once-only restoration/accounting।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Terminal record retain; system clock, DB timestamp বা worker queue reset নয়।

### M33 — Updated window reminder scheduling

- **Role:** S-A + C-B
- **Prerequisites:** নিজ reserved Claim; permitted later pickup change
- **Safe data:** P-LATER
- **Navigation / actual English labels:** Edit food post; private Mailpit

**Owner actions:**

1. Window পরে নিন।
2. old snapshot ও new operational time তুলুন।
3. current reminder window আসা পর্যন্ত অপেক্ষা।
4. terminal cancellation-এর পরে stale reminder দেখুন।

**Expected:** Updated time schedules reminder, historical snapshot preserved; terminal Claim-এ stale notification নয়।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** No historical resend/reset; Mailpit clear নয়।

## 14. Responsive UI/accessibility

### M34 — Desktop keyboard/200%/theme/states

- **Role:** Any role
- **Prerequisites:** নিজ harmless pages; preferably all roles separately
- **Safe data:** No private screenshots
- **Navigation / actual English labels:** Discover, Profile, Seller dashboard, Admin screens

**Owner actions:**

1. Tab/Shift+Tab/Enter/Escape।
2. text 200%।
3. narrow viewport।
4. System/Light/Dark।
5. loading/empty/error/success দেখুন।

**Expected:** Readable consistent English UI, focus visible, target size, no essential clipped action; reduced motion respected।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Theme preference restore; account/history unchanged।

### M35 — Physical responsiveness ও upload/swipe

- **Role:** Consumer/Seller/Admin physical device
- **Prerequisites:** Approved phone HTTPS; iPhone Safari/Android Chrome
- **Safe data:** নিজ marked-test photos
- **Navigation / actual English labels:** Filters, food gallery, New post, ticket, private Admin direct path

**Owner actions:**

1. Touch scroll, modal controls, image selection/swipe/count, photo upload/orientation, landscape/portrait ও zoom দেখুন।

**Expected:** Physical usability—not desktop emulation; no private data in screenshots; gallery count/index correct।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Blocked | — |

**Cleanup/restoration:** Phone camera off; temporary trusted access shutdown separately; staging data retain।

## 15. Error handling/cross-role authorization

### M36 — Cross-role routes ও safe return path

- **Role:** Guest/C-A/S-A
- **Prerequisites:** Separate sessions/profiles
- **Safe data:** No real account changes
- **Navigation / actual English labels:** /orders, /seller/posts, /admin/reports, /admin/login

**Owner actions:**

1. Guest protected route খুলুন।
2. Sign in destination/next দেখুন।
3. Consumer দিয়ে Seller/Admin path।
4. external or auth-loop next query চেষ্টা।
5. public registration role options দেখুন।

**Expected:** Safe same-origin redirect/no loop; wrong role access restricted; no public Admin navigation/signup; backend authorization remains boundary।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Sign out each profile; no role/verification SQL edits।

### M37 — Safe failures ও recovery

- **Role:** Any role, operator for service actions
- **Prerequisites:** নিজ test page; approval আগে network/service disruption
- **Safe data:** Synthetic page only
- **Navigation / actual English labels:** Filters/food detail/registration/own orders

**Owner actions:**

1. Browser offline/online করে error/retry দেখুন।
2. malformed field দিয়ে validation।
3. location loading/error ও no results।
4. refresh/logout recovery দেখুন।

**Expected:** Clear English errors/no secrets; no phantom success/duplicate stock; original protections stay।

| Actual result (owner only; secrets নয়) | Status | Bug ID |
|---|---|---|
| __________ | Owner Manual Pending | — |

**Cleanup/restoration:** Network normal করুন; staging DB/Redis/Mailpit বন্ধ বা clear করবেন না।

## Final owner sign-off (এখন পূরণ নয়)

- Pending/failed/blocked IDs: __________
- Retested bugs with actual owner confirmation: __________
- Consumer accepted: Pending
- Seller accepted: Pending
- Admin accepted: Pending
- Physical camera/QR/OTP/handover accepted: Pending
- Localhost restored / access stopped / data retained: Pending owner observation
- Owner approval to consider ML handoff: **Not given**

Legal terms/privacy/retention, independent legacy test-secret migration, external session stability, production monitoring/deployment এবং development dependency risk আলাদা tracked decisions। এগুলো অস্বীকার বা automated pass দিয়ে manual accept করা হয়নি। ML dataset/model/API work এই checklist-এর কোনো ধাপ নয়।
