"""Public integration boundary. Returns JSON-compatible proposals, never writes."""

import copy
from datetime import timedelta

from .agent_context import build_agent_context, objective_rank, validate_decision
from .eligibility import issue
from .planner import feasible_plans, fingerprint
from .policy import PlanningPolicy
from .schemas import OUTPUT_SCHEMA, iso, parse_snapshot, timestamp, validate_json
from .validation import validate_plan


def propose_rescue(payload, *, policy=None, adapter=None):
    """Plan from a plain dict; optional adapters inspect copied validated views.

    InputError means invalid input. Valid but infeasible/blocked inputs produce a
    typed domain response. No AWS imports, network access or persistence by default.
    Caller supplies trusted server time in payload['now']; demo time is synthetic.
    """
    policy = policy or PlanningPolicy()
    snapshot = parse_snapshot(payload)
    result = feasible_plans(snapshot, policy)
    plans = result["plans"]
    for plan in plans:
        validate_plan(plan, snapshot, policy)
    selected = plans[0] if plans else None
    explanation = None
    adapter_failed = False
    if adapter is not None and selected:
        try:
            if callable(getattr(adapter, "select", None)):
                context = build_agent_context(snapshot, plans, result["exclusions"], policy)
                # Keep the trusted allowlist separate from the adapter's copy.
                allowed_ids = list(context["selectablePlanIds"])
                decision = adapter.select(copy.deepcopy(context))
            else:
                # Phase 1 custom explain(plan) adapters remain supported.
                allowed_ids = [selected["planId"]]
                decision = adapter.explain(copy.deepcopy(selected))
            validate_decision(decision, allowed_ids)
            candidate = next(p for p in plans if p["planId"] == decision["planId"])
            if objective_rank(candidate) != objective_rank(plans[0]):
                raise ValueError("Agent selection must tie the deterministic best")
            validate_plan(candidate, snapshot, policy)
            explanation = decision["explanation"]
            selected = candidate
            # Preserve plans[0] == selectedPlanId for existing CLI/backend callers.
            # All other candidates retain their deterministic ordering.
            plans = [selected] + [p for p in plans if p["planId"] != selected["planId"]]
        except Exception:
            adapter_failed = True
            # No output fields or plans have been changed before full validation.
            selected = result["plans"][0]
            plans = result["plans"]
    total = selected["allocatedMeals"] if selected else 0
    if result["blocked"]:
        status = "BLOCKED"
    elif selected:
        status = "FEASIBLE" if total == result["target"] else "PARTIAL"
    elif not result["searchComplete"]:
        status = "BLOCKED"
    else:
        status = "NO_FEASIBLE_PLAN"
    now = timestamp(snapshot["now"])
    expiry = None
    if selected:
        expiry = min(now + timedelta(seconds=policy.proposal_ttl_seconds), timestamp(snapshot["batch"]["cutoffAt"]))
        held = set(selected["retainedAllocationIds"])
        for allocation in snapshot["allocations"]:
            if allocation["id"] in held:
                expiry = min(expiry, timestamp(allocation["holdUntil"]))
    versions = [{"entity": "batch:" + snapshot["batch"]["id"], "version": snapshot["batch"]["version"]}]
    versions += [{"entity": "request:" + r["id"], "version": r["version"]} for r in snapshot["requests"]]
    versions += [{"entity": "volunteer:" + v["id"], "version": v["claimVersion"]} for v in snapshot["volunteers"]]
    versions += [{"entity": "allocation:" + a["id"], "version": a["version"]} for a in snapshot["allocations"]]
    response = {
        "schemaVersion": "1.0", "requestId": snapshot["requestId"], "snapshotAt": snapshot["snapshotAt"],
        "evaluatedAt": iso(now), "simulated": snapshot["simulated"],
        "sourceFingerprint": fingerprint(snapshot), "policyVersion": policy.version,
        "expectedVersions": versions, "status": status, "generationMode": "DETERMINISTIC",
        "targetMeals": result["target"], "allocatedMeals": total, "unallocatedMeals": result["target"] - total,
        "selectedPlanId": selected["planId"] if selected else None,
        "expiresAt": iso(expiry) if expiry else None, "plans": plans,
        "exclusions": result["exclusions"], "searchComplete": result["searchComplete"],
        "evaluatedRoutes": result["evaluatedRoutes"],
        "summary": (f"Proposed {total} of {result['target']} meals. "
                    + (f"Volunteer {selected['volunteerId']}; minimum food-deadline slack {selected['minimumSlackSeconds']} seconds. "
                       if selected else "No validated route is proposed. ")
                    + "Backend validation and acceptance are required."),
        "modelExplanation": None, "warnings": [],
        "nextAction": "REVIEW_PROPOSAL" if selected else ("REFRESH_INPUT" if status == "BLOCKED" else "COORDINATOR_REVIEW"),
    }
    if explanation is not None and not adapter_failed:
        response["modelExplanation"] = explanation
        response["generationMode"] = "MODEL_ASSISTED"
    elif adapter_failed:
        response["generationMode"] = "DETERMINISTIC_FALLBACK"
        response["warnings"].append(issue("MODEL_UNAVAILABLE_OR_INVALID", "adapter", "Using the validated deterministic proposal."))
    validate_json(response, OUTPUT_SCHEMA)
    return response
