# Real SMTP outage/recovery on the owned local staging sink only. No counter reset.
$ErrorActionPreference='Stop'
$deploy=Split-Path $PSScriptRoot -Parent
$base=@('compose','--project-name','lastbite-local-staging','--env-file',"$deploy/.local-staging/.env",'-f',"$deploy/compose.staging.yml",'-f',"$deploy/compose.local-staging.yml")
$email='phase7-retry-'+[guid]::NewGuid().ToString('N')+'@example.test'
$program=@'
const crypto=require('node:crypto');
(async()=>{
 const first=await fetch('http://backend:8080/api/v1/auth/csrf');
 const csrf=(await first.json()).csrf_token;
 const cookie=first.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');
 const res=await fetch('http://backend:8080/api/v1/auth/register/consumer',{method:'POST',headers:{Origin:'https://localhost:3443','X-CSRF-Token':csrf,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({name:'SMTP Retry Synthetic',email:process.env.TEST_RECIPIENT,password:crypto.randomBytes(24).toString('hex')})});
 if(res.status!==202)process.exitCode=1;
})().catch(()=>{process.exitCode=1});
'@
function Delivery-State {
  $sql="SELECT status,attempts,(next_attempt_at IS NOT NULL) FROM notifications WHERE recipient='$email' AND template_key='email_verification' ORDER BY id DESC LIMIT 1;"
  $result=$sql | & docker @base exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N lastbite_staging'
  if($LASTEXITCODE -ne 0){throw 'Staging outbox inspection failed'}
  return "$result".Trim()
}
try {
  & docker @base stop mailpit | Out-Null
  if($LASTEXITCODE -ne 0){throw 'Could not stop owned staging Mailpit'}
  $program | & docker @base run --rm --no-deps -T -e "TEST_RECIPIENT=$email" frontend node | Out-Null
  if($LASTEXITCODE -ne 0){throw 'Synthetic retry registration failed'}
  for($i=0;$i -lt 15;$i++){ $state=Delivery-State;if($state -match '^failed\s+1\s+1$'){break};Start-Sleep -Seconds 2 }
  if($state -notmatch '^failed\s+1\s+1$'){throw 'SMTP failure was not safely queued with retry'}
} finally {
  & docker @base start mailpit | Out-Null
}
for($i=0;$i -lt 45;$i++){ $state=Delivery-State;if($state -match '^sent\s+2\s+1$'){break};Start-Sleep -Seconds 2 }
if($state -notmatch '^sent\s+2\s+1$'){throw 'Natural SMTP retry did not recover'}
Write-Output 'Real staging SMTP outage and natural retry passed: failed attempt 1, sent attempt 2. No queues or counters reset.'
