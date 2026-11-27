# Phase 8 — Synthetic food manual-test dataset

Status: **Created / Backend Verified / Guest API Verified**. This report prepares data; it does not claim Owner Manual Acceptance or a UI redesign.

## Environment, identity and safe authentication

- Target: protected local staging **https://localhost:3443**, database **lastbite_staging** only; internal Compose network and Mailpit destination checked before writing.
- Existing Seller **#28**, email `manual8b-seller**@example.test` (masked). Role Seller, active, email verified and KYC approved were confirmed by read-only staging checks and the real authenticated application session.
- The owner signed in through the local browser. The password was not requested in chat, read, printed, captured, stored in scripts/reports or copied into source. Existing authentication, CSRF, email verification and KYC were not bypassed. No new account was created.
- Shop identity/location remained unchanged: **shop-01, Rupnagar, Dhaka**; each post captured the existing Shop pickup address automatically.
- Initial server time: **21 Nov 2026, 04:51:21 AM Asia/Dhaka** (20 Nov 2026, 22:51:21 UTC). All publication pickup starts were future relative to server Date headers and verified by the backend.
- Initial total posts: **11**, of which this Seller owned **10**. Existing titles starting with LB-TEST-FOOD: **0**. No prior partial batch was found.
- Unique batch: **LB-TEST-FOOD-20261121-A**, numbered **001–028**. Every title ends with **[SYNTHETIC]**, and descriptions explicitly state no real food/purchase and no independent safety certification.

## Workflow and bounded/idempotent execution

The existing Photos-first frontend creates a draft before a food title is entered. For a bounded bulk run with safe title-based resumption, the allowed existing authenticated Seller APIs were used in the owner's browser session:

1. Verify the exact authenticated Seller and approval before each batch.
2. Search the exact unique title before creation; stop on duplicates or unexpected state.
3. Create a fully named draft with the existing POST /seller/posts.
4. Upload real local assets through the existing multipart image endpoint with the current optimistic version.
5. Persist image order and publish/save through existing PUT /seller/posts/:id, retaining normal backend validation.
6. Re-read each stored record and compare status, ownership, title, price, quantities, future pickup window and image count/order.

Seven batches of four records were executed. A 3.5-second pacing interval per record, plus normal request time, respected the existing 20-create/minute and image/save limits; no rate limit was disabled or Redis namespace reset. No unexpected server error, ambiguous create result or unsafe mutation retry occurred.

The first five posts received two distinct images each, and their second uploaded image was persisted as cover. The remaining 23 received one image each: **33 new uploaded images**, with **30 on Live posts and 3 on Drafts**. Sources were the application's existing local assets in [public/food](../../frontend/public/food/): bread, croissant, rice, roll, fruit, vegetables, pantry and snack JPEGs. No external image was downloaded. These are illustrative local test assets, not photos of actual offered stock.

Two declarations on this newly created batch only were corrected through the same authorized versioned API before final verification: the Frozen Snack Mix (#31) and future Draft cooked sample (#38) now declare frozen storage. Their statuses remained unchanged. No pre-existing record was edited.

## Exact dataset

**28 new posts: 25 Live + 3 saved Drafts.** Among Live posts: **10 Free + 15 Sell**. Each supported category has five simultaneously Live posts; Drafts add one Bakery, one Cooked meals and one Fruit & vegetables entry.

Actual category enum mapping: Bakery = bakery; Cooked meals = cooked; Fruit & vegetables = fruit_vegetable; Packaged = packaged; Other = other.

For compactness, the title column omits the common batch prefix and terminal [SYNTHETIC] marker. The exact stored title is:
`LB-TEST-FOOD-20261121-A-NNN | <Title> [SYNTHETIC]`.
Quantities are total/current available whole portions. Every row remains owned by Seller #28.

| No. | Post ID | Title | Category | Price / portion | Total / available | Max / Consumer | Pickup | Actual status | Images / cover | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 001 | 12 | Bread Roll Pair | Bakery | Free | 1 / 1 | 1 | A | live | 2; cover #13 | Guest verified |
| 002 | 13 | Vegetable Rice Portions | Cooked meals | Free | 2 / 2 | 2 | A | live | 2; cover #15 | Guest verified |
| 003 | 14 | Mixed Produce Pack | Fruit & vegetables | Free | 3 / 3 | 1 | A | live | 2; cover #17 | Guest verified |
| 004 | 15 | Pantry Rice Pack | Packaged | Free | 5 / 5 | 1 | A | live | 2; cover #19 | Guest verified |
| 005 | 16 | Vegetable Snack Box | Other | Free | 8 / 8 | 2 | A | live | 2; cover #21 | Guest verified |
| 006 | 17 | Butter Croissant Box | Bakery | Free | 12 / 12 | 1 | B | live | 1; cover #22 | Guest verified |
| 007 | 18 | Chicken Rice Bowl | Cooked meals | Free | 1 / 1 | 1 | B | live | 1; cover #23 | Guest verified |
| 008 | 19 | Seasonal Fruit Portions | Fruit & vegetables | Free | 2 / 2 | 2 | B | live | 1; cover #24 | Guest verified |
| 009 | 20 | Lentil Pantry Portions | Packaged | Free | 3 / 3 | 1 | B | live | 1; cover #25 | Guest verified |
| 010 | 21 | Surprise Snack Bag | Other | Free | 5 / 5 | 1 | B | live | 1; cover #26 | Guest verified |
| 011 | 22 | Sesame Loaf Slices | Bakery | ৳25.00 | 8 / 8 | 2 | C | live | 1; cover #27 | Guest verified |
| 012 | 23 | Lentil Khichuri Box | Cooked meals | ৳40.50 | 12 / 12 | 1 | C | live | 1; cover #28 | Guest verified |
| 013 | 24 | Garden Vegetable Bag | Fruit & vegetables | ৳65.75 | 1 / 1 | 1 | C | live | 1; cover #29 | Guest verified |
| 014 | 25 | Dry Pasta Pack | Packaged | ৳80.00 | 2 / 2 | 2 | C | live | 1; cover #30 | Guest verified |
| 015 | 26 | Savoury Roll Pair | Other | ৳120.25 | 3 / 3 | 1 | C | live | 1; cover #31 | Guest verified |
| 016 | 27 | Tea Biscuit Pack | Bakery | ৳150.00 | 5 / 5 | 1 | D | live | 1; cover #32 | Guest verified |
| 017 | 28 | Frozen Vegetable Rice | Cooked meals | ৳199.50 | 8 / 8 | 2 | D | live | 1; cover #33 | Guest verified |
| 018 | 29 | Citrus Fruit Box | Fruit & vegetables | ৳220.00 | 12 / 12 | 1 | D | live | 1; cover #34 | Guest verified |
| 019 | 30 | Oat Breakfast Pack | Packaged | ৳35.00 | 1 / 1 | 1 | D | live | 1; cover #35 | Guest verified |
| 020 | 31 | Frozen Snack Mix | Other | ৳55.25 | 2 / 2 | 2 | D | live | 1; cover #36 | Guest verified |
| 021 | 32 | Soft Bun Assortment | Bakery | ৳75.50 | 3 / 3 | 1 | E | live | 1; cover #37 | Guest verified |
| 022 | 33 | Frozen Chicken Pilaf | Cooked meals | ৳95.00 | 5 / 5 | 1 | E | live | 1; cover #38 | Guest verified |
| 023 | 34 | Root Vegetable Bundle | Fruit & vegetables | ৳110.00 | 8 / 8 | 2 | E | live | 1; cover #39 | Guest verified |
| 024 | 35 | Sealed Biscuit Bundle | Packaged | ৳135.75 | 12 / 12 | 1 | E | live | 1; cover #40 | Guest verified |
| 025 | 36 | Mixed Dry Snack Box | Other | ৳180.00 | 1 / 1 | 1 | E | live | 1; cover #41 | Guest verified |
| 026 | 37 | Draft Bread Roll Pair | Bakery | Free | 2 / 2 | 2 | F | draft | 1; cover #42 | Public 404; owner verified |
| 027 | 38 | Draft Vegetable Rice Portions | Cooked meals | ৳89.50 | 3 / 3 | 1 | G | draft | 1; cover #43 | Public 404; owner verified |
| 028 | 39 | Draft Mixed Produce Pack | Fruit & vegetables | ৳45.00 | 5 / 5 | 1 | H | draft | 1; cover #44 | Public 404; owner verified |

### Pickup windows

- **A:** 21 Nov 2026, 09:00 AM–11:00 AM (Asia/Dhaka).
- **B:** 21 Nov 2026, 02:00 PM–04:00 PM (Asia/Dhaka).
- **C:** 21 Nov 2026, 06:00 PM–08:00 PM (Asia/Dhaka).
- **D:** 22 Nov 2026, 09:00 AM–12:00 PM (Asia/Dhaka).
- **E:** 23 Nov 2026, 05:00 PM–07:00 PM (Asia/Dhaka).
- **F:** 22 Nov 2026, 03:00 PM–05:00 PM (Asia/Dhaka).
- **G:** 23 Nov 2026, 08:00 AM–10:00 AM (Asia/Dhaka).
- **H:** 24 Nov 2026, 02:00 PM–05:00 PM (Asia/Dhaka).

These are same-date windows of two or three hours. Cross-date windows were deliberately not needed. Multiple listings share each window. Status/availability are point-in-time facts and will naturally follow the existing lifecycle after pickup end; no clock or expiry rule was changed to keep posts artificially Live.

### Food declarations

All records have illustrative ingredients, allergen arrays, storage and consume-within hours. Storage spans room temperature, refrigerated and frozen. Category durations: Bakery 8h, Cooked meals 4h, Fruit & vegetables 12h, Packaged 24h, Other 6h. Cooked records include the required genuine-formatted synthetic prepared-at declaration, **21 Nov 2026, 04:35 AM Dhaka**; later-day cooked samples use frozen storage. These are test declarations, not food-safety advice or independent certification. No historical discount/original price was invented; Free uses actual null-price semantics and Sell uses positive two-decimal BDT strings. No explicit consume-by deadline was fabricated from duration.

## Consumer/Guest verification

Verified with credentials omitted on public requests, without creating a Consumer account:

- Guest authentication check returns 401, while public batch discovery returns exactly **25 Live posts**, owned by Seller #28.
- Each category filter returns exactly **5** batch posts.
- **10 Free** posts have null unit price; **15 Sell** posts retain the specified BDT decimal values.
- Lowest-price results are monotonically ordered; pickup-ending results are monotonically ordered, with multiple comparable items and shared windows.
- Specific search for suffix 012 returns only #23 with **৳40.50**.
- All **25 public Food Details endpoints** opened and matched stored quantity/identity.
- All **30 Live image URLs** returned nonempty image responses; all **3 Draft images** were separately fetched through the authorized owner workflow.
- Public detail requests for Draft IDs **37, 38, 39** returned **404**; they are visible through the authorized Seller API, not public discovery.
- The public Seller Shop endpoint is available, and the batch-scoped Seller listings query returns all **25** eligible new posts.
- Actual Discover HTML/UI shows the batch count, Free labels, quantity indicators and BDT decimals. Direct Bakery + lowest-price URL renders **Free, Free, ৳25.00, ৳75.50, ৳150.00**.
- Actual Food Details UI for #23 displays its full synthetic title, 40.50 price and 12 portions. Its existing Shop link uses /shops/23; after asynchronous resolution, that legacy link correctly renders shop-01 and batch listings. The canonical /shops/seller/28 page also renders the Shop and eligible listings.

The browser's public-view tab remained hidden according to document.visibilityState. Three pointer-based Bakery filter attempts timed out waiting for element stability; no mutation was retried as a result. Direct URL rendering and Guest API results were verified instead. **Owner physical category/sort clicks remain manual acceptance work**; no frontend code was changed to overcome the automation limitation. Public UI inspection used the existing Seller browser session; the explicitly unauthenticated Guest checks used credentials: omit. No separate Consumer login was provided or needed.

## Preservation results

Private before/after snapshots were compared without printing private rows or credentials:

| Source | Before | After | Authorized additions | Existing rows changed / removed |
| --- | --- | --- | --- | --- |
| Posts | 11 | 39 | 28 batch posts (#12–39) | 0 / 0 |
| Post images | 11 | 44 | 33, all linked to new batch IDs | 0 / 0 |
| Post edit logs | 165 | 258 | 93 append-only rows, all linked to new batch IDs | 0 / 0 |
| Notifications | 118 | 118 | 0 | 0 / 0 |
| Reservations / Claims | 15 | 15 | 0 | 0 / 0 |
| Claim events | 33 | 33 | 0 | 0 / 0 |
| Users | 28 | 28 | 0 | 0 / 0 |
| Seller profiles | 8 | 8 | 0 | 0 / 0 |
| Private KYC documents | 8 | 8 | 0 | 0 / 0 |
| Admin audit logs | 28 | 28 | 0 | 0 / 0 |
| Reports | 5 | 5 | 0 | 0 / 0 |
| Reviews | 2 | 2 | 0 | 0 / 0 |

Schema migration row, email verification/recovery tokens and suspension history also remained identical. Existing session tokens were not reset: one existing session underwent a valid same-user successor rotation; no session rows were removed and no unrelated credential change was allowed by the comparison.

No native lastbite database was targeted. No database reset, direct SQL INSERT/UPDATE, record cleanup, Redis flush, volume deletion, key rotation, KYC/account change, public deployment, real Gmail, payment, reservation, report, review or collection action was performed. Existing MySQL/Redis/Mailpit services were not rebuilt/restarted. Notification count remained unchanged, so this population sent no new customer notification records.

Application source and approved UI were not modified. Baseline Git had 146 status entries and zero staged files. This report is the only new source-tree file for this task; existing changes remain uncommitted, with no reset/revert/clean/commit/push.

## Enabled owner test scenarios and limits

- Discover/search/category filtering over 25 eligible records, pagination, lowest-price and pickup sorting.
- Free vs Sell rendering, BDT decimal prices, quantities 1/2/3/5/8/12 and per-Consumer limits 1/2.
- Food Details, ingredients/allergens, multiple storage methods, consume-within declarations, pickup day/time formatting.
- Seller listing filters, three complete saved Drafts, later draft editing/publication, two-image cover order on five records.
- Public Shop discovery and image loading.
- Owner may separately exercise reservations/limits/stock, cancellation, OTP/QR and handover using this data; **none of those state-changing scenarios was executed by population**.
- This is a **single-city, single-Shop dataset**. Multi-city acceptance requires another separately approved synthetic Seller with a different genuine location. No multi-city acceptance is claimed.
- Physical UI clicks, real-device visual acceptance, food-safety certification and the whole Phase 8 audit remain outside this data-population completion.

## Open the dataset

- [Batch discovery](https://localhost:3443/?search=LB-TEST-FOOD-20261121-A)
- [Bakery, lowest price](https://localhost:3443/?search=LB-TEST-FOOD-20261121-A&category=bakery&sort=price)
- [Existing public Seller Shop](https://localhost:3443/shops/seller/28)
- [Seller Food Posts](https://localhost:3443/seller/posts) — sign in as the authorized existing Seller to inspect all 28, including Drafts.

**Creation blockers: none. Publication failures: none. Duplicates: none. Owner Manual Acceptance: pending.**

## Resume/handoff verification

On resuming, no new post was created. The read-only backend check at **21 Nov 2026, 07:54:32 AM Dhaka** still confirmed exactly **28 batch posts: 25 Live, 3 Draft, 10 Free Live and 15 Sell Live**. Migration remains **23, clean**. The private preservation parser was extended to recognize mysqldump's explicit column-list form for generated-column tables; all **5 report rows** in the original before/after snapshots were then explicitly confirmed identical. No report row was modified. Final Git status: **147 entries (146 baseline plus this report), zero staged**; no application source changes, commit or push.
