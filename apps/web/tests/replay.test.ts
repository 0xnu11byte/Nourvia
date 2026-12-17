import test from "node:test";
import assert from "node:assert/strict";
import { seed, sample, features } from "../lib/fixtures";
import { apply, active, open, impact, Command } from "../lib/api";
import type { Role } from "../lib/types";
function scenario() {
  let s = seed();
  const go = (c: Command, r: Role = "admin", a: string = r) =>
    (s = apply(s, c, r, a));
  go({ op: "forecasts", data: features }, "kitchen");
  assert.equal(s.forecast?.estimate, 172);
  go({ op: "batches", data: sample }, "donor");
  assert.equal(s.batches[0].state, "HOLD");
  assert.equal(s.batches[0].serviceRef, undefined);
  assert.throws(() => go({ op: "plans", id: "45" }));
  const review = {
    op: "reviews",
    id: "45",
    version: 1,
    reason: "Demo logs reviewed",
    cutoffAt: 30,
    useBy: 75,
    decision: "Approved",
  } as const;
  assert.throws(() => go(review, "donor"), /403/);
  go(review);
  go({ op: "plans", id: "45" });
  assert.deepEqual(
    s.plan?.stops.map((x) => x.qty),
    [0, 30, 15],
  );
  assert.equal(s.plan?.finish, 68);
  return {
    go,
    get state() {
      return s;
    },
  };
}
test("45 meals, cancellation, revoked claim, staggered receipts and separate recovery", () => {
  const demo = scenario(),
    { go } = demo;
  go({ op: "reservations" });
  assert.equal(demo.state.clock, 3);
  go({ op: "trips", action: "Accept" }, "volunteer", "V1");
  go({ op: "trips", action: "Cancel", reason: "Breakdown" }, "volunteer", "V1");
  assert.equal(demo.state.clock, 8);
  go({ op: "plans", id: "45" });
  go({ op: "reservations" });
  assert.throws(() => go({ op: "trips", action: "Pickup" }, "volunteer", "V1"));
  go({ op: "trips", action: "Accept" }, "volunteer", "V2");
  go({ op: "trips", action: "Pickup" }, "volunteer", "V2");
  assert.equal(demo.state.clock, 15);
  assert.equal(impact(demo.state).meals, 0);
  for (const a of active(demo.state)) {
    assert.throws(() => go({ op: "receipts", id: a.id }, "shelter", "A"));
    go({ op: "match", id: a.id }, "shelter", a.req);
    for (let i = 0; i < 2; i++)
      go({ op: "receipts", id: a.id }, "shelter", a.req);
    assert.equal(demo.state.clock, a.req === "B" ? 27 : 43);
  }
  assert.equal(demo.state.receipts.length, 2);
  assert.deepEqual(demo.state.requests.map(open), [0, 0, 0]);
  for (const action of [
    "Schedule",
    "Collected",
    "Received",
    "Processed",
  ] as const) {
    go(
      {
        op: "recovery",
        action,
        weight: "8",
        reason: "Unavailable",
        data: demo.state.facility,
      },
      "recovery",
    );
    assert.deepEqual(impact(demo.state), {
      kg: action === "Processed" ? 8 : 0,
      meals: 45,
    });
  }
});
test("version conflict rolls back both stops", () => {
  const d = scenario();
  d.go(
    {
      op: "requests",
      create: false,
      data: { ...d.state.requests[2], capacity: 0 },
    },
    "shelter",
    "C",
  );
  assert.throws(() => d.go({ op: "reservations" }), /409/);
  assert.equal(open(d.state.requests[1]), 30);
  d.go({ op: "plans", id: "45" });
  d.go({ op: "reservations" });
  assert.equal(d.state.batches[0].available, 15);
});
for (const action of ["Expire", "SimulateDelay"] as const)
  test(action + " blocks collection and releases infeasible route", () => {
    const d = scenario();
    d.go({ op: "reservations" });
    d.go({ op: "trips", action }, "volunteer", "V1");
    assert.throws(() =>
      d.go({ op: "trips", action: "Pickup" }, "volunteer", "V1"),
    );
    d.go({ op: "plans", id: "45" });
    assert.equal(d.state.plan?.stops[2].qty, 0);
    d.go({ op: "reservations" });
    assert.equal(open(d.state.requests[2]), 15);
  });
test("delay after first receipt preserves B and holds C", () => {
  const d = scenario();
  d.go({ op: "reservations" });
  for (const action of ["Accept", "Pickup"] as const)
    d.go({ op: "trips", action }, "volunteer", "V1");
  for (const op of ["match", "receipts"] as const)
    d.go({ op, id: "T1-B" }, "shelter", "B");
  d.go({ op: "trips", action: "Delay", reason: "Traffic" }, "volunteer", "V1");
  assert.equal(active(d.state)[0].state, "Custody hold");
  assert.equal(impact(d.state).meals, 30);
});
test("rejection and disposal never count as processing", () => {
  const d = scenario();
  for (const action of ["Rejected", "Disposal recorded"] as const)
    d.go(
      {
        op: "recovery",
        action,
        weight: "8",
        reason: "Unavailable",
        data: d.state.facility,
      },
      "recovery",
    );
  assert.equal(impact(d.state).kg, 0);
});
import { api } from "../lib/api";
test("operation key binds the original request and result", async () => {
  const s = seed(),
    c = { op: "batches", data: sample } as const;
  const first = await api.mutate(s, c, "donor", "donor", "once");
  assert.equal(await api.mutate(s, c, "donor", "donor", "once"), first);
  await assert.rejects(
    api.mutate(
      s,
      { ...c, data: { ...sample, qty: 99 } },
      "donor",
      "donor",
      "once",
    ),
    /409/,
  );
  api.reset();
});
test("independent kitchen service can finish without surplus", () => {
  const s = apply(
    seed(),
    { op: "forecasts", data: features },
    "kitchen",
    "kitchen",
  );
  const end = apply(
    s,
    {
      op: "services",
      data: { planned: 180, cooked: 180, served: 180, unmet: 0, leftover: 0 },
    },
    "kitchen",
    "kitchen",
  );
  assert.equal(end.service?.leftover, 0);
  assert.throws(() =>
    apply(
      end,
      { op: "batches", data: { ...sample, serviceRef: end.service?.id } },
      "donor",
      "donor",
    ),
  );
});
test("screening outage leaves a held batch and missing evidence fails", () => {
  const d = { ...sample, manual: true };
  const s = apply(seed(), { op: "batches", data: d }, "donor", "donor");
  assert.equal(s.batches[0].state, "HOLD");
  assert.throws(() =>
    apply(
      s,
      { op: "batches", data: { ...d, evidenceKey: "" } },
      "donor",
      "donor",
    ),
  );
});
test("recovery cannot bypass receipt or material checks", () => {
  const s = seed();
  assert.throws(() =>
    apply(
      s,
      {
        op: "recovery",
        action: "Schedule",
        data: { ...s.facility, capacity: 1 },
      },
      "recovery",
      "recovery",
    ),
  );
  let current = s;
  for (const action of ["Schedule", "Collected"] as const)
    current = apply(
      current,
      {
        op: "recovery",
        action,
        weight: "8",
        reason: "Unavailable",
        data: s.facility,
      },
      "recovery",
      "recovery",
    );
  assert.throws(() =>
    apply(
      current,
      { op: "recovery", action: "Processed", data: s.facility },
      "recovery",
      "recovery",
    ),
  );
  assert.equal(impact(current).kg, 0);
});
test("demo approval rejects missing evidence, unverified timing and stale corrections", () => {
  let s = apply(seed(), { op: "batches", data: sample }, "donor", "donor");
  const review = {
    op: "reviews",
    decision: "Approved",
    id: "45",
    version: 1,
    cutoffAt: 15,
    useBy: 10,
    reason: "Log reviewed",
  } as const;
  assert.throws(() => apply(s, review, "admin", "admin"));
  s = apply(s, { ...review, decision: "NEEDS_EVIDENCE" }, "admin", "admin");
  const correction = {
    op: "evidence",
    id: "45",
    version: 2,
    handling: "Updated",
    location: "North",
    packaging: "Box",
  } as const;
  assert.throws(() =>
    apply(s, { ...correction, handling: "" }, "donor", "donor"),
  );
  s = apply(s, correction, "donor", "donor");
  assert.throws(() => apply(s, correction, "donor", "donor"));
  assert.equal(s.batches[0].state, "HOLD");
});
test("admin and volunteer cannot cancel without reason or report delay before pickup", () => {
  const d = scenario();
  d.go({ op: "reservations" });
  assert.throws(() => d.go({ op: "trips", action: "Cancel" }));
  assert.throws(() =>
    d.go(
      { op: "trips", action: "Delay", reason: "Traffic" },
      "volunteer",
      "V1",
    ),
  );
  d.go({ op: "trips", action: "Cancel", reason: "Vehicle issue" });
  assert.ok(d.state.revoked.includes("V1"));
});
