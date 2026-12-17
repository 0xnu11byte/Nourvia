# Nourvia AWS setup from zero

This is the starting environment for the real application. Deploy it from its own directory or review the differences before moving it into the backend branch. It creates an empty, retained DynamoDB ledger and private S3 bucket. Create real users, organizations and permissions explicitly. The Lambda runs on the server clock. There are no bundled seed records, public role tokens, or reset and clock override routes.

## 1. Secure the AWS account in the console

1. Use a dedicated account for Nourvia. In the AWS console, secure recovery details and enable MFA on root under **Security credentials**. Use root for account-level setup only.
2. Open **IAM Identity Center** in the organization management account or ask the account owner to grant access. Create or assign a named provisioning permission set for the isolated AWS account, require MFA, and sign out of root. Provisioning requires CloudFormation, Cognito, Lambda, API Gateway, DynamoDB, S3, CloudWatch Logs, and creating and passing the specific runtime role.
3. In **Billing and Cost Management → Budgets**, create a budget and configure actual and forecast alerts. Confirm the recipients. Choose the deployment region and use the same region for CloudFormation, Cognito and the backend.

## 2. Sign in from Windows

Install AWS CLI v2 and Node.js 24 LTS. In PowerShell, use your organization’s actual SSO details and the profile assigned to the Nourvia account.

```powershell
aws configure sso --profile nourvia-owner
aws sso login --profile nourvia-owner
$env:AWS_PROFILE = "nourvia-owner"
$env:AWS_DEFAULT_REGION = "us-east-1"
aws sts get-caller-identity
node --version
```

In CloudShell, use the console’s signed-in identity instead of creating a local profile. Verify the 12-digit account ID. The defaults in this package are us-east-1 and nourvia-prod.

[AWS root user best practices](https://docs.aws.amazon.com/IAM/latest/UserGuide/root-user-best-practices.html) · [CLI using IAM Identity Center](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sso.html)

If AWS reports an unknown command option, check `aws --version` and `Get-Command aws -All`. Select the AWS CLI v2 installation if an older installation takes precedence on PATH. The updated scripts omit the v2-only pager flag.

## 3. Deploy the infrastructure and TypeScript backend

### CLI path

For the Stockholm deployment in account 374186049271, [the IAM policy pack](aws/iam/README.md) gives the scoped deployer and CloudFormation policies. When you use that pack, pass CloudFormationRoleArn with the role it creates.

Extract this package and open PowerShell in the folder containing package.json. Replace the account ID and frontend origin with your actual values. Omit FrontendOrigin for a first deployment with local frontend access only.

```powershell
npm test
.\scripts\deploy.ps1 -ExpectedAccount "123456789012" -FrontendOrigin "https://main.YOUR_APP.amplifyapp.com"
```

The script checks the AWS account, builds a Node.js Lambda ZIP, deploys the new stack, uploads code and prints outputs. With no configured frontend origin, the stack allows the documented localhost development origins. Re-run the same script with the same stack name and origin to update the API.

### Console path

1. Open **CloudFormation → Create stack → With new resources** and upload aws/production.json.
2. Use stack name **nourvia-prod**. Set FrontendOrigin to the exact HTTPS origin with no trailing slash. Acknowledge creation of the IAM role and wait for CREATE_COMPLETE.
3. From the extracted package run **npm run build:lambda**. In PowerShell create a ZIP of the build output so index.mjs is at the ZIP root.

   ```powershell
   Compress-Archive -Path ".\dist-lambda\*" -DestinationPath ".\nourvia-prod-lambda.zip" -Force
   ```

4. Open the Lambda function named in the stack’s Function output. Choose **Code → Upload from → .zip file** and upload the ZIP. Check that the runtime is Node.js 24 and the handler is index.handler.
5. Record the CloudFormation outputs Endpoint, PoolId, ClientId, Table, and Bucket. The SDK loads required clients from the Lambda runtime. For a pinned runtime SDK release, bundle the dependencies in your build pipeline.

The template adds a scoped Lambda runtime role for this table, bucket and log group, plus Amazon Location route calculation. The operator uses a separate provisioning role. Backend data, bucket and pool have retention policies. The template has no CloudFormation resource that writes application records.

[AWS CloudFormation console](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/cfn-console-create-stack.html) · [Lambda TypeScript deployment](https://docs.aws.amazon.com/lambda/latest/dg/lambda-typescript.html) · [API Gateway JWT authorizers](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html)

## 4. Onboard the first real admin

1. Open **Cognito → User pools** and use the pool in the PoolId output. Create the actual operator's named user. Complete the first sign-in and new-password challenge. Assign them to the admin group. Add other users to the correct role group only when their access is approved.
2. Run the onboarding script with the real operator organization ID and service-area ID your team chose. Only this scoped membership record and organization are created. Supply verified coordinates only when registering a physical pickup or delivery location.

```powershell
.\scripts\onboard.ps1 -Username "YOUR_COGNITO_USERNAME" -Role admin -Organization "YOUR_OPERATOR_ORG_ID" -Zone "YOUR_SERVICE_AREA_ID"
```

Use the same script to onboard kitchens, donors, shelters, volunteers and recovery partners. Add location coordinates with -LocationId, -Longitude and -Latitude where needed. Use -CapacityGrams and -AcceptedMaterials to register a recovery facility. The -Verified switch applies to a newly created organization. Use it only after the operator's verification. The helper never overwrites an existing membership or location. For route generation, both donor pickup and shelter destination must have usable coordinates.

The Cognito group and tenant membership are checked on every request. Sharing a workstation or putting an email address in a form does not grant access. The provisioning helper works with one active organization membership per user.

## 5. Connect the frontend and verify

Publish the public config.json with api set to Endpoint, pool set to PoolId, client set to ClientId, and region set to the deployment region. Use a real Cognito access token. Remove frontend role-switching and clock controls from the production connection. Do not bundle access keys or credentials.

Check that a request without a token returns 401. From your signed-in frontend session call GET /health using the access token. The existing API response includes a legacy seeded field, which is false. GET /operations should show empty collections for a new account. Test a real organization-scoped create flow with records your team is authorized to enter.

```powershell
curl.exe -i "https://YOUR_API_ID.execute-api.us-east-1.amazonaws.com/health"
aws logs tail "/aws/lambda/nourvia-prod-api" --since 10m
```

For app updates, run tests, deploy the same stack, verify anonymous 401 and signed-in reads and writes, then tag the tested commit. Keep the last working commit for rollback. Enable MFA and review backups, alarms, domain configuration, deployment permissions and data retention before public onboarding.

## Frontend integration and rollout limits

The production OpenAPI contract retains the 24 original routes and adds GET /batches/{id}/evidence. Use this authenticated endpoint for stored handling fields and a five-minute image URL. Upload with the exact content type and original file length. The browser sets Content-Length for a raw File upload. Read the S3 URL as signed, without app bearer credentials. The backend verifies upload metadata and captures the S3 version before referencing the image. Storage access and state transitions still need verification against real AWS.

The API uses current UTC time and live Amazon Location travel estimates. Set partner-approved cutoff and use-by times during review. Keep review restricted to authorized personnel. Forecasts require at least three comparable real meal-service records. There are no fabricated attendance defaults. Confirm the configured AWS region and actual routes before enabling live dispatch.

The current workspace lists return bounded recent records, authorization supports one active organization per user, and dispatch plans consider up to two stops. The admin can release expired pre-pickup reservations through cancellation. In-transit exceptions remain on custody hold for operator resolution. The package does not automate expired reservations, food safety decisions, OTP, or post-pickup custody transfers. Plan a supervised launch with a small number of partners, then expand after testing pagination, expiry operations and exception response.

## Rollout status

The source is an initial production-oriented backend. Use it in a controlled AWS environment before inviting real users. Live AWS service integration, IAM execution, and production load and recovery have to be verified in the actual account.
