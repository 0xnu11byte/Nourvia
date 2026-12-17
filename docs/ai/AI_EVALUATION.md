# Evaluation — Phase 3

Executed with Node 24.24.0 in the isolated coding environment. No cloud
credentials, no model accuracy claims. Original project: backend 7/7,
frontend 50/50, typecheck/lint/static build passed before changes.

| Check | Observed result |
| --- | --- |
| Backend full suite | 117/117 pass |
| Frontend full suite | 52/52 pass |
| Frontend typecheck / lint | Pass |
| Next.js production static export | Pass, 10 generated pages |
| Backend Lambda source bundle | Pass |
| Image input suite | 30/30 synthetic byte/decoder checks |
| Route matrix | 50/50 (capacity, demand, windows) |
| Failure suite | 20/20 authorization, state and input failures |
| Converse adapter | 1 structured success, 5 bounded simulated model failures |
| Full replay | Backend and browser-demo reducer tests pass |
| Browser UI | 12/12 role/viewport combinations (1366px and 390px) passed in Chromium |
| Existing browser replay | Passed at 360px; all eight routes no horizontal overflow |
| Existing cinematic motion test | Pass, all 9 landing chapters and interaction checks |
| Landing profile smoke | LCP 520 ms, CLS 0.00143, sampled interaction 16–120 ms, JS 1,577,346 bytes in this run; concurrent runner and 2× throttle; not a production benchmark |
| Clean extracted source | Both npm ci installs, suites, frontend lint/typecheck/export and Lambda build completed; a test-only TS narrowing issue was fixed and rechecked |
| Local CLI HTTP | Mock forecast draft returned a server-generated proposal |
| Real Bedrock observations / AWS deployment | Not executed |

The routing matrix crosses 5 capacities × 5 demand values × 2 receiving
windows. No infeasible committed trips in this matrix. Separate original
and new replays cover dietary mismatch, held/expired routes, split stops,
cancellation, revoked claim, version conflict, partial/staggered receipts,
separate material processing and duplicate operations. The original
frontend acceptance tests remain intact.

30 image input cases: 10 high-contrast procedural patterns, 10 ambiguous
low-contrast patterns, 10 invalid inputs. Fixture images are not reviewer
labeled meals; classification accuracy and real scraps recognition are
unverified. Tests check safe decoding/re-encoding, rejection, authorization,
malformed output, and mandatory review; zero automatic approvals by design.
For visual evaluation, use the supplied consented assets and the connectivity
checker with reviewer labels offline. Do not use actual sensitive photos
without consent.

Run backend npm test and frontend npm test for reproducible results. For
browser UI after production build, serve apps/web/out on port 4173; supply
CHROME with an installed Chromium path and run node tests/nova-browser.mjs
and node tests/browser.mjs. Motion/profile tests are also retained and were executed. The profile is a single lab observation, not a comparative or production performance guarantee. A missing system Chromium binary initially blocked launch; a temporary standalone Chromium runner allowed the browser tests to run. It is not included in the product.
