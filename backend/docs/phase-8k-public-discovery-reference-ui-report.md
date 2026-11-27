# Phase 8K — Public Discovery reference UI

Date: 2026-11-19. Scope: original R2–R6, not the later minimal variants. Discover Food is the Homepage; R1 and a separate promotional landing page were deliberately not implemented.

## Status and repository baseline

Implementation: **Implemented**. Automated verification and final capture results are recorded below. Each screen remains **Owner Visual Pending** and **Owner Manual Pending**. Owner Manual Batch 16E cross-city acceptance is still pending; synthetic tests do not replace it. No Owner Acceptance or production-readiness claim is made.

Repository: `D:/LastBite/lastbite`, branch `main`, HEAD `50446bebc9bd40bcd8b0e7144290830b51a0741e`. Starting working tree: 120 status entries, zero staged. Existing Phase 8A–J modifications were retained. No commit, push, reset, clean, key rotation, database reset, Redis flush, volume deletion, public deployment, Cloudflare activation, Gmail SMTP, paid dependency or ML work was performed.

The Phase 8B–J reports, existing routes, public eligibility/query contracts, Saved Food storage, public reviews and supplied original references were inspected. Baseline source hashes are retained locally in `../../../tmp/phase8k-baseline/hashes.json`. Comparing them identifies only intended discovery/shared integration changes; approved Food Details, reservation, Seller, Account, Notifications, Admin and private KYC implementations remain intact.

## Independent reference implementation

| Reference | Implemented behavior | Visual comparison and intentional differences | Acceptance |
|---|---|---|---|
| R2 — Homepage | `/`, `/browse` and `/explore` share one Discover implementation, explicit search, supported categories, locations, cards, server totals and pagination. | Cream/amber/charcoal, search above three-column desktop grid, small pickup sidebar and shared Header. No unsupported impact counters. Existing brand and navigation are preserved; full Dhaka pickup dates make cards taller than illustrative samples. | Implemented; Owner Visual Pending; Owner Manual Pending |
| R3 — Advanced Filters | Desktop left panel; mobile scrollable dialog; URL-backed City/Area, category, Free/Sell, maximum price, pickup interval, storage, consume-within and sorting. | Independent desktop/mobile/dark capture. Actual supported single-value selectors replace unsupported screenshot controls. Two-city filtered screenshot intentionally contains one matching result rather than six fake results. No distance/dietary certification. | Implemented; Owner Visual Pending; Owner Manual Pending |
| R4 — Saved Food | Existing browser-local IDs, availability summaries, All/Available/Soon/Unavailable, sorting, pagination, unsave and Food Details links. | Six-item fixture, two ending soon, three-column desktop plus useful side panel. Visible browser-local disclosure and refresh replace imaginary notification subscriptions. No contradictory full-page empty state. | Implemented; Owner Visual Pending; Owner Manual Pending |
| R5 — Public Shop | Safe authorized profile, hero, section navigation, seller-scoped current inventory, real review summary/list/pagination, existing report action. | Four-column desktop inventory and About/Reviews below it. No invented bio, followers, response speed, rescued totals, Follow/Save Shop or rating histogram. Actual record count determines page height. | Implemented; Owner Visual Pending; Owner Manual Pending |
| R6 — Empty/unavailable | Integrated query/location empty states with Browse All, Change Location, Clear Filters; separate API error/retry/loading; saved sold-out/ended/missing/error states. | Shared discovery controls remain visible. Centered package illustration. Historical hidden/moderated cards intentionally omitted because public policy does not expose them. | Implemented; Owner Visual Pending; Owner Manual Pending |

No How-it-works content section or promotional Homepage was added. Header links to existing approved interfaces remain usable. LB-BUG-037 canonical Notifications navigation is preserved and covered by both full browser and staging regression.

## Search, SSR and filtering

`discovery-query.ts` defines supported public query fields. Search text stays local until Search/Enter; applying filters or changing submitted search resets pagination. Native history plus a subscribed event keeps results, active chips and Header location synchronized; reload and back/forward restore URL state. Advanced form drafts do not issue searches until Apply. Clear filters preserves independent search; Browse All clears it too. Clearing City also clears dependent Area.

City/Area come from the existing eligible `/posts/locations` contract. No Dhaka-only list is embedded. Supported categories remain `bakery`, `cooked`, `fruit_vegetable`, `packaged`, `other`. Storage values are the existing `room_temp`, `refrigerated`, `hot_held`, `frozen`; Chilled is a presentation label. Optional `consume_within` accepts integers 1–65535, matching the existing declaration field; UI offers common intervals. Maximum BDT price remains a decimal string. Pickup values use the existing UTC conversion and Asia/Dhaka 12-hour/cross-date display. Existing eligibility/cutoff rules were not altered.

Filtering occurs in parameterized repository SQL before total/count and bounded pagination, not in a loaded frontend page. New storage/consume fields also participate in the existing serialized public-cache key. Existing content-stamped invalidation is unchanged. Unsupported nearest-distance, Halal/Vegan/Vegetarian/allergen-free certification and discount filters are omitted.

Public route SSR forwards only canonical supported public query fields. The same query seeds client state to avoid hydration drift. Public SSR does not forward account cookies, Authorization or caller-supplied hosts; existing no-store/timeouts and client revalidation remain. Query seed data is restricted to discovery routes. SEO metadata and guest access remain intact.

## Saved Food and privacy

Existing `lastbite-demo-v1` browser storage is preserved; no server favorites model was invented. It is shared by accounts using the same browser and does not sync across devices; the UI explicitly says so. Every deduplicated saved ID is checked against the authorized public post endpoint, with at most four concurrent requests, independent of the current discovery page. Refresh, focus and a 30-second interval recheck availability. Unmount stops enqueueing more requests.

404/missing/invalid IDs show a generic unavailable placeholder without cached private title, description or images. Transport/503 failures show a separate could-not-check state and retry, not sold-out or no-results. Publicly returned `sold_out` and `closed` states remain distinct. Ending-soon is based on the actual returned pickup end, within two hours of the last completed check. Async completion records the clock; render does not call impure `Date.now()`.

No quick-reserve, restock subscriptions or account-private data is introduced. All reservation actions continue through approved Food Details. Shared FoodCard save behavior is reused.

## Public Shop backend boundary

New `GET /api/v1/sellers/:id/shop` returns an explicit six-field DTO: seller ID, shop name, public pickup address, city, area, verified. Only active, email-verified, approved sellers qualify. Invalid IDs are rejected, unavailable sellers return the existing missing response, and database errors remain errors rather than false empty results. Response is no-store. Parameterized queries are retained.

No KYC documents, applicant identity, phone/email, internal notes, credentials or reporter identity enter this projection. Existing public listings are filtered by `seller_id` and existing eligibility. An authoritative `seller_verified` field is set only after those checks; the UI never assumes all arbitrary fixture data is verified. Canonical links use `/shops/seller/:sellerID`; existing `/shops/:postID` links still resolve through an eligible public post. Reviews reuse existing visible-review ownership, hidden exclusion, average and pagination rules. No new review/claim mutation endpoint or migration was added.

## Changed files

Frontend implementation:

- [browse.tsx](../../frontend/src/components/browse.tsx), [public-marketplace.tsx](../../frontend/src/components/public-marketplace.tsx), [discovery-location.tsx](../../frontend/src/components/discovery-location.tsx).
- [lastbite.tsx](../../frontend/src/components/lastbite.tsx), [ui.tsx](../../frontend/src/components/ui.tsx), [globals.css](../../frontend/src/app/globals.css).
- [discovery-query.ts](../../frontend/src/lib/discovery-query.ts), [public-server.ts](../../frontend/src/lib/public-server.ts), [market.tsx](../../frontend/src/lib/market.tsx), [demo.tsx](../../frontend/src/lib/demo.tsx).
- [root route](../../frontend/src/app/page.tsx), [localized/catch-all route](../../frontend/src/app/[locale]/[[...path]]/page.tsx).

Backend:

- [model](../internal/model/market.go), [handler](../internal/handler/market.go), [repository](../internal/repository/market.go), [post service](../internal/service/posts.go), [router](../internal/router/router.go).
- [public Shop handler](../internal/handler/public_shop.go), [public Shop service](../internal/service/public_shop.go).

Tests:

- [Phase 8K browser tests](../../frontend/tests/phase8k.spec.ts), [backend integration](../tests/integration/phase8k_discovery_test.go).
- [discovery audit](../../frontend/tests/discovery-audit.spec.ts), [Phase 8B](../../frontend/tests/phase8b.spec.ts), [frontend](../../frontend/tests/frontend.spec.ts), [hydration](../../frontend/tests/hydration.spec.ts): selectors/actions updated to current controls; original behavior/security assertions retained.
- [Phase 8E](../../frontend/tests/phase8e.spec.ts): loading fixture now waits for explicit release after the loading assertion instead of racing a 300ms timer. Approved reservation implementation was not edited.

Shared FoodCard adds an optional real-post branch; legacy rendering remains. Price formatter accepts exact decimal strings without changing existing numeric semantics. Styling is scoped to public marketplace classes. No schema changes.

## Executed verification and failures corrected

| Check | Actual result |
|---|---|
| Full Go tests, final JSON log | 180 passing test/subtest events, 0 failed, 0 skipped; integration package 213.566s |
| Target new backend test | Passed, 3.708s |
| `go vet ./...` | Exit 0 |
| TypeScript `--noEmit` | Exit 0 |
| Full ESLint | Exit 0 |
| Production Docker frontend/backend build | Passed; guarded local staging refresh |
| Full isolated Playwright | 109/109 passed, 7.3 minutes |
| Trusted local HTTPS security smoke | 10/10 passed |
| Full HTTPS staging reference regression | 93/93 passed, 3.0 minutes; trusted local CA, TLS verification enabled |

The full suite includes SSR private-cookie isolation, hydration, public cache/query behavior, auth/role/CSRF, claims/stock/snapshots/credentials, Seller, Admin/KYC/moderation and LB-BUG-037 coverage. State-changing backend/browser tests use the existing isolated test database/API and namespace, not owner staging records. Dhaka/Mirpur and Chattogram/Agrabad fixtures verify composed server filters, totals and privacy without changing owner locations.

Failures were investigated rather than hidden:

- Initial new Go test incorrectly used `chilled`; corrected the fixture/frontend to the real `refrigerated` enum. Schema was not changed.
- Filter tests now use exact named combobox roles; label matching had included option text. Existing filter assertions remain.
- Initial full browser run: 107 passed, two failed. Multiple valid Food Details links required the exact title-link selector; the existing 44px mobile navigation assertion exposed a real 34px target, fixed in scoped CSS. Final full run passed 109.
- A focused SSR run lacked the exact isolated MySQL container environment guard. The guard was retained; the full isolated suite supplied it and passed.
- Initial HTTPS staging: 91 passed, two failed. Loading-state test raced a 300ms fixture; explicit response gating retains and strengthens the assertion. Node's API request client needed the existing local CA via `NODE_EXTRA_CA_CERTS`; TLS verification was never disabled. Both follow-up tests passed (2/2).
- Independent visual review corrected narrow inherited photo aspect ratio, expanded-grid row gaps, Saved ending-soon photographs incorrectly styled as ended, empty-illustration alignment, and mobile Shop image overflow. Screenshot helper decodes lazy card images before capture.
- Dark review also found inherited white save-button pseudo-background obscuring an unsaved heart; public-only pseudo-background now follows the theme. This final CSS change receives a further guarded build and nine-test capture run, recorded below.
- One post-build command initially resolved the Playwright CLI relative to the refresh helper's changed working directory and did not launch tests. The command now uses the absolute CLI path; the completed 93-test run above is the actual result.

## Screenshot evidence and accessibility

Actual running HTTPS frontend screenshots use intercepted isolated synthetic API fixtures, not fabricated production records or static mockup pages. Original references are compared locally at 1024px width. Each screen has separate desktop, dark and 390px mobile captures; 320px portrait and 844px landscape geometry assertions check horizontal reflow. Existing keyboard/dialog/touch/reduced-motion and 200% text-reflow regression is preserved. Physical-device acceptance and actual browser 200% zoom still need owner verification.

| Screen | Independent side-by-side evidence |
|---|---|
| R2 | [Homepage comparison](../../../tmp/phase8k-production-visual/R2-homepage-comparison.png) |
| R3 | [Filters comparison](../../../tmp/phase8k-production-visual/R3-filters-comparison.png) |
| R4 | [Saved comparison](../../../tmp/phase8k-production-visual/R4-saved-comparison.png) |
| R5 | [Shop comparison](../../../tmp/phase8k-production-visual/R5-shop-comparison.png) |
| R6 | [Empty comparison](../../../tmp/phase8k-production-visual/R6-empty-comparison.png) |

These are implementation comparisons, not pixel-identical or owner-approved claims. Real metadata, supported category/control choices, existing Header brand, fuller dates and omitted illustrative capabilities are intentional differences. Separate Owner Visual Approval is required for all five.

## Protected staging and security observation

Guarded local refresh builds/replaces only backend/frontend. Existing MySQL, Redis and Mailpit container IDs are preserved. Schema checker confirms `lastbite_staging`, migration 23, `Dirty=false`, `Verified=true`. Account counts/IDs, seller approval and private document metadata, drafts/status/version are compared before/after. Additional exact dump hashes preserve claims, claim events, post edits, Admin audit, reports, reviews, posts and images. Native `lastbite` is untouched; no migration ran. Existing signing/security keys are reused.

Local frontend remains `https://localhost:3443`; Mailpit remains `http://127.0.0.1:18025`. No public edge was activated. HTTPS smoke verifies CSP, HSTS, camera origin, privileged unauthenticated denial, hidden operations, Secure host-only SameSite Strict CSRF cookie and forged-origin rejection. Working-tree secret audit before build: 331 eligible files, 14 known credential comparisons, zero matches/private hostnames/private paths, Gitleaks clean; protected baseline keys and 43 migration files preserved. Final scan is recorded in the addendum.

Installed Next.js remains 16.4.4. `npm audit --omit=dev`: 1 Moderate, 0 High, 0 Critical. [Official advisory GHSA-mfr8-8qww-v76h](https://github.com/vercel/next.js/security/advisories/GHSA-mfr8-8qww-v76h) lists affected versions through 16.4.4 and patch 16.4.5. Current frontend source search found no `unstable_cache`/`use cache` usage. This does not remove the dependency advisory. No dependency upgrade was made; a separate minimally scoped maintenance patch/review remains pending. UI tests do not establish production readiness.

## Remaining owner retest

1. Inspect `/` and `/explore` independently against R2; search by button and Enter, clear, browse real eligible listings, save, open approved Food Details.
2. Inspect R3 desktop/mobile dialog, filter chips/back/refresh, keyboard/zoom and actual cross-city Batch 16E with legitimate owner-created eligible data.
3. Inspect R4 browser refresh/unsave/statuses; remember local saves are shared across accounts in the same browser, with no cross-device synchronization.
4. Inspect an eligible public Shop and its listings/reviews against R5; verify no private KYC/account information appears.
5. Inspect query/location empty, retry and unavailable states against R6; hidden historical inventory is intentionally absent.
6. Confirm all five light/dark/mobile visuals and LB-BUG-037 Header Notification Button. Owner Visual/Manual Acceptance remains pending.

No currently unresolved implementation blocker is asserted; pending owner acceptance and the separately scoped dependency maintenance are explicit limitations.

## Final verification addendum

Final working tree: 130 status entries (baseline 120), zero staged; HEAD unchanged. No automatic commit/push. The guarded build and 93-test staging run above include the Saved ending-soon, centered illustration and mobile Shop overflow corrections. The last dark-heart CSS correction is independently recaptured and verified below before handoff.

Final guarded production build: **Passed**. Final Phase 8K HTTPS suite: **9/9 passed, 25.9 seconds**, including the new assertion that ending-soon cards are not marked ended. Five desktop/dark/mobile screenshot sets and five side-by-side sheets were regenerated from that build. All five references were reviewed separately; mobile Shop heading no longer overlaps the image, ending-soon photos retain full contrast, empty illustration is centered, and dark unsaved hearts are readable. All remain **Owner Visual Pending**.

Final TypeScript and ESLint: **exit 0**. Final working-tree security audit: **332 eligible files, 14 known credential comparisons, zero matches, zero private paths/visitor hostnames; Gitleaks clean**. Private baseline hashes and 43 migration files are preserved. No unresolved failed automated check remains; earlier failed attempts and their corrections are documented above. Full-suite and final CSS verification counts are reported separately rather than added into a misleading unique-test total.

Task-created isolated API on 18080 and Next dev server on 3001 were stopped only after verifying their executable/command identities. Neither port remains listening; owner loopback HTTPS 3443 remains available. Test databases, Redis namespaces, media, evidence and existing services were not deleted.
