# Project audit

The supplied merged repository is the source of truth when the 23-page
implementation plan and current interfaces differ. The input ZIP has
apps/web, backend, docs/frontend, fixtures, infra and ml. It is a Next.js
16 App Router static export (React, TypeScript, Tailwind, GSAP, motion,
MapLibre and React Three Fiber) and TypeScript Node 24 Lambda, not Python.
The original browser demo is an intentionally fictional local reducer;
live mode has a separate Cognito login and HTTP Client. Manual state
transitions and screenshots/assets were preserved.

Backend routes and role mappings come from backend/openapi.json. JWT
authorization is performed at API Gateway; active membership, group and
organization/service-area scope are verified at Lambda. Existing ledger
uses DynamoDB conditional transactions, a sparse zone index and operation
idempotency. S3 is private and versioned. AWS Location handles actual travel
estimates. No persistent ML model currently exists; backend forecast is
an attendance-percentile calculation. The production setup is unseeded.

Baseline in this environment: backend 7 tests and Lambda build; frontend
50 tests, typecheck, lint and production build passed. The phase adds code
inside the existing services, not a competing backend or copied UI.
Differences from plan: backend cancellation reoffers current trip; demo
explicitly replans. Recovery uses grams collected and processed separately.
The backend request schema does not expose independent receiving capacity;
the demo does. No new food-review loophole or invented endpoint was added.

NOVA source: backend/src/ai, same Lambda/Workflow; frontend components/assistant,
lib/ai and transport; backend aws/production.json and deploy.ps1; automated
tests and docs. Original merge topology and all manual routes retained.
