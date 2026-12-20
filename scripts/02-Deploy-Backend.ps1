param([string]$Repo = 'C:\Users\gaurav\Downloads\winterhack\Nourvia')
. "$PSScriptRoot\Common.ps1"
Assert-Account
Push-Location (Join-Path $Repo 'backend')
try {
    Run-Native npm.cmd @('ci')
    Run-Native npm.cmd @('test')
    Run-Native powershell.exe @('-NoProfile','-ExecutionPolicy','Bypass','-File','.\scripts\deploy.ps1','-ExpectedAccount',$Account,'-Region',$Region,'-Stack',$Stack,'-CloudFormationRoleArn',$Role,'-FrontendOrigin',$Origin)
} finally { Pop-Location }
