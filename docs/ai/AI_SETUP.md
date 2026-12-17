# Local setup and connectivity

Use Node.js >=24 (both apps). From repo root use two terminals.

Frontend:
```powershell
cd apps/web
npm.cmd ci
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run dev
```

Backend:
```powershell
cd backend
npm.cmd ci
npm.cmd test
npm.cmd run build:lambda
npm.cmd run ai:local
```

The mock API is an isolated localhost CLI harness with synthetic users
admin/kitchen/donor/shelter/volunteer/recovery. It uses the real Lambda
handler plus test ledger; no production JWT bypass. Restart clears its data.
It rejects browser Origin headers. The browser's default mock mode instead
uses the existing replay.

```powershell
$headers = @{ "X-Demo-Role"="kitchen"; "Idempotency-Key"=[guid]::NewGuid().ToString() }
$body = @{message="Forecast 200 registrations"; draft=@{serviceDate="2026-02-01";slot="dinner";registered=200;menu=@("rice","dal")}} | ConvertTo-Json -Depth 8
$r = Invoke-RestMethod -Uri "http://127.0.0.1:8787/ai/chat" -Method Post -ContentType "application/json" -Headers $headers -Body $body
$headers["Idempotency-Key"]=[guid]::NewGuid().ToString()
Invoke-RestMethod -Uri "http://127.0.0.1:8787/ai/proposals/$($r.proposal.id)/confirm" -Method Post -Headers $headers -ContentType "application/json" -Body '{}'
```

Bedrock connectivity (optional billable AWS invocation, not yet executed).
Use your existing authorized AWS profile, never paste credentials in repo.
The default Amazon Nova Lite EU inference profile is configurable.
```powershell
cd backend
$env:NOURVIA_AI_MODE="bedrock"
$env:NOURVIA_BEDROCK_REGION="eu-north-1"
$env:NOURVIA_BEDROCK_MODEL_ID="eu.amazon.nova-lite-v1:0"
$env:NOURVIA_BEDROCK_CHECK="yes"
npm.cmd run ai:check
npm.cmd run ai:check -- "C:\path\to\consented-food-image.jpg"
Remove-Item Env:NOURVIA_BEDROCK_CHECK
```
A successful check means text/image structured output parsed. It does not
measure image accuracy, certify food, or test production Cognito/S3.
Settings: NOURVIA_AI_ENABLED=true; NOURVIA_AI_MODE=mock|bedrock; model ID
and region above; NOURVIA_AI_TIMEOUT_MS (1000–10000; default 8500);
NOURVIA_AI_MAX_OUTPUT_TOKENS (100–1000, default 600);
NOURVIA_AI_PROPOSAL_TTL_SECONDS (30–240, default 180);
NOURVIA_AI_MAX_MODEL_CALLS (1–3, default 3);
NOURVIA_AI_MAX_RETRIES (0–1, default 1).
Switch off backend with disabled stack mode. Frontend API mode:
novaEnabled=false in public/config.json; mock build flag NEXT_PUBLIC_NOVA_ENABLED=false.
