param(
    [Parameter(Mandatory=$true)][string]$Username,
    [Parameter(Mandatory=$true)][ValidateSet('admin','donor','kitchen','shelter','volunteer','recovery')][string]$Role,
    [Parameter(Mandatory=$true)][ValidatePattern('^[A-Za-z0-9_-]{1,80}$')][string]$Organization,
    [Parameter(Mandatory=$true)][ValidatePattern('^[A-Za-z0-9_-]{1,80}$')][string]$Zone,
    [ValidatePattern('^[A-Za-z0-9_-]{1,80}$')][string]$LocationId,
    [ValidateRange(-180,180)][double]$Longitude,
    [ValidateRange(-90,90)][double]$Latitude,
    [ValidateRange(0,1000000000)][int]$CapacityGrams,
    [ValidateSet('food_scraps','produce','prepared_food','mixed_organic')][string[]]$AcceptedMaterials,
    [switch]$Verified,
    [string]$Stack = "nourvia-prod",
    [string]$Region = "us-east-1"
)
$ErrorActionPreference = 'Stop'
function Invoke-NourviaAws {
    & aws --region $Region @args | Write-Output
    if ($LASTEXITCODE -ne 0) { throw "AWS CLI failed. Check the error above." }
}
function Get-NourviaOutput {
    param([string]$Key)
    $value = Invoke-NourviaAws cloudformation describe-stacks --stack-name $Stack `
        --query "Stacks[0].Outputs[?OutputKey=='$Key'].OutputValue | [0]" --output text
    if (-not $value -or $value -eq 'None') { throw "Missing stack output $Key." }
    return $value.Trim()
}
function Write-NourviaJson {
    param([string]$Path, $Value)
    [System.IO.File]::WriteAllText($Path, ($Value | ConvertTo-Json -Depth 16 -Compress))
}
function New-NourviaItem {
    param([string]$Partition, [string]$Sort, [string]$Entity)
    return @{ PK=@{S=$Partition}; SK=@{S=$Sort}; entity=@{S=$Entity}; schemaVersion=@{N='1'}
        version=@{N='1'}; org=@{S=$Organization}; zone=@{S=$Zone}; createdAt=@{S=$now}; updatedAt=@{S=$now} }
}
if ($LocationId -and (-not $PSBoundParameters.ContainsKey('Longitude') -or -not $PSBoundParameters.ContainsKey('Latitude'))) {
    throw "Provide both Longitude and Latitude when registering a location."
}
$pool=Get-NourviaOutput PoolId
$table=Get-NourviaOutput Table
Invoke-NourviaAws sts get-caller-identity --query Account --output text
$sub=Invoke-NourviaAws cognito-idp admin-get-user --user-pool-id $pool --username $Username `
    --query "UserAttributes[?Name=='sub'].Value | [0]" --output text
if (-not $sub -or $sub -eq 'None') { throw "Create the real Cognito user first." }
$sub=$sub.Trim()
$groups=Invoke-NourviaAws cognito-idp admin-list-groups-for-user --user-pool-id $pool --username $Username `
    --query 'Groups[].GroupName' --output json | Out-String | ConvertFrom-Json
if ($groups -notcontains $Role) { throw "Add $Username to the '$Role' Cognito group first." }
$now=[DateTime]::UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ")
$tmp=[System.IO.Path]::GetTempFileName()
try {
    Write-NourviaJson $tmp @{PK=@{S="ORG#$Organization"};SK=@{S='META'}}
    $existing=Invoke-NourviaAws dynamodb get-item --table-name $table --consistent-read --key "file://$tmp" --output json |
        Out-String | ConvertFrom-Json
    $writes=@()
    if ($existing.Item) {
        if ($existing.Item.zone.S -ne $Zone -or -not $existing.Item.active.BOOL) { throw "Organization exists outside the requested scope." }
    } else {
        if ($Role -eq 'recovery' -and ($CapacityGrams -le 0 -or -not $AcceptedMaterials)) {
            throw "Recovery onboarding needs a positive CapacityGrams and AcceptedMaterials."
        }
        $org=New-NourviaItem "ORG#$Organization" 'META' 'Organization'
        $org.id=@{S=$Organization}
        $org.kind=@{S=$Role}
        $org.active=@{BOOL=$true}
        $org.verified=@{BOOL=[bool]$Verified}
        $org.G1PK=@{S="ZONE#$Zone#Organization"}
        $org.G1SK=@{S="$now#$Organization"}
        if ($Role -eq 'recovery') {
            $org.capacityGrams=@{N=[string]$CapacityGrams}
            $org.acceptedMaterials=@{L=@($AcceptedMaterials | ForEach-Object { @{S=$_} })}
        }
        $writes+=@{Put=@{TableName=$table;Item=$org;ConditionExpression='attribute_not_exists(PK)'}}
    }
    $member=New-NourviaItem "USER#$sub" 'MEMBERSHIP' 'Membership'
    $member.sub=@{S=$sub}
    $member.active=@{BOOL=$true}
    $member.role=@{S=$Role}
    $writes+=@{Put=@{TableName=$table;Item=$member;ConditionExpression='attribute_not_exists(PK)'}}
    if ($LocationId) {
        $loc=New-NourviaItem "LOC#$LocationId" 'META' 'PrivateLocation'
        $loc.id=@{S=$LocationId}
        $loc.lng=@{N=$Longitude.ToString([Globalization.CultureInfo]::InvariantCulture)}
        $loc.lat=@{N=$Latitude.ToString([Globalization.CultureInfo]::InvariantCulture)}
        $writes+=@{Put=@{TableName=$table;Item=$loc;ConditionExpression='attribute_not_exists(PK)'}}
    }
    Write-NourviaJson $tmp $writes
    Invoke-NourviaAws dynamodb transact-write-items --transact-items "file://$tmp"
    Write-Host "Assigned $Username as $Role for $Organization in $Zone."
} finally {
    Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue
}
