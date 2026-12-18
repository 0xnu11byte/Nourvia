"""Dependency-free, bounded views for optional agent inspection and selection."""

import copy
import json

from .eligibility import prepare
from .planner import rank_key
from .schemas import InputError, validate_json


MAX_AGENT_CANDIDATES = 20
MAX_CONTEXT_BYTES = 131072


def objective_rank(plan):
    """The unchanged planner's objectives, excluding stable-ID tie breakers."""
    return rank_key(plan)[:3]


def build_agent_context(snapshot, plans, exclusions, policy):
    """Build copied, serializable views. No SDK, database, or caller object escapes.

    The caller has already independently validated every candidate. Candidates are
    bounded to the first 20 returned by the planner; default policy returns five.
    """
    if not plans:
        raise InputError("Agent selection requires a validated candidate")
    demands, volunteers, _, _, blockers = prepare(snapshot, policy)
    if blockers:
        raise InputError("Agent cannot inspect a blocked snapshot")
    candidates = plans[:MAX_AGENT_CANDIDATES]
    best = objective_rank(plans[0])
    allowed = [p["planId"] for p in candidates if objective_rank(p) == best]
    batch = snapshot["batch"]
    context = {
        "contextVersion": "1", "baselinePlanId": plans[0]["planId"],
        "selectablePlanIds": allowed,
        "candidateScope": {"returnedByPlanner": len(plans), "exposedToAgent": len(candidates)},
        "eligibleShelters": [
            {"requestId": d["request"]["id"], "shelterId": d["request"]["shelterId"],
             "eligibleMeals": d["limit"], "retainedAllocation": d["retained"],
             "requiredDietTags": d["request"]["requiredDietTags"],
             "excludedAllergens": d["request"]["excludedAllergens"],
             "openAt": d["request"]["openAt"], "closeAt": d["request"]["closeAt"]}
            for d in demands
        ],
        "availableVolunteers": [
            {key: v[key] for key in ("id", "capacityMeals", "availableFrom", "availableUntil",
                                     "handlingCapabilities", "claimVersion", "commitments")}
            for v in volunteers
        ],
        "candidates": [
            {"planId": p["planId"], "volunteerId": p["volunteerId"],
             "allocatedMeals": p["allocatedMeals"], "minimumSlackSeconds": p["minimumSlackSeconds"],
             "travelSeconds": p["travelSeconds"], "selectable": p["planId"] in allowed,
             "allocations": [{k: stop[k] for k in ("allocationRef", "requestId", "shelterId", "qty")}
                             for stop in p["stops"]]}
            for p in candidates
        ],
        "routeEvidence": {
            p["planId"]: {"plan": p, "validated": True, "snapshotAt": snapshot["snapshotAt"],
                          "evaluatedAt": snapshot["now"], "policyVersion": policy.version,
                          "pickupCutoffAt": batch["cutoffAt"], "useBy": batch["useBy"],
                          "servingSeconds": policy.serving_seconds, "bufferSeconds": policy.buffer_seconds,
                          "travelSource": snapshot["travel"]["source"], "travelAsOf": snapshot["travel"]["asOf"]}
            for p in candidates
        },
        "exclusionReasons": exclusions,
    }
    serialized = json.dumps(context, sort_keys=True, allow_nan=False)
    if len(serialized.encode("utf-8")) > MAX_CONTEXT_BYTES:
        raise InputError("Agent context exceeds its size limit")
    return copy.deepcopy(context)


def validate_decision(decision, allowed_ids):
    """Only an existing plan ID and a bounded explanation may cross back."""
    validate_json(decision, {
        "type": "object", "properties": {
            "planId": {"type": "string", "enum": list(allowed_ids)},
            "explanation": {"type": "string", "minLength": 1, "maxLength": 2000},
        }, "required": ["planId", "explanation"], "additionalProperties": False,
    })
    if not decision["explanation"].strip():
        raise InputError("Agent explanation is empty")
    return decision
