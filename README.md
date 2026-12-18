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
| Frontend | Next.js mobile-first web app with six role workspaces, operation maps and a local demo. Amplify Hosting is the proposed hosting target. |
| API | TypeScript on Node.js 24, packaged for AWS Lambda behind API Gateway HTTP API. The backend validates requests and responses against OpenAPI. |
| Identity | Amazon Cognito issues access tokens. Nourvia checks role, active organization membership, and service area. |
| Operational data | DynamoDB stores batches, reviews, shelter requests, plans, trips, allocations, receipts, recovery records, and workflow events. Conditional transactions protect reservations and receipts. |
| Evidence and routing | Amazon S3 stores evidence privately using presigned URLs. Amazon Location estimates travel time for proposed routes. |
| Releases | CloudFormation defines the backend infrastructure. PowerShell scripts deploy the API and register users and organization memberships. CloudWatch Logs captures API execution logs. |

The `nourvia-prod` stack in `eu-north-1` was smoke-tested for authentication and an empty admin operations view. The full donation-to-receipt workflow still needs a staging run with real S3 uploads, Amazon Location estimates, and separate user roles. Production starts with an empty ledger, and the staging walkthrough uses synthetic records.

## Forecasting and AI

The TypeScript API estimates attendance from up to 28 comparable recorded services in the same service slot. It requires at least three past services with actuals and returns a forecast range, an initial portion count, and a reserve.

The implementation plan also reports an offline benchmark using **420 simulated dinners**, with 63 held out for final testing. The median baseline had a mean absolute error of **19.54 portions** and the random forest had **8.21 portions**. Both underpredicted on **34 of 63** dinners. These figures describe the synthetic experiment. The deployed API uses the comparable-service percentile baseline.

NOVA adds opt-in Bedrock-assisted visual observations, forecast assistance, and validated operational proposals. The model does not approve food or invent route feasibility. Live Bedrock validation remains pending. The reviewer owns the approval decision, and the API enforces eligibility, deadlines, and quantities. Evaluate forecast changes with held-out dates, shortages, and excess portions before changing the deployed baseline.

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

## Phase 3 — NOVA operational AI

NOVA is integrated into the six existing workspaces and uses the existing
workflow engine and API. The landing page and manual workflows are unchanged.

### Run locally (Node.js 24)

```powershell
cd apps/web
npm.cmd ci
npm.cmd run dev
```

Open http://127.0.0.1:3000, select a demo role and open NOVA. The default
public configuration is mock mode; no AWS credentials are needed.
The demo uses the existing shared, fictional replay and does not visually
classify photos. Switch roles through the demo UI.

To run the backend test suite and a separate local mock API:

```powershell
cd backend
npm.cmd ci
npm.cmd test
npm.cmd run ai:local
```

The runner binds 127.0.0.1:8787, accepts only synthetic CLI identities, and never
connects to the deployed database. It is not the frontend's production API.
See [AI_SETUP](docs/ai/AI_SETUP.md) for example calls and opt-in Bedrock
connectivity checks.

Production requires the existing Cognito/organization setup, a configured
Bedrock model and a CloudFormation/Lambda update. It is disabled by default
on the backend; live AWS has not been deployed or verified with this archive.

- [Project audit](docs/ai/PROJECT_AUDIT.md)
- [Architecture](docs/ai/AI_ARCHITECTURE.md)
- [Setup](docs/ai/AI_SETUP.md)
- [API contract](docs/ai/AI_API_CONTRACT.md)
- [Evaluation](docs/ai/AI_EVALUATION.md)
- [Deployment](docs/ai/AI_DEPLOYMENT.md)
- [End-to-end demo](docs/ai/AI_DEMO_SCRIPT.md)
- [Limitations](docs/ai/AI_LIMITATIONS.md)
- [Future ML interface](docs/ai/ML_INTEGRATION_INTERFACE.md)
- [Changelog](CHANGELOG.md)

## Phase 4: trained predictive intelligence (synthetic demo)
No real kitchen data has been used to train the packaged model; production forecast remains recorded-history by default. The same backend forecast tool serves Kitchen and NOVA. See [ML setup](ml/README.md), [audit](docs/PROJECT_AUDIT.md), [evaluation](docs/ML_EVALUATION.md), [deployment](docs/ML_DEPLOYMENT.md), [demo](docs/ML_DEMO_SCRIPT.md).

Windows quick test from project root (Node 24, Python 3.11+):
```powershell
node ml/predict_demo.mjs 2026-02-01 200 clear
powershell -ExecutionPolicy Bypass -File ml/run_tests.ps1
powershell -ExecutionPolicy Bypass -File ml/run_browser_demo.ps1
```
The last command launches an isolated fictional in-memory browser/API fixture through Chrome/Edge, not an AWS account. Close browser to stop. For local CLI run ml/run_ml_demo.ps1. Train/reproduce separately: run ml/train_model.ps1; inspect ml/reports and explicitly sync via ml/sync_artifact.py. Dataset downloads via ml/download_data.ps1; see ML_DATASETS.md and manifest for limitations. Never overwrite existing production deployment with local fixture.
