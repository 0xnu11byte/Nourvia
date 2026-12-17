import type { ServerResponse } from "node:http";
import { DomainError, id } from "../models/model.ts";

export function reply(res: ServerResponse,status: number,data: unknown,type="application/json") {
  if (status===204) {res.writeHead(status).end(); return;}
  res.writeHead(status,{"content-type":type+"; charset=utf-8"});
  res.end(type==="application/json" ? JSON.stringify(data) : String(data));
}

export function reportError(res: ServerResponse,error: unknown) {
  if (error instanceof DomainError) {
    return reply(res,error.status,{code:error.code,message:error.message,requestId:id()});
  }
  console.error(error);
  return reply(res,500,{code:"internal_error",message:"The operation could not be completed.",requestId:id()});
}
