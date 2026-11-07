#Requires -Version 7.0
[CmdletBinding()]
param(
  [ValidateSet('configure','preflight','prepare','start','status','diagnose','stop')][string]$Action='preflight',
  [string]$CloudflaredPath='cloudflared',
  [ValidateRange(5,120)][int]$Minutes=30
)
$ErrorActionPreference='Stop'
. "$PSScriptRoot/tunnel-policy.ps1"
$deploy=Split-Path $PSScriptRoot -Parent
$private=Join-Path $deploy '.local-staging'
$accessFile=Join-Path $private 'tunnel-visitors.json'
$stateFile=Join-Path $private 'tunnel-session.json'
$stopFile=Join-Path $private 'tunnel-stop-request.json'
$ca=Join-Path $private 'ca.crt'
$base=@('compose','--project-name','lastbite-local-staging','--env-file',"$private/.env",'-f',"$deploy/compose.staging.yml",'-f',"$deploy/compose.local-staging.yml")
$overlay=@($base)+@('-f',"$deploy/compose.protected-tunnel.yml")
$expectedDigest='2493DBC168923BB3E59E5E7716F71DECED92992EEA9ACD6E9D74F84AC7751343'
$lock=$null
function Write-PrivateJson($Path,$Value) {
  $temporary="$Path.$([guid]::NewGuid().ToString('N')).tmp"
  $Value | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $temporary -Encoding utf8
  $owner=[Security.Principal.WindowsIdentity]::GetCurrent().Name
  & icacls $temporary /inheritance:r /grant:r "${owner}:F" 'SYSTEM:F' 'BUILTIN\Administrators:F' | Out-Null
  if($LASTEXITCODE){throw 'Private file ACL restriction failed.'}
  [IO.File]::Move($temporary,$Path,$true)
}
function Stack([string[]]$Command,[switch]$PublicOrigin) {
  $arguments=if($PublicOrigin){$overlay}else{$base}
  $output=& docker @arguments @Command 2>&1
  if($LASTEXITCODE){throw 'Owned staging command failed; inspect local private diagnostics.'}
  return $output
}
function Edge-Code([string]$HostName='disabled.invalid',[string]$Path='/') {
  for($attempt=0;$attempt -lt 10;$attempt++){
    $code=& curl.exe --silent --max-time 3 --ssl-no-revoke --cacert $ca -H "Host: $HostName" -o NUL -w '%{http_code}' "https://localhost:3444$Path" 2>$null
    if(!$LASTEXITCODE){return "$code"};Start-Sleep -Milliseconds 300
  }
  throw 'Protected edge TLS check failed; verification was not bypassed.'
}
function Close-Gate {
  $env:TUNNEL_ENABLED='false';$env:TUNNEL_HOST='disabled.invalid'
  Stack -Command @('--profile','tunnel-preparation','up','-d','--no-deps','--no-build','--pull','never','tunnel-edge') | Out-Null
  if((Edge-Code) -ne '503' -or (Edge-Code 'forged.invalid') -ne '503'){throw 'Closed gate verification failed.'}
}
function Assert-Isolation {
  $cfg=Stack -Command @('--profile','tunnel-preparation','config','--format','json') | ConvertFrom-Json
  foreach($name in @('backend','worker')){
    $e=$cfg.services.$name.environment
    if($e.DB_NAME -ne 'lastbite_staging' -or $e.DB_HOST -ne 'mysql' -or $e.DB_USER -ne 'lastbite_staging' -or $e.APP_ENV -ne 'staging' -or $e.APP_ORIGIN -ne 'https://localhost:3443' -or $e.REDIS_URL -notmatch '@redis:6379/0$' -or $e.SMTP_HOST -ne 'mailpit' -or $e.SMTP_PASSWORD -or $e.SMTP_USER -or ($e.EMAIL_DELIVERY_MODE -and $e.EMAIL_DELIVERY_MODE -ne 'mailpit')){throw 'Local staging identity or Mailpit baseline mismatch.'}
  }
  if(!$cfg.networks.default.internal){throw 'Data network must be internal.'}
  foreach($name in @('mysql','redis','backend','worker','frontend')){if($cfg.services.$name.ports){throw 'Internal service has a published port.'}}
  foreach($service in $cfg.services.PSObject.Properties){foreach($port in $service.Value.ports){if($port.host_ip -ne '127.0.0.1'){throw 'Non-loopback publication refused.'}}}
  foreach($name in @('mysql','redis','backend','worker','frontend','proxy','mailpit')){
    $id=Stack -Command @('ps','-q',$name)
    if(!$id){throw 'Required staging service is missing.'}
    $live=(& docker inspect $id | ConvertFrom-Json)[0]
    if($LASTEXITCODE -or !$live.State.Running -or $live.Config.Labels.'com.docker.compose.project' -ne 'lastbite-local-staging'){throw 'Running staging identity mismatch.'}
    if($name -in @('mysql','redis','backend','worker','frontend') -and @($live.HostConfig.PortBindings.PSObject.Properties).Count -gt 0){throw 'Live internal port publication refused.'}
    foreach($binding in $live.HostConfig.PortBindings.PSObject.Properties){foreach($port in $binding.Value){if($port.HostIp -ne '127.0.0.1'){throw 'Live non-loopback binding refused.'}}}
    if($name -in @('backend','worker')){
      $values=@{};foreach($entry in $live.Config.Env){$p=$entry -split '=',2;$values[$p[0]]=$p[1]}
      if($values.DB_NAME -ne 'lastbite_staging' -or $values.DB_HOST -ne 'mysql' -or $values.APP_ORIGIN -ne 'https://localhost:3443' -or $values.SMTP_HOST -ne 'mailpit' -or $values.SMTP_PASSWORD -or $values.SMTP_USER -or ($values.EMAIL_DELIVERY_MODE -and $values.EMAIL_DELIVERY_MODE -ne 'mailpit')){throw 'Running application is not at the Mailpit local-only baseline.'}
      $values.Clear()
    }
  }
  & "$PSScriptRoot/local-staging.ps1" check | Out-Null
  if(!$?){throw 'Read-only schema/readiness check failed.'}
}
function Get-Visitors {
  if(!(Test-Path -LiteralPath $accessFile)){throw 'Run configure locally to approve exact visitor emails first.'}
  $v=Get-Content -LiteralPath $accessFile -Raw | ConvertFrom-Json
  if($v.version -ne 1 -or !$v.approvedUtc){throw 'Visitor approval record invalid.'}
  return @(ConvertTo-TunnelVisitors @($v.visitors))
}
function Assert-ActiveOrigin([string]$Origin) {
  [void](Assert-TunnelOrigin $Origin)
  foreach($name in @('backend','worker')){
    $id=Stack -Command @('ps','-q',$name)
    if(!$id){throw 'Exact-origin application process missing.'}
    $live=(& docker inspect $id | ConvertFrom-Json)[0]
    $values=@{};foreach($entry in $live.Config.Env){$p=$entry -split '=',2;$values[$p[0]]=$p[1]}
    if($LASTEXITCODE -or !$live.State.Running -or $live.Config.Labels.'com.docker.compose.project' -ne 'lastbite-local-staging' -or $values.APP_ORIGIN -cne $Origin -or $values.APP_ENV -ne 'staging' -or $values.DB_NAME -ne 'lastbite_staging' -or $values.DB_HOST -ne 'mysql' -or $values.SMTP_HOST -ne 'mailpit' -or $values.SMTP_USER -or $values.SMTP_PASSWORD -or ($values.EMAIL_DELIVERY_MODE -and $values.EMAIL_DELIVERY_MODE -ne 'mailpit')){throw 'Exact active-origin or Mailpit attestation failed; gate must stay closed.'}
    $values.Clear()
  }
}
function Get-CLI {
  $exe=(Get-Command $CloudflaredPath -CommandType Application -ErrorAction Stop).Source
  if((Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash -ne $expectedDigest){throw 'CLI digest differs from the verified official binary; review before use.'}
  $version=& $exe --version;$help=& $exe tunnel --help | Out-String
  if($LASTEXITCODE -or $version -notmatch '2026\.10\.7'){throw 'Verified CLI version required.'}
  foreach($flag in @('--allowed-mail','--origin-ca-pool','--origin-server-name','--metrics','--config','--management-diagnostics')){if(!$help.Contains($flag)){throw 'Required protected CLI capability unavailable.'}}
  return $exe
}
function Read-State {
  if(Test-Path -LiteralPath $stateFile){return (Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json)}
  return $null
}
function Stop-Owned($State) {
  return (Stop-OwnedTunnelConnector $State $expectedDigest)
}
function Restore-Local($State) {
  # Preserve original incident evidence, including its private hostname, locally only.
  if($State -and $State.session -match '\A[a-f0-9]{32}\z'){
    $evidence=Join-Path $private "tunnel-session-evidence-$($State.session).json"
    if(!(Test-Path -LiteralPath $evidence)){Write-PrivateJson $evidence $State}
  }
  $result=Invoke-TunnelShutdown -CloseGate {Close-Gate} -StopConnector {Stop-Owned $State} -StopEdge {
    Stack -Command @('--profile','tunnel-preparation','stop','tunnel-edge')
  } -RestoreOrigin {
    $env:TUNNEL_APP_ORIGIN='https://localhost:3443'
    $restore=$false
    foreach($name in @('backend','worker')){
      $id=Stack -Command @('ps','-q',$name)
      if(!$id){$restore=$true;continue}
      $live=(& docker inspect $id | ConvertFrom-Json)[0]
      if($LASTEXITCODE){throw 'Cannot attest local origin restoration.'}
      if(@($live.Config.Env | Where-Object {$_ -ceq 'APP_ORIGIN=https://localhost:3443'}).Count -ne 1){$restore=$true}
    }
    if($restore){
      Stack -Command @('up','-d','--no-deps','--no-build','--pull','never','backend','worker')
    }
  } -VerifyLocal {
    $ready=$false
    for($attempt=0;$attempt -lt 30;$attempt++){
      $code=& curl.exe --silent --max-time 3 --ssl-no-revoke --cacert $ca -o NUL -w '%{http_code}' https://localhost:3443
      if(!$LASTEXITCODE -and "$code" -eq '200'){$ready=$true;break};Start-Sleep -Seconds 1
    }
    if(!$ready){throw 'Local HTTPS restoration requires investigation.'}
  }
  if($State){
    $State | Add-Member -NotePropertyName shutdown -NotePropertyValue $result -Force
    $State.status=if($result.Succeeded){'stopped'}else{'recovery-required'}
    if($result.Succeeded){$State.origin=$null;$State.stoppedUtc=[DateTimeOffset]::UtcNow.ToString('O')}
    Write-PrivateJson $stateFile $State
  }
  if(!$result.Succeeded){throw "Shutdown incomplete at: $($result.FailedStages -join ', '). Optional-edge/local cleanup was attempted; private evidence retained. No unverified PID was killed."}
  Write-Output "Shutdown verified: connector=$($result.Connector); optional edge stopped; localhost restored; volumes and private credentials retained."
}
function Assert-NoStopRequest($State) {
  if(Test-Path -LiteralPath $stopFile){$request=Get-Content $stopFile -Raw | ConvertFrom-Json;if($request.session -eq $State.session){throw 'Owner requested emergency shutdown.'}}
}
function Record-ConnectorDiagnostic([string]$Line) {
  $category=ConvertTo-TunnelAuthDiagnostic $Line
  if($category){
    $record=[pscustomobject]@{utc=[DateTimeOffset]::UtcNow.ToString('O');category=$category}
    $history=@(@($script:state.authDiagnostics)+$record | Where-Object {$null -ne $_} | Select-Object -Last 50)
    $script:state | Add-Member -NotePropertyName authDiagnostics -NotePropertyValue $history -Force
    Write-PrivateJson $stateFile $script:state
    Write-Host "Connector diagnostic: $category (sanitized; not proof of browser identity)."
  }
}
function Drain-ConnectorDiagnostics {
  if(!$script:process){return}
  foreach($stream in @('out','err')){
    for($i=0;$i -lt 100;$i++){
      $task=Get-Variable -Name $stream -Scope Script -ValueOnly -ErrorAction SilentlyContinue
      if(!$task -or !$task.IsCompleted){break}
      $line=$task.GetAwaiter().GetResult()
      if($null -eq $line){Set-Variable -Name $stream -Scope Script -Value $null;break}
      Record-ConnectorDiagnostic $line
      $next=if($stream -eq 'out'){$script:process.StandardOutput.ReadLineAsync()}else{$script:process.StandardError.ReadLineAsync()}
      Set-Variable -Name $stream -Scope Script -Value $next
    }
  }
}
function Read-CloudflareAttestation {
  Write-Host 'After all three real browser checks type VERIFIED-PIN-AND-DENIAL, then Enter; Ctrl+C aborts.'
  $text=''
  while(!$script:process.HasExited){
    Drain-ConnectorDiagnostics;Assert-NoStopRequest $script:state
    if([Console]::KeyAvailable){
      $key=[Console]::ReadKey($true)
      if($key.Key -eq 'Enter'){Write-Host '';return $text}
      if($key.Key -eq 'Backspace'){if($text.Length){$text=$text.Substring(0,$text.Length-1);Write-Host -NoNewline "`b `b"}}
      elseif(![char]::IsControl($key.KeyChar) -and $text.Length -lt 64){$text+=$key.KeyChar;Write-Host -NoNewline $key.KeyChar}
    }
    Start-Sleep -Milliseconds 100
  }
  throw 'Connector exited before browser attestation; gate stays closed.'
}
if(!(Test-Path -LiteralPath "$private/.env") -or !(Test-Path -LiteralPath $ca)){throw 'Existing staging and CA are required.'}
$names=@('TUNNEL_ENABLED','TUNNEL_HOST','TUNNEL_APP_ORIGIN');$saved=@{}
foreach($name in $names){$saved[$name]=[Environment]::GetEnvironmentVariable($name,'Process')}
try {
  if($Action -eq 'diagnose'){
    $state=Read-State
    $messages=Stack -Command @('--profile','tunnel-preparation','logs','--no-log-prefix','--tail','100','tunnel-edge')
    $counts=@{}
    foreach($line in $messages){try {$entry=$line | ConvertFrom-Json -ErrorAction Stop;if($entry.logger -like 'http.log.access*' -and $entry.status -in @(200,400,401,403,404,503)){$key=[string]$entry.status;$counts[$key]=1+$counts[$key]}}catch{}}
    [pscustomobject]@{Session=if($state){$state.status}else{'not-started'};AccessAttested=($state -and $null -ne $state.accessVerifiedUtc);RecentOriginStatusCounts=$counts;Note='Includes local probes; no claim that a browser request reached origin. Match a fresh browser response marker and status separately.'} | ConvertTo-Json -Depth 4
    return
  }
  if($Action -eq 'status'){
    $state=Read-State
    Write-Output "Session: $(if($state){$state.status}else{'not started'}); visitors: $(if(Test-Path $accessFile){@(Get-Visitors).Count}else{0})"
    Stack -Command @('--profile','tunnel-preparation','ps','tunnel-edge')
    Write-Output 'Identity review is local/private only; no emails or hostname printed.';return
  }
  if($Action -eq 'stop'){
    $state=Read-State
    if($state){Write-PrivateJson $stopFile @{session=$state.session;requestedUtc=[DateTimeOffset]::UtcNow.ToString('O')}}
    Restore-Local $state;return
  }
  $lock=[IO.File]::Open((Join-Path $private 'tunnel-controller.lock'),[IO.FileMode]::OpenOrCreate,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
  $state=Read-State
  if($state -and $state.status -ne 'stopped'){throw 'Unrestored tunnel session exists. Run stop recovery first.'}
  if($Action -in @('configure','start') -and (![Environment]::UserInteractive -or [Console]::IsInputRedirected)){
    throw 'Owner approval requires a direct interactive local terminal; redirected input is refused.'
  }
  if($Action -eq 'configure'){
    $secure=Read-Host 'Exact approved visitor emails, comma separated (private input)' -AsSecureString
    $plain=[Net.NetworkCredential]::new('', $secure).Password
    $visitors=@(ConvertTo-TunnelVisitors @($plain.Split(',') | ForEach-Object {$_.Trim()}));$plain=$null
    Write-Output "Approve $($visitors.Count) exact Cloudflare visitor identities, separate from SMTP and LastBite registration."
    if((Read-Host 'Type APPROVE-VISITOR-EMAILS to save the private allowlist') -cne 'APPROVE-VISITOR-EMAILS'){throw 'Visitor approval not given.'}
    Write-PrivateJson $accessFile @{version=1;visitors=$visitors;approvedUtc=[DateTimeOffset]::UtcNow.ToString('O')}
    Write-Output 'Private visitor approval saved; no tunnel started.';return
  }
  $exe=Get-CLI;Assert-Isolation
  Write-Output 'Staging readiness, actual service isolation, Mailpit and verified CLI passed.'
  if($Action -eq 'preflight'){
    if(Test-Path $accessFile){Write-Output "Visitor configuration: $(@(Get-Visitors).Count) approved"}else{Write-Output 'Visitor configuration pending owner input'}
    return
  }
  Close-Gate
  Write-Output 'Trusted TLS and closed/forged-Host 503 verified on loopback 3444; no tunnel started.'
  if($Action -eq 'prepare'){return}
  $visitors=@(Get-Visitors)
  Write-Output 'একটি temporary Internet HTTPS hostname তৈরি হবে। শুধু অনুমোদিত visitor email ও Cloudflare PIN দিয়ে প্রবেশ সম্ভব হবে। LastBite login আলাদা থাকবে। Native database ও private services isolated থাকবে। Ctrl+C দিয়ে বন্ধ করা যাবে।'
  if((Read-Host 'Final local owner approval: APPROVE-PROTECTED-TUNNEL') -cne 'APPROVE-PROTECTED-TUNNEL'){throw 'Public activation not approved; gate remains closed.'}
  $configFile=Join-Path $private 'tunnel-cli.json';Write-PrivateJson $configFile @{}
  $psi=[Diagnostics.ProcessStartInfo]::new();$psi.FileName=$exe;$psi.UseShellExecute=$false;$psi.RedirectStandardError=$true;$psi.RedirectStandardOutput=$true;$psi.CreateNoWindow=$true
  foreach($key in @($psi.Environment.Keys)){if($key -match '^(TUNNEL_|CLOUDFLARE_|NO_TLS_VERIFY$|HTTP_PROXY$|HTTPS_PROXY$|ALL_PROXY$)'){[void]$psi.Environment.Remove($key)}}
  foreach($arg in (New-ProtectedTunnelArguments $visitors $ca $configFile)){$psi.ArgumentList.Add($arg)}
  $state=[pscustomobject]@{session=[guid]::NewGuid().ToString('N');status='approved';pid=0;startedUtc=$null;creationFileTime=$null;exe=[IO.Path]::GetFullPath($exe);origin=$null;ownerApprovedUtc=[DateTimeOffset]::UtcNow.ToString('O');stoppedUtc=$null;accessVerifiedUtc=$null}
  $process=[Diagnostics.Process]::new();$process.StartInfo=$psi
  try {
    Write-PrivateJson $stateFile $state
    if(!$process.Start()){throw 'Protected connector could not start.'}
    $state.pid=$process.Id;$state.startedUtc=$process.StartTime.ToUniversalTime().ToString('O');$state.creationFileTime=$process.StartTime.ToUniversalTime().ToFileTimeUtc().ToString([Globalization.CultureInfo]::InvariantCulture);$state.status='closed-gate';Write-PrivateJson $stateFile $state
    $out=$process.StandardOutput.ReadLineAsync();$err=$process.StandardError.ReadLineAsync()
    $deadline=[DateTimeOffset]::UtcNow.AddSeconds(90);$origin=$null
    while(!$process.HasExited -and [DateTimeOffset]::UtcNow -lt $deadline -and !$origin){
      foreach($stream in @('out','err')){
        $task=Get-Variable -Name $stream -ValueOnly
        if($task.IsCompleted){
          $line=$task.GetAwaiter().GetResult()
          Record-ConnectorDiagnostic $line
          if($line -and $line -match 'https://[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com'){$origin=$Matches[0]}
          $next=if($stream -eq 'out'){$process.StandardOutput.ReadLineAsync()}else{$process.StandardError.ReadLineAsync()};Set-Variable -Name $stream -Value $next
        }
      }
      Assert-NoStopRequest $state;Start-Sleep -Milliseconds 100
    }
    if(!$origin){throw 'Protected hostname unavailable; no gate activation.'}
    $hostName=Assert-TunnelOrigin $origin;$state.origin=$origin;Write-PrivateJson $stateFile $state
    Write-Output "Private operator test URL (do not publish): $origin"
    Write-Output 'Gate CLOSED: in fresh browsers check Cloudflare PIN challenge, non-approved identity denial, and approved PIN reaching only the 503 gate. No LastBite email sends.'
    if((Read-CloudflareAttestation) -cne 'VERIFIED-PIN-AND-DENIAL'){throw 'Cloudflare email control not verified.'}
    Assert-NoStopRequest $state
    if($process.HasExited){throw 'Connector stopped before activation.'}
    $env:TUNNEL_APP_ORIGIN=$origin;$env:TUNNEL_HOST=$hostName;$env:TUNNEL_ENABLED='false'
    Stack -Command @('up','-d','--no-deps','--no-build','--pull','never','backend','worker') -PublicOrigin | Out-Null
    Assert-ActiveOrigin $origin
    Assert-NoStopRequest $state
    $env:TUNNEL_ENABLED='true'
    Stack -Command @('--profile','tunnel-preparation','up','-d','--no-deps','--no-build','--pull','never','tunnel-edge') | Out-Null
    Assert-NoStopRequest $state
    $ready=$false
    for($attempt=0;$attempt -lt 30;$attempt++){
      Assert-NoStopRequest $state
      if($process.HasExited){throw 'Connector exited during readiness.'}
      if((Edge-Code $hostName) -eq '200'){$ready=$true;break};Start-Sleep -Seconds 1
    }
    if(!$ready -or (Edge-Code 'forged.invalid') -ne '503' -or (Edge-Code $hostName '/api/v1/admin/operations') -ne '404'){throw 'Activated edge security checks failed.'}
    $state.status='active';$state.accessVerifiedUtc=[DateTimeOffset]::UtcNow.ToString('O');Write-PrivateJson $stateFile $state
    Write-Output 'Gate enabled after OWNER-VERIFIED PIN/denial. LastBite login still required. Keep this foreground terminal open; Ctrl+C or Enter closes/restores it.'
    $end=[DateTimeOffset]::UtcNow.AddMinutes($Minutes)
    while(!$process.HasExited -and [DateTimeOffset]::UtcNow -lt $end){
      Drain-ConnectorDiagnostics
      Assert-NoStopRequest $state
      if(![Console]::IsInputRedirected -and [Console]::KeyAvailable){$key=[Console]::ReadKey($true);if($key.Key -eq 'Enter'){break}}
      Start-Sleep -Milliseconds 100
    }
  } finally {
    try {Drain-ConnectorDiagnostics} finally {try {Restore-Local $state} finally {$process.Dispose()}}
  }
} finally {
  if($lock){$lock.Dispose()}
  foreach($name in $names){[Environment]::SetEnvironmentVariable($name,$saved[$name],'Process')}
}
