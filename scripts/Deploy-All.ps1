param([string]$Repo='C:\Users\gaurav\Downloads\winterhack\Nourvia',[ValidateSet('bedrock','mock','disabled')][string]$NovaMode='bedrock',[string]$PoolId,[string]$ClientId)
$ErrorActionPreference='Stop'
& "$PSScriptRoot\01-Check-AWS.ps1"
& "$PSScriptRoot\02-Deploy-Backend.ps1" -Repo $Repo
& "$PSScriptRoot\03-Configure-Nova.ps1" -Mode $NovaMode
& "$PSScriptRoot\04-Build-Frontend.ps1" -Repo $Repo -PoolId $PoolId -ClientId $ClientId
Write-Host 'Upload Nourvia-Amplify.zip manually to existing production deployment, then run 05-Verify.ps1.'
