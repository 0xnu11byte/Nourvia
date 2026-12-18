"""Standalone CLI: python -m ml.ai_rescue demo"""

import argparse
import json
import os
import sys
from datetime import timedelta, timezone
from pathlib import Path

from .schemas import InputError, load_json, timestamp
from .service import propose_rescue


ROOT = Path(__file__).resolve().parent


def _time(value):
    return timestamp(value).astimezone(timezone(timedelta(hours=5, minutes=30))).strftime("%H:%M:%S IST")


def print_proposal(response):
    print(f"{response['requestId']}: {response['status']} [{response['generationMode']}]")
    print(response["summary"])
    if response["plans"]:
        plan = response["plans"][0]
        print(f"  Pickup complete: {_time(plan['pickupCompletedAt'])}")
        for stop in plan["stops"]:
            print(f"  {stop['shelterId']}: {stop['qty']} meals | arrival {_time(stop['arrivalAt'])}"
                  f" | handoff {_time(stop['handoffCompletedAt'])}"
                  f" | deadline evaluation {_time(stop['deadlineEvaluationAt'])}")
    print("  Exclusions: " + (", ".join(sorted({e["code"] for e in response["exclusions"]})) or "none"))
    if response["modelExplanation"]:
        print("  Optional model explanation (untrusted display text): " + response["modelExplanation"])
    for warning in response["warnings"]:
        print("  Warning: " + warning["code"])


def main(argv=None):
    parser = argparse.ArgumentParser(description="Nourvia standalone, proposal-only rescue planner")
    sub = parser.add_subparsers(dest="command", required=True)
    demo = sub.add_parser("demo", help="Run the fixed-clock synthetic rescue and cancellation scenarios")
    plan = sub.add_parser("plan", help="Evaluate one JSON snapshot")
    plan.add_argument("input", type=Path)
    smoke = sub.add_parser("bedrock-smoke", help="Opt-in live agent/tool smoke test using synthetic data")
    smoke.add_argument("--allow-billable", action="store_true", help="Explicitly authorize live Bedrock calls")
    smoke.set_defaults(bedrock=True)
    for command in (demo, plan, smoke):
        command.add_argument("--json", action="store_true", help="Print machine-readable output")
        if command is not smoke:
            command.add_argument("--bedrock", action="store_true", help="Opt in to potentially billed agent tool calling")
        command.add_argument("--model-id", default=os.environ.get("BEDROCK_MODEL_ID", "amazon.nova-lite-v1:0"))
        command.add_argument("--region", default=os.environ.get("AWS_REGION") or os.environ.get("AWS_DEFAULT_REGION", "us-east-1"))
        command.add_argument("--agent-timeout", type=float, default=20, help="Agent response deadline in seconds (0, 60]")
        command.add_argument("--max-model-calls", type=int, choices=range(1, 9), default=3)
        command.add_argument("--max-tool-calls", type=int, choices=range(1, 31), default=12)
    args = parser.parse_args(argv)
    if args.command == "bedrock-smoke" and not args.allow_billable:
        parser.error("bedrock-smoke requires --allow-billable; no AWS call was made")
    if not 0 < args.agent_timeout <= 60:
        parser.error("--agent-timeout must be in (0, 60]")
    adapter = None
    if args.bedrock:
        from .adapters.bedrock import BedrockStrandsAdapter
        from .adapters.read_only_tools import AgentLimits
        adapter = BedrockStrandsAdapter(model_id=args.model_id, region=args.region,
                                       timeout_seconds=args.agent_timeout,
                                       limits=AgentLimits(max_model_calls=args.max_model_calls,
                                                          max_tool_calls=args.max_tool_calls))
    try:
        if args.command == "plan":
            paths = [args.input]
        elif args.command == "bedrock-smoke":
            paths = [ROOT / "fixtures" / "volunteer_1_cancelled.json"]
        else:
            paths = [ROOT / "fixtures" / name for name in
                     ("initial_45_meals.json", "volunteer_1_cancelled.json", "delayed_trip.json")]
        responses = [propose_rescue(load_json(path), adapter=adapter) for path in paths]
    except (InputError, OSError) as exc:
        print(json.dumps({"error": "INVALID_INPUT", "message": str(exc)}), file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps(responses if args.command == "demo" else responses[0], indent=2))
    else:
        print("SYNTHETIC PROPOSALS ONLY: no approvals, reservations, assignments, or receipts are written.")
        for response in responses:
            print_proposal(response)
    if args.command == "bedrock-smoke" and responses[0]["generationMode"] != "MODEL_ASSISTED":
        print("Live agent smoke test did not succeed; the deterministic proposal remains available.", file=sys.stderr)
        return 3
    return 0
