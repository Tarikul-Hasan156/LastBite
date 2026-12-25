$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
. (Join-Path $PSScriptRoot 'scripts/import-env.ps1')
& go run ./cmd/db-check
if ($LASTEXITCODE -ne 0) { throw 'Existing database connection failed. No server or migration was started.' }
& go run ./cmd/server
exit $LASTEXITCODE
