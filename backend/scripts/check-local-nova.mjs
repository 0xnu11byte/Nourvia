// Run in a second terminal against the local synthetic runner only.
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { isDeepStrictEqual } from "node:util";

async function post(path, body) {
  const res = await fetch("http://127.0.0.1:8787/ai/" + path, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      "Content-Type": "application/json",
      "X-Demo-Role": "kitchen",
      "Idempotency-Key": randomUUID(),
    },
    body: JSON.stringify(body),
  });
  const raw = await res.text();
  if (!res.ok) throw new Error("HTTP " + res.status + " " + raw.slice(0, 500));
  return JSON.parse(raw);
}

const draft = {
  serviceDate: "2026-02-01", slot: "dinner",
  registered: 200, menu: ["rice", "dal"],
};
console.log("Local synthetic kitchen. In Bedrock mode the first question may incur charges.");
const reply = await post("chat", {
  message: "Forecast dinner for 200 registrations on 2026-02-01. Menu: rice, dal",
  draft,
});
console.log("Assistant:", reply);
const p = reply.proposal;
if (p?.operation !== "forecast" || !p.id || !isDeepStrictEqual(p.data, draft)) {
  throw new Error("Expected an exact forecast draft. Nothing confirmed. Inspect the reply and server log.");
}
const cli = createInterface({ input: process.stdin, output: process.stdout });
let answer;
try {
  answer = await cli.question("Confirm this fictional forecast? Type YES to proceed: ");
} finally {
  cli.close();
}
if (answer.trim() === "YES") {
  const result = await post("proposals/" + encodeURIComponent(p.id) + "/confirm", {});
  const forecast = result.card?.data;
  console.log("Forecast:", forecast);
  if (result.intent !== "CONFIRMED" || !forecast?.forecastId || forecast.estimateSource !== "synthetic_ml_demo") {
    throw new Error("Expected the trained demonstration model. Check the artifact and fallback reason.");
  }
  const selectedId = forecast.forecastId;
  const why = await post("chat", { selectedId, message: "Explain this forecast" });
  const scenario = await post("chat", { selectedId, message: "What if I prepare 190 portions?" });
  if (why.selectedId !== selectedId || why.card?.data?.initial !== forecast.initial ||
      scenario.selectedId !== selectedId || scenario.card?.kind !== "what_if" || scenario.proposal) {
    throw new Error("Stored forecast or hypothetical comparison check failed.");
  }
  console.log("Explanation:", why.card.data.explanationFactors);
  console.log("What-if:", scenario.card.data);
  console.log("PASS: confirmed ML forecast, saved explanation and what-if. Check server logs for live inference.");
} else {
  console.log("Stopped without confirmation.");
}
