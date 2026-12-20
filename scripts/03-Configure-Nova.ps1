param([ValidateSet('bedrock','mock','disabled')][string]$Mode='bedrock',[string]$Model='eu.amazon.nova-lite-v1:0',[switch]$SkipInferenceTest)
. "$PSScriptRoot\Common.ps1"
Assert-Account
$s = Get-Stack
if ($Mode -eq 'bedrock' -and !$SkipInferenceTest) {
    $messages = Join-Path $env:TEMP ('nova-test-'+[guid]::NewGuid()+'.json')
    try {
        Write-JsonFile $messages @(@{role='user';content=@(@{text='Reply with OK.'})})
        Run-Native aws @('bedrock-runtime','converse','--region',$Region,'--model-id',$Model,'--messages',"file://$messages",'--query','output.message.content','--output','json')
    } finally { Remove-Item $messages -ErrorAction SilentlyContinue }
}
$template = (Run-Native aws @('cloudformation','get-template','--region',$Region,'--stack-name',$Stack,'--output','json') | Out-String | ConvertFrom-Json).TemplateBody
if ($template -is [string]) { $template = $template | ConvertFrom-Json }
$allowed = $template.Parameters.NovaMode.AllowedValues
if (!$template.Parameters.NovaMode -or ($allowed -and $Mode -notin $allowed)) { throw "NovaMode '$Mode' not supported. Allowed: $allowed" }
$changes = @{NovaMode=$Mode}
if ($Mode -eq 'bedrock') { $changes.NovaModelId=$Model; $changes.NovaModelRegion=$Region }
foreach ($key in $changes.Keys) { if ($key -notin $s.Parameters.ParameterKey) { throw "Missing stack parameter $key" } }
$diff = @($s.Parameters | Where-Object { $changes.ContainsKey($_.ParameterKey) -and $_.ParameterValue -ne $changes[$_.ParameterKey] })
if ($diff.Count) {
    $params = @($s.Parameters | ForEach-Object { if ($changes.ContainsKey($_.ParameterKey)) { @{ParameterKey=$_.ParameterKey;ParameterValue=$changes[$_.ParameterKey]} } else { @{ParameterKey=$_.ParameterKey;UsePreviousValue=$true} } })
    $path = Join-Path $env:TEMP ('nova-params-'+[guid]::NewGuid()+'.json')
    try {
        Write-JsonFile $path $params
        Run-Native aws @('cloudformation','update-stack','--region',$Region,'--stack-name',$Stack,'--use-previous-template','--role-arn',$Role,'--capabilities','CAPABILITY_NAMED_IAM','--parameters',"file://$path")
        Run-Native aws @('cloudformation','wait','stack-update-complete','--region',$Region,'--stack-name',$Stack)
    } finally { Remove-Item $path -ErrorAction SilentlyContinue }
}
$envs = Run-Native aws @('lambda','get-function-configuration','--region',$Region,'--function-name',$Function,'--query','Environment.Variables.{Enabled:NOURVIA_AI_ENABLED,Mode:NOURVIA_AI_MODE,Model:NOURVIA_BEDROCK_MODEL_ID}','--output','json') | Out-String | ConvertFrom-Json
$envs | Format-Table
if ($Mode -ne 'disabled' -and ($envs.Enabled -ne 'true' -or $envs.Mode -ne $Mode)) { throw 'Lambda configuration does not match requested Nova mode. Inspect template conditions.' }
