# Nourvia

**Food demand forecasting, surplus redistribution and material recovery**

[Run locally](#run-locally) · [Architecture](#architecture) · [Forecasting](#forecasting) · [NOVA](#nova) · [Engineering guide](#engineering-guide) · [Still images](docs/readme/README.md)

![Fictional delivery replay. A kitchen releases 45 portions. Shelter B confirms 30 and shelter C confirms 15.](docs/readme/motion/journey.gif)

**When do 45 meals count as delivered?** At pickup, the count is zero. Shelter B confirms 30 portions. Shelter C confirms the remaining 15. If either shelter retries its receipt, the total stays at 45.

That sequence comes from the [replay test](apps/web/tests/replay.test.ts). The same test cancels the first volunteer’s trip, reassigns it and checks that the original volunteer can no longer collect the food.

## Before the van moves

![Batch review. Approved food can be reserved for delivery. Recovery-only material follows a separate collection and processing path.](docs/readme/motion/review.gif)

Every surplus batch starts on hold. A reviewer checks the donor, handling evidence, pickup details and deadlines. They can request more evidence, decline the batch, approve it for dispatch or direct eligible material to recovery.

An admin can preview a route before reserving portions against the current batch version. A volunteer accepts the assignment and confirms pickup. Each shelter signs for its own allocation. Recovery partners record **collected grams** and **processed grams** separately from delivered meals.

![Six role-specific workspaces and example actions](docs/readme/motion/roles.gif)

<details>
<summary>Explore the six workspaces and the Midnight Saffron interface</summary>

![Nourvia landing page from the supplied web project](apps/web/public/social.jpg)

The public story uses a procedural Three.js network and a fictional city map. The replay lets you switch roles and explore a dinner service without an AWS account.

| Workspace | Decisions and actions |
| --- | --- |
| Kitchen | Record actuals, forecast a service, submit surplus and inspect recommendations. |
| Donor | Document handling, upload evidence and respond to review requests. |
| Admin | Review eligibility, propose and reserve dispatches, coordinate recovery. |
| Volunteer | Set carrying capacity, accept offers, confirm pickup and report delays. |
| Shelter | Specify demand and receiving windows, track trips and confirm allocations. |
| Recovery | Accept compatible material and record measured collection and processing. |

</details>

## Architecture

![Exploded request stack. Next.js sends requests through API Gateway to Lambda. The workflow uses DynamoDB, private S3, Location, optional Bedrock and a scoped ML provider.](docs/readme/motion/stack.gif)

The browser calls a TypeScript API running on Node.js 24 Lambda. Cognito supplies access tokens. The backend checks the active membership, organization, role and service area before reading or changing records.

**DynamoDB conditional transactions** protect reservations and receipts. **Amazon Location** supplies travel estimates. **Private S3** stores evidence through presigned uploads. **CloudWatch** captures execution logs. The forecast provider runs inside Lambda.

<details>
<summary>Inspect the request flow and trust boundaries</summary>

```mermaid
flowchart TD
  UI["Next.js workspaces"] --> API["HTTP API Gateway"]
  API --> AU["Public auth routes in Lambda"]
  AU --> CO["Amazon Cognito"]
  CO -.->|JWT verification| API
  API -->|Protected routes| W["Lambda workflow and scope checks"]
  API -->|Protected AI routes| N["NOVA supervisor"]
  N -->|Scoped tools| W
  N -.->|Optional| B["Bedrock Converse"]
  W --> DB["DynamoDB ledger"]
  W --> S["Private S3"]
  UI -.->|Presigned PUT| S
  W --> R["Amazon Location"]
  W --> F["Forecast provider"]
  F --> H["Historical baseline"]
  F -.->|Fictional organization only| M["Portable ML model"]
```

[API contract](backend/openapi.json) · [Route guide](backend/docs/api-routes.md) · [Infrastructure template](backend/aws/production.json)

</details>

## Forecasting

**How many portions should a kitchen prepare for 200 dinner registrations?** The local demo uses five prior services. With clear weather the model estimates 160 portions, with a range of 143–177. The rain scenario gives 150, with a range of 133–167.

![Forecast comparison. Only the two endpoints are model runs. The interval moves from 143–177 to 133–167.](docs/readme/motion/weather.gif)

Both scenarios suggest **seven portions of reserve capacity**. The kitchen can prepare them if needed. The difference between forecasts illustrates model behavior and does not establish that rain caused attendance to change.

**Default operation** uses up to 28 comparable past services in the same slot and requires at least three with recorded actuals. The trained model runs only for an explicitly enabled fictional organization. Its JSON artifact is checksum-verified and runs in Node.js without a Python inference service.

### How the model performed

![Mean absolute error falls from 14.005 to 10.516 portions on 2,457 synthetic test records.](docs/readme/motion/error.gif)

On the synthetic holdout, Gradient Boosting reduced mean absolute error by **24.91%** against the attendance-median baseline. Real kitchen validation is still pending. This experiment measures prediction error, not food saved.

<details>
<summary>Inspect all six models, the dataset and the trade-offs</summary>

Eight simulated kitchens × 730 days × three daily services produced 17,520 records. The pipeline excluded 1,284 ambiguous observations where stockouts obscured demand. The remaining 16,236 labels use served portions plus reliably measured unmet demand. **Zero real kitchen records were used for training.**

Chronological splits kept training (11,299), validation (1,669), calibration (811) and final testing (2,457) separate. Inputs include registrations, service slot, calendar, weather, menu, events and earlier comparable attendance.

| Estimator | MAE in portions ↓ | WAPE ↓ |
| --- | ---: | ---: |
| Existing attendance median | 14.005 | 8.475% |
| Linear regression | 12.070 | 7.304% |
| Ridge | 12.055 | 7.295% |
| Random Forest | 11.611 | 7.026% |
| Extra Trees | 12.466 | 7.543% |
| **Gradient Boosting** | **10.516** | **6.364%** |
| Histogram Gradient Boosting | 10.186 | 6.164% |

Histogram Gradient Boosting scored slightly better. The team selected Gradient Boosting because its portable export could be validated in the existing runtime. The nominal 80% interval covered 81.24% of held-out simulated outcomes and 76.76% under a simulated distribution shift.

![Synthetic evaluation from the training pipeline](ml/reports/synthetic_evaluation.png)

[Provenance](docs/ML_DATASETS.md) · [Training](docs/ML_TRAINING.md) · [Evaluation](docs/ML_EVALUATION.md) · [Model card](docs/ML_MODEL_CARD.md) · [Retraining](docs/ML_RETRAINING.md)

</details>

## NOVA

![Illustrative NOVA exchange. Preparing 190 portions is 30 above the clear-weather estimate and 13 above its upper bound. The saved plan stays unchanged.](docs/readme/motion/nova.gif)

NOVA retrieves the kitchen’s saved forecast, explains its inputs and compares hypothetical quantities. It can compare a forecast with recorded actuals or calculate ingredients when the kitchen supplies measured recipe quantities.

For actions, NOVA prepares an expiring proposal. The owner reviews and confirms it. The backend rechecks permissions, versions and state before committing a change. **Food approval stays with a human reviewer.** A photo alone cannot establish handling conditions or food safety.

The local browser fixture uses the actual backend forecast handler and trained artifact with a mock language-model provider. The optional Amazon Nova Lite integration uses Bedrock Converse. Live Bedrock inference and the full cloud workflow still require owner verification.

[Tool architecture](docs/ai/AI_ARCHITECTURE.md) · [AI routes](docs/ai/AI_API_CONTRACT.md) · [Forecast integration](docs/ML_NOVA_INTEGRATION.md)

## Run locally

Use Node.js 24 LTS. From the repository root, start the fictional web replay.

```powershell
Set-Location apps/web
npm.cmd ci
npm.cmd run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000), launch the demo and choose a role. The supplied mock configuration needs no AWS credentials. Use `npm` on macOS or Linux.

For the packaged model, run this from the repository root.

```powershell
node ml/predict_demo.mjs 2026-02-01 200 clear
node ml/predict_demo.mjs 2026-02-01 200 rain
```

## Engineering guide

The [recorded regression run](ml/reports/REGRESSION_VERIFICATION.md) reports **197 passing tests** across the backend (122), frontend (68) and Python ML suite (7). Browser checks and packaging are documented separately.

<details>
<summary>Local NOVA API and PowerShell example</summary>

In a separate terminal, run these commands from the repository root.

```powershell
cd backend
npm.cmd ci
npm.cmd test
npm.cmd run build:lambda
npm.cmd run ai:local
```

The mock API binds `127.0.0.1:8787`, accepts fictional CLI identities and does not connect to the deployed database.

```powershell
$headers = @{
  "X-Demo-Role" = "kitchen"
  "Idempotency-Key" = [guid]::NewGuid().ToString()
}
$body = @{
  message = "Forecast 200 registrations"
  draft = @{
    serviceDate = "2026-02-01"
    slot = "dinner"
    registered = 200
    menu = @("rice", "dal")
  }
} | ConvertTo-Json -Depth 8
Invoke-RestMethod -Uri "http://127.0.0.1:8787/ai/chat" -Method POST -ContentType "application/json" -Headers $headers -Body $body
```

The local identity header is **not** production authentication. See [AI_SETUP](docs/ai/AI_SETUP.md).

</details>

<details>
<summary>Build and run the isolated browser demo</summary>

Run from the repository root.

```powershell
node ml/predict_demo.mjs 2026-02-01 200 clear
powershell -ExecutionPolicy Bypass -File ml/run_tests.ps1
powershell -ExecutionPolicy Bypass -File ml/run_browser_demo.ps1
```

The browser script requires the static export and dependencies built by `run_tests.ps1`. It runs the real backend handler and artifact against an isolated fictional fixture. If Chrome/Edge is not discovered, set `$env:CHROME` to its executable path. Close the browser to exit. No AWS credentials are used.

</details>

<details>
<summary>Reproduce training and run Python tests</summary>

Run from the repository root in an isolated Python environment.

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r ml/requirements-training.txt
.\.venv\Scripts\python.exe ml/train.py --seed 42 --days 730 --kitchens 8
.\.venv\Scripts\python.exe -m unittest discover -s ml -p test_ml.py
```

Review the metrics and artifact checksum before explicitly syncing to the backend with `python ml/sync_artifact.py` in the same environment. `ml/retrain.py` supports separate challenger training with authorized canonical service records; do not commit private data. See [ML setup](ml/README.md), [training](docs/ML_TRAINING.md) and [retraining](docs/ML_RETRAINING.md).

</details>

<details>
<summary>Partner registration, sign-in and API routes</summary>

- `/partner-access/` provides API sign-in; `/register/` supports partner registration and six-digit email confirmation. Public registration excludes admin (operator-provisioned). Temporary-password changes and configured software MFA use the challenge endpoint.
- Protected requests use the **Cognito access token**, not an ID token. Membership, group/role, organization, service area and resource state are checked by the server. Active token stays in browser memory; hard reload requires sign-in.
- Protected writes use JSON and required `Idempotency-Key`. For an uncertain retry, reuse the same key, URL and serialized body. On version conflict reload current state.
- Public auth routes do not require a bearer token or idempotency key in the supplied contract.
- Evidence uses a presigned raw PUT to private S3; the Nourvia bearer token is never sent to S3. API failures never silently fall back to fictional records.

Selected routes:

| Area | Method / path |
| --- | --- |
| Public identity | `POST /auth/register`, `POST /auth/register/confirm`, `POST /auth/login`, `POST /auth/challenge` |
| Health / dashboard | `GET /health`, `GET /operations`, `GET /impact` |
| Service / prediction | `GET /services`, `POST /services`, `POST /forecasts` |
| Donation / review | `GET /batches`, `POST /batches`, `POST /uploads`, `POST /batches/{id}/evidence`, `POST /batches/{id}/reviews` |
| Demand / dispatch | `POST /requests`, `PATCH /requests/{id}`, `POST /plans`, `POST /reservations` |
| Volunteer / receipt | `PUT /volunteers/me/availability`, `GET /trips/{id}`, `POST /trips/{id}/{action}`, `POST /receipts` |
| Recovery | `POST /recovery`, `GET /recovery/{id}`, `POST /recovery/{id}/{action}` |
| NOVA | `POST /ai/chat`, `POST /ai/screen`, `POST /ai/proposals/{id}/confirm` |

See the canonical [OpenAPI contract](backend/openapi.json) and [API routes](backend/docs/api-routes.md) for permitted roles, schemas, status codes and action values. Backend errors include `code`, `message` and `requestId`.

</details>

<details>
<summary>AWS deployment and rollback</summary>

The backend owner manages the existing CloudFormation stack, IAM permissions and frontend hosting. Consult [AWS setup](backend/AWS-SETUP.md), [AI deployment](docs/ai/AI_DEPLOYMENT.md) and [ML deployment](docs/ML_DEPLOYMENT.md) before changing live resources. The active template is [backend/aws/production.json](backend/aws/production.json).

1. Verify the AWS account, stack, region, execution role, frontend origin, permissions and budget; review the changeset. Do not create duplicate production stacks.
2. Package and deploy through the maintained deployment script. NOVA is disabled by default; `-NovaMode mock` enables deterministic tools and `-NovaMode bedrock` enables configured optional Bedrock calls. Verify model/profile access and IAM.
3. Configure the web app using `apps/web/config.example.json` with `mode: "api"`, API URL from the stack's **Endpoint** output (without `/docs`) and `novaEnabled: true` only when enabled on the backend. Keep credentials out of public config. Build and release `out/` with correct CORS and non-stale config.
4. The cloud uses the recorded-history forecast by default. Only for a dedicated, explicitly approved fictional sandbox kitchen set both `NOURVIA_ML_DEMO=true` and `NOURVIA_ML_DEMO_ORG=<exact-fictional-org-id>`. The current template does not set these flags; preserve them through a reviewed sandbox update only. Never enable the synthetic model for real partners.
5. Verify authenticated health, six roles, email confirmation/challenges, S3 uploads, review, allocation, pickup, receipt, recovery and duplicate/stale actions. Verify live Bedrock with authorized examples, monitor CloudWatch and cost. Roll back by disabling optional NOVA/ML modes or reverting the reviewed release.

**Cloud status:** Earlier project documentation recorded an authentication and empty admin view smoke test of `nourvia-prod` in `eu-north-1`. This archive does not establish that the latest ML/NOVA code has been deployed or that the entire live workflow passed.

</details>

Windows browser checks require Python 3.11+, PowerShell and Chrome or Edge. The build script runs the Node suites. Run the Python tests separately.

[Web integration](docs/frontend/FRONTEND_INTEGRATION.md) · [Backend](backend/README.md) · [ML setup](ml/README.md) · [Release notes](CHANGELOG.md)
