# Nourvia API routes

Use the `Endpoint` output from the deployed CloudFormation stack as the base URL. The [OpenAPI contract](../openapi.json) defines the request and response schemas and the roles permitted on each route.

## Authentication and requests

- Send `Authorization: Bearer <Cognito access token>` on protected routes, including `/health`. The backend checks your Cognito group against your active Nourvia membership and scopes access by role, organization, and service area.
- Send `Content-Type: application/json` on writes and a unique `Idempotency-Key` where the contract requires one. To retry the same operation, reuse the key, URL, and body. Reusing that key for the same operation with a different payload returns `409`.
- For requests that require `version`, send the latest version returned by the API. On a version conflict, reload the record before submitting a new action.
- Where `zone` is supported, use the exact service area assigned to the user, such as `Gwalior`. Omit `cursor` in this release.

```powershell
# Set $api to the stack's Endpoint output and $token to a Cognito access token.
$headers = @{ Authorization = "Bearer $token" }
Invoke-RestMethod -Uri "$api/health" -Headers $headers
Invoke-RestMethod -Uri "$api/operations?zone=Gwalior" -Headers $headers
```

## Account access

| Method | Route | Access | Request schema | Success and response |
| --- | --- | --- | --- | --- |
| POST | `/auth/login` | Public | `LoginInput` | `200 LoginResponse` · Cognito tokens or a challenge and session |
| POST | `/auth/challenge` | Public, Cognito session required | `LoginChallengeInput` | `200 LoginResponse` · Tokens or the next Cognito challenge |
| POST | `/auth/register` | Public | `RegistrationInput` | `201 RegistrationResponse` · Start email verification for a new partner |
| POST | `/auth/register/confirm` | Public, email code and password required | `RegistrationConfirmationInput` | `200 LoginResponse` · Create the membership and return role-scoped sign-in tokens |

For login, send `username` and `password`. Self-registered users put their registered email in `username`. Existing invited users can use their Cognito username. A successful login includes the `role`, `organization`, and `zone` from the active Nourvia membership. If Cognito returns a challenge, pass the returned `username`, `session`, and `challengeName` to `/auth/challenge` along with `response`. The response value is the new password for `NEW_PASSWORD_REQUIRED` or the authenticator code for `SOFTWARE_TOKEN_MFA`.

To register, send `email`, `password`, `organizationName`, and one of `donor`, `kitchen`, `shelter`, `volunteer`, or `recovery` as `role`. Send the returned `registrationId`, the six-digit email `code`, and the same `password` to `/auth/register/confirm`. After verification the backend creates a separate unverified organization in the configured `RegistrationZone` and returns a session. An operator still verifies organizations and registers their operational locations or recovery capacity when needed.

Administrator accounts are created by the AWS user pool operator. The operator invites the user in Cognito, assigns the `admin` group, and writes the membership using `scripts/onboard.ps1`. Keep access to those operations restricted to the account owner or explicitly delegated operators.

## Status and dashboards

| Method | Route | Roles | Success and response |
| --- | --- | --- | --- |
| GET | `/health` | All onboarded roles | `200 Health` · Authentication and seed status |
| GET | `/operations` | All onboarded roles | `200 Operations` · Scoped batches, requests, trips, recovery, events, and impact. Optional `zone`. |
| GET | `/impact` | `admin`, `shelter`, `donor`, `kitchen`, `recovery` | `200 Impact` · Delivered meals and separate collected and processed weights in grams |

## Kitchen services and forecasts

| Method | Route | Roles | Request schema | Success and response |
| --- | --- | --- | --- | --- |
| GET | `/services` | `kitchen` | Optional `zone` | `200 ServiceList` · Recorded meal services |
| POST | `/services` | `kitchen` | `ServiceInput` | `201 Ack` · Record service inputs and actuals |
| POST | `/forecasts` | `kitchen` | `ForecastInput` | `201 ForecastResult` · Forecast range, initial meal count, and reserve |

The forecast requires at least three comparable past services with recorded actuals in the same service slot.

## Donations, evidence, and review

| Method | Route | Roles | Request schema | Success and response |
| --- | --- | --- | --- | --- |
| GET | `/batches` | `donor`, `kitchen`, `admin` | Optional `zone` | `200 BatchList` · Visible surplus batches |
| POST | `/batches` | `donor`, `kitchen` | `BatchInput` | `201 BatchView` · Create a batch in `HOLD` |
| GET | `/batches/{id}` | `donor`, `kitchen`, `admin` | Batch ID | `200 BatchView` · Batch details and version |
| POST | `/uploads` | `donor`, `kitchen` | `UploadInput` | `201 UploadOutput` · Upload ID, presigned PUT URL, and expiry |
| POST | `/batches/{id}/evidence` | `donor`, `kitchen` | `EvidenceInput` | `200 Ack` · Update evidence while the batch awaits review |
| GET | `/batches/{id}/evidence` | `donor`, `kitchen`, `admin` | Batch ID | `200 EvidenceView` · Handling details and a temporary photo URL when available |
| GET | `/batches/{id}/reviews` | `donor`, `kitchen`, `admin` | Batch ID, optional `zone` | `200 ReviewList` · Review history |
| POST | `/batches/{id}/reviews` | `admin` | `ReviewInput` | `201 Ack` · Record a review decision |

For a photo, call `POST /uploads` with its MIME type and byte size, then `PUT` the raw file to the returned `putUrl` with the same `Content-Type`. The five-minute URL accepts JPEG, PNG, and WebP files up to 5 MB. Use the returned `id` as `uploadId` on `POST /batches` or `POST /batches/{id}/evidence`. Send the Nourvia bearer token to the API routes only.

For review, use `NEEDS_EVIDENCE`, `APPROVED`, `RECOVERY_ONLY`, or `DECLINED`. Approval requires complete handling and pickup details, a verified donor organization, and future `cutoffAt` and `useBy` times in that order.

## Shelter requests, dispatch, and delivery

| Method | Route | Roles | Request schema | Success and response |
| --- | --- | --- | --- | --- |
| POST | `/requests` | `shelter` | `RequestInput` | `201 RequestView` · Open a demand request |
| PATCH | `/requests/{id}` | `shelter` | `RequestUpdate` | `200 RequestView` · Update an existing request |
| POST | `/plans` | `admin` | `PlanInput` | `201 Plan` · Propose a dispatch for an eligible batch |
| POST | `/reservations` | `admin` | `ReserveInput` | `201 Ack` · Reserve a plan using its ID and the batch version |
| GET | `/trips/{id}` | `volunteer`, `admin`, `shelter` | Trip ID | `200 TripView` · Visible trip details |
| PUT | `/volunteers/me/availability` | `volunteer` | `ShiftInput` | `200 Ack` · Set availability and carrying capacity |
| POST | `/trips/{id}/{action}` | `volunteer`, `admin` | `TripInput` | `200 Ack` · Apply a trip action |
| POST | `/receipts` | `shelter` | `ReceiptInput` | `201 ReceiptView` · Confirm delivery for an allocation |

Volunteers use `accept` or `decline` on offers. Only the assigned volunteer can confirm `pickup`. The assigned volunteer or an admin can use `cancel` before pickup or `delay` in transit. Both actions require a `reason`.

## Material recovery

| Method | Route | Roles | Request schema | Success and response |
| --- | --- | --- | --- | --- |
| POST | `/recovery` | `admin` | `RecoveryInput` | `201 Ack` · Request recovery for a `RECOVERY_ONLY` batch |
| GET | `/recovery/{id}` | `recovery`, `admin` | Recovery ID | `200 RecoveryView` · Facility assignment and current state |
| POST | `/recovery/{id}/{action}` | `admin`, `recovery` | `RecoveryAction` | `200 Ack` · Apply a recovery action |

Use `accept`, `decline`, `collect`, or `process` for `{action}`. Supply a `reason` for `decline` and measured `grams` for `collect` and `process`. Processed weight cannot exceed collected weight.

## Errors

| Status | Meaning |
| --- | --- |
| `400` | Invalid data or a missing required header or field |
| `401` | Missing or invalid Cognito access token |
| `403` | The user's role, membership, or record scope does not permit the operation |
| `404` | Route or record unavailable |
| `409` | Current state or version prevents the operation, or the idempotency key was reused with a different payload |
| `413` | JSON request body exceeds 64,000 bytes |
| `500` | Unexpected backend failure |

Errors generated by the backend include `code`, `message`, and `requestId`. API Gateway and S3 can return their own error formats.

## NOVA (optional)

See [AI_API_CONTRACT](../../docs/ai/AI_API_CONTRACT.md). NOVA adds authenticated
POST /ai/chat, POST /ai/screen, POST /ai/proposals/{id}/confirm. Use the same
JSON and idempotency headers as other writes. AI disablement returns 503;
manual routes remain available. Review decisions cannot be confirmed by AI.
