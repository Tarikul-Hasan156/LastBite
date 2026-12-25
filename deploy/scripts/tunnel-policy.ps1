# Pure helpers: loading this file never opens a gate or changes state.
function ConvertTo-TunnelVisitors([string[]]$Addresses) {
  if(!$Addresses -or $Addresses.Count -gt 10){throw 'Approve between one and ten exact visitor addresses.'}
  $result=@()
  foreach($address in $Addresses){
    if(!$address -or $address -cne $address.Trim() -or $address -match '[\s*,;\r\n]' -or $address -notmatch '^[A-Za-z0-9.!#$%&''+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$'){throw 'Only exact email addresses are accepted; no wildcard/domain/list syntax.'}
    $mail=[System.Net.Mail.MailAddress]::new($address)
    if($mail.Address -cne $address){throw 'Display names are not permitted.'}
    $result += $address.ToLowerInvariant()
  }
  return @($result | Sort-Object -Unique)
}
function Assert-TunnelOrigin([string]$Origin) {
  if($Origin -cnotmatch '\Ahttps://[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com\z'){throw 'Only the exact generated HTTPS Quick Tunnel origin is accepted.'}
  return ([uri]$Origin).Host
}
function New-ProtectedTunnelArguments([string[]]$Visitors,[string]$CA,[string]$Config) {
  $addresses=@(ConvertTo-TunnelVisitors $Visitors)
  $result=@('--no-autoupdate','tunnel','--config',$Config,'--url','https://localhost:3444','--origin-ca-pool',$CA,'--origin-server-name','localhost','--metrics','127.0.0.1:0','--management-diagnostics=false')
  foreach($address in $addresses){$result+=@('--allowed-mail',$address)}
  return $result
}
function Test-OwnedTunnelProcess($State,$Process) {
  if($null -eq $State -or $null -eq $Process -or $State.pid -le 0 -or $State.pid -ne $Process.Id){return $false}
  try {
    if(![IO.Path]::IsPathFullyQualified($State.exe) -or ![IO.Path]::IsPathFullyQualified($Process.Path)){return $false}
    $samePath=[string]::Equals([IO.Path]::GetFullPath($State.exe),[IO.Path]::GetFullPath($Process.Path),[StringComparison]::OrdinalIgnoreCase)
    $actual=$Process.StartTime.ToUniversalTime().ToFileTimeUtc()
    if($State.creationFileTime){
      $expected=0L
      if(![long]::TryParse([string]$State.creationFileTime,[ref]$expected) -or $expected -le 0){return $false}
    } else {
      # Legacy JSON is auto-converted to DateTime by PowerShell 7. Never compare culture text.
      $expected=(ConvertTo-TunnelCreationUtc $State.startedUtc).UtcDateTime.ToFileTimeUtc()
    }
    return $samePath -and $expected -eq $actual
  } catch {return $false}
}
function ConvertTo-TunnelCreationUtc($Value) {
  if($Value -is [DateTimeOffset]){return $Value.ToUniversalTime()}
  if($Value -is [datetime]){
    if($Value.Kind -eq [DateTimeKind]::Unspecified){throw 'Ambiguous process creation time.'}
    return [DateTimeOffset]::new($Value.ToUniversalTime())
  }
  if($Value -isnot [string] -or $Value -notmatch '\A\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?(?:Z|[+-]\d{2}:\d{2})\z'){throw 'Explicit process creation timezone required.'}
  return [DateTimeOffset]::Parse($Value,[Globalization.CultureInfo]::InvariantCulture).ToUniversalTime()
}
function Stop-OwnedTunnelConnector($State,[string]$ExpectedDigest) {
  if(!$State -or !$State.pid){return 'not-started'}
  $process=Get-Process -Id $State.pid -ErrorAction SilentlyContinue
  if(!$process){return 'already-exited'}
  try {
    # Retain a handle before checking identity; Kill uses this same process handle.
    $handle=$process.SafeHandle
    if($process.HasExited){return 'already-exited'}
    if(!(Test-OwnedTunnelProcess $State $process)){throw 'PID ownership mismatch; unrelated process was not stopped. Gate/edge cleanup continues; inspect private state.'}
    if((Get-FileHash -LiteralPath $process.Path -Algorithm SHA256).Hash -ne $ExpectedDigest){throw 'Owned executable digest mismatch; process was not stopped.'}
    try {$process.Kill();[void]$process.WaitForExit(5000)}catch{if(!$process.HasExited){throw}}
    if(!$process.HasExited){throw 'Owned connector termination not confirmed.'}
    return 'stopped'
  } finally {$process.Dispose()}
}
function Invoke-TunnelShutdown([scriptblock]$CloseGate,[scriptblock]$StopConnector,[scriptblock]$RestoreOrigin,[scriptblock]$StopEdge,[scriptblock]$VerifyLocal) {
  $failed=[Collections.Generic.List[string]]::new();$connector='unknown'
  try {& $CloseGate | Out-Null}catch{$failed.Add('gate')}
  try {$connector=& $StopConnector}catch{$failed.Add('connector-identity-or-stop')}
  # An identity mismatch must never prevent optional-edge closure or local restoration.
  try {& $StopEdge | Out-Null}catch{$failed.Add('edge')}
  try {& $RestoreOrigin | Out-Null}catch{$failed.Add('origin')}
  try {& $VerifyLocal | Out-Null}catch{$failed.Add('local-health')}
  return [pscustomobject]@{Succeeded=($failed.Count -eq 0);Connector=$connector;FailedStages=@($failed)}
}
function ConvertTo-TunnelAuthDiagnostic([string]$Line) {
  # Fixed categories only: never persist raw connector errors/headers/URLs/identities.
  foreach($pair in @(
    @('broker assertion identity is not authorized','recipient-not-allowed'),
    @('validate broker assertion','assertion-validation-failed'),
    @('callback_rejected','callback-rejected'),
    @('callback_authorized','callback-authorized'),
    @('session_validation_error','session-validation-error'),
    @('session_valid','session-valid'),
    @('x509:','origin-certificate-error')
  )){if($Line.Contains($pair[0])){return $pair[1]}}
  return $null
}
