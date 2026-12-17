# Nourvia backend

The real TypeScript backend for Lambda, API Gateway HTTP API, Cognito, DynamoDB, S3 and Amazon Location. Data starts empty. Cognito access tokens are checked against scoped organization membership. No runtime fixture data or local bearer aliases are included.

Start with [AWS-SETUP.md](AWS-SETUP.md). It covers console setup from an empty account, the Windows PowerShell deploy and onboarding scripts, and live smoke checks.

## Repository files

| Path | Purpose |
|---|---|
| aws/production.json | Infrastructure template with private storage and a scoped execution role |
| scripts/deploy.ps1 | Account guard, dependency install, build, CloudFormation and Lambda upload |
| scripts/onboard.ps1 | Onboard an existing Cognito user with their real role and organization |
| src/lambda.ts | API Gateway v2 entry point and role authorization |
| src/db/ | DynamoDB reads and transactional writes |
| src/services/ | Uploads, travel estimates, forecast, review, dispatch, delivery and recovery workflow |
| openapi.json | Frontend request and response contract |
| test/ | Test-only data and in-memory service doubles. These files are excluded from the Lambda build. |

Use Node.js 24 LTS and run npm test. Run npm install and npm run build:lambda when preparing the AWS package. The deployment script bundles the runtime dependencies. The workflow tests verify authorization, an empty ledger, real-time constraints, route reads against a provider double, coordination, repeated receipt handling, storage integration shape and recovery weights.

Before real onboarding, verify live AWS IAM, Cognito, file uploads, travel provider behavior and operational exception handling against the live stack.
