# NOVA architecture

```mermaid
flowchart TD
 U["Six role dashboards"] --> C["Cognito HTTP API"]
 C --> S["NOVA supervisor"]
 S --> F["Forecast specialist"]
 S --> I["Screening specialist"]
 S --> R["Rescue specialist"]
 F --> T["Authorized tool registry"]
 R --> T
 I --> P["Private versioned S3"]
 I --> B["Bedrock Converse"]
 S --> B
 T --> W["Existing Workflow"]
 W --> D["DynamoDB ledger"]
 W --> L["AWS Location"]
 S --> H["Expiring proposal"]
 H --> W
```

Supervisor first detects common intents with bounded rules. Ambiguous or
draft-oriented queries in Bedrock mode use one structured classification
call with a limited set of scoped records, available schemas and untrusted
user text. The forecast specialist uses recorded comparable services and
existing forecast engine; ingredient arithmetic requires explicit recipe
measurements. Rescue uses the existing planner and action state machine;
no LLM chooses route quantities. Screening decodes a versioned evidence
object after authorization, checks byte/pixel bounds, strips metadata and
encodes at most 1024px JPEG for the Converse image block. A model observation
has no authority over a human review. Manual review is explicitly excluded
from the AI tool allowlist.

The proposal record is bound to sub, org, role and zone, server-generated
ID, action inputs, digest, expected record versions and short expiry.
Confirmation uses the same Cognito access token and only an ID plus empty
JSON. The original ledger transaction atomically changes proposal state,
domain records, idempotency record and event, subject to conditional versions.
A stale proposal cannot be silently recomputed. A route-plan preview creates
a non-reserved, expiring backend Plan record; it does not allocate food.

Frontend keeps up to eight turns in component memory and sends only selected
record reference, prior intent and current input. Real records are fetched
again per chat. Sign-out, role change and demo reset isolate the panel.
Proactive notices reflect actual role-scoped dashboard records; no polling
of Bedrock or synthetic emergency. Browser demo runs the same reducer.
No agents execute code, browse arbitrary URLs or call AWS outside the
allowlisted integration. No model training. The provider is one bounded
supervisor intent call plus deterministic specialists, not an autonomous
multi-agent loop.

Default maximum calls per inference 2 (one retry, within one 8.5s deadline),
600 output tokens. Malformed JSON, throttling, outages, authorization and
validation failures are explicit. Structured logs contain operation/model,
duration and token usage, not prompts, photo data, tokens or hidden reasoning.
CloudWatch existing log group is used; no external telemetry collector.
