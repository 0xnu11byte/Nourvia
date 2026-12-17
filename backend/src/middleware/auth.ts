import type { IncomingMessage } from "node:http";
import { actors, requireState as check } from "../models/model.ts";

export function authenticate(req: IncomingMessage,roles?: string[]) {
  const match=/^Bearer ([-\w]+)$/i.exec(req.headers.authorization??"");
  const actor=match && Object.hasOwn(actors,match[1]) ? actors[match[1]] : undefined;
  check(actor,"Use a local Nourvia demo token.",401,"unauthorized");
  check(!roles || roles.includes(actor.role),"This role cannot perform that action.",403,"forbidden");
  return actor;
}
