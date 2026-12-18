# Backend integration contract, schema 1.0

The backend can import and call the module without changing its implementation.
It does not need an AI service endpoint or a second FastAPI application.

```python
from ml.ai_rescue import InputError, propose_rescue

def get_rescue_proposal(authoritative_snapshot: dict) -> dict:
    return propose_rescue(authoritative_snapshot)
```

The backend is responsible for mapping its persistence model into
`input.schema.json`. No DynamoDB AttributeValue wrappers, table keys, SDK
instances, Decimal counts, auth tokens, images, or frontend payloads are accepted
directly. Convert meal counts to integers without truncating fractional input.
Authenticate and authorize the actor before assembling a snapshot. Never accept
food approval, versions, or server time as authoritative just because a client
supplied them.

## Input semantics

| Field | Meaning |
| --- | --- |
| `schemaVersion` | Exactly `1.0` |
| `requestId` | Backend correlation/operation reference; not persisted by this module |
| `now` | Trusted current server time, or a labelled fixed demo clock |
| `snapshotAt` | Time the authoritative snapshot was assembled |
| `simulated` | Must be true for fixture runs; do not present their counts as real impact |
| `batch.available` | Unreserved approved meal portions available for a new plan |
| `batch.reserved` | Active reservations for this batch, including reservations in transit |
| `batch.cutoffAt` | Latest permitted pickup completion, inclusive; clarify this mapping with the workflow owner |
| `batch.useBy` | Deadline by which handoff + policy serving allowance + buffer must fit |
| `batch.readyAt` | Loading cannot start before this time |
| `requests[].openQty` | Exactly `requested - received - reserved`, nonnegative |
| `requests[].closeAt` | Latest completed handoff while the shelter is receiving |
| `volunteers[].capacityMeals` | Remaining transport capacity for this entire pickup, in meal portions |
| `volunteers[].claimVersion` | Current claim/reassignment version, supplied by the coordinator |
| `allocations` | Existing allocations for this batch; used for cancellation/custody accounting |
| `allocations[].holdUntil` | Retained reservation must remain valid strictly beyond pickup completion |
| `travel.legs` | Directed duration in seconds, including origin-to-pickup; no symmetric inference |

Required dietary tags must all be present in the batch. Excluded allergens must
not intersect batch allergens. When a request has allergen exclusions, incomplete
allergen information blocks that request. Missing dietary data is not guessed.

All identifiers use letters, digits, underscore, period, colon, or hyphen. All
timestamps require an explicit RFC3339 offset. UTC `Z` is preferred. Timestamps
must be between years 2000 and 2100. IDs must be unique within each entity list.
An `InputError` means a malformed or contradictory request; do not automatically
retry it unchanged. Runtime checks supplement JSON Schema with arithmetic and
cross-record validation.

## Output handling

| Status | Meaning |
| --- | --- |
| `FEASIBLE` | Selected route covers all target meals in this planning scope |
| `PARTIAL` | Selected route covers some target meals; remaining balance requires review |
| `NO_FEASIBLE_PLAN` | No supported route was found with complete-enough eligible facts |
| `BLOCKED` | Missing/stale/contradictory workflow state or incomplete search prevents a reliable no-plan decision |

Malformed inputs raise `InputError` rather than returning BLOCKED. No supply or
no outstanding allocations produces NO_FEASIBLE_PLAN with `targetMeals=0`.

`plans` is a ranked list of alternatives. Only `selectedPlanId` is recommended;
do not reserve every plan. `plans[0]` is always the selected candidate. The optional
agent may choose another returned candidate only when allocated meals, minimum
food-deadline slack, and travel seconds tie the deterministic best. Other plans
retain their deterministic order. `exclusions` includes failed alternatives, so a
successful response can include route rejection reasons. `generationMode` records
whether a model explanation was requested and validated. Model text never
authorizes an action. Render it as escaped text, and use structured fields for
the UI and all decisions.

`sourceFingerprint` and `planId` provide deterministic references, not signatures
or proof of freshness. `expectedVersions` includes batch, request, allocation, and
volunteer versions. `expiresAt` is advisory and never substitutes for revalidation.
`minimumSlackSeconds` is specifically food-use deadline slack.

The backend should store a trusted proposal or regenerate it; a client-supplied
plan ID alone is not sufficient authority. At acceptance, reload current state,
set a new server `now`, and rerun planning or route validation. Check approval,
inventory, demand, deadlines, location freshness, capacity, claim state, and all
versions again. A proposal may become infeasible before its advertised expiration.

## Reservations and cancellation

For new plans the allocation references `proposed:<requestId>` are local proposal
references only. The backend assigns durable allocation IDs during its own atomic
transaction. For the 45-meal split, it conditionally updates the batch and B/C
requests and creates two allocations. The transaction must also implement the
backend's idempotency record. A concurrent change to C must not partially reserve B.

For pre-pickup cancellation, provide an authoritative cancellation event plus the
updated snapshot after revoking the old claim. The event's `revokedClaimVersion`
must be exactly one less than the old driver's current `claimVersion`. It must
refer to the same trip and driver as the supplied allocations and cannot be later
than the snapshot. Old events, another driver's trip, or missing revocation block
replanning. This module does not persist or deduplicate event IDs.

Replanning consumes the original trip's retained quantities, not `openQty`. It
preserves existing allocation IDs and does not debit reservations a second time.
Only complete retained allocations are proposed in v1. Any omitted allocations
remain the backend's responsibility: retain, release, or review them explicitly.
Do not automatically release unrelated reservations. Refresh all balances after
your transaction before requesting another proposal.

If a trip has IN_TRANSIT or CUSTODY_HOLD food, the result is BLOCKED. Food already
collected cannot be reassigned as though it were still at the kitchen. Completed
allocations remain delivered and are not replanned. Recovery recommendations,
facility acceptance, disposal, and custody transfers belong to separate workflows.

## Suggested route mapping

| Existing planned route | Integration |
| --- | --- |
| `POST /plans` | Assemble snapshot and call `propose_rescue` |
| `POST /reservations` | Revalidate and atomically commit the selected proposal |
| `POST /trips/{id}/cancel` | Revoke claim, retain quantities briefly, assemble cancellation snapshot, call module |
| `POST /trips/{id}/pickup` | Verify live claim, server time, custody and deadline independently |
| `POST /receipts` | Recipient-authorized, idempotent settlement of one allocation |

There are deliberately no database clients, HTTP clients, auth middleware, or
business-state write callbacks in the deterministic module. The optional model
adapter inspects copied read-only views and returns a known, equally ranked plan
ID plus an untrusted explanation. The service resolves that ID from its own
candidate list and independently validates it again. No model-supplied quantities,
times or allocations are accepted. Backend deployment can omit the adapter.

The Python signature and input/output JSON schemas remain at version 1.0.
Existing custom `explain(plan)` adapters remain compatible and cannot select
another plan. New `select(context)` adapters use a private, bounded inspection
context; this is not an extension to the backend snapshot contract. Neither
adapter interface receives references to the authoritative caller's mutable state.
