# Deployment (owner-operated)

No production stack was modified during development. Coordinate with the
backend owner; back up the existing configuration and confirm the deployed
stack name, AWS account, region, frontend origin and execution role first.
Do not deploy under the wrong account or create duplicate stacks.

The current backend stack uses AWS CloudFormation, Cognito, DynamoDB,
private S3 and Location. Existing deploy script is extended with -NovaMode
(disabled by default), -NovaModelId, -NovaModelRegion and
-NovaFoundationResourceArns (comma-separated explicit allowed foundation
model ARNs). Bedrock Converse requires bedrock:InvokeModel; no broad
bedrock:* grant. The CloudFormation conditional statement allows the
selected inference-profile ARN and model ARNs only in Bedrock mode.
Default EU profile assumes the AWS commercial partition; model availability,
SCPs, permissions and quotas must be verified in the owner account.

Amazon Nova Lite documentation:
https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-nova-lite.html
Pricing: https://aws.amazon.com/bedrock/pricing/
The model name is configurable; for a different profile, supply the
correct profile ID, source region and destination foundation model ARNs.
Do not choose a US profile for an EU data policy without owner review.

```powershell
cd backend
.\scripts\deploy.ps1 -ExpectedAccount "<12-digit-account>" -Region eu-north-1 -Stack "<existing-stack-name>" -FrontendOrigin "https://<frontend-host>" -NovaMode bedrock
```
If your deployment uses a CloudFormation service role, pass the original
-CloudFormationRoleArn. Use -NovaMode mock for a real authenticated
backend using its data but no model inference. Use disabled to roll back
AI availability; manual routes are preserved. The template updates
Lambda timeout to 28s and HTTP API integration timeout to 29s.
Use normal deployment controls to validate the changeset.

Build frontend (apps/web): populate public/config.json from current
CloudFormation outputs, setting mode=api, region, apiUrl, userPoolId,
userPoolClientId and novaEnabled=true. Do not enter client secrets or user
credentials. npm.cmd ci; npm.cmd run build. Upload out/ using the existing
static-site host. Keep config.json un-cached; sign in with onboarded users.
API mode never silently substitutes demo records on failure.

After deployment verify /health, /docs, original workflow smoke, all six
roles, text and image with a consented sample, stale/duplicate proposals,
and CloudWatch logs. Roll back with -NovaMode disabled and frontend
novaEnabled=false if needed. AWS usage may incur charges; start with
small billable checks, monitor budgets and throttling.
