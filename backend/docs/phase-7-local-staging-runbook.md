# Phase 7 — Local staging runbook

The owner has now [confirmed three-role real-email verification/login](phase-7-real-email-acceptance.md) and disabled restricted SMTP afterward. Ordinary startup remains Mailpit. Historical unavailable/pending SMTP notes below are retained as earlier-stage context; they do not request credential re-entry or re-running acceptance emails.

> Publication privacy note: sender identity is redacted in this report. The original exact approved-sender security guard remains unchanged; credentials and approved recipient lists remain private.

This stack is local-only. It does not authorize public access or production SMTP. Preserve the native Workbench `lastbite`, native Redis, private environment, applied migrations and all existing Git changes.

## Prerequisites and private initialization

Use existing Docker Desktop with Linux containers, Docker Compose supporting `!override`, Go selected by the existing module, Node 24, and Chrome for browser acceptance. Run from the repository root in PowerShell. The existing Phase 6 [Compose](../../deploy/compose.staging.yml) is reused through the [local overlay](../../deploy/compose.local-staging.yml); never run the base deployment Compose by itself for this local workflow.

```powershell
./deploy/scripts/local-staging.ps1 init
./deploy/scripts/local-staging.ps1 start
./deploy/scripts/local-staging.ps1 status
./deploy/scripts/local-staging.ps1 check
```

Initialization refuses an existing private directory and creates independent random DB/Redis/JWT/outbox/pickup/Admin credentials in ignored `deploy/.local-staging/.env`, plus a local CA and signed frontend/Mailpit certificates. Windows ACLs are restricted to the owner, SYSTEM and Administrators. It never reads native settings. Do not copy native values into staging, print the private file or run `docker compose config` to the console: resolved configuration contains credentials. The script validates configuration privately.

The ephemeral certificate issuer's private key is not retained; certificates last 90 days. Preserve staging encryption keys and volumes. Do not delete the private folder to renew certificates on a populated environment; plan certificate-only renewal separately. No automatic key rotation or destructive reset command is provided.

## Access and TLS

- Application: **https://localhost:3443** — production Next.js behind local Caddy TLS.
- Mailpit UI: **http://127.0.0.1:18025** — local-only sink, never external delivery.
- MySQL/Redis/backend/worker/frontend internal ports are not published to the host.
- Optional tunnel preparation edge: localhost port 3444, disabled profile by default and fail-closed until explicitly activated. It is not a public tunnel.

The local CA is not automatically installed in Windows or browsers. The browser may show a certificate warning until the owner explicitly trusts that CA for the test user. Do not disable TLS or Secure cookies to avoid that warning. Acceptance separately verifies the local chain/hostname using Node HTTPS; its synthetic Chrome context ignores the uninstalled local CA only inside that test. No machine-wide trust setting was changed.

Windows curl can verify the local CA without its unavailable private-CA revocation service:

```powershell
curl.exe --ssl-no-revoke --cacert deploy/.local-staging/ca.crt https://localhost:3443
```

## Isolation and lifecycle

Project name is fixed to `lastbite-local-staging`; database is `lastbite_staging`, runtime DB user is restricted to CRUD, and migrations use the separate staging root identity. Server UUID is read from that owned container and passed to the existing forward-only migration runner. Schema checker verifies clean version 21, required indexes/FKs/checks/triggers. No native migration is invoked.

The data network is Docker-internal; only the Caddy edge and Mailpit UI also join a separate host-facing network to support loopback publication. Redis has its own authenticated service/volume. Its DB 0 belongs to the separate staging server, not native Redis DB 0. Native databases, media and KYC are not mounted. Mailpit has no relay configuration. Backend/worker trust only the generated local CA for Mailpit STARTTLS; application transport validation remains strict `APP_ENV=staging`.

```powershell
# Preserves every staging volume and all credentials.
./deploy/scripts/local-staging.ps1 stop
./deploy/scripts/local-staging.ps1 start
./deploy/scripts/local-staging.ps1 restart

# After reviewed source changes, rebuild explicitly; backend and frontend build sequentially.
./deploy/scripts/local-staging.ps1 start -Build
```

Initial start builds missing application images. Later starts reuse images unless `-Build` is supplied. Never use `down -v`, SQL reset, FLUSHDB/FLUSHALL or native test fixtures. Shutdown/restart tests preserved staging database identity, schema and populated accounts. Application restart does not promise in-memory Mailpit message retention; resend using the existing workflow where necessary.

## Email and user acceptance

The configured intended sender is `APPROVED_SENDER_ADDRESS`; each synthetic account's registration email receives its own link in Mailpit. Opening the link does not verify by GET; click **Verify email**. Verification remains single-use and expires after the configured 30 minutes. Pickup OTP/QR remains separate.

With the existing frontend dependencies installed:

```powershell
node deploy/scripts/verify-local-staging.cjs
./deploy/scripts/verify-staging-retry.ps1
```

The first script attests the owned Compose topology and schema, creates synthetic users through actual APIs from disposable internal clients, and verifies local TLS, encrypted SMTP outbox, sender/link, non-consuming GET, replay rejection, browser phone login, email login, secure cookies, pending Seller restriction, Admin and CSRF/diagnostic boundaries. Test passwords are random and remain in memory. Admin comes from private staging configuration and still requires link verification.

The retry test intentionally stops only this project's Mailpit, checks failed attempt/retry scheduling, restarts the sink in `finally`, and waits for the natural retry. It does not reset queues or alter retry timing. Run acceptance tests sequentially. Existing security limits remain active; repeated debug runs can exhaust a shared browser IP's legitimate hourly registration budget. Do not clear counters or weaken limits. The disposable internal clients have independent real source IPs; no forwarded-IP spoofing is used.

Full Go/MySQL/Redis and existing Playwright regression use the separate established `lastbite_schema_test` infrastructure and its configured loopback port/Redis namespaces. They are not pointed at `lastbite_staging` or native `lastbite`. For pickup browser fixtures, `LASTBITE_E2E_MYSQL_CONTAINER` requires the actual hexadecimal container ID, not its human-readable name.

## Troubleshooting and external SMTP

Use `status` and `check` first. Inspect owned backend/worker logs locally; do not copy raw tokens, environment, notification payloads or credentials into chat. Expected outbox failures log generic messages. Verify ports 3443/18025 are loopback-only and do not conflict with the native frontend/backend or existing Mailpit 8025. A 503 from the optional tunnel gate is expected while disabled.

Current external SMTP credentials and an approved real test inbox were unavailable. Do not guess a university hostname or copy an old project's credential without an authorized exact configuration path. A future external test requires the provider's current permission for this From address, compatible STARTTLS/TLS, sender-domain policy/limits and an explicitly approved test inbox. Keep credentials in ignored private configuration, never send to customers, and separately verify provider acceptance and actual inbox delivery. The current isolated network intentionally prevents normal backend external SMTP egress; any future egress change requires explicit controlled review. Mailpit success is not external delivery proof.

### Subsequent controlled Google worker

The owner later supplied the protected Google credential and confirmed ordinary-message receipt. Follow the [unified email operator guide](phase-7-unified-real-email-delivery.md) for explicit exact-inbox/type approval, bounded activation, safe status and Mailpit rollback. Only the restricted worker gets egress/credentials; normal startup still needs neither. Use `real-smtp.ps1 allowlist`, then explicitly approved `enable`; use `worker-status`, `delivery-status` and `disable`. New Consumer/Seller registration uses existing UI; Admin stays private provisioning. Do not automatically reuse the ordinary-test inbox approval for a future worker batch.
