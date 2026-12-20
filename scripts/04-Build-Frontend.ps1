param([string]$Repo='C:\Users\gaurav\Downloads\winterhack\Nourvia',[string]$PoolId,[string]$ClientId)
. "$PSScriptRoot\Common.ps1"
Assert-Account
$s = Get-Stack
$outputs = @{}; foreach ($o in $s.Outputs) { $outputs[$o.OutputKey]=$o.OutputValue }
$web = Join-Path $Repo 'apps\web'
$configPath = Join-Path $web 'public\config.json'
if (!$PoolId) { $PoolId=$outputs['PoolId'] }
if (!$ClientId) { $ClientId=$outputs['ClientId'] }
if (!$PoolId -or !$ClientId) {
    $pools = @(Run-Native aws @('cloudformation','list-stack-resources','--region',$Region,'--stack-name',$Stack,'--query','StackResourceSummaries[?ResourceType==`AWS::Cognito::UserPool`].PhysicalResourceId','--output','json') | Out-String | ConvertFrom-Json)
    $clients = @(Run-Native aws @('cloudformation','list-stack-resources','--region',$Region,'--stack-name',$Stack,'--query','StackResourceSummaries[?ResourceType==`AWS::Cognito::UserPoolClient`].PhysicalResourceId','--output','json') | Out-String | ConvertFrom-Json)
    if (!$PoolId -and $pools.Count -eq 1) { $PoolId=$pools[0] }
    if (!$ClientId -and $clients.Count -eq 1) { $ClientId=$clients[0] }
}
if (!$PoolId -or !$ClientId) { throw 'Cannot identify Cognito pool/client uniquely. Supply -PoolId and -ClientId.' }
Run-Native aws @('cognito-idp','describe-user-pool-client','--region',$Region,'--user-pool-id',$PoolId,'--client-id',$ClientId,'--query','UserPoolClient.ClientId','--output','text')
New-Item -ItemType Directory -Force (Split-Path $configPath) | Out-Null
Write-JsonFile $configPath @{mode='api';region=$Region;userPoolId=$PoolId;userPoolClientId=$ClientId;apiUrl=$Api}
Push-Location $web
try {
    Run-Native npm.cmd @('ci')
    if (Test-Path out) { Remove-Item out -Recurse -Force }
    Run-Native npm.cmd @('run','build')
    Copy-Item $configPath out\config.json -Force
    foreach ($route in @('index.html','demo/index.html','demo/kitchen/index.html','demo/donor/index.html','demo/shelter/index.html','demo/volunteer/index.html','demo/admin/index.html','demo/recovery/index.html')) { if (!(Test-Path (Join-Path out $route))) { throw "Missing static export: $route" } }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = Join-Path $Repo 'Nourvia-Amplify.zip'
    if (Test-Path $zip) { Remove-Item $zip }
    [IO.Compression.ZipFile]::CreateFromDirectory((Join-Path $web 'out'),$zip)
    Write-Host "Upload ZIP to existing Amplify production app: $zip"
} finally { Pop-Location }
