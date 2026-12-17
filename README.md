# Nourvia

**AI-powered food recovery ecosystem**

Nourvia helps kitchens decide how many portions to prepare, connects approved surplus meals with shelters that still need them, and tracks material collected and processed by recovery partners. Its first use case is a single service area where kitchens, donors, shelters, volunteers, and a recovery facility coordinate one dinner service.

## How it works

1. **Forecast kitchen demand.** A kitchen uses comparable meal services to estimate an initial portion count and a reserve. It records actual servings and unmet demand after service so future estimates use observed demand.
2. **Submit and review surplus.** A kitchen or external donor records the batch, handling evidence, and pickup location. An authorized reviewer decides whether the batch can enter dispatch, needs more evidence, should go to recovery, or should be declined.
3. **Match open shelter requests.** Shelters record portions needed, dietary requirements, and receiving windows. A dispatcher proposes a route and reserves portions against eligible requests. A single batch can supply more than one shelter.
4. **Pick up and confirm delivery.** An available volunteer claims the trip and confirms pickup. Each shelter confirms its own allocation. Nourvia counts meals from confirmed receipts and uses conditional writes and idempotency keys to protect totals when requests race or are retried.
5. **Track material recovery.** An eligible recovery partner accepts compatible material, records measured collection weight, and records processing separately. The impact view reports delivered meals, collected grams, and processed grams as separate totals.

```mermaid
flowchart TD
    A[Kitchen records meal service] --> B[Forecast portions and reserve]
    A --> C[Submit surplus batch]
    D[External donor] --> C
    C --> E[Review handling evidence]
    E -->|Approved| F[Match and reserve shelter demand]
    E -->|More evidence needed| C
    E -->|Recovery only| H[Confirm collection and processing]
    E -->|Declined| J[Record decision]
    F --> G[Volunteer picks up and shelter confirms delivery]
```

## Workspaces

| Role | What the role does |
| --- | --- |
| Kitchen | Record service inputs and actuals, forecast portions, and submit kitchen surplus |
| Donor | Register an external batch, upload evidence, and follow review decisions |
| Shelter | Post or update a request, view assigned trips, and confirm delivery |
| Volunteer | Set availability and capacity, respond to trip offers, and record pickup or delays |
| Admin | Review batches, propose and reserve routes, and coordinate recovery |
| Recovery partner | Accept compatible material and record collection and processing weights |

## Architecture and implementation status

| Component | Implementation |
| --- | --- |
| Frontend | The plan calls for a mobile-first web app with role-based workspaces and an operations map. Amplify Hosting is the proposed hosting target. |
| API | TypeScript on Node.js 24, packaged for AWS Lambda behind API Gateway HTTP API. The backend validates requests and responses against OpenAPI. |
| Identity | Amazon Cognito issues access tokens. Nourvia checks role, active organization membership, and service area. |
| Operational data | DynamoDB stores batches, reviews, shelter requests, plans, trips, allocations, receipts, recovery records, and workflow events. Conditional transactions protect reservations and receipts. |
| Evidence and routing | Amazon S3 stores evidence privately using presigned URLs. Amazon Location estimates travel time for proposed routes. |
| Releases | CloudFormation defines the backend infrastructure. PowerShell scripts deploy the API and register users and organization memberships. CloudWatch Logs captures API execution logs. |

The `nourvia-prod` stack in `eu-north-1` was smoke-tested for authentication and an empty admin operations view. The full donation-to-receipt workflow still needs a staging run with real S3 uploads, Amazon Location estimates, and separate user roles. Production starts with an empty ledger, and the staging walkthrough uses synthetic records.

## Forecasting and AI

The TypeScript API estimates attendance from up to 28 comparable recorded services in the same service slot. It requires at least three past services with actuals and returns a forecast range, an initial portion count, and a reserve.

The implementation plan also reports an offline benchmark using **420 simulated dinners**, with 63 held out for final testing. The median baseline had a mean absolute error of **19.54 portions** and the random forest had **8.21 portions**. Both underpredicted on **34 of 63** dinners. These figures describe the synthetic experiment. The deployed API uses the comparable-service percentile baseline.

The roadmap includes Bedrock-assisted photo descriptions for human reviewers and optional Strands orchestration for route proposals. The reviewer owns the approval decision, and the API enforces eligibility, deadlines, and quantities. Evaluate forecast changes with held-out dates, shortages, and excess portions before changing the deployed baseline.

## Project structure

| Path | Purpose |
| --- | --- |
| `apps/web/` | Web frontend and role-based workspaces |
| `backend/` | TypeScript API, workflow logic, tests, and the OpenAPI contract |
| `infra/` | Shared infrastructure and deployment assets |
| `ml/` | Synthetic demand data, forecast experiments, and evaluation scripts |
| `fixtures/` | Synthetic data for local development and staging demos |
| `docs/` | Blueprint, implementation plan, UML diagrams, and team guides |

In the production backend package, start with `backend/AWS-SETUP.md` for deployment and onboarding. The active backend CloudFormation template is `backend/aws/production.json` and the API contract is `backend/openapi.json`.

## Run the backend checks

Install **Node.js 24 LTS**. Use AWS CLI v2 and PowerShell when deploying to AWS. Run these commands from the repository root with the TypeScript backend under `backend/`.

```powershell
Set-Location backend
npm.cmd install
npm.cmd test
npm.cmd run build:lambda
```

The test suite uses local service doubles. The build writes the Lambda entry point and compiled modules to `dist-lambda/`. For an AWS release, use the deployment script to bundle runtime dependencies and update the stack and Lambda together.

## Connect a frontend

Use the CloudFormation outputs from the same backend stack.

| Frontend config key | Value |
| --- | --- |
| `api` | CloudFormation `Endpoint` |
| `pool` | CloudFormation `PoolId` |
| `client` | CloudFormation `ClientId` |
| `region` | AWS region for the deployment |

1. Set the stack’s `FrontendOrigin` to the frontend’s exact HTTPS origin so browser API requests and direct evidence uploads can use CORS.
2. Onboard each user with the correct Cognito group and Nourvia organization membership. Use the same case-sensitive service-area ID for partners operating together.
3. Send the Cognito access token as `Authorization: Bearer <token>` on application routes. On writes, send an `Idempotency-Key` and reuse the same key, URL, and body when retrying.
4. Open `<backend_url>/docs` after deploying the docs route. It lists all 25 operations with allowed roles, parameters, and schemas. Use `backend/openapi.json` as the contract for frontend integration.

## Staging walkthrough

1. Record comparable kitchen services and show the suggested initial portions and reserve.
2. Submit a fictional **45-meal** donation with evidence. Show that a held batch cannot be dispatched, then approve the completed record.
3. Skip a shelter whose demand is filled and allocate **30 meals** and **15 meals** to two open requests. Cancel the first volunteer’s claim before pickup and exercise the replacement flow while the route remains feasible.
4. Confirm delivery at each shelter. Replay a receipt and verify the total stays at **45**. Check that a failed second stop preserves the first receipt.
5. Send a separate recovery-only batch to a compatible facility and verify that collection and processing update their own weight totals.

Before partner rollout, verify live routing, private S3 uploads, organization isolation, expiry handling, and the process for resolving custody holds. The implementation plan also covers scheduled deadline checks, notifications, and the operations map.

## Project references

| Document | What it covers |
| --- | --- |
| `Nourvia-Blueprint-v2.1.pdf` | Product vision, pilot scope, review decisions, the 45-meal scenario, and UML activity diagrams |
| `Nourvia-Implementation-Plan.pdf` | Delivery schedule, data model, AWS setup, AI experiments, and acceptance tests |
| `Nourvia-Database-Schema.md` | Planned record shapes, access patterns, and transaction invariants. Use the current backend template and OpenAPI contract when integrating. |
