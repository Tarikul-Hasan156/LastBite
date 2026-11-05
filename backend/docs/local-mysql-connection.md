# Native MySQL connection and setup verification

> Publication note: local server identifiers and private machine/archive paths have been generalized. Original local evidence is retained outside this source repository.

Verified: 2026-11-03. Local setup completed; no additional MySQL Server installation was performed.

## Intended server and database

- Existing native MySQL Server: 127.0.0.1:3306, version 8.0.42.
- Server UUID: YOUR_VERIFIED_SERVER_UUID.
- Workbench's existing root session previously confirmed this local server and the absence of a lastbite schema/account.
- The user then supplied valid local credentials through .env.example. Credentials were moved into the ignored project .env as explicit DB_* overrides. The example file now contains placeholders only. Existing Docker MYSQL_* settings in .env were preserved.
- Created only the previously missing `lastbite` schema. No other database was modified; no schema reset, data deletion, user creation, password reset or GRANT operation was performed.

## Applied migrations and results

- Used the official golang-migrate v4.17.1 Go library with the reviewed embedded migration files 000001-000016.
- The runner requires an explicit `lastbite` database and the expected server UUID. It refuses unknown existing tables without migration tracking, dirty history, other database names and server identity mismatches. It supports forward migrations only; no force/down/drop feature is exposed.
- Applied version: 16; dirty: false.
- Tables: 14 domain tables plus schema_migrations (15 total); the full inventory is recorded in database-schema-completion.md.
- Read-only preflight: no existing users, no normalization collisions, no pending identity backfill. ML reports remain empty.
- Go driver check: database=lastbite, version=8.0.42, session time_zone=+00:00, expected server UUID, 15 tables.
- Backend /health returned HTTP success with {"database":"up","status":"ok"}.
- Targeted configuration/driver tests, command compilation, historical migration checksum checks and go vet passed. Earlier identity integration tests remain documented separately; no destructive tests ran on the native database.

## Running locally

From backend/:

```powershell
.\check-db.ps1
.\start-backend.ps1
```

The scripts load the private project .env as data, not executable code. Process environment settings take precedence over file values. Explicit DB_USER/DB_PASSWORD/DB_NAME override legacy MYSQL_USER/MYSQL_PASSWORD/MYSQL_DATABASE. The application does not auto-run migrations or start Docker.

The development backend was started separately in the background on port 8080 with local settings. It uses the user-supplied root credential for this local setup. A dedicated least-privilege application account and separate DDL account remain production deployment work; this task did not alter existing MySQL accounts.

## Viewing in MySQL Workbench

Use the existing root connection to localhost or 127.0.0.1, port 3306. Refresh the Schemas panel, then expand lastbite > Tables. The Go backend points to that same native server, not the isolated Docker integration-test server.

Read-only checks:

```sql
SHOW DATABASES LIKE 'lastbite';
SHOW TABLES FROM lastbite;
SELECT version, dirty FROM lastbite.schema_migrations;
```

Expected migration row: version=16, dirty=0. [verify-local-mysql.sql](verify-local-mysql.sql) contains additional read-only server identity queries. Workbench's tree was not refreshed through automation after setup because its earlier app-control permission was denied; native server metadata and the Go connection/health endpoint are verified.

## Migration command

For future reviewed forward changes, after backup and target review, load the private environment and run:

```powershell
. .\scripts\import-env.ps1
go run ./cmd/db-migrate --expected-server-uuid=YOUR_VERIFIED_SERVER_UUID --apply
```

Do not re-create tables manually or edit historical SQL. Do not use the application Compose stack for this native setup: that stack defines a different Docker MySQL server.


The remaining schema upgrade is complete. See [database-schema-completion.md](database-schema-completion.md) for the full table inventory, constraints, tests and Authentication readiness conclusion.
