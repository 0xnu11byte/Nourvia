param(
    [Parameter(Mandatory=$true)][ValidatePattern('^\d{12}$')][string]$ExpectedAccount,
    [ValidatePattern('^[A-Za-z][A-Za-z0-9-]+$')][string]$Stack = "nourvia-prod",
    [ValidatePattern('^https://[A-Za-z0-9.-]+$')][string]$FrontendOrigin = "https://example.invalid",
    [string]$Region = "us-east-1",
    [string]$CloudFormationRoleArn,
    [ValidateSet("disabled","mock","bedrock")][string]$NovaMode = "disabled",
    [string]$NovaModelId = "eu.amazon.nova-lite-v1:0",
    [string]$NovaModelRegion = "eu-north-1",
    [string]$NovaFoundationResourceArns = "arn:aws:bedrock:eu-north-1::foundation-model/amazon.nova-lite-v1:0,arn:aws:bedrock:eu-central-1::foundation-model/amazon.nova-lite-v1:0,arn:aws:bedrock:eu-west-1::foundation-model/amazon.nova-lite-v1:0,arn:aws:bedrock:eu-west-3::foundation-model/amazon.nova-lite-v1:0"
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
function Invoke-NourviaAws {
    & aws --region $Region @args | Write-Output
    if ($LASTEXITCODE -ne 0) { throw "AWS CLI failed. Check the error above." }
}
$root = Split-Path $PSScriptRoot -Parent
Push-Location $root
try {
    $account = Invoke-NourviaAws sts get-caller-identity --query Account --output text
    if ($account.Trim() -ne $ExpectedAccount) { throw "Wrong AWS account. Expected $ExpectedAccount." }
    $roleArgs = @()
    if ($CloudFormationRoleArn) {
        if ($CloudFormationRoleArn -notlike "arn:aws:iam::${ExpectedAccount}:role/*") {
            throw "CloudFormation service role must be in the expected AWS account."
        }
        $roleArgs = @("--role-arn", $CloudFormationRoleArn)
    }
    & npm install --omit=dev --ignore-scripts
    if ($LASTEXITCODE -ne 0) { throw "Could not install runtime dependencies." }
    & node scripts/build.mjs --dependencies
    if ($LASTEXITCODE -ne 0) { throw "TypeScript build failed." }

    $zip = Join-Path $root 'nourvia-prod-lambda.zip'
    Compress-Archive -Path (Join-Path $root 'dist-lambda/*') -DestinationPath $zip -Force
    if ((Get-Item -LiteralPath $zip).Length -ge 50000000) { throw "ZIP is too large for the direct Lambda upload. Use an S3 code artifact instead." }

    Invoke-NourviaAws cloudformation validate-template --template-body file://aws/production.json | Out-Null
    Invoke-NourviaAws cloudformation deploy --stack-name $Stack --template-file aws/production.json `
        --capabilities CAPABILITY_IAM --tags Project=Nourvia --no-fail-on-empty-changeset `
        --parameter-overrides "FrontendOrigin=$FrontendOrigin" "NovaMode=$NovaMode" "NovaModelId=$NovaModelId" "NovaModelRegion=$NovaModelRegion" "NovaFoundationResourceArns=$NovaFoundationResourceArns" @roleArgs
    $lambda = Invoke-NourviaAws cloudformation describe-stacks --stack-name $Stack `
        --query "Stacks[0].Outputs[?OutputKey=='Function'].OutputValue | [0]" --output text
    if (-not $lambda -or $lambda -eq 'None') { throw "Missing Lambda output." }
    Invoke-NourviaAws lambda update-function-code --function-name $lambda.Trim() --zip-file "fileb://$zip" --query LastUpdateStatus
    Invoke-NourviaAws lambda wait function-updated --function-name $lambda.Trim()
    Invoke-NourviaAws cloudformation describe-stacks --stack-name $Stack --query 'Stacks[0].Outputs' --output table
} finally {
    Pop-Location
}
