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
does not mutate the caller's object. The same snapshot and policy produce the
same deterministic plan IDs and proposal. This is reproducibility, not durable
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

## Optional Bedrock and Strands adapter

Install optional dependencies only when you want a live model explanation:

```powershell
python -m pip install "./ml/ai_rescue[bedrock]"
python -m ml.ai_rescue plan ml/ai_rescue/fixtures/volunteer_1_cancelled.json --bedrock
```

Alternatively install `strands-agents` and `boto3` into your chosen environment.
The package's optional ranges are compatibility targets, not a verified lockfile.
Pin the resolved versions after a successful live smoke test in the team's AWS
environment. No SDKs were needed for the offline implementation or tests.

Use the standard AWS credential chain and an authorized Bedrock runtime role.
The adapter defaults to `amazon.nova-lite-v1:0` in `us-east-1`. Override with
`--model-id`, `--region`, `BEDROCK_MODEL_ID`, or `AWS_REGION`. Verify model access
and the appropriate inference-profile ID for your account/region. Live invocations
may be billed. `.env.example` is documentation, not an automatically loaded file.

```python
from ml.ai_rescue import propose_rescue
from ml.ai_rescue.adapters.bedrock import BedrockStrandsAdapter

if __name__ == "__main__":
    # snapshot is an already loaded, authoritative dict
    result = propose_rescue(snapshot, adapter=BedrockStrandsAdapter())
```

The adapter receives a copy of the already selected plan, exposes no tools, and
asks Strands/Nova only for a JSON explanation tied to that plan ID. It cannot
select a different route or change quantities. Model text is untrusted display
content; never parse it as instructions, authorization, or a source of facts.

AWS/Strands imports occur only inside the opt-in child process. The adapter uses
short SDK timeouts and an overall 20-second response deadline, then terminates
the child if necessary. Missing packages, missing credentials, process restrictions,
model failures, or invalid responses yield DETERMINISTIC_FALLBACK with the same
validated plan. There is one application-level invocation and no application
retry. SDK/agent-internal behavior depends on the installed version; the process
deadline bounds the attempt. Native adapter process management and model parsing
are tested with fakes; live AWS access is not part of the offline test suite.

If a future host restricts child processes, use the deterministic function or
supply a separately bounded adapter. Executable callers using Windows spawn need
the `if __name__ == "__main__"` guard. The provided CLI already has it.

References used for adapter configuration:
[Strands Bedrock provider](https://strandsagents.com/latest/documentation/docs/user-guide/concepts/model-providers/amazon-bedrock/).

## Tests and current scope

The standard-library suite includes 50 named routing/input cases, the fixed-clock
demo, cancellation and replay cases, 20 injected model failures, 150 seeded
invariant scenarios, contract validation, and subprocess CLI checks with site
packages disabled. Core tests remove AWS environment variables and block socket
connections. No live AWS test is part of the default run.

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
