# Phase 8C — Admin Seller KYC review repair

## Owner update — 14 November 2026

The owner confirms the Phase8C modal/preview/download repairs are owner-verified. The earlier Pending state below is the historical 13November handoff, not a reversal of that pass. New Phase8D layout regression retest is tracked separately in [D-G01](phase-8d-owner-manual-retest.md).


তারিখ: ১৩ নভেম্বর ২০২৬। Baseline branch `main`, HEAD `50446bebc9bd40bcd8b0e7144290830b51a0741e`। Phase 8A/8B-এর পূর্ববর্তী uncommitted changes সম্পূর্ণ সংরক্ষিত। কোনো commit/push, ML, real Gmail SMTP, Cloudflare Tunnel বা public deployment নয়। **M11 Owner Manual Pending**।

## তিনটি issue: root cause এবং scoped fix

| Issue | নিশ্চিত root cause | Implementation |
|---|---|---|
| **LB-UX-009** | Shared modal-এর 470px max-width, সরাসরি ungrouped paragraph/controls; Seller review-এর নিজস্ব hierarchy, field spacing ও sticky actions ছিল না | Scoped responsive review modal (max 960px; viewport bounded), Seller information definition list, private document section এবং labeled decision section; sticky header/actions, internal scroll, wrapping long text, cream/amber/dark design preserved |
| **LB-BUG-010** | Review action ছিল direct binary link; backend সব request-এ attachment response পাঠাত। কোনো loading/error/image/PDF preview state ছিল না | Existing Admin-only endpoint থেকে same-origin authenticated no-store fetch; MIME allowlist; image object URL; PDF.js **6.5.438** canvas-only viewer, local bundled worker, page navigation, no embedded HTML/plugin/links/forms/XFA; separately expandable preview and explicit Download |
| **LB-BUG-011** | Backend fixed filename `verification-document` দিয়েছিল, extension ছিল না | Validated stored MIME এবং actual sniffed binary MIME matching; PDF→.pdf, JPEG→.jpg, PNG→.png। Server deterministic document-ID filename এবং inline/attachment distinction; frontend Download uses already authorized bounded Blob with matching deterministic filename |

## Security boundaries

- Existing `/api/v1/admin/sellers/:seller/documents/:document` route remains behind authenticated, verified, active Admin RBAC. No new public endpoint, signed query token, public KYC URL or role bypass. `preview=1` selects disposition only; it grants no permission.
- Positive numeric Seller/document IDs; parameterized query binds document to the requested Seller. Anonymous 401, Consumer/Seller 403, invalid/mismatched IDs 404. Existing private document storage retained.
- Storage prefix/path/symlink containment checks retained; regular file required, maximum 5 MiB; empty, oversized, unsupported or MIME-mismatched data rejected. No HTML/SVG execution. MIME sniffing is not antivirus or complete file-validity certification; corrupt image/PDF produces an explicit English viewer error.
- Binary responses set `Cache-Control: private, no-store, max-age=0`, Pragma no-cache, nosniff, no-referrer, restrictive sandbox CSP and **X-Frame-Options DENY / frame-ancestors none**. Existing site-wide CSP and security headers are unchanged. Inline means fetchable preview content, not permission to embed active uploaded pages.
- Image/PDF Blob URLs are private browser-memory handles, not public storage URLs. They are revoked on document switch/unmount; requests abort on close. PDF document/render tasks are cancelled/destroyed. Download is enabled only after successful supported-type retrieval and size validation; unauthorized JSON errors are not downloaded as documents.
- PDF rendering uses pinned official Mozilla PDF.js, delivered with the app, no external viewing service or CDN. No PDF scripting engine or annotation/text/form layer is mounted; XFA disabled; font-face loading disabled; canvas dimensions and image processing bounded. PDF.js v6 no longer has the older `isEvalSupported` initialization option; TypeScript caught its use and it was removed rather than suppressing the type error. Site production CSP still excludes unsafe-eval.
- Existing mandatory rejection reason remains. Approve Seller / Reject application first opens an explicit confirmation state; only Confirm approval / Confirm rejection submits through existing CSRF-protected API. Escape/backdrop cannot dismiss during a saving decision. Native modal semantics prevent background interaction; keyboard close restores focus to the opener.
- No automatic approval/rejection of owner pending Seller. No Seller account, verification document or saved draft was edited to make a test pass.

## Changed files for this repair

Previous Phase 8A/8B files remain uncommitted; this list identifies the Phase 8C additions rather than presenting all prior changes as new work.

- [Private binary response](../internal/router/private.go), [Admin document ID validation](../internal/router/router.go).
- [Binary-format/security unit tests](../internal/router/private_test.go), [authenticated KYC integration tests](../tests/integration/kyc_security_test.go).
- [Admin review UI](../../frontend/src/components/admin.tsx), [private image/download lifecycle](../../frontend/src/components/kyc-preview.tsx), [canvas PDF viewer](../../frontend/src/components/private-pdf.tsx).
- [Modal focus and cancellation](../../frontend/src/components/ui.tsx), [scoped responsive styles](../../frontend/src/app/globals.css).
- [Pinned dependency](../../frontend/package.json), [locked dependency integrity](../../frontend/package-lock.json). Other package policies/security settings unchanged; no forced dependency upgrade.
- [KYC browser regression](../../frontend/tests/kyc-review.spec.ts), [real approval/auth regression](../../frontend/tests/auth.spec.ts); existing Claim regressions retained.
- This report, [Phase 8 test report](phase-8-non-ml-test-report.md), [owner manual checklist](phase-8-owner-manual-testing-checklist.md).

## Actual verification and failed attempts

- Original interrupted targeted run: private-format unit tests passed, new integration test failed because it attempted an immutable role change. Corrected with a separate disposable Seller account; database trigger preserved. Original lint failure from synchronous effect resets fixed by keyed document component lifecycle.
- Initial resumed full Go executions failed because Docker was stopped and then because its dynamic test MySQL port changed. Those are failed runs, not passes. Existing Docker Desktop and existing test containers were restored. Actual loopback mapping is **51372**, not historical 60670. Native/staging DBs were not used as substitutes.
- Existing browser base `lastbite_schema_test` had **zero tables** on inspection. Guarded initialization applied existing migrations through22 only to that empty fixture schema; no reset/drop or deletion. Idempotent private CLI provisioned only the documented synthetic browser Admin, followed by ordinary email-link verification. Owned disposable integration schemas remain isolated.
- Earlier browser attempts are preserved as failures: empty fixture registration 503, native direct-link mocked download yielded JSON filename, missing opener focus, stale newly provisioned Admin CSRF and global alert selector matching Next's route announcer. Blob download, explicit focus restoration, fresh pre-verification CSRF and dialog-scoped assertions corrected these. No security cap or behavioral assertion was weakened.
- Full Go suite: **172 tests passed, 0 failed, 0 skipped tests**, integration **238.308s**. Includes auth, RBAC, Seller/KYC, claims/concurrency/pickup/moderation/outbox/recovery and new KYC tests. After final stricter response headers and explicit cross-Seller ID test, targeted router/integration rerun **passed**; `go vet ./...` passed on final source.
- TypeScript typecheck, ESLint and Next.js production build passed with the canvas viewer. Build-generated scratch type include paths were removed from repository configuration; no unrelated tsconfig change retained.
- Final browser suite and local staging results are recorded in the final verification section below. Mocked KYC scenarios isolate layout/preview/loading/corruption/download/focus/lifecycle; real isolated auth/Seller approval suite exercises the existing protected backend. These do not certify every physical browser or actual owner's document.

## Browser/document limitations

Modern Chrome automated coverage includes actual valid-PDF canvas rendering, image preview and explicit typed download. Encrypted/password-protected, corrupt or unsupported PDFs display an error and retain an explicit Download option for trusted offline review; no password prompt or external service added. Complex PDFs/fonts and real Windows file associations need owner visual/open-file confirmation. Canvas pages do not provide a searchable text layer or screen-reader reading of KYC contents; navigation/actions/error labels remain accessible. Physical phone/tablet, actual browser 200% zoom and owner documents remain manual acceptance, not emulation-certified.

## M11 owner retest — বাংলা

1. **https://localhost:3443/admin/login** খুলে existing verified Admin দিয়ে sign in করুন। আলাদা browser profile-এ Seller session রাখুন।
2. **Seller verification** → intended pending synthetic Seller → **Review application**। Shop/Seller name, email, address ও pending status মিলিয়ে নিন।
3. Seller information, Private verification documents এবং Review decision sections-এর spacing দেখুন; narrow viewport ও browser zoom 200%-এ controls/scroll পরীক্ষা করুন।
4. **Review nid** / **Review trade license** নির্বাচন করুন। Image/PDF preview দেখুন; কিছু নিজে download হওয়া উচিত নয়। PDF থাকলে page controls ব্যবহার করুন।
5. **View full size**, তারপর **Exit full size**। Tab/Shift+Tab দিয়ে focus পরীক্ষা করুন; Escape-এ বন্ধ করে Review application-এ focus ফেরে কিনা দেখুন। আবার খুলুন।
6. আলাদা **Download** চাপুন। Filename `verification-document-<ID>.pdf`, `.jpg` বা `.png` হবে। Windows-এ extension/type এবং actual file খুলে content অক্ষত কিনা যাচাই করুন। Downloads নিজের private folder-এ রাখুন; public screenshots/report-এ document নয়।
7. Rejection reason স্পষ্ট কিনা ও blank থাকলে Reject application disabled কিনা দেখুন। Reject করবেন না যদি intended action approval হয়।
8. কেবল intended Seller নিশ্চিত হলে **Approve Seller** → **Confirm approval**। Codex কোনো owner application approve করেনি।
9. আলাদা Seller session reload করুন; approved status ও আগের saved draft অক্ষত নিশ্চিত করুন। Existing draft খুলে publish permission যাচাই করুন; unwanted live post তৈরি করবেন না।
10. Actual outcome জানান: LB-UX-009 / LB-BUG-010 / LB-BUG-011 এবং M11 Passed/Failed; bug থাকলে safe reproduction, browser/device/zoom দিন, কোনো KYC contents বা credentials নয়। Owner-এর confirmation ছাড়া M11 Passed নয়।

## Final verification / local staging

| Final check | Observed outcome |
|---|---|
| Full isolated Go suite | **172 passed, 0 failed, 0 skipped tests**, integration 238.308s |
| Final targeted Go after stricter headers / cross-Seller test | Router and integration passed; existing upload/privacy test included; final vet passed |
| TypeScript / ESLint / production build | **Passed** with pinned canvas viewer; scratch generated type paths restored to original configuration |
| Full isolated browser suite | **24/24 passed**, **2.5m**; existing auth/approval/Claim flows plus four KYC regressions |
| Actual rebuilt local HTTPS production-mode UI | **4/4 KYC smoke tests passed, 6.7s**, using mocked synthetic Admin/documents only; TLS verified, real site CSP unchanged, actual PDF canvas/worker renders; no owner login or approval |
| Trusted local HTTPS / CSRF | **10/10 read-only checks passed**; CSP/HSTS/private-route denial/Secure SameSite CSRF/wrong-origin protections retained |
| Final npm runtime audit | **0 findings**, exit0 |
| Final full npm audit | **7 moderate**, 0 high/critical, exit1; remaining development-tool advisories, no forced remediation or suppression |
| Source/private secret scan | **0 findings**, 14 known private values compared with **0 matches**; no private paths, visitor identities or live runtime tunnel names in proposed source |
| Original migration/private-file integrity | **43 baseline migration-directory entries** unchanged, private credential/certificate/visitor hashes unchanged |
| Local staging schema | **22**, Dirty=false, Verified=true, UTC, required table/constraint/index checks successful; **no new Phase8C migration** |
| Local staging services | Backend and worker actual readiness HTTP200, frontend/proxy serving trusted **https://localhost:3443**; Compose and Caddy validation passed |
| Preservation | Existing MySQL/Redis/Mailpit container IDs preserved. User/Claim/post counts unchanged across refresh. Exact protected account/Seller-profile/document metadata dump and draft ID/status/version comparisons equal before/after. Private backup taken; no owner application approved/rejected |
| Mail/tunnel | Effective local staging settings remain unauthenticated local Mailpit. Cloudflared process count0 and optional edge listener3444 count0. No real SMTP or public access |
| Git / cleanup | No staged files, commits, push or history operation; baseline HEAD unchanged. Original Phase8A/8B work preserved. Only this task's owned loopback test web/API processes stopped after tests; staging remains running. No fixture rows or volumes deleted |

The previous 24-test attempt had **21 passed / 3 failed**: newly provisioned Admin verification used a stale CSRF value, its following Admin-dependent Claim test consequently failed, and an unscoped corrupt-PDF alert matched the Next route announcer. After fresh CSRF and dialog-scoped selector correction, all24 passed with unchanged product/security assertions. Earlier empty-schema attempts and native-viewer draft failures remain recorded in private scratch logs. The initial design was finalized as canvas-only PDF.js; no iframe/plugin viewer or site-wide CSP change remains.

**All three repair implementations are automated verified. Desktop M11 retest is ready. Owner Manual Passed has not been recorded.** Owner must confirm actual document readability, full-size layout, real 200% browser zoom, Windows extension/file opening, intentional approval and preserved Seller draft/publish permission. Encrypted/corrupt PDF fallback and the previously reported external Cloudflare session issue remain explicit limitations; ML and final MVP acceptance remain gated.
