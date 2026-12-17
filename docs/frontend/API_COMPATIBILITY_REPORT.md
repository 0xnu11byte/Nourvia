# Nourvia V2 API compatibility audit

17 December 2026 · Frontend only · Static export

**25 of 25 operations VERIFIED against intercepted HTTP responses. All 25 remain NOT LIVE-TESTED.** The test harness exercised browser sign-in with synthetic Cognito responses. No AWS credentials, authorized production calls, data mutations or backend changes were used.

## Evidence and limits

The supplied [route guide](https://github.com/0xnu11byte/Nourvia/blob/feat/backend-typescript/backend/docs/api-routes.md) was available as pasted text. The [deployed API reference](https://4lk8jc64r2.execute-api.eu-north-1.amazonaws.com/docs) exposed the route definitions, parameters, role lists, success codes and 35 schema definitions. The standalone openapi.json was unavailable without authorization. The extracted reference snapshot in apps/web/contract.json is the basis for the validators. Exact equivalence with a separate repository revision remains unverified.

**FIXED** describes frontend implementation changes. **VERIFIED** means an intercepted call passed the method, URL, query, body, authorization, expected status and response checks in tests/contracts.test.ts. It does not imply server acceptance. Components below are in components/Live.tsx unless named otherwise. The original demo panels are separate.

## Operation matrix

| Method | Endpoint | Roles | Request | Success | Frontend | Previous status | Mismatch | Correction | Test | Live |
|---|---|---|---|---|---|---|---|---|---|---|
| GET | `/health` | admin, donor, kitchen, shelter, volunteer, recovery | — | 200 Health | Live / connect | Local stub | Unconditional demo health | FIXED · Authenticate with an access token and check authenticated before opening a desk | VERIFIED | NOT LIVE-TESTED |
| POST | `/forecasts` | kitchen | ForecastInput | 201 ForecastResult | Kitchen | Local estimate | Single simulated number and no history gate | FIXED · Check three past actuals by slot and render the returned range, initial, reserve, model and reason | VERIFIED | NOT LIVE-TESTED |
| GET | `/services` | kitchen | zone? | 200 ServiceList | Kitchen | Absent | No service list | FIXED · Read scoped items and count distinct service IDs with actuals | VERIFIED | NOT LIVE-TESTED |
| POST | `/services` | kitchen | ServiceInput | 201 Ack | Kitchen | Demo command | Flat local actuals with planned count | FIXED · Nest input and actuals and refresh after Ack | VERIFIED | NOT LIVE-TESTED |
| GET | `/batches` | donor, kitchen, admin | zone? | 200 BatchList | Batches | In-memory | Cross-role array | FIXED · Use the scoped BatchList for intake, reviews and history | VERIFIED | NOT LIVE-TESTED |
| POST | `/batches` | donor, kitchen | BatchInput | 201 BatchView | Batches | Demo command | Local ID, display units, object URL | FIXED · Send dish, source, quantity, unit, diet, allergens and optional references. Check HOLD | VERIFIED | NOT LIVE-TESTED |
| GET | `/batches/{id}/reviews` | donor, kitchen, admin | id, zone? | 200 ReviewList | Batches | Local timeline | No per-batch history | FIXED · Read ReviewList by batch ID and show reasons and missing details | VERIFIED | NOT LIVE-TESTED |
| POST | `/batches/{id}/reviews` | admin | id, ReviewInput | 201 Ack | Batches | Partial review | Two display labels and one deadline | FIXED · Send exact decision, missing, reason and version. Guard approval and both UTC deadlines | VERIFIED | NOT LIVE-TESTED |
| GET | `/trips/{id}` | volunteer, admin, shelter | id | 200 TripView | Trips | In-memory | Local allocation list only | FIXED · Read the trip by its own ID and compare the current version before action | VERIFIED | NOT LIVE-TESTED |
| GET | `/recovery/{id}` | recovery, admin | id | 200 RecoveryView | Recovery | Single demo lot | No facility-scoped reread | FIXED · Read RecoveryView by ID and compare state and version | VERIFIED | NOT LIVE-TESTED |
| POST | `/uploads` | donor, kitchen | UploadInput | 201 UploadOutput | Handling / Client.photo | Object URL | Old 2 MB check and no PUT | FIXED · Validate MIME and size, presign, PUT raw bytes and retain the returned ID only on success | VERIFIED | NOT LIVE-TESTED |
| GET | `/batches/{id}` | donor, kitchen, admin | id | 200 BatchView | Batches | In-memory | No fresh version | FIXED · Read BatchView by ID and check ID and version before reservation | VERIFIED | NOT LIVE-TESTED |
| POST | `/batches/{id}/evidence` | donor, kitchen | id, EvidenceInput | 200 Ack | Batches / Handling | Absent | No correction mutation | FIXED · Send version with changed handling or photo reference in a pending review state | VERIFIED | NOT LIVE-TESTED |
| GET | `/batches/{id}/evidence` | donor, kitchen, admin | id | 200 EvidenceView | Batches / Photo | Local image | No authorized temporary link | FIXED · Read evidence and provide expiry, failure and reload states | VERIFIED | NOT LIVE-TESTED |
| POST | `/requests` | shelter | RequestInput | 201 RequestView | Requests | Demo command | Local organization, capacity and clock | FIXED · Send diet, exclusions, urgency, receiving interval and real location reference | VERIFIED | NOT LIVE-TESTED |
| PATCH | `/requests/{id}` | shelter | id, RequestUpdate | 200 RequestView | Requests | Partial edit | Whole UI object and local identity | FIXED · PATCH edited fields with current version and derive balance from authoritative quantities | VERIFIED | NOT LIVE-TESTED |
| POST | `/plans` | admin | PlanInput | 201 Plan | Batches | Local proposal | No server-generated plan ID | FIXED · Submit approved batch ID and display the proposed stops without booking | VERIFIED | NOT LIVE-TESTED |
| POST | `/reservations` | admin | ReserveInput | 201 Ack | Batches | Local commit | No plan ID or wire batchVersion | FIXED · Compare fresh batch, send planId plus batchVersion and refresh trips after Ack | VERIFIED | NOT LIVE-TESTED |
| POST | `/trips/{id}/{action}` | volunteer, admin | id, action, TripInput | 200 Ack | Trips | Partial actions | No reason and out-of-state actions | FIXED · Gate actions by role and latest trip, require reasons for cancellation or delay and recheck expiry | VERIFIED | NOT LIVE-TESTED |
| PUT | `/volunteers/me/availability` | volunteer | ShiftInput | 200 Ack | Trips | Local toggle | No HTTP route or editable capacity | FIXED · PUT available and capacity with optional vehicle | VERIFIED | NOT LIVE-TESTED |
| POST | `/receipts` | shelter | ReceiptInput | 201 ReceiptView | Trips / shelter | Local receipt | Local matching and proof | FIXED · Use an eligible request and allocation ID, acceptedQty and optional code. Deduplicate by allocation | VERIFIED | NOT LIVE-TESTED |
| POST | `/recovery` | admin | RecoveryInput | 201 Ack | Batches / admin | Pre-seeded lot | No administrator initiation | FIXED · Require RECOVERY_ONLY and submit batch ID, material and estimated grams | VERIFIED | NOT LIVE-TESTED |
| POST | `/recovery/{id}/{action}` | admin, recovery | id, action, RecoveryAction | 200 Ack | Recovery | Local lifecycle | Mixed scheduling and processing with a single kg value | FIXED · Send accept, decline, collect or process, with version, decline reason and measured gram limits | VERIFIED | NOT LIVE-TESTED |
| GET | `/operations` | admin, donor, kitchen, shelter, volunteer, recovery | zone? | 200 Operations | Desk / snapshot | Local feed | Events only and null cursor | FIXED · Read scoped collections, events and impact. Refresh on writes and conflicts | VERIFIED | NOT LIVE-TESTED |
| GET | `/impact` | admin, shelter, donor, kitchen, recovery | — | 200 Impact | Desk / snapshot | Local totals | Processed kg only | FIXED · Exclude volunteers from this call. Separate delivered meals, collected grams and processed grams | VERIFIED | NOT LIVE-TESTED |

## Contract decisions

- **MISSING CONTRACT INFORMATION** — UploadInput gives sizeBytes a minimum of one and no maximum. The guide specifies 5 MB. The provisional inclusive ceiling is 5,000,000 bytes in lib/units.ts. Confirm the deployed limit before increasing it. The client checks the returned expiry, independently of the stated five-minute lifetime.
- **MISSING CONTRACT INFORMATION** — ReviewInput includes HOLD alongside NEEDS_EVIDENCE, APPROVED, RECOVERY_ONLY and DECLINED. The authenticated controls offer the four guide decisions. HOLD is accepted when reading data and remains an explicit demo-only hold action. BatchView and ReviewInput have independently generated enums.
- The schema lists optional cursors. The deployed release explicitly disables pagination. No cursor is sent. An optional zone uses the exact configured access-token claim. Without a configured claim, the filter is omitted and server membership scope applies.
- **BACKEND DEPENDENCY** — TripView lacks the volunteer subject and a separate revocation flag. The client uses membership-scoped operations, fresh trip details, state, claim time when supplied and version. The server must enforce ownership and revocation atomically. RecoveryView does not expose a facility identifier for independent comparison.
- **BACKEND DEPENDENCY** — EvidenceView has no organization verification flag. Approval requires human confirmation of external verification, handling, pickup and future ordered deadlines. The backend makes the authoritative check. The reference does not define additional comparability rules for forecasts or a service-area timezone for the current day. The client counts distinct completed earlier dates by service ID and slot using UTC calendar days.
- **BACKEND DEPENDENCY** — No receipt-list route or per-stop confirmed flag is published. A shelter can select only a visible in-transit allocation matching a scoped request with sufficient reserved quantity. Confirmed allocations are blocked in the session. Enforce uniqueness across devices, sessions and races on the backend. Reservations never increment the delivered counter.
- **BACKEND DEPENDENCY** — Confirm the deployment-specific Cognito groups, custom claims, SRP support, CORS origins, seed data, facility membership, verified organizations and location references with the backend team. No onboarded credentials were provided.

## Demonstration and unsupported controls

The public chapters and original six role panels use the local demonstration. The local replay reducer returns new UI state, not a simulated HTTP envelope. The demo read projection maps operations and impact to wire views. The separate HTTP fixtures in tests/http-fixtures.ts cover the 25 request and response shapes at their declared statuses. They are not a persistent backend. Browser tests intercept all external calls. The API panels reuse the workspace styling, controls and metrics with scoped data. Charts use returned forecast values. Routes use ordered stops and ETAs because coordinates are absent.

The following controls have no documented equivalent and stay local. They include identity switching, seed reset, offline simulation, QR prefill, synthetic forecast sensitivity, screening outages, simulated expiry and late arrivals, local map coordinates, volunteer selection, manual shelter match acceptance, per-shelter capacity editing, facility capacity and scheduling, intermediate recovery receipt, disposal tracking and synthetic processing proof. No standalone service-area directory, organization verification lookup, volunteer availability GET, receipt lookup, list of proposals, separate replan route or media renewal endpoint is assumed. Retrieve fresh links through the evidence GET. The original replay handles one active trip and one active recovery lot at a time.

## Configuration

1. For the demo keep apps/web/public/config.json in mock mode. Run npm ci and npm run dev from apps/web.
2. For API mode copy apps/web/config.example.json to apps/web/public/config.json. Set mode to api, apiUrl to the HTTPS CloudFormation Endpoint including its stage, region, userPoolId and the public userPoolClientId. Set zoneClaim and orgClaim only to matching access-token claim names. Never put tokens, passwords or secrets in this file.
3. Build and serve out at the origin root or replace out/config.json at deployment. Reload the tab, open /signin/ and authenticate with an onboarded account. The story remains illustrative. An API failure will never start the demo. See FRONTEND_INTEGRATION.md for CORS, error recovery and test commands.

## Verification record

- npm ci, npm run lint, npm run typecheck, npm test and npm run build. All 50 automated checks passed, including the 25 operation cases, retry identity, role restrictions, malformed replies, UTC dates, evidence, eligibility, reservations, receipt uniqueness and independent measured weights.
- Static Chromium replay across eight routes at eight viewport sizes. A 45-meal trip produced two receipts after reassignment. The separate 8 kg lot counted as processed only after processing. All eight motion chapters passed.
- Intercepted API browser checks at 390 px covered all six role sign-ins, correct bearer selection, scoped reads, no volunteer impact request, evidence conflict with a preserved draft and fresh version, and a recoverable 500 on availability. The remaining writes were checked at the adapter layer. See PERFORMANCE_REPORT.md for lab measurements.

