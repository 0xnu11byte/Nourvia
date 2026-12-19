param([switch]$Bedrock)
$ErrorActionPreference="Stop"
Set-Location (Join-Path $PSScriptRoot "..")
$root = Get-Location
if (-not $env:CHROME) {
  $candidates=@("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe")
  $env:CHROME=$candidates | Where-Object {Test-Path $_} | Select-Object -First 1
}
if (-not $env:CHROME) {throw "Set CHROME to your installed Chrome or Edge executable."}
if (-not (Test-Path "apps/web/out/index.html")) {throw "Build apps/web first: npm.cmd ci; npm.cmd run build"}
if (-not (Test-Path "backend/node_modules")) {throw "Install backend dependencies first: npm.cmd ci"}
$python = (& py -3 -c "import sys; print(sys.executable)").Trim()
$server=Start-Process $python -ArgumentList @("-m","http.server","4173","--bind","127.0.0.1","--directory","apps/web/out") -WorkingDirectory $root -PassThru -WindowStyle Hidden
try {
 Start-Sleep -Seconds 2
 $env:BASE="http://127.0.0.1:4173/"
 $env:ML_INTERACTIVE="1"
 Set-Location apps/web
 if ($server.HasExited) {throw "Local web server failed. Check port 4173."}
 if ($Bedrock) {
   node --experimental-strip-types tests/ml-browser.mjs --bedrock
 } else {
   node --experimental-strip-types tests/ml-browser.mjs
 }
 if ($LASTEXITCODE -ne 0) {exit $LASTEXITCODE}
} finally { Stop-Process -Id $server.Id -ErrorAction SilentlyContinue }
