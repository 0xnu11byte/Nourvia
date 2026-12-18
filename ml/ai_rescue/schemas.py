"""JSON Schema contracts and a dependency-free validator for their used keywords.

The exported schemas are standard Draft 2020-12 JSON Schemas. This validator is
deliberately limited to the keywords generated here, not a general schema engine.
"""

import copy
import json
import re
from datetime import datetime, timezone
from pathlib import Path


class InputError(ValueError):
    """Malformed or contradictory input; the caller must fix or refresh it."""


def obj(properties, optional=()):
    return {"type": "object", "properties": properties,
            "required": [k for k in properties if k not in optional],
            "additionalProperties": False}


def array(items, maximum=1000):
    return {"type": "array", "items": items, "maxItems": maximum}


def enum(*values):
    return {"type": "string", "enum": list(values)}


TEXT = {"type": "string", "minLength": 1, "maxLength": 200}
IDENT = {"type": "string", "pattern": r"^[A-Za-z0-9_.:-]{1,100}$"}
TIME = {"type": "string", "format": "date-time"}
COUNT = {"type": "integer", "minimum": 0, "maximum": 1000000}
DURATION = {"type": "integer", "minimum": 0, "maximum": 86400}
VERSION = {"type": "integer", "minimum": 0}
BOOL = {"type": "boolean"}
TAGS = {**array(IDENT, 30), "uniqueItems": True}
WINDOW = obj({"start": TIME, "end": TIME})
ISSUE = obj({"code": IDENT, "entityId": TEXT, "message": {"type": "string"}})

BATCH = obj({
    "id": IDENT, "state": enum("HOLD", "APPROVED", "REJECTED", "EXPIRED"),
    "available": COUNT, "reserved": COUNT, "unit": enum("MEALS"),
    "portionIncrement": {"type": "integer", "minimum": 1, "maximum": 1000000},
    "dietTags": TAGS, "allergens": TAGS, "allergenInfoComplete": BOOL,
    "handlingRequirements": TAGS, "location": IDENT, "readyAt": TIME,
    "cutoffAt": TIME, "useBy": TIME, "loadingSeconds": DURATION, "version": VERSION,
})
REQUEST = obj({
    "id": IDENT, "shelterId": IDENT, "location": IDENT,
    "requested": COUNT, "received": COUNT, "reserved": COUNT, "openQty": COUNT,
    "requiredDietTags": TAGS, "excludedAllergens": TAGS,
    "openAt": TIME, "closeAt": TIME, "confirmedAt": TIME,
    "handoffSeconds": DURATION, "version": VERSION,
})
VOLUNTEER = obj({
    "id": IDENT, "available": BOOL, "cancelled": BOOL, "capacityMeals": COUNT,
    "location": IDENT, "lastSeen": TIME, "availableFrom": TIME, "availableUntil": TIME,
    "handlingCapabilities": TAGS, "commitments": array(WINDOW, 30),
    "claimVersion": VERSION,
})
ALLOCATION = obj({
    "id": IDENT, "batchId": IDENT, "requestId": IDENT, "tripId": IDENT,
    "driverId": IDENT, "qty": {**COUNT, "minimum": 1},
    "state": enum("RESERVED", "CLAIMED", "IN_TRANSIT", "CUSTODY_HOLD", "DELIVERED", "RELEASED"),
    "holdUntil": TIME, "version": VERSION,
})
CANCELLATION = obj({
    "eventId": IDENT, "tripId": IDENT, "volunteerId": IDENT, "occurredAt": TIME,
    "revokedClaimVersion": VERSION, "claimRevoked": BOOL,
})
INPUT_SCHEMA = {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "title": "Nourvia Rescue Snapshot v1",
    **obj({
        "schemaVersion": enum("1.0"), "requestId": IDENT, "snapshotAt": TIME,
        "now": TIME, "simulated": BOOL, "batch": BATCH,
        "requests": array(REQUEST, 8), "volunteers": array(VOLUNTEER, 20),
        "travel": obj({"asOf": TIME, "source": TEXT,
                       "legs": array(obj({"from": IDENT, "to": IDENT, "seconds": DURATION}), 1000)}),
        "allocations": array(ALLOCATION, 100), "cancellation": CANCELLATION,
    }, optional=("cancellation",)),
}
STOP = obj({
    "allocationRef": IDENT, "requestId": IDENT, "shelterId": IDENT, "qty": COUNT,
    "arrivalAt": TIME, "handoffStartedAt": TIME, "handoffCompletedAt": TIME,
    "deadlineEvaluationAt": TIME, "slackSeconds": {"type": "integer", "minimum": 0},
    "onboardAfter": COUNT,
})
PLAN = obj({
    "planId": IDENT, "volunteerId": IDENT, "claimVersion": VERSION,
    "routeStartedAt": TIME, "pickupArrivalAt": TIME, "pickupCompletedAt": TIME,
    "completedAt": TIME, "allocatedMeals": COUNT, "travelSeconds": COUNT,
    "minimumSlackSeconds": {"type": "integer", "minimum": 0},
    "stops": array(STOP, 8), "retainedAllocationIds": array(IDENT, 100),
})
OUTPUT_SCHEMA = {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "title": "Nourvia Rescue Proposal v1",
    **obj({
        "schemaVersion": enum("1.0"), "requestId": IDENT, "snapshotAt": TIME,
        "evaluatedAt": TIME, "simulated": BOOL, "sourceFingerprint": TEXT,
        "policyVersion": TEXT, "expectedVersions": array(obj({"entity": TEXT, "version": VERSION})),
        "status": enum("FEASIBLE", "PARTIAL", "NO_FEASIBLE_PLAN", "BLOCKED"),
        "generationMode": enum("DETERMINISTIC", "MODEL_ASSISTED", "DETERMINISTIC_FALLBACK"),
        "targetMeals": COUNT, "allocatedMeals": COUNT, "unallocatedMeals": COUNT,
        "selectedPlanId": {"type": ["string", "null"]},
        "expiresAt": {"type": ["string", "null"], "format": "date-time"},
        "plans": array(PLAN), "exclusions": array(ISSUE, 10000),
        "searchComplete": BOOL, "evaluatedRoutes": COUNT,
        "summary": {"type": "string"}, "modelExplanation": {"type": ["string", "null"]},
        "warnings": array(ISSUE), "nextAction": enum("REVIEW_PROPOSAL", "REFRESH_INPUT", "COORDINATOR_REVIEW"),
    }),
}


def timestamp(value):
    if not isinstance(value, str) or not re.fullmatch(
        r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})", value
    ):
        raise InputError("Timestamp must be RFC3339 with an explicit timezone")
    try:
        result = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if not 2000 <= result.year <= 2100:
            raise ValueError("Year outside supported range 2000..2100")
        return result.astimezone(timezone.utc)
    except ValueError as exc:
        raise InputError(f"Invalid timestamp: {value}") from exc


def iso(value):
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def validate_json(value, schema, path="$"):
    kinds = schema.get("type", [])
    kinds = [kinds] if isinstance(kinds, str) else kinds
    matches = {"object": type(value) is dict, "array": type(value) is list,
               "string": type(value) is str, "integer": type(value) is int,
               "boolean": type(value) is bool, "null": value is None}
    if kinds and not any(matches[k] for k in kinds):
        raise InputError(f"{path}: expected {' or '.join(kinds)}")
    if "enum" in schema and value not in schema["enum"]:
        raise InputError(f"{path}: expected one of {schema['enum']}")
    if type(value) is dict:
        props = schema.get("properties", {})
        missing = set(schema.get("required", [])) - value.keys()
        extra = value.keys() - props.keys()
        if missing or (extra and schema.get("additionalProperties") is False):
            raise InputError(f"{path}: missing={sorted(missing)}, unexpected={sorted(extra)}")
        for key, item in value.items():
            if key in props:
                validate_json(item, props[key], f"{path}.{key}")
    elif type(value) is list:
        if len(value) > schema.get("maxItems", float("inf")):
            raise InputError(f"{path}: too many items")
        for i, item in enumerate(value):
            validate_json(item, schema.get("items", {}), f"{path}[{i}]")
        if schema.get("uniqueItems") and len({json.dumps(v, sort_keys=True) for v in value}) != len(value):
            raise InputError(f"{path}: duplicate values")
    elif type(value) is str:
        if not schema.get("minLength", 0) <= len(value) <= schema.get("maxLength", float("inf")):
            raise InputError(f"{path}: invalid string length")
        if "pattern" in schema and not re.fullmatch(schema["pattern"], value):
            raise InputError(f"{path}: invalid identifier")
        if schema.get("format") == "date-time":
            timestamp(value)
    elif type(value) is int:
        if not schema.get("minimum", float("-inf")) <= value <= schema.get("maximum", float("inf")):
            raise InputError(f"{path}: number out of range")


def load_json(path):
    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                raise InputError(f"Duplicate JSON key: {key}")
            result[key] = value
        return result
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"), object_pairs_hook=pairs)
    except (json.JSONDecodeError, UnicodeError) as exc:
        raise InputError(f"Invalid JSON: {exc}") from exc


def parse_snapshot(payload):
    validate_json(payload, INPUT_SCHEMA)
    snap = copy.deepcopy(payload)
    for collection in ("requests", "volunteers", "allocations"):
        ids = [item["id"] for item in snap[collection]]
        if len(ids) != len(set(ids)):
            raise InputError(f"Duplicate IDs in {collection}")
    requests = {r["id"]: r for r in snap["requests"]}
    for request in requests.values():
        if request["requested"] - request["received"] - request["reserved"] != request["openQty"]:
            raise InputError(f"Request {request['id']}: contradictory openQty")
        if timestamp(request["openAt"]) >= timestamp(request["closeAt"]):
            raise InputError(f"Request {request['id']}: invalid receiving window")
    for volunteer in snap["volunteers"]:
        if timestamp(volunteer["availableFrom"]) >= timestamp(volunteer["availableUntil"]):
            raise InputError(f"Volunteer {volunteer['id']}: invalid availability window")
        for window in volunteer["commitments"]:
            if timestamp(window["start"]) >= timestamp(window["end"]):
                raise InputError("Invalid commitment window")
    batch = snap["batch"]
    if not timestamp(batch["readyAt"]) <= timestamp(batch["cutoffAt"]) <= timestamp(batch["useBy"]):
        raise InputError("Expected readyAt <= cutoffAt <= useBy")
    for allocation in snap["allocations"]:
        if allocation["requestId"] not in requests or allocation["batchId"] != batch["id"]:
            raise InputError("Allocation references an unknown request or batch")
    active = [a for a in snap["allocations"] if a["state"] not in ("DELIVERED", "RELEASED")]
    if sum(a["qty"] for a in active) > batch["reserved"]:
        raise InputError("Allocation quantities exceed batch reservations")
    for request in requests.values():
        if sum(a["qty"] for a in active if a["requestId"] == request["id"]) > request["reserved"]:
            raise InputError("Allocation quantities exceed request reservations")
    pairs = [(leg["from"], leg["to"]) for leg in snap["travel"]["legs"]]
    if len(pairs) != len(set(pairs)):
        raise InputError("Duplicate directed travel legs")
    return snap
