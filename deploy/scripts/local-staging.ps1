[CmdletBinding()]
param([ValidateSet('init','start','status','check','stop','restart')][string]$Action='status',[switch]$Build)
$ErrorActionPreference='Stop'
$deploy=Split-Path $PSScriptRoot -Parent
$root=Split-Path $deploy -Parent
$private=Join-Path $deploy '.local-staging'
$envFile=Join-Path $private '.env'
$compose=@('compose','--project-name','lastbite-local-staging','--env-file',$envFile,'-f',"$deploy/compose.staging.yml",'-f',"$deploy/compose.local-staging.yml")
function Invoke-Stack([string[]]$Arguments) {
  & docker @compose @Arguments
  if($LASTEXITCODE -ne 0){throw 'Local staging command failed; inspect private local diagnostics.'}
}
function Server-UUID {
  $id=& docker @compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N -e "SELECT @@server_uuid"'
  if($LASTEXITCODE -ne 0 -or "$id" -notmatch '^[0-9a-f-]{36}$'){throw 'Cannot attest staging MySQL identity'}
  return "$id".Trim()
}
if($Action -eq 'init') {
  if(Test-Path -LiteralPath $private){throw 'Private staging state already exists; never overwrite keys or credentials.'}
  Push-Location "$root/backend"
  try { & go run ./cmd/local-staging-init --directory=$private; if($LASTEXITCODE -ne 0){throw 'Initialization failed'} } finally {Pop-Location}
  if($IsWindows -or $env:OS -eq 'Windows_NT') {
    $owner=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    & icacls $private /inheritance:r /grant:r "${owner}:(OI)(CI)F" 'SYSTEM:(OI)(CI)F' 'BUILTIN\Administrators:(OI)(CI)F' /T /C | Out-Null
    if($LASTEXITCODE -ne 0){throw 'Private staging ACL protection failed'}
    Get-ChildItem -LiteralPath $private -Force -File | ForEach-Object {
      & icacls $_.FullName /inheritance:r /grant:r "${owner}:F" 'SYSTEM:F' 'BUILTIN\Administrators:F' | Out-Null
      if($LASTEXITCODE -ne 0){throw 'Private staging file ACL protection failed'}
    }
  }
  Write-Output 'Private staging initialized. Preserve this folder; no secrets printed.'
  return
}
if(!(Test-Path -LiteralPath $envFile)){throw 'Initialize private staging first.'}
# Validate merged topology privately. Never print docker compose config or secrets.
$config=& docker @compose config --format json | ConvertFrom-Json
if($LASTEXITCODE -ne 0 -or $config.services.backend.environment.DB_NAME -ne 'lastbite_staging' -or $config.services.backend.environment.DB_HOST -ne 'mysql' -or !$config.networks.default.internal){throw 'Staging isolation validation failed'}
foreach($property in $config.services.PSObject.Properties){
  foreach($port in $property.Value.ports){if($port.host_ip -ne '127.0.0.1'){throw 'Non-loopback publication refused'}}
}
switch($Action){
  'start' {
    Invoke-Stack -Arguments @('up','-d','mysql','redis','mailpit')
    for($i=0;$i -lt 60;$i++){
      $id=& docker @compose ps -q mysql
      $health=& docker inspect --format '{{.State.Health.Status}}' $id
      if($health -eq 'healthy'){break}; Start-Sleep -Seconds 2
    }
    if($health -ne 'healthy'){throw 'Staging MySQL not healthy'}
    $env:EXPECTED_MYSQL_UUID=Server-UUID
    try {
      $backendImage=& docker @compose images -q backend
      $frontendImage=& docker @compose images -q frontend
      # Shared build contexts still have separate Compose service image tags.
      # Keep web, worker and migration binaries on the same source revision.
      $workerImage=& docker @compose images -q worker
      $migrationImage=& docker @compose images -q migrate
      if($Build -or !$backendImage -or !$workerImage -or !$migrationImage){Invoke-Stack -Arguments @('build','backend','worker','migrate')}
      if($Build -or !$frontendImage){Invoke-Stack -Arguments @('build','frontend')}
      Invoke-Stack -Arguments @('run','--rm','--no-deps','migrate')
    } finally {Remove-Item Env:EXPECTED_MYSQL_UUID -ErrorAction SilentlyContinue}
    Invoke-Stack -Arguments @('up','-d','backend','worker','frontend','proxy')
  }
  'check' {
    $uuid=Server-UUID
    Invoke-Stack -Arguments @('exec','-T','backend','db-schema-check',"--expected-server-uuid=$uuid")
    Invoke-Stack -Arguments @('exec','-T','backend','wget','-q','-O','-','http://127.0.0.1:8080/ready')
    Invoke-Stack -Arguments @('exec','-T','worker','wget','-q','-O','-','http://127.0.0.1:8080/ready')
  }
  'status' {Invoke-Stack -Arguments @('ps')}
  'stop' {Invoke-Stack -Arguments @('--profile','tunnel-preparation','stop')}
  'restart' {Invoke-Stack -Arguments @('restart')}
}
