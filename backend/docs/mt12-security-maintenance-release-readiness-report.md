# MT-12 — Security maintenance and release readiness

Status: implemented and verified; ready for targeted owner acceptance with the failed runs and successful reruns below retained separately. Owner acceptance and public-release approval are not claimed.

## Baseline and scope

23 November2026, protected local HTTPS only: https://localhost:3443; MySQL database lastbite_staging. HEAD50446bebc9bd40bcd8b0e7144290830b51a0741e;156 pre-existing status entries, zero staged. All existing Git changes retained. Private task-before dump recorded before dependency edits; credentials/dumps are excluded from this report. No native lastbite connection, reset, cleanup, Redis flush, secret rotation, owner-record mutation, public deployment or ML work.

npm/package-lock v3 remain the package manager and lockfile. Initial installed/locked Next.js16.4.4, eslint-config-next16.4.4, React19.3.1 and ReactDOM19.3.1. Existing package manifest had broad Next16/React19 compatible ranges. No earlier MT12 report or partial MT12 package update existed when this continuation inspected the repository; prior UX040 work was preserved.

## Confirmed advisories and applicability

[Official November2026 Next.js security release](https://nextjs.org/blog/november-2026-security-release) identifies16.4.5 as the patched release for the current minor. The authoritative GHSA and npm audit mark the installed16.4.4 affected. The blog labels its first issue High, while the linked GHSA and current npm audit classify it Moderate/CVSS6.3; this report keeps that source discrepancy explicit.

| Advisory | Initial installed version / observed application prerequisites | Resolution |
| --- | --- | --- |
| [GHSA-mfr8-8qww-v76h](https://github.com/vercel/next.js/security/advisories/GHSA-mfr8-8qww-v76h), cross-root cache disclosure |16.4.4 affected. No Cache Components, use cache or unstable_cache usage found in application code/config | Patched16.4.5 |
| [GHSA-vc7v-qv4w-wrv8](https://github.com/vercel/next.js/security/advisories/GHSA-vc7v-qv4w-wrv8), nested cache disclosure |16.4.4 affected; nested use cache prerequisite absent | Patched16.4.5 |
| [GHSA-rhh4-g77r-r9qj](https://github.com/vercel/next.js/security/advisories/GHSA-rhh4-g77r-r9qj), binary cache argument poisoning |16.4.4 affected; binary use cache prerequisite absent | Patched16.4.5 |
| [GHSA-vvgp-ww4w-46vf](https://github.com/vercel/next.js/security/advisories/GHSA-vvgp-ww4w-46vf), shared fallback shell poisoning | Self-hosted Next, but required Cache Components configuration/route shape absent | Patched16.4.5 |
| [GHSA-pc58-hwjq-p385](https://github.com/vercel/next.js/security/advisories/GHSA-pc58-hwjq-p385), forwarded Response framing | Self-hosted proxy exists, but app does not return attacker-controlled fetched Response unchanged. Existing public fetch parses JSON with no-store and fixed API origin | Patched16.4.5 |
| [GHSA-f3mh-rxg3-f5g2](https://github.com/vercel/next.js/security/advisories/GHSA-f3mh-rxg3-f5g2), Edge HttpOnly cookie header leak | No Edge cookie-setting handlers found; authentication remains Go API | Patched16.4.5 |
| [GHSA-7qx7-33qx-rqx2](https://github.com/vercel/next.js/security/advisories/GHSA-7qx7-33qx-rqx2), SVG optimization rejection bypass | No next/image usage or attacker-controlled optimizer configuration found; uploaded images use existing image policy | Patched16.4.5 |
| [GHSA-g3hv-75wg-m249 / CVE-2026-118764](https://github.com/advisories/GHSA-g3hv-75wg-m249), minimatch glob amplification | Moderate6.9; minimatch10.2.6 in development TypeScript ESLint only; arbitrary untrusted glob/optimizationLevel>=2 required, not a runtime request path | Compatible upstream TypeScript ESLint8.73.0 now requests minimatch^11.0.1; lock resolves11.0.9 |

[React RSC October advisory](https://github.com/react/react/security/advisories/GHSA-xqc2-xf4c-x3h3) fixes affected server-dom branches in19.3.1 (and backports). Existing React/ReactDOM19.3.1 were retained. Framework vendored fixes are governed by the Next.js security release; no separate unsupported server-dom package was installed.

Audit before:8 Moderate package findings (Next plus seven packages in the minimatch development chain), zero High/Critical. This is a count of affected package nodes, not eight distinct CVEs. After targeted updates: full npm audit0 and production-only audit0.

## Exact targeted changes

- [package.json](../../frontend/package.json): next^16.0.0→exact16.4.5; eslint-config-next^16.0.0→exact16.4.5. Exact pins establish the tested security floor. React and all other direct dependency declarations unchanged.
- [package-lock.json](../../frontend/package-lock.json): Next, @next/env, @next/eslint-plugin-next and all optional @next/swc platform packages16.4.4→16.4.5.
- Within the existing compatible ESLint dependency range, typescript-eslint and its11 @typescript-eslint packages8.72.1→8.73.0; its ignore7.0.14→7.0.16, brace-expansion5.0.12→5.1.0, minimatch10.2.6→11.0.9, and required @isaacs/nonrecursive-glob-match1.1.0 added. No forced major override, blanket audit fix, new top-level dependency, UI source, auth/business code or Go module changes.
- Official16.4.5 supports Node>=20.9 and React^19; existing Node24/React19 satisfy peers. npm install used the current package manager; Docker build uses npm ci to verify lock consistency.

## Remaining findings

Govulncheck symbol/package scan: **0 reachable vulnerabilities,0 imported affected packages**. Three required-module-only advisories remain, with no vulnerable package imported/called:

| Finding | Required module | Vulnerable code / applicability |
| --- | --- | --- |
| [GO-2026-5932](https://pkg.go.dev/vuln/GO-2026-5932) | x/crypto0.57.0 | Deprecated unsafe OpenPGP packages are not imported; LastBite authentication does not use OpenPGP. No project-reachable severity assigned by scanner |
| [GO-2026-6860 / CVE-2026-78661](https://pkg.go.dev/vuln/GO-2026-6860) | x/net0.60.0 | HTML parser quadratic behavior; x/net/html not imported |
| [GO-2026-6866 / CVE-2026-97045](https://pkg.go.dev/vuln/GO-2026-6866) | x/net0.60.0 | HTML renderer namespace behavior; x/net/html not imported |

These are not claimed fixed. Keep them as non-reachable dependency-maintenance findings and reassess if those packages are introduced; no unrelated Go upgrades were made. Upstream x/net fixes are0.62.0; OpenPGP advisory describes removal/split in its fixed module version. npm also emits an ESLint9 support/deprecation warning; this is not a current npm vulnerability finding. A separate supported-major lint migration can be planned rather than expanding this security patch.

## Verification record

Before/after approved UI captures use existing synthetic intercepted fixtures only; no owner reservation was created. Existing tests cover Consumer/Seller/Admin navigation, references, notifications, private KYC, read-only account views, reservation decimal snapshots/idempotency/inventory/pickup/cancellation and Admin History. State-changing browser and Go tests use attested isolated services, ephemeral schemas, Redis test namespaces and local Mailpit only.

Early failed runs are retained separately: first Go run failed because isolated MySQL was stopped; second used the prior task's stale ephemeral port. Initial browser run correctly refused to start because API isolation attestation failed while that database connection was unavailable. The actual test container port was inspected dynamically, existing migrations applied only to its tmpfs test database, and the isolated API became ready before the final runs. No security assertion or isolation guard was removed. An initial npm CLI path was incorrect; the existing portable npm executable was used afterward. Metadata lookup for a nonexistent8.72.3 release returned404 without mutation; registry metadata confirmed8.73.0 as the compatible upstream fix.

Final run totals and preservation results follow below.
## Final verification results

| Check | Result |
| --- | --- |
| Full npm audit (including dev), final fresh recheck | PASS,0 vulnerabilities; exit0 |
| npm audit --omit=dev | PASS,0 vulnerabilities |
| npm ls --all | PASS, coherent dependency tree; exit0 |
| TypeScript / full ESLint after all dependency changes | PASS / PASS |
| Docker npm ci + Next.js production build | PASS; actual deployed Next16.4.5/React19.3.1 verified inside container |
| Full Go run1 / run2 | FAIL: isolated MySQL unavailable / stale dynamic port; neither targeted staging |
| Full Go run3, default10-minute budget | FAIL: package timeout601.137s under concurrent test load; not a clean pass |
| Full Go rerun,20-minute runner budget | PASS; integration403.621s; all packages exit0 |
| go vet ./... | PASS |
| Govulncheck | PASS/exit0:0 reachable symbols,0 imported affected packages;3 module-only findings documented above |
| Full isolated Playwright | **141 pass /3 fail (18.7m)**, not a clean full-suite pass |
| Focused real-API rerun after fixture repair | **3/3 pass (3.0m)**, unchanged assertions |
| HTTPS approved UI/security regression | **127/127 pass (9.5m)** |
| Trusted local HTTPS smoke | **10/10 pass** |
| Credential audit / git diff --check | PASS / PASS |

Full isolated browser failures: Seller test could not obtain verification for the missing synthetic Admin; Admin History login returned401 for the same missing fixture; Consumer fixture registration returned403 and did not reproduce in the focused rerun. The tmpfs test DB had restarted empty; supported seed-admin provisioning recreated only the isolated synthetic Admin, and the unchanged Seller test completed genuine email verification before approval. The full real Consumer rerun then exercised reservation creation, exact monetary snapshots, manual/QR verification, explicit handover, cancellation, warnings/moderation and suspension with existing assertions. The separate Admin History rerun passed against its genuinely recorded events. No verification/KYC/auth/CSRF bypass or weakened test was used. The exact cause of the one-off403 remains unconfirmed; it is not silently attributed to the dependency patch or dismissed as a passing full run.

Pre-patch screenshot baseline:1/1 pass (18.4s). A concurrent standalone post-patch capture attempt hit its60-second budget navigating Seller edit; the same comparison test subsequently passed in the full HTTPS run (16.5s). All11 before/after pages have equal image dimensions and preserved structural layout. Six PNGs are byte/pixel-identical: Consumer profile, Seller personal account, Shop, Seller orders, Seller reservation detail and Admin History. Five captures have localized raster differences primarily within food-photo bounds (largest1.134% changed pixels); no new page layout/design was introduced. Contact sheet and detailed pixel-bounds evidence remain in the local comparison artifacts. A C# comparison helper lacked drawing assembly references; existing Playwright PNG utilities provided the actual pixel analysis without installing dependencies.

## Staging preservation evidence

Guarded private backup and refresh kept MySQL, Redis and Mailpit container identities. Exact protected hashes for claims/events/posts/images/edit logs/reports/reviews/audits and account/Shop/KYC/draft snapshots matched. Schema23 remains clean and ready. Final task-before/after private dump comparison: **all business tables equal,0 removed sessions,0 modified/added session rows**. Existing31 users,51 posts,20 reservations and all historical data were retained. No native lastbite database access or owner fixture mutation occurred.

Protected app remains available at https://localhost:3443; local Mailpit http://localhost:18025. Tunnel-edge remains stopped. Only the task-created isolated API18080 and Next3001 were stopped after verification; test DB/Redis data were not deleted or flushed. Credential scan initially covered356 repository files,14 private credential comparisons with zero matches, Gitleaks zero leaks;43 existing migration hashes and private baseline hashes unchanged.

## Final Git and acceptance

HEAD unchanged:50446bebc9bd40bcd8b0e7144290830b51a0741e. Final157 status entries versus156 baseline; zero staged. Task changes are only the existing frontend package manifest/lock plus this new report. Prior owner/UI/business modifications remain uncommitted and preserved. No reset, clean, revert, commit or push.

**Ready for owner acceptance of MT12 security maintenance.** No remaining reachable known vulnerability was found by the stated scans; the three non-imported Go module findings and ESLint support warning are documented, not declared fixed. Earlier full-suite failures remain visible and focused passes are separate. This is not a claim of entire Phase8 acceptance or public deployment readiness for every operational concern.

Owner checks: open the local app after a normal refresh; optionally inspect one already-approved Consumer, Seller and Admin screen and confirm normal sign-in/navigation. No repetition of already-passed reservation acceptance cases is requested, and no new reservation is required for this maintenance review. Owner sign-off remains pending.

## বাংলা সমাপ্তি সারাংশ

MT-12-এর targeted security patch সম্পন্ন। Next.js ও matching ESLint config16.4.4 থেকে16.4.5; React/ReactDOM19.3.1 অপরিবর্তিত। Development minimatch advisory compatible TypeScript ESLint8.73.0 update দিয়ে সমাধান হয়েছে। কোনো application/UI source, Go module বা business rule বদলানো হয়নি।

Full ও production-only npm audit-এ0 vulnerability। Go scan-এ reachable vulnerability0; তিনটি non-imported module finding উপরের তালিকায় খোলাখুলি রাখা হয়েছে। TypeScript, ESLint, production build, final Go tests/vet এবং10টি HTTPS security check পাস। HTTPS browser regression127/127; isolated full run141 পাস/3 ব্যর্থ, fixture পুনরুদ্ধারের পর সংশ্লিষ্ট তিনটি real workflow rerun3/3 পাস। ব্যর্থ পূর্ণ run-কে সফল বলা হয়নি।

Consumer/Seller/Admin-এর approved UI অক্ষুণ্ণ;11টি before/after comparison রয়েছে। Private staging comparison-এ সব business table ও session অপরিবর্তিত। কোনো database reset, Redis flush, owner reservation/post পরিবর্তন, credential rotation, public deployment বা Git commit/push হয়নি। MT-12 owner acceptance-এর জন্য প্রস্তুত; owner sign-off এখনো বাকি।
