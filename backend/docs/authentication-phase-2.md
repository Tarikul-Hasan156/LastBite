# Phase 2: Authentication and role-based authorization

Implemented against the existing Go/Gin, native MySQL, Redis and Next.js architecture. The latest approved product policy overrides the earlier phone-only/bilingual baseline: new registrations require email; phone is optional; verified email is mandatory for all login identifiers and roles. User-facing UI and verification mail are English-only.

## Endpoints

All endpoints are under `/api/v1` and use the existing `{error:{code,message,details}}` shape.

| Method | Endpoint | Behavior |
|---|---|---|
| GET | /auth/csrf | Same-origin CSRF bootstrap; secure HttpOnly cookie and in-memory response token |
| POST | /auth/register/consumer | Required name/email/password; optional normalized phone; generic 202 |
| POST | /auth/register/seller | Multipart account/shop information and private PDF/JPEG/PNG verification document; pending shop |
| POST | /auth/email/verify | Explicit single-use token confirmation; never consumed by GET |
| POST | /auth/email/resend-verification | Generic response; per-IP and per-email rate limits plus DB resend cooldown |
| POST | /auth/login | Email or registered normalized phone; verified active Consumer/Seller only |
| POST | /admin/auth/login | Verified active Admin only |
| POST | /auth/refresh | Hash-only token rotation; replay revokes the entire family |
| POST | /auth/logout | Revoke the session family and clear session cookies |
| GET | /me | Current authenticated account and Seller approval status |

Protected authorization examples are connected at `/seller/profile`, `/consumer/claims/:id` (owner-only), `/admin/overview`, and `/admin/sellers/:seller/documents/:document` (Admin-only private download). The future `POST /seller/posts` is guarded by Seller approval and intentionally returns 501 for approved Sellers until the Posts module is implemented. Pending/unapproved Sellers receive 403; no food-publishing implementation was added to this phase.

## Implementation files

- Config: [auth.go](../internal/config/auth.go), existing config/driver helpers.
- Cryptography/JWT: [tokens.go](../internal/authn/tokens.go).
- Repositories: [users.go](../internal/repository/users.go), [email.go](../internal/repository/email.go), [refresh_tokens.go](../internal/repository/refresh_tokens.go).
- Services: [authentication.go](../internal/service/authentication.go), [auth.go](../internal/service/auth.go), [admin.go](../internal/service/admin.go).
- HTTP: [auth handler](../internal/handler/auth.go), [middleware](../internal/middleware/auth.go), [router](../internal/router/router.go), [private documents](../internal/router/private.go).
- Delivery/rate limits: [outbox.go](../internal/maildelivery/outbox.go), [redis.go](../internal/ratelimit/redis.go).
- Startup: [server](../cmd/server/main.go), [Admin provisioning](../cmd/seed-admin/main.go).
- Frontend: [auth client/provider](../../frontend/src/lib/auth.tsx), [account screens](../../frontend/src/components/account.tsx), [app shell](../../frontend/src/components/lastbite.tsx), [demo store adaptation](../../frontend/src/lib/demo.tsx), [Seller restrictions](../../frontend/src/components/seller.tsx), [API rewrite](../../frontend/next.config.ts), existing route and lint/test configuration.

## Database

Only [000017_email_verification.up.sql](../migrations/000017_email_verification.up.sql) was added to the applied schema history. It creates hash-only email verification tokens and protects new-account email requirements and immutable roles. Legacy rows remain intact; historical migrations were not rewritten. Down refuses to drop populated verification-token records.

Native target remains `lastbite` at 127.0.0.1:3306 on the same MySQL 8.0.42 server used by Workbench. Applied version is 17, clean. Prior backup is stored in workspace temporary storage as `lastbite-before-auth.sql`. Tests use uniquely named isolated MySQL schemas; they do not create synthetic accounts in the native application database.

## Security decisions

- bcrypt cost 12; new passwords require 12-72 bytes. Server-side validation, parameterized queries, normalized unique identifiers and fixed registration roles.
- Verification token: 32 crypto-random bytes encoded for links, SHA-256 hash in DB, configurable expiry (default 30 minutes), row-locked single-use confirmation. Verification invalidates outstanding tokens for that account. Resend invalidates prior tokens with a one-minute DB cooldown.
- Email links put the token in a URL fragment, not query parameters. The page only verifies after an explicit button click/POST; previews cannot consume links.
- Registration and resend use generic success responses; login errors do not disclose account existence/verification/suspension. Missing users take a dummy bcrypt comparison path.
- Access JWTs: HS256 only, issuer/audience/subject/role/family validation and 15-minute expiry. Refresh tokens are random, hashed, rotate under user-row serialization and expire within the original 30-day family lifetime.
- Secure, HttpOnly, SameSite=Strict `__Host-` cookies. No JWT/refresh token in localStorage, sessionStorage, response JSON or frontend state. The legacy demo user is ignored; authentication state comes from `/me`.
- Revocation is checked with active refresh-family state on protected requests, so logout/replay invalidates existing access JWTs. Suspended or email-unverified users cannot issue or rotate sessions or use protected endpoints.
- All mutations require exact APP_ORIGIN and a secure host-only double-submit CSRF cookie/header. No permissive CORS policy. The frontend proxies API requests to the backend on the same browser origin.
- Redis shared limits fail closed on outages: login per identifier/IP, registration, verification, resend and refresh. Redis is bound to loopback in the existing development Compose setup. Proxies are untrusted by default, preventing forged forwarding headers from bypassing limits. Production deployments must explicitly design trusted-edge IP forwarding and limits; current loopback proxy traffic shares an IP budget.
- KYC files use random storage keys under a non-public directory, private file modes, MIME sniffing and a 5 MB engineering upload limit. No NID/license number is added to public URLs/logs. Admin downloads enforce authentication, role, file containment, attachment disposition and sandbox headers. Windows deployment ACLs must restrict the private directory as appropriate.
- No request-body/query/cookie logging or verbose panic request dumps. Error responses exclude DB/provider/internal errors and secrets.
- Durable email outbox rows commit with account/token creation. Verification URLs are AES-256-GCM encrypted inside payloads with a separate key. SMTP failures retry with safe error codes; Redis/mail outages do not mark email verified or expose a session. Sending is at least once after uncertain SMTP delivery, not a promise of exactly-once delivery.

## Development email and running

The task configured random private JWT/email encryption secrets in the ignored project `.env`; no generated secret was written to `.env.example`.

- Existing native MySQL: keep it running; do not start another application MySQL container.
- Existing Redis service: `docker compose up -d redis` from the project root.
- Mailpit: `docker compose -f compose.auth-dev.yml up -d mailpit` from backend/.
- Development inbox: http://localhost:8025. SMTP: 127.0.0.1:1025. Mailpit captures messages locally; no production provider or real external delivery was configured.
- Backend: `./start-backend.ps1` from backend/.
- Frontend: `./start-dev.ps1` from frontend/.
- Use http://localhost:3000 (the configured APP_ORIGIN) for the normal app. Chromium supports secure localhost cookies; production requires HTTPS. Do not use an arbitrary IP/origin without updating APP_ORIGIN.

Required configuration: APP_ORIGIN, strong JWT_SECRET, AUTH_EMAIL_KEY (base64 encoding of 32 random bytes), REDIS_URL, SMTP_HOST/PORT/FROM/USER/PASSWORD, EMAIL_VERIFICATION_TTL_MINUTES, PRIVATE_STORAGE_ROOT and existing DB settings. SMTP uses STARTTLS and TLS >=1.2 outside loopback development; providers must support STARTTLS. Production origin must be HTTPS. Keep keys in secure secret storage and plan key rotation; do not discard the email envelope key while queued messages still need it.

## Initial Admin

No public Admin registration exists. Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD privately in the process environment, load private DB/auth config, then run:

```powershell
. ./scripts/import-env.ps1
go run ./cmd/seed-admin
```

The command is idempotent for an existing Admin and never overwrites its password/role. It refuses an email belonging to a non-Admin account. A new Admin receives the normal email verification workflow and cannot sign in until verified. A resend can be requested from the existing verification screen. No arbitrary Admin account or hardcoded production password was provisioned by this task.

## Verification evidence

- Full Go suite with real isolated MySQL passed; includes original migration/history tests and new authentication HTTP tests.
- Authentication tests cover Consumer/Seller registration, required email, duplicate canonical email/phone, unknown role rejection, verified-email login via email/phone, bad credentials, suspension, verification expiry/reuse, resend limits, CSRF, secure cookies, refresh rotation/replay/logout, idempotent Admin provisioning, separate Admin login, roles, private document access, pending Seller publication guard, and owner-only access to an existing other-user order.
- Unit tests cover JWT signature/algorithm/issuer/expiry and email-envelope cryptography. Integration tests cover shared limits through real Redis and fail-closed limiter errors. Unverified-account session issuance is explicitly rejected at repository level.
- Actual golang-migrate applied 17 on isolated MySQL before native application; migration up/down/up is tested on an empty isolated schema.
- Frontend typecheck, ESLint and production build passed. Five Chrome scenarios passed through the isolated backend/frontend and actual Mailpit SMTP delivery: Consumer verification/phone login/secure cookies/logout, role spoofing rejection, pending Seller/documents, English-only auth/resend, and existing public browse/filter/mobile behavior. Automatic refresh is tested by removing the access cookie and checking refresh rotation after reload.
- Early browser failures identified inaccessible form label matching; labels were corrected. The earlier foundation phone-only test was updated to reflect the new approved email-required rule. No production test outcome was invented.
- Git inspection found no Git repository metadata; no commit, reset or destructive Git action was performed.

## Remaining production configuration / module boundaries

Production SMTP credentials/from-domain verification, HTTPS reverse proxy/origin, secret management, trusted-edge rate-limit deployment, least-privilege DB credentials, Windows/private-storage ACLs, KYC legal retention and the initial operator-selected Admin details remain deployment/business configuration. Mailpit is not a production mail provider.

Authentication is ready for the next Seller verification/Post module. Existing food/order/admin sample data remains demo UI until those domain APIs are connected; email verification does not grant Seller approval. No phone OTP/SMS recovery, password reset, social login, payment or ML prediction was implemented.
