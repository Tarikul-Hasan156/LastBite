[CmdletBinding()]
param(
  [ValidateSet('prepare','stop')][string]$Action='prepare',
  [string]$CloudflaredPath='cloudflared'
)
$ErrorActionPreference='Stop'
if($Action -eq 'stop') {
  # No broad process termination: identify and stop only an approved owned tunnel.
  throw 'No Phase 7 tunnel was started. Stop a future foreground tunnel with Ctrl+C in its own terminal.'
}
$exe=Get-Command $CloudflaredPath -ErrorAction Stop
& $exe.Source --version
$help=& $exe.Source tunnel --help | Out-String
foreach($flag in @('--allowed-mail','--origin-ca-pool','--http-host-header')) {
  if(!$help.Contains($flag)){throw "Installed CLI lacks required protected-tunnel capability: $flag"}
}
Write-Output 'Protected Quick Tunnel CLI capabilities verified. No tunnel started.'
Write-Output 'Owner must separately approve public access, exact visitor emails, and the origin activation procedure in the tunnel runbook.'
# Intentionally no executable public launch command in this preparation-only script.
