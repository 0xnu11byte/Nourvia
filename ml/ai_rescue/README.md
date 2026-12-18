# AI Rescue Specialist

A standalone, proposal-only food rescue planner. Everything needed for local
development, synthetic demonstrations, contracts, and tests lives in this folder.
The default path uses only Python's standard library. It does not import or run
the backend, frontend, infrastructure, FastAPI, DynamoDB, Cognito, or AWS SDKs.

## Run from the repository root

Python 3.11 or later is required; development verification used Python 3.13.
No installation, credentials, environment file, server, or internet is needed.

```powershell
python -m ml.ai_rescue demo
python -m ml.ai_rescue demo --json
python -m ml.ai_rescue plan ml/ai_rescue/fixtures/volunteer_1_cancelled.json --json
python -m unittest discover -s ml/ai_rescue/tests -v
```

To verify that site packages are unnecessary, use:

```powershell
python -B -S -m ml.ai_rescue demo
python -B -S -m unittest discover -s ml/ai_rescue/tests -v
```

`-B` prevents Python bytecode files; `-S` disables site packages. The CLI prints
results to stdout and never edits fixture records. Invalid input/file errors exit
with code 2. Evaluated domain outcomes, including BLOCKED and NO_FEASIBLE_PLAN,
exit with code 0; automation should inspect the JSON status.

## Fixed-clock demonstration

The fixtures use December 17, 2026, 20:00 IST as a fictional clock. The module
does not compare them to the machine's current date. All timestamps in JSON are
UTC. These values simulate the implementation plan; they are not live records.

| Scenario | Expected proposal |
| --- | --- |
| Initial batch | Volunteer 1; B gets 30, C gets 15, A gets 0 |
| Volunteer 1 cancels at 20:08 | Volunteer 2; preserve the existing B/C allocation references |
| Replacement delayed eight minutes | Only B's 30 meals fit; 15 remain for coordinator review |

The approved batch contains 45 vegetarian meals. Volunteer 1 is initially
available; Volunteer 2 becomes available in the cancellation snapshot. Both
have capacity for 45 meals and insulated transport. Volunteer 2's approach is
four minutes and loading is three minutes, giving pickup completion at 20:15.

The replacement route is:

| Event | IST |
| --- | --- |
| Pickup completed/departure | 20:15 |
| B arrival / handoff completed | 20:27 / 20:30 |
| C arrival / handoff completed | 20:40 / 20:43 |
| C handoff + 15-minute serving allowance + 10-minute buffer | 21:08 |
| Approved use-by deadline | 21:15 |

Minimum food-deadline slack is 420 seconds. An eight-minute delay makes the
original complete route miss that deadline by one minute. The planner evaluates
alternatives and returns a partial proposal; it does not release C's reservation.

The source PDF's page 19 labels B confirmation at 20:27. Page 20 includes a
three-minute handoff. This module uses distinct arrival and completed-handoff
timestamps and follows page 20's route arithmetic. The serving allowance and
buffer are explicit demo policy, not independently inferred food-safety limits.

The CLI demonstrates proposed deliveries. It does not fabricate completed
deliveries, receipts, reservations, or approvals.

## Public Python interface

```python
import json
from pathlib import Path
from ml.ai_rescue import InputError, PlanningPolicy, propose_rescue

snapshot = json.loads(
    Path("ml/ai_rescue/fixtures/initial_45_meals.json").read_text(encoding="utf-8")
)
try:
    response = propose_rescue(snapshot)
except InputError as exc:
    print(f"Refresh or correct the input: {exc}")
else:
    print(response["status"], response["allocatedMeals"])
```

`propose_rescue(payload, *, policy=None, adapter=None) -> dict` is the integration
boundary. It copies input, validates it, returns a JSON-compatible result, and
does not mutate the caller's object. With no adapter, the same snapshot and policy
produce the same deterministic plan IDs and proposal. The optional agent may
choose a different equally ranked candidate. This is reproducibility, not durable
idempotency: the module stores nothing between calls.

See [the backend contract](contracts/backend-integration.md),
[input JSON Schema](contracts/input.schema.json), and
[output JSON Schema](contracts/output.schema.json). `schemas.py` defines the same
contracts in Python and validates their supported keywords without dependencies.
The JSON files conform to JSON Schema Draft 2020-12. Runtime timestamp validation
additionally restricts years to 2000 through 2100 and requires explicit offsets.

## Planning behavior

1. Require authoritative APPROVED food, consistent demand balances, and fresh data.
2. Filter requests by open quantity, diet, allergens, receiving hours, and freshness.
3. Filter drivers by availability, cancellation, location freshness, capacity,
   handling capability, and availability window.
4. Enumerate request subsets and orders for each eligible driver. Use directed
   travel durations; unknown legs are never treated as zero.
5. Include waiting, loading, handoffs, serving allowance and buffer. Check carrying
   capacity from pickup onward, receiving windows, cutoff, use-by, retained
   reservation expiry, availability, and conflicting commitments.
6. Rank by most meals, greatest minimum food-deadline slack, least travel, then
   stable IDs. Independently recompute each returned route before returning it.

All times and counts are calculated in Python. Food approval and deadline facts
come from the input. Missing mandatory fields raise `InputError`. Stale snapshots
and custody ambiguity return BLOCKED. Missing route/diet/location information
blocks affected candidates; another complete, valid candidate can still be returned.

`exclusions` includes rejected alternatives, so FEASIBLE may still contain a
FOOD_DEADLINE_MISSED reason for a different route. It is not a failure of the
selected route. `minimumSlackSeconds` measures food-use slack, not pickup or
receiving slack; those constraints are checked separately.

## Cancellation and custody

The cancellation fixture models the state *after* a coordinator revoked the old
claim, incremented the volunteer's `claimVersion`, and briefly retained B=30/C=15.
The input event contains the revoked version; the snapshot must contain exactly
that version plus one. Older/out-of-order events require a fresh snapshot.

During replanning, only that trip's retained, undelivered allocations are eligible.
They remain eligible even when `openQty` and batch `available` are zero. Unrelated
reservations and unreserved food are not borrowed. Retained allocations are kept
whole; a smaller replacement may include only a subset. The backend must handle
any remaining reservations explicitly.

DELIVERED allocations are never scheduled again. IN_TRANSIT or CUSTODY_HOLD
allocations block automatic replacement. Their food cannot be assumed to be back
at the donor. The module emits no release, transfer, receipt, or recovery writes.

## Phase 2: optional agentic inspection and selection

The deterministic planner and validation engine are unchanged. The optional
Strands agent now inspects read-only views and selects an existing candidate.
`propose_rescue` and both schema 1.0 JSON contracts remain backward compatible.
Existing custom `adapter.explain(plan)` integrations still work. A new adapter
can implement `select(context) -> {"planId": ..., "explanation": ...}` instead.

```mermaid
flowchart LR
    S[Trusted snapshot] --> P[Unchanged deterministic planner]
    P --> V[Independent route validation]
    V --> C[Bounded copied inspection views]
    C --> A[Strands agent with Nova on Bedrock]
    A --> T[Five read-only local tools]
    T --> A
    A --> G[Known ID and equal-rank checks]
    G --> R[Independent validation again]
    R --> O[Schema 1.0 proposal]
    A -. any failure .-> F[Original deterministic candidate]
    G -. rejected .-> F
    R -. rejected .-> F
    F --> O
```

The five tools are:

| Tool | Input | Result |
| --- | --- | --- |
| `inspect_eligible_shelters` | None | Eligible requests, meal limits, diet and receiving windows |
| `inspect_available_volunteers` | None | Eligible drivers, capacity, availability and commitments |
| `list_feasible_candidates` | None | Validated candidate IDs, allocations, scores and selectable flags |
| `get_route_evidence` | Exact `plan_id` | Validated schedule, loads, deadlines, policy allowances and travel source |
| `get_exclusion_reasons` | None | Eligibility and rejected-route reasons |

Tools return copies from a request-local context. They expose no network, database,
file, approval, reservation, or mutation capabilities. They cannot accept new food
facts, quantities, policy settings, or deadlines. Invalid arguments and unknown
tools/IDs latch a failure: a later valid-looking model answer cannot recover the run.
The agent must list candidates and inspect the selected candidate's evidence.

An agent-selected candidate must tie the deterministic best on all three substantive
objectives: allocated meals, minimum food-deadline slack, and travel seconds. ID/order
fields are deterministic tie breakers, not additional optimization objectives.
Lower-ranked routes can be inspected but cannot be selected. Only already returned
candidates are eligible; the model cannot expand the planner's search. Agent views
expose at most 20 returned candidates; the default planner returns five.

The final model response may contain only `planId` and `explanation`. The service
keeps its own allowlist, retrieves the original candidate, and validates it again.
All returned quantities and times come from that original candidate, never the
model. The selected candidate is placed at `plans[0]`, preserving existing callers.
`summary`, `expiresAt`, and selection fields reflect that candidate. Any failure
returns the original deterministic proposal with `DETERMINISTIC_FALLBACK`.

Default bounds are three model calls, 12 tool executions, 800 output tokens per
model call, 128 KiB of context, 32 KiB per tool result, and a 20-second worker response
deadline. Short process cleanup follows a timeout. Counters are protected for
parallel tool execution. Hooks reject excess calls and failed tools; SDK HTTP
retries are disabled and no application retry or output-repair loop is added.
SDK incompatibility fails closed. Model text remains untrusted display content.

## Optional setup and live smoke test

Offline commands above need no installation. To prepare a separate environment
for live tool calling, run from the repository root:

```powershell
python -m venv ml/ai_rescue/.venv
ml/ai_rescue/.venv/Scripts/python.exe -m pip install --upgrade "./ml/ai_rescue[bedrock]"
```

The optional dependency ranges are compatibility targets, not a verified lockfile.
Pin resolved versions after a successful live smoke test. The implementation was
checked against official SDK documentation and tested with SDK-shaped mocks;
live AWS access was not invoked as part of Phase 2 verification.

Use standard AWS credential handling (for example an existing `AWS_PROFILE` or
runtime role). No credentials are stored in the module or passed in tool data.
Explicit region/model arguments take priority; environment defaults are
`BEDROCK_MODEL_ID`, `AWS_REGION`, then `AWS_DEFAULT_REGION`, with fallback values
`amazon.nova-lite-v1:0` and `us-east-1`. Verify account access and the model or
inference-profile ID appropriate to the chosen region. `.env.example` is not loaded.

**The following command invokes potentially billable services. Run only after
authorizing live AWS usage:**

```powershell
ml/ai_rescue/.venv/Scripts/python.exe -m ml.ai_rescue bedrock-smoke --allow-billable --region us-east-1 --model-id amazon.nova-lite-v1:0 --json
```

This uses the synthetic cancellation fixture. Exit 0 requires MODEL_ASSISTED,
including successful candidate/evidence tool inspection; exit 3 means the agent
failed and the deterministic fallback was returned. Without `--allow-billable`,
the command exits 2 before constructing the adapter. A fallback is not reported
as a successful live smoke test.

After authorization, the existing commands also support `--bedrock`:

```powershell
python -m ml.ai_rescue plan ml/ai_rescue/fixtures/volunteer_1_cancelled.json --bedrock --json
python -m ml.ai_rescue demo --bedrock --agent-timeout 30 --max-model-calls 3 --max-tool-calls 12
```

The demo makes a separate optional invocation for each of its three scenarios.
Without `--bedrock`, those commands remain fully offline. Hard configuration bounds
are eight model calls, 30 tool executions, and a 60-second response deadline.

```python
from ml.ai_rescue import propose_rescue
from ml.ai_rescue.adapters.bedrock import BedrockStrandsAdapter
from ml.ai_rescue.adapters.read_only_tools import AgentLimits

if __name__ == "__main__":
    # snapshot is a loaded, authoritative dict; this is a live opt-in call.
    adapter = BedrockStrandsAdapter(
        region="us-east-1", model_id="amazon.nova-lite-v1:0",
        timeout_seconds=20, limits=AgentLimits(max_model_calls=3, max_tool_calls=12),
    )
    result = propose_rescue(snapshot, adapter=adapter)
```

AWS/Strands imports occur only in the opt-in worker. Missing packages/credentials,
model errors, bad tool calls, invalid selections and timeouts all preserve the
deterministic fallback. If a host restricts child processes, omit the adapter or
provide a separately bounded implementation. Windows executable callers require
the `if __name__ == "__main__"` guard; the CLI already has it. The legacy
`BedrockStrandsAdapter.explain(plan)` remains an explanation-only interface.

API choices were verified against official documentation:

- [Strands custom tools](https://strandsagents.com/latest/documentation/docs/user-guide/concepts/tools/custom-tools/): typed function tools.
- [Strands hooks](https://strandsagents.com/latest/documentation/docs/user-guide/concepts/agents/hooks/): registration, model/tool events and cancellation.
- [Strands Bedrock provider](https://strandsagents.com/latest/documentation/docs/user-guide/concepts/model-providers/amazon-bedrock/): model/region and Botocore configuration.
- [Bedrock Converse](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_Converse.html): model IDs and tool configuration.
- [Boto3 credentials](https://docs.aws.amazon.com/boto3/latest/guide/credentials.html): standard credential resolution.

## Tests and current scope

The standard-library suite includes 50 named routing/input cases, the fixed-clock
demo, cancellation and replay cases, 20 injected model failures, 150 seeded
invariant scenarios, contract validation, and subprocess CLI checks with site
packages disabled. Core tests remove AWS environment variables and block socket
connections. No live AWS test is part of the default run.

`tests/test_rescue.py` preserves all original 80 tests. Phase 2 adds
`tests/test_agentic.py` for mocked tool loops, equal-rank selection, immutable
views, invalid and hostile tool inputs, strict output validation, call/size
budgets, timeout fallback, schema compatibility and smoke-command opt-in behavior.
Run both normal and isolated suites from the repository root:

```powershell
python -B -m unittest discover -s ml/ai_rescue/tests -v
python -B -S -m unittest discover -s ml/ai_rescue/tests -v
```

Scope is one batch, one pickup, and one volunteer per candidate plan, with up to
eight requests and 20 volunteers. Multiple returned plans are alternatives, not
simultaneous assignments. The search evaluates at most 5,000 routes and returns
the best five by default. If truncated, `searchComplete=false`; do not infer
global optimality or infeasibility. Even a complete search is limited to this
documented model, not a fleet-wide optimizer.

Trips start at the later of `now` and the driver's `availableFrom`, from the supplied
location. Conflicting commitments are rejected. The planner does not assume a
driver's location after another job, schedule multiple trips, add a return leg,
calculate live traffic, infer allergen absence, or split retained allocation IDs.
Meal capacity is supplied as remaining transport capacity by the caller.

Future integration must supply fresh trusted records and handle concurrency,
reservations, claim expiry, authorization, receipts, recovery, and idempotency.
Those boundaries are documented; they do not block local development or testing.
