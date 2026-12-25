$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    $portableRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../tmp/node'))
    $runtime = Get-ChildItem -LiteralPath $portableRoot -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'node.exe') } | Select-Object -First 1
    if (-not $runtime) { throw 'Install Node.js 24 LTS, then run this script again.' }
    $env:PATH = $runtime.FullName + [System.IO.Path]::PathSeparator + $env:PATH
}
if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'node_modules'))) {
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
& npm.cmd run dev
exit $LASTEXITCODE
