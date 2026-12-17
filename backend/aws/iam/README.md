# IAM setup for Nourvia in Stockholm

This policy pack targets account 374186049271, region eu-north-1, and stack nourvia-prod. It separates the CLI deployer, the CloudFormation service role, and the optional user onboarding operator. It does not provision users or resources by itself. A named IAM administrator needs to apply it.

## 1. Create the CloudFormation execution role

In the IAM Console, choose **Roles → Create role → Custom trust policy**. Paste **02-cloudformation-trust.json** and name the role **NourviaProdCloudFormation** without an IAM path. Open the role, choose **Add permissions → Create inline policy → JSON**, and paste **03-cloudformation-execution.json**. Save the policy.

The trust statement allows CloudFormation to assume the role. The execution policy lets the service create and update the resources in the Nourvia template. API Gateway and Cognito generate their IDs during provisioning, so their permissions cover the relevant resource families in Stockholm. The Lambda, table, bucket, log group, and runtime role use the stack's name or name prefix.

[AWS CloudFormation service roles](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-iam-servicerole.html)

## 2. Add the CLI deployer's policy

Attach **01-deployer.json** as an inline permissions policy to the named deployment identity you use for this sandbox. If it is an IAM user, open **IAM → Users → dead10cc → Permissions → Add permissions → Create inline policy → JSON**. For IAM Identity Center, use the corresponding permission set or approved deployment role.

This policy grants template validation, the stack's change-set operations and reads, the ability to pass only the Nourvia CloudFormation role to CloudFormation, code updates for the one Lambda function, and read access to its logs. Give it to a trusted deployer. Updating Lambda code can exercise that function's runtime permissions. A CloudFormation service role stays associated with the stack after it is assigned.

[AWS CloudFormation authorization actions](https://docs.aws.amazon.com/service-authorization/latest/reference/list_cloudformation.html)

### Optional IAM administrator CLI setup

An administrator can run these commands from the extracted production folder instead of clicking through the console. Use the administrator's already authorized profile. Run role creation one time.

```powershell
aws iam create-role --role-name NourviaProdCloudFormation `
  --assume-role-policy-document file://aws/iam/02-cloudformation-trust.json

aws iam put-role-policy --role-name NourviaProdCloudFormation `
  --policy-name NourviaProdProvision --policy-document file://aws/iam/03-cloudformation-execution.json

aws iam put-user-policy --user-name dead10cc `
  --policy-name NourviaProdDeploy --policy-document file://aws/iam/01-deployer.json
```

Use a role or permission set instead of the last command if your team deploys through federation. AWS permissions boundaries, service control policies, and explicit denials from the organization still apply.

## 3. Run deployment with the role

Use the **updated** production package. It accepts CloudFormationRoleArn and sends it to CloudFormation. If Windows requires the temporary invocation method, use that process only after reviewing the script.

```powershell
$account = (aws sts get-caller-identity --query Account --output text).Trim()
$region = "eu-north-1"
$role = "arn:aws:iam::${account}:role/NourviaProdCloudFormation"

.\scripts\deploy.ps1 -ExpectedAccount $account -Region $region -CloudFormationRoleArn $role
```

Include your previously chosen FrontendOrigin on future releases if applicable. Use the same stack name and service role. If you need the direct CLI path, add `--role-arn $role` to `aws cloudformation deploy`.

Check stack access before deploying.

```powershell
aws cloudformation describe-stacks --region eu-north-1 --stack-name nourvia-prod
```

If this is the first deployment and AWS reports that the stack does not exist, the call has reached the intended authorization path. If it reports AccessDenied, verify the active identity and policy attachment.

## 4. Add onboarding access after the stack exists

Onboarding is a separate job. Replace **REPLACE_WITH_POOL_ID** and **REPLACE_WITH_TABLE_NAME** in **04-onboarding.json** with the exact values from the stack outputs. Attach it to the identity responsible for creating approved users and memberships. This role can manage users in that Cognito pool and write the specified membership, organization, and location prefixes in that table.

The production template creates Nourvia's Lambda runtime role automatically. It contains the handler's DynamoDB, S3, Amazon Location, and logging permissions. The CLI deployer does not need that runtime policy attached to their user.

[AWS DynamoDB transaction permissions](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis-iam.html)

## Verify in AWS

The policies were built against the current template and checked locally for their IAM structure and scope. They have not been exercised in your AWS account. For a live provisioning error, inspect **CloudFormation → nourvia-prod → Events** and record the first failed resource and denied API action. A denial naming the CLI user indicates a deployment permission issue. A denial naming NourviaProdCloudFormation indicates a provisioning-role permission or an organization boundary issue.
