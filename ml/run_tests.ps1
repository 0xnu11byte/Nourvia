$ErrorActionPreference="Stop"
Set-Location (Join-Path $PSScriptRoot "..")
Push-Location backend
npm.cmd ci
if ($LASTEXITCODE -ne 0) {exit $LASTEXITCODE}
npm.cmd test
if ($LASTEXITCODE -ne 0) {exit $LASTEXITCODE}
npm.cmd run build:lambda
if ($LASTEXITCODE -ne 0) {exit $LASTEXITCODE}
Pop-Location
Push-Location apps/web
npm.cmd ci
if ($LASTEXITCODE -ne 0) {exit $LASTEXITCODE}
foreach ($task in @("typecheck","lint","test","build")) {
  npm.cmd run $task
  if ($LASTEXITCODE -ne 0) {exit $LASTEXITCODE}
}
Pop-Location
