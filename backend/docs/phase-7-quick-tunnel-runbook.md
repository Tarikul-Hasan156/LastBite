# Phase 7 — Protected Quick Tunnel preparation

**Public launch is not authorized in this phase. No tunnel has been started.** The local verification-email sender is not a tunnel-access allowlist.

Official references: [Quick Tunnels and email restriction](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/), [official cloudflared releases](https://github.com/cloudflare/cloudflared/releases).

## Verified CLI

No existing cloudflared was on PATH. Official Windows amd64 **2026.10.7** was downloaded outside source control; its SHA-256 matched the official release asset digest. `--version` and `tunnel --help` were run only. Installed CLI supports `--allowed-mail`, `--origin-ca-pool` and `--http-host-header`.

```powershell
./deploy/scripts/quick-tunnel.ps1 prepare -CloudflaredPath <path-to-verified-cloudflared.exe>
```

The preparation script contains no public launch action. It never installs a Windows service or starts with Docker/Windows. Download only from official releases and check the asset digest before using another version.

## Owner approval and fail-closed activation procedure

Before any future launch, the owner must approve public access and give exact visitor email addresses. Require email-protected Quick Tunnel using the verified `--allowed-mail` option for every visitor, with no wildcard domains and no unrestricted fallback. Its email PIN is Cloudflare access control, not LastBite's email verification method; LastBite retains its link and pickup OTP separately.

1. Validate local staging first; use only synthetic accounts and media. Save the local origin configuration privately. Review and start only the optional local `tunnel-preparation` edge, which listens on loopback 3444. The existing application and Mailpit ports must never be selected as an unrestricted tunnel origin.
2. Keep `TUNNEL_ENABLED=false`. The [prepared Caddy gate](../../deploy/Caddyfile.tunnel) returns 503 before routing, even with a forged Host. Only after separate approval may a foreground cloudflared process target `https://localhost:3444`, with the private local CA supplied through `--origin-ca-pool` and exact visitor `--allowed-mail` entries. Do not use `--no-tls-verify`.
3. The generated hostname is unknown before startup. While the gate is closed, record the newly assigned exact HTTPS hostname privately. Validate that it is the actual generated URL and matches the approved Quick Tunnel; do not trust arbitrary incoming Host/X-Forwarded headers for application origin configuration.
4. Set private `APP_ORIGIN` to exactly that HTTPS origin, `TUNNEL_HOST` to exactly its hostname and `TUNNEL_ENABLED=true`. Recreate backend/worker and the optional edge using the same owned staging Compose project. The frontend API rewrite stays on the internal backend; no wildcard origin trust or hardcoded temporary hostname is needed. Current non-HTTPS origins remain rejected.
5. Before sharing, verify anonymous and non-allowlisted visitors are blocked by the protected tunnel, allowlisted access works, wrong Host is rejected, CSRF rejects another origin, cookies retain Secure/HttpOnly/SameSite, and operational diagnostics remain blocked. If any access gate cannot be demonstrated, stop the foreground process and restore the closed gate. Never fall back to an open tunnel.
6. Drain/review outstanding staging mail before changing origins. Previously issued local-origin links remain historical messages, not links to rewrite in stored encrypted payloads. Request a new verification link under the exact approved origin using the existing resend policy.

These are future owner-operated steps, not evidence of executed public acceptance. No approved visitor email list or actual external hostname is available yet. The optional local edge profile itself is not authorization to start cloudflared.

## Stop and mobile checks

Stop the specific foreground cloudflared process with Ctrl+C; do not kill unrelated tunnel processes. Disable the gate again, stop the optional local edge, restore `APP_ORIGIN=https://localhost:3443`, remove the temporary hostname activation and recreate the owned application services. No native data, secrets or staging volumes should be removed.

After an approved launch, test Android Chrome and iPhone Safari with allowlisted users: secure camera permission, unsupported camera handling, manual pickup OTP fallback, QR, replay/expiry/wrong-Seller rejection and explicit handover confirmation. Do not call desktop/headless emulation physical-device verification.

Quick Tunnel hostnames change on restart, have no uptime guarantee, limit concurrent requests and do not support SSE; email access needs an interactive browser. This is temporary testing infrastructure, not production hosting. Mailpit, MySQL, Redis and Admin operational diagnostics are never tunnel targets. No paid resource, domain, account policy or public endpoint was provisioned.
