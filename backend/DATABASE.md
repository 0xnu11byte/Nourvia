# Configure the TypeScript backend database

SQLite is the default. Use a fresh isolated DynamoDB table for the AWS demo. The first authorized request creates 35 demo items. Skip the original starter seed commands for this table.

## Deploy the table from PowerShell

Sign in to your named AWS profile and check the sandbox account before provisioning.

```powershell
$env:AWS_DEFAULT_REGION = "us-east-1"
aws sts get-caller-identity

aws cloudformation deploy --stack-name nourvia-ts-demo-ledger `
  --template-file ledger.cloudformation.json --tags Project=Nourvia

$env:NOURVIA_DYNAMODB_TABLE = aws cloudformation describe-stacks `
  --stack-name nourvia-ts-demo-ledger `
  --query "Stacks[0].Outputs[?OutputKey=='Table'].OutputValue | [0]" `
  --output text
aws dynamodb wait table-exists --table-name $env:NOURVIA_DYNAMODB_TABLE

$env:NOURVIA_STORE = "dynamodb"
npm install
npm start
```

In the AWS Console, upload ledger.cloudformation.json to a new CloudFormation stack named nourvia-ts-demo-ledger. Wait for creation to finish and copy the Table output into NOURVIA_DYNAMODB_TABLE. Then install the dependencies and start the API. If the team already created an empty demo table, use its output name and skip creating another one.

## Runtime IAM policy

Give the backend's AWS identity these actions on the demo table. Replace the region, account ID, and table name. Use the provisioning identity for CloudFormation and the table waiter. The Node SDK picks up the active AWS profile or assigned execution role.

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["dynamodb:GetItem","dynamodb:BatchGetItem","dynamodb:PutItem","dynamodb:DeleteItem"],
    "Resource": "arn:aws:dynamodb:us-east-1:123456789012:table/REPLACE_WITH_TABLE"
  }]
}
```

[AWS DynamoDB transaction permissions](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis-iam.html)

## Verify the table

```powershell
$headers = @{ Authorization = "Bearer demo-admin" }
Invoke-RestMethod "http://127.0.0.1:8000/health" -Headers $headers
$ops = Invoke-RestMethod "http://127.0.0.1:8000/operations" -Headers $headers
$ops.requests | Format-Table id, requested, received, reserved, openQty
```

Expect the health endpoint to show seeded true and the three shelter requests to show 0, 30, and 15 open meals. Check the table in DynamoDB, then restart the backend against the same table to verify progress persists.

The adapter maintains the shared key and index layout. It reads a strongly consistent snapshot and commits changed records in one conditional transaction keyed by a revision. It retries competing writes against fresh data. The demo supports up to 98 application items so it can reset atomically. Use a dedicated table because active snapshots include local-demo metadata. A larger hosted deployment needs scoped reads and narrower transactions.

[AWS DynamoDB consistency](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/HowItWorks.ReadConsistency.html) · [AWS DynamoDB transactions](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_TransactWriteItems.html)

The automated DynamoDB tests use a client double. Use the commands above to verify the SDK, credentials, and IAM on your actual AWS account.
