. "$PSScriptRoot\Common.ps1"
Run-Native node @('--version')
Run-Native npm.cmd @('--version')
Run-Native aws @('--version')
Assert-Account
$s = Get-Stack
$s | Select-Object StackName,StackStatus
$s.Parameters | Where-Object ParameterKey -Match 'Nova|FrontendOrigin' | Format-Table
$s.Outputs | Format-Table
Run-Native aws @('lambda','get-function-configuration','--region',$Region,'--function-name',$Function,'--query','Environment.Variables.{Enabled:NOURVIA_AI_ENABLED,Mode:NOURVIA_AI_MODE,Model:NOURVIA_BEDROCK_MODEL_ID}','--output','table')
