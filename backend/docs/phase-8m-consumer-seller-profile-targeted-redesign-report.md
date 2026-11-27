# Targeted Consumer & Seller Profile Redesign

Date: 2026-11-21. This report concerns only Reference A (Consumer Your Profile) and Reference B (Seller Personal Account). **It does not mark the overall Phase 8M audit complete.** No Phase 8M Audit Dashboard was created. Implementation/automated evidence and Owner Visual/Manual Acceptance remain distinct.

## Repository state and interrupted-task continuation

Repository `D:/LastBite/lastbite`, branch `main`, HEAD `50446bebc9bd40bcd8b0e7144290830b51a0741e`. Original task baseline: **135 Git status entries, zero staged**. Source/test hashes and status were saved in `../../../tmp/phase8m-profile-baseline/` before edits.

After the reported transport interruption, the existing partial timeline, profile renderings and scoped CSS were inspected and retained. Implementation was resumed, not recreated. The current Git diff includes older Phase 8A–L work; those changes were not attributed to this targeted task or discarded. No reset/revert/clean/stash/commit/push was performed.

The two original supplied images, Phase 8H/8L reports, existing `/profile` role rendering, authenticated moderation-notice SQL/handler/service, account/auth clients, Seller destinations, installed Next use-client documentation, responsive/dark CSS and tests were inspected. No new profile route, dashboard, runtime backend feature, migration or dependency was introduced.

## Reference A — Consumer Your Profile

The existing Consumer `/profile` now contains a full-width structured Account Status timeline followed by Personal Information and Account Security cards, then compact Order History/Saved Food cards. It retains the approved cream/amber/charcoal system, initials avatar, actual name/email/Consumer role, actual email verification, personal-information link, real sign-out and existing single-use password-reset client.

The existing actual total/active reservation counts, loading/unavailable states, retry and active/history navigation remain. Counts are compact rather than replaced by illustrative statistics. Saved Food still displays its actual browser-local count and “Saved on this browser”; no server favorites/sync feature was invented. Consumer Notifications remain outside this profile in the existing Header Bell/Notifications Center. No Recent Notifications section was added.

The public/personal information and security subpages retain their original identity component and rendering. The new profile-only identity component avoids redesigning those approved screens.

## Reference B — Seller Personal Account

The same existing `/profile` route delegates Seller rendering to `SellerPersonalAccount`. It shows the actual authenticated personal name/email, initials, truthful verified/unverified email label, Seller role and real sign-out. It does not fetch/display a public Shop name, personal KYC fields, document previews or internal metadata in the identity card.

Account Updates spans the full width. Identity and shortcuts are balanced columns on desktop and stack on mobile. Two distinct reactivation records remain two rows, even when their action/title resembles one another.

All five shortcut destinations were checked against current routes and clicked in focused tests:

| Shortcut | Existing destination |
|---|---|
| My Shop | `/seller/profile` — the Seller workspace's existing My Shop destination |
| Shop Details & Business Verification | `/seller/profile#business-verification` — existing anchor verified in the Shop component |
| Food Posts | `/seller/posts` |
| Orders and Reservations | `/seller/orders` |
| Account Security | `/security` |

No new Shop dashboard/route was created. Seller personal identity remains separate from private business management and the public Shop. Admin fallback rendering is preserved.

## Shared timeline and existing API

[AccountStatusTimeline](../../frontend/src/components/account-status-timeline.tsx) reuses authenticated `GET /me/moderation-notices?page=N`. Current handler obtains the account ID from authenticated middleware; the frontend never submits another user's ID. The repository already scopes by `entity_type='user' AND entity_id=?`, orders newest first (`created_at DESC,id DESC`) and returns bounded pagination/total. Runtime backend code is unchanged.

Each row contains its actual returned reason and timestamp, a mapped event title, semantic badge, appropriate icon, colored card and timeline connector. Returned rows are sorted by valid timestamp within the server page without filtering the partially loaded dataset or merging separate IDs. Previous/Next preserve the existing 20-record page contract and total. Owner-keyed rendering resets timeline state when authenticated identity changes. No private event cache/local storage was introduced.

The current owner-approved endpoint returns **warnings and reactivations only**. It intentionally does not return suspension/internal audit details. That boundary was preserved rather than widening backend disclosure for a visual reference. Defensive rendering supports a red suspension style if that action is legitimately supplied by an approved contract in future; its styling is exercised only with a synthetic UI fixture. Unknown actions are neutral “Account update”, never automatically classified as a successful reactivation. No actual suspension history was fabricated or inserted into owner staging.

Events are historical records, not a current-status assertion. Titles/timestamps convey that distinction, and an explicit screen-reader note states that the historical updates do not describe current account status. No invented current Active/Suspended state is derived from an old event.

Dates are consistently formatted in **Asia/Dhaka, DD/MM/YYYY, 12-hour AM/PM with seconds**. Invalid/missing timestamps say “Timestamp unavailable”; missing reasons say “No description provided”. Invalid response collections show an error/retry rather than a false empty state. Untrusted reasons are React text with preserved line breaks/wrapping, not HTML. Only approved action/reason/date fields are rendered; additional actor/internal fields are ignored.

Loading, compact empty, error/retry, long descriptions and many records are covered. The empty panel stays compact instead of becoming a large blank white card.

## Scope and modified files

Existing production files changed:

- [account-reference.tsx](../../frontend/src/components/account-reference.tsx): targeted Consumer layout/identity and independent Seller personal-account component; existing reset/sign-out clients reused.
- [account-center.tsx](../../frontend/src/components/account-center.tsx): delegates only Seller personal-profile rendering; existing routes/Admin fallback remain.
- [globals.css](../../frontend/src/app/globals.css): appended profile-only `.am-*` styles and scoped overrides for inherited spacing. No global modernization.

New files:

- [account-status-timeline.tsx](../../frontend/src/components/account-status-timeline.tsx): shared owner timeline and profile-specific identity rendering.
- [phase8m-profile.spec.ts](../../frontend/tests/phase8m-profile.spec.ts): eight focused functional, privacy, screenshot and responsive checks.
- [phase8m_profile_test.go](../tests/integration/phase8m_profile_test.go): isolated test-only verification of the unchanged SQL projection, pagination, distinct events and cross-account/internal-field isolation. No production Go source change.
- This report.

Baseline hash comparison confirms no existing source/test changes outside the three production files above. Food Details, discovery, saved/public Shop, reservations/tickets, Seller dashboard/orders/posts/KYC, Notifications, login/register/recovery/security, Admin, reviews/reporting and [LB-UX-038](../../frontend/src/components/route-transition.tsx) are preserved. Other profile subpages retain their original shared identity rendering; styles are scoped to the two redesigned profile roots.

## Visual comparisons and accessibility

Each reference is captured independently from the actual running application using intercepted synthetic authenticated API fixtures. Illustrative names/emails/reasons/timestamps from the attachment are not inserted into product code or owner staging. Desktop captures use the real `main` element because the provided references show page content without the unchanged global Header; mobile full-page captures also show existing navigation.

| Reference | Final comparison | Status |
|---|---|---|
| A Consumer | [Original / actual Consumer Profile](../../../tmp/phase8m-profile-production-visual/A-consumer-profile-comparison.png) | Implemented; Owner Visual Pending; Owner Manual Pending |
| B Seller | [Original / actual Seller Personal Account](../../../tmp/phase8m-profile-production-visual/B-seller-personal-account-comparison.png) | Implemented; Owner Visual Pending; Owner Manual Pending |

Initial screenshot inspection found inherited paragraph margins, heading minimum height and security-card gaps making the profiles unnecessarily tall. Actual DOM geometry was measured, and overrides were confined to these profiles. Event cards/heading spacing were compacted; existing real counts remain readable. Names, actual reasons, uppercase AM/PM, retained Consumer counts and available metadata cause intentional differences from the illustrative references. The design is not claimed pixel-identical or owner-accepted.

Light/dark desktop, 390px mobile, 320px portrait and 844px landscape are exercised. Long emails, long unbroken reasons, unknown/missing fields, keyboard focus/Enter navigation and 200% root-text reflow are tested. Badges convey status through labels/icons as well as color. Shortcuts have touch targets and visible focus; event timestamps wrap rather than clip. Timeline rows have no additional animation, and reduced motion is honored. Existing global 250ms page motion is unchanged.

Browser-emulated reflow and 200% root text are not a claim of physical-device or actual browser-zoom acceptance; those remain owner checks.

## Tests, failures and fixes

- Two early eight-test attempts failed with connection refusal because the Next dev process stopped for its existing dependency advisory reminder. The exact dev command was retried and explicitly continued after the reminder. No framework/package upgrade was performed in this targeted task.
- First live focused run: **7 passed, 1 failed**. The Seller shortcut test asserted the URL synchronously before client navigation finished. It now waits for the exact expected pathname/hash; destination checks were not broadened or removed.
- Final focused profile suite: **8/8 passed**, 44.9s. Covers both references, all required links, actual data/time, duplicate-looking but distinct events, empty/loading/error/malformed states, long/XSS text, pagination, owner changes, verified/unverified email, guest/role protection, both sign-outs, reduced motion, keyboard and responsive geometry.
- Real isolated SQL projection test: **1/1 passed**, 3.809s. Own three events paginate independently, two reactivations remain distinct, another account's reason is isolated, an unrelated owner sees zero events, and only four approved projection fields are returned. Synthetic records are confined to the existing per-test temporary-schema harness.
- TypeScript and full ESLint passed. `go vet ./...` passed. Runtime backend code/schema did not change, so a full Go suite was not represented as newly executed.
- Full browser regression, protected production build/reference suite and final security evidence are recorded in the addendum after execution.

No existing test assertion was weakened. Older Phase 8H profile count/error/navigation assertions remain intact.

## Protected local staging

Owner frontend remains `https://localhost:3443`; native `lastbite` is not targeted. The existing guarded local runbook backs up staging, compares data-service identities, accounts, KYC metadata, drafts and exact business/history data, then checks migration cleanliness. A separate private semantic session comparison permits only valid same-user refresh-token rotations, rejects removed/unrelated session changes, and never prints token data. This avoids falsely treating a normal live session rotation as an immutable-record failure while retaining the integrity check.

No owner account/event was created or changed for screenshots. State-changing automated tests use the attested isolated API/MySQL harness and fresh test rate namespace; no owner/native reset, Redis flush, volume/media deletion, key rotation, history deletion, real Gmail, Cloudflare, public deployment or ML work is performed. Existing uncommitted changes are retained.

The previously recorded Next advisory remains an existing separately scoped maintenance item; dependencies/security clients were not changed. Dev reminder instructions did not expand this task's scope.

## Final verification addendum

Executed final checks and separate follow-up results are recorded below; they are not combined into a misleading clean full-run total.

- Full isolated Playwright: **128 scenarios executed; 127 passed, 1 failed**, 9.4 minutes. The unchanged Homepage hydration test's theme-toggle assertion expected light but observed dark. It passed on an unchanged independent rerun (**1/1**, 6.5s). No global theme code or existing test assertion was changed; a cause was not claimed from this non-reproduced observation. The final HTTPS suite below rechecks the same hydration test successfully.
- Initial protected HTTPS run: **109 passed, 3 failed**. The refresh helper had changed the shell directory to the repository root; existing upload/KYC tests could not find their relative synthetic fixtures. The launcher now explicitly restores the frontend directory. Existing tests and fixture/security assertions were retained, not weakened; the final run includes all three successfully.
- Measured small light-theme status badges initially had **3.54:1 warning / 3.74:1 reactivated** foreground/background contrast. Only profile badge text was darkened, preserving the event palette/layout. A ninth focused test now checks warning/reactivation/suspension/neutral labels in **both light and dark themes at least 4.5:1**. It passed independently (**1/1**, 8.9s) and in the final production suite.
- Final guarded frontend/backend **production build passed**. Final trusted HTTPS reference regression: **113/113 passed**, 5.6 minutes, including all nine focused profile scenarios plus the previously approved Food Details, reservation, Seller, Account/Auth/Notifications, Admin/KYC, discovery, review/report and LB-UX-038 selections. Real owner mutations are intercepted; the actual unauthenticated account-history GET is checked for 401. A clean 129-case full run is not claimed; full-run and follow-up counts remain separate.
- Final **TypeScript and ESLint exit 0; Go vet exit 0**. Real isolated profile projection test remains **1/1 passed**. Trusted local HTTPS smoke **10/10 passed**: TLS, CSP/HSTS, camera origin, private endpoint denial, hidden operations, Secure host-only SameSite Strict CSRF cookie and forged-origin rejection. No owner account login/reset was performed for these checks.
- Final private comparison: **all business/history/account/KYC/notification tables equal**, **zero session rows removed**, zero session changes/new tokens in the final build interval, valid session chains. MySQL/Redis/Mailpit identities are retained; schema checker confirms **migration 23, clean, verified**. Signing keys and protected baseline files remain unchanged. Native `lastbite` was untouched.
- Both original/application comparison sheets were regenerated from the final HTTPS build and inspected independently, together with their mobile/dark captures. A retains real Consumer counts and local Saved Food information; B retains distinct genuine events and five real destinations. No sample identity/history was inserted into owner staging. Both are **Implemented / Automated Verified**, with **Owner Visual Pending / Owner Manual Pending**.
- Final Git: **139 status entries (baseline 135), zero staged**, branch/HEAD unchanged. Existing runtime source differences are limited to the three profile-related files listed above; newly added component/test/report files are explicit. No reset/revert/clean/commit/push. Existing security maintenance remains separately scoped; no dependency change was made.
- Working-tree prebuild secret scan: **340 eligible files, 14 known credential comparisons, zero matches/private visitor hostnames/private paths; Gitleaks clean**. Protected hashes and 43 migration files preserved. A final post-report scan is also executed before handoff.
- Task-created isolated API (18080) and dev frontend (3001) were stopped after executable/command identity verification. Both ports are no longer listening; owner loopback HTTPS **3443 remains available**. No test database, Redis namespace, media, volume or historical evidence was deleted.

## Owner acceptance pending

Inspect Consumer `/profile` against A and Seller `/profile` against B independently; verify your actual event reasons/timestamps, five Seller destinations, Consumer shortcuts/reset/sign-out and both email states. Retest keyboard, physical phone portrait/landscape, light/dark and actual 200% browser zoom. Existing API history visibility is preserved; unavailable suspension records are not fabricated. No overall Phase 8M audit completion or Owner Acceptance is claimed.
