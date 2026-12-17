import type { IncomingMessage } from "node:http";
import { DomainError } from "../models/model.ts";

export async function bytes(req: IncomingMessage,limit: number) {
  const chunks: Buffer[]=[];
  let size=0;
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    size+=chunk.length;
    if (size>limit) {
      // Drain the remaining request without retaining it, so the client receives 413.
      req.resume();
      throw new DomainError(413,"payload_too_large","Request body exceeds the allowed size.");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
export async function readJSON(req: IncomingMessage) {
  const body=await bytes(req,64_000);
  try { return JSON.parse(body.toString("utf8")); }
  catch { throw new DomainError(400,"validation_error","Provide valid JSON."); }
}
