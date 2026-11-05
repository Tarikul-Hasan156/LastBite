# Phase 5 — Ratings, reviews, reports and Admin moderation

> Publication note: local server identifiers and private machine/archive paths have been generalized. Original local evidence is retained outside this source repository.

> **Current status (5 November 2026): Phase 5 finalized and locally verified.** The final approved-policy record at the end supersedes the historical partial/policy-pending status preserved below.

## বর্তমান অবস্থা — ৫ নভেম্বর ২০২৬

**Phase 5 সম্পূর্ণ নয়। অনুমোদিত independent features implemented; public review visibility/aggregation, report submission policy এবং active-reservation/published-food moderation impact-এর সিদ্ধান্ত pending।** এই report-এ implemented, verified, blocked ও deferred কাজ আলাদা করা হয়েছে। কোনো pending decision-কে অনুমোদিত ধরে নেওয়া হয়নি।

## Existing implementation review

- Current native MySQL Workbench server was inspected read-only: MySQL 8.0.42, `lastbite`, server UUID `YOUR_VERIFIED_SERVER_UUID`, migration 19, clean/verified schema. Native domain tables were empty at inspection. No synthetic native records were inserted.
- Existing migrations 1–19 were preserved. `reviews` already has `uq_reviews_claim`, matching Consumer/Claim foreign keys, a collected-order/Seller validation trigger and the 1–5 CHECK constraint. Existing `reports`, `user_suspensions`, append-only `admin_audit_logs` and encrypted notification outbox were reused.
- Existing report states/workflow are consistent in schema/specification: `open → in_review → resolved/dismissed`. No new report lifecycle state was introduced.
- Existing Phase 2 session/role/CSRF enforcement and Phase 3/4 transaction retries, Consumer → Seller → Post → Claim locking, snapshots, stock restoration and permanent pickup advancement restriction were retained. Admin post operations add an Admin actor check before that same lock sequence; default Seller behavior is unchanged.
- Git metadata is absent. No Git initialization, reset, checkout or destructive operation was performed.

## Rating/review functionality

**Implemented:** integer 1–5 rating, required rating/optional text, Consumer ownership, active/verified Consumer checks, Collected-only eligibility, one record per Claim, HTTP 409 duplicate rejection, race-safe transaction and database UNIQUE enforcement. Different Collected Claims can each be rated. Reviews do not alter Claim status or immutable snapshots. Written text is stored as text and rendered with React escaping, not HTML.

Private read/create endpoints are connected to collected Pickup Tickets. The native radio-group star control supports keyboard and screen-reader selection, optional feedback, busy/error/success and already-reviewed states. No edit/delete endpoints or actions were added.

**Blocked:** public Seller averages/counts/review lists and the corresponding public/Seller display depend on the explicitly unresolved visibility policy. No fake default rating or public moderation rule was introduced. Review rows currently retain the existing database default status; only the authenticated owner review endpoint is exposed by this increment. A schema default is not treated as approval of a public visibility/aggregation policy.

## Reporting and report management

**Implemented independent reads/workflow:** private Admin queue, status/target filters, stable pagination, report details, reporter identification for Admin investigation only, post/user inspection, existing post edit history, moderation history and the existing `open → in_review → resolved/dismissed` workflow. Begin-review and resolution validate the active verified Admin inside a transaction. Resolution notes are mandatory; row locks reject conflicting terminal resolutions. History/audit commit atomically. Resolving a report does not automatically hide posts, suspend accounts, cancel Claims or change ratings.

**Blocked:** public report submission/withdrawal UX and `POST /reports` are not presented as working until reporter-access and duplicate-report policy are approved. No anonymous-report mechanism, reason taxonomy, report-count penalty or private evidence-upload system was invented. Report resolution emails/disclosure remain unimplemented pending policy. Existing report descriptions are displayed privately as untrusted text; tests may seed existing reports only in isolated schemas.

## Admin moderation

### Post hiding

- Admin can explicitly hide a post **when it has no Reserved Claims**. It leaves public inventory and cannot receive new Claims. Stock, collected/cancelled history and snapshots remain intact.
- Existing Post locking/retries are reused with an explicit Admin actor. Post status/version, post edit audit and Admin actor/reason/optional report metadata commit atomically.
- A concurrent reservation cannot slip through a hide. With any Reserved Claim, the action returns `MODERATION_IMPACT_POLICY_REQUIRED` without changing the post/Claims until the owner approves that safety-moderation impact policy.
- No automatic cancellation, unhide, reopening, appeals or new no-show penalty was introduced. Post-moderation email disclosure has not been invented.

### User warnings

- Active verified Admin only; managed Consumer/Seller targets, required reason, persisted append-only audit and timestamp. No automatic suspension/escalation/threshold.
- Generic encrypted-outbox warning email directs the owner to authenticated Account updates. It does not include reporter identity or sensitive evidence. Owner notices expose only own action/reason/time, not internal Admin/report identities.

### Suspension/reactivation

- Explicit suspension is implemented for Consumer/Seller accounts without active Reserved Claims; Sellers with published live/sold-out food are also held behind the impact-policy gate. Affected cases return `MODERATION_IMPACT_POLICY_REQUIRED` atomically rather than applying an unapproved Claim/publication policy.
- Successful unaffected suspension records a `user_suspensions` entry, changes account status, revokes all refresh families and records a matching Admin audit/outbox event. No fixed duration or permanent-ban status is added. Old sessions stay invalid after reactivation.
- Reactivation changes only account status, marks retained suspension records lifted and records audit/notification. It does not change role, mark email verified, approve a Seller, unhide posts or restore revoked sessions. Repeated same-state requests do not duplicate state-change records.
- Self-actions and Admin targets are rejected by the managed-account mutation services. Operational/last Admin accounts cannot be disabled through these endpoints.

## API endpoints implemented

All use the existing `/api/v1` prefix, standard error envelope, secure session/role checks and mutation CSRF protection.

| Method | Path | Scope |
|---|---|---|
| POST, GET | `/consumer/claims/:id/review` | Create/read own collected-order review |
| GET | `/me/moderation-notices` | Own private account notices |
| GET | `/admin/users` | Filtered paginated Consumer/Seller listing |
| GET | `/admin/users/:id` | Authorized account details |
| GET | `/admin/users/:id/history` | Private moderation history |
| POST | `/admin/users/:id/warn` | Manual warning |
| POST | `/admin/users/:id/suspend` | Safe unaffected cases; impact gate otherwise |
| POST | `/admin/users/:id/reactivate` | Manual reactivation |
| GET | `/admin/reports` | Private filtered queue |
| GET | `/admin/reports/:id` | Private investigation detail |
| GET | `/admin/reports/:id/history` | Resolution/action history |
| POST | `/admin/reports/:id/review` | Existing open → in_review transition |
| POST | `/admin/reports/:id/resolve` | Existing in_review → resolved/dismissed transition |
| GET | `/admin/posts/:id` | Internal food/declaration/photo inspection |
| GET | `/admin/posts/:id/moderation-history` | Private moderation audit |
| POST | `/admin/posts/:id/hide` | Safe no-Reserved case; impact gate otherwise |

The existing `/admin/posts/:id/edit-logs`, Seller approval and all Authentication/Post/Claim routes remain. No duplicate routes or review editing/deletion API was added.

## Backend files created/modified

- [model/moderation.go](../internal/model/moderation.go): bounded domain DTOs without credential fields.
- [repository/moderation.go](../internal/repository/moderation.go): review persistence, managed accounts, report/history and owner-notice queries.
- [service/moderation.go](../internal/service/moderation.go): eligibility, warnings, safe suspension/hiding, reactivation and established report transitions.
- [handler/moderation.go](../internal/handler/moderation.go): strict JSON, identity derivation, rate limits, pagination and safe errors.
- [router.go](../internal/router/router.go): protected route integration.
- [posts.go](../internal/service/posts.go): optional authenticated Admin use of the existing Post lock helper; Seller/default order and permanent advancement guard preserved.
- [outbox.go](../internal/maildelivery/outbox.go): existing encrypted delivery whitelist extended for moderation messages.
- [moderation_test.go](../tests/integration/moderation_test.go), [claims_http_test.go](../tests/integration/claims_http_test.go): isolated functional, role, privacy and concurrency tests.

## Frontend files created/modified

- [reviews.tsx](../../frontend/src/components/reviews.tsx): accessible private collected-order rating UI.
- [moderation.tsx](../../frontend/src/components/moderation.tsx): real Admin accounts/reports, inspection, warnings, safe status/hide controls, history and private Account updates.
- [reservations.tsx](../../frontend/src/components/reservations.tsx): Collected Pickup Ticket integration.
- [admin.tsx](../../frontend/src/components/admin.tsx): replace relevant placeholder sections while preserving verification/post audit.
- [account.tsx](../../frontend/src/components/account.tsx): authenticated owner moderation notices.
- [globals.css](../../frontend/src/app/globals.css): existing design extended for accessible stars/text wrapping; no redesign.
- [claims.spec.ts](../../frontend/tests/claims.spec.ts): real review/warning regression checks alongside reservations/pickup.

## Database, security and exclusions

No new migration has been needed for the approved independent work. Existing uniqueness, foreign keys, collected-review trigger, append-only audit and outbox tables support it. No applied migration or native data has been changed.

Identity/roles come from the existing verified session, not request bodies. Creation/status changes recheck eligibility under locks, SQL is parameterized, JSON rejects unknown fields, ratings reject fractional values, private endpoints enforce roles/ownership and mutations are rate-limited/CSRF protected. React escapes written reviews/report descriptions. Audit/outbox records are transactional and do not contain credentials or automatically disclose reporter identity.

ML remains disabled. No Seller Reliability Score, automatic report/no-show penalty, permanent ban, arbitrary review edits/deletion, payments, commission, delivery, SMS, password reset, appeals system or unrelated analytics was added.

## Policy decisions still required

1. Public review visibility and which reviews contribute to public averages/counts (questions were sent before implementing affected public behavior).
2. Report-submission access and duplicate rules. Existing status lifecycle itself is already documented and reused; disclosure/recipient emails still require a decision.
3. Exact effects of safety-related post hiding and account suspension on active Reserved Claims/published food: collection eligibility, cancellation/restoration, no-show protection and operational publication behavior. No such effects were invented; affected actions are gated.

Review editing/deletion is explicitly unapproved and remains deferred; no repeated approval request was made for it.

## Verification record

Native schema inspection passed at version 19 with clean history. Initial Phase 5 private review/warning tests passed, including all star values, no-text/text submissions, all ineligible Claim states, ownership/suspension/email checks, ten simultaneous duplicate submissions and unchanged snapshots. Targeted HTTP validation, warnings/reactivation privacy and preserved pickup-policy tests have passed in isolated schemas. Actual final full-regression and browser results will be recorded below when executed; no pending test is described as passed.

## Next steps

Verification of the approved independent work is complete. Apply the owner's pending decisions to public rating aggregation/display, report creation and affected moderation cases. Phase 5 cannot be declared complete or ready for the next module until those decisions are implemented and tested. Production SMTP/device/load validation remains a separate deployment requirement.

## যাচাইকৃত progress / completion report — ৫ নভেম্বর ২০২৬

**Phase 5 আংশিক সম্পন্ন। অনুমোদিত independent অংশগুলো implemented ও tested; নিচের product decisions না আসা পর্যন্ত পুরো Phase 5 complete বা next-phase ready নয়।**

1. **Rating/Review:** ১–৫ integer rating বাধ্যতামূলক, written feedback optional। Collected Claim-এর owner, active account ও verified email service transaction-এর মধ্যে যাচাই হয়।
2. **এক Claim-এ এক review:** existing UNIQUE constraint/FK/collected trigger এবং row locks ব্যবহার করা হয়েছে। Duplicate HTTP 409 দেয়; আগের rating/body বদলায় না। ১০টি concurrent submission-এ একটিই record তৈরি হয়েছে। আলাদা Collected Claims আলাদাভাবে review করা যায়।
3. **Review UI:** accessible native radio stars, keyboard navigation, screen-reader labels, optional text, loading/error/success ও already-reviewed state আছে। Stored script-like text HTML হিসেবে execute হয় না। Review edit/delete action নেই।
4. **Seller aggregation/public reviews — blocked:** public visibility ও eligible counting policy এখনো অনুমোদিত হয়নি। Average/count/public review list implementation এবং Seller/public display pending; fake default rating যোগ করা হয়নি।
5. **Post/User reporting — blocked:** reporter-access, duplicate-report rule ও disclosure decisions না পাওয়া পর্যন্ত public submission API/UI চালু করা হয়নি। Anonymous reporting, taxonomy, withdrawal বা automatic penalties অনুমান করা হয়নি।
6. **Admin reports:** real queue/filter/pagination/detail, private evidence/target inspection ও history আছে। Existing documented `open → in_review → resolved/dismissed` workflow transactionally implemented। Concurrent resolutions-এর মধ্যে একজনই সফল হয়। Resolution নিজে কোনো post hide/user suspension/Claim cancellation করে না।
7. **Post moderation:** Reserved Claim নেই এমন post Admin reason-সহ hide করতে পারে। Public inventory/new reservations থেকে বাদ যায়; stock/history/collected Claims অক্ষত থাকে। Reserved Claim থাকলে pending impact policy-এর জন্য action atomic error-এ আটকে থাকে। কোনো automatic unhide/cancellation নেই।
8. **Warnings:** manual Admin warning audit-এ সংরক্ষিত হয়, account status বদলায় না। Generic email যায়; owner authenticated Account updates-এ reason দেখতে পারে। Reporter/internal identities ওই owner response-এ থাকে না।
9. **Suspension:** active reservation নেই এমন Consumer এবং active reservation/live published food নেই এমন Seller-এর explicit manual suspension supported। Sessions revoked হয়। Affected cases policy-required error দেয়; কোনো Claim cancel বা নতুন no-show rule যোগ করা হয়নি।
10. **Reactivation:** status active করা এবং retained suspension history lifted করা হয়। Role, email verification, Seller approval, hidden post status ও revoked sessions পুনরুদ্ধার/বদল করা হয় না। নতুন normal login প্রয়োজন। Self/Admin targets protected থাকায় operational/last Admin disable হয় না।
11. **Audit:** state change, actor, reason, optional valid related report এবং outbox writes একই transaction-এ হয়। Missing report reference-এ কোনো mutation/audit/email commit হয় না। Private audit/history শুধু Admin দেখতে পারে।
12. **Notifications:** existing encrypted SMTP outbox-এ warning/suspension/reactivation templates যুক্ত। Raw pickup/JWT/password/KYC/reporter evidence পাঠানো বা log করা হয়নি। Report-resolution/post-moderation disclosure mail pending policy-এর জন্য যোগ করা হয়নি। SMS নেই।
13. **Database:** native Workbench database read-only inspection-এ version 19 clean/verified ছিল। এই increment-এ নতুন migration লাগেনি; applied 1–19 বা existing native data reset/delete করা হয়নি। Native synthetic fixtures যোগ করা হয়নি। Tests existing isolated MySQL schemas/Redis DB 1 ব্যবহার করে।
14. **Backend files:** model/repository/service/handler moderation files, router, outbox ও existing Post lock helper-এর optional authenticated Admin path যুক্ত/পরিবর্তিত। উপরের clickable file list-এ সব paths দেওয়া আছে।
15. **Frontend files:** reviews/moderation components, reservation ticket, Admin shell, account profile, styles এবং browser test scenario আপডেট হয়েছে। English-only branding, layouts ও themes অক্ষত।
16. **APIs:** implemented endpoints উপরের table-এ আছে। Public report submission/aggregate endpoints ready হিসেবে advertise করা হয়নি। Required policy answers-এর পর সেগুলো যোগ হবে।
17. **Security:** session-derived identity, role/ownership checks, CSRF, rate limits, strict JSON, bounded text/pagination, parameterized SQL, safe React rendering, row locks, retry/version checks, database integrity এবং private evidence access enforced।
18. **Actual tests:** final `go test ./... -count=1 -timeout=10m` passed; full integration package **109.569 seconds**। `go vet ./...`, frontend TypeScript typecheck, explicit ESLint scan of application/tests/configuration sources এবং production build passed। Full Chrome regression suite **৮/৮ passed**, প্রায় **১.৩ মিনিট**। Expanded scenario real private review, safe text rendering, duplicate rejection, warning/owner notice, unaffected post hide, report resolution, suspension/session revocation/reactivation এবং পূর্বের OTP/QR/stock/cancellation flow যাচাই করে। Targeted moderation/Claim/pickup-policy tests-ও passed।
19. **Unverified/blocked:** public review aggregation/display, report submission/duplicate handling এবং affected moderation behavior implemented/tested দাবি করা হচ্ছে না। Physical camera/device behavior, production SMTP deliverability ও sustained production-load validation আগের deployment requirements হিসেবেই বাকি।
20. **Next readiness:** independent functionality verified, কিন্তু Phase 5 এখনও incomplete। Pending decisions-এর পরে blocked API/UI ও tests শেষ করে full regression আবার চালাতে হবে; Phase 6 শুরু করা হয়নি।

### Test history / runtime boundaries

Initial new browser testing found an exact-label issue on the Admin role select; explicit accessible names fixed it. The later expanded scenario and final full suite passed. A temporary Go test-source syntax error during incremental test addition was corrected before the recorded successful runs. Neither failed attempt was counted as a pass.

Browser fixtures seed existing report rows only in `lastbite_schema_test` to exercise approved investigation/moderation. This does not simulate or claim an implemented public report-submission policy. Before the final full suite, only isolated Redis DB 1 test rate counters were reset; native Redis DB 0, sessions, queues and native application data were preserved.

The approved subset has also been loaded into the existing local native backend using its unchanged database/configuration; `/health` returned database up/status ok. Policy-sensitive affected actions remain fail-closed. No migration, duplicate application database or native synthetic records were created. Test credentials/fixtures are not native Admin accounts.

### Exact owner decisions still needed

- **Public review visibility/aggregation:** immediate visible publication/counting, or an approval workflow? What happens to hidden-review contributions? No public policy was chosen on the owner's behalf.
- **Report submission/disclosure:** eligible reporter roles/verification, repeat/open-duplicate policy, and whether/what reporter or target notification may disclose. The existing report state workflow itself is already consistently documented and implemented.
- **Affected moderation:** when safety hiding or suspension affects Reserved Claims/published food, specify collection, cancellation/restoration, no-show and publication effects. The current gate is temporary protection, not a new permanent product decision.

Review edit/delete, automatic moderation thresholds/penalties, appeals, ML inference, payments, SMS and other excluded features remain deferred; no further approval is being inferred for them.

## Final approved policy implementation — 5 November 2026

This record supersedes the historical policy-pending sections above. Those sections and their test history are retained to describe the original partial increment. The owner approved all three pending policy groups; no additional approval was requested. Final verification is complete; the observed results and deployment limits are recorded below.

### Preserved foundation

The existing review eligibility/one-Claim uniqueness, private review form, Admin report queue/investigation workflow, warnings, account reactivation, encrypted outbox, secure sessions, Phase 3/4 stock restoration, pickup proof flow and permanent pickup-window advancement restriction were extended in place. No applied migration was edited. Git metadata is absent; no repository initialization/reset or fabricated commit was performed.

### Public reviews and ratings

- Valid Collected-Claim reviews publish immediately on the existing `visible` state. Creation still requires the active, verified owner and rejects duplicate creation with 409.
- Admin hiding requires a reason, locks the review, records protected append-only history and changes only visibility. Repeated hides are no-ops. Hidden reviews cannot be replaced, edited, deleted or unhidden through these APIs.
- Public lists exclude Consumer identity and Claim IDs. Database count/average use only visible reviews with Collected Claims, one contribution per review, one decimal place, and `null` average/zero count for an unrated Seller.
- The public paginated list/count/average share a repeatable-read transaction and stable date/ID ordering. Post pages load Seller aggregates in one batch query rather than a query for each post. No aggregate cache or fabricated rating is used.
- Public food details, shop profile and approved Seller dashboard display the real reviews. Admin navigation includes review inspection, visibility filters, hide reason, outcomes and history. Existing branding, themes and English UI are preserved.

### Reports and privacy

- Active, verified Consumers/Sellers can report valid posts/accounts; Admin ordinary reporting, anonymous reporting and self-reporting are rejected. The service derives reporter identity from the session and validates a trimmed reason of 1–100 characters.
- Migration 20 adds a nullable generated unresolved target ID and UNIQUE(reporter, target type, unresolved target). Open and in-review rows share the same uniqueness scope; terminal reports release it. Historical rows are preserved. Historical unresolved duplicates make index creation fail rather than being deleted or merged.
- Submission creates `open` and the generic reporter confirmation in one transaction. It never hides, suspends, cancels, warns or changes a rating.
- Existing begin-review/terminal resolution remains locked and audited. Resolution/dismissal queues one generic original-reporter update, without investigation notes or target details.
- Report Food Post and Report Seller actions are on existing food/shop surfaces. There is no global user directory. Report reason, loading/error/success, sign-in prompt and duplicate handling use existing components.
- Reporter IDs remain confined to protected Admin investigation. Submission/investigation/dismissal sends no target notification. Action-specific moderation emails contain no reporter identity or private evidence.

### Safety moderation, cancellation and transactions

- Temporary impact-policy gates were replaced by complete, synchronous atomic actions; success means all required mutations/outbox entries committed, not that a job was merely queued.
- Post hiding uses the existing Admin-capable post lock helper. It hides first, cancels all Reserved Claims, restores their stock through the Phase 4 helper exactly once and leaves hidden inventory unavailable. Collected/other terminal history and immutable snapshots remain unchanged.
- Seller suspension locks the complete affected set, suspends the account, revokes sessions, hides published Live/Sold-out posts and cancels Reserved Claims across the Seller's posts. Hidden stock never reopens. Draft/historical lifecycle data is retained.
- Consumer suspension cancels the Consumer's Reserved Claims and revokes sessions. Restoration reopens valid Sold-out inventory only when the Seller/account/approval/window/post state permits it. Hidden, expired or suspended/unapproved-Seller inventory stays unavailable.
- Compatibility design: the existing terminal `cancelled_by_provider` status is paired with a distinct durable `moderation_cancelled` Claim event and private `claim_moderation_cancelled` audit containing the moderation source/reason/actor. API `moderation_cancelled` is derived from that event and the UI displays “Cancelled by LastBite moderation,” never ordinary Consumer cancellation. No status ENUM migration was needed.
- All records for one moderation action share an audit request/operation identifier. Consumer and Seller generic cancellation notifications, status/post/audit writes and inventory restoration commit together. Dedupe keys and terminal-state checks protect uncertain-response retries.
- Account impact locks follow Admin → sorted Consumers → sorted Sellers/profiles → sorted Posts → Claims. Discovery is revalidated with current locking reads; changed sets trigger the existing whole-transaction retry. The transaction holds the same account/post locks used by reservations and pickup.
- Moderation and handover have a transactional winner: already-Collected history stays Collected; committed moderation leaves no affected Reserved Claim or usable handover proof. Consumer ticket credentials disappear for terminal moderation cancellations. No-show workers process only Reserved Claims and cannot overwrite committed moderation cancellations.
- Warnings do not cancel, hide or suspend. Reactivation does not unhide posts, recreate Claims, restore credentials/sessions or bypass email/Seller verification.
- No asynchronous moderation processor was introduced. An injected late outbox-write failure verifies atomic rollback followed by successful replay; there is no pending cancellation job whose queueing is mistaken for completion. Twelve-post/multi-Claim suspension is covered; sustained extreme-scale production load is a deployment validation concern.

### APIs added or completed

All paths retain `/api/v1`, standard errors and existing session/CSRF/rate protection.

| Method | Path | Behavior |
|---|---|---|
| GET | `/sellers/:id/reviews` | Public visible reviews, actual average/count, stable pagination |
| GET | `/admin/reviews` | Protected visible/hidden inspection list |
| POST | `/admin/reviews/:id/hide` | Required reason, idempotent hiding and audit |
| GET | `/admin/reviews/:id/history` | Protected review moderation history |
| POST | `/reports` | Verified Consumer/Seller reporting and transactional confirmation |
| POST | `/admin/posts/:id/hide` | Atomic hide and moderation cancellation |
| POST | `/admin/users/:id/suspend` | Complete Consumer/Seller consequences and session revocation |
| POST | `/admin/reports/:id/resolve` | Existing locked workflow plus generic reporter notice |

Existing own-review, Admin report/user/post reads, begin-review, warnings and reactivation routes remain in place; no duplicate routes were introduced.

### Database and local runtime

Native preflight verified the existing Workbench MySQL 8.0.42 instance at loopback port 3306, database `lastbite`, server UUID `YOUR_VERIFIED_SERVER_UUID`, version 19 clean. Users/posts/Claims/reviews/reports were empty and no unresolved historical duplicates existed. A single-transaction dump with routines/triggers was completed before migration at `<private-local-directory>/lastbite-before-phase5-final-20261105-094807.sql`.

The scoped forward-only runner applied **19 → 20**, clean. The updated schema checker returned **Verified=true**, UTC session, required indexes/FKs/CHECKs and all 16 domain tables at zero rows. No native synthetic records, data deletion, schema recreation, duplicate database or replacement MySQL Server was introduced. Migration down removes only its generated key/index; historical report rows are not deleted.

Native and isolated backend health checks both returned database up/status ok after loading the implementation. The regular frontend returned HTTP 200 at `http://localhost:3000`. Browser fixtures use only the existing isolated MySQL test schema and Redis DB 1. Native Redis DB 0 was not reset.

### Files changed in this finalization

Backend:

- [public_reviews.go](../internal/service/public_reviews.go): public aggregation, hiding, Admin inspection and report creation.
- [moderation_impact.go](../internal/service/moderation_impact.go): lock-set validation and shared moderation cancellation/restoration.
- [moderation.go service](../internal/service/moderation.go), [handler](../internal/handler/moderation.go), [router](../internal/router/router.go): complete approved operations and APIs.
- [market repository](../internal/repository/market.go), [Post model](../internal/model/market.go): real batch rating/count reads.
- [claims repository](../internal/repository/claims.go), [Claim model](../internal/model/claims.go): durable moderation source exposure without private evidence.
- [outbox](../internal/maildelivery/outbox.go): approved encrypted report/moderation templates.
- [migration 20 up](../migrations/000020_unresolved_reports.up.sql), [down](../migrations/000020_unresolved_reports.down.sql), [schema checker](../cmd/db-schema-check/main.go).
- [Phase 5 final integration tests](../tests/integration/phase5_final_test.go), [existing moderation tests](../tests/integration/moderation_test.go), [Claim fixture](../tests/integration/claims_test.go).

Frontend:

- [public reviews/report/Admin review components](../../frontend/src/components/public-reviews.tsx).
- [Admin moderation](../../frontend/src/components/moderation.tsx), [Admin shell](../../frontend/src/components/admin.tsx), [application/shop navigation](../../frontend/src/components/lastbite.tsx).
- [food details](../../frontend/src/components/food-details.tsx), [Seller dashboard](../../frontend/src/components/seller.tsx).
- [Claim types](../../frontend/src/lib/claims.tsx), [reservation/ticket UI](../../frontend/src/components/reservations.tsx).
- [expanded Chrome scenario](../../frontend/tests/claims.spec.ts).

### Verification history for this finalization

- Initial targeted Phase 5 tests passed (21.584 seconds). Expanded pickup/moderation race, rollback/replay and many-post tests passed (13.340 seconds).
- Full Go regression passed after public aggregation integration (113.783 seconds for integration). Later full Go regression with additional validation/concurrency tests passed (101.520 seconds for integration); `go vet ./...` passed.
- Frontend TypeScript, explicit ESLint scan of application/tests/config and Next.js production build passed. Test-selector changes were subsequently typechecked/linted again.
- The first expanded full Chrome attempt was 7/8: an Admin review selector matched repeated feedback from historical isolated fixtures. It was scoped to the actual Seller/Claim; the targeted scenario then passed (30.7 seconds).
- A subsequent full rerun exhausted isolated registration rate counters (HTTP 429), producing 5/8. This was an environment/fixture retry issue; no production security limit was lowered. Only exact hashed test rate-counter keys in Redis DB 1 were cleared before the final rerun. Native data/sessions/queues were preserved.
- Final verification outcomes and limitations follow below. No failed/interrupted attempt above is counted as passed.


### Final observed results and completion status

| Check | Actual result |
|---|---|
| Full `go test ./... -count=1 -timeout=10m` after operation-audit correlation and restoration edge cases | **Passed**, all packages; integration **131.887 seconds** |
| Latest `go test ./tests/integration -run TestPhaseFive -count=1 -timeout=5m` | **Passed**, **46.740 seconds**, including the final consistency adjustment allowing reports on already-public historical cancelled posts |
| `go vet ./...` | **Passed** after the full run and again with the exact final source |
| Frontend `tsc --noEmit` | **Passed** |
| Explicit ESLint scan: `src tests next.config.ts playwright.config.ts eslint.config.mjs` | **Passed** |
| `npm run build` | **Passed**, production compilation, TypeScript and static/dynamic page generation |
| Complete Chrome suite, isolated backend | **8/8 passed**, approximately **1.2 minutes** |
| Expanded Chrome Claim/review/report/moderation scenario on the exact final verified binary | **1/1 passed**, **28.7 seconds** |
| Native schema checker | **Version 20, clean, Verified=true**, preserved empty native domain tables |
| Native and isolated `/health` on final binary | **Database up / status ok** |
| Regular frontend | HTTP **200** on `http://localhost:3000` |

The final database-backed coverage includes visible/hidden averages/counts, concurrent hide/aggregate consistency, integer/optional-body/duplicate eligibility, database-enforced unresolved report uniqueness, different reporters/targets, terminal re-reporting, self/role/suspended/unverified validation, generic reporter notifications, post/Consumer/Seller safety cancellation, exactly-once restoration, immutable Collected/snapshot history, hidden/expired/suspended/unapproved-Seller reopening prevention, OTP/handover/no-show and two-Admin races, reservation-versus-suspension, cancellation-versus-suspension, many-post impact and late-failure atomic replay. Existing Phase 2/3/4 tests and permanent earlier-pickup restrictions remain passing.

The final Chrome scenario uses **real API submissions**, replacing the old report-row seed helper. It exercises both Report Seller and Report Food Post, duplicate rejection, public rating/count, Admin hiding and aggregate exclusion, a live Reserved Claim cancelled through Admin post hiding, the “Cancelled by LastBite moderation” ticket without credentials, and the preserved warning/account suspension/session revocation/reactivation flows. Native application data is never used as a browser fixture.

The exact final backend binary is running for the native and isolated environments with their respective unchanged infrastructure settings. The final audit operation links the parent moderation action and its affected post/Claim audit records with one durable request identifier. It does not expose that private history to reporters or public users.

**Verified and complete:** the approved Phase 5 MVP behavior and listed local regression checks. No policy-required moderation gate remains for the three approved actions. No required implementation is blocked or intentionally left unverified. Phase 5 is finalized for the local development environment; Phase 6 has not been started.

**Deployment-only work:** production SMTP credentials/TLS/deliverability, secure initial native Admin provisioning through the existing private CLI (no hardcoded/native test Admin was inserted), physical camera/device checks and sustained extreme-scale/load validation. SMTP transport is the existing safe development mail service locally; transactional outbox behavior and browser email flows were tested. External SMTP delivery remains at-least-once across an uncertain transport acknowledgement, while business event/outbox creation is deduplicated. No new background moderation processor or unverified pending cancellation job exists.

**Explicitly deferred:** review editing/deletion/unhide/appeals, automatic punishment thresholds, permanent bans, Seller Reliability Score, payments, delivery, ML, SMS, password reset and other excluded modules. Existing data, migrations 1–19, Redis native sessions/queues and completed modules were preserved.
