import { createHash, randomUUID } from "node:crypto";
export type Fields = Record<string, any>;
export type Row = Fields & { PK: string; SK: string; entity: string; version: number };
export type Actor = {sub:string; org:string; zone:string; role:string};
export class DomainError extends Error {
  status: number;
  code: string;
  constructor(status:number,code:string,message:string) {super(message);this.status=status;this.code=code;}
}
export function requireState(test:unknown,message:string,status=409,code="state_conflict"): asserts test {
  if (!test) throw new DomainError(status,code,message);
}
export const uid=()=>randomUUID();
export const hash=(value:string)=>createHash("sha256").update(value).digest("hex");
export const iso=(ms=Date.now())=>new Date(ms).toISOString().replace(".000Z","Z");
export const minutes=(at:string,count:number)=>iso(Date.parse(at)+60_000*count);
export const current=()=>iso(Math.floor(Date.now()/1000)*1000);
export function view(row:Row,fields:string[]) {
  return {id:row.id,...Object.fromEntries(fields.filter(key=>row[key]!==undefined).map(key=>[key,row[key]]))};
}
export function canonical(value:any):string {
  if (Array.isArray(value)) return "["+value.map(canonical).join(",")+"]";
  if (value && typeof value==="object") return "{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+canonical(value[k])).join(",")+"}";
  return JSON.stringify(value);
}
