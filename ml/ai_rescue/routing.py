"""Route scheduling with directed travel times and explicit custody timing."""

from datetime import timedelta

from .schemas import iso, timestamp


class RouteRejected(ValueError):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


def evaluate_route(snapshot, volunteer, stops, start, policy):
    """Evaluate fixed (eligible demand, quantity) stops; never infer missing travel.

    Capacity is measured in meals, service times are fixed per stop, and the route
    is one pickup followed by deliveries. No return leg is promised.
    """
    batch = snapshot["batch"]
    now = timestamp(snapshot["now"])
    legs = {(leg["from"], leg["to"]): leg["seconds"] for leg in snapshot["travel"]["legs"]}
    travel_seconds = 0

    def travel(origin, destination):
        nonlocal travel_seconds
        if origin == destination:
            return timedelta(0)
        if (origin, destination) not in legs:
            raise RouteRejected("TRAVEL_TIME_MISSING")
        seconds = legs[origin, destination]
        travel_seconds += seconds
        return timedelta(seconds=seconds)

    if not stops or start < max(now, timestamp(volunteer["availableFrom"])):
        raise RouteRejected("INVALID_ROUTE_START")
    total = sum(qty for _, qty in stops)
    if total > volunteer["capacityMeals"]:
        raise RouteRejected("CAPACITY_EXCEEDED")
    if any(type(qty) is not int or qty <= 0 or qty > demand["limit"]
           or qty % batch["portionIncrement"] for demand, qty in stops):
        raise RouteRejected("INVALID_ALLOCATION_QUANTITY")
    if any(d["retained"] and qty != d["limit"] for d, qty in stops):
        raise RouteRejected("PARTIAL_RETAINED_ALLOCATION")
    if len({d["request"]["id"] for d, _ in stops}) != len(stops):
        raise RouteRejected("DUPLICATE_STOP")
    pickup_arrival = start + travel(volunteer["location"], batch["location"])
    pickup = max(pickup_arrival, timestamp(batch["readyAt"])) + timedelta(seconds=batch["loadingSeconds"])
    if pickup > timestamp(batch["cutoffAt"]):
        raise RouteRejected("PICKUP_DEADLINE_MISSED")
    if any(d["holdUntil"] and pickup >= timestamp(d["holdUntil"]) for d, _ in stops):
        raise RouteRejected("RESERVATION_EXPIRED_BEFORE_PICKUP")
    current, location, onboard = pickup, batch["location"], total
    output = []
    for demand, qty in stops:
        request = demand["request"]
        arrival = current + travel(location, request["location"])
        handoff_start = max(arrival, timestamp(request["openAt"]))
        completion = handoff_start + timedelta(seconds=request["handoffSeconds"])
        if completion > timestamp(request["closeAt"]):
            raise RouteRejected("RECEIVING_WINDOW_MISSED")
        deadline_time = completion + timedelta(seconds=policy.serving_seconds + policy.buffer_seconds)
        slack = int((timestamp(batch["useBy"]) - deadline_time).total_seconds())
        if slack < 0:
            raise RouteRejected("FOOD_DEADLINE_MISSED")
        onboard -= qty
        output.append({"allocationRef": demand["allocationRef"], "requestId": request["id"],
                       "shelterId": request["shelterId"], "qty": qty,
                       "arrivalAt": iso(arrival), "handoffStartedAt": iso(handoff_start),
                       "handoffCompletedAt": iso(completion), "deadlineEvaluationAt": iso(deadline_time),
                       "slackSeconds": slack, "onboardAfter": onboard})
        current, location = completion, request["location"]
    if current > timestamp(volunteer["availableUntil"]):
        raise RouteRejected("VOLUNTEER_SHIFT_EXCEEDED")
    for commitment in volunteer["commitments"]:
        if start < timestamp(commitment["end"]) and current > timestamp(commitment["start"]):
            raise RouteRejected("VOLUNTEER_COMMITMENT_CONFLICT")
    return {"volunteerId": volunteer["id"], "claimVersion": volunteer["claimVersion"],
            "routeStartedAt": iso(start), "pickupArrivalAt": iso(pickup_arrival),
            "pickupCompletedAt": iso(pickup), "completedAt": iso(current),
            "allocatedMeals": total, "travelSeconds": travel_seconds,
            "minimumSlackSeconds": min(stop["slackSeconds"] for stop in output), "stops": output,
            "retainedAllocationIds": [d["allocationRef"] for d, _ in stops if d["retained"]]}
