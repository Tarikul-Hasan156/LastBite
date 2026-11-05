# Read-only native backup. Never stores passwords in argv or overwrites an archive.
[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][string]$Destination,
 [Parameter(Mandatory=$true)][string]$ExpectedServerUUID,
 [string]$MySQLBin='C:/Program Files/MySQL/MySQL Server 8.0/bin'
)
$ErrorActionPreference='Stop'
. "$PSScriptRoot/import-env.ps1"
if($env:DB_NAME -ne 'lastbite' -or $env:DB_HOST -notin @('localhost','127.0.0.1')){throw 'This backup script is restricted to the native lastbite database.'}
$target=[IO.Path]::GetFullPath($Destination)
if(Test-Path -LiteralPath $target){throw 'Choose a new, empty backup directory. Existing backups are never overwritten.'}
New-Item -ItemType Directory -Path $target | Out-Null
# Apply ACL before writing sensitive content. SYSTEM and this owner only.
$identity=[Security.Principal.WindowsIdentity]::GetCurrent().Name
& icacls.exe $target /inheritance:r /grant:r "${identity}:(OI)(CI)F" 'SYSTEM:(OI)(CI)F' | Out-Null
if($LASTEXITCODE -ne 0){throw 'Could not restrict backup ACL'}
$env:MYSQL_PWD=$env:DB_PASSWORD
try{
 $server=& (Join-Path $MySQLBin 'mysql.exe') --host=$env:DB_HOST --port=$env:DB_PORT --user=$env:DB_USER --database=lastbite --batch --skip-column-names --execute='SELECT @@server_uuid'
 if($LASTEXITCODE -ne 0 -or $server.Trim() -ne $ExpectedServerUUID){throw 'Server identity mismatch; no backup data written.'}
 $dump=Join-Path $target 'database.sql'
 & (Join-Path $MySQLBin 'mysqldump.exe') --host=$env:DB_HOST --port=$env:DB_PORT --user=$env:DB_USER --single-transaction --routines --triggers --no-tablespaces --set-gtid-purged=OFF --result-file=$dump lastbite
 if($LASTEXITCODE -ne 0 -or (Get-Item -LiteralPath $dump).Length -eq 0){throw 'Backup failed; retain partial archive for private diagnosis.'}
 # Media and KYC must be captured in the same maintenance window as the dump.
 foreach($entry in @(@{Name='private';Path=$env:PRIVATE_STORAGE_ROOT},@{Name='media';Path=$env:PUBLIC_MEDIA_ROOT})){
   if($entry.Path -and (Test-Path -LiteralPath $entry.Path)){
     Compress-Archive -LiteralPath $entry.Path -DestinationPath (Join-Path $target ($entry.Name+'.zip'))
   }
 }
 $manifest=@{utc=(Get-Date).ToUniversalTime().ToString('o');server_uuid=$ExpectedServerUUID;database='lastbite';files=@(Get-ChildItem -LiteralPath $target -File | ForEach-Object {@{name=$_.Name;sha256=(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash}});key_dependency='AUTH_EMAIL_KEY and PICKUP_SECRET_KEY/version must be recoverable from a separate approved secret store. Keys are intentionally not written here.'}
 $manifest | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $target 'manifest.json')
 Write-Output 'Backup and manifest completed with restricted ACL. Restore must be rehearsed separately.'
}finally{Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue}
