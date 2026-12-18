# Project audit

Source: supplied latest Nourvia-main ZIP, containing Midnight Saffron and merged NOVA/auth frontend. Read original 23-page product plan; actual deployment differs from plan's Python proposal: Node 24 Lambda, Dynamo ledger, Next 16 static export. Baseline: frontend 68 tests, backend 119 tests, production export passed.

Flow: Live.tsx Kitchen -> Client.call("forecast") -> strict generated OpenAPI adapter -> Lambda access-token/role/organization validation -> Workflow.execute (operation hash/idempotency) -> Workflow.forecast reads same kitchen/date-prior/slot/zone services -> former attendance-percentiles calculation -> output. NOVA existing ForecastProvider calls the same tool registry and proposal confirmation transaction. No original ML source/artifacts existed (ml only .gitkeep); original 420-day benchmark could not be exactly reproduced.

New integration: provider in backend/src/ml/predict.ts with native JSON trees, verified hash; opt-in demo scoped to explicit fictional org, fallback preserved. Persist Forecast and scoped ForecastReference in same idempotent transaction; auth, matching, dispatch, recovery unchanged. Legacy operational clients receive original response shape. Added optional metadata for demo, new frontend adapter accepts both. No theme changes.
