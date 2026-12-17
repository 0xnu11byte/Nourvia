# Connecting Nourvia V2

All paths below are relative to apps/web. The public experience is a simulation in both modes. The workspace reads /config.json without caching when a non-public route opens. Missing or invalid configuration stops entry. Authentication or request failures never activate mock data.

## Select a mode

The supplied public/config.json selects mock. Start with Node 24 and npm ci, then npm run dev. No AWS resources are needed. The six roles, local clock, demonstration records, uploaded object URLs and reset controls stay inside the demo. Reloading starts over.

For an authorized API installation, run this in PowerShell from apps/web.

```powershell
Copy-Item .\config.example.json .\public\config.json
notepad .\public\config.json
```

Fill in the public values, save, then build with npm run build. Serve out/ at the site root using directory indexes. For a previously generated export replace out/config.json before serving. A new build copies public/config.json again. Reload the tab after switching modes. To restore the default configuration, set mode to mock and clear the other fields.

| Key | Meaning |
| --- | --- |
| mode | Exactly mock or api. |
| apiUrl | HTTPS CloudFormation Endpoint output including the stage, excluding /docs, paths to individual routes, queries and fragments. |
| region | Cognito user pool region. When supplied, it must match the pool ID prefix. Amplify derives the region from the ID. |
| userPoolId | Deployed Cognito pool ID. |
| userPoolClientId | Public browser app client with SRP enabled and no client secret. |
| zoneClaim | Optional name of the exact assigned-area string claim on the access token. A configured but missing claim stops sign-in. Leave blank to omit zone and use backend scoping. |
| orgClaim | Optional organization claim name for display and change detection. |

The file is public. Keep credentials, tokens and secrets out of it. Use HTTPS in deployment. Allow only the intended frontend origins on the API. Cross-origin requests need GET, POST, PUT, PATCH, OPTIONS and the Authorization, Content-Type and Idempotency-Key headers. Expose request ID headers for diagnostics. Configure the media bucket for the intended origins, PUT and Content-Type. The browser must also be able to read authorized evidence photos. The static host must return JSON for config.json and avoid stale caching of this file.

## Sign-in and permissions

Open /signin/ with an onboarded account. Amplify uses username and password SRP, in-memory token storage and fetchAuthSession. Exactly one supported group is expected among kitchen, donor, admin, volunteer, shelter and recovery. Additional MFA, password-change or account-confirmation challenges are surfaced as unmet steps. A challenge completion interface is outside this build. Hard reloads require a new sign-in. Sign out before leaving a shared computer.

The access token supplies the role. No URL, demo selector or ID token grants authority. GET /health validates authentication before records load. Membership, service area, current organization, assignment, donor verification, claim revocation and record ownership remain server checks. A 401 or 403 from the API clears the active workspace. An expired storage PUT is handled separately. Volunteers receive scoped operations without a separate impact call. No record data enters the service worker cache.

## Implementation

- components/Mode.tsx chooses the workspace. components/Live.tsx is lazy loaded only for API workspaces. It uses the existing layout, navigation rail, metrics and forms. Demo-specific components retain the complete simulation.
- contract.json contains the extracted reference schemas and route metadata. lib/generated.ts defines validators and the route registry. Run node scripts/contract.cjs and then npx prettier --write lib/generated.ts after updating the snapshot. Check route order against the operation names in the generator. Run tests before publishing. lib/contracts.ts exposes Input and Result types, history, review, weight and trip guards. lib/types.ts holds local display and replay models.
- lib/transport.ts uses exact success codes, validates both directions and rejects unknown payload fields. It omits cursor, sends zone only when supported and uses integer grams. lib/units.ts handles exact decimal digit conversion. Datetime fields accept UTC values and serialize to seconds with Z. Calendar service dates remain dates.
- All POST, PATCH and PUT requests to the API use JSON and a new operation key. Identical concurrent submissions share one request. For uncertain results, retry unchanged in the same tab and authenticated session. The client reuses the serialized body, URL and key. A successful response closes the operation. A changed payload starts a separate operation. Retry records are in memory. After reloading, verify the server state before submitting again.
- Errors include status, backend code, message and request ID where available. Gateway and storage responses can be non-JSON. No automatic write retry occurs. A 409 displays the returned cause and reloads scoped data. Review changes before submitting again. If a batch version changed, use Reload evidence to compare the draft with the new details. Propose a fresh route after a reservation conflict. An unsuccessful refresh after a completed action blocks further edits until Refresh succeeds.
- The client limits UTF-8 JSON to 64,000 bytes. For a photo it requests an upload ID with mime and sizeBytes, checks expiry and sends the original File using only its content type to the returned HTTPS URL. The uploaded ID is reused for a retry of the same selected File. On PUT failure, retry for a fresh URL. For an expired evidence image, use Reload evidence.
- Service records can be entered before a forecast exists. Plans are proposals until an administrator reserves the returned ID and current batch version. Shelter receipts reference allocation IDs. The interface keeps collected and processed weights separate. See API_COMPATIBILITY_REPORT.md for missing backend fields and controls limited to the replay.

## Verify without AWS

Run npm test, npm run typecheck, npm run lint and npm run build. Serve the static export on localhost as described in README.md. Set CHROME to the full path of a compatible Chromium executable. The following test uses local request interception for config, synthetic authentication and API responses. The expected 409 and 500 messages are injected test cases.

```powershell
node --import tsx tests/api-browser.ts
node tests/browser.mjs
node tests/motion.mjs
node tests/profile.mjs
```

## Authorized staging checks still required

Verify real sign-in and the seeded flag for each role. Confirm CORS, access-token claim names and scope before enabling any writes. With explicit authorization for test data, record three prior services, request a forecast, submit an upload and a held batch, review evidence, propose and reserve a plan against a scoped request, test reassignment, then confirm only the owning shelter's allocation. Check duplicate rejection across sessions. Independently exercise recovery-only intake, collection and processing. Compare impact against receipts and measured weights. Confirm the byte limit and resolve documented schema discrepancies with the backend team. No live run is claimed here.
