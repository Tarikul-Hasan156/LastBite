# Phase 6 — Security review

> Publication note: local server identifiers and private machine/archive paths have been generalized. Original local evidence is retained outside this source repository.

Date: 5 November 2026. Scope: the approved core marketplace, existing Go/Gin/MySQL/Redis/Next architecture. This is an engineering security review, not an ASVS/WCAG certification, penetration-test certificate or legal compliance opinion.

## Baseline and safeguards

The existing Phase 2–5 reports, migrations, PRD/TRD/UI/schema references and source were inspected. Native MySQL 8.0.42, `lastbite`, UUID `YOUR_VERIFIED_SERVER_UUID`, was clean at version 20 with empty domain tables. Git metadata is absent. No Git repository was initialized, private environment overwritten, active signing/encryption key rotated, native Admin fabricated or native Redis DB 0 reset.

## Findings, impact and fixes

| Finding | Risk/impact | Implemented treatment | Evidence |
|---|---|---|---|
| Native audit trigger dump could not be restored | High recovery risk: MySQL emitted executable-comment SQL containing a single-statement trigger terminator; restore failed with ERROR 1064 | Migration 21 wraps the four identical append-only SIGNAL rules in BEGIN/END. No historical migration/data changes. Down migration retains the semantically identical safe bodies | Actual failure reproduced before fix; actual mysqldump/mysql restore passed afterward, including encrypted pickup and relational data |
| Browser test default pointed at native frontend | High accidental native-data contamination risk | Default isolated 3001, forbidden native/arbitrary targets, pre-write SQL/Redis scope attestation, read-only-only 3002 smoke and guarded fresh test counter namespaces; all numeric limits preserved | Native-target/attestation rejection tests and full isolation-attested Chrome rerun |
| Staging treated as development for transport validation | High configuration risk if an operator supplied an HTTP staging origin | Only development/test/staging/production accepted; staging and production require HTTPS, explicit SMTP host/from and a pickup key | Config regression tests |
| Private local environment had broad Windows Users read access | High local secret exposure risk | Restricted the environment file and native private-storage ACL to owner/SYSTEM/Administrators; original ACL descriptors saved in the restricted recovery archive. Environment content hash verified unchanged | Before/after SID-based ACL inspection; no keys/settings rotated |
| Docker build contexts included private/media directories | High potential privacy exposure in build context/layers | Backend excludes private/media/backups/env/key files; frontend excludes env/cache/key files; examples only contain placeholders | Dockerignore review and image builds; no native keys passed into builds |
| Legacy MySQL host binding | Medium accidental network exposure | Loopback-only legacy binding; new staging MySQL/Redis have no published host ports | Compose validation; native services were not recreated |
| Backend container root user | Medium unnecessary privilege | Dedicated UID/GID 10001; staging capability drop, no-new-privileges, read-only backend root with dedicated media volumes | Final backend image build plus Linux runtime UID/read-only filesystem/dependency readiness/API smoke and clean SIGTERM shutdown |
| Missing runtime/dependency readiness distinction | Operational safety risk during DB/Redis failures | `/live` reports process liveness; `/ready` checks DB and Redis with bounded timeout and generic response; old `/health` remains compatible | Real connection-failure/recovery tests; no native outage injected |
| No correlated safe request logs | Operational investigation/privacy risk | Generated request IDs and route-template/status/duration logs; bodies, query strings, raw resource paths, authentication headers and panic contents excluded | Redaction/recovery unit test |
| Proxy deployment requirements unclear | Rate-limit IP trust risk | No proxies trusted by default; only explicit non-universal CIDR configuration accepted. Staging edge replaces incoming X-Forwarded-For | Proxy configuration tests and staging template. Hosted chain remains unverified |
| Browser response hardening absent | Defense-in-depth gap | CSP, frame denial, nosniff, no-referrer, permission restrictions; HSTS only explicit HTTPS deployment | Browser/production smoke checks in QA report |
| Camera could stay mounted when switching to manual verification | Privacy/UX defect | Changing verification mode stops camera and clears obsolete errors; scanner's existing delayed-acquisition/unmount cleanup preserved | Permission-denial/unsupported-feature simulations plus real QR credential submission |
| Admin CLI lacked explicit provisioning event | Audit gap | Private CLI flow now records `admin_provisioned` transactionally without credentials; required email verification preserved | Existing Admin provisioning/idempotency/authentication integration tests |
| Process and worker lifecycle tied together | Deployment/restart risk | `APP_PROCESS=all/web/worker`; default all preserves local behavior. HTTP draining and outbox/Asynq completion are awaited at shutdown | Build, worker restart/replay test and runtime smoke |

## Dependency assessment

Initial official `govulncheck` reported 21 potential reachable findings across Go standard-library and image/network/QUIC packages. Conservative interface call graphs are not proof every reported path is exploitable: this application does not start an HTTP/3 server, and TIFF/BMP uploads are rejected after format inspection. However, WebP decoding and TLS/HTTP paths justify scoped security updates.

The existing installed runtime was Go 1.26.5 despite the older go.mod language floor. The selected toolchain is now **Go 1.26.10**, with the language floor raised to 1.26 as required by the fixed libraries. Scoped updates: `x/image` 0.45.0, `x/net` 0.60.0, QUIC 0.59.1 and their required x/crypto/sys/text dependencies. Lock/checksum files retained; no framework/authentication replacement. Docker and CI select the same Go patch.

Final official scan: **0 reachable findings, 0 affected imported packages**; **3 module-only findings** remain outside the analyzed call paths. Affected unused packages are x/net/html (GO-2026-6866, GO-2026-6860) and x/crypto/openpgp (GO-2026-5932); detailed inventory is in the final QA evidence. Scanner output is not proof of zero security risk.

`npm audit --omit=dev`: **0 runtime findings**. Full audit: **8 moderate development-only findings** rooted in minimatch globparts amplification, advisory GHSA-g3hv-75wg-m249, through typescript-eslint/eslint-config-next. These tools process repository lint configuration/files, not marketplace HTTP input. The registry proposes downgrading eslint-config-next to another major line; that incompatible automatic change was intentionally not applied. CI timeout and trusted configuration reduce exposure; reassess compatible tooling fixes before accepting untrusted lint configurations. No runtime high/critical npm finding was reported.

## Existing controls verified/preserved

- bcrypt cost 12 and 12–72 byte password bounds; generic login/registration handling and equal-cost missing-account comparison.
- Hash-only verification/rotating refresh tokens; 15-minute access JWT with issuer/audience/algorithm/expiry checks; refresh-family replay revocation.
- Secure HttpOnly Strict SameSite host cookies; exact-origin/double-submit CSRF; no broad cross-origin permission. No public Admin registration.
- Active/verified account and role/ownership checks; Seller approval separate from email verification; session revocation survives reactivation.
- Encrypted pickup/outbox payloads; no pickup credentials on Seller list endpoints; IDOR checks and preserved KYC access controls.
- Parameterized SQL, strict JSON, bounded bodies/images/pagination, image re-encoding and format/pixel limits.
- Database uniqueness/FKs/CHECKs/immutable snapshots and append-only audits; idempotent restoration and moderation race protection.
- Public reviews exclude Claim/Consumer identity; reports keep reporter identity/evidence inside Admin investigation. Generic target/reporter notices remain separated.

## Limits and launch gates

The compatible static Next CSP permits inline framework scripts/styles; it is not a strict nonce CSP. React escaping and safe rendering remain necessary. No formal full penetration test or accessibility certification was conducted. No real hosting, DNS/TLS, external SMTP delivery, physical-camera/device or production-scale load result is implied.

Native local DB credentials were preserved rather than rotated; staging uses a separate least-privilege DML runtime account and explicit migration identity. Disk/media/backup encryption, secret-vault/key recovery, retention/legal terms, incident ownership and accepted recovery objectives require owner/deployment review. Never lose/replace the active outbox/pickup encryption keys without an approved data migration; a DB dump cannot recover those keys.
