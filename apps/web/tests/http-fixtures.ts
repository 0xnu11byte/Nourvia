import type { Input, Operation, Result, Path } from "../lib/contracts";
export const forecast = {
  serviceDate: "2025-03-04",
  slot: "lunch",
  registered: 105,
  menu: ["Rice"],
} as const satisfies Input<"forecast">;
const input: Input<"forecast"> = { ...forecast, menu: ["Rice"] };
const actuals = { cooked: 99, served: 97, leftover: 2, unmet: 0 };
const service = { input, actuals };
const ack = { id: "ack1", version: 2 };
const batch: Result<"batch"> = {
  id: "lot",
  dish: "Rice",
  qty: 12,
  unit: "meal",
  state: "HOLD",
  version: 1,
};
const future = "2099-03-04T18:00:00Z",
  later = "2099-03-04T20:00:00Z";
const route = {
  pickupBy: future,
  source: "matrix",
  travelMinutes: 18,
  servingMinutes: 10,
  bufferMinutes: 5,
  slackMinutes: 2,
} as const;
const stops = [
  {
    allocationId: "allocation1",
    requestId: "req",
    eta: later,
    handoffMinutes: 3,
    qty: 12,
  },
];
export const trip: Result<"trip"> = {
  id: "trip1",
  version: 2,
  route,
  stops,
  state: "CLAIMED",
  claimUntil: future,
};
const recovery: Result<"recovery"> = {
  id: "lot",
  version: 1,
  state: "REQUESTED",
  material: "produce",
  estimatedGrams: 8000,
};
const request: Result<"request"> = {
  id: "req",
  requested: 20,
  received: 0,
  reserved: 12,
  openQty: 8,
  state: "OPEN",
  version: 2,
};
const impact = {
  mealsDelivered: 0,
  gramsCollected: 8000,
  gramsProcessed: 1250,
};
const storage = {
  storage: "sealed",
  packaging: "box",
  previouslyServed: false,
};
const detail = {
  locationRef: "loc",
  storage,
  cookedAt: "2025-03-04T14:30:00Z",
};
const id = "lot";
export const fixtures: { [K in Operation]: [Input<K>, Result<K>, Path?] } = {
  health: [undefined, { authenticated: true, seeded: true }],
  forecast: [
    input,
    {
      low: 80,
      high: 100,
      initial: 87,
      reserve: 10,
      modelVersion: "v1",
      reason: "History",
    },
  ],
  services: [undefined, { items: [{ id: "s", version: 1, ...service }] }],
  service: [service, ack],
  batches: [undefined, { items: [batch] }],
  createBatch: [
    {
      dish: "Rice",
      diet: "veg",
      allergens: [],
      qty: 12,
      source: "external",
      unit: "meal",
      uploadId: "photo1",
      ...detail,
    },
    batch,
  ],
  reviews: [undefined, { items: [] }, { id }],
  review: [
    {
      decision: "APPROVED",
      version: 1,
      reason: "Checked",
      missing: [],
      cutoffAt: future,
      useBy: later,
    },
    ack,
    { id },
  ],
  trip: [undefined, trip, { id: trip.id }],
  recovery: [undefined, recovery, { id }],
  upload: [
    { mime: "image/png", sizeBytes: 3 },
    {
      id: "photo1",
      putUrl: "https://media.example/photo?id=123",
      expiresAt: future,
    },
  ],
  batch: [undefined, batch, { id }],
  updateEvidence: [{ version: 1, uploadId: "photo1", ...detail }, ack, { id }],
  evidence: [undefined, { id, diet: "veg", allergens: [], ...detail }, { id }],
  request: [
    {
      requested: 20,
      diet: "veg",
      allergenExclusions: [],
      urgency: "high",
      receiveFrom: future,
      closeAt: later,
      locationRef: "loc",
    },
    { ...request, reserved: 0, openQty: 20, version: 1 },
  ],
  updateRequest: [{ version: 1, requested: 20 }, request, { id: "req" }],
  plan: [
    { batchId: id },
    { id: "proposal1", batchId: id, route, stops, reason: "Window open" },
  ],
  reserve: [{ planId: "proposal1", batchVersion: 1 }, ack],
  tripAction: [
    { version: 2, reason: "Traffic" },
    ack,
    { id: trip.id, action: "cancel" },
  ],
  shift: [{ capacity: 15, available: true, vehicle: "bike" }, ack],
  receipt: [
    { allocationId: "allocation1", acceptedQty: 12 },
    {
      id: "receipt1",
      allocationId: "allocation1",
      acceptedQty: 12,
      confirmedAt: later,
    },
  ],
  startRecovery: [
    { batchId: id, material: "produce", estimatedGrams: 8000 },
    ack,
  ],
  recoveryAction: [{ version: 1, grams: 8000 }, ack, { id, action: "collect" }],
  operations: [
    undefined,
    {
      impact,
      trips: [trip],
      batches: [batch],
      events: [],
      requests: [request],
      recovery: [recovery],
    },
  ],
  impact: [undefined, impact],
};
