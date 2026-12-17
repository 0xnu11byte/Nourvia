# Known limitations / external validation

- Live Cognito, AWS Location, S3 and Bedrock calls were not executed here.
  Real model access, inference-profile routing, permissions and cost require
  the backend owner's verification. The local provider tests simulate
  Converse outputs and errors, not AWS network behavior.
- 30 image cases are procedural JPEG/PNG patterns and malformed bytes;
  they exercise input handling, not meal recognition accuracy. No labeled
  reviewer meal dataset was supplied, so clear-meal/ambiguous/scraps
  classification, recall and false positive rates remain unverified.
  Photos cannot establish allergens, handling, shelf life or edibility.
- Image AI supports JPEG/PNG up to 5 MB and 8 megapixels. Original manual
  uploads still allow WebP. EXIF is stripped; orientation correction and
  face/text redaction are not implemented. Uploads need user consent.
  Applying a suggested dish name changes only the form field; original
  photo attachment remains a separate intake step.
- English is default; tested Hinglish intent and missing-input guidance
  cover common forecasting language, not complete multilingual translation.
- Some supported actions use an explicit schema-guided JSON draft editor
  in API mode, rather than a bespoke natural language form for every case.
  Mock conversation supports the core replay and not all arbitrary
  production edits. Existing manual controls remain available.
- Context is bounded to in-tab panel state, selected ID and previous intent.
  No lifelong or cross-device chat history. Proposals are ledger-backed.
- Existing planner is bounded deterministic matching, not global route
  optimization. It evaluates available capacity at preview and confirmation;
  availability is not assigned until a volunteer claims a trip. AWS Location
  accuracy and GSI timing are external constraints.
- No global S3 upload quota or model rate limiter added; monitor real usage
  and enforce account budgets. No streaming model responses.
- API mode disables/blocks on errors instead of falling back to fictional
  data. A provider outage leaves manual workflow controls intact.
