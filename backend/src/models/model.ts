import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

export type Role = "admin" | "kitchen" | "donor" | "shelter" | "volunteer" | "recovery";
export interface Actor { subject: string; role: Role; org?: string }
export interface Stop { allocationId: string; requestId: string; qty: number; eta: string; handoffMinutes: number }
export interface Route { travelMinutes: number; servingMinutes: number; bufferMinutes: number; pickupBy: string; slackMinutes: number; source: "matrix" }
export type Fields = Record<string, any>; // JSON properties validated against the shared contract at the boundary.
export type Row = Fields & { PK: string; SK: string; entity: string; createdAt: string };
export interface State {
  records: Record<string, Row>;
  operations: Record<string, { fingerprint: string; result: Fields }>;
  uploads: Record<string, { id: string; org: string }>;
  declined: Record<string, string[]>;
  eventAudience: Record<string, string[]>;
}
export type Action<T> = (state: State) => T;
export interface Repository { run<T>(write: boolean, action: Action<T>): Promise<T>; close?(): void }
export const actors: Readonly<Record<string, Actor>> = Object.fromEntries(
  ([
    ["demo-admin","admin"],["demo-kitchen","kitchen","hostel"],["demo-donor","donor","Caterer"],
    ["demo-shelter","shelter","B"],["demo-shelter-C","shelter","C"],["demo-driver-1","volunteer"],
    ["demo-driver-2","volunteer"],["demo-recovery","recovery","compost"],
  ] as [string, Role, string?][]).map(([subject,role,org]) => [subject,{subject, role, org}])
);
export class DomainError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export function requireState(condition: unknown,message: string,status=409,code="state_conflict"): asserts condition {
  if (!condition) throw new DomainError(status,code,message);
}
export const id = () => randomUUID().replaceAll("-","");
export const hash = (str: string) => createHash("sha256").update(str).digest("hex");
export const key = (pk: string, sk = "META") => `${pk}|${sk}`;
export const addMinutes = (at: string, minutes: number) =>
  new Date(Date.parse(at) + minutes * 60000).toISOString().replace(".000Z","Z");
export const minutesBetween = (from: string,to: string) => (Date.parse(to)-Date.parse(from))/60000;
const fixture: Row[] = JSON.parse(readFileSync(new URL("../../demo-items.json", import.meta.url),"utf8"));
export function seed(): State {
  return { records: Object.fromEntries(fixture.map(row => [key(row.PK,row.SK),structuredClone(row)])),
           operations: {}, uploads: {}, declined: {}, eventAudience: {} };
}
export function view(row: Row, identifier: string, fields: string[]): Fields {
  return { id:row[identifier], ...Object.fromEntries(fields.filter(f => row[f] !== undefined).map(f => [f,row[f]])) };
}
export function ack(row: Row, identifier: string): Fields {
  return view(row,identifier,["version","state"]);
}
