![Nourvia. Waste less food. Feed more people. A rotating globe connects planning, review, routing and receipt.](docs/readme/motion/world.gif)

# Nourvia

**A kitchen needs to know how much to cook. A shelter needs to know what will arrive, and when.** Nourvia helps both teams make those decisions while there is still time to act.

[![Demo video](https://img.shields.io/badge/demo-video-ff0000?logo=youtube&logoColor=white)](https://youtu.be/)
[![Live web app](https://img.shields.io/badge/live-web%20app-0b7a6f)](https://nourvia-web.amplify.app/)
[![Android APK](https://img.shields.io/badge/Android-APK-3ddc84?logo=android&logoColor=white)](https://github.com/0xnu11byte/Nourvia/releases/tag/v0.2.0)
[![Licence: AGPL-3.0](https://img.shields.io/badge/licence-AGPL--3.0-blue)](https://github.com/0xnu11byte/Nourvia/blob/main/LICENSE)
[![Built on AWS](https://img.shields.io/badge/built%20on-AWS-ff9900?logo=amazonwebservices&logoColor=white)](https://github.com/0xnu11byte/Nourvia/tree/main#architecture)

## Where food goes to waste

![Global food waste in 2022 totalled an estimated 1.05 billion tonnes. Households accounted for 60%, food service 28% and retail 12%.](docs/readme/motion/share.gif)

**Nearly one fifth of the food available to consumers went to waste.** The [2026 UN Sustainable Development Goals Report](https://unstats.un.org/sdgs/report/2026/goal-12/) uses **2022** as the reference year for that global estimate. The total includes inedible parts. [UNEP’s March 2026 update](https://www.unep.org/en/news-and-stories/press-release/food-waste-focus-world-marks-international-day-zero-waste) puts food service at **28%** of the total.

![The 2026 global food security report estimates that 645 million people, 7.8% of the population, faced hunger in 2025.](docs/readme/motion/hunger.gif)

In **2025**, an estimated **645 million people** faced hunger worldwide, according to [FAO and partners, The State of Food Security and Nutrition in the World 2026](https://www.fao.org/newsroom/detail/sofi-2026--hunger-not-inevitable--fao-says-as-global-hunger-report-shows-progress/).

Only some surplus can be shared. A shelter may be full. A temperature record may be missing. A driver may cancel ten minutes before pickup. **Which meals can still reach someone?** Follow two fictional services through Nourvia.

## Before dinner

A campus kitchen has **200 registrations**. The lead cook has to decide whether to start all 200 portions now.

![A grid of 200 places shows 160 portions in the first batch, capacity for seven extra portions and 33 places outside the plan.](docs/readme/motion/portions.gif)

The kitchen has five comparable dinners on record. In the clear-weather simulation, the model estimates **160 portions**, with a range of **143–177**. Staff can keep ingredients ready for seven more. The difference between registrations and the first batch is **not a measured saving**. After service, staff record what was cooked, served, left over and requested but unavailable.

### NOVA

> **Kitchen lead** — What if I prepare 190 portions?

![NOVA retrieves the saved forecast and compares 190 with the estimate of 160 and upper bound of 177.](docs/readme/motion/nova.gif)

That would put the kitchen **30 above the estimate** and **13 above the upper end of the range**. The comparison leaves the saved plan unchanged. A follow-up about donations can use a separate batch without losing the forecast.

NOVA can show past dinners, explain a stored forecast and answer common food-waste questions in English or Hinglish. For example, try *“Kitchen mein food waste kaise kam karein?”* The backend handles known questions and calculations directly. With Amazon Bedrock enabled, Amazon Nova Lite can interpret other requests. A proposed change expires unless the user confirms it in time.

## After service

Across town, a **different caterer** has 45 packed meals. The reviewer sees the packaging in a photo but cannot find a temperature record. The batch stays on hold.

![A batch starts on hold. Human review determines whether meals can proceed to reservation and receipt or material can follow a separate recovery process.](docs/readme/motion/review.gif)

The donor supplies the missing evidence. The reviewer checks handling, donor verification, pickup details and deadlines. Only after approval can the dispatcher reserve portions. A photo alone cannot establish food safety.

Shelter A has no open demand. Shelter B can accept **30** meals and Shelter C can take **15**. The dispatcher reserves both allocations.

## The driver cancels

![At 20:03 a driver is assigned. The driver cancels at 20:08. A replacement collects at 20:15. Receipts arrive at 20:27 and 20:43.](docs/readme/motion/window.gif)

The first driver’s pickup permission ends with the cancellation. A replacement can still reach both shelters in time. At pickup the van holds **45 meals**. The dashboard shows **zero delivered**.

![A van travels from the kitchen to Shelter B and then Shelter C. The delivered total moves from zero to 30 to 45 as receipts arrive.](docs/readme/motion/journey.gif)

**20:27** — Shelter B confirms 30. The remaining 15 are in transit.<br>
**20:43** — Shelter C confirms 15. The total reaches 45. A repeated receipt cannot raise it to 60.

The [replay test](apps/web/tests/replay.test.ts) exercises cancellation, reassignment, receipts and a delay after the first stop. Recovery partners separately weigh material collected and processed. Neither weight increases the meal count.

<details>
<summary><strong>Follow the six people behind the handoffs</strong></summary>

![Six role-specific workspaces from kitchen planning to material processing.](docs/readme/motion/roles.gif)

| Workspace | Decision |
| --- | --- |
| Kitchen | How many portions should we start, and what actually happened? |
| Donor | Which surplus batch can we document before pickup closes? |
| Admin | Is the evidence sufficient, and is the proposed route feasible? |
| Volunteer | Can I carry the load and meet the receiving windows? |
| Shelter | How many meals do we still need, and how many arrived? |
| Recovery | What weight did we collect, and how much did we process? |

</details>

## Model evidence

**What changes if the forecast calls for rain?** Keep the menu, date, registrations and service history fixed.

![The five-service browser fixture estimates 160 portions in clear weather and 150 in rain. The respective ranges are 143–177 and 133–167.](docs/readme/motion/weather.gif)

The browser fixture estimates **150** in rain, ten fewer than in clear weather. Both scenarios keep seven portions of reserve capacity. This is a model comparison. It cannot establish what caused attendance to change.

![On 2,457 synthetic test services, mean absolute error was 14.005 portions for the attendance median and 10.516 for Gradient Boosting.](docs/readme/motion/error.gif)

**How to read the result.** On the synthetic holdout, the exported model missed demand by about **10.5 portions per service** on average, compared with **14.0** for the attendance median. That is a **24.91% reduction in mean absolute error**. No real kitchen data was used to train the model or establish a waste reduction claim.

| Forecast path | When it runs |
| --- | --- |
| Recorded attendance | Default. Requires at least three earlier comparable services with actuals in the same meal slot. |
| Gradient Boosting | Explicitly enabled fictional kitchen. Node loads a checksum-verified JSON artifact. The historical fallback remains available. |

<details>
<summary><strong>Inspect the experiment, alternatives and uncertainty</strong></summary>

Eight simulated kitchens over 730 days produced 17,520 service records. Excluding 1,284 observations where stockouts obscured demand left **16,236 labels**. Demand combines portions served with recorded unmet requests. The chronological split used 11,299 training, 1,669 validation, 811 calibration and 2,457 test examples.

| Estimator | MAE in portions ↓ | WAPE ↓ |
| --- | ---: | ---: |
| Attendance median | 14.005 | 8.475% |
| Linear regression | 12.070 | 7.304% |
| Ridge | 12.055 | 7.295% |
| Random Forest | 11.611 | 7.026% |
| Extra Trees | 12.466 | 7.543% |
| **Gradient Boosting · exported** | **10.516** | **6.364%** |
| Histogram Gradient Boosting | 10.186 | 6.164% |

The team selected the lowest validation error among candidates that could be exported to the Node runtime. Histogram Gradient Boosting scored better on the test set but remained a challenger. The nominal 80% interval covered **81.24%** of held-out simulations and **76.76%** in the unseen-kitchen shift test.

[Dataset provenance](docs/ML_DATASETS.md) · [Training metadata](ml/reports/training_metadata.json) · [All scores](ml/reports/model_comparison.csv) · [Interval evaluation](ml/reports/interval_evaluation.json) · [Predictions](ml/reports/test_predictions.csv) · [Evaluation plots](ml/reports/synthetic_evaluation.png) · [Model card](docs/ML_MODEL_CARD.md)

</details>

## Architecture

![An animated stack traces a browser request through API Gateway and Lambda to DynamoDB. The workflow also uses S3, Location, an optional Bedrock provider and a forecast provider.](docs/readme/motion/stack.gif)

**Next.js and Three.js** present the public story and role workspaces. The TypeScript backend runs on **AWS Lambda** behind API Gateway. It checks the Cognito access token, active membership, role, organization and service area. The workflow rechecks permissions and record versions when a proposal is confirmed.

| Boundary | What it protects |
| --- | --- |
| DynamoDB conditional transactions | Concurrent reservations, receipt retries and stale actions |
| Private S3 uploads | Short-lived evidence transfers, separate from API bearer credentials |
| Amazon Location | Travel estimates for dispatch feasibility |
| NOVA and Bedrock Converse | Optional interpretation and photo observations under backend controls |
| Forecast provider | Recorded-history forecasts and a separate synthetic ML demonstration |

[API contract](backend/openapi.json) · [Routes](backend/docs/api-routes.md) · [NOVA design](docs/ai/AI_ARCHITECTURE.md) · [ML integration](docs/ML_NOVA_INTEGRATION.md) · [Infrastructure](backend/aws/production.json)

## Run locally

Use Node.js 24 and npm. Start from the repository root with the web configuration in mock mode.

```sh
cd apps/web
npm ci
npm run dev
```

Open [the local website](http://127.0.0.1:3000), select **Launch Interactive Demo** and choose a role. Use **How it works** to explore portion planning, evidence and shelter allocation. The public walkthrough uses illustrative numbers. For the trained model, run the separate fixture below.

<details>
<summary><strong>Run the trained model and the browser replay</strong></summary>

From the repository root, try the packaged model without retraining.

```sh
node ml/predict_demo.mjs 2026-02-01 200 clear
node ml/predict_demo.mjs 2026-02-01 200 rain
```

The CLI fixture has **three** past dinners. It returns 160 for clear weather and 151 for rain. The **five**-dinner browser fixture used in the story returns 160 and 150.

On Windows, install Python 3.11+ and Chrome or Edge. The first script installs dependencies, tests the Node projects and builds the static site. The second opens the fictional kitchen.

```powershell
powershell -ExecutionPolicy Bypass -File ml/run_tests.ps1
powershell -ExecutionPolicy Bypass -File ml/run_browser_demo.ps1
```

Open NOVA and try **Show my past dinner services**, **Explain this forecast** and **What if I prepare 190 portions?** Close the browser to end the session.

</details>

<details>
<summary><strong>Test NOVA with local records or opt into Bedrock</strong></summary>

With backend dependencies installed, start the local API from the root.

```sh
cd backend
npm run ai:local
```

In a second terminal, from the repository root, run the following check. Enter `YES` to confirm the fictional forecast.

```sh
cd backend
node scripts/check-local-nova.mjs
```

The runner binds to loopback and uses in-memory fictional identities. Its demo headers belong only to this fixture.

For an optional live test, set an authorized AWS profile in the PowerShell session and run from the repository root after building the browser fixture. Manual model questions can incur charges. Use fictional data.

```powershell
$env:AWS_PROFILE = "your-test-profile"
$env:AWS_REGION = "eu-north-1"
$env:NOURVIA_BEDROCK_MODEL_ID = "eu.amazon.nova-lite-v1:0"
powershell -ExecutionPolicy Bypass -File ml/run_browser_demo.ps1 -Bedrock
```

Live Nova Lite inference was exercised locally with a test account. Production access depends on the deployed backend’s AWS account and execution role. Hosting the web export does not transfer model permissions.

[Setup](docs/ai/AI_SETUP.md) · [API examples](docs/ai/AI_API_CONTRACT.md) · [Deployment](docs/ai/AI_DEPLOYMENT.md)

</details>

## Engineering guide

The Android client includes a native API bridge and an interactive demo. Use the Android build guide in the checkout for device setup. The commands above run the web client.

<details>
<summary><strong>Test and reproduce the model</strong></summary>

Use Python 3.11+ in an isolated environment. Run training in a clean checkout because it regenerates artifacts and reports.

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r ml/requirements-training.txt
.\.venv\Scripts\python.exe ml/train.py --seed 42 --days 730 --kitchens 8
.\.venv\Scripts\python.exe -m unittest discover -s ml -p test_ml.py
```

Review metrics and the SHA-256 digest before syncing the exported model to the backend. Preserve both model files byte for byte across operating systems. Keep authorized private training data out of version control.

[Training](docs/ML_TRAINING.md) · [Retraining](docs/ML_RETRAINING.md) · [Test record](ml/reports/REGRESSION_VERIFICATION.md) · [Browser fixture](apps/web/tests/ml-browser.mjs)

</details>

<details>
<summary><strong>Partner access and API conventions</strong></summary>

Partners register at `/register/`, confirm a six-digit email code and sign in at `/partner-access/`. Administrators are provisioned separately. The challenge route handles temporary passwords and configured software MFA.

- Send the Cognito access token as a bearer token on protected routes, including `GET /health`.
- Send JSON and an idempotency key where required. For an uncertain retry, keep the key, URL and body identical. On a version conflict, reload the record.
- Upload raw evidence to the presigned S3 URL with the matching content type. Keep the API bearer token out of the storage request.
- Use the assigned service area. API errors include a request ID when available.

| Purpose | Routes |
| --- | --- |
| Identity | `POST /auth/register`, `/auth/register/confirm`, `/auth/login`, `/auth/challenge` |
| Kitchen | `GET /services`, `POST /services`, `POST /forecasts` |
| Dispatch | `POST /plans`, `POST /reservations`, `POST /trips/{id}/{action}` |
| Confirmation | `POST /receipts`, `GET /impact` |
| Assistant | `POST /ai/chat`, `POST /ai/screen`, `POST /ai/proposals/{id}/confirm` |

The [OpenAPI document](backend/openapi.json) defines all request schemas and role restrictions.

</details>

<details>
<summary><strong>Configure an API deployment</strong></summary>

1. Review the existing stack, region, execution role, allowed frontend origin and budget. Check the proposed infrastructure changes before deployment.
2. Build the static export with `npm run build` in `apps/web`. Serve the contents of `out/` at the site root. Configure the public `config.json` with API mode, the stack endpoint without `/docs`, and the intended NOVA setting. Keep credentials out of this file.
3. Verify the frontend origin for API requests and evidence uploads. Check sign-in, protected health, authorized role views, review decisions, reservations and duplicate receipts.
4. Verify Bedrock separately if enabled. Keep the synthetic model restricted to an explicitly configured fictional organization. Revert the reviewed release or disable optional modes if checks fail.

[Web configuration](docs/frontend/FRONTEND_INTEGRATION.md) · [AWS setup](backend/AWS-SETUP.md) · [ML deployment](docs/ML_DEPLOYMENT.md) · [Release notes](CHANGELOG.md)

</details>

## Sources

Global figures checked against publications available in December 2026.

- [UN Statistics Division · Sustainable Development Goals Report 2026, Goal 12](https://unstats.un.org/sdgs/report/2026/goal-12/) — the 2022 estimate and 19% share.
- [UN Environment Programme · International Day of Zero Waste, March 2026](https://www.unep.org/en/news-and-stories/press-release/food-waste-focus-world-marks-international-day-zero-waste) — household, food service and retail shares. [Measurement scope](https://www.unep.org/en/news-and-stories/press-release/world-squanders-over-1-billion-meals-day-un-report) includes inedible parts.
- [FAO · The State of Food Security and Nutrition in the World 2026](https://www.fao.org/newsroom/detail/sofi-2026--hunger-not-inevitable--fao-says-as-global-hunger-report-shows-progress/) — the 2025 estimate of hunger prevalence.

The kitchen scenarios are demonstrations. The global estimates describe different populations and years. They cannot tell us how many meals this project has saved.
