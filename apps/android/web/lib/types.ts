export type Role =
  "kitchen" | "donor" | "admin" | "shelter" | "volunteer" | "recovery";
export type User = {
  sub: string;
  role: Role;
  org: string;
  displayName: string;
  status: string;
};
export type Organization = {
  id: string;
  name: string;
  zone: string;
  verified: boolean;
  kind: Role;
  addressRef: string;
};
export type Versioned = {
  id: string;
  version: number;
  createdAt: string;
  updatedAt: string;
};
export type Volunteer = Versioned & {
  available: boolean;
  capacity: number;
  claimVersion: number;
  zone: string;
  lastSeen: string;
  vehicle: string;
  locationRef: string;
};
export type Features = {
  registered: number;
  menu: string;
  weather: string;
  event: string;
  date: string;
  slot: string;
};
export type Forecast = Features & {
  estimate: number;
  low: number;
  high: number;
  modelVersion: string;
  asOf: string;
  planned: number;
};
export type Service = Versioned &
  Features & {
    cooked: number;
    served: number;
    unmet: number;
    leftover: number;
    planned: number;
  };
export type Donation = {
  qty: number;
  unit: string;
  diet: string;
  cookedAt: string;
  handling: string;
  location: string;
  packaging: string;
  evidenceKey: string;
  serviceRef?: string;
  manual: boolean;
};
export type Batch = Versioned &
  Donation & {
    org: string;
    available: number;
    reserved: number;
    state: string;
    useBy?: number;
    cutoffAt?: number;
  };
export type Review = {
  batch: string;
  reviewerSub: string;
  decision: string;
  reason: string;
  missing: string[];
  useBy: number;
  at: string;
};
export type Request = Versioned & {
  org: string;
  requested: number;
  received: number;
  reserved: number;
  capacity: number;
  diet: string;
  urgency: number;
  start: number;
  closeAt: number;
  confirmedAt: string;
};
export type Allocation = Versioned & {
  batch: string;
  req: string;
  qty: number;
  state: string;
  tripId: string;
  driverSub: string;
  claimUntil: number;
  cutoffAt: number;
  custodyAt?: string;
  accepted: boolean;
  eta: number;
};
export type Receipt = {
  allocation: string;
  accepted: number;
  recipientSub: string;
  eventId: string;
  confirmedAt: string;
  proofRef: string;
};
export type Recovery = Versioned & {
  batch: string;
  facility: string;
  material: string;
  weightKg: number;
  collectedGrams?: number;
  processedGrams?: number;
  state: string;
  collectedAt?: string;
  receivedAt?: string;
  processedAt?: string;
  proofRef?: string;
};
export type Plan = {
  batch: string;
  version: number;
  stops: {
    id: string;
    version: number;
    qty: number;
    eta: number;
    reason: string;
  }[];
  finish: number;
  pickup: number;
  driver: string;
};
export type State = {
  clock: number;
  history: { date: string; slot: string; served: number }[];
  drivers: Volunteer[];
  requests: Request[];
  forecast?: Forecast;
  service?: Service;
  batches: Batch[];
  reviews: Review[];
  plan?: Plan;
  alloc: Allocation[];
  receipts: Receipt[];
  recovery: Recovery;
  archived: Recovery[];
  facility: { material: string; capacity: number; slot: string };
  events: { time: number; actor: string; tool: string; result: string }[];
  revoked: string[];
  delay: number;
};
