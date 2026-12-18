"""Explicit planning policy; food deadlines always come from the snapshot."""

from dataclasses import dataclass


@dataclass(frozen=True)
class PlanningPolicy:
    version: str = "rescue-v1"
    snapshot_max_age_seconds: int = 120
    demand_max_age_seconds: int = 3600
    location_max_age_seconds: int = 300
    travel_max_age_seconds: int = 3600
    serving_seconds: int = 900
    buffer_seconds: int = 600
    proposal_ttl_seconds: int = 60
    max_route_evaluations: int = 5000
    max_results: int = 5

    def __post_init__(self):
        for name, value in vars(self).items():
            if name == "version":
                if not isinstance(value, str) or not value:
                    raise ValueError("Policy version must be a non-empty string")
            elif type(value) is not int or value < 0:
                raise ValueError(f"{name} must be a nonnegative integer")
        for name in ("max_route_evaluations", "max_results", "proposal_ttl_seconds"):
            if getattr(self, name) == 0:
                raise ValueError(f"{name} must be positive")
