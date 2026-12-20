$ErrorActionPreference = 'Stop'
$Region = 'eu-north-1'
$Account = '374186049271'
$Stack = 'nourvia-prod'
$Function = 'nourvia-prod-api'
$Origin = 'https://nourvia-web.amplify.app'
$Role = "arn:aws:iam::${Account}:role/NourviaProdCloudFormation"
$Api = 'https://4lk8jc64r2.execute-api.eu-north-1.amazonaws.com'
function Run-Native { param([string]$Exe,[string[]]$Arguments) & $Exe @Arguments; if ($LASTEXITCODE -ne 0) { throw "$Exe failed ($LASTEXITCODE)" } }
function Assert-Account { $actual = (Run-Native aws @('sts','get-caller-identity','--query','Account','--output','text')).Trim(); if ($actual -ne $Account) { throw "Wrong AWS account: $actual" } }
function Get-Stack { (Run-Native aws @('cloudformation','describe-stacks','--region',$Region,'--stack-name',$Stack,'--output','json') | Out-String | ConvertFrom-Json).Stacks[0] }
function Write-JsonFile($Path,$Value) { [IO.File]::WriteAllText($Path,(ConvertTo-Json -InputObject $Value -Depth 30), (New-Object System.Text.UTF8Encoding($false))) }
