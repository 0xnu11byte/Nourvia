// Projection only. Keep names, replay clocks and mock data out of the HTTP adapter.
import type { State } from "./types";
import type { Result } from "./contracts";
import { iso } from "./fixtures";
const at = (m: number) => iso(m).replace(".000Z", "Z");
const states: Record<string, Result<"trip">["state"]> = {
  Reserved: "OFFERED",
  Claimed: "CLAIMED",
  "In transit": "IN_TRANSIT",
  "Custody hold": "CUSTODY_HOLD",
  Delivered: "COMPLETED",
  Replanning: "CANCELLED",
  Released: "CANCELLED",
};
const stages: Record<string, Result<"recovery">["state"]> = {
  "Awaiting capacity": "REQUESTED",
  Scheduled: "ACCEPTED",
  Collected: "COLLECTED",
  Received: "COLLECTED",
  Processed: "PROCESSED",
  Rejected: "DECLINED",
  "Disposal recorded": "DECLINED",
};
import { toGrams } from "./units";
export function demoImpact(s: State): Result<"impact"> {
  return {
    mealsDelivered: Array.from(
      new Map(s.receipts.map((r) => [r.allocation, r.accepted])).values(),
    ).reduce((a, b) => a + b, 0),
    gramsCollected: [...s.archived, s.recovery].reduce(
      (n, x) => n + (x.collectedGrams ?? 0),
      0,
    ),
    gramsProcessed: [...s.archived, s.recovery].reduce(
      (n, x) => n + (x.processedGrams ?? 0),
      0,
    ),
  };
}
export function demoOperations(s: State): Result<"operations"> {
  const r = s.recovery;
  return {
    impact: demoImpact(s),
    batches: s.batches.map((b) => ({
      id: b.id,
      version: b.version,
      dish: b.serviceRef
        ? s.service?.menu || "Kitchen service"
        : "Catering meals",
      qty: b.qty,
      unit: "meal",
      state: (b.state === "Approved"
        ? "APPROVED"
        : b.state) as Result<"batch">["state"],
    })),
    requests: s.requests.map((x) => ({
      id: x.id,
      version: x.version,
      requested: x.requested,
      reserved: x.reserved,
      received: x.received,
      openQty: x.requested - x.received - x.reserved,
      state: x.requested === x.received ? "FULFILLED" : "OPEN",
    })),
    trips: Array.from(new Set(s.alloc.map((a) => a.tripId)), (id) => {
      const rows = s.alloc.filter((a) => a.tripId === id),
        t = rows.find((a) => a.state !== "Delivered") ?? rows[0];
      return {
        id,
        version: Math.max(...rows.map((a) => a.version)),
        state: states[t.state],
        claimUntil: at(t.claimUntil),
        route: {
          source: "matrix",
          pickupBy: at(t.cutoffAt),
          travelMinutes: 12 + 10 * (rows.length - 1),
          servingMinutes: 15,
          bufferMinutes: 10,
          slackMinutes: Math.max(0, t.claimUntil - 15 - s.delay),
        },
        stops: rows.map((a) => ({
          allocationId: a.id,
          requestId: a.req,
          eta: at(a.eta),
          qty: a.qty,
          handoffMinutes: 3,
        })),
      };
    }),
    recovery: [
      {
        id: r.id,
        version: r.version,
        material: r.material === "Prepared food" ? "prepared_food" : "produce",
        state: stages[r.state],
        estimatedGrams: toGrams(r.weightKg),
        collectedGrams: r.collectedGrams,
        processedGrams: r.processedGrams,
      },
    ],
    events: s.events.map((e, i) => ({
      id: "event-" + (s.events.length - i),
      type: e.tool.replace(/[^a-zA-Z0-9_-]/g, "_"),
      resourceId: e.actor,
      at: at(e.time),
      reason: e.result,
    })),
  };
}
