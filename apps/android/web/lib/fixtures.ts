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
      ? "Community Shelter " + id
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
  handling: "Hot holding · simulated log attached, 65 °C",
  packaging: "Individual sealed boxes",
  location: region.donor,
  evidenceKey: "/p1.webp",
  manual: false,
};
export function seed(): State {
  return {
    clock: 0,
    history: [14, 15, 16].map((day) => ({
      date: "2026-12-" + day,
      slot: "Dinner",
      served: 155 + day,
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
      requested: [20, 80, 15][i],
      received: [20, 40, 0][i],
      reserved: i === 1 ? 10 : 0,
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
