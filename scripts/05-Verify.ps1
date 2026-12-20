. "$PSScriptRoot\Common.ps1"
Assert-Account
Run-Native aws @('lambda','get-function-configuration','--region',$Region,'--function-name',$Function,'--query','Environment.Variables.{Enabled:NOURVIA_AI_ENABLED,Mode:NOURVIA_AI_MODE}','--output','table')
foreach ($path in @('/','/demo/','/demo/kitchen/','/config.json')) { $r=Invoke-WebRequest -UseBasicParsing "$Origin$path"; Write-Host "$path : $($r.StatusCode)" }
$c = (Invoke-WebRequest -UseBasicParsing "$Origin/config.json").Content | ConvertFrom-Json
if ($c.mode -ne 'api' -or $c.apiUrl.TrimEnd('/') -ne $Api) { throw 'Incorrect deployed config.json' }
Run-Native curl.exe @('-i','-X','OPTIONS',"$Api/auth/login",'-H',"Origin: $Origin",'-H','Access-Control-Request-Method: POST','-H','Access-Control-Request-Headers: content-type')
Write-Host 'Inspect OPTIONS for 2xx and correct Access-Control-Allow-Origin. Test signed-in Nova separately.'
