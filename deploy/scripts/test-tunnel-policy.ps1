#Requires -Version 7.0
$ErrorActionPreference='Stop'
. "$PSScriptRoot/tunnel-policy.ps1"
$script:passed=0
function Check([string]$Name,[scriptblock]$Test){& $Test;$script:passed++;Write-Output "PASS $Name"}
function Reject([scriptblock]$Test){$rejected=$false;try{& $Test | Out-Null}catch{$rejected=$true};if(!$rejected){throw 'Invalid input accepted'}}
Check 'exact addresses normalize and deduplicate' {
  $v=@(ConvertTo-TunnelVisitors @('Alice@example.test','alice@example.test','bob@example.test'))
  if($v.Count -ne 2 -or $v[0] -ne 'alice@example.test'){throw 'Normalization failed'}
}
foreach($invalid in @('*@example.test','alice@*','example.test','Alice <alice@example.test>','a@example.test,b@example.test','a@example.test;b@example.test',"a@example.test`n",'https://a@example.test')){
  Check 'reject invalid visitor input' {Reject {ConvertTo-TunnelVisitors @($invalid)}}
}
Check 'empty visitor list rejected' {Reject {ConvertTo-TunnelVisitors @()}}
Check 'excessive visitor list rejected' {Reject {ConvertTo-TunnelVisitors @(1..11 | ForEach-Object {"user$_@example.test"})}}
Check 'valid generated exact origin' {if((Assert-TunnelOrigin 'https://synthetic-test-only.trycloudflare.com') -ne 'synthetic-test-only.trycloudflare.com'){throw 'Origin failed'}}
foreach($invalid in @('http://example.trycloudflare.com','https://trycloudflare.com','https://*.trycloudflare.com','https://test.trycloudflare.com.evil.test','https://test.trycloudflare.com/','https://test.trycloudflare.com:443','https://user@test.trycloudflare.com','https://test.trycloudflare.com?x=1','https://localhost:3444',"https://test.trycloudflare.com`n")){
  Check 'reject unsafe origin' {Reject {Assert-TunnelOrigin $invalid}}
}
Check 'launch arguments always protect exact visitors and origin TLS' {
  $a=@(New-ProtectedTunnelArguments @('a@example.test','b@example.test') 'C:/private/ca.crt' 'C:/private/empty.json')
  if(@($a | Where-Object {$_ -eq '--allowed-mail'}).Count -ne 2 -or $a -contains '--no-tls-verify' -or $a -notcontains '--origin-ca-pool' -or $a -notcontains 'https://localhost:3444' -or $a -notcontains '--origin-server-name' -or $a -notcontains '127.0.0.1:0'){throw 'Unsafe launch arguments'}
}
Check 'launch without visitors rejected' {Reject {New-ProtectedTunnelArguments @() 'ca' 'config'}}
Check 'process ownership requires PID, timestamp and exact executable' {
  $p=[pscustomobject]@{Id=42;StartTime=[datetime]::UtcNow;Path='C:/private/cloudflared.exe'}
  $s=[pscustomobject]@{pid=42;startedUtc=$p.StartTime.ToUniversalTime().ToString('O');exe=$p.Path}
  if(!(Test-OwnedTunnelProcess $s $p)){throw 'Owned process rejected'}
  $s.pid=43;if(Test-OwnedTunnelProcess $s $p){throw 'Different PID accepted'}
  $s.pid=42;$s.startedUtc='old';if(Test-OwnedTunnelProcess $s $p){throw 'Reused PID accepted'}
  $s.startedUtc=$p.StartTime.ToUniversalTime().ToString('O');$s.exe='C:/other.exe';if(Test-OwnedTunnelProcess $s $p){throw 'Different binary accepted'}
}
Check 'controller parses and retains mandatory interactive gates' {
  $file=Join-Path $PSScriptRoot 'quick-tunnel.ps1';$errors=$null;$tokens=$null
  [void][Management.Automation.Language.Parser]::ParseFile($file,[ref]$tokens,[ref]$errors)
  if($errors.Count){throw 'Controller syntax error'}
  $text=Get-Content $file -Raw
  foreach($confirmation in @('APPROVE-PROTECTED-TUNNEL','VERIFIED-PIN-AND-DENIAL','APPROVE-VISITOR-EMAILS')){if(!$text.Contains($confirmation)){throw 'Interactive protection removed'}}
}
Write-Output "$script:passed local policy checks passed; no public connector or data mutation."

Check 'legacy process identity survives actual JSON DateTime conversion' {
  $p=[pscustomobject]@{Id=42;StartTime=[datetime]::UtcNow;Path='C:/private/cloudflared.exe'}
  $s=[pscustomobject]@{pid=42;startedUtc=$p.StartTime.ToUniversalTime().ToString('O');exe=$p.Path}
  $s=$s | ConvertTo-Json | ConvertFrom-Json
  if(!(Test-OwnedTunnelProcess $s $p)){throw 'JSON round-trip regression'}
}
Check 'offset and typed DateTimeOffset identify same exact creation instant' {
  $t=[DateTimeOffset]::Parse('2026-11-06T05:57:32.1234567+06:00')
  $p=[pscustomobject]@{Id=42;StartTime=$t.UtcDateTime;Path='C:/private/cloudflared.exe'}
  foreach($v in @($t,$t.ToString('O'),$t.UtcDateTime,$t.ToUniversalTime().ToString('O'))){
    $s=[pscustomobject]@{pid=42;startedUtc=$v;exe=$p.Path}
    if(!(Test-OwnedTunnelProcess $s $p)){throw 'Timezone comparison failed'}
  }
}
Check 'ambiguous or malformed legacy time rejected' {
  $p=[pscustomobject]@{Id=42;StartTime=[datetime]::UtcNow;Path='C:/private/cloudflared.exe'}
  foreach($v in @([datetime]::SpecifyKind($p.StartTime,[DateTimeKind]::Unspecified),'11/6/2026 5:57 AM','bad')){
    if(Test-OwnedTunnelProcess ([pscustomobject]@{pid=42;startedUtc=$v;exe=$p.Path}) $p){throw 'Ambiguous creation accepted'}
  }
}
Check 'filetime persists exactly and rejects one-tick PID reuse' {
  $p=[pscustomobject]@{Id=42;StartTime=[datetime]::UtcNow;Path='C:/private/cloudflared.exe'}
  $ticks=$p.StartTime.ToFileTimeUtc()
  $s=[pscustomobject]@{pid=42;creationFileTime="$ticks";exe=$p.Path}
  $s=$s | ConvertTo-Json | ConvertFrom-Json
  if(!(Test-OwnedTunnelProcess $s $p)){throw 'Filetime round-trip failed'}
  $s.creationFileTime=[string]($ticks+1)
  if(Test-OwnedTunnelProcess $s $p){throw 'Different creation tick accepted'}
  $s.creationFileTime='invalid'
  if(Test-OwnedTunnelProcess $s $p){throw 'Malformed filetime accepted'}
}
Check 'Windows path casing and separators canonicalize without accepting another executable' {
  $p=[pscustomobject]@{Id=42;StartTime=[datetime]::UtcNow;Path='C:\private\cloudflared.exe'}
  $s=[pscustomobject]@{pid=42;startedUtc=$p.StartTime;exe='c:/PRIVATE/cloudflared.exe'}
  if(!(Test-OwnedTunnelProcess $s $p)){throw 'Canonical path mismatch'}
  $s.exe='C:/private-other/cloudflared.exe';if(Test-OwnedTunnelProcess $s $p){throw 'Wrong executable accepted'}
  $s.exe='cloudflared.exe';if(Test-OwnedTunnelProcess $s $p){throw 'Relative path accepted'}
}
Check 'absent process and partial-start record handled safely' {
  if(Test-OwnedTunnelProcess $null $null){throw 'Null identity accepted'}
  if((Stop-OwnedTunnelConnector ([pscustomobject]@{pid=0}) 'unused') -ne 'not-started'){throw 'Partial startup failure'}
}
foreach($failure in @('none','gate','connector','edge','origin','health')){
  Check "shutdown executes all safety stages despite $failure failure" {
    $order=[Collections.Generic.List[string]]::new()
    $r=Invoke-TunnelShutdown -CloseGate {$order.Add('gate');if($failure -eq 'gate'){throw 'simulated Docker failure'}} -StopConnector {$order.Add('connector');if($failure -eq 'connector'){throw 'simulated identity mismatch'};'already-exited'} -StopEdge {$order.Add('edge');if($failure -eq 'edge'){throw 'simulated edge failure'}} -RestoreOrigin {$order.Add('origin');if($failure -eq 'origin'){throw 'simulated Docker failure'}} -VerifyLocal {$order.Add('health');if($failure -eq 'health'){throw 'simulated health failure'}}
    if(($order -join ',') -ne 'gate,connector,edge,origin,health'){throw 'Cleanup stopped prematurely'}
    if($r.Succeeded -ne ($failure -eq 'none')){throw 'False shutdown success'}
  }
}
Check 'repeated shutdown of exited connector is idempotent' {
  for($i=0;$i -lt 2;$i++){$r=Invoke-TunnelShutdown {} {'already-exited'} {} {} {};if(!$r.Succeeded -or $r.Connector -ne 'already-exited'){throw 'Repeated cleanup failed'}}
}
Check 'simulated Ctrl+C and partial startup execute finally cleanup' {
  $record=[Collections.Generic.List[string]]::new()
  try {try {throw [OperationCanceledException]::new('simulated Ctrl+C')}finally{
    $r=Invoke-TunnelShutdown {$record.Add('closed')} {'already-exited'} {} {$record.Add('edge-stopped')} {};if(!$r.Succeeded){throw 'Cleanup failure'}
  }}catch [OperationCanceledException]{}
  if(($record -join ',') -ne 'closed,edge-stopped'){throw 'Finally cleanup absent'}
}
Check 'sanitized connector categories do not copy private raw content' {
  $raw='validate broker assertion: rejected email=private@example.test cookie=PRIVATE_TOKEN https://private.trycloudflare.com'
  if((ConvertTo-TunnelAuthDiagnostic $raw) -ne 'assertion-validation-failed'){throw 'Diagnostic classification failed'}
  if($null -ne (ConvertTo-TunnelAuthDiagnostic 'private@example.test PRIVATE_TOKEN')){throw 'Unrecognized raw content escaped'}
}
Check 'application gate opening remains after all owner and origin checks' {
  $text=Get-Content (Join-Path $PSScriptRoot 'quick-tunnel.ps1') -Raw
  $approval=$text.IndexOf("if((Read-Host 'Final local owner approval")
  $spawn=$text.IndexOf('if(!$process.Start())')
  $pin=$text.IndexOf("if((Read-CloudflareAttestation) -cne 'VERIFIED-PIN-AND-DENIAL')")
  $origin=$text.IndexOf('Assert-ActiveOrigin $origin')
  $open=$text.IndexOf("`$env:TUNNEL_ENABLED='true'")
  if($approval -lt 0 -or $spawn -le $approval -or $pin -le $spawn -or $origin -le $pin -or $open -le $origin){throw 'Premature gate/connector activation in controller'}
}
Check 'offline child process ownership, wrong identity, exact handle stop and repeated stop' {
  $exe=(Get-Process -Id $PID).Path
  $child=Start-Process -FilePath $exe -ArgumentList @('-NoProfile','-NonInteractive','-Command','Start-Sleep -Seconds 60') -WindowStyle Hidden -PassThru
  try {
    $s=[pscustomobject]@{pid=$child.Id;exe=$exe;startedUtc=$child.StartTime.ToUniversalTime().ToString('O');creationFileTime=$child.StartTime.ToUniversalTime().ToFileTimeUtc().ToString()}
    $s=$s | ConvertTo-Json | ConvertFrom-Json
    $digest=(Get-FileHash $exe -Algorithm SHA256).Hash
    $s.creationFileTime=([long]$s.creationFileTime+1).ToString()
    Reject {Stop-OwnedTunnelConnector $s $digest}
    $child.Refresh();if($child.HasExited){throw 'Unrelated creation identity was terminated'}
    $s.creationFileTime=$child.StartTime.ToUniversalTime().ToFileTimeUtc().ToString()
    Reject {Stop-OwnedTunnelConnector $s ('0'*64)}
    if((Stop-OwnedTunnelConnector $s $digest) -ne 'stopped'){throw 'Owned connector stop failed'}
    if((Stop-OwnedTunnelConnector $s $digest) -ne 'already-exited'){throw 'Repeated stop failed'}
  } finally {if(!$child.HasExited){$child.Kill()};$child.Dispose()}
}
Write-Output "$script:passed total offline checks passed; physical Ctrl+C/public connector acceptance remains pending."
