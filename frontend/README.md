# LastBite frontend

English-only, mobile-first Next.js + TypeScript UI connected to the real Go API, with the existing Haldi/cream/ink branding and light/dark/system themes. Browser-local state is used for preferences/saved-food UI; account identity, permissions, inventory, Claims and moderation are enforced by the backend.

## Run

Use Node 24 and the lockfile:

```sh
npm ci
npm run dev
```

On this Windows workspace, [start-dev.ps1](start-dev.ps1) also supports the existing portable Node runtime. Native frontend: http://localhost:3000, API rewrite default http://127.0.0.1:8080. `API_ORIGIN` is server configuration, not a frontend secret. Do not expose JWT/encryption/database/SMTP secrets using NEXT_PUBLIC variables.

Production: `npm run build`, then `npm start`. Hosted HTTPS, real SMTP and deployment procedures are covered in the [Phase 6 runbook](../backend/docs/phase-6-deployment-runbook.md); a local build is not production readiness.

## Actual workflows

- `/`: real food search/filter/browse. `/food/:id`: use a persisted numeric post ID, not a sample slug.
- `/register`, `/login`: real Consumer/Seller registration; required email, optional phone, 12–72 byte password. Email ownership verification is mandatory; registered-phone login is allowed only after email verification. There is no demo credential bypass.
- `/orders`, `/ticket/:id`, `/notifications`, `/profile`: real reservations/tickets/history/cancellation/reviews and permitted private account notices.
- `/seller`: real Seller workspace. New Sellers remain pending; only an authorized Admin can approve publishing. There is no simulated approval override.
- `/seller/new`, `/seller/posts`, `/seller/orders`, `/seller/collect`: real posts/images, stock and OTP/QR pickup. Successful verification alone does not collect food: explicit handover is required. Camera scanning is optional where supported; manual pickup code remains available.
- `/admin/login`, verification/users/reports/posts/reviews areas: protected real Admin operations. Initial Admin comes only from the private provisioning CLI with owner authorization and email verification; no default password exists.
- Reviews publish immediately, use actual Seller averages/counts and can be hidden by Admin. Verified Consumers/Sellers can report eligible posts/accounts; reporter identity stays private.

No ML freshness prediction, payment gateway, SMS/phone OTP, password reset or unapproved business feature is implied. Food photos/reviews are not safety certification.

## Validation and isolation

```sh
npm run typecheck
node node_modules/eslint/bin/eslint.js src tests next.config.ts playwright.config.ts eslint.config.mjs
npm run build
```

Mutating Playwright tests **never target native localhost:3000**. Default target is http://localhost:3001, which must proxy the existing isolated test backend on 18080. Global setup checks the actual backend test-database/Redis scope; a wrong proxy fails before registration or other writes.

```powershell
$env:LASTBITE_E2E_URL='http://localhost:3001'
npx playwright test
```

For a separately created disposable production frontend on localhost:3002, only read-only public/security smoke is permitted:

```powershell
$env:LASTBITE_E2E_URL='http://localhost:3002'
$env:LASTBITE_E2E_READ_ONLY='true'
npx playwright test tests/security.spec.ts
```

Unset read-only mode before returning to the mutating isolated suite. Other targets are rejected. Private KYC/media and native keys must not enter Docker build contexts. No real-camera, hosted staging, full accessibility certification or external email delivery claim follows from the headless suite. Actual results: [Phase 6 QA report](../backend/docs/phase-6-qa-report.md).
