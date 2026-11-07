# Phase 7 Part 2 — Protected tunnel and physical mobile acceptance

Updated: **7 November 2026**. **Initial protected access and Consumer login succeeded; stable Cloudflare sessions remain blocked by approximately five-second expiry.** The owner confirmed a later protected retest after the initial Forbidden incident. The latest acceptance record immediately below supersedes historical preparation/incident pending statements elsewhere in this file. No public retest, SMTP activation or deployment is part of the current GitHub synchronization.

## Latest owner-confirmed acceptance — 7 November 2026

The owner supplied these real-world observations for publication. They are **owner-confirmed acceptance**, not new agent-executed browser/device tests during synchronization. Initial access/login and long-duration session stability are separate results.

| Scenario | Latest evidence and result |
|---|---|
| Anonymous visitor | Cloudflare authentication challenge: **OWNER CONFIRMED PASS** |
| Unauthorized visitor | Non-approved email denied: **OWNER CONFIRMED PASS** |
| Approved visitor | Real Cloudflare PIN completed; marker-bearing closed HTTP **503** reached: **OWNER CONFIRMED PASS** |
| Application gate | Opened only after explicit owner security attestation: **OWNER CONFIRMED PASS** |
| Desktop | Protected LastBite homepage served through temporary HTTPS: **OWNER CONFIRMED PASS** |
| Android | External homepage worked over actual mobile data: **OWNER CONFIRMED PASS** |
| Consumer login | Successful login observed, per owner-provided evidence: **PASS for initial login**, not persistent session acceptance |
| iPhone Consumer | Successful Consumer login: **OWNER REPORTED PASS**, not independently repeated by the agent |
| Shutdown | Connector and optional edge stopped, localhost restored, private credentials/staging data preserved: **OWNER CONFIRMED PASS** |
| Prior three-role email | Consumer/Seller/private Admin real verification and login remain [owner-confirmed prior acceptance](phase-7-real-email-acceptance.md); not re-run |

**Unresolved blocker:** the owner observed Cloudflare access sessions expiring after approximately **five seconds**, causing repeated Cloudflare authentication. This resembles the symptom in [upstream cloudflared issue #1752](https://github.com/cloudflare/cloudflared/issues/1752), reviewed during publication. The issue is a comparison, not proof of identical root cause. No connector/provider fix, broker change, cookie workaround or successful long-duration retest is claimed. LastBite application JWT/session behavior must not be confused with the independent Cloudflare access session.

The earlier Forbidden response's precise cause was not established. The later successful PIN-to-503/app access is evidence that initial entry worked on that retest; it does not retroactively prove the first response's source or resolve session lifetime. No authentication, CSP, CSRF, TLS, email allowlist or role restriction was relaxed to work around the expiry.

**Still pending:** stable long-duration external authentication; full Consumer workflow; complete Seller/Admin mobile acceptance; physical QR camera scanning; pickup OTP, explicit handover and inventory acceptance; final production deployment and operations. Do not infer these passed from an initial homepage/login. The tunnel is stopped. Further live diagnostics require a separate owner-controlled activation, with existing exact-email protection retained; never use an unrestricted tunnel as fallback.

Current source-publication evidence is recorded separately in the [protected tunnel GitHub synchronization report](phase-7-protected-tunnel-github-sync.md). Historical sections below retain their original observations/test timings; current synchronization tests are reported in that separate report.

## Historical preparation and first-incident record — 6 November 2026

## Baseline and scope

Baseline branch `main`, commit `bcc117e87e13e9f4aff6313a7d847b11f8f76c98`, initially clean. Existing Go/Gin, Next.js, authentication, pickup policies and migrations 1–21 are retained. The [publication report](phase-7-github-sync-report.md), [three-role owner acceptance](phase-7-real-email-acceptance.md), Phase 7 staging/SMTP/unified-email runbooks and Phase 6 readiness report were reviewed. Owner-confirmed real inbox acceptance remains distinct from current checks; no accounts were reverified or new real Admins provisioned.

Actual project: `lastbite-local-staging`; dedicated `lastbite_staging` MySQL and authenticated Redis. Local app `https://localhost:3443`, private Mailpit UI `http://127.0.0.1:18025`. Optional protected edge uses **loopback-only** `https://localhost:3444`. Native `lastbite`, native Redis, credentials, accounts, records, KYC/media and populated volumes were not modified/reset.

## Protected architecture and implementation

Approved visitor → Cloudflare email PIN → exact temporary HTTPS hostname → connector with verified localhost origin TLS → loopback-only closed-by-default Caddy gate → existing frontend/API → existing LastBite login/RBAC.

Cloudflare access never creates a LastBite account, verifies its email or replaces its login. Link verification, Seller approval, private Admin provisioning, six-digit pickup OTP, independent QR, explicit handover and existing business rules remain unchanged. No public Admin registration or navigation was added.

The existing [controller](../../deploy/scripts/quick-tunnel.ps1) now supports:

- `configure`: secure local input and independent exact-email visitor approval; no SMTP identity inference. The private allowlist is stored under ignored staging state with restricted Windows ACLs. Status exposes counts only. Operators may review identities privately using a local editor; do not paste them into logs/reports.
- `preflight`: pin official executable hash/version/capabilities; validate desired and live staging scope, Mailpit, loopback bindings, schema and readiness without a tunnel.
- `prepare`: start only the optional local edge with gate disabled, verify CA/SNI TLS and HTTP 503 including forged Host.
- `start`: local interactive final approval required; redirected input is refused. No unattended approval flag, unrestricted fallback, Windows service or startup hook exists. A foreground controller owns the child connector and performs cleanup on normal exit. Default active application duration is 30 minutes, operator-selectable 5–120 minutes. The earlier email-PIN inspection stage remains owner-controlled while the app gate is closed.
- `status`: omit private identities and the temporary hostname.
- `stop`: request shutdown, close the gate first, stop only the recorded executable/PID/start-time match, restore local-only application origin and stop the optional edge. No volume/data deletion. On Docker failure, cut access by stopping the owned connector and report incomplete local restoration.

The [origin overlay](../../deploy/compose.protected-tunnel.yml) changes only backend/worker `APP_ORIGIN` through a private runtime value. It does not overwrite the original private environment, encryption keys or SMTP configuration. The exact temporary hostname is not stored in permanent source. [Pure policy helpers](../../deploy/scripts/tunnel-policy.ps1) reject wildcard visitors, malformed lists and non-exact HTTPS origins.

The CLI uses repeated exact `--allowed-mail` flags, fixed `https://localhost:3444`, the existing CA and explicit `localhost` TLS server name. HTTP Host remains the generated public host and Caddy accepts only that exact configured host. Metrics bind loopback; management diagnostics are disabled. Inherited tunnel/proxy variables are removed from the child and an explicit empty private config prevents unrelated default-config injection. Normal certificate verification stays enabled. Privileged local process inspection can see CLI address arguments; they are not frontend data or public logs. Raw connector output is consumed privately and not printed as diagnostic evidence.

## Approval and staged activation gates

**No exact visitor addresses have been supplied or configured. No final `APPROVE-PROTECTED-TUNNEL` approval has been obtained. No temporary public hostname exists.** The task prompt itself is not activation approval.

After configuring identities and completing local preflight, the owner must type `APPROVE-PROTECTED-TUNNEL` directly in a local PowerShell 7 terminal. The controller first creates only an email-protected connector while the application gate stays closed. It displays the temporary URL privately in that terminal.

Before the app gate opens, the owner must use separate fresh/private browser sessions to observe:

1. Anonymous access receives the Cloudflare email challenge.
2. An explicitly non-approved test identity cannot gain access.
3. An approved identity receives and completes the real Cloudflare PIN, reaching only the closed LastBite **503** gate.

If any check is unavailable or inconclusive, **do not attest success**. Abort with Ctrl+C and keep the app closed; report the limitation. Only after all three actual observations may the owner type `VERIFIED-PIN-AND-DENIAL`. This is recorded as an **owner attestation**, not automated browser proof. LastBite SMTP remains disabled for external delivery; Cloudflare's independent access PIN is separate.

The controller then sets only the exact HTTPS application origin, updates the existing application processes, independently inspects their actual project/origin/staging/Mailpit environment before opening the exact-host gate, and verifies local readiness, forged-Host denial and hidden operations. A local curl check is never treated as proof of Cloudflare authentication. Approved physical visitors still need their own verified LastBite credentials. Do not publish the temporary URL in Git/report/chat without a separate reason/approval.

## Operator commands

From the existing repository root, in **PowerShell 7**:

```powershell
./deploy/scripts/quick-tunnel.ps1 preflight -CloudflaredPath D:/LastBite/tmp/cloudflared/cloudflared.exe
./deploy/scripts/quick-tunnel.ps1 configure
./deploy/scripts/quick-tunnel.ps1 prepare -CloudflaredPath D:/LastBite/tmp/cloudflared/cloudflared.exe
# Only when ready for explicit local final approval and live browser checks:
./deploy/scripts/quick-tunnel.ps1 start -CloudflaredPath D:/LastBite/tmp/cloudflared/cloudflared.exe
```

Keep the owning terminal open throughout testing. Enter or Ctrl+C initiates normal shutdown. After terminal loss, or for emergency shutdown from a separate terminal:

```powershell
./deploy/scripts/quick-tunnel.ps1 stop
./deploy/scripts/quick-tunnel.ps1 status
./deploy/scripts/local-staging.ps1 check
```

Never type approval strings on the owner's behalf. Never run a generic Quick Tunnel command. The controller persists its owned PID, exact executable and start timestamp privately; PID reuse is rejected. A second start cannot race the same foreground controller. An emergency stop request prevents the owning controller from continuing activation and terminates only its connector. If the owner abruptly kills the terminal/OS, finally cleanup is not guaranteed: run explicit `stop` recovery and investigate any failure before restarting. If a PID/path mismatch occurs, do not kill arbitrary processes; inspect privately. Do not run competing manual Compose origin edits during a session.

## Current test evidence

| Check | Actual result |
|---|---|
| Official release metadata / existing executable | **Passed**, cloudflared **2026.10.7**, SHA-256 matches official Windows amd64 asset; reused, no download |
| Required CLI flags | **Passed**, email allowlist, CA pool, origin server name, config, metrics and diagnostic controls present; help/version only |
| Desired + live service isolation | **Passed**, owned project, staging DB/Redis, no internal service host bindings; published app/Mailpit/optional edge loopback-only |
| Schema/readiness | **Passed**, existing checker clean migration **21**, required tables verified; backend/worker ready |
| Mail transport | **Mailpit**, existing restricted Google policy expired; no renewal or external email attempted |
| Local policy regression script | **26 passed**, exact visitors/normalization, malformed input, exact origin, protected TLS arguments, process ownership and controller parsing |
| Read-only local HTTPS smoke | **18 passed**, real CA verification, three Host/forwarded-header gate checks, private/diagnostic path denial, app 200, CSP/camera policy/HSTS, unauthenticated `me`/Admin 401, operations 404, Secure host-only Strict CSRF cookie, valid CSRF pair with forged Origin rejected 403 |
| Backend security tests | `go test ./internal/middleware ./internal/config -count=1` **passed**, 2.730s / 1.292s; matching `go vet` **passed** |
| PowerShell syntax / Compose / Caddy | **Passed**, controller/helper/scripts parse; exact-origin overlay validated without applying; Caddy configuration valid |
| Local optional edge shutdown | **Passed**, closed gate verified before edge stop; localhost app **200**, **0 cloudflared processes** |
| Private files / migrations | Verified unchanged against the existing private integrity baseline; no applied SQL migration edited |
| Proposed source secret scan | Local Gitleaks **0 findings**; private in-memory comparison against **14 known credential values, 0 matches**; no credential values printed |

Full Go/frontend/Playwright results in the publication report are prior baseline evidence, not rerun/physical acceptance for this task. No frontend application or Go source changed here. A sandbox-only CA read was initially denied; the same smoke was rerun in owner context without weakening ACLs.

Defects caught during current validation: exact-origin regex initially admitted a trailing newline and now uses strict string anchors; immediate edge restart initially raced TLS readiness and now uses bounded retries without bypassing verification. The Node smoke initially inferred TLS SNI from its deliberately forged HTTP Host; it now explicitly verifies `localhost`, matching the connector's required TLS server-name configuration. Final local checks passed after those corrections.

## Physical acceptance matrix — all pending

Use existing verified staging Consumer/Seller/private Admin credentials privately. Synthetic records only. Pending Seller approval must remain pending unless an authorized Admin explicitly uses the existing legitimate approval workflow; never edit role/status/stock directly.

| Area | Required observations | Status |
|---|---|---|
| Cloudflare barrier | Anonymous challenge, approved real PIN, explicit non-approved denial, HTTPS after access | **Pending** exact visitors + local activation approval + interactive browser evidence |
| Consumer mobile | Physical Safari/Chrome responsive layout, login/session, browse/search/details, eligible synthetic Claim (max 3 preserved), ticket, cancellation/history, refresh/logout/network changes | **Pending** |
| Seller mobile | Login/dashboard/status, publishing restriction or legitimate approved workflow, synthetic post/Claim management, pickup verification, explicit handover, logout | **Pending** |
| Admin mobile | Existing direct login path, RBAC, safe synthetic Seller/moderation/review/account workflows and audit history | **Pending** |
| Physical camera | iPhone Safari; Android Chrome when available; secure context, grant/deny/unavailable/unsupported, opening/closing/navigation cleanup | **Pending** |
| QR / OTP | Valid/invalid/expired/replayed/wrong-Seller QR, six-digit OTP fallback, 5-failure/15-minute shared lock, independent credentials, explicit full handover/inventory consistency | **Pending** |
| External application security | Authenticated Secure/HttpOnly session cookies, exact active-origin CSRF, role/resource restrictions, refresh/logout, no diagnostics/Mailpit/secret/private service exposure | **Pending** behind an actually protected tunnel |
| Public shutdown/reconnect | Old URL no longer serves app after stop; new hostname requires fresh approval/PIN checks; localhost restored | **Pending**, no public process/URL existed to test |

Desktop mocks/emulation are not physical testing. No real account login, physical camera, pickup or external-email action occurred in this task. Do not mark any pending scenario passed based on preflight. Registration requiring new real emails needs a separately approved existing restricted SMTP window and exact active-origin links; do not deliver old localhost-origin payloads or alter historical notifications.

## Final state and files

Local preparation complete; **full Level A remains partial** because no exact visitor allowlist has been approved. Levels B (protected external activation), C (physical acceptance), and public part of D (external shutdown proof) are pending. Local-only shutdown/restoration is verified. No public process or URL remains. The original local app and all private state/data remain preserved. Phase 7 and production readiness are **not** declared complete.

Changed files: [controller](../../deploy/scripts/quick-tunnel.ps1), [pure helpers](../../deploy/scripts/tunnel-policy.ps1), [policy tests](../../deploy/scripts/test-tunnel-policy.ps1), [local smoke](../../deploy/scripts/test-tunnel-local.cjs), [origin overlay](../../deploy/compose.protected-tunnel.yml), [updated tunnel runbook](phase-7-quick-tunnel-runbook.md), and this report. Changes remain **uncommitted/unpushed**, as instructed. No migration, frontend UI or application business-rule changes.

Official references: [Quick Tunnels/email restriction](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/), [verified release](https://github.com/cloudflare/cloudflared/releases/tag/2026.10.7). The owner supplies approved exact visitor identities locally, then separately performs final interactive activation approval and PIN/denial checks. Zero-cost temporary testing is not permanent hosting or a production capacity guarantee.

## Incident update — Forbidden and shutdown ownership mismatch

### Observed incident, not inferred success

The owner approved **one exact visitor address** privately, passed preflight, typed the required activation approval, obtained a temporary hostname and submitted the Cloudflare email PIN. The browser then displayed plain **Forbidden**, rather than the expected closed LastBite 503. This is **not evidence that Cloudflare authentication succeeded**. The owner did not enter `VERIFIED-PIN-AND-DENIAL`; the application was never intentionally enabled.

The separate stop command rejected the recorded PID as an ownership mismatch. The owner closed only the dedicated edge, inspected the exact connector and stopped it manually. Initial sanitized inspection in this task confirmed `closed-gate`, recorded activation approval, **no access attestation** and **no remaining connector process**. Private visitor address, hostname, state identifiers and credentials are omitted here.

### Confirmed shutdown root cause

The old predicate compared `state.startedUtc` directly with `process.StartTime.ToUniversalTime().ToString('O')`. PowerShell 7 `ConvertFrom-Json` converts ISO timestamps into **System.DateTime**. A controlled reproduction with the same process identity returned **true before serialization and false after JSON deserialization**. The actual incident record also had a DateTime-typed start field. This establishes the serialization/type bug; no CIM CreationDate conversion was used in this controller, and no evidence of PID reuse was found after the owner had stopped the process.

New records persist the exact Windows creation **FILETIME as a decimal string**, without precision tolerance. Legacy records normalize explicitly zoned string/DateTime/DateTimeOffset values to the same UTC instant; ambiguous local/unspecified timestamps fail closed. Canonical absolute Windows executable paths use ordinal case-insensitive comparison. PID, exact creation instant, path and pinned executable digest must all match. No PID or visitor identity is hardcoded.

A retained process handle is acquired before verification and termination to avoid killing a reused PID through a later numeric lookup. An exited connector is detected safely. The actual harmless PowerShell child-process test confirmed that an invalid creation identity or digest leaves the child alive; the correct identity stops only that owned child, and another stop reports already-exited.

The previous cleanup also stopped prematurely on identity errors. A shared tested shutdown sequencer now attempts **gate closure → verified connector stop → optional edge stop → origin restoration → local health**, even if an earlier stage fails. An unidentifiable process is never killed. Failed stages are recorded as `recovery-required`, not successful shutdown. Original session evidence is retained in a restricted ignored private evidence file before reconciliation. Repeated stop is idempotent; the existing approved visitor configuration is preserved. No application restart is needed when the live processes already use the original local origin.

### Forbidden: confirmed boundaries versus hypotheses

Local Caddy configuration has no closed-gate 403 response or authentication directive. Its disabled route precedes exact-host routing and returns **503 for every Host**, including the generated-host shape and forged forwarding headers. An unset `TUNNEL_HOST` is expected while disabled; the exact hostname is required only for opening the application after successful PIN/denial checks. TLS uses the original CA and explicit localhost SNI, with the original public HTTP Host preserved. Current actual local probes confirmed these behaviors.

The [official 2026.10.7 authentication handler](https://github.com/cloudflare/cloudflared/blob/2026.10.7/quicktunnelauth/handler.go) can issue plain 403 Forbidden during callback authorization **before origin ingress**. Its [authorization implementation](https://github.com/cloudflare/cloudflared/blob/2026.10.7/quicktunnelauth/authorization.go) includes assertion validation, exact recipient authorization and session issuance. This matches a possible failure layer, but does not prove which branch occurred in this incident. No verified upstream issue or reason to relax access policy was established.

Unconfirmed possibilities include broker assertion/issuer/audience/state/expiration/JWKS validation, allowlist-versus-asserted identity differences, session/callback behavior, or another upstream rejection. A submitted PIN alone does not establish an authenticated session. No browser redirect/cookie/header capture or historical Caddy access event can now attribute the old response conclusively; raw connector lines were previously discarded. The expired temporary URL was **not retried**. No unrelated Next.js/Go authentication changes were made.

### Safe diagnostics for the owner retest

The edge now stamps `X-LastBite-Tunnel-Edge: lastbite-staging`; disabled responses also carry `X-LastBite-Tunnel-Gate: closed`. A browser response with those markers plus **503** identifies the expected origin gate. Their absence alone is not proof of which upstream system failed. `Server: cloudflare`/`CF-Ray` alone also cannot distinguish an origin response proxied through Cloudflare.

Caddy access logs delete the entire request object, response headers and user identity. Status/duration counters remain; **14 actual local requests** were checked for successful field deletion. No URL, request/cookie/auth header, visitor identity or client IP is retained by this access format. The `diagnose` action outputs only selected status counts, session state and attestation presence. Local probes also increment counts, so counts alone do not prove that the visitor request reached Caddy.

The foreground controller consumes output while waiting for the PIN attestation and checks emergency-stop requests during that wait. Only fixed sanitized error categories are recorded/displayed, such as `recipient-not-allowed` or `assertion-validation-failed`; raw connector errors, PINs, URLs, email values and cookies are discarded. A maximum of 50 categorized events is retained privately. Absence of a category is inconclusive because not every upstream failure is emitted by the connector. Never send a HAR, cookie jar, callback query string, full screenshot/URL or PIN as diagnostic evidence.

If Forbidden recurs, keep the app closed, note only the failed request **method/status**, whether it was a callback or app route (no query values), the two marker values/presence and any fixed diagnostic category. Compare a fresh local `diagnose` snapshot around one controlled browser attempt while avoiding local probes. A callback 403 with a connector rejection category and no corresponding origin request would support a pre-origin rejection. Abort without attestation if any result is ambiguous.

### Current verification results

| Current check | Observed result |
|---|---|
| Focused offline policy/lifecycle suite | **43 passed**, including legacy JSON round-trip, UTC/+06 typed timestamps, canonical paths, one-tick PID-reuse rejection, digest rejection, actual harmless owned child termination, repeated stop, injected Docker/identity failures, partial-start/finally cleanup and approval-before-open ordering |
| Real local HTTPS smoke | **21 passed**, trusted CA/localhost SNI, expected authorized-host-shape/forged-host 503, explicit gate markers, private paths, CSRF/cookie/header/security checks |
| Incident recovery | Actual old process already absent; stale record safely reconciled to **stopped**, exact temporary origin cleared; private evidence retained |
| Repeated controller stop | **Passed** on the real exited incident record; optional edge stopped and localhost 200 |
| Existing backend checks | `go test ./internal/middleware ./internal/config -count=1` **passed** (0.926s / 0.990s); matching `go vet` **passed** |
| Syntax / infrastructure | PowerShell parse, Compose overlay, Caddy validation and desired/live staging isolation **passed** |
| Security/publication hygiene | Local Gitleaks proposed-source scan **0 findings**; **14 known private credential values, 0 matches**; private visitor identities absent from changed source; runtime state/SMTP files confirmed ignored; original private configuration and all **42 applied migration SQL files** retain baseline hashes; `git diff --check` passed |
| Final state | Backend/worker ready, Mailpit default, optional edge stopped, **0 cloudflared processes**, one private approved visitor preserved, no PIN attestation |
| Live PIN / physical acceptance | **Not performed** in this task; Forbidden **not declared resolved** |

Injected cancellation tests exercise finally cleanup but are **not real interactive Ctrl+C or OS-terminal-termination acceptance**. A live second-terminal emergency stop while a protected connector is running remains pending; the sequencer, PID guards and stop-request handling are locally verified. If Docker is unavailable the controller attempts the verified process stop anyway, reports incomplete restoration and retains evidence. If identity fails, manually inspect the private recorded process metadata against the exact live process; do not kill by name or disable verification. If the PID is absent, rerun `stop` safely.

### Exact owner-controlled retest (PowerShell 7)

From the existing repository root:

```powershell
Set-Location D:/LastBite/lastbite
Get-Process -Name cloudflared -ErrorAction SilentlyContinue | Select-Object Id, ProcessName
./deploy/scripts/quick-tunnel.ps1 stop
./deploy/scripts/local-staging.ps1 check
./deploy/scripts/quick-tunnel.ps1 preflight -CloudflaredPath D:/LastBite/tmp/cloudflared/cloudflared.exe
./deploy/scripts/quick-tunnel.ps1 status
# Review the existing exact visitor identities in a local editor, not a shared log:
notepad.exe ./deploy/.local-staging/tunnel-visitors.json
./deploy/scripts/quick-tunnel.ps1 prepare -CloudflaredPath D:/LastBite/tmp/cloudflared/cloudflared.exe
./deploy/scripts/quick-tunnel.ps1 diagnose
```

If any unexpected connector is listed, investigate it without killing it blindly. Preserve the approved address exactly; do not substitute the SMTP sender or a wildcard. Local prepare must report trusted TLS and closed 503. Only the **owner**, when ready for a new temporary Internet window, runs:

```powershell
./deploy/scripts/quick-tunnel.ps1 start -CloudflaredPath D:/LastBite/tmp/cloudflared/cloudflared.exe
```

Type the existing `APPROVE-PROTECTED-TUNNEL` confirmation locally. In separate fresh browser sessions observe anonymous challenge, explicit non-approved denial and approved PIN completion reaching marker-bearing **503**. Do not share the PIN or cookie. Use `diagnose` from another terminal if needed. Enter `VERIFIED-PIN-AND-DENIAL` **only if all three observations actually pass**; otherwise abort and capture only sanitized evidence. The app remains closed until then. After activation, LastBite login, RBAC and physical mobile/QR/OTP acceptance still require separate observations.

After the owner-controlled test, Enter/Ctrl+C in the owning controller or the following emergency/recovery commands close access:

```powershell
./deploy/scripts/quick-tunnel.ps1 stop
./deploy/scripts/quick-tunnel.ps1 status
Get-Process -Name cloudflared -ErrorAction SilentlyContinue | Select-Object Id, ProcessName
./deploy/scripts/local-staging.ps1 check
```

Verify local HTTPS and that the former external URL no longer serves the app; no physical/public shutdown result is claimed without that live observation. Closing the OS terminal abruptly can bypass finally; explicit recovery remains required. No native/staging MySQL or Redis reset, account mutation, real SMTP, insecure TLS option, public deployment, commit or push is part of this procedure.

Current incident corrections touch the existing [controller](../../deploy/scripts/quick-tunnel.ps1), [policy/process helpers](../../deploy/scripts/tunnel-policy.ps1), [policy regressions](../../deploy/scripts/test-tunnel-policy.ps1), [local smoke](../../deploy/scripts/test-tunnel-local.cjs), [protected Caddy gate](../../deploy/Caddyfile.tunnel), [runbook](phase-7-quick-tunnel-runbook.md), and this report. The previously uncommitted [origin overlay](../../deploy/compose.protected-tunnel.yml) is preserved. All **8** proposed source/doc files remain uncommitted/unpushed. Physical mobile acceptance and production readiness remain pending.
