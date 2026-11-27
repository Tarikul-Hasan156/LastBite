# Phase 8 — Second synthetic Seller dataset and cross-city preparation

**Status: Created / Backend Verified / Guest API Verified / Browser UI Verified for the checks listed below. Owner Manual Acceptance Pending.**

## Repository and protected environment

Only **https://localhost:3443** and **lastbite_staging** were used. Compose's backend database and internal network were checked before mutation. Existing MySQL/Redis/Mailpit services, application source, approved UI, keys, migrations and previous Git changes were retained. No build, reset, public deployment, SMTP change or ML work was performed.

The [first dataset report](phase8-synthetic-food-test-data-report.md) was read. The initial preflight had 147 Git status entries; this report added one entry. At the successful population resume there were **148 entries, zero staged**, and that remains the final count. No reset/revert/clean/commit/push occurred.

## Blocker history and resolved authorization

Initial preflight correctly stopped with **0 new posts** because Seller #31's authoritative city/area were empty. The owner subsequently updated the existing truthful Shop configuration; this task did not alter the profile or identity.

Reverification through the actual authenticated browser session and read-only staging query confirmed:

- Intended account exactly matches the requested second Seller; masked identifier: `manual8b-seller**@example.test`.
- **Seller #31**, active, email verified and **KYC approved**.
- Shop: **Synthetic Kacchi Bhai**; configured city **Chattogram**, area **Oxygen**, with a nonempty existing pickup address.
- Different account/Shop/city from Seller #28 / shop-01 / Rupnagar, Dhaka.
- The new posts automatically inherited this existing location; no location metadata was invented or forced.
- The owner used the existing signed-in browser. Passwords, cookies, access/refresh token values were not extracted, printed, stored in scripts/reports or copied to source.

## Fresh preservation and idempotency baseline

Immediately before creation: **39 total posts**, **0 Seller #31 posts**, **0 exact batch-prefix matches**. A private full before-snapshot was captured under the ignored local staging directory; private rows/credentials were never printed.

Batch: **LB-TEST-FOOD-SELLER02-20261121-B**, numbers **001–012**. All titles end with **[SYNTHETIC]**. Every description states private software testing, no actual food offered and no independent safety certification.

Exactly **12 new posts**, IDs **40–51**, were created. All are actually **Live**, with **0 residual Drafts**, **5 Free and 7 Sell**. Each title was checked before creation; completed entries were skipped during session-expiry resumption, so no duplicate records were created.

## Workflow, normal validation and recovery

Bulk browser interaction used the existing authenticated Seller APIs, as permitted by the task: named draft creation → real multipart image upload → explicit complete image order/cover → versioned validated publication → independent stored-record read. No SQL INSERT/UPDATE was used for population. Every batch checked the exact Seller identity and unchanged Shop location. Requests were paced 3.5 seconds per newly completed post, with existing create/image/save limits unchanged.

Actual recoveries, kept separate from successful outcomes:

1. The previous turn's in-memory automation helper was unavailable. No application request was made by that failed preparation attempt.
2. A local field-index mapping mistake put the wrong types into storage/duration. The first create request was rejected **400** by normal backend decoding. A fresh search confirmed **0 batch posts**, the mapping was corrected and local types validated before continuing. No orphan draft/image/audit row resulted.
3. Access-token expiry returned **401** during the second batch, after six posts were already Live. Mutation stopped. The existing same-origin CSRF-protected secure refresh workflow restored the same Seller #31 session; a fresh list identified the six completed titles. They were skipped, and only missing entries were created. No password or token was exposed, and no session protection was bypassed.
4. An initial UI wait incorrectly expected all 12 management cards on one page. The existing UI page size is 10; actual page 1 showed 10 and clicking Next showed the remaining 2. This was a verification expectation correction, not an application defect or UI change.

No unexpected 5xx/server-state ambiguity occurred. No create was blindly retried.

## Exact 12-post manifest

For compactness, the title column omits the shared prefix and suffix. The full stored title is:
`LB-TEST-FOOD-SELLER02-20261121-B-NNN | <Title> [SYNTHETIC]`.

All rows belong to Seller #31 and use **Oxygen, Chattogram**. Quantities are total/current available portions. All 12 were re-read and compared with the intended category, Free/Sell representation, exact decimal price, quantity/limit, storage/duration, future window and image/cover data.

| No. | Post ID | Title | Actual category label | Price/portion | Total/available | Max/Consumer | Window | Storage / consume within | Images / cover ID | Persisted status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 001 | 40 | Frozen Bakery Roll Pack | Bakery | Free | 1/1 | 1 | A | frozen; 8h | 2; #46 | live |
| 002 | 41 | Frozen Vegetable Rice Portions | Cooked meals | Free | 2/2 | 2 | A | frozen; 4h | 2; #48 | live |
| 003 | 42 | Mixed Produce Box | Fruit & vegetables | Free | 3/3 | 1 | B | refrigerated; 12h | 2; #50 | live |
| 004 | 43 | Sealed Lentil Pantry Pack | Packaged | Free | 5/5 | 1 | B | room_temp; 24h | 1; #51 | live |
| 005 | 44 | Frozen Vegetable Roll Pack | Other | Free | 8/8 | 2 | C | frozen; 6h | 1; #52 | live |
| 006 | 45 | Frozen Loaf Slices | Bakery | ৳45.50 | 12/12 | 1 | C | frozen; 8h | 1; #53 | live |
| 007 | 46 | Refrigerated Citrus Bundle | Fruit & vegetables | ৳60.00 | 1/1 | 1 | D | refrigerated; 12h | 1; #54 | live |
| 008 | 47 | Frozen Chicken Pilaf | Cooked meals | ৳120.25 | 2/2 | 2 | D | frozen; 4h | 1; #55 | live |
| 009 | 48 | Sealed Oat Pack | Packaged | ৳85.75 | 3/3 | 1 | D | room_temp; 24h | 1; #56 | live |
| 010 | 49 | Dry Snack Assortment | Other | ৳30.00 | 5/5 | 1 | E | room_temp; 8h | 1; #57 | live |
| 011 | 50 | Frozen Bun Assortment | Bakery | ৳75.50 | 8/8 | 2 | E | frozen; 8h | 1; #58 | live |
| 012 | 51 | Whole Root Vegetable Bag | Fruit & vegetables | ৳110.00 | 12/12 | 1 | E | room_temp; 24h | 1; #59 | live |

Actual category enum distribution: **bakery 3; cooked 2; fruit_vegetable 3; packaged 2; other 2**. Free prices are genuinely null; paid prices are positive BDT decimal strings. No discount or original-price history was invented.

### Server-derived pickup schedule

The authoritative server Date during planning was **21 Nov 2026, 08:37:15 AM Asia/Dhaka** / 02:37:15 UTC. The five-day schedule was derived from that server date, starting the following day; no expired hardcoded pickup date was reused.

- **A:** 22 Nov 2026, 09:00 AM–11:00 AM (Asia/Dhaka); 2 posts.
- **B:** 23 Nov 2026, 02:00 PM–05:00 PM (Asia/Dhaka); 2 posts.
- **C:** 24 Nov 2026, 06:00 PM–08:00 PM (Asia/Dhaka); 2 posts.
- **D:** 25 Nov 2026, 10:00 AM–12:00 PM (Asia/Dhaka); 3 posts.
- **E:** 26 Nov 2026, 05:00 PM–08:00 PM (Asia/Dhaka); 3 posts.

This is the requested **2/2/2/3/3** distribution, with shared morning/afternoon/evening windows of two or three hours. All starts were still future at publication and final checks. Eligibility ends at the listed pickup end under existing application rules; state/visibility can naturally change afterwards. First group ends **22 Nov, 11:00 AM Dhaka**; last group ends **26 Nov, 08:00 PM Dhaka**. No clock, expiry job or old post lifecycle was modified.

### Food declarations and images

Ingredients/allergens differ across the actual food types: wheat/milk/sesame bakery, rice/vegetables/chicken/spices, whole produce, sealed dry lentils/oats and dry/frozen snacks. Storage uses backend-supported frozen/refrigerated/room_temp values. Consume-within durations are 4/6/8/12/24 hours, as listed. Both cooked examples are explicitly **frozen** and carry the synthetic prepared-at value **21 Nov 2026, 08:17:15 AM Dhaka**; they do not represent ordinary meals left at room temperature for several days. Later Bakery examples are frozen; dry Packaged/Other and whole produce scenarios use their declared storage. Existing backend checks were retained. These are illustrative software-test declarations, not a safety assessment or real food stock. No unsupported expiry inference or explicit consume-by deadline was fabricated.

**15 new images** were uploaded using the application's normal endpoint and existing local [food assets](../../frontend/public/food/). No external image was downloaded. Posts #40–42 each have two images; the second uploaded image was explicitly selected first in persisted image order, with covers #46/#48/#50. Remaining posts have one image each. All 15 public image URLs returned nonempty image responses.

## Guest API / multi-Seller / cross-city verification

All public verification requests explicitly omitted credentials:

| Check | Actual result |
| --- | --- |
| Exact batch search | 12 eligible Live posts, all Seller #31 |
| Category filters | 3 / 2 / 3 / 2 / 2 as required |
| Free / Sell filters | 5 / 7 |
| Chattogram + batch | 12 correct Seller #31 rows |
| Dhaka + new batch | 0 rows; Seller #31 excluded |
| Lowest-price sort | Monotonic across all 12, including Free/null and decimal prices |
| Pickup-ending sort | Monotonic across all 12 with shared windows |
| Public Food Details | All 12 match the correct Shop, location and current available quantity |
| Images | 15/15 load as nonempty images |
| Seller #31 Public Shop / batch listings | Correct configured Shop; all 12 batch rows |
| Seller #28 Public Shop / new batch | 0 new-batch rows |
| Existing Dhaka A batch in the same verification interval | 25 eligible Live posts |
| Private Seller #28 post read using Seller #31 | GET /seller/posts/12 returns 404; no cross-Seller write attempted |

Thus actual distinct-city inclusion/exclusion was verified while **both datasets were simultaneously eligible**: Dhaka Seller #28 had 25 A-batch listings and Chattogram Seller #31 had 12 B-batch listings. This is **Guest API Verified**, not Owner end-to-end acceptance. No new Consumer account or reservation was needed.

## Actual Browser UI verification

These results came from actual rendered pages and real UI actions, not API-only assertions:

- Seller Food Management rendered **12 matching posts**: page 1 showed ten batch cards, and clicking **Next** showed the final two, both Live.
- Discover with the batch search and Chattogram URL rendered **12 food listings**, Free labels and decimal prices.
- Clicking **Bakery** showed three batch cards; choosing **Lowest price** rendered **Free, ৳45.50, ৳75.50** in that order.
- Resetting All, entering exact suffix 008 and submitting Search produced the single Frozen Chicken Pilaf record.
- Clicking that actual Food Details link opened #47 with the correct full title, **৳120.25**, Shop name and Chattogram information.
- Clicking the Shop link /shops/47 resolved to **Synthetic Kacchi Bhai**, with all 12 batch titles rendered.

The browser was in the already authenticated Seller session for UI checks; the independent public API checks omitted credentials. Physical phone/tablet/desktop visual acceptance, other category/type/dropdown combinations and pickup-sort UI clicks remain Owner Manual Pending. No claim is made that all possible UI scenarios were exercised.

## Preservation comparison

Private before/after SQL snapshots were parsed, including mysqldump's explicit column-list form for generated-column tables. All original rows were compared by identity, without exposing their values:

| Source | Before | After | Added | Original rows changed/removed |
| --- | --- | --- | --- | --- |
| Posts | 39 | 51 | 12, IDs 40–51 only | 0 / 0 |
| Post images | 44 | 59 | 15, all linked to new batch | 0 / 0 |
| Post edit logs | 258 | 300 | 42 append-only rows for new batch | 0 / 0 |
| Notifications | 121 | 121 | 0 | 0 / 0 |
| Claims | 15 | 15 | 0 | 0 / 0 |
| Claim events | 33 | 33 | 0 | 0 / 0 |
| Users | 29 | 29 | 0 | 0 / 0 |
| Seller profiles | 9 | 9 | 0 | 0 / 0 |
| Private KYC documents | 9 | 9 | 0 | 0 / 0 |
| Admin audit logs | 30 | 30 | 0 | 0 / 0 |
| Reports | 5 | 5 | 0 | 0 / 0 |
| Reviews | 2 | 2 | 0 | 0 / 0 |

Email verification/recovery tokens, suspension history and the migration row also remained identical. Session comparison accepted only a valid same-user rotation chain: **two successor rows, one changed existing row, zero removed rows**. No credential reset, unrelated session change or key rotation occurred.

The previous **28 Seller #28 posts (12–39)** and all their business fields/statuses/images were identical across this population interval. No extension, republication or old-record edit occurred. At public verification, 25 remained eligible and three remained Draft. Native lastbite was untouched. No reservation, cancellation, no-show, pickup, inventory consumption, review, report, moderation, payment, external email or public deployment was triggered.

## Final scope and owner testing checklist

Only this report was updated in the source tree. Final Git: **148 existing status entries, zero staged**, unchanged branch/HEAD; no application code/UI change, commit or push. No software test/build/deploy run is represented as newly required for this data-only task. Actual backend/Guest API/browser dataset checks above are the executed verification.

- **Backend Verified:** 12 exact records, real Live statuses, approval/ownership, fields, future schedule, 15 images/covers, preserved original data.
- **Guest API Verified:** categories, search, Free/Sell, ordering, details, Shop isolation and simultaneous distinct-city filtering.
- **Browser UI Verified:** the explicit management/discovery/filter/search/detail/Shop actions listed above.
- **Owner Manual Pending:** real-device appearance and comprehensive city/category/type/sort interactions; reservations/limits/atomic inventory, Seller orders, OTP/QR, explicit handover, reviews/reports and Admin moderation. Those state-changing scenarios were intentionally not executed during population.
- **Blocked:** none remaining. The original missing-location blocker was resolved by the owner before the preservation baseline and population.
- **Failures/recovery:** the rejected 400 mapping attempt, safe 401 refresh/resume and initial pagination expectation are documented above; no unresolved creation/publication failure or duplicate remains.

Open [Chattogram batch discovery](https://localhost:3443/?search=LB-TEST-FOOD-SELLER02-20261121-B&city=Chattogram), [Seller #31 Public Shop](https://localhost:3443/shops/seller/31), or [Seller Food Management](https://localhost:3443/seller/posts).

**This prepares manual testing; it does not grant Owner Acceptance or complete the overall Phase 8 audit.**

Final read-only handoff check: **21 Nov 2026, 08:47:38 AM Dhaka** independently confirmed Seller #31's **5 Free Live + 7 Sell Live**, category counts **3/2/3/2/2**, total staging posts **51**, migration **23 clean**. Final source/private-value scan covered **349 eligible files**, found **zero matches against 14 known private credential values**, no private-path/runtime-hostname matches and **zero Gitleaks findings**; protected baseline hashes and 43 baseline migration entries remained unchanged.
