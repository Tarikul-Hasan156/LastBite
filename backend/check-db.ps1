$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
. (Join-Path $PSScriptRoot 'scripts/import-env.ps1')
& go run ./cmd/db-check
exit $LASTEXITCODE
