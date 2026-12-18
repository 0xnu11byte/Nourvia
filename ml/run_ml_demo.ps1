$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
# CLI test fixture only; browser API authentication remains unchanged.
Set-Location backend
npm.cmd ci
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm.cmd run ai:local
