# Nourvia

AI-powered food recovery ecosystem.

Nourvia helps kitchens forecast portions, connects approved surplus meals
with shelters, and tracks organic material collected by recovery partners.

## Project structure

- `apps/web/` — Frontend
- `backend/` — API and workflow logic
- `infra/` — AWS infrastructure
- `ml/` — Forecasting and AI
- `fixtures/` — Demo data
- `docs/` — Project documentation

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
