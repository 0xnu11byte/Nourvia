"""Rebuild a proposed route from authoritative inputs before returning it."""

from .eligibility import prepare
from .routing import evaluate_route
from .schemas import InputError, PLAN, timestamp, validate_json


def validate_plan(plan, snapshot, policy):
    validate_json(plan, PLAN)
    demands, volunteers, target, _, blockers = prepare(snapshot, policy)
    if blockers:
        raise InputError("Snapshot is blocked")
    by_request = {d["request"]["id"]: d for d in demands}
    by_volunteer = {v["id"]: v for v in volunteers}
    if plan["volunteerId"] not in by_volunteer:
        raise InputError("Unknown or ineligible volunteer")
    if any(s["requestId"] not in by_request for s in plan["stops"]):
        raise InputError("Unknown or ineligible request")
    if sum(s["qty"] for s in plan["stops"]) > target:
        raise InputError("Proposal exceeds eligible supply")
    rebuilt = evaluate_route(snapshot, by_volunteer[plan["volunteerId"]],
                             [(by_request[s["requestId"]], s["qty"]) for s in plan["stops"]],
                             timestamp(plan["routeStartedAt"]), policy)
    if {k: v for k, v in plan.items() if k != "planId"} != rebuilt:
        raise InputError("Proposal times, quantities or references differ from validation")
    return True
