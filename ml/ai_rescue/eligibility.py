"""Read-only eligibility and reservation accounting."""

from .schemas import timestamp


def issue(code, entity_id, message):
    return {"code": code, "entityId": entity_id, "message": message}


def fresh(value, now, seconds):
    return 0 <= (now - timestamp(value)).total_seconds() <= seconds


def prepare(snapshot, policy):
    """Return eligible demand records, volunteers, exclusions and blockers."""
    now = timestamp(snapshot["now"])
    batch = snapshot["batch"]
    exclusions, blockers, demands = [], [], []
    event = snapshot.get("cancellation")
    target = batch["available"]
    retained = []
    if not fresh(snapshot["snapshotAt"], now, policy.snapshot_max_age_seconds):
        blockers.append(issue("STALE_SNAPSHOT", snapshot["requestId"], "Refresh the authoritative snapshot."))
    if not fresh(snapshot["travel"]["asOf"], now, policy.travel_max_age_seconds):
        blockers.append(issue("STALE_TRAVEL_TIMES", "travel", "Refresh the travel matrix."))
    if batch["state"] != "APPROVED":
        blockers.append(issue("FOOD_NOT_APPROVED", batch["id"], "Only authoritative APPROVED batches are eligible."))
    if now >= timestamp(batch["useBy"]) or now > timestamp(batch["cutoffAt"]):
        exclusions.append(issue("FOOD_EXPIRED", batch["id"], "The pickup cutoff or use-by deadline has passed."))
        return [], [], target, exclusions, blockers
    if event:
        trip = [a for a in snapshot["allocations"] if a["tripId"] == event["tripId"]]
        target = sum(a["qty"] for a in trip if a["state"] not in ("DELIVERED", "RELEASED"))
        driver = next((v for v in snapshot["volunteers"] if v["id"] == event["volunteerId"]), None)
        if not trip or any(a["driverId"] != event["volunteerId"] for a in trip):
            blockers.append(issue("CANCELLATION_MISMATCH", event["eventId"], "Refresh the trip and cancellation event."))
        if (not event["claimRevoked"] or driver is None
                or driver["claimVersion"] != event["revokedClaimVersion"] + 1
                or timestamp(event["occurredAt"]) > now
                or timestamp(event["occurredAt"]) > timestamp(snapshot["snapshotAt"])):
            blockers.append(issue("CLAIM_NOT_REVOKED", event["eventId"], "Backend must revoke the old claim before replanning."))
        if any(a["state"] in ("IN_TRANSIT", "CUSTODY_HOLD") for a in trip):
            blockers.append(issue("CUSTODY_REVIEW_REQUIRED", event["tripId"], "Food in custody requires an authorized handoff or review."))
        retained = [a for a in trip if a["state"] in ("RESERVED", "CLAIMED")]
        if any(timestamp(a["holdUntil"]) <= now for a in retained):
            blockers.append(issue("RESERVATION_EXPIRED", event["tripId"], "Refresh or release expired reservations through the backend."))
        request_ids = [a["requestId"] for a in retained]
        if len(request_ids) != len(set(request_ids)):
            blockers.append(issue("UNSUPPORTED_RESERVATION_LAYOUT", event["tripId"], "v1 supports one retained allocation per request in a trip."))
    if blockers:
        return [], [], target, exclusions, blockers
    retained_by_request = {a["requestId"]: a for a in retained}
    for request in sorted(snapshot["requests"], key=lambda r: r["id"]):
        allocation = retained_by_request.get(request["id"])
        limit = (allocation["qty"] if allocation else 0) if event else request["openQty"]
        code = None
        if limit == 0:
            code = "NO_REMAINING_ALLOCATION" if event else "ZERO_DEMAND"
        elif not fresh(request["confirmedAt"], now, policy.demand_max_age_seconds):
            code = "STALE_DEMAND"
        elif timestamp(request["closeAt"]) <= now:
            code = "REQUEST_CLOSED"
        elif not set(request["requiredDietTags"]).issubset(batch["dietTags"]):
            code = "DIET_MISMATCH"
        elif request["excludedAllergens"] and not batch["allergenInfoComplete"]:
            code = "ALLERGEN_INFORMATION_MISSING"
        elif set(request["excludedAllergens"]) & set(batch["allergens"]):
            code = "ALLERGEN_CONFLICT"
        if code:
            exclusions.append(issue(code, request["id"], "Request is not eligible for this planning scope."))
            continue
        if limit < batch["portionIncrement"] or (allocation and limit % batch["portionIncrement"]):
            exclusions.append(issue("PORTION_INCREMENT", request["id"], "Demand cannot fit the required portion increment."))
            continue
        demands.append({"request": request, "limit": limit,
                        "allocationRef": allocation["id"] if allocation else f"proposed:{request['id']}",
                        "retained": allocation is not None,
                        "holdUntil": allocation["holdUntil"] if allocation else None})
    volunteers = []
    for volunteer in sorted(snapshot["volunteers"], key=lambda v: v["id"]):
        code = None
        if volunteer["cancelled"] or (event and volunteer["id"] == event["volunteerId"]):
            code = "VOLUNTEER_CANCELLED"
        elif not volunteer["available"]:
            code = "VOLUNTEER_UNAVAILABLE"
        elif not fresh(volunteer["lastSeen"], now, policy.location_max_age_seconds):
            code = "STALE_VOLUNTEER_LOCATION"
        elif volunteer["capacityMeals"] < batch["portionIncrement"]:
            code = "INSUFFICIENT_CAPACITY"
        elif not set(batch["handlingRequirements"]).issubset(volunteer["handlingCapabilities"]):
            code = "HANDLING_MISMATCH"
        elif timestamp(volunteer["availableUntil"]) <= now:
            code = "VOLUNTEER_SHIFT_ENDED"
        if code:
            exclusions.append(issue(code, volunteer["id"], "Volunteer is not eligible for this trip."))
        else:
            volunteers.append(volunteer)
    return demands, volunteers, target, exclusions, blockers
