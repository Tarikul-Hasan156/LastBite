# Phase 6 — Deployment and operations runbook

> Publication note: local server identifiers and private machine/archive paths have been generalized. Original local evidence is retained outside this source repository.

This runbook prepares isolated staging. It does not authorize public deployment, DNS changes, paid services, native/production Admin creation or key rotation. Read the [readiness assessment](deployment-readiness-phase-6.md) before releasing.

## Local development and test boundaries

The native application remains on the existing Workbench MySQL instance and `lastbite`. Use backend `scripts/import-env.ps1`; it reads the private root .env as data and does not print it. Do not run legacy root Compose against the desktop expecting to replace MySQL. Legacy Compose is retained for compatibility, with MySQL loopback-bound.

Typical local backend: `go run ./cmd/server` after importing the existing private environment. Default `APP_PROCESS=all` preserves the existing web/outbox/scheduler/worker behavior. Frontend: `npm ci`, then `npm run dev -- --port 3000`, with the existing API rewrite target. Use Ctrl+C for graceful shutdown. Preserve the active keys and existing DB/Redis data on restart. The native private environment and private-storage NTFS ACLs were restricted to owner/SYSTEM/Administrators without changing contents; matching original ACL descriptors are stored in the restricted recovery archive. If a future service uses another OS identity, grant only that approved identity the necessary access instead of reopening Users/Everyone permissions.

Integration tests require loopback `LASTBITE_TEST_DSN` with base database **lastbite_schema_test**, never `lastbite`. Helpers create/drop only unique owned disposable schemas. Phase 6 Redis tests require a separately designated loopback DB **2**; browser infrastructure uses test DB 1. Never FLUSHDB/FLUSHALL or reset native DB 0. A unique test rate key expires naturally. For repeated browser suites, set a fresh TEST_RATE_NAMESPACE only on the isolated backend: startup permits this override solely for loopback SQL lastbite_schema_test, loopback Redis DB 1 and browser origin http://localhost:3001. Native/staging use is rejected. This preserves every rate limit and TTL without deleting counters, queues or sessions. CI uses its own ephemeral service state/namespace.

For full recovery testing, set `LASTBITE_TEST_MYSQL_BIN` to the directory containing compatible mysql/mysqldump tools. No backup is restored over native data.

## Required owner-supplied staging inputs

- Approved hosting destination/access, staging hostname/DNS and permission to deploy there.
- Verified SMTP provider with STARTTLS support, sender identity and credentials where required; SPF/DKIM/DMARC and bounce monitoring configured with the provider.
- Separate strong DB/Redis/JWT/outbox/pickup secrets in an approved secret store. Do not reuse native keys/data in staging. Preserve key versions when restoring an existing environment.
- Real initial Admin identity and explicit authorization; email verification remains mandatory.
- Encrypted persistent storage/backup destination, key-recovery controls, backup scheduling and agreed RPO/RTO.
- Privacy/food-safety terms, KYC retention decision and incident contact/manual review ownership. Bangladesh-specific legal/privacy review must come from qualified advisers; no safety/legal certification is inferred.

## Reproducible staging configuration

Files: [Compose](../../deploy/compose.staging.yml), [placeholder environment](../../deploy/staging.env.example), [edge proxy](../../deploy/Caddyfile), [runtime grants](../../deploy/mysql-init.sql).

Copy the example to the ignored `deploy/.env.staging`, restrict its permissions, replace every placeholder with owner-approved values, and never commit it. Use URL-safe random hex for REDIS_PASSWORD because the template embeds it in REDIS_URL; quote secret values appropriately for the env-file parser. Never set TEST_RATE_NAMESPACE in native/staging/production. `APP_ENV=staging` enforces HTTPS, explicit SMTP host/from and a valid pickup key. `APP_ORIGIN` must exactly match the HTTPS browser origin without a trailing path. SMTP currently uses STARTTLS; implicit-TLS port 465 is not the documented configuration. Do not point it at unrelated real recipients.

Backend and worker use a DML-only staging account; MySQL/Redis have no published ports. Data/media/Redis AOF/proxy certificates use project-scoped persistent volumes. Web and worker are separate processes. Only the edge publishes 80/443. Set `TRUSTED_PROXIES` to the exact verified internal proxy/frontend networks after inspecting the deployed network; never use 0.0.0.0/0 or ::/0. With no trusted proxy, all forwarded traffic is safely treated as the direct peer, which may share IP rate budgets until configured.

Template validation without loading secrets or starting services:

```sh
docker compose --env-file deploy/staging.env.example -f deploy/compose.staging.yml config --no-env-resolution --quiet
```

After the owner authorizes the destination, on that host:

```sh
# All references below are to this isolated staging project, not native LastBite.
dc() { docker compose --env-file deploy/.env.staging -f deploy/compose.staging.yml "$@"; }
dc config --quiet
dc build
dc up -d mysql redis
# Read the UUID from this approved staging server. Do not substitute the native UUID.
export EXPECTED_MYSQL_UUID="$(dc exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -Nse "SELECT @@server_uuid"')"
dc run --rm migrate
dc run --rm --entrypoint db-schema-check migrate --expected-server-uuid="$EXPECTED_MYSQL_UUID"
dc up -d backend worker frontend proxy
```

The migration runner defaults to native `lastbite` and requires explicit `--expected-database=lastbite_staging` for staging, matching DB_NAME and a verified server UUID. The migration service supplies this explicit scope. It only applies forward migrations, refuses dirty/untracked histories and never forces a version. Startup never auto-rebuilds the schema. Runtime readiness is dependency readiness, not proof a migration/release was approved; always run the schema checker before accepting traffic.

Verify TLS certificate/redirects, exact-origin CSRF, browser secure cookies, real verification mail, image/private-document access, pickup/handover, worker logs, outbox and backups before opening registration. Local Docker builds/config validation do not establish hosted staging correctness.

## First Admin: explicit owner action only

The existing private `cmd/seed-admin` creates an email-unverified Admin with bcrypt protection, hash-only verification token, encrypted mail and an append-only provisioning audit. Repeating the same Admin email does not replace its password. A conflicting ordinary account is rejected. There is no public Admin registration.

For native PowerShell, only after the owner authorizes the real identity:

```powershell
. ./scripts/import-env.ps1
$env:ADMIN_NAME = Read-Host 'Approved Admin name'
$env:ADMIN_EMAIL = Read-Host 'Approved Admin email'
$securePassword = Read-Host 'Strong Admin password' -AsSecureString
$buffer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
  $env:ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($buffer)
  go run ./cmd/seed-admin
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($buffer)
  Remove-Item Env:ADMIN_PASSWORD,Env:ADMIN_EMAIL,Env:ADMIN_NAME -ErrorAction SilentlyContinue
}
```

Do not put passwords in shell arguments/history, logs, issue trackers or source. In staging, use the approved host's secret injection mechanism and run the same CLI inside the backend image. Confirm actual mailbox ownership using the explicit Verify email action before dedicated `/admin/login`. No real native Admin was created during Phase 6.

## Backup, restoration and keys

Native [backup script](../scripts/backup-native.ps1) is read-only, verifies the intended UUID, refuses archive overwrite, applies restrictive Windows owner/SYSTEM ACL before writing, includes migration metadata/triggers/routines and configured media/KYC archives, and writes SHA-256 hashes. Example invocation from backend, after setting the intended private environment:

```powershell
./scripts/backup-native.ps1 -Destination '<private-local-directory>/NEW-APPROVED-BACKUP-DIRECTORY' -ExpectedServerUUID 'YOUR_VERIFIED_SERVER_UUID'
```

Use an approved durable encrypted backup destination for deployment; local scratch archives are not an offsite recovery strategy. DB/media capture must occur in an approved maintenance window or a coordinated consistent snapshot; live files can change between dump and ZIP. Verify configured media roots before archiving. Keys are intentionally not copied into DB/media archives. Back up AUTH_EMAIL_KEY, PICKUP_SECRET_KEY and version separately in the approved vault, with access and recovery control. Losing these keys prevents recovery of queued verification/outbox messages and reserved pickup credentials; do not silently replace them. Signing-key changes invalidate sessions and require explicit approval/communication.

A version-20 dump may contain the reproduced single-statement-trigger restore defect. Preserve it as historical evidence, but use the tested migration-21 backup procedure for new recovery points. Migration 21 retains the same append-only rules; its down migration is a semantic no-op and intentionally does not reintroduce the defect.

Restore procedure: verify manifest hashes and key availability; provision a separate approved recovery environment with blocked outbound real email; select a unique disposable test schema; restore the dump with the compatible mysql client; restore matching media snapshots with restrictive permissions; load the matching secret versions; run schema/relationship checks; verify private-ticket decryption and representative APIs; then perform a documented, owner-approved cutover. Never test restoration by overwriting native or production data. Do not edit out FK/audit protections to make a restore pass. The automated rehearsal uses two owned temporary schemas and synthetic encrypted/relational data; it does not certify a production-size restore or an encrypted external backup service.

## Monitoring and restarts

- `/live`: process liveness. `/ready`: bounded MySQL/Redis connectivity, generic public status. Legacy `/health` is retained for compatibility.
- Protected `GET /api/v1/admin/operations`: outbox pending/failed/exhausted totals and DB pool counters, no recipients/payloads/evidence. Worker-processing status explicitly says not_measured; inspect the worker's container readiness, safe logs, queue progression and actual completed jobs as well.
- HTTP logs contain a generated request ID, method, route template, status and duration. They omit request/response bodies, raw paths/query strings, cookies, JWTs, passwords and panic contents.
- Track sustained 5xx/readiness failures, DB pool waiting, repeated worker errors, growing/non-progressing mail backlog and any exhausted outbox entries. Set operational thresholds/escalation contacts with the owner; no availability SLA is invented.
- SMTP failure leaves the committed business action intact. Outbox retries are durable with capped attempts. Inspect exhausted failures privately; do not bulk reset/resend blindly. External SMTP acknowledgement can be uncertain, so transport delivery is at-least-once even when business outbox creation is deduplicated.
- Restart web/frontend/worker individually using `dc restart SERVICE`. Graceful web shutdown drains HTTP; worker cancellation waits for outbox and Asynq completion. The bounded shutdown deadline is 25 seconds; Compose gives 40 seconds. Test under real hosting termination behavior before launch.
- For MySQL/Redis maintenance, quiesce traffic, back up DB/media/keys and Redis persistence, verify the maintenance target, then restart the intended service. Never delete persistent volumes or use `down -v`. Redis outage must fail closed for rate-limited actions, not bypass controls. Native Redis was not recreated during this phase.

## Rollout and rollback

Before release: record image digests/config version (without secrets), schema version/UUID, backup hashes, migrations, smoke results and owner authorization. Prefer backward-compatible forward migrations. Put the affected site into maintenance before trigger/schema DDL; MySQL DDL is not a single rollbackable data transaction.

Rollback application code to the last compatible image/config while retaining DB/media/Redis volumes and matching encryption keys. Do not automatically run migration down or restore an older DB over new Claims. Assess schema compatibility and queued-job/outbox semantics first. Any destructive restore/cutover requires explicit owner approval and a recovery point. For a dirty migration, stop and inspect; never force the version to hide a failure.

## Incident and food-safety response

Investigate reports privately, preserve evidence/audit, and use existing Admin hiding/suspension when justified. Effective moderation blocks pickup/new Claims, cancels active reservations safely and preserves Collected history. Warning alone does not penalize. Reporter identity is not disclosed. Reactivation does not recreate reservations or republish food. Escalate suspected account compromise and food-safety/privacy incidents to the designated human owner; do not claim photos/reviews/ML provide food-safety certification. No automatic punishment rule or legal retention deadline is introduced here.

CI definition: [quality workflow](../../.github/workflows/quality.yml). It has isolated services, generated CI-only keys and no deployment step or production secrets. GitHub execution/branch protections remain unverified until an actual repository/remote is provided. Use the intended application repository root and keep workspace-parent scratch/backup directories outside source control; do not initialize a parent repository that includes private recovery archives.
