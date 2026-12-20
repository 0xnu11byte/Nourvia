![Nourvia. Waste less food. Feed more people. A rotating globe connects planning, review, routing and receipt.](docs/readme/motion/world.gif)

# Nourvia

**Dinner starts with a headcount. It ends when someone confirms the meals arrived.**

Nourvia helps kitchens estimate demand, connects donors with shelters that still need meals, and tracks each handoff until the receiving team confirms what arrived.

[![Demo video](https://img.shields.io/badge/demo-video-ff0000?logo=youtube&logoColor=white)](https://youtu.be/MXaBB-uKZY8)
[![Interactive Demo](https://img.shields.io/badge/Launch-Interactive_Demo-0D9488?logo=rocket&logoColor=white)](https://nourvia-web.amplify.app/demo/)
[![Website](https://img.shields.io/badge/Visit-Website-2563EB?logo=googlechrome&logoColor=white)](https://nourvia-web.amplify.app/)
[![Android Release](https://img.shields.io/badge/Android-v0.2.0-3DDC84?logo=android&logoColor=white)](https://github.com/0xnu11byte/Nourvia/releases/tag/v0.2.0)
[![Still Edition](https://img.shields.io/badge/Readme-Still_Edition-64748B)](https://github.com/0xnu11byte/Nourvia/blob/main/docs/readme/README.md)

[![90-second Tour](https://img.shields.io/badge/Tour-90_Seconds-7C3AED)](https://github.com/0xnu11byte/Nourvia/blob/main/README.md#the-90-second-tour)
[![Screen Walkthrough](https://img.shields.io/badge/Screen-Walkthrough-0891B2)](https://github.com/0xnu11byte/Nourvia/blob/main/docs/readme/screens/README.md)
[![Failure Tests](https://img.shields.io/badge/Failure-Tests-EA580C)](https://github.com/0xnu11byte/Nourvia/blob/main/README.md#when-plans-change)
[![Model Evidence](https://img.shields.io/badge/Model-Evidence-9333EA)](https://github.com/0xnu11byte/Nourvia/blob/main/README.md#model-evidence)
[![Architecture](https://img.shields.io/badge/System-Architecture-475569)](https://github.com/0xnu11byte/Nourvia/blob/main/README.md#architecture)
[![Run Locally](https://img.shields.io/badge/Run-Locally-181717?logo=github&logoColor=white)](https://github.com/0xnu11byte/Nourvia/blob/main/README.md#run-locally)
[![License](https://img.shields.io/badge/License-AGPL--3.0-blue)](https://github.com/0xnu11byte/Nourvia/blob/main/LICENSE)

**Imagine a kitchen at 7:30 p.m.** The cook prepared 200 dinners. Only 160 people came. Across town, a shelter coordinator is still waiting for a call. By the time the two teams connect, the last driver has left.

![A fictional kitchen prepared 200 meals. Forty went unserved while a shelter waited for a call.](docs/readme/motion/dinner.gif)

*An illustrative scenario.* Could the cook have started with a smaller batch? Could a dispatcher have found a driver while the shelter was still open?

## The 90-second tour

Start with the [public demo](https://nourvia-web.amplify.app/demo/) or follow these screenshots for a quick read. The full interactive replay takes longer. Everything in River District is fictional.

![The six roles estimate attendance, offer surplus, allocate meals, reassign a driver, confirm receipts and process scraps.](docs/readme/motion/tour.gif)

| Quick read | What to look for |
| --- | --- |
| 0–15s · [Kitchen](docs/readme/screens/README.md#plan) | Would you start all 200 meals if only 172 diners were expected? |
| 15–30s · [Donor](docs/readme/screens/README.md#offer) | A separate caterer has 45 meals ready. Who checks the evidence? |
| 30–45s · [Admin](docs/readme/screens/README.md#review) | Why does Shelter A get zero even though it has space? |
| 45–60s · [Volunteer](docs/readme/screens/README.md#reassign) | Cancel the first trip. Can the original driver still pick up? |
| 60–75s · [Shelter](docs/readme/screens/README.md#receive) | Watch the total rise from 60 to 90 to 105 as receipts arrive. |
| 75–90s · [Recovery](docs/readme/screens/README.md#recover) | Process 8 kg of scraps. The meal count stays at 105. |

**Try one decision yourself.** Choose Kitchen, open NOVA and select **Help plan 200 dinner registrations**. Inspect the proposal, then choose **Discard**. You can review a suggestion without committing it.

<details>
<summary><kbd><strong>🌐 See the website and role picker</strong></kbd></summary>

![The Nourvia homepage connects kitchens, volunteers and shelters on a miniature city map.](docs/readme/screens/homepage.jpg)

![Six workspaces share one fictional replay in this browser tab.](docs/readme/screens/workspaces.jpg)

</details>

## Where food goes to waste

![Global food waste in 2022 totalled an estimated 1.05 billion tonnes. Households accounted for 60%, food service 28% and retail 12%.](docs/readme/motion/share.gif)

The [UN’s 2026 report](https://unstats.un.org/sdgs/report/2026/goal-12/) puts global consumer-level food waste at **1.05 billion tonnes in 2022**, about 19% of food available to consumers. That includes inedible parts. [UNEP](https://www.unep.org/en/news-and-stories/press-release/food-waste-focus-world-marks-international-day-zero-waste) attributes **28%** of the total to food service.

![The 2026 global food security report estimates that 645 million people, 7.8% of the population, faced hunger in 2025.](docs/readme/motion/hunger.gif)

[FAO and partners](https://www.fao.org/newsroom/detail/sofi-2026--hunger-not-inevitable--fao-says-as-global-hunger-report-shows-progress/) estimate that **645 million people faced hunger in 2025**. These figures measure different things. Even a perfectly packed meal needs a willing recipient, documented handling and a driver who can arrive in time.

Nourvia gives teams two chances to act. **Before service**, a kitchen can adjust how much it cooks. **After service**, a donor can offer eligible surplus while a shelter still has time to receive it.

### What changes with Nourvia?

![Compare cooking from registrations with attendance estimates, phone calls with open requests, pickup with receipts, and mixed totals with separate weights.](docs/readme/motion/coordination.gif)

A shelter can have room for 80 meals and need none. A volunteer can have 45 meals in the van and have delivered none. Nourvia tracks **open demand, custody and confirmed receipts** separately so each team can act on the right number.

## One evening in River District

[Open the demo](https://nourvia-web.amplify.app/demo/) and switch roles in **one tab**. No account is required. The screenshots below come from the public web demo. Its records, routes and clock are fictional. Use **Reset** to replay the example.

<details>
<summary><h1><kbd>👥 Meet the six teams and choose a workspace</kbd></h1></summary>

![Six role-specific workspaces from kitchen planning to material processing.](docs/readme/motion/roles.gif)

| Team | Decision |
| --- | --- |
| Kitchen | How much should we cook first? |
| Donor | What handling evidence can we supply? |
| Admin | Which offers and routes can we approve? |
| Volunteer | Can we complete this trip on time? |
| Shelter | How much did we actually receive? |
| Recovery | What weight did we process? |

</details>

### 01 · Would you cook all 200 portions?

Choose **Kitchen → Estimate demand**. Central Campus Kitchen has 200 registrations. The demo expects **172 diners** and shows a range of **162–182**. The cook can start with 172 portions and keep ingredients ready for eight more. That makes 180 portions of planned capacity.

![Dinner planning shows 200 registrations, 172 expected diners and eight extra portions of capacity.](docs/readme/screens/demand.jpg)

**What actually went to waste?** We cannot tell from registrations. After dinner, the kitchen records how many portions it cooked, served and had left, plus any demand it could not meet.

<details>
<summary><kbd><strong>✨ Ask NOVA to prepare a plan</strong></kbd></summary>

Open **NOVA → Help plan 200 dinner registrations**. Check the date, menu and headcount before choosing **Confirm action** or **Discard**. You can leave the proposal unconfirmed and continue the tour.

![NOVA shows the date, menu and registrations for review, with Confirm action and Discard controls.](docs/readme/screens/nova.jpg)

</details>

### 02 · A different kitchen has 45 packed meals

Riverside Catering offers 45 vegetarian meals. These come from a **separate donor**. Choose **Donor → Use demo QR → Submit for review** to see what travels with the offer.

![Riverside Catering checks a preview of 45 packed vegetarian meals before submitting the batch.](docs/readme/screens/donor.jpg)

**Admin** checks the handling record, packaging, pickup cutoff and receiving deadline. A photo alone cannot establish food safety. In this replay, batch **#50** has the required evidence. Two older batches stay on hold.

<details>
<summary><kbd><strong>🔍 See what the reviewer checks before dispatch</strong></kbd></summary>

![An administrator checks handling records, a pickup cutoff and the partner deadline for batch 50.](docs/readme/screens/review.jpg)

![A batch starts on hold. Human review determines whether meals can proceed to reservation and receipt or material can follow a separate recovery process.](docs/readme/motion/review.gif)

The animation illustrates possible review outcomes. A held batch needs a human decision before it can move forward.

</details>

### 03 · The first driver cancels

Shelter A has room for 80 meals, but its request is already full. B still needs **30 meals** and C needs **15**. The dispatcher offers the route to Volunteer 1. Five minutes later the driver reports a breakdown.

![At 20:03 a driver is assigned. The driver cancels at 20:08. A replacement collects at 20:15. Receipts arrive at 20:27 and 20:43.](docs/readme/motion/window.gif)

The first pickup permission is revoked. **Admin** rechecks the route and assigns Volunteer 2. At **20:15**, all 45 meals are in the vehicle. Neither shelter has confirmed a delivery yet.

![Volunteer 2 carries 45 meals on the way to Shelter B at 20:15.](docs/readme/screens/pickup.jpg)

<details>
<summary><kbd><strong>🗺️ Inspect the original route and the revoked pickup</strong></kbd></summary>

![The proposed route assigns 30 meals to B and 15 to C. A has no open demand.](docs/readme/screens/routing.jpg)

![Volunteer 1 has no active route and sees that pickup is blocked after cancellation.](docs/readme/screens/cancellation.jpg)

</details>

### 04 · Count each handoff once

![A van travels from the kitchen to Shelter B and then Shelter C. The delivered total moves from zero to 30 to 45 as receipts arrive.](docs/readme/motion/journey.gif)

The animation follows **this batch alone**. The dashboard already contains 60 delivered meals across three earlier receipts. Watch the totals as each shelter confirms its own delivery.

| Demo clock | Event | Delivered from this batch | All meals delivered | Receipts |
| --- | --- | ---: | ---: | ---: |
| 20:15 | Volunteer 2 picks up | 0 | 60 | 3 |
| 20:27 | Shelter B confirms 30 | 30 | 90 | 4 |
| 20:43 | Shelter C confirms 15 | 45 | 105 | 5 |

![Shelter C confirms receipt of the remaining 15 meals at 20:43.](docs/readme/screens/shelter-c.jpg)

*Shelter C closes its request with 15 meals. A repeated confirmation cannot add those meals again.*

<details>
<summary><kbd><strong>📊 Compare the dashboard after each stop</strong></kbd></summary>

**20:27 · The trip is still open.** B has its meals and 15 remain in transit.

![The operations center counts 90 delivered meals and four receipts with the trip still in transit.](docs/readme/screens/in-transit.jpg)

**20:43 · Both receipts are in.** The processed weight is unchanged.

![The completed route brings the total to 105 meals and five receipts. Processed weight is still 24 kg.](docs/readme/screens/delivery.jpg)

</details>

### 05 · Where do the scraps go?

**Recovery** handles a separate batch of **8 kg of vegetable scraps**. Collection and receipt establish custody. Only confirmed processing moves the district total from **24 kg to 32 kg**. The meal count stays at **105**.

![Final operations dashboard with 105 meals delivered, five receipts, 32 kg processed and two holds.](docs/readme/screens/totals.jpg)

[Follow all six roles screen by screen](docs/readme/screens/README.md) · [Inspect the isolated replay test](apps/web/tests/replay.test.ts) · [See the seeded demo fixtures](apps/web/tests/showcase.test.ts)

<details>
<summary><kbd><strong>♻️ See the processing record</strong></kbd></summary>

![Recovery records eight kilograms of vegetable scraps through collection, receipt and processing.](docs/readme/screens/recovery.jpg)

</details>

### On a phone

Choose a role, inspect the estimate and review a NOVA proposal.

<p align="center">
  <img width="31%" src="docs/readme/screens/mobile-roles.jpg" alt="Mobile web role picker">
  <img width="31%" src="docs/readme/screens/mobile-kitchen.jpg" alt="Mobile web dinner estimate">
  <img width="31%" src="docs/readme/screens/mobile-nova.jpg" alt="Mobile web NOVA confirmation">
</p>

## When plans change

**Try breaking the route.** Accept the trip as Volunteer 1, enter a reason and cancel before pickup. The old driver loses pickup permission. The dispatcher must check that the route still fits before assigning a replacement.

![Cancellation revokes the first claim. Admin checks feasibility before Volunteer 2 takes over. Pickup adds zero delivered meals.](docs/readme/motion/reassign.gif)

The timing matters. If traffic delays the van **after** B has signed for 30 meals, its receipt stays valid. The remaining 15 go on hold. [Read the regression test](apps/web/tests/replay.test.ts#L116).

| What goes wrong | Expected behavior | Evidence |
| --- | --- | --- |
| Handling evidence is missing | The batch stays on hold. | [Review checks](apps/web/tests/replay.test.ts#L186) |
| A request changes during allocation | Both stops roll back together. | [Version conflict](apps/web/tests/replay.test.ts#L86) |
| A receipt is submitted again | Count the delivery once. | [Authenticated workflow](backend/test/workflow.test.ts#L106) |
| A user lacks active membership | Reject the protected request. | [Access checks](backend/test/workflow.test.ts#L92) |
| There is too little dinner history | Ask the kitchen for comparable records. | [Forecast tests](backend/test/workflow.test.ts#L150) |
| The demo model fails its integrity check | Skip the artifact and use history when available. | [Artifact checks](backend/test/ml.test.ts#L48) · [Predictor](backend/src/ml/predict.ts) |
| Bedrock denies access or times out | Limit attempts and return a provider error. Manual controls remain available. | [Provider tests](backend/test/nova.test.ts#L145) |
| A load is rejected or disposed of | Keep it out of processed weight. | [Recovery tests](apps/web/tests/replay.test.ts#L127) |

## Model evidence

**Why does the website show 172 diners while the model example shows 160?** The public demo uses a fixed illustrative forecast so anyone can replay the same decisions. The experiment below runs a trained model against a separate synthetic kitchen.

| Where you are | Forecast method | Example for 200 registrations |
| --- | --- | --- |
| Public web demo | Simulated comparable dinners | 172 diners, eight on standby |
| Partner backend by default | Recorded attendance from at least three earlier comparable services in the same meal slot | Depends on the kitchen’s records |
| Opt-in ML browser example | Gradient Boosting with five fictional dinners and clear weather | 160 portions, seven on standby |

![A grid of 200 places shows 160 portions in the first batch, capacity for seven extra portions and 33 places outside the plan.](docs/readme/motion/portions.gif)

### Ask NOVA about a saved forecast

> What if I prepare 190 portions?

![NOVA retrieves the saved forecast and compares 190 with the estimate of 160 and upper bound of 177.](docs/readme/motion/nova.gif)

The saved estimate is **160**, with a range of **143–177**. Preparing 190 would put the kitchen **30 above the estimate** and **13 above the upper end**. A what-if leaves the plan unchanged. The difference is hypothetical until the kitchen records actual demand.

NOVA can retrieve past dinners, explain the estimate and answer questions such as *“Kitchen mein food waste kaise kam karein?”* The backend handles known questions and calculations directly. When enabled, Amazon Nova Lite through Bedrock can interpret other requests. An authorized person must confirm a proposed change before it expires.

### What the model learned in simulation

**What changes if the forecast calls for rain?** Keep the menu, date, registrations and service history fixed.

![The five-service browser fixture estimates 160 portions in clear weather and 150 in rain. The respective ranges are 143–177 and 133–167.](docs/readme/motion/weather.gif)

The browser fixture estimates **150** in rain, ten fewer than in clear weather. Both scenarios keep seven portions of reserve capacity. This is a model comparison. It cannot establish what caused attendance to change.

![On 2,457 synthetic test services, mean absolute error was 14.005 portions for the attendance median and 10.516 for Gradient Boosting.](docs/readme/motion/error.gif)

**How to read the result.** On the synthetic holdout, the exported model missed demand by about **10.5 portions per service** on average, compared with **14.0** for the attendance median. That is a **24.91% reduction in mean absolute error**. No real kitchen data was used to train the model or establish a waste reduction claim.

<details>
<summary><kbd><strong>🧪 Inspect the experiment, alternatives and uncertainty</strong></kbd></summary>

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

## What you can verify

| Environment | Scope |
| --- | --- |
| [Hosted web demo](https://nourvia-web.amplify.app/demo/) | Six roles share a simulated browser session. The screenshots document this path. |
| [Partner application](https://nourvia-web.amplify.app/partner-access/) | Cognito registration, email confirmation and sign-in were exercised with a kitchen account. Protected workflows require an authorized membership. |
| [Local Bedrock test](docs/ai/AI_SETUP.md) | Nova Lite returned parsed responses in an authorized test account. Production inference remains unverified. |
| [ML experiment](docs/ML_JUDGE_SUMMARY.md) | The exported model ran against synthetic services. Real kitchen performance and waste reduction still need a field pilot. |

## Architecture

![An animated stack traces a browser request through API Gateway and Lambda to DynamoDB. The workflow also uses S3, Location, an optional Bedrock provider and a forecast provider.](docs/readme/motion/stack.gif)

The public replay keeps fictional state in the browser. The diagram shows the partner API deployment.

**AWS Amplify** hosts the web app. **Next.js and Three.js** present the public story and role workspaces. The TypeScript backend runs on **AWS Lambda** behind API Gateway. It checks the Cognito access token, active membership, role, organization and service area. The workflow rechecks permissions and record versions when a proposal is confirmed.

| Boundary | What it protects |
| --- | --- |
| Cognito, API Gateway and Lambda | Authenticate the caller and enforce organization and role checks |
| DynamoDB conditional transactions | Concurrent reservations, receipt retries and stale actions |
| Private S3 uploads | Short-lived evidence transfers, separate from API bearer credentials |
| Amazon Location | Travel estimates for dispatch feasibility |
| NOVA and Bedrock Converse | Optional interpretation and photo observations under backend controls |
| Forecast provider | Recorded-history forecasts and a separate synthetic ML demonstration |

CloudFormation defines the backend resources. The Lambda log group in CloudWatch helps operators trace a request by correlation ID. A successful tool read and a successful model call are separate events.

[API contract](backend/openapi.json) · [Routes](backend/docs/api-routes.md) · [NOVA design](docs/ai/AI_ARCHITECTURE.md) · [ML integration](docs/ML_NOVA_INTEGRATION.md) · [Infrastructure](backend/aws/production.json)

## A pilot for one campus

A campus dining operator could start with one kitchen, one dinner slot and two nearby shelters. The kitchen already knows registrations. The first job is to record how many people it actually served and how many left without a meal.

| Phase | What the team would do | How to judge it |
| --- | --- | --- |
| Establish a baseline | Weigh edible leftovers and record served and unmet demand for comparable dinners. | Track grams left over per meal served and the share of demand unmet. |
| Test the forecast | Show the cook a suggested first batch and let them override it. | Compare with the baseline. Check whether smaller batches left more people unserved. |
| Test redistribution | Offer eligible surplus to participating shelters and collect receipts. | Track confirmed meals, missed windows and time from offer to receipt. |
| Decide whether to expand | Review food costs, staff time, transport and hosting with the operator. | Expand only if measured benefits justify the cost without worsening service. |

**Proposed business model.** An institution could pay a subscription per kitchen for planning, coordination and reporting. Shelter and volunteer access would stay free. Pricing, adoption and savings are hypotheses for the pilot.

**Roadmap.** Validate the forecast against consented kitchen records, compare it with the attendance baseline, then test a second campus with different menus and service times. Keep prevented waste, donated meals and processed kilograms separate in every report.

## Run locally

Use Node.js 24 and npm. Start in the repository root. The dedicated demo route works without partner credentials. Leave the existing API configuration untouched.

```sh
cd apps/web
npm ci
npm run dev
```

Open [the local role picker](http://127.0.0.1:3000/demo/) or select **Launch Interactive Demo** on the [homepage](http://127.0.0.1:3000/). Use **How it works** to explore portion planning, evidence and shelter allocation. The public walkthrough uses illustrative numbers. For the trained model, run the separate fixture below.

<details>
<summary><kbd><strong>🚀 Run the trained model and the browser replay</strong></kbd></summary>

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
<summary><kbd><strong>🤖 Test NOVA with local records or opt into Bedrock</strong></kbd></summary>

With backend dependencies installed, start the local API from the root.

```sh
cd backend
npm ci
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

<details>
<summary><kbd><strong>🧪 Run the regression tests with Node.js 24</strong></kbd></summary>

From the repository root, install dependencies in each project and run its suite. The optional live Bedrock check has a separate opt-in.

```sh
cd backend
npm ci
npm test
cd ../apps/web
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

</details>

The Android client includes a native API bridge and an interactive demo. See the [Android overview](apps/android/README.md) and [device build guide](apps/android/BUILD.md). The commands above run the web client.

<details>
<summary><kbd><strong>🔬 Test and reproduce the model</strong></kbd></summary>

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
<summary><kbd><strong>🔑 Partner access and API conventions</strong></kbd></summary>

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
<summary><kbd><strong>⚙️ Configure an API deployment</strong></kbd></summary>

1. Review the existing stack, region, execution role, allowed frontend origin and budget. Check the proposed infrastructure changes before deployment.
2. Build the static export with `npm run build` in `apps/web`. Serve the contents of `out/` at the site root. Configure the public `config.json` with API mode, the stack endpoint without `/docs`, and the intended NOVA setting. Keep credentials out of this file.
3. Verify the frontend origin for API requests and evidence uploads. Check sign-in, protected health, authorized role views, review decisions, reservations and duplicate receipts.
4. Verify Bedrock separately if enabled. Keep the synthetic model restricted to an explicitly configured fictional organization. Revert the reviewed release or disable optional modes if checks fail.

[Web configuration](docs/frontend/FRONTEND_INTEGRATION.md) · [AWS setup](backend/AWS-SETUP.md) · [ML deployment](docs/ML_DEPLOYMENT.md) · [Release notes](CHANGELOG.md)

</details>

## Team

- [Amal Bajpayee](https://github.com/AmalBajpayee09) — web experience, partner sign-in, NOVA integration, forecasting demos and visual documentation.
- [Gaurav Pratap](https://github.com/0xnu11byte) — backend, AWS infrastructure and Android client.
- [Ayush Kumar Gupta](https://github.com/GuptaAyu) — database design, technical documentation, project research and workflow analysis.
- [Aman Patidar](https://github.com/18-aman) — machine learning research, model evaluation, project documentation and feature walkthroughs.

[Project contributors](https://github.com/0xnu11byte/Nourvia/graphs/contributors)

## Sources

Global figures checked against publications available in December 2026.

- [UN Statistics Division · Sustainable Development Goals Report 2026, Goal 12](https://unstats.un.org/sdgs/report/2026/goal-12/) — the 2022 estimate and 19% share.
- [UN Environment Programme · International Day of Zero Waste, March 2026](https://www.unep.org/en/news-and-stories/press-release/food-waste-focus-world-marks-international-day-zero-waste) — household, food service and retail shares. [Measurement scope](https://www.unep.org/en/news-and-stories/press-release/world-squanders-over-1-billion-meals-day-un-report) includes inedible parts.
- [FAO · The State of Food Security and Nutrition in the World 2026](https://www.fao.org/newsroom/detail/sofi-2026--hunger-not-inevitable--fao-says-as-global-hunger-report-shows-progress/) — the 2025 estimate of hunger prevalence.

The kitchen scenarios are demonstrations. The global estimates describe different populations and years. They cannot tell us how many meals this project has saved.

![In the River District replay, two shelters confirmed 45 meals. The recovery partner processed 8 kg of vegetable scraps separately.](docs/readme/motion/closing.gif)

**[Plan a dinner in Nourvia](https://nourvia-web.amplify.app/demo/)** · [Software license](LICENSE) · [World map attribution](docs/readme/atlas-license.txt) · [Back to top](#nourvia)
