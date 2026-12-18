"""Allowlisted local tools and budgets; importable without Strands or AWS."""

import copy
import json
import threading
from dataclasses import dataclass

from ..agent_context import MAX_CONTEXT_BYTES, validate_decision
from ..schemas import InputError, validate_json


class AgentRejected(ValueError):
    """Fail the entire optional run, retaining the deterministic baseline."""


@dataclass(frozen=True)
class AgentLimits:
    max_model_calls: int = 3
    max_tool_calls: int = 12
    max_output_tokens: int = 800
    max_tool_result_bytes: int = 32768

    def __post_init__(self):
        for name, upper in (("max_model_calls", 8), ("max_tool_calls", 30),
                            ("max_output_tokens", 2000), ("max_tool_result_bytes", 65536)):
            value = getattr(self, name)
            if type(value) is not int or not 1 <= value <= upper:
                raise ValueError(f"{name} must be an integer in 1..{upper}")


EMPTY_ARGUMENTS = {"type": "object", "properties": {}, "additionalProperties": False}
TOOL_ARGUMENTS = {
    "inspect_eligible_shelters": EMPTY_ARGUMENTS,
    "inspect_available_volunteers": EMPTY_ARGUMENTS,
    "list_feasible_candidates": EMPTY_ARGUMENTS,
    "get_route_evidence": {"type": "object", "properties": {
        "plan_id": {"type": "string", "minLength": 1, "maxLength": 100}},
        "required": ["plan_id"], "additionalProperties": False},
    "get_exclusion_reasons": EMPTY_ARGUMENTS,
}


class ReadOnlyRescueTools:
    """One request's copied context, read-only results, and latched failure state.

    Tools cannot accept new food facts, change policy, or recompute candidate
    quantities. A failed call poisons the run even if the model later recovers.
    The lock protects counters when the SDK executes tools concurrently.
    """

    def __init__(self, context, limits=None):
        self.limits = limits or AgentLimits()
        encoded = json.dumps(context, allow_nan=False)
        if len(encoded.encode("utf-8")) > MAX_CONTEXT_BYTES:
            raise AgentRejected("Agent context too large")
        self._context = json.loads(encoded)
        self._lock = threading.RLock()
        self.failed = False
        self.model_calls = 0
        self.tool_calls = 0
        self._listed_candidates = False
        self._inspected_plans = set()

    def reject(self, reason):
        with self._lock:
            self.failed = True
        raise AgentRejected(reason)

    def check_healthy(self):
        if self.failed:
            raise AgentRejected("An earlier agent/tool check failed")

    def before_model_call(self):
        with self._lock:
            self.check_healthy()
            if self.model_calls >= self.limits.max_model_calls:
                self.reject("Model call budget exceeded")
            self.model_calls += 1

    def validate_call(self, name, arguments):
        with self._lock:
            self.check_healthy()
            if type(name) is not str or name not in TOOL_ARGUMENTS:
                self.reject("Unknown tool")
            try:
                validate_json(arguments, TOOL_ARGUMENTS[name])
                if name == "get_route_evidence" and arguments["plan_id"] not in self._context["routeEvidence"]:
                    raise InputError("Unknown candidate ID")
            except (InputError, KeyError, TypeError):
                self.reject("Invalid tool arguments")

    def call(self, name, arguments):
        with self._lock:
            self.validate_call(name, arguments)
            if self.tool_calls >= self.limits.max_tool_calls:
                self.reject("Tool call budget exceeded")
            self.tool_calls += 1
            key = {"inspect_eligible_shelters": "eligibleShelters",
                   "inspect_available_volunteers": "availableVolunteers",
                   "list_feasible_candidates": "candidates",
                   "get_exclusion_reasons": "exclusionReasons"}.get(name)
            if name == "get_route_evidence":
                result = self._context["routeEvidence"][arguments["plan_id"]]
            else:
                result = self._context[key]
            if len(json.dumps(result).encode("utf-8")) > self.limits.max_tool_result_bytes:
                self.reject("Tool result exceeds size budget")
            if name == "list_feasible_candidates":
                self._listed_candidates = True
            elif name == "get_route_evidence":
                self._inspected_plans.add(arguments["plan_id"])
            return copy.deepcopy(result)

    def validate_final(self, decision):
        with self._lock:
            self.check_healthy()
            try:
                validate_decision(decision, self._context["selectablePlanIds"])
            except InputError:
                self.reject("Invalid or lower-ranked final selection")
            if not self._listed_candidates or decision["planId"] not in self._inspected_plans:
                self.reject("Agent must inspect candidates and the selected route evidence")
            return copy.deepcopy(decision)


def create_strands_tools(view, tool_decorator):
    """Use the documented @tool function API, with late SDK binding."""
    @tool_decorator
    def inspect_eligible_shelters() -> list:
        """Inspect eligible shelter requests and compatible meal limits. Read only."""
        return view.call("inspect_eligible_shelters", {})

    @tool_decorator
    def inspect_available_volunteers() -> list:
        """Inspect eligible volunteers, capacity and availability. Read only."""
        return view.call("inspect_available_volunteers", {})

    @tool_decorator
    def list_feasible_candidates() -> list:
        """Inspect validated candidate allocations and selectable flags. Never create a plan."""
        return view.call("list_feasible_candidates", {})

    @tool_decorator
    def get_route_evidence(plan_id: str) -> dict:
        """Inspect validated stop times, loads and deadline evidence for one known plan.

        Args:
            plan_id: An exact planId returned by list_feasible_candidates.
        """
        return view.call("get_route_evidence", {"plan_id": plan_id})

    @tool_decorator
    def get_exclusion_reasons() -> list:
        """Inspect exclusion reasons, including rejected alternatives. Read only."""
        return view.call("get_exclusion_reasons", {})

    return [inspect_eligible_shelters, inspect_available_volunteers, list_feasible_candidates,
            get_route_evidence, get_exclusion_reasons]
