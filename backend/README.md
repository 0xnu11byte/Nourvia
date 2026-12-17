# Nourvia backend

TypeScript API for food recovery operations. Kitchens record meal service and forecast demand. Donors submit surplus for review. Dispatchers match approved meals to shelters, volunteers carry out pickups, and recipients confirm delivery. Recovery partners record material collected and processed.

The production ledger starts empty. Cognito access tokens identify users, and Nourvia checks each user's active organization membership and role. The deployed Lambda uses server time and ships without seed data, demo tokens, or clock and reset endpoints.

## Deployment status

| Item | Current configuration |
|---|---|
| CloudFormation stack | `nourvia-prod` |
| AWS region | Europe (Stockholm), `eu-north-1` |
| Lambda function | `nourvia-prod-api`, Node.js 24 |
| First verified service area | `Gwalior` |
| Verified on AWS | Anonymous `GET /health` returned 401. A Cognito admin could call `GET /health` and read the empty Gwalior ledger. |
| Live checks before partner rollout | Submit and review a donation, verify a private S3 upload, calculate a real route, and complete a pickup and delivery. Exercise exceptions and confirm a repeated receipt leaves totals unchanged. |

Use [AWS-SETUP.md](AWS-SETUP.md) for a new account or a first deployment. The Stockholm IAM setup is documented in [aws/iam/README.md](aws/iam/README.md).

## Development checks

Run from the backend folder with Node.js 24 LTS. Commit `package-lock.json` when dependencies are installed or updated. Use `npm ci` when the lockfile is available.

```powershell
node --version
npm.cmd test
```

The local tests cover role and organization access, empty startup, conditional DynamoDB writes, reservation and delivery, duplicate receipts, and recovery weights. They use in-memory service doubles. The test files are excluded from the Lambda build.

## Deploy an update

Sign in with the approved AWS deployment identity. Confirm the account and pass the same CloudFormation service role, region, and frontend origin as the existing stack.

```powershell
$region = "eu-north-1"
$account = (aws sts get-caller-identity --query Account --output text).Trim()
$role = "arn:aws:iam::${account}:role/NourviaProdCloudFormation"

npm.cmd test
if ($LASTEXITCODE -ne 0) { throw "Tests failed." }

.\scripts\deploy.ps1 -ExpectedAccount $account -Region $region `
    -Stack "nourvia-prod" -CloudFormationRoleArn $role
```

If Amplify is connected, include `-FrontendOrigin` with its exact HTTPS origin and no trailing slash. The script bundles the runtime dependencies, deploys the stack, uploads the Lambda ZIP, and waits for the code update. For a manual Lambda release, the packaging procedure is in [AWS-SETUP.md](AWS-SETUP.md).

## Connect the frontend

Read `Endpoint`, `PoolId`, and `ClientId` from the **same** stack's outputs. Copy them to the frontend's public `config.json` as `api`, `pool`, and `client`. Set `region` to `eu-north-1`. Keep passwords and access tokens out of this configuration.

```powershell
aws cloudformation describe-stacks --region eu-north-1 --stack-name nourvia-prod `
    --query "Stacks[0].Outputs" --output table
```

Invite users in that Cognito pool, assign the correct role group, and register each user with [scripts/onboard.ps1](scripts/onboard.ps1). Use the same case-sensitive zone ID for partners in the same service area. For example, `Gwalior` matches the current admin's service area.

The frontend sends a Cognito **access token** as the bearer credential. See the [API route reference](docs/api-routes.md) for roles, workflow steps, and error handling. Use [openapi.json](openapi.json) for exact request fields and response shapes. Send an `Idempotency-Key` on writes and reuse it with the same request when retrying an action.

## API reference webpage

Open `<Endpoint>/docs` in a browser after deploying the stack and Lambda code. The public page renders route parameters, allowed roles, and schemas from the same OpenAPI file the backend uses for validation. Use a Cognito access token when calling the application routes described on the page.

## Smoke test after each deployment

| Request | Expected result |
|---|---|
| Anonymous `GET /docs` | `200 OK` with the HTML API reference |
| Anonymous `GET /health` | `401 Unauthorized` |
| Signed-in `GET /health` | `authenticated: true`, `seeded: false` |
| Signed-in `GET /operations?zone=Gwalior` | Role-scoped records and impact totals. Empty lists and zero totals are expected on a fresh ledger. |

A signed-in `403` calls for checking the user’s Cognito group and Nourvia membership. A `503 code_pending` indicates CloudFormation created the function and the TypeScript ZIP still needs to be uploaded.

## Source map

| Path | Purpose |
|---|---|
| [aws/production.json](aws/production.json) | CloudFormation resources and Lambda runtime permissions |
| [scripts/deploy.ps1](scripts/deploy.ps1) | Account check, build, infrastructure update, and Lambda upload |
| [scripts/onboard.ps1](scripts/onboard.ps1) | Register Cognito users and their real organization memberships |
| [src/lambda.ts](src/lambda.ts) | API Gateway entry point, request validation, and role authorization |
| [src/db/](src/db/) | DynamoDB reads and transactional writes |
| [src/services/](src/services/) | Private uploads, route estimates, forecasts, review, dispatch, receipts, and recovery |
| [openapi.json](openapi.json) | Frontend API contract |
| [test/](test/) | Local tests with in-memory service doubles |
