$ErrorActionPreference = 'Stop'
& python -B (Join-Path $PSScriptRoot setup_ml.py) ce371a9a9a8c5847791ee2afcd09a68ce74db46bf9635ebba540a8f62bb479d2
if ($LASTEXITCODE) { throw 'ML setup failed; previous installation retained.' }
