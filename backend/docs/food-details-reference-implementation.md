# Food Details — LB-UX-035 / LB-BUG-036

তারিখ: ১৪ নভেম্বর ২০২৬। Status: implemented; final owner visual acceptance pending. Existing Phase8A/B/C/D কাজ সংরক্ষিত। কোনো commit/push বা public deployment হয়নি।

## Reference এবং implementation

Owner-এর approved Food Details image-কে primary visual reference ধরে existing real-backend frontend পরিবর্তন করা হয়েছে। Desktop-এ gallery / Seller ও food summary / reservation—তিনটি column; নিচে full-width Seller-declared information এবং compact Customer reviews। Gallery thumbnail, amber offer badge, বড় title ও price, inventory/limit, rounded booking card, quantity ও full-width Reserve button, icon-সহ pickup/address এবং চার-column information grid reference অনুসরণ করে। Mobile-এ stacked layout ও smaller-breakpoint single-column information; dark theme semantic colors বজায় আছে।

Live availability, Sell/Free price, exact BigInt BDT totals, Seller badge/link, gallery swipe/keyboard/thumbnail controls, ingredients/allergens/deadline warnings, real Seller reviews, reports, quantity validation, secure idempotent reservation এবং success modal preserved। Free booking-এ redundant total line শুধু এই page-এ লুকানো; Sell total দৃশ্যমান। Empty reviews-এ disabled pagination ও অতিরিক্ত whitespace সরানো হয়েছে; nonempty pagination এবং অন্য page-এর reviews অপরিবর্তিত। Single-image `Image 1 of 1` status preserved after regression detection.

## Pickup investigation — confirmed display defect

Read-only staging SQL-এ একটি operational interval পাওয়া গেছে: UTC `2026-11-14T05:28:00Z` → `2026-11-16T05:24:00Z`, অর্থাৎ Dhaka **Nov 14, 2026 11:28 AM → Nov 16, 2026 11:24 AM**; positive2876-minute interval। আগের Food Details UI শুধু start date ও দুই clock time দেখাত, তাই range উল্টো মনে হচ্ছিল। এটি timestamp corruption বা timezone conversion defect নয়—cross-date omission।

নতুন `pickupWindowLabel` দুই endpoint-এর Asia/Dhaka date তুলনা করে; একই দিনে date একবার, আলাদা দিনে দুই date-ই দেখায়। Invalid/missing/nonpositive interval-এ misleading range-এর বদলে `Pickup time unavailable`। UTC values, database rows, operational pickup rules, Claim snapshots, reminders বা penalties পরিবর্তন হয়নি। Formatter এই page-এ ব্যবহার করা হয়েছে; unrelated screens redesign হয়নি।

## Actual visual verification

Actual production frontend চালিয়ে1024×768 desktop,390×844 mobile, dark mode এবং512px reflow screenshot নেওয়া হয়েছে। Side-by-side comparison-এ original image এবং actual rendered frontend রাখা হয়েছে; generated reference image নয়। প্রথম captures দেখে page top spacing, booking-card bottom gap, information typography, review padding এবং icon alignment সংশোধন করা হয়েছে এবং screenshots পুনরায় নেওয়া হয়েছে।

Visual fixture screenshots-এ known synthetic post data ও existing local food images দিয়ে layout states পরীক্ষা করা হয়েছে; production component/API integrations mockup দিয়ে প্রতিস্থাপিত হয়নি। পৃথক unmocked staging `/food/10` capture-এ actual backend data এবং corrected cross-date range দেখা গেছে; কোনো login/reservation mutation করা হয়নি। Owner data/photo snapshot publication-এর জন্য নির্বাচিত নয়।

Remaining visual differences: existing global LastBite header/logo/navigation/footer deliberately preserved; Seller-uploaded photo এবং real text reference থেকে ভিন্ন হতে পারে; multi-image gallery-তে navigation/status থাকে; quantity native validated number control, reference-এর dropdown নয়; decorative plant artwork অনুলিপি করা হয়নি। Longer text, safety warnings, cross-date pickup ও actual reviews স্বাভাবিকভাবে card height বাড়ায়। Reference layout closely followed, pixel identity বা owner acceptance দাবি করা হয়নি।

Keyboard focus, thumbnail navigation, disabled-invalid quantity, touch-size controls এবং narrow viewport overflow assertions exercised।512px viewport1024px desktop-এর200% zoom reflow equivalent হিসেবে পরীক্ষা; actual OS/browser zoom এবং physical-device interaction এখনও owner manual verification। Formal WCAG certification দাবি নয়।

## Changed files in this task

- [Food Details](../../frontend/src/components/food-details.tsx): reference layout and real data hierarchy.
- [Scoped styles](../../frontend/src/app/globals.css): page-only responsive/light/dark layout and compact states.
- [Public reviews](../../frontend/src/components/public-reviews.tsx): optional compact mode for this page only.
- [Reservation component](../../frontend/src/components/reservations.tsx): Free total CSS marker only; transaction/quantity/modal logic preserved.
- [Market formatting](../../frontend/src/lib/market.tsx): additional cross-date-safe pickup formatter.
- [Reference regressions](../../frontend/tests/food-details-reference.spec.ts): desktop positions, mobile/dark screenshots, keyboard/gallery/reflow, same/cross-date and invalid-range cases.
- This report. No backend source or migration changes in this task.

## Verification evidence

First full browser run:34 passed/1 failed because single-image status disappeared; implementation restored that status without weakening the existing assertion. Initial synthetic visual fixture referenced a missing second image; fixture corrected to existing `croissant.jpg` before final screenshots. No production data changed to make tests pass.

Second full run:34 passed/1 failed in existing discovery sorting test (expected `pickup`, transient `recommended` selection). That unchanged test passed3/3 isolated repeats. No unrelated Browse source or assertion was modified; final sequential full-suite result is recorded below. The transient failure is retained as evidence, not silently described as an all-pass run.

| Check | Executed outcome |
|---|---|
| Final sequential full Playwright |35/35 passed2.8m, unchanged original assertions; includes real isolated auth/Claim/QR/manual pickup/handover and new reference tests |
| TypeScript / default ESLint | Passed after final single-image fix |
| Next.js production build | Passed in final frontend Docker build; compiled and generated pages successfully |
| Production HTTPS UI regressions |14/14 passed39.5s, including KYC, reservation amount/success, reference screenshots/date/reflow tests; owner registration/reset excluded |
| Read-only HTTPS security |10/10 passed, trusted TLS verification retained |
| Reference focused tests |3/3 passed; final production run includes the persisted three cases |
| Secret/source integrity |299 source files;14 known private credentials compared with0 matches, Gitleaks0 findings; original private hashes/historical migration entries preserved |
| Git diff |`git diff --check` passed; HEAD unchanged,0 staged, no commit/push |
| Go / backend |No backend source changes in this task; previous176-test/vet evidence preserved, no new Go run claimed |

Final local evidence: `food-reference-full-browser-sequential.log`, `food-reference-production.log`, `food-reference-tsc-delivery.log`, `food-reference-lint-delivery.log`, `food-reference-staging-delivery.log`, `food-reference-https.log`, `food-reference-security.log`. Screenshots/contact sheet are local files under `D:/LastBite/tmp/food-reference-visual/`; not credentials or tracked runtime data. Full-page mobile capture includes the existing fixed bottom navigation; actual scroll/focus usability still requires owner device retest.

Final automated scope passed. Earlier sorting failure did not reproduce in3/3 targeted repeats or the final complete sequential run; its exact root cause remains unconfirmed, so no unrelated product fix is claimed. Owner design acceptance and physical-device/actual zoom checks remain Pending. Existing test fixtures/data are retained; only verified task-owned test API/frontend processes are stopped after testing. Local owner staging remains available at `https://localhost:3443`.

## Preservation and acceptance

Frontend-only staging builds use existing private ignored backups and comparison safeguards. MySQL/Redis/Mailpit identities, user/Claim/post counts and protected account/Seller/KYC/draft comparisons were equal across refreshes. Schema23 clean/verified and readiness successful. Native DB, Redis data, existing migrations, keys and accounts preserved. Mailpit default retained; no real Gmail, Cloudflare, paid services or ML. Only isolated test fixtures receive automated auth/reservation writes.

Owner next: desktop reference comparison, native quantity control preference, long content/mobile/dark, actual200% zoom, real-device gallery and a deliberate synthetic reservation/success/ticket retest. Mark accepted only after explicit owner confirmation. Previous manual acceptance evidence remains intact.
