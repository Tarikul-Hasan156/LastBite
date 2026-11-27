# LB-FEAT-039 — implementation record

Status: **Implemented / Automated Verified / Owner Visual Pending / Owner Manual Pending**. This is LB-FEAT-039, not completion of the overall Phase 8M audit.

## Baseline and pre-implementation inventory

Inspected existing working tree on main at 50446bebc9bd40bcd8b0e7144290830b51a0741e: 139 existing modified/untracked entries, no staged changes. Preserve all previous Phase 8 work, including the targeted profile redesign and 250ms route transition. No database migration or deletion is planned.

| Category | Persisted source / existing API | User projection and timestamp | Admin access / pagination |
| --- | --- | --- | --- |
| Reservations | claims, claim_events; owner claims lists and private ticket | reserved always visible; collected_at, cancelled_at, no_show_at; persisted matching terminal event for legacy expiry | Full lifecycle metadata, no pickup credentials; combined bounded history |
| Notifications | notifications; /me/notifications | created_at, rolling 30 days; same scope for unread/read actions | Metadata only, no recipient/payload/provider credentials |
| Account timeline | admin_audit_logs; /me/moderation-notices | created_at; existing warning/reactivation whitelist retained | Account moderation audit rows, all time |
| Post edits | post_edit_logs; existing Admin edit-logs | No Seller edit-history listing endpoint found; current posts/editor excluded | Full persisted edit metadata; secure existing post audit detail |
| Reports | reports, admin_audit_logs; Admin reports | No ordinary owner report-history list exists; open obligations and submission workflow unchanged | Creation plus actual recorded moderation decisions; resolved_at is closure timestamp |
| Reviews | reviews and review moderation audit | Public rating/review and collected-owner follow-up excluded | Review metadata and actual moderation events |
| KYC | seller_verification_documents submission metadata, seller_verification audits | Current verification state excluded | Submission/decision metadata only; secure reviewer remains separate |
| Other audit | admin_audit_logs; /admin/audit-history | Not a user history source | Existing moderation history preserved within unified center; other audit category for uncategorized events |

The existing /admin/history renders Moderation history; the new center will replace that route while retaining the existing audit endpoint and Posts & Audit. Source records receive one category each, preventing the same audit row appearing twice in All. Direct owner tickets, review eligibility, current posts, KYC and enforcement continue using their original unrestricted authorized business lookups.

## Implemented owner visibility and exact timestamps

All windows are rolling `server UTC now - 30 * 24 hours`, inclusive `>=`; no calendar-month or browser-clock comparison. Claims and moderation use the existing injectable Market clock; Authentication has an optional server test clock for deterministic notification boundaries.

- Consumer and Seller ordinary claim lists call the new `ListRecent` projection. The original repository `List`, `Get`, `ByKey`, review ownership, price snapshots and lifecycle transaction lookups retain full data. Count/search/status/pickup-range predicates and page retrieval share the visibility predicate. Any `reserved` record remains eligible regardless of reservation age; other existing filters still apply normally.
- `collected` uses `collected_at`; all three cancellation statuses use `cancelled_at`; `no_show` uses `no_show_at`; `expired` uses the actual `expired_at` column introduced by migration 13. No `created_at`, `reserved_at` or generic `updated_at` fallback is used for terminal age.
- Where an authoritative terminal column is absent on a legacy row, the earliest persisted event transitioning into its current terminal status is used. Same-status later metadata events cannot extend visibility. A terminal legacy row with neither timestamp nor matching event is not assigned an invented completion date: it is excluded from ordinary recent history and remains available through authorized detail/Admin investigation.
- Consumer/Seller notifications use `created_at` for lists, category pagination, global visible-scope unread count, single-read and read-all. Private template allowlist and ownership remain. Hidden old notifications remain unread/stored where applicable; mark-all only affects eligible visible notifications. Admin notification access keeps its prior all-time behavior. The Header Bell consumes the same unread projection.
- Profile account timeline uses audit `created_at` and the existing exact `user_warning`/`user_reactivated` whitelist. Reason/ID/action/time remain the only four user-facing fields. Count and pagination use the same cutoff. Admin is exempt. Current suspension, session revocation and reactivation rules do not depend on this historical query.
- There is no Consumer/Seller report-history listing API in this repository. Report submission, private owner follow-up and all unresolved Admin obligations remain unchanged. Reports have real `resolved_at`; Admin displays genuine closure metadata/events, without imposing a user cutoff on its investigation queue.
- There is no Seller post-edit-history list endpoint: the existing edit-logs API is Admin-only. Seller Posts is operational management (including drafts/hidden/closed listings), not a historical audit feed; it and normal editing remain intact. Admin edit history stays all time. No new owner report/post-history subsystem was invented.

Consumer history and Seller order copy explain the 30-day scope; the Consumer profile count is labeled “Recent + active” rather than suggesting a lifetime total. No profile card, timeline design or Recent Notifications section was added. Deep links to legitimate owner tickets and collected-review follow-up retain their original authorization even when absent from recent lists; normal History navigation no longer obtains links to those hidden records.

## Admin architecture and actual coverage

Existing authenticated Admin middleware plus the service's `requireAdmin` protect both new GET endpoints:

- `/api/v1/admin/history`: category, parameterized literal search, actor role, status, recorded Action, date preset and bounded page. Fixed 20 rows/page; existing page validation bounds requests. No client-side unlimited merge. The existing seven moderation Action choices are retained alongside relevant new event types.
- `/api/v1/admin/history-entry?id=source:id`: exact safe record projection and at most 20 actual persisted events for the same typed target. A missing record returns 404; query failure returns an error, never successful empty data. Related events can be explored further by target ID in the main paginated list.

The repository uses a normalized SQL UNION ALL of explicit field projections, not SELECT *, and a read-only repeatable-read transaction for category counts and the page snapshot. Deterministic order is `occurred_at DESC, source:id DESC`. IDs include original source identity, preserving same-time distinct events. Each audit row is assigned exactly one category; “Audit” is the residual category, not a second copy of already categorized audit rows.

| Category | Actual persisted rows | Timeline meaning |
| --- | --- | --- |
| Reservations & Pickups | claim_events; a clearly labeled stored reservation record only when a legacy claim has no events | Real event timestamp/type/status, immutable quantity/price metadata; never OTP/QR |
| Notifications | notifications | Creation/delivery/read metadata; no invented delivery milestones |
| Account activity | user warning/suspension/reactivation audit rows | Actual recorded decisions and reason/status whitelist |
| Posts & edits | post_edit_logs plus post moderation audit rows | Field/version/material/actor metadata and allowlisted public post before/after values |
| Reports & moderation | report creation and actual report audit rows | Resolution time retained; legacy closure row uses resolved_at only when no report_resolved audit exists |
| Reviews & ratings | review creation and review moderation audit rows | Rating/reference/current visibility; public averages unchanged |
| Seller KYC | document submission metadata and genuine Seller decision audits | Document type/submission/archive timestamps only; secure reviewer remains separate |
| Audit | other persisted Admin audit rows | Existing recorded event metadata, not reconstructed fictional activity |

All time is unrestricted by the user 30-day policy. Date presets 30/90/365 days use authoritative server time; all-time removes that date predicate. Existing datetime output uses Asia/Dhaka and AM/PM. MySQL timestamps nested inside safe metadata are explicitly serialized with a UTC `Z`, including sent/read/closure/archive and legacy claim timestamps, so the existing readable-value renderer can apply Dhaka formatting correctly. Search supports summaries, source references, numeric actor/target IDs, with escaped LIKE wildcards. Role is genuinely attributed from the recorded actor's immutable account role; unknown/unrecorded actors are shown honestly and excluded from a specific role filter. Reporter identity is intentionally omitted from the general report feed; authorized investigation remains the existing separate workflow. Summary/category counts represent history records/events, not unique accounts or unique reservations.

## Privacy and functional preservation

The projection excludes notification payload/recipient/provider errors, password/session/refresh tokens, pickup secrets/proofs/verifiers, signing keys, private document storage keys/bytes and unnecessary contact information. Raw audit before/after objects are not returned: only recorded reason and prior/current status are projected. Post before/after values are restricted to known listing fields. Unknown fields receive no raw values. Existing Admin audit and secure KYC reviewer endpoints remain available under their original permissions.

History is read-only; no duplicate moderation mutations, destructive migrations, deletion query, purge job, Redis flush, database reset, key rotation, public deployment, Gmail or ML feature was added. Ordinary read actions retain CSRF/origin protections and owner scoping. Existing business state machines, atomic stock, snapshot/version policies, OTP/QR/handover, suspensions, KYC, report constraints, session enforcement and public reviews remain on their original paths.

## UI and deliberate reference differences

The existing Admin shell/branding is reused. History with Clock icon is placed after Posts & Audit. The new page supplies a cream/amber heading, toolbar, four real summary cards, eight category tabs, selected-row records table, real badges, combined pagination and right-side details/recorded timeline. Mobile uses record cards, horizontally scrollable tabs and a stacked nonmodal details panel; tablet stacks details. Detail selection moves keyboard focus into the labeled panel; Escape/Close restores the originating button. Loading/error/retry/empty states remain distinct. Dark theme, reduced motion and reflow are tested. The global LB-UX-038 transition implementation was not edited.

Intentional omissions: no Export (no approved secure export capability found), no sample totals/flagged metrics/growth/archived-category metric, no fabricated names/photos, no fictional validation milestones. Supported matching/reservation/account/category counts replace illustrative statistics. The existing 20-row page contract is retained rather than copying the reference's seven sample rows. Only the safe date presets are exposed; custom date inputs/export and a new analytics subsystem were not introduced. Safe related links open existing secure Admin workspaces rather than creating duplicate action screens. Actual historical actor/target IDs replace unavailable rich identity labels.

## Changed files

Backend: [owner claims repository](../internal/repository/claims.go), [claims service](../internal/service/claims.go), [notice repository](../internal/repository/moderation.go), [moderation service](../internal/service/moderation.go), [Authentication clock](../internal/service/authentication.go), [notification projection/actions](../internal/service/account_updates.go), [Admin history repository](../internal/repository/history_center.go), [Admin history service](../internal/service/history_center.go), [Admin history handler](../internal/handler/history_center.go), [Admin route registration](../internal/router/router.go), [new integration tests](../tests/integration/history_center_test.go).

Frontend: [History Center](../../frontend/src/components/history-center.tsx), [Admin integration](../../frontend/src/components/admin.tsx), [History navigation](../../frontend/src/components/lastbite.tsx), [scoped history CSS](../../frontend/src/app/globals.css), [Consumer count label](../../frontend/src/components/account-reference.tsx), [Consumer history scope copy](../../frontend/src/components/reservation-ui.tsx), [Seller scope copy](../../frontend/src/components/seller-orders.tsx), [new browser tests](../../frontend/tests/history-center.spec.ts), [preserved moderation Action regression adapted to the unified API](../../frontend/tests/phase8d.spec.ts). Its existing post lookup/before-after assertions and warning Action/reason checks remain, with an additional explicit detail selection. All pre-existing working-tree modifications are retained. No migration/dependency change was introduced by this feature.

## Verification log and corrections

- Initial backend internal unit tests passed; initial TypeScript and scoped ESLint passed.
- Initial three deterministic history integration tests passed: exact cutoff/status timestamps, old active reservation, count/search/page/ownership, read persistence/hidden rows and private Admin projections.
- Initial browser run: 3 passed / 4 failed. One newly authored search fixture selector exposed a real mixed-control label ambiguity; the input now has an explicit accessible name and separate search button. Other failures were newly authored test selector mistakes: Next's extra route-announcer alert, the actual Toggle color theme name, and confusing the standard empty error.details object with a leaked history record. Tests now target the actual controls and require the precise unauthenticated error with no items/record payload. Focused rerun: 7/7 passed, 17.7s; no existing assertions weakened.
- First full Go run before the five new tests passed all packages (integration 196.326s). A subsequent full run with the new HTTP fixture failed one new fixture: the existing role-immutability trigger correctly rejected changing a Consumer into a Seller. The fixture now inserts distinct synthetic immutable-role accounts. Its first targeted correction also exposed an incorrect total expectation because real verification notifications are valid preserved history; the assertion now checks the exact Account category rather than ignoring those records. A final clean full run is tracked separately below.
- The complete isolated Playwright suite includes real Admin authentication/API/refresh plus the previous auth, lifecycle, KYC, reviews/reporting, profile and transition regressions. Final counts, production checks and preservation are recorded in the final addendum.

Subsequent visual/regression corrections:

- Actual isolated real-API screenshots exposed raw UTC nested metadata text and an overflowing long cancellation badge. Only the new projection serializes those metadata dates with an explicit UTC zone, and scoped badges now wrap within their column. Added real SQL UTC serialization/instant assertions and browser Dhaka/long-badge geometry checks; actual original record timestamps are preserved.
- Full isolated browser run: **136 passed / 1 failed out of 137, 17.0m**. The pre-existing Phase 8D test correctly detected that its moderation Action filter was absent from the first unified UI. The feature now preserves that Action filter, with parameterized server filtering. The old test is adapted to the new safe list/detail response contract; it still selects `user_warning`, asserts the query value, checks the actual warning reason and forbids raw preformatted JSON. No assertion was removed to obtain a pass.
- The first HTTPS regression had the same missing Action failure: **119 passed / 1 failed out of 120, 6.8m**. It is separate from the later clean final production run, not silently counted as a pass.
- Follow-up focused browser regression including the old Action test: **8/8 passed**, 1.3m. Final real-API/History/Action run: **9/9 passed**, 31.1s, including actual isolated Admin login, all-time data, refresh, Action filtering and sent timestamp normalization. Both intercepted fixture and real isolated-API screenshots are explicitly distinguished.
- A new timestamp test initially selected the newest general notification, whose `sent_at` was legitimately null, instead of its intentionally sent fixture. The test now searches its exact supported template and validates type/UTC instant explicitly; the corrected final five focused SQL tests passed in 16.398s. The earlier full Go fixture-role/count failures remain documented above.
- A clean full Go execution reached **186 test/subtest passes, 0 failures, 0 skips** (integration package 549.967s). A final exact-source full rerun after the Action/metadata additions is recorded below. No existing authentication, lifecycle, report/review, backup, Redis, KYC or audit assertion was weakened.

## Protected staging evidence

Only loopback `https://localhost:3443` is refreshed using the existing guarded runbook. Each refresh takes a private ignored full staging backup, validates isolated/Mailpit-only config, preserves MySQL/Redis/Mailpit identities, compares exact business/audit data, protected accounts/Seller/KYC metadata and drafts, then checks schema cleanliness. Migration 23 remains clean/verified; no native `lastbite` operation is performed.

The first completed refresh's independent private comparison found all business/history/account/KYC/notification tables equal, zero removed/changed/new session rows and valid unchanged session chains. Private SQL contents and credentials were not printed. Final refresh evidence is added below after completion.

## Owner acceptance still pending

Check Consumer recent history/active reservations, Seller all-active plus recent-terminal orders, visible-scope Header Bell/read-all, real profile reasons and current restrictions. In Admin, verify History after Posts & Audit, all-time old records, all eight supported source categories, search/filter/page/details, genuine recorded timeline and secure related workspaces. Compare the attached reference against desktop, phone portrait/landscape, tablet, dark and actual 200% browser zoom. Automated reflow is not physical-device or full accessibility certification. No Owner Visual/Manual Acceptance or whole Phase 8M completion is claimed.

## Final verification and handoff

| Check | Actual final result |
| --- | --- |
| Exact final-source full Go | **186 test/subtest passes, 0 fail, 0 skip**; integration package 435.750s. Final Action filtering and UTC metadata assertions included. |
| go vet ./... | Exit 0 |
| TypeScript / full ESLint | Exit 0 / exit 0 |
| Guarded backend/frontend production build | Passed; local loopback staging only; migration 23 clean/verified |
| Complete isolated browser run | Historical run **136/137 passed**, one missing Action-filter regression; corrected without dropping its functional assertions, then included in clean targeted and final production suites below. A clean 137-case rerun is not claimed. |
| Final History + existing Action regression | **9/9 passed**, 31.1s, including actual isolated Admin login/API/action/date/refresh |
| Exact final-build trusted HTTPS regression | **120/120 passed**, 6.0m; approved Consumer/Seller/profile/Admin/KYC/food/discovery/review/report/auth and global 250ms transition cases included |
| Final top-framed screenshot/UI rerun | **7/7 passed**, 50.7s, on trusted HTTPS |
| Additional isolated real API recapture | A concurrent capture attempt hit its unchanged 30-second test timeout; separate unchanged rerun **1/1 passed**, 11.7s. No assertion/timeout was relaxed to obtain a pass. |
| Trusted HTTPS/origin smoke | **10/10 passed** after final build; no owner login/reset |
| Data preservation | All protected business/account/history/KYC/notification tables equal in each checked refresh interval; zero session rows removed. The two later comparisons each observed one valid same-user refresh-token successor rotation, not session reset/revocation by this task. Signing keys and protected baseline hashes unchanged. |
| Final Git | **146 status entries vs 139 baseline, 0 staged**; main / 50446bebc9bd40bcd8b0e7144290830b51a0741e unchanged. Seven new feature/report/test files; prior working changes retained. No reset/revert/clean/commit/push. |

Final visual evidence, captured from actual application renders (not generated mockup images):

- [Reference vs final HTTPS implementation](../../../tmp/lb039-production-visual/admin-history-comparison.png).
- [Final desktop](../../../tmp/lb039-production-visual/admin-history-desktop.png), [mobile](../../../tmp/lb039-production-visual/admin-history-mobile.png), [tablet](../../../tmp/lb039-production-visual/admin-history-tablet.png), [dark](../../../tmp/lb039-production-visual/admin-history-dark.png).
- [Loading](../../../tmp/lb039-production-visual/admin-history-loading.png), [empty](../../../tmp/lb039-production-visual/admin-history-empty.png). These controlled presentation states use intercepted synthetic response fixtures; they are not owner database records.
- [Authenticated isolated real-API all-time records](../../../tmp/lb039-visual/admin-history-real-api.png) and [real sent-notification metadata/Dhaka detail](../../../tmp/lb039-visual/admin-history-real-api-notification.png). These use the attested separate test database and existing synthetic Admin, never an owner account. Real data-source counts and recorded target timelines are shown honestly.

The reference/application comparison and individual desktop/tablet/dark/real-API captures were inspected. Long status labels remain within their columns; source metadata dates now show Dhaka AM/PM; supported categories/records/details replace illustrative sample content. Existing Admin branding/navigation dimensions and the fixed bounded page contract explain intentional visual differences. Owner visual acceptance remains pending.

Task-created isolated API 18080 and dev frontend 3001 were stopped after process identity verification; neither port remains listening. Owner HTTPS **3443 remains listening**. All test stores/media/history and protected services were retained. No native database, Docker volume, Redis keyspace or signing key was reset. No dependency upgrade/public edge/SMTP change was introduced; existing separately tracked framework maintenance remains outside this feature.

**Blocked:** none for the implemented scope. **Failed:** earlier runs explicitly documented above, with corrections and separate retests. **Owner Manual / Visual Pending:** the acceptance checklist above.

Final post-report source scan: **347 eligible files**, comparison against **14 actual private credential values: zero matches**; private visitor/runtime hostname and private-path comparisons clear; **Gitleaks: zero findings**. Protected baseline hashes and 43 baseline migration-directory entries remain unchanged. No credentials, private dumps or owner screenshots were added to source or this report. Final TypeScript/full ESLint were repeated after the screenshot framing-only test adjustment, retaining the same passing assertions.
