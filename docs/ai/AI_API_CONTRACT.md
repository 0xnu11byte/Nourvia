# AI API

Existing routes remain as in backend/docs/api-routes.md. The canonical
updated OpenAPI document is backend/openapi.json. All three added routes
use POST, JSON, Authorization Bearer Cognito access token and unique
Idempotency-Key. A retry must reuse key, URL and body.

| Route | Roles | Request |
|---|---|---|
| /ai/chat | All six | message; optional selectedId, priorIntent, reason, serviceDate, operation, draft, params |
| /ai/screen | donor, kitchen, admin | Exactly one batchId or uploadId; admin must use batchId |
| /ai/proposals/{id}/confirm | All six, proposal owner only | {} |

Response HTTP 200: intent, message, source, optional selectedId/id,
card {kind,data}, proposal {id,operation,data,params,expiresAt}.
Sources: backend, backend_planner, model_observation, mock_provider.
Proposal only means pending, **not executed**. Model output may request
a draft; validated backend data produces the actual proposal.
400 malformed inputs; 401 invalid token; 403 forbidden identity/role/tool;
404 missing scoped record; 409 stale, expired, duplicate fresh key or
illegal state; 413 payload too large; 503 AI disabled/provider unavailable.
Existing errors include code/message/requestId. All AI routes honor the
body-size limit. No public AI endpoint.

Example chat: {"message":"Prepare availability","operation":"updateAvailability","draft":{"available":true,"capacity":45}}
Example forecast: {"message":"Forecast dinner","draft":{"serviceDate":"2026-02-01","slot":"dinner","registered":200,"menu":["rice","dal"]}}
Example trip: {"message":"Prepare cancellation","operation":"changeTrip","draft":{"version":2,"reason":"Unavailable"},"params":{"id":"trip-id","action":"cancel"}}

Registry: only scoped reads and original forecast, service, batch creation,
evidence, request creation/update, plan/reserve, trip/availability, receipt,
recovery initiate/action tools. Review decision is manual only. The plan
preview is an internal existing non-reserving operation. Each proposal
uses its original OpenAPI schema; fixed allowlist also checks actor role.
Direct image file upload is handled by existing /uploads and presigned PUT,
then /ai/screen with uploadId; the API never accepts arbitrary remote URLs.

Frontend original generated contract snapshot remains for original 25
routes; lib/ai/types.ts validates the NOVA response envelope. Card data is
server-validated and rendered as escaped React text.
