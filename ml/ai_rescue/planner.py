"""Bounded deterministic enumeration for one batch and one driver per candidate."""

import hashlib
import itertools
import json

from .eligibility import issue, prepare
from .routing import RouteRejected, evaluate_route
from .schemas import timestamp


def fingerprint(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def rank_key(plan):
    return (-plan["allocatedMeals"], -plan["minimumSlackSeconds"], plan["travelSeconds"],
            plan["volunteerId"], tuple(s["requestId"] for s in plan["stops"]), plan["routeStartedAt"])


def feasible_plans(snapshot, policy):
    demands, volunteers, target, exclusions, blockers = prepare(snapshot, policy)
    result = {"target": target, "plans": [], "exclusions": exclusions + blockers,
              "blocked": bool(blockers), "searchComplete": True, "evaluatedRoutes": 0}
    if blockers or not target:
        return result
    found, rejection_codes = {}, set()
    increment = snapshot["batch"]["portionIncrement"]
    source_hash = fingerprint({"snapshot": snapshot, "policy": vars(policy)})
    # Each permutation defines an order and a subset. Fixed service times allow
    # filling quantities greedily in that order without invalidating its timing.
    for length in range(1, len(demands) + 1):
        for order in itertools.permutations(demands, length):
            for volunteer in volunteers:
                remaining = min(target, volunteer["capacityMeals"])
                stops = []
                for demand in order:
                    qty = min(demand["limit"], remaining) // increment * increment
                    if not qty or (demand["retained"] and qty != demand["limit"]):
                        continue
                    stops.append((demand, qty))
                    remaining -= qty
                if not stops:
                    continue
                start = max(timestamp(snapshot["now"]), timestamp(volunteer["availableFrom"]))
                # A preceding commitment may change the driver's location. Do not
                # invent that future location; only schedule from the supplied one.
                for departure in (start,):
                    if result["evaluatedRoutes"] >= policy.max_route_evaluations:
                        result["searchComplete"] = False
                        break
                    result["evaluatedRoutes"] += 1
                    try:
                        plan = evaluate_route(snapshot, volunteer, stops, departure, policy)
                    except RouteRejected as exc:
                        rejection_codes.add((exc.code, volunteer["id"]))
                        continue
                    plan["planId"] = "plan:" + fingerprint({"source": source_hash, "route": plan})[:24]
                    found[plan["planId"]] = plan
                if not result["searchComplete"]:
                    break
            if not result["searchComplete"]:
                break
        if not result["searchComplete"]:
            break
    result["plans"] = sorted(found.values(), key=rank_key)[:policy.max_results]
    result["exclusions"].extend(issue(code, driver, "One or more candidate routes failed this check.")
                                for code, driver in sorted(rejection_codes))
    uncertain = {"STALE_DEMAND", "STALE_VOLUNTEER_LOCATION", "ALLERGEN_INFORMATION_MISSING", "TRAVEL_TIME_MISSING"}
    if not result["plans"] and any(e["code"] in uncertain for e in result["exclusions"]):
        result["blocked"] = True
    if not result["searchComplete"]:
        result["exclusions"].append(issue("SEARCH_LIMIT_REACHED", "planner", "No optimality or global infeasibility claim is made."))
    return result
