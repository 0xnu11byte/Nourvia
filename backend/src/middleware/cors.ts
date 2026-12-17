import type { IncomingMessage, ServerResponse } from "node:http";

const origins=new Set(["localhost","127.0.0.1"].flatMap(host=>[3000,5173].map(port=>`http://${host}:${port}`)));

export function applyCors(req: IncomingMessage, res: ServerResponse) {
  const origin=req.headers.origin;
  if (origin && origins.has(origin)) {
    res.setHeader("access-control-allow-origin",origin);
    res.setHeader("vary","Origin");
    res.setHeader("access-control-allow-methods","GET, POST, PATCH, PUT, OPTIONS");
    res.setHeader("access-control-allow-headers","Authorization, Content-Type, Idempotency-Key");
  }
}
