import { region, iso, time } from "./region";
export { iso, time };
import type { State, Features, Donation, Role, Organization } from "./types";
export const roles: Role[] = [
  "kitchen",
  "donor",
  "admin",
  "volunteer",
  "shelter",
  "recovery",
];
export const titles = [
  "Dinner planning",
  "Surplus intake",
  "Operations center",
  "Delivery route",
  "Receiving desk",
  "Material recovery",
];
export const orgs: Organization[] = [
  "A",
  "B",
  "C",
  "Caterer",
  "Hostel",
  "Facility",
].map((id, i) => ({
  id,
  name:
    i < 3
      ? ["Harbour Night Shelter (A)", "Hope Community Kitchen (B)", "Bridge Family Shelter (C)"][i]
      : [region.donor, "Central Campus Kitchen", "GreenLoop Recovery"][i - 3],
  zone: region.name,
  verified: true,
  addressRef: "SD-" + id,
  kind:
    i < 3 ? "shelter" : i === 3 ? "donor" : i === 4 ? "kitchen" : "recovery",
}));
export const minute = (v: string) =>
  Number(v.slice(0, 2)) * 60 + Number(v.slice(3)) - 1200;
export const record = (id: string, m = 0) => ({
  id,
  version: 1,
  createdAt: iso(m),
  updatedAt: iso(m),
});
export const features: Features = {
  registered: 200,
  menu: region.menu,
  weather: "Clear",
  event: "None",
  date: "2026-12-17",
  slot: "Dinner",
};
export const sample: Donation = {
  qty: 45,
  unit: "Meals",
  diet: "Vegetarian",
  cookedAt: "19:30",
  handling: "Simulated catering log: held at 65 °C since 19:30; unserved, sealed portions",
  packaging: "Individually sealed meal boxes · insulated carrier",
  location: region.donor,
  evidenceKey: "/p1.webp",
  manual: false,
};
export function seed(): State {
  return {
    clock: 0,
    history: [
      [7, 168], [8, 175], [9, 171], [10, 176], [11, 173],
      [14, 169], [15, 170], [16, 174],
    ].map(([day, served]) => ({
      date: "2026-12-" + String(day).padStart(2, "0"),
      slot: "Dinner",
      served,
    })),
    drivers: ["V1", "V2"].map((id) => ({
      ...record(id),
      available: true,
      capacity: 50,
      claimVersion: 0,
      zone: region.name,
      lastSeen: iso(0),
      vehicle: "Van",
      locationRef: id,
    })),
    requests: ["A", "B", "C"].map((id, i) => ({
      ...record(id),
      org: id,
      requested: [20, 70, 15][i],
      received: [20, 40, 0][i],
      reserved: 0,
      capacity: 80,
      diet: "Vegetarian",
      urgency: 2,
      start: -30,
      closeAt: 60,
      confirmedAt: iso(0),
    })),
    batches: [],
    alloc: [],
    receipts: [],
    reviews: [],
    events: [],
    revoked: [],
    delay: 0,
    facility: {
      capacity: 20,
      material: "Vegetable scraps",
      slot: "21:00–21:30",
    },
    archived: [],
    recovery: {
      ...record("R1"),
      batch: "R-08",
      material: "Vegetable scraps",
      facility: "Facility",
      weightKg: 8,
      state: "Awaiting capacity",
    },
  };
}

// Fictional completed operations and pending reviews for the interactive demo.
// Keep seed() as the clean baseline for deterministic workflow tests.
export function seedShowcase(): State {
  const s = seed();
  const deliveries = [
    { req: "A", qty: 20, at: -155, donor: "Riverside Catering" },
    { req: "B", qty: 20, at: -115, donor: "Central Campus Kitchen" },
    { req: "B", qty: 20, at: -65, donor: "Riverside Catering" },
  ];
  deliveries.forEach((d, i) => {
    const id = `H${i + 1}`, tripId = `HT${i + 1}`, allocation = `${tripId}-${d.req}`;
    s.batches.push({ ...record(id, d.at - 35), ...sample, qty: d.qty,
      cookedAt: time(d.at - 55), location: d.donor,
      org: d.donor === "Central Campus Kitchen" ? "Hostel" : "Caterer",
      available: 0, reserved: 0, state: "Delivered", cutoffAt: d.at - 15, useBy: d.at + 25 });
    s.reviews.push({ batch: id, reviewerSub: "admin", decision: "Approved",
      reason: "Simulated handling and packaging records reviewed", missing: [], useBy: d.at + 25, at: iso(d.at - 30) });
    s.alloc.push({ ...record(allocation, d.at - 25), batch: id, req: d.req, qty: d.qty,
      state: "Delivered", tripId, driverSub: i === 1 ? "V2" : "V1", claimUntil: d.at - 20,
      cutoffAt: d.at - 15, custodyAt: iso(d.at - 18), accepted: true, eta: d.at });
    s.receipts.push({ allocation, accepted: d.qty, recipientSub: d.req,
      eventId: `E-${allocation}`, confirmedAt: iso(d.at), proofRef: `P-${allocation}` });
    s.events.push({ time: d.at, actor: d.req, tool: "Receipt", result: `${d.qty} meals confirmed · ${tripId}` },
      { time: d.at - 30, actor: "Screening", tool: "Review", result: `#${id} · Approved after simulated handling review` });
  });
  for (const [i, weight] of [10, 14].entries()) {
    const at = -100 + i * 50, id = `HR${i + 1}`;
    s.archived.push({ ...record(id, at - 45), batch: `ORGANIC-${i + 1}`, facility: "Facility",
      material: "Vegetable scraps", weightKg: weight, collectedGrams: weight * 1000,
      processedGrams: weight * 1000, state: "Processed", collectedAt: iso(at - 30),
      receivedAt: iso(at - 15), processedAt: iso(at), proofRef: `P-${id}` });
    s.events.push({ time: at, actor: "recovery", tool: "Processed", result: `${weight} kg organic material processed · ${id}` });
  }
  s.batches.unshift(
    { ...record("HOLD-1", -12), ...sample, qty: 12, org: "Caterer", available: 12, reserved: 0,
      state: "HOLD", cookedAt: "19:00", handling: "Simulated log: holding temperature not recorded; verify before redistribution", manual: true },
    { ...record("HOLD-2", -5), ...sample, qty: 18, org: "Caterer", available: 18, reserved: 0,
      state: "HOLD", cookedAt: "19:20", handling: "Simulated log: sealed portions; transport temperature record pending", manual: true },
  );
  s.events.push({ time: -12, actor: "Screening", tool: "Review pending", result: "#HOLD-1 · 12 meals held for missing temperature log" },
    { time: -5, actor: "Screening", tool: "Review pending", result: "#HOLD-2 · 18 meals held for transport evidence" });
  s.events.sort((a, b) => b.time - a.time);
  return s;
}
