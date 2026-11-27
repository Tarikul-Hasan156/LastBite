# Phase 8 — Remaining non-ML work and ML handoff roadmap

## Phase8D current handoff — 14 November 2026

See [implemented register/final evidence](phase-8d-global-frontend-modernization-report.md) and [new grouped owner retest](phase-8d-owner-manual-retest.md). Approved recovery/notifications/Seller search/Admin history/global UI extend the older117-row matrix; no completion percentage or invented matrix inflation. Previously confirmed owner Batch18 and8C passes remain preserved.

Next: desktop8D retest, Seller Today/search, actual eligible cross-city coverage, separately approved physical access for M25/M26/M35/mobile stability, and legal/operational gates. **ML/public deployment remain blocked pending acceptance**. Older Pending worksheet wording does not revoke owner-reported Passed results.

## Phase 8B current next steps — 8 November 2026

Current [matrix](phase-8-non-ml-functionality-audit.md): **117 criteria, 105 V / 12 U / 0 P / 0 M**. Eleven former partial/missing scoped implementation requirements are resolved by approved decisions and current automated evidence. See the [implementation report](phase-8b-implementation-report.md) for exact tests, failed attempts and boundaries. This is not a completion percentage or manual acceptance.

1. Verify the final local staging evidence in the implementation report, then run the [37-case owner manual checklist](phase-8-owner-manual-testing-checklist.md) in dependency order. All actual owner outcomes remain Pending or Blocked; never infer Passed from automation.
2. Resolve any owner-reported bug with reproduction → minimal fix → regression → owner retest; preserve accounts, audit history and approved transaction rules.
3. Arrange separately approved trusted phone HTTPS before physical QR/OTP/mobile Seller/Admin/long-session tests. No tunnel or LAN access was activated here. Existing Cloudflare session expiry is unresolved and distinct from LastBite authentication.
4. Obtain reviewed legal/privacy/retention/contact policies and remaining operator monitoring/backup/capacity decisions. Clarify mandatory explicit consume_by or a new deadline eligibility cutoff only if desired; current nullable compatibility policy changes neither legacy deadlines nor availability.
5. Plan non-destructive independent test-secret compatibility/migration and compatible lint-chain dependency maintenance; no owner key rotation or forced dependency upgrades. Current Go scanner has zero reachable findings but three module-only advisories; this is not zero advisories.
6. ML remains **BLOCKED** until agreed implementation, verification and actual owner acceptance gates are satisfied. No ML work, public deployment, paid service, Git commit/push or hosted CI dispatch.

## Phase 8A historical roadmap — superseded implementation gaps

The following original gap/gate descriptions are retained as the audit baseline. PH8-G01 through G09 required portions, S01 loopback binding, B08 gallery/badge and the six approved policies now have implementation evidence in the current report. G10 optional favorites scope remains optional; G11 legal, test-key compatibility, dependency follow-up and manual/operational acceptance remain open. Historical missing-implementation language below is not a current defect claim.


তারিখ: ৭ নভেম্বর ২০২৬। [Audit matrix](phase-8-non-ml-functionality-audit.md): **117 criteria**, **94 V / 12 U / 8 P / 3 M**। এটি scoped evidence count, feature-completion percentage নয়। [Current test report](phase-8-non-ml-test-report.md) ব্যর্থ attempt ও final ফলাফল আলাদা রাখে। **ML development এখন শুরু করা যাবে না।**

## Acceptance gates

| Gate | Current assessment | Pass করার সুনির্দিষ্ট শর্ত |
|---|---|---|
| A — Requirements | **Partial** | Every current non-ML criterion traced; P16/S12/B05/U04 and technical deviations need explicit decisions/approved exceptions, not silent waivers |
| B — Functional | **Partial** | Complete mandatory browse filtering, public-data SSR/cache contract, required detail/dashboard UX and agreed safety warning behavior; all mandatory role journeys accepted |
| C — Security | **Scoped automated checks pass; broader acceptance conditional** | No unresolved confirmed P0/P1 application defect; complete password-policy decision, environment hardening, fresh advisory review and risk acceptance; no weakened controls |
| D — Data integrity | **Passed for current automated scope** | Preserve demonstrated transaction/idempotency/stock/snapshot/moderation tests; actual physical handover/manual data checks still F |
| E — Automated testing | **Passed for current automated scope** | Full Go/vet, final frontend checks and fresh-scope **14/14** browser suite passed; prior failures/investigations retained in evidence. This is not manual/physical acceptance |
| F — Manual/physical | **Pending** | Owner completes exact Consumer/Seller/Admin/camera/QR/OTP/accessibility checklist with observed outcomes |
| G — ML handoff | **Blocked** | A–F satisfied for agreed non-ML scope; ML is actually the only remaining major implementation workstream |

No confirmed unresolved application **P0/P1** was found in the current regressions. Required missing/partial work still blocks full functionality even when its operational severity is P2. External infrastructure failures are tracked separately; a passing API test does not override Gate F or production readiness.

## Prioritized issue and decision register

| ID / priority | Feature, source and repro/evidence | Root cause / minimal next work | Acceptance criteria and dependency |
|---|---|---|---|
| **PH8-G01 / P2 / required** | Browse filters; PRD BRW-02, UI §9.1. Inspect Filters: no Sell-only, city or pickup-range input; API lacks pickup predicate | Add agreed existing-source filters across typed model, validated handler, parameterized repository and current UI | First approve pickup overlap/start/end semantics and current-city scope; synthetic boundary/multi-day/API/UI pagination/invalid-input tests pass; no stock rule changes |
| **PH8-G02 / P2 / required** | Public-data SSR; TRD §10. A known synthetic food title is absent from raw homepage/detail HTML | Current `useResource` fetches after mount; add safe server initial data without duplicating auth/cookies or breaking hydration | Raw HTML contains correct public data, excludes hidden/private/expired listings; SSR failure/refresh/hydration/backend-availability tests; preserve design |
| **PH8-G03 / P2 / technical contract** | Browse Redis cache; TRD §14. List currently reads SQL without cache | Implement safe bounded public cache/invalidation or obtain explicit approved technical waiver | No stale availability/privacy after reserve/edit/cancel/moderation; concurrent invalidation/outage tests; do not weaken DB authority or infer waiver from a fast sample |
| **PH8-G04 / P2 / decision** | Safety approach warning; PRD §8.5. Only cooked/room-temp >4h warning exists | Owner defines consume-within anchor, approaching lead time and timezone boundaries | Approved rule + deterministic boundary tests + English display; existing declared information and disclaimer preserved |
| **PH8-G05 / P2 / security decision** | Common-password rejection; TRD §11. Registration checks length/bcrypt but no common-password set | Approve specific deny-list/source/update policy; add server validation and appropriate generic form error | Common/length-bound/Unicode-byte tests; do not invent unsupported complexity or leak account existence |
| **PH8-G06 / P3 / UX decision** | Protected route: `SessionGate` renders inline Sign in required instead of TRD automatic redirect | Owner accepts inline UX or approve a safe role-aware redirect preserving `next` validation | No open redirect/redirect loop/public Admin nav; role/auth E2E tests; backend remains authority |
| **PH8-G07 / P2 / required UX** | UI §9.6 Seller Today shows recent posts/reviews; schedule lives in Orders, daily summary absent | Connect agreed day's pickup schedule and lightweight actual counts on the intended screen | Today/Dhaka boundary, pending/approved states, empty/loading/error and mobile tests; no invented analytics dashboard |
| **PH8-G08 / P3 / required UX** | UI §9.1 last-chance strip queries three soonest posts regardless of two-hour bound | Implement approved two-hour pickup-end scope with complete timestamps | Exact boundary/current-window tests; no arbitrary hour-only sort; minute precision already fixed PH8-B04 |
| **PH8-G09 / P2 / existing UI limitation** | Shop component fetches global first 50 then filters Seller. With >50 other newer posts, an older eligible shop listing is omitted | Scoped public Seller-filtered/paginated retrieval rather than client-only first-page filtering | Multi-seller >50 synthetic fixture test; account eligibility/public media privacy preserved. Runtime volume repro not executed here; source limitation confirmed |
| **PH8-G10 / P3 / optional convenience** | Saved filter only examines current browse page; a saved item outside it is omitted | Owner decides supported saved-food scope/persistence; then safe complete retrieval if required | Page-crossing saved/unavailable item tests; excluded from mandatory P0 count unless explicitly approved |
| **PH8-G11 / P2 / policy/legal** | Basic Terms route explicitly says production policy not finalized; PRD §9.5 | Owner supplies reviewed terms/privacy, data contact and retention decisions | Qualified review plus accessible English publication; do not fabricate legal promises or delete retained data |
| **PH8-S01 / P2 / development environment** | Inherited test listeners bind all host interfaces; actual LAN/firewall reachability unknown | Explicit test listener binding/environment isolation; verify independent test secrets without automatic owner-key rotation | Loopback-only test listeners, owner/native/staging untouched, same rate limits; dedicated-device access separately approved |
| **PH8-S02 / P2 / development dependencies** | Current full npm audit: 8 moderate lint-chain findings; runtime 0 | Plan compatible lint/dependency updates in a separate reviewed change | Fresh audit improvement plus tsc/lint/build/E2E; no unsafe major downgrade, audit suppression or unrelated upgrade |
| **PH8-S03 / pending security check** | Fresh Go vulnerability scan not executed; historical Phase 6 scan insufficient for current certification | Use approved existing/verified scanner and current advisory database | Record reachable versus module-only exposure and actual tool result; do not claim historical findings resolved |
| **PH8-I01 / P1 infrastructure, not app defect** | Owner observed protected Cloudflare session expires in about five seconds, resembling issue #1752 | Supported upstream diagnosis/fix or separately approved secure alternative | Stable real external authenticated session with negative access checks; no unrestricted fallback, CSRF/cookie/TLS relaxation or unapproved live tunnel |
| **PH8-I02 / operational** | Hosted CI, external alerts, offsite recovery/DR and production deployment unaccepted | Owner-approved zero-cost operational plan and controls | Actual CI evidence without unapproved charges; alert/recovery/rollout/manual approval evidence. No deployment during this task |

Fixed PH8-B01–B05 are detailed in the test report; they are not open blockers. Approved identity re-verification/reapplication is distinct: rejected reapplication is PRD P1, and approved shop identity is intentionally locked pending a decision. Do not bypass KYC to ease testing.

## Recommended execution order

1. **Owner scope/decision checkpoint:** approve pickup-filter semantics, current city/area coverage, warning timing, common-password policy and explicit acceptance/waiver for SSR/cache/routing technical differences. Decide what legally/operationally must precede ML versus pilot, without silently narrowing mandatory scope.
2. **Finish required discovery:** G01/G02/G03 and required detail badge/gallery acceptance; preserve full-inventory ordering/pagination and backend availability authority. Add focused synthetic cross-page/expiry/privacy tests.
3. **Finish Seller Today/UX and safety:** G04/G07/G08 plus agreed route behavior. Complete profile/form error states, English copy and touch/keyboard/layout checks. Address G09 and decide optional G10 separately.
4. **Security/development hardening:** S01–S03 and approved G05; no credential rotation or policy change without appropriate approval. Preserve independent production/staging configuration and application controls.
5. **Re-run automated gates on final implementation:** full isolated Go/vet, tsc/lint/actual build, complete real-API browser suite and adversarial concurrency/outbox tests. A shared test-rate scope must not be reset or used as evidence of a product failure; use the existing guarded namespace mechanism.
6. **Manual/physical acceptance:** execute the checklist below on synthetic staging listings/accounts through separately authorized trusted HTTPS access. Do not use the unstable tunnel as evidence of application session correctness.
7. **Review A–F with owner:** record pass/fail/screenshots only if sanitized; then explicitly authorize ML handoff when no major agreed non-ML work remains. No dataset collection or ML API/model work before that decision.

## Ordered owner checklist

All rows are **Pending** beyond previously reported initial login. Do not overwrite or automatically approve an owner account.

1. On an actual phone, confirm trusted HTTPS/origin, sign in with an existing verified Consumer, browse/search/filter/detail and check touch/keyboard/readability. Test a session long enough to include access refresh; logout must remove access.
2. An authorized Admin privately reviews the intended Seller KYC via the existing direct route and legitimate approval/rejection workflow, using synthetic proof where suitable. Preserve an owner Seller's pending state unless explicitly approving it is intended. Check reason, audit and private document visibility.
3. With an approved staging Seller, upload a synthetic food photo from the physical device, create a valid draft/Sell or Free post, publish and verify stock/limits/pickup declarations, edit guards and today's orders. Do not modify stock directly.
4. Consumer reserves an eligible synthetic quantity; ticket shows correct Dhaka window, address, amount and original snapshot. Exercise cancellation/history and eligible sold-out reopening through the UI.
5. Use **two physical devices/screens** for actual QR capture. On iPhone Safari and Android Chrome when available: grant/deny/unavailable camera, scanner open/close/navigation cleanup; test valid/invalid/expired/replayed/wrong-Seller QR and manual six-digit OTP fallback. Do not share ticket secrets in reports.
6. Confirm verification alone leaves reserved; explicit Seller handover collects the complete order once, with correct history/amount/stock. Check five failed attempts impose the shared 15-minute lock using synthetic Claims only; never bypass it.
7. Consumer submits one valid review, duplicate is rejected; Admin safely tests synthetic report/warn/hide/reactivate/review moderation and audit/privacy. Confirm no automatic suspension solely for no-show and no automatic republish.
8. At 200% text and small viewports, inspect all role forms, focus/touch targets, contrast, loading/empty/error/success states and photo/ticket usability. Automated viewport tests are not this acceptance.
9. Shut down the approved temporary access method, restore localhost, verify no connector/private service exposure, and preserve data/keys. Record exact devices/browser versions and actually observed outcomes.

## Minimum trusted-local-network HTTPS plan — documentation only

No LAN access was enabled by this audit. Before using this plan the owner must approve the exact LAN interface/tester devices and transient exposure:

- Use only the **dedicated isolated staging HTTPS edge**, never MySQL/Redis/Mailpit/backend/dev server ports. Bind one approved LAN IP and restrict the Windows firewall to approved device IPs/port; do not bind all interfaces or add router forwarding.
- A trusted certificate must have the **exact selected IP/hostname in SAN**. Existing localhost-only certificate does not validate a LAN IP. Since the old local CA signing key was intentionally not retained, issuing a new trusted development certificate requires a separately approved certificate/trust setup; do not regenerate application JWT/pickup keys or use certificate bypasses.
- On approved physical devices, install/verify only the approved local CA trust by fingerprint through an owner-controlled process; understand that trusting a CA expands trust on that device and remove test trust when finished. Never ask users to click through certificate warnings or globally disable TLS validation.
- Privately set the exact HTTPS `APP_ORIGIN` and edge Host; preserve Secure/HttpOnly/SameSite/CSRF/RBAC. Reuse verified staging accounts; Mailpit stays private and external SMTP disabled. Local Wifi, not mobile-data routing, is required unless a separate approved private access method exists.
- Close the test edge first, remove transient firewall exposure, restore `https://localhost:3443`, verify localhost/readiness and record shutdown. Keep volumes/accounts/history and private keys. Do not automate this setup or claim it has been tested.

## Separate readiness decisions

**ML readiness: BLOCKED.** Mandatory filter/SSR/cache/UX/safety decisions and implementations, appropriate security follow-up and actual manual/physical acceptance remain. ML is not the only major remaining implementation workstream.

**Deployment readiness: NOT PRODUCTION READY.** Initial protected desktop/mobile access and historical three-role real email verification are useful owner acceptance, not stable external authentication, legal/monitoring/backup/pilot or production capacity evidence. Cloudflare session expiry, hosted CI and operational deployment gates remain independently tracked.

No commits/push, external tunnel/SMTP activation, new LAN edge/firewall exposure, native/staging reset, owner account mutation, key rotation, ML dataset/model/API integration or paid service was performed. Inherited broad-bound test listeners are explicitly recorded in S01; their actual external reachability is not certified.
