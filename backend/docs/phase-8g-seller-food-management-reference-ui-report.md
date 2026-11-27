# Phase 8G — Seller Food Management reference implementation

তারিখ: ১৫ নভেম্বর ২০২৬। **A/B/C/D/E/F-এর পৃথক Owner Visual Acceptance Pending।** আগে approved Food Details, Consumer Reservation এবং Phase8F Seller interfaces সংরক্ষিত। Public deployment, Git publication, Gmail SMTP, Cloudflare এবং ML চালু করা হয়নি।

## Baseline এবং scope

Repository `D:/LastBite/lastbite`, branch `main`, initial HEAD `50446bebc9bd40bcd8b0e7144290830b51a0741e`। শুরুতে 101 Git status entries; Phase8A–F-এর সব tracked/untracked কাজ অক্ষত রাখা হয়েছে। কিছু status entry শুধু generated/typecheck metadata; এগুলোকে নতুন implementation file count বলা হয়নি। কোনো reset, clean, revert, stage, commit বা push নয়।

পূর্বের [8B](phase-8b-implementation-report.md), [8C](phase-8c-admin-kyc-review-fix.md), [8D](phase-8d-global-frontend-modernization-report.md), [8E](phase-8e-reservation-reference-ui-report.md), [8F](phase-8f-seller-workspace-reference-ui-report.md), [Phase3 posts](seller-posts-phase-3.md), actual models, post transaction/service/repository, media processing, routes এবং tests review করা হয়েছে। Owner-এর নতুন attachment-এ আগের interfaces approved; ঐসব source পুনরায় redesign করা হয়নি।

## Six references

| Reference | Implemented screen | Backend boundary এবং deliberate differences |
|---|---|---|
| A My Posts | Heading/New Post, explicit search, All/Draft/Live/Sold-out/Hidden/Closed/Cancelled filters, server sort/pagination, horizontal photo cards, actual quantities/pickup/status, Edit/Preview/public-view/cancel/archive, empty/error/retry | Authenticated Seller-scoped existing list endpoint; search supports title/shop name, sort supports latest/pickup end/price. No invented category search, views/saves/earnings/reservation counters. Archived records remain preserved but are excluded by the existing list API; no fake archived tab. |
| B Photos | Dashed dropzone/upload button, actual media limits, gallery, cover badge, accessible earlier/later controls, confirmed removal, Save Draft/Continue, photo tips | JPEG/PNG/WebP, configured byte/count limits from authenticated options endpoint; one file per request as existing API requires. Existing decoded-content/pixel checks, orientation/re-encoding/metadata stripping, resizing/thumbnails and authorization retained. First ordered image is cover. No new Blob URLs, browser persistence or image provider. |
| C Basics | Title, Free/Sell segmented native radios, category, exact decimal BDT price for Sell, quantities/default per-user limit, description, live private draft-card preview | Price forwarded as decimal string; no floating-point monetary computation. Free omits price. No unsupported separate Seller-note field. Published Sell/Free edits remain server-authorized; immutable Claim commitment rules are not bypassed. |
| D Food Information | Structured label/help/control rows, actual storage options, consume-within/deadline, cooked preparation, ingredient/allergen declarations, description, public-style information preview | Existing text ingredients and comma-to-array allergen API conversion retained. Preparation required for cooked food only. Description is the same supported field from Basics, not a new safety-certification field. No illustrative temperature thresholds or independent safety claims. Existing warnings and declaration deadline retained. |
| E Pickup & Review | Dhaka date/time controls, actual readonly address/City/Area, Shop context, review photo/name/type/amount/portions/per-user/category/declarations/current pickup, Save Draft/Publish | Existing backend captures location from Shop profile for drafts and preserves published location. Therefore no unsupported editable location or fake map. UTC storage, exact unchanged timestamp precision, cross-date display, cutoff/commitment/earlier-window rules retained. |
| F Post Published | Backend-confirmed heading/status, photo/title/Shop/description/price/available quantity/pickup, View Live/Edit/My Posts, meaningful next steps | Live claim requires actual Live state, positive stock and unexpired pickup; current status is rechecked on focus/every15 seconds. Non-Live/error/expired states do not keep the success claim/public-view action. No fake initial counters. |

Duplicate action deliberately omitted: existing create-draft API alone does not provide a reviewed, moderation-aware source duplication/media-copy contract. No hidden/blocked post can be republished via a new duplication shortcut. The task explicitly permits omission with explanation.

## Connected wizard and persistence

One controller, one post identity, sequence **Photos → Basics → Food Information → Pickup & Review**. Back/step navigation retains in-memory form values. Existing authorized POST establishes a draft only when saving/uploading; subsequent calls use its current optimistic version. Successful image uploads persist immediately and update the edit URL; saved drafts reopen with their existing media/values. Cover ordering persists with Save Draft; UI states this explicitly. Other unsaved field changes require Save Draft, rather than introducing private browser persistence.

Synchronous mutation guard blocks double saves/uploads. Same-editor SHA-256 fingerprint prevents an identical successfully uploaded file being sent again; this does not pretend to detect historical duplicates after a page reload. Server byte/content/pixel/count checks remain authoritative. Removal requires explicit confirmation and uses the existing versioned endpoint/archive semantics.

Publication validates fields and returns/focuses the first invalid step, including missing required media. Known backend validation and pickup/safety business errors return the Seller to the relevant existing step; version conflicts retain explicit reload handling. Existing full PUT representation, immutable Claim snapshots, Reserved+Collected commitments, optimistic versions, material notifications, inclusive30-minute safety cutoff and earlier-pickup rejection remain unchanged in the backend. Unchanged pickup/preparation/deadline timestamps preserve original precision instead of silently rounding saved seconds/milliseconds.

On unknown publication/save response with a known ID, authenticated GET reconciles current state; no automatic replay/new identity. If initial draft creation outcome is unknown, further mutations fail closed with My Posts guidance. Version conflict keeps entered values and offers explicitly confirmed reload; it does not silently adopt a new version and overwrite another editor. Publication success is never inferred from a timed-out request alone.

## API and source changes

Existing `/api/v1/seller/posts`, `/:id`, `/:id/images`, `/:id/images/:image`, `/:id/cancel`, Seller profile and public food routes reused. Added **GET `/api/v1/seller/post-options`**, inside existing authenticated/verified Seller middleware, exposing only `max_image_bytes`, `max_images`, and supported MIME types with private/no-store caching. No secret, filesystem path or infrastructure configuration is projected. No migration or database schema change.

Changed/new source:

- [Seller integration/editor](../../frontend/src/components/seller.tsx), [My Posts](../../frontend/src/components/seller-posts.tsx), [preview/publication UI](../../frontend/src/components/seller-post-ui.tsx).
- [Scoped styles](../../frontend/src/app/globals.css): only `sg-` food-management scope; approved Seller shell/navigation/Consumer UI retained.
- [Handler](../internal/handler/market.go), [router](../internal/router/router.go), [options authorization regression](../tests/integration/phase8g_post_options_test.go).
- [Phase8G browser regressions](../../frontend/tests/phase8g.spec.ts); existing [auth](../../frontend/tests/auth.spec.ts), [claims](../../frontend/tests/claims.spec.ts), [8D](../../frontend/tests/phase8d.spec.ts) selector/navigation updates for new controls. Security/ownership/reservation assertions preserved.
- This report. Existing unrelated modifications remain uncommitted.

## Visual and accessibility verification

Each reference has independent actual desktop1228×768, dark and390px captures; full-page height expands for real required fields/content. Side-by-side sheets compare the corresponding owner image with actual rendered application, using synthetic fixtures. No reference was generated or replaced. Existing approved Seller shell/logo and actual food assets intentionally retained. No sample owner/customer data was inserted into staging.

First review found inherited global spacing/cascade problems, oversized cards and redundant large Food Information cover preview. Scoped corrections compact the forms/cards, pair Basics category/price, align/reorder declaration rows, and remove that redundant D preview. The optional explicit deadline remains accessible in a disclosure. A second independent six-sheet review further adjusted the Photos column ratio, upload/gallery size, preview paragraph margins, cream surfaces and outline borders. Extra real statuses, readonly profile location, full validation, preserved navigation and supported actions still make some spacing/height different from illustrative references. Existing branding, native date/numeric controls and font remain; saved-draft screenshots show Edit food post, while the new route uses Create New Post with the same controller; decorative reference illustrations were not copied as product data. These are recorded differences, not a claim of pixel identity.

Final comparison also exposed compact native-control text clipping caused by inherited line-height exceeding the input content box. A scoped input/select line-height correction was applied; native select vertical padding was then removed after line-height alone proved insufficient and the production refresh/browser captures repeated; it did not change business rules or approved shared layouts.

Native radios, labeled numeric/date/file controls, keyboard step navigation, focus-on-invalid, visible focus, accessible native preview dialog/Escape, responsive stacking, mobile touch targets, reduced-motion and dark variables retained. Automated320px/576px reflow/844px landscape checks do not establish physical-device acceptance or actual browser200% zoom acceptance.

## Executed verification

- Full Go suite: **177 passed,0 failed,0 skipped**; isolated integration package222.312s. Includes existing authentication, image/lifecycle/ownership, Claim concurrency, cutoff, earlier-window, immutable snapshots, cancellation, moderation and audit regressions; new options role/projection test passed.
- `go vet ./...`: passed.
- Initial new browser run:6/8; sidebar “Reviews” falsely matched an unscoped metric assertion, and network errors wrapped as API errors prevented reconciliation. Scoped the metric assertion and fixed actual transport-error classification. Repeat new suite: **8/8 passed**.
- Full Playwright regression after visual correction: **66/66 passed,4.6 minutes**. Includes real isolated authentication/KYC approval, actual decoded image upload/publish/browse/cancel, Consumer reservation/OTP/QR/handover and all prior approved UI regressions. Its earlier63-case run also passed. Three additional transport/default/missing-photo validation cases were added afterward and are covered by the final production matrix below; the66-case run is not relabeled as68.
- Additional Phase8G cases verify all real statuses, list errors/empty results, corrupt-image error handling, count limits, duplicate upload prevention, preserved seconds/milliseconds and inclusive cutoff. No assertion or security restriction was bypassed.
- Initial ESLint found impure render-time clock reads; replaced with effect-managed clock state. Unused imports removed. No lint suppression added for these findings. A harness command initially ran from the directory changed by the starter helper; rerun from the correct frontend directory. Such command failures are not counted as test passes.

## Final local handoff verification

| Final executed check | Actual result |
|---|---|
| Full Go / isolated MySQL and Redis |177 passed,0 failed,0 skipped; no later backend change |
| `go vet ./...` | Passed |
| Full Playwright regression |66/66 passed,4.6m; before the final bounded-input/default/photo-focus correction and3 additional test cases |
| Final production trusted-HTTPS browser matrix |**48/48 passed,1.5m**, including all14 Phase8G tests, approved Consumer/Seller UI, KYC and account UI; no real owner-account mutation |
| Extra transport/default coverage | Abort-after-publish and HTTP503-after-commit both reconcile by GET with1 PUT/0 new drafts; Free blank per-consumer input saves1, oversized Sell price returns/focuses Basics, and missing photo returns/focuses Photos without a create/publish request |
| TypeScript / ESLint | Both passed on final source/tests; no warning/error suppression |
| Next.js production build | Passed; final frontend-only guarded refresh succeeded; backend options endpoint already updated in the earlier guarded web-service refresh |
| Trusted TLS/security/CSRF checks |10/10 passed after final refresh; TLS verification retained, no insecure certificate bypass |
| Independent visual review | All6 desktop/reference sheets plus6 mobile/6 dark captures reviewed; actual1228px desktop,390px mobile;320px/576px/landscape reflow checks passed |
| Working-tree secret scan |314 files reviewed,14 privately compared known credential values with0 matches; Gitleaks0 findings;0 private tracked/untracked paths; final report rechecked |
| Integrity | Approved source hashes unchanged; original private key/certificate baselines and historical43 migration directory entries preserved; prior additional22/23 migrations retained |
| Git |`main`, same initial HEAD,106 status entries,0 staged; no deletions/commit/push/CI trigger |

Local evidence is retained outside the Git tree under `D:/LastBite/tmp/phase8g-*`; final screenshots/comparison sheets are in `phase8g-production-visual`. Synthetic visual fixtures are distinguished from real isolated API tests. The earlier45/46/47-case production passes are historical iterations; final production count is48, not the full development-suite count. Physical-device acceptance and actual browser200% zoom remain owner checks.

The guarded local refresh builds production images, creates a private ignored staging backup, validates internal/loopback topology and Mailpit-only transport, and recreates only the needed web services. MySQL/Redis/Mailpit identities, user/Claim/post counts, exact account/Shop/KYC metadata and saved draft identifiers/status/version are compared. Native MySQL is not migrated or reset. Existing runtime session maintenance is not described as a bitwise freeze of all tables.

New database migrations: **none**. Existing schema **23, clean and verified**, UTC database session. Private keys/certificates, KYC files, images and existing data were not replaced. Existing historical migration files preserved, including prior uncommitted22/23 work. No database/Redis reset, account modification, signing-key rotation, tunnel, external SMTP, public deployment or paid service.

Repository changes for this task: **12 source/test/report files** listed above, consisting of7 already tracked files incrementally modified and5 new files. All prior changes remain. Git status entries increased101→106, with0 staged; HEAD remains the baseline. No commit/push or GitHub Actions trigger.

Final cleanup stopped only the verified task-owned test API/frontend. Synthetic test databases/accounts/media, Redis namespaces and logs were retained. Owner local staging remains running at **https://localhost:3443**; Mailpit remains default, real Google SMTP disabled, Cloudflare connector and optional external edge stopped. No production-readiness claim. The next action is independent owner review of A/B/C/D/E/F, not ML or public deployment.

## Owner Visual Acceptance — separately pending

- [ ] A — My Posts cards, filters and actions.
- [ ] B — Photos/upload/gallery/cover.
- [ ] C — Basics/Free/Sell/live preview.
- [ ] D — Food Information form and preview.
- [ ] E — Pickup & Review/location/summary.
- [ ] F — Actual publication success and next actions.
- [ ] Physical-device interaction and actual200% browser zoom.

No automatic Owner Visual Approval or production-readiness claim.
