# Nourvia TypeScript backend

This Node.js backend implements all 24 operations in Nourvia's OpenAPI contract. It serves the six workspaces using SQLite locally or a dedicated DynamoDB demo table.

## Start on Windows

Use Node.js 22.13.1 or newer. Node 24 LTS also works. Extract the ZIP, open PowerShell in the folder containing package.json, and run:

```powershell
node --version
npm start
```

Local SQLite mode runs without installing npm packages. The npm scripts enable TypeScript type stripping for Node 22.13.1. The API binds to 127.0.0.1:8000. Set PORT to change the port or NOURVIA_DEMO_DB to choose a different SQLite file. The default file, nourvia-demo-ts.sqlite3, survives restarts.

```powershell
$api = "http://127.0.0.1:8000"
$headers = @{ Authorization = "Bearer demo-admin" }
Invoke-RestMethod "$api/health" -Headers $headers
Invoke-RestMethod "$api/operations" -Headers $headers
```

## Connect the frontend

Point the local API adapter at http://127.0.0.1:8000. The server allows localhost and 127.0.0.1 on frontend ports 3000 and 5173. It serves the [OpenAPI contract](http://127.0.0.1:8000/openapi.json). Send JSON bodies with the required Idempotency-Key on mutations. Reuse a key when retrying the same request and generate a new key for a different action. The API checks roles, organization scope, and versions before applying changes.

| Workspace | Local bearer token |
|---|---|
| Admin and dispatcher | demo-admin |
| Kitchen | demo-kitchen |
| Donor | demo-donor |
| Shelter B | demo-shelter |
| Shelter C | demo-shelter-C |
| Volunteer 1 | demo-driver-1 |
| Volunteer 2 | demo-driver-2 |
| Recovery | demo-recovery |

The bearer values are public demo aliases. Keep the server on loopback. A hosted release requires real identity and organization authorization.

| Demo-only route | Purpose |
|---|---|
| GET /demo/session | Inspect the current workspace, actor, and simulated clock |
| POST /demo/reset | Admin resets the fixture and clears saved actions |
| POST /demo/clock | Admin advances simulated time using a JSON clock value in UTC on 17 December 2026 |
| PUT /demo/uploads/{token} | Upload against the temporary URL issued by POST /uploads. The demo checks media metadata and discards bytes. |

## Play the 45-meal workflow

1. As admin, approve batch 45 at version 1, with a fictional pickup cutoff of 2026-12-17T14:52:00Z and use-by of 2026-12-17T15:45:00Z.
2. Propose a plan and commit it using the plan ID and batch version 2. B reserves 30 and C reserves 15. Shelter A has no open demand.
3. Volunteer 1 accepts the trip at version 1 and cancels at 14:38 UTC using version 2. Volunteer 2 accepts at version 3 and picks up at 14:45 UTC using version 4.
4. At 15:00 UTC B confirms its allocation ID with 30 accepted meals. At 15:13 UTC C confirms its 15. Admin impact shows 45 meals after both receipts. Retrying a receipt preserves the total.
5. Accept, collect, and process the separate scraps-1 recovery record. The API tracks collection and processing weights in grams independently of delivered meals.

An expired pickup releases reservations. An in-transit delay moves remaining stops to a custody hold. Partial acceptance and custody transfers remain follow-up work. Forecasting and route estimates use demo baselines.

## DynamoDB and tests

See [DATABASE.md](DATABASE.md) for the optional dependency, table deployment, and IAM policy. Use a fresh isolated demo table. The adapter uses the shared table keys and conditional transactions. Active demo sessions should start fresh when switching runtimes.

```powershell
npm test
```

The tests exercise the HTTP server with SQLite and a DynamoDB client double. If you install the npm dependencies, use npm run typecheck to check the sources with the TypeScript compiler and Node types.

This is a local Node.js server. Live deployment still needs Cognito, private S3 media storage, credentialed DynamoDB testing, and a hosted entry point. Bedrock and live routing are not connected.
