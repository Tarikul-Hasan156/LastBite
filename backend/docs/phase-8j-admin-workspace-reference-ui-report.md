# Phase 8J — Admin Workspace reference UI implementation

তারিখ: 18 November 2026। Status: **Implemented; Automated Verified; Owner Visual/Manual Pending**। Public deployment readiness দাবি করা হচ্ছে না।

## Baseline ও preservation

Branch `main`, HEAD `50446bebc9bd40bcd8b0e7144290830b51a0741e`; task শুরুর Git status111 entries,0 staged। Phase8A–H ও LB-BUG-037-এর uncommitted কাজ অক্ষুণ্ণ রাখা হয়েছে। Task baseline hashes/copies private local evidence directory-তে রাখা হয়েছে। Native/staging schema, private environment, keys বা applied migrations পরিবর্তন করা হয়নি।

ছয় owner-supplied references পৃথকভাবে review করা হয়েছে: A Dashboard, B Users & Accounts, C Seller KYC Review, D Reports & Investigation, E Review Moderation, F Posts & Audit। Reference-এর ব্যক্তিগত sample identity/document, sample customer data বা decorative metrics real database-এ seed/copy করা হয়নি।

## Screen-by-screen implementation ও deliberate differences

| Screen | Implemented behavior | Reference alignment / limitations | Acceptance |
|---|---|---|---|
| A Dashboard | Authoritative pending KYC, open reports, hidden reviews, total food posts, active Sellers এবং suspended accounts; real moderation history, pending queue, report links, existing operations snapshot | Cream/amber unified sidebar, six statistic cards, three-column operational queues। Unsupported hidden-post aggregate-এর বদলে accurately labeled total Food posts। Fake uptime, growth, payout ও kg food-saved charts নেই। Sparse actual datasets ছোট/empty queue দেখাবে। | Owner Visual Pending |
| B Users & Accounts | Server-side name/email/exact-ID search, role/status/email-verification filters, bounded pagination, selected account details, real account state/history, warning/suspend/reactivate confirmations | List/detail split, initials avatar, status badges; invented city/photos/stats নেই। Broad PII export বাদ। Filter change-এ stale selection cleared; warning-এর পর history refreshed। | Owner Visual/Manual Pending |
| C KYC | Existing private image/PDF viewer, document selection, full-size, correctly named download, required rejection reason, explicit approve/reject confirmation; actual user moderation history | Two-column application/document and moderation layout। Phase8C-এর accessible native modal retained; reference-এর dedicated full-page screen থেকে intentional difference। Sample NID, automatically checked identity checklist, unsupported Request Changes বা note-saving workflow নেই। | Owner Visual/Manual Pending |
| D Reports | Server-side report ID/reason/description search, existing status/target filters/paging, inline queue/details/actions, private target inspection, existing review/resolve/dismiss and report-bound hide workflow/history | Investigation uses responsive queue + detail/action columns। Unsupported severity/escalation/evidence attachments/assignment omitted। Long food info/edit history expandable; no public reporter identity or general hide bypass। | Owner Visual/Manual Pending |
| E Reviews | Server visibility/rating/search/sort, list/detail panels, actual rating/comment/time, existing reason-required hide action and persisted moderation history | Star icons, selected details, light/dark select contrast। Backend exposes Seller/Claim IDs rather than rich Shop/reviewer identities; those available IDs shown honestly। Unsupported Restore/Save Note omitted। Hidden-review average exclusion remains existing backend behavior। | Owner Visual/Manual Pending |
| F Posts & Audit | Existing title search + direct numeric ID, authorized post selection, persisted version/actor/time/before-after entries, actual current post preview and moderation history | Before/after cards and timeline, BDT strings and Dhaka time। No invented version/history/previous state; no unrestricted hide/unhide. Historical field labels retain original recorded semantics। | Owner Visual/Manual Pending |

## Existing capabilities reused

[Admin KYC](../../frontend/src/components/admin.tsx), [KYCPreview](../../frontend/src/components/kyc-preview.tsx), [PrivatePDF](../../frontend/src/components/private-pdf.tsx), shared [Modal](../../frontend/src/components/ui.tsx), [account/report actions](../../frontend/src/components/moderation.tsx), [review moderation](../../frontend/src/components/public-reviews.tsx), [post lookup/readable history](../../frontend/src/components/admin-history.tsx), existing `marketRequest`/authentication, existing MySQL/Go moderation transactions এবং role middleware reuse হয়েছে। KYCPreview, PrivatePDF, generic Modal, authentication/session libraries, Consumer/Seller reference components এবং business transitions rewrite করা হয়নি।

## Small additive backend queries

Existing endpoints reused, duplicate endpoint/migration নেই:

- `GET /api/v1/admin/users`: optional `search` (name/email/exact ID), `verification=verified|unverified` added alongside existing role/status/page/limit.
- `GET /api/v1/admin/reports`: bounded optional `search` on persisted ID/reason/description.
- `GET /api/v1/admin/reviews`: bounded `search` on stored body/Shop name, rating1–5 এবং allowlisted newest/oldest sort.

All searches max120 characters, parameterized SQL; search runs before count/pagination rather than filtering one loaded frontend page। Existing Admin service authorization and middleware remain required। Sort direction is internally allowlisted, never interpolated arbitrary user SQL। Existing page/limit validation retained। Variadic optional filters preserve prior service/repository callers। No business mutation handler changes। Dashboard totals use existing authorized list totals; no analytics subsystem added।

Backend files: [handler](../internal/handler/moderation.go), [repository](../internal/repository/moderation.go), [moderation service](../internal/service/moderation.go), [review service](../internal/service/public_reviews.go)।

## Security, KYC ও business effects

Private Admin login `/admin/login`; no public Admin registration/login link added। Admin-only data stays behind authenticated role checks, CSRF/origin enforcement and existing audit logging। Private documents retain authenticated same-origin no-store fetch, MIME/size checks, object-URL cleanup, local PDF worker/canvas, no public document URL। New dashboard does not return recipient payloads, credentials or KYC contents। Reporter ID appears only in authorized Admin investigation, never Consumer/Seller views।

Warnings do not suspend; Consumer/Seller suspension, exact inventory restoration, active-claim cancellation, no-no-show protection, session revocation, terminal claim preservation এবং reactivation constraints remain existing tested Go transactions। Reactivation text explicitly says old sessions, hidden posts and cancelled reservations are not restored। Hidden reviews remain excluded from public lists/averages। Audit history remains read-only/append-only; no historical rewrite।

## Responsive/accessibility

Scoped `aj-*` Admin styles preserve approved Consumer/Seller interfaces। Tables become stacked account cards, split panels stack, sidebar wraps into usable navigation; Admin Header-only 320px overflow repair। Native dialog Escape/focus restoration retained। Focus-visible outlines, labels, disabled/pending states, error/status regions, reduced-motion-compatible interactions and readable light/dark controls retained। Browser viewport reflow checks are not physical mobile or actual200% browser-zoom acceptance।

## Verification record (executed)

- Full Go: **179 passing test/subtest events,0 failures,0 skipped tests**; integration package258.188s. Existing suspension/hide/reservation races, reactivation, review-average and KYC security suites included।
- Strengthened `TestPhase8JAdminSearchFiltersAndAuthorization`: **PASS,2.716s** after adding actual synthetic collected-claim review search/rating/literal-query assertions। Isolated schemas/Redis only।
- Go vet: PASS।
- Focused Admin+KYC browser checkpoint: **12/12 PASS,24.6s**; all six screen fixtures, cross-role guard, unavailable counts, private image/PDF, download/confirmation/reflow covered। Final production rerun recorded below after staging refresh।
- First full Playwright attempt: **98 PASS,1 FAIL**; real claims test still targeted removed legacy `.manage-post` warning action। Updated to server search → account row → View details → Issue warning, retaining real backend history/status assertions।
- Next attempt encountered expected test-only registration429 from accumulated rate budget; stopped task-owned runner, restarted isolated API with a new permitted `TEST_RATE_NAMESPACE`. No thresholds changed; no Redis flush or database reset। Fresh full rerun results below。
- Early implementation checks caught report-search scope, narrow Header overflow and obsolete lint import/state warnings; fixed rather than weakening assertions।
- An interrupted UTF-8 source write produced an empty Admin file; guarded recovery restored an exact SHA256-matching task-start copy and reapplied only this task edits. Prior source preserved. Final changed sources checked for replacement characters。

## Screenshots and comparison evidence

Actual running frontend with intercepted synthetic Admin API fixtures; **not owner data**, not generated mockups। All six desktop1024×768, mobile390×844 and dark captures; independent reference/application comparison sheets will be recorded below with final production results。 Synthetic document fixtures contain no real KYC identities। Dataset size/sample content differs intentionally from references। No pixel-perfect or Owner Acceptance claim。

## Dependency advisory

Installed Next.js **16.4.4**, unchanged। Official [GHSA-mfr8-8qww-v76h](https://github.com/vercel/next.js/security/advisories/GHSA-mfr8-8qww-v76h) lists16.3.0–16.4.4 affected,16.4.5 patched, Moderate severity。 Application source inspection did not find the described `use cache`/`unstable_cache` pattern; this is a limited observation, not a safety certification। Smallest reviewed patched-version update with regressions remains a separate explicit maintenance action before public deployment; no broad framework upgrade here。

## Changed files in this task

- [admin-workspace.tsx](../../frontend/src/components/admin-workspace.tsx) — new supported dashboard and Admin heading.
- [admin.tsx](../../frontend/src/components/admin.tsx) — Dashboard routing, private KYC layout/history, actual audit timeline/preview.
- [moderation.tsx](../../frontend/src/components/moderation.tsx) — Users list/detail/search and inline report investigation, existing actions retained.
- [public-reviews.tsx](../../frontend/src/components/public-reviews.tsx) — Admin-only filters/list/detail; public review component behavior preserved.
- [lastbite.tsx](../../frontend/src/components/lastbite.tsx) — scoped Admin shell/header/nav labels only.
- [globals.css](../../frontend/src/app/globals.css) — appended scoped Admin styles.
- [admin-history.tsx](../../frontend/src/components/admin-history.tsx) — selected-post lookup compact করা; search again করলে results ফিরে আসে।
- [synthetic-kyc.png](../../frontend/tests/fixtures/synthetic-kyc.png) — clearly watermarked automated fixture; no real identity data।
- Four backend query files linked above.
- [phase8j.spec.ts](../../frontend/tests/phase8j.spec.ts) — new synthetic Admin visual/functional regressions.
- [kyc-review.spec.ts](../../frontend/tests/kyc-review.spec.ts) — new authorized history request fixture; strict private-preview assertions preserved.
- [claims.spec.ts](../../frontend/tests/claims.spec.ts) — real integration follows intentional new Admin account navigation; all mutation/status/history assertions preserved.
- [phase8j_admin_queries_test.go](../tests/integration/phase8j_admin_queries_test.go) — real isolated query/RBAC tests.
- This report.

## Owner acceptance — independent A–F

- [ ] A Dashboard visual and navigation.
- [ ] B Users/Accounts, selected details and explicit moderation confirmations.
- [ ] C KYC layout plus owner image/PDF/full-size/download/reject/approve retest.
- [ ] D Report investigation and impact confirmation.
- [ ] E Review moderation and dark select readability.
- [ ] F Search/audit timeline/current preview.
- [ ] Physical mobile portrait/landscape, keyboard and actual200% browser zoom.

Do not perform owner-data moderation merely to validate a decorative UI. Use explicitly approved test records for manual mutation acceptance। Final staging/data/Git/test evidence appended below; no commit/push, paid service, public access, real SMTP, Cloudflare or ML authorized by this task।

## Final verified handoff

### Actual test outcomes

| Check | Final observed result |
|---|---|
| Complete Go suite | **179 PASS test/subtest events;0 FAIL;0 skipped tests** |
| Strengthened actual-row Admin query/RBAC test | **PASS,2.716s**; literal search, role/verification, real review rating/sort verified |
| Go vet | **PASS** |
| Complete isolated Playwright suite | **100/100 PASS (6.2m)** after legacy Admin navigation assertions were updated; no security thresholds reduced |
| Final production HTTPS reference regression | **79/79 PASS (2.0m)** on the final staging build; existing reference suites plus Phase8J/KYC included; real owner-mutating recovery test intentionally excluded from this production-safe selection and covered in isolated full run |
| Final focused Admin/KYC checkpoint | **13/13 PASS (25.7s)**, including KYC detail-load failure as error rather than success, zero/error counts, private previews, all six layouts and reflow |
| TypeScript / full ESLint | **PASS / PASS,0 warnings** on final source |
| Next.js production build | **PASS**, through guarded Docker frontend build; backend image also built successfully |
| Local TLS/auth/CSRF | **10/10 PASS**, trusted TLS verification retained; no owner login |
| Diff checks | **PASS**; pre-existing line-ending normalization notices are not functional failures |

Full100-test evidence preceded the last scoped presentation/read-only-lookup refinements; final79-test production selection rechecks those refinements, older Admin lookup assertions, approved Consumer/Seller references, actual timestamps and KYC error handling. Test-run counts above are separate overlapping runs, not179 unique browser tests. No test assertion or rate limit was relaxed. Failed/aborted historical attempts remain documented above; **no remaining failed executed check at handoff**。

The fresh full run additionally reached a second obsolete report-modal/suspension-row selector after the warning selector was repaired. It was updated to the real inline Report details region and selected-user moderation panel; real report hiding, public-rating exclusion, Claim cancellation, inventory and old-session revocation assertions were retained. Focused real claims scenario then passed **1/1 (42.2s)** before the clean100/100 full run。

### Final visual comparisons

All six independent desktop captures use1024×768; each also has390×844 mobile and dark capture. Capture waits for loading/font/layout settling, requests reduced motion and disables finite screenshot animations, avoiding a misleading mid-theme-transition screenshot. Selected sidebar/enabled-outline-button dark text contrast is checked at **≥4.5:1**; this is scoped evidence, not a comprehensive WCAG certification.320px reflow checks pass。

| Screen | Final local comparison | Observed result |
|---|---|---|
| A | [Dashboard comparison](../../../tmp/phase8j-production-visual/A-dashboard-comparison.png) | Matching six-card/three-queue hierarchy and warm palette; supported operations replace fictional charts/trends; current brand/header retained |
| B | [Users comparison](../../../tmp/phase8j-production-visual/B-users-comparison.png) | Search/filter + table/detail hierarchy; overlapping badges repaired; joined time comes from actual field when supplied; unsupported identity/export/stats omitted |
| C | [KYC comparison](../../../tmp/phase8j-production-visual/C-kyc-comparison.png) | Two-column application/document and moderation actions/history; native modal retained, so materially differs from reference's dedicated page; private watermarked synthetic document used, with no real identity |
| D | [Investigation comparison](../../../tmp/phase8j-production-visual/D-reports-comparison.png) | Queue/details/actions are three columns at reference width; report IDs/creation times shown; unsupported evidence/severity/escalation omitted; existing Start review gate preserved |
| E | [Review comparison](../../../tmp/phase8j-production-visual/E-reviews-comparison.png) | Filter/list/details hierarchy and stars; search-control overlap fixed; settled dark theme readable; authorized IDs used where richer model data is unavailable |
| F | [Audit comparison](../../../tmp/phase8j-production-visual/F-audit-comparison.png) | Compact selected-post search and numeric lookup; real versioned before/after timeline and current preview; search can be used again to select another post |

These are local evidence files deliberately outside the source publication set. All six comparison sheets were opened and inspected independently. Typography/header identity, actual dataset density, unsupported controls and C's modal container remain deliberate visible differences. **No pixel-perfect equivalence or Owner Visual Acceptance claimed**。

### Preservation, security and final state

Guarded staging refresh passed before/after checks for exact account/Seller/application/document metadata and draft identity/status/version. Additional SHA256 comparison of private SQL snapshots confirmed **claims, claim events, post edit logs, Admin audit logs, reports, reviews, posts and images unchanged**. Existing MySQL/Redis/Mailpit container identities preserved; no native `lastbite` write, schema reset, volume deletion or owner Redis flush. No migration added/edited; existing22/23 migration files retained and staging schema23 clean/ready. Private backup files remain ignored and preserved。

KYCPreview, PrivatePDF, generic Modal, Consumer Account/Notifications components and Seller Workspace hashes matched task-start copies; only approved Admin integration/style/query areas changed. Existing authentication/session/signing keys and private runtime configuration preserved. Mailpit remains default; real Google SMTP disabled. Cloudflare remains stopped; no public deployment, paid infrastructure, ML, commit, push or CI trigger。

Final Git: **main**, HEAD unchanged `50446bebc9bd40bcd8b0e7144290830b51a0741e`; initial111→final120 status entries; **0 staged**. This task changed/created **17 source/test/fixture/report files**, preserving all prior working changes. The catch-all route file was not edited by this task; its pre-existing Phase8 changes remain preserved。

Final implementation status: A–F **Implemented + Automated Verified**. All six **Owner Visual Pending**; owner real-account/physical-device/actual200% browser zoom tests **Owner Manual Pending**. Unsupported capabilities are deliberately omitted, not represented as working controls. There is no unresolved code/test blocker within this scoped handoff; production readiness remains unclaimed while the Next.js advisory maintenance and owner acceptance are pending。

Owner staging: **https://localhost:3443**. Use existing private Admin authentication and inspect A–F independently. For manual destructive moderation, use explicitly approved test records; do not act on genuine accounts merely for visual checking. Only task-owned isolated frontend/API processes are stopped after verification; all test datasets, private documents, namespaces and logs are retained. Final secret-audit confirmation is recorded below。

Final secret/security confirmation: working-tree scan **324 files**, privately compared14 known credential values with **0 matches**, **0 private runtime paths**, **0 Gitleaks findings**. Private visitor/runtime hostname comparisons clear; protected baseline keys/history retained. Task-owned test ports3001/18080 now have **0 listeners**; Cloudflare processes **0**. Owner staging remains running; no files/data removed during process cleanup. Final Git status remains120 entries,0 staged. Final source build and TypeScript/ESLint/Go vet checks passed; final79/79 production regression includes the completed metadata/KYC error-state changes. Six final comparisons were regenerated from those captures and individually reviewed. Owner acceptance remains pending.
