# Phase 8D — Grouped owner manual retest

তারিখ: ১৪ নভেম্বর ২০২৬। [Implementation/evidence](phase-8d-global-frontend-modernization-report.md)। প্রতিটি row-এ **একটি** status নির্বাচন করুন; individual Comment optional। নতুন Phase8D acceptance Pending; আগের owner passes বাতিল হয়নি।

## Preserved owner evidence

Owner-reported Batch18: **18A Passed** (30min edit cutoff), **18B Passed** (Consumer suspension with active reservation), **18C Passed** (updated reminder), **18D Passed** (uncollected review rejection), **18E Passed** (report privacy/self-report prevention); **no new Batch18 bug**। Phase8C KYC modal/preview/download owner-verified। এগুলো owner results, নতুন Codex physical acceptance নয়। Batch16C এবং cross-city16E completion এখনও Pending/partly Blocked।

## শুরু করার আগে

- Healthy staging **https://localhost:3443**; private Mailpit **http://127.0.0.1:18025**। Schema23/preservation evidence report-এ দেখুন। Certificate warning হলে Blocked—TLS bypass নয়।
- Existing verified synthetic Consumer/Seller/Admin reuse; role প্রতি আলাদা browser profile/browser। Same-profile tabs পৃথক sessions নয়। No native DB/real customer records/new Admin auto-provision/auto-approval।
- Reset কেবল intended synthetic Consumer/Seller-এ: সব sessions revoke হবে। New password private রাখুন। Password/link/token/OTP/QR/KYC/private recipient report/comment/screenshots-এ নয়। Mailpit inbox clear নয়। Public Admin recovery excluded।
- Limits বজায়: registration10/IP/hour; reset request5/IP/hour,3/normalized-email/hour; confirmation10/IP/hour। Cooldown হলে wait/Blocked—Redis clear নয়। Expiry test30min wait বা Pending; DB/server clock পরিবর্তন নয়।
- Synthetic posts/Claims-এ UI দিয়েই কাজ করুন। Cancel/approve/suspend শুধু intended record-এ; audit/snapshots/history reset/delete নয়। Password/read-state পরিবর্তন intentional test outcomes; DB দিয়ে undo নয়।
- Bug হলে safe steps, expected/actual, device/browser/zoom দিন। Fix → automated regression → same-case owner retest → owner confirmation। Physical network access এই sheet অনুমোদন করে না।

## A — Authentication

| Test | Owner actions / expected result | Select one | Optional individual Comment |
|---|---|---|---|
| D-A01 | Sign in/Create account dialogs, Consumer/Seller choice, direct `/login`/`register` এবং private `/admin/login` চালান; keyboard/Escape; public Admin signup/link নয় | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-A02 | Blank Sign in-এ premature verify instruction নয়। Existing/unknown registration generic guidance; Sign in/reset links কাজ করে; account existence প্রকাশ নয় | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-A03 | Synthetic verified Consumer/Seller: Forgot password? → Send reset link → private Mailpit → Update password। New password works, old password/sessions revoked; reuse rejected। Expiry wait30min বা Pending | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |

## B — Account

| Test | Owner actions / expected result | Select one | Optional individual Comment |
|---|---|---|---|
| D-B01 | নিজের name/verified email, Personal account বনাম My Shop/Shop Details/Business Verification; existing warnings/instructions অক্ষত | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-B02 | Sign out → `/login`; Back/refresh protected access নয়। Reset-এর পরে একই account-এর দ্বিতীয় session revoked | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-B03 | Bell-এ নিজের real events/unread/Mark as read/refresh; OTP/QR/KYC/reporter identity/অন্য user events নয় | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-B04 | My Orders initial active versus Order History; collected/cancelled/no-show history ঠিক। Saved Food existing supported scope; demo reset নেই | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |

## C — Discovery

| Test | Owner actions / expected result | Select one | Optional individual Comment |
|---|---|---|---|
| D-C01 | Search food or shops-এ টাইপ → Search/Enter; keystroke প্রতি search নয়। Clear search এবং page reset | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-C02 | All/Sell/Free, explicit price, sort, City/Area এবং pickup interval composition; boundary-only overlap নয়; Dhaka AM/PM/minutes ঠিক | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-C03 | Cross-city retest requires eligible data in two cities। Current staging API Dhaka only; owner locations পরিবর্তিত হয়নি। Data না থাকলে Blocked, স্বয়ংক্রিয় UI bug নয় | [ ] Passed · [ ] Failed · [ ] Pending · [x] Blocked | __________ |
| D-C04 | Light/dark Discover Sort, Admin Application status, all selects/options/native date controls readable | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |

## D — Food Details

| Test | Owner actions / expected result | Select one | Optional individual Comment |
|---|---|---|---|
| D-D01 | Hero/gallery/count/thumbnails, verified Shop, availability/storage/safety/deadline/reviews এবং sticky card; food-safety certification/expiry extension নয় | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-D02 | BDT20.10 × quantity2 → Total at pickup BDT40.20; invalid quantity disabled; Free/max/stock ঠিক; old reservation amount current edited price দিয়ে বদলায় না | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |

## E — Reservations and ticket

| Test | Owner actions / expected result | Select one | Optional individual Comment |
|---|---|---|---|
| D-E01 | Fresh reserve → Reservation confirmed → View Full Ticket/My Reservations। Failure/replay/ambiguous attempt নতুন success বা duplicate booking নয় | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-E02 | Private ticket image/shop/status/quantity/original amount/current window/address/OTP/independent QR/Refresh; wrong user/role denied; secrets share নয় | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-E03 | Intended synthetic Reserved Claim cancel → history/stock/reopening; terminal state এবং exactly-once restoration অক্ষত | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |

## F — Seller (Batch16C retest)

| Test | Owner actions / expected result | Select one | Optional individual Comment |
|---|---|---|---|
| D-F01 | Today cards actual reserved/collected/cancelled/no-show এবং packets, zero-সহ দেখায়। Current pickup window overlapping Dhaka day অনুযায়ী known records মিলিয়ে Refresh summary/schedule দেখুন | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-F02 | Search reservations by displayed food title/reference; status/date/sort/page/Clear Filters; অন্য Seller records নয়। Hidden customer name/email/global ID search যোগ হয়নি | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-F03 | Guest For businesses → Seller registration; signed-in Seller → My Shop। Personal/Shop/KYC/Posts/Orders পৃথক; approved identity restrictions অক্ষত | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-F04 | New/edit form whitespace title/invalid price/quantity/pickup: precise error/focus, values preserved। Draft/photos/reorder/Free mode/approved-only publish আগের মতো | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |

## G — Admin

| Test | Owner actions / expected result | Select one | Optional individual Comment |
|---|---|---|---|
| D-G01 | Private Admin → Review application। Single document auto-preview; multiple হলে switching। PDF/image/full-size/Download extension ঠিক; সিদ্ধান্ত চাইলে শুধু intended synthetic application | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-G02 | Reviews/Reports readable context/status/reason/actions; Report food বনাম Seller পৃথক; reporter/self-report safeguards অক্ষত | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-G03 | Post title/Search posts → View post history; direct ID fallback; actor/version/time/previous-current values readable, raw JSON primary UI নয় | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-G04 | Moderation history → user warning/user target: actual historical reason/state/actor/time/paging; কোনো auto suspend/restore/history rewrite নয় | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |

## H — Accessibility and states

| Test | Owner actions / expected result | Select one | Optional individual Comment |
|---|---|---|---|
| D-H01 | Public/auth/Consumer/Seller/Admin screens keyboard Tab/Shift+Tab/Enter/Space/Escape/focus return; essential actions unclipped, no ordinary page overflow | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-H02 | Actual browser zoom200%, phone/tablet/desktop widths, native controls/contrast/themes; automation formal WCAG/device certification নয় | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |
| D-H03 | Reduced motion, long titles/reasons, loading/empty/error/retry/input preservation; auth/TLS failures bypass নয় | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |

## I — Physical access prerequisites required

| Test | Owner actions / expected result | Select one | Optional individual Comment |
|---|---|---|---|
| D-I01 | M25 actual QR camera grant/deny/unavailable/manual OTP fallback; separately approved trusted device HTTPS আগে | [ ] Passed · [ ] Failed · [ ] Pending · [x] Blocked | __________ |
| D-I02 | M26 expired/replayed/wrong-Seller physical QR, explicit full handover; shared15min lock wait, bypass নয় | [ ] Passed · [ ] Failed · [ ] Pending · [x] Blocked | __________ |
| D-I03 | M35 physical iPhone/Android swipe/orientation/touch/photo upload/theme/native picker | [ ] Passed · [ ] Failed · [ ] Pending · [x] Blocked | __________ |
| D-I04 | Real mobile long authenticated session। Cloudflare short-session issue unresolved; এই sheet tunnel/LAN exposure অনুমোদন করে না | [ ] Passed · [ ] Failed · [ ] Pending · [x] Blocked | __________ |

## J — Acceptance gate

| Test | Owner actions / expected result | Select one | Optional individual Comment |
|---|---|---|---|
| D-J01 | New8D findings record → Owner Manual acceptance। Legal/privacy/retention/operations/public deployment এবং ML আলাদা gate; automatic final acceptance নয় | [ ] Passed · [ ] Failed · [x] Pending · [ ] Blocked | __________ |

**32 grouped cases; কোনো নতুন Owner Manual Passed auto-record করা হয়নি।** Old owner passes remain preserved evidence. No Cloudflare/Gmail/LAN/public deployment is authorized by this sheet.
