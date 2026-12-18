# Executed regression verification — 18 Dec 2026

- Baseline supplied ZIP: backend 119/119; frontend 68/68; frontend production static export pass.
- Integrated backend 122/122 (includes 3 new ML tests: portable parity, scoped demo/fallback and NOVA/actual/ingredient/idempotency, missing/corrupted isolated artifacts).
- Frontend 68/68, typecheck and ESLint pass, optimized Next static export all 12 generated pages (10 app-facing routes).
- Python ML 7/7 unit tests: repeatability, invalid/duplicate, censoring, temporal and kitchen separation, parity.
- Browser production tests: existing auth fixture desktop and mobile; existing API fixture six roles (intended 409/500 injected); NOVA six roles times two sizes; reduced-motion eight viewport sizes and original 45-meal replay; nine animated chapters. All passed.
- Actual browser integration fixture: real backend handler, actual artifact, fictional kitchen 5 history rows, 200 registered, clear forecast 160, 143–177, reserve 7; after rain 150, 133–167, reserve 7. NOVA reads saved forecast and evaluates hypothetical 190, no changed plan persisted. Verified again against clean-built static frontend and final artifact-version logic.
- Training/retraining: all candidate training executed; original 420-row approximation run; isolated challenger retraining on synthetic canonical CSV ran successfully, no promotion or private data.
- Clean archive extraction: backend fresh npm ci 42 packages, frontend fresh npm ci 617 packages, all tests above except existing browser regression suites rerun on working production export; real ML browser fixture rerun on clean production export; Lambda build and packaged runtime dependency ZIP pass; Node prediction and Python tests from clean extraction pass. Existing npm nonblocking advisories and stripTypeScriptTypes warning.
- Final ZIP CRC and source integrity verified; no node_modules, generated builds, caches, private records or credentials included. Selected artifact and backend duplicate byte-identical; UCI source preserved byte-for-byte (CRLF is publisher formatting).
- No live AWS calls, Bedrock calls, real OTP, real kitchen validation, or physical Windows execution performed. Browser fixture is isolated, not a deployed API. All measurements stated as local/simulation only.

Build validation repeated after final provider version tagging; documentation and supplementary EDA reports/scripts added without changing application source.
