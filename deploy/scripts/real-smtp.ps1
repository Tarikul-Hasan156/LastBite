[CmdletBinding()]
param([ValidateSet('configure','status','build','test','configure-verification','verification','confirm-link','verify','rollback','allowlist','enable','worker-status','delivery-status','disable','provision-admin')][string]$Action='status')
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'email-policy-time.ps1')
$deploy=Split-Path $PSScriptRoot -Parent
$private=Join-Path $deploy '.local-staging'
$smtpFile=Join-Path $private '.env.smtp-test'
$verificationFile=Join-Path $private '.env.smtp-verification'
$approvalFile=Join-Path $private 'smtp-unified-approval.json'
$policyFile=Join-Path $private 'smtp-unified-policy.json'
$base=@('compose','--project-name','lastbite-local-staging','--env-file',"$private/.env",'-f',"$deploy/compose.staging.yml",'-f',"$deploy/compose.local-staging.yml")
$all=$base+@('-f',"$deploy/compose.smtp-test.yml",'--profile','smtp-test')
$emailTools=$base+@('-f',"$deploy/compose.email-tools.yml",'--profile','email-tools')
$unified=$base+@('-f',"$deploy/compose.unified-email.yml")
if(!(Test-Path -LiteralPath "$private/.env")){throw 'Initialize local staging first.'}
function Protect-Private([string]$Path) {
  $owner=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  & icacls $Path /inheritance:r /grant:r "${owner}:F" '*S-1-5-18:F' '*S-1-5-32-544:F' | Out-Null
  if($LASTEXITCODE -ne 0){throw 'Private file permissions could not be protected'}
}
function Save-NewPrivate([string]$Path,[string]$Text) {
  $stream=[IO.File]::Open($Path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
  try {$bytes=[Text.Encoding]::UTF8.GetBytes($Text);$stream.Write($bytes,0,$bytes.Length);[Array]::Clear($bytes,0,$bytes.Length)} finally {$stream.Dispose()}
  Protect-Private $Path
}
function Invoke-Test([string]$Name) {
  if(!(Test-Path -LiteralPath $smtpFile)){throw 'Run configure locally using the masked prompt first. Never paste credentials into chat.'}
  & docker @all run --rm --no-deps -T smtp-test "--action=$Name"
  if($LASTEXITCODE -ne 0){throw 'One-shot SMTP operation stopped. Do not retry authentication or resend automatically; inspect the safe stage code.'}
}
function Restore-Mailpit {
  & docker @base up -d --no-deps --wait --wait-timeout 45 worker | Out-Null
  if($LASTEXITCODE -ne 0){throw 'Could not restore the owned worker to Mailpit'}
}
function Save-Policy([string]$Path,[string]$Text) {
  # Only operator-approved non-credential policy metadata is replaceable here.
  [IO.File]::WriteAllText($Path,$Text,[Text.UTF8Encoding]::new($false));Protect-Private $Path
}
switch($Action) {
  'allowlist' {
    if(!(Test-Path -LiteralPath $smtpFile)){throw 'Existing private Google SMTP configuration is required; do not send credentials in chat'}
    $recipients=@((Read-Host 'Exact approved test inboxes, comma separated; use new approved inboxes for new roles').Split(',')|ForEach-Object {$_.Trim().ToLowerInvariant()}|Sort-Object -Unique)
    if($recipients.Count -lt 1 -or $recipients.Count -gt 10){throw 'Approve 1-10 exact test inboxes'}
    foreach($recipient in $recipients){if($recipient -notmatch '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' -or $recipient -match '\.(test|invalid)$'){throw 'Only exact approved real inboxes are allowed'}}
    $existing=@('email_verification','seller_verification','post_material_edit','post_cancelled','claim_reserved','claim_cancelled','claim_status','claim_reminder','moderation_warning','moderation_reactivated','moderation_suspended','report_submitted','report_reviewed','moderation_cancelled','moderation_post_hidden')
    Write-Output ('Existing supported templates: '+($existing -join ', '))
    $text=Read-Host 'Approved template keys, comma separated (Enter for email_verification only)'
    if(!$text){$text='email_verification'}
    $templates=@($text.Split(',')|ForEach-Object {$_.Trim()}|Sort-Object -Unique)
    foreach($template in $templates){if($template -notin $existing){throw 'Unsupported notification type'}}
    $text=Read-Host 'Maximum NEW notification ID slots, 1-10 (Enter for 3)';$slots=3;if($text -and ![int]::TryParse($text,[ref]$slots)){throw 'Invalid slot count'};if($slots -lt 1 -or $slots -gt 10){throw 'Slot count outside 1-10'}
    $text=Read-Host 'Activation lifetime in minutes, 1-60 (Enter for 30)';$minutes=30;if($text -and ![int]::TryParse($text,[ref]$minutes)){throw 'Invalid lifetime'};if($minutes -lt 1 -or $minutes -gt 60){throw 'Lifetime outside 1-60'}
    if((Read-Host 'Type APPROVE-RESTRICTED-BATCH to authorize these exact recipients, types and bounded future activation') -cne 'APPROVE-RESTRICTED-BATCH'){throw 'Restricted batch not approved'}
    Save-Policy $approvalFile (@{recipients=$recipients;templates=$templates;slots=$slots;minutes=$minutes}|ConvertTo-Json -Depth 3)
    Write-Output 'Exact approval saved privately. Mailpit remains active; no external activation or email sent.'
  }
  'enable' {
    if(!(Test-Path -LiteralPath $smtpFile) -or !(Test-Path -LiteralPath $approvalFile)){throw 'Configure exact recipient/type approval locally first'}
    if(Test-Path -LiteralPath $policyFile){
      if((Read-Host 'Review worker/delivery status first. Type NEW-BOUNDED-WINDOW to explicitly approve a NEW watermark; old messages will not replay') -cne 'NEW-BOUNDED-WINDOW'){throw 'Existing activation preserved'}
      $archive=Join-Path $private ('smtp-policy-history-'+[guid]::NewGuid().ToString('N')+'.json')
      [IO.File]::Copy($policyFile,$archive,$false);Protect-Private $archive
    }
    $approval=[IO.File]::ReadAllText($approvalFile)|ConvertFrom-Json
    & docker @base stop worker | Out-Null
    if($LASTEXITCODE -ne 0){throw 'Could not pause owned worker for activation watermark'}
    try {
      $snapshot=& docker @emailTools run --rm --no-deps -T email-policy --action=snapshot | ConvertFrom-Json
      if($LASTEXITCODE -ne 0 -or !$snapshot.server_uuid){throw 'Staging identity snapshot failed'}
      if([int]$snapshot.auth_failures -gt 0){throw 'Unresolved SMTP authentication failure requires owner/provider investigation; activation refused'}
      $since=ConvertTo-EmailPolicyUtc $snapshot.since
      if($since.AddMinutes([int]$approval.minutes) -le [DateTimeOffset]::UtcNow){throw 'Snapshot is already expired; inspect clocks before a fresh owner-approved activation'}
      $policy=@{id=[guid]::NewGuid().ToString('N');server_uuid=$snapshot.server_uuid;after_id=[uint64]$snapshot.after_id;last_id=([uint64]$snapshot.after_id+[uint64]$approval.slots);since=$since.ToUniversalTime().ToString('o');until=$since.AddMinutes([int]$approval.minutes).ToUniversalTime().ToString('o');recipients=@($approval.recipients);templates=@($approval.templates)}
      if(Test-Path -LiteralPath $policyFile){Save-Policy $policyFile ($policy|ConvertTo-Json -Depth 4)}else{Save-NewPrivate $policyFile ($policy|ConvertTo-Json -Depth 4)}
      & docker @unified up -d --no-deps --force-recreate --wait --wait-timeout 45 worker | Out-Null
      if($LASTEXITCODE -ne 0){throw 'Restricted worker activation failed'}
      Write-Output 'Restricted bounded worker activated. No historical watermark advance on restart. Register only approved NEW test identities.'
    } catch {Restore-Mailpit;throw}
  }
  'disable' {Restore-Mailpit;Write-Output 'Mailpit restored. Existing credentials, policy, notifications, accounts and volumes preserved.'}
  'worker-status' {
    & docker @base ps worker
    & docker @base exec -T worker sh -c 'printf "delivery_mode=%s\n" "${EMAIL_DELIVERY_MODE:-mailpit}"'
    if(Test-Path -LiteralPath $policyFile){$policy=[IO.File]::ReadAllText($policyFile)|ConvertFrom-Json;$window=Get-EmailPolicyTimeWindow $policy;[pscustomobject]@{ApprovalRecipientCount=@($policy.recipients).Count;TemplateCount=@($policy.templates).Count;SlotBound=([uint64]$policy.last_id-[uint64]$policy.after_id);ActivationUTC=$window.ActivationUTC;ExpirationUTC=$window.ExpirationUTC;CurrentUTC=$window.CurrentUTC;WindowStarted=$window.WindowStarted;WindowExpired=$window.WindowExpired}}
  }
  'delivery-status' {& docker @emailTools run --rm --no-deps -T email-policy --action=status;if($LASTEXITCODE -ne 0){throw 'Safe delivery status unavailable'}}
  'provision-admin' {
    if(!(Test-Path -LiteralPath $approvalFile)){throw 'Explicit approved-inbox list required first'}
    $approval=[IO.File]::ReadAllText($approvalFile)|ConvertFrom-Json
    $email=(Read-Host 'Exact approved NEW staging Admin inbox').Trim().ToLowerInvariant()
    if($email -notin $approval.recipients){throw 'Admin inbox is not explicitly approved'}
    if((Read-Host 'Type PRIVATE-STAGING-ADMIN to authorize existing secure provisioning in isolated staging only') -cne 'PRIVATE-STAGING-ADMIN'){throw 'Private Admin provisioning not approved'}
    $adminFile=Join-Path $private '.env.smtp-admin'
    if(Test-Path -LiteralPath $adminFile){throw 'Existing Admin test inputs preserved; no credential overwrite'}
    $secure=Read-Host 'NEW staging Admin password (12-72 ASCII bytes), never an existing account password' -AsSecureString
    $buffer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {$plain=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($buffer);if($plain -notmatch '^[A-Za-z0-9!@#%^*_.+-]{12,72}$'){throw 'Invalid test password format'};Save-NewPrivate $adminFile "ADMIN_NAME=Approved Staging Admin`nADMIN_EMAIL=$email`nADMIN_PASSWORD=$plain`n"}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($buffer);$plain=$null;$secure=$null}
    & docker @emailTools run --rm --no-deps -T admin-provisioner
    if($LASTEXITCODE -ne 0){throw 'Private staging Admin provisioning refused; existing account/role preserved'}
  }
  'configure' {
    if(Test-Path -LiteralPath $smtpFile){throw 'Existing SMTP configuration preserved. No automatic credential overwrite or rotation.'}
    Write-Output 'For the later NEW Consumer test, choose an approved inbox not already registered in staging. Existing accounts will never be reverified or reset.'
    $recipient=(Read-Host 'Exact approved real test inbox (owned or explicitly authorized)').Trim().ToLowerInvariant()
    if($recipient -notmatch '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' -or $recipient -match '\.(test|invalid)$'){throw 'A valid, explicitly approved real inbox is required'}
    if((Read-Host 'Type APPROVE to authorize exactly one ordinary Google SMTP test to this inbox') -cne 'APPROVE'){throw 'External sending not approved'}
    $sender=$env:SMTP_APPROVED_SENDER
    if($sender -notmatch '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\z' -or $sender -match '\.(test|invalid)$'){throw 'Configure SMTP_APPROVED_SENDER privately before approval'}
    Write-Output 'Enter only the generated Google App Password, never your normal account password. Input is masked.'
    $secure=Read-Host 'Google App Password' -AsSecureString
    $buffer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
      $plain=([Runtime.InteropServices.Marshal]::PtrToStringBSTR($buffer) -replace '\s','')
      if($plain -notmatch '^[A-Za-z0-9]{16}$'){throw 'Expected a 16-character Google App Password; nothing saved'}
      $text="SMTP_HOST=smtp.gmail.com`nSMTP_PORT=587`nSMTP_APPROVED_SENDER=$sender`nSMTP_FROM=$sender`nSMTP_USER=$sender`nSMTP_PASSWORD=$plain`nSMTP_TEST_ENABLED=true`nSMTP_TEST_APPROVED_RECIPIENT=$recipient`n"
      Save-NewPrivate $smtpFile $text
    } finally {[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($buffer);$plain=$null;$text=$null;$secure=$null}
    New-Item -ItemType Directory -Path "$private/smtp-state" -Force | Out-Null
    $owner=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    & icacls "$private/smtp-state" /inheritance:r /grant:r "${owner}:(OI)(CI)F" '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' | Out-Null
    if($LASTEXITCODE -ne 0){throw 'Private state permissions failed'}
    Write-Output 'Private SMTP test configuration saved. No email sent. Mailpit remains the default.'
  }
  'status' {
    [pscustomobject]@{DefaultMode='Mailpit';SMTPPrivateConfigurationExists=(Test-Path -LiteralPath $smtpFile);BasicAttemptExists=(Test-Path -LiteralPath "$private/smtp-state/basic-attempt");BasicAccepted=(Test-Path -LiteralPath "$private/smtp-state/basic-accepted.json");VerificationPrepared=(Test-Path -LiteralPath $verificationFile);PublicTunnelManagement='Not performed by this script'}
  }
  'build' {
    & docker @base build backend
    if($LASTEXITCODE -ne 0){throw 'SMTP tool image build failed'}
    & docker @base build worker
    if($LASTEXITCODE -ne 0){throw 'Shared email worker image build failed'}
    Write-Output 'Tool image built. Existing application containers and data were not recreated.'
  }
  'test' {Invoke-Test 'basic'}
  'configure-verification' {
    if(!(Test-Path -LiteralPath "$private/smtp-state/basic-accepted.json")){throw 'Basic SMTP server acceptance is required first'}
    if(Test-Path -LiteralPath $verificationFile){throw 'Existing verification test settings preserved'}
    if((Read-Host 'After checking your real Inbox/Spam, type RECEIVED only if the ordinary test arrived from the correct sender') -cne 'RECEIVED'){throw 'Inbox receipt is not confirmed'}
    if((Read-Host 'Type NEW-ACCOUNT to approve one new test Consumer at the configured approved inbox; an existing account will be refused') -cne 'NEW-ACCOUNT'){throw 'New account test not approved'}
    $secure=Read-Host 'New synthetic Consumer password (12-72 bytes), not an existing account password' -AsSecureString
    $buffer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
      $plain=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($buffer)
      # Keep env-file parsing unambiguous; this is a test-account setup constraint.
      if($plain -notmatch '^[A-Za-z0-9!@#%^*_.+-]{12,72}$'){throw 'Use 12-72 ASCII letters, digits or !@#%^*_.+- for this test password'}
      Save-NewPrivate $verificationFile "SMTP_TEST_BASIC_RECEIPT_CONFIRMED=true`nSMTP_TEST_NEW_CONSUMER_PASSWORD=$plain`n"
    } finally {[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($buffer);$plain=$null;$secure=$null}
    Write-Output 'Receipt confirmation and new test credentials saved privately. No account changed or email sent.'
  }
  'verification' {
    if(Test-Path -LiteralPath $policyFile){throw 'A unified worker policy exists. Use approved frontend registration flows; do not mix legacy one-shot verification with unified delivery.'}
    if(!(Test-Path -LiteralPath $verificationFile)){throw 'Configure the new-account test locally after actual basic-message receipt'}
    # Pause only the owned staging worker so the selected NEW notification cannot
    # race with local Mailpit delivery. All old rows stay intact and undelivered externally.
    & docker @base stop worker | Out-Null
    if($LASTEXITCODE -ne 0){throw 'Could not pause the owned staging worker'}
    try {Invoke-Test 'register';Invoke-Test 'verification'} finally {& docker @base start worker | Out-Null}
  }
  'confirm-link' {
    if(!(Test-Path -LiteralPath $verificationFile)){throw 'Verification test not prepared'}
    if((Read-Host 'Type RECEIVED-AND-VERIFIED only after receiving the real verification email and clicking Verify email on this staging computer') -cne 'RECEIVED-AND-VERIFIED'){throw 'Receipt/link confirmation unavailable'}
    $text=[IO.File]::ReadAllText($verificationFile)
    if($text -notmatch '(?m)^SMTP_TEST_VERIFICATION_RECEIPT_CONFIRMED='){$text+="SMTP_TEST_VERIFICATION_RECEIPT_CONFIRMED=true`n";[IO.File]::WriteAllText($verificationFile,$text,[Text.UTF8Encoding]::new($false));Protect-Private $verificationFile};$text=$null
  }
  'verify' {Invoke-Test 'verify'}
  'rollback' {
    $owned=@(& docker ps -q --filter 'label=com.docker.compose.project=lastbite-local-staging' --filter 'label=com.docker.compose.service=smtp-test')
    if($LASTEXITCODE -ne 0){throw 'Could not inspect owned SMTP tool containers'}
    if($owned.Count -gt 0){& docker stop --time 5 @owned | Out-Null;if($LASTEXITCODE -ne 0){throw 'Could not stop owned SMTP tool'}}
    Restore-Mailpit
    Write-Output 'Real SMTP disabled. Normal worker uses unchanged Mailpit settings. Credentials, accounts, sessions, queues and volumes preserved.'
  }
}
