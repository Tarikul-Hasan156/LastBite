# LastBite

A surplus-food marketplace for verified Sellers, Consumers and Admins. The approved core marketplace uses real authenticated Go APIs; ML, payments, SMS and other deferred modules are not implemented.

## Current readiness

The owner has [confirmed Consumer, Seller and privately provisioned Admin real-email verification and login](backend/docs/phase-7-real-email-acceptance.md). Restricted SMTP was disabled afterward. See the [Phase 7 source synchronization report](backend/docs/phase-7-github-sync-report.md) for publication validation. This is not external/mobile or production acceptance.

Local-only Phase 7 staging is documented in the [Phase 7 evidence](backend/docs/zero-cost-staging-phase-7.md), [local staging runbook](backend/docs/phase-7-local-staging-runbook.md), and [protected tunnel preparation](backend/docs/phase-7-quick-tunnel-runbook.md). Public access remains disabled; Mailpit delivery does not establish external SMTP authorization.

Start with the [Phase 6 readiness report](backend/docs/deployment-readiness-phase-6.md), [QA evidence](backend/docs/phase-6-qa-report.md), [security findings](backend/docs/phase-6-security-review.md) and [deployment runbook](backend/docs/phase-6-deployment-runbook.md). Local QA does not imply hosted staging, controlled-pilot or production readiness.

## Structure

- [backend/](backend/): Go/Gin Handler → Service → Repository, MySQL, Redis/Asynq and encrypted email outbox.
- [frontend/](frontend/): English-only Next.js UI; [frontend instructions](frontend/README.md).
- [deploy/](deploy/): isolated staging templates, not an already-deployed environment.
- [ml-service/](ml-service/): deferred integration point; ML remains disabled.

## Native local development

Use the existing Workbench MySQL Server and `lastbite` database. Never replace an existing private environment with the example or start a duplicate MySQL Server. Private credentials/keys belong in the ignored root environment, not examples or source. Preserve existing encryption keys.

With the existing local configuration and Go toolchain available:

```powershell
cd backend
./start-backend.ps1
```

The script validates the existing database connection and starts the API; it does not recreate schema/data. Current dependency security fixes select Go 1.26.10 automatically through go.mod. Redis and the configured safe development SMTP service must also be available.

In a second terminal, with Node 24:

```sh
cd frontend
npm ci
npm run dev
```

Open http://localhost:3000. Process liveness is `/live`; dependency readiness is `/ready`; legacy `/health` remains compatible. See the runbook for worker separation and graceful restart. Do not launch another server on an occupied port.

## Testing

Go integration tests require explicitly isolated loopback `LASTBITE_TEST_DSN` with base database `lastbite_schema_test`. Without it integration tests skip; a bare passing unit run is not database verification. Phase 6 recovery needs compatible mysql/mysqldump clients and `LASTBITE_TEST_MYSQL_BIN`; Redis failure/restart tests use designated test DB 2.

```sh
cd backend
go test ./... -count=1 -timeout=10m
go vet ./...
```

Browser tests default to isolated http://localhost:3001 and require backend SQL/Redis isolation attestation before any mutating scenario. Native localhost:3000 and arbitrary targets are rejected. A separately labelled localhost:3002 production smoke requires explicit read-only mode and excludes mutating tests. Details: [QA/runbook](backend/docs/phase-6-deployment-runbook.md).

## Migrations, staging and data safety

Never edit applied migrations. Use the existing forward-only runner with matching database and server UUID, reviewed migration and verified backup. Current native schema is clean version 21; the Phase 6 report explains its dump-safe audit-trigger fix.

Legacy root Compose is retained as an alternative historical development stack, not the native Workbench startup procedure. Do not use broad `docker compose up` to replace the desktop server. The [isolated staging Compose](deploy/compose.staging.yml) has separate database/state/secrets/media and no public MySQL/Redis ports. Public hosting, DNS, real SMTP, real Admin provisioning, key rotation and destructive restore require explicit owner authorization.

## Source-control publication

The application source, safe templates and sanitized development reports belong in this repository. Private environment files, uploaded/KYC data, original private requirements PDFs, local mail/DB state, backups and build outputs do not. Keep recovery archives outside this repository root.

The quality workflow initially uses manual dispatch so publication does not consume unapproved hosted CI usage. Its isolated quality gates remain available; an owner may enable automatic triggers after confirming the applicable free allowance and billing controls. No hosted CI success or deployment is implied by local validation.
