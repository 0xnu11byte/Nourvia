import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { contract, validate } from "./contract.ts";
import type { Operation } from "./contract.ts";
import { actors, DomainError, hash, id, requireState as check, seed } from "./model.ts";
import type { Fields, Repository } from "./model.ts";
import { Workflow } from "./workflow.ts";

const endpoints = Object.entries(contract.paths).flatMap(([path,operations])=>{
  const names=[...path.matchAll(/\{(\w+)\}/g)].map(m=>m[1]);
  return Object.entries(operations).map(([method,operation])=>({
    pattern:new RegExp("^"+path.replace(/\{\w+\}/g,"([^/]+)")+"/?$"),names,method:method.toUpperCase(),operation,
  }));
}).sort((a,b)=>a.names.length-b.names.length);

const origins=new Set(["localhost","127.0.0.1"].flatMap(host=>[3000,5173].map(port=>`http://${host}:${port}`)));

function authenticate(req: IncomingMessage,roles?: string[]) {
  const match=/^Bearer ([-\w]+)$/i.exec(req.headers.authorization??"");
  const actor=match && Object.hasOwn(actors,match[1]) ? actors[match[1]] : undefined;
  check(actor,"Use a local Nourvia demo token.",401,"unauthorized");
  check(!roles || roles.includes(actor.role),"This role cannot perform that action.",403,"forbidden");
  return actor;
}
function reply(res: ServerResponse,status: number,data: unknown,type="application/json") {
  if (status===204) {res.writeHead(status).end(); return;}
  res.writeHead(status,{"content-type":type+"; charset=utf-8"});
  res.end(type==="application/json" ? JSON.stringify(data) : String(data));
}
async function bytes(req: IncomingMessage,limit: number) {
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
async function readJSON(req: IncomingMessage) {
  const body=await bytes(req,64_000);
  try { return JSON.parse(body.toString("utf8")); }
  catch { throw new DomainError(400,"validation_error","Provide valid JSON."); }
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "["+value.map(canonical).join(",")+"]";
  if (value && typeof value==="object") return "{"+Object.entries(value).sort(([a],[b])=>a<b ? -1 : a>b ? 1 : 0)
    .map(([k,v])=>JSON.stringify(k)+":"+canonical(v)).join(",")+"}";
  return JSON.stringify(value).replace(/[\u007f-\uffff]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
}
function apply(workflow: Workflow, operation: Operation, body: Fields, params: Fields): Fields {
  const handlers: Record<string, (body: Fields,params: Fields)=>Fields> = {
    health:()=>workflow.health(), forecast:d=>workflow.forecast(d), listServices:()=>workflow.listServices(),
    recordService:d=>workflow.recordService(d), listBatches:()=>workflow.listBatches(),
    createBatch:d=>workflow.createBatch(d),listReviews:(d,p)=>workflow.listReviews(d,p),
    reviewBatch:(d,p)=>workflow.reviewBatch(d,p),getTrip:(d,p)=>workflow.getTrip(d,p),
    getRecovery:(d,p)=>workflow.getRecovery(d,p),prepareUpload:d=>workflow.prepareUpload(d),
    getBatch:(d,p)=>workflow.getBatch(d,p),addEvidence:(d,p)=>workflow.addEvidence(d,p),
    createRequest:d=>workflow.createRequest(d),updateRequest:(d,p)=>workflow.updateRequest(d,p),
    proposePlan:d=>workflow.proposePlan(d),reservePlan:d=>workflow.reservePlan(d),
    changeTrip:(d,p)=>workflow.changeTrip(d,p),updateAvailability:d=>workflow.updateAvailability(d),
    confirmReceipt:d=>workflow.confirmReceipt(d),requestRecovery:d=>workflow.requestRecovery(d),
    changeRecovery:(d,p)=>workflow.changeRecovery(d,p),getOperations:(d,p)=>workflow.getOperations(d,p),
    getImpact:()=>workflow.getImpact(),
  };
  return handlers[operation.operationId](body,params);
}

export function api(repository: Repository) {
  return createServer(async (req,res)=>{
    try {
      const origin=req.headers.origin;
      if (origin && origins.has(origin)) {
        res.setHeader("access-control-allow-origin",origin);
        res.setHeader("vary","Origin");
        res.setHeader("access-control-allow-methods","GET, POST, PATCH, PUT, OPTIONS");
        res.setHeader("access-control-allow-headers","Authorization, Content-Type, Idempotency-Key");
      }
      if (req.method==="OPTIONS") return reply(res,204,null);
      const address=req.socket.localAddress==="::1" ? "[::1]" : req.socket.localAddress??"127.0.0.1";
      const base=`http://${address}:${req.socket.localPort}/`;
      const url=new URL(req.url??"/",base), path=url.pathname.replace(/\/$/,"")||"/";
      if (req.method==="GET" && path==="/openapi.json") return reply(res,200,contract);
      if (req.method==="GET" && path==="/") {
        return reply(res,200,{name:"Nourvia TypeScript backend",mode:"local-demo",contract:"/openapi.json"});
      }
      if (req.method==="GET" && path==="/demo/session") {
        const actor=authenticate(req);
        const clock=await repository.run(false,s=>new Workflow(s,actor,base).now);
        return reply(res,200,{role:actor.role,subject:actor.subject,organization:actor.org??null,clock,mode:"demo"});
      }
      if (req.method==="POST" && path==="/demo/reset") {
        authenticate(req,["admin"]);
        await repository.run(true,state=>{Object.assign(state,seed());});
        return reply(res,200,{reset:true});
      }
      if (req.method==="POST" && path==="/demo/clock") {
        const actor=authenticate(req,["admin"]), body=await readJSON(req);
        validate(body,{type:"object",required:["clock"],additionalProperties:false,properties:{
          clock:{type:"string",format:"date-time",pattern:"^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$"}
        }});
        return reply(res,200,await repository.run(true,s=>new Workflow(s,actor,base).advanceClock(body.clock)));
      }
      const upload=/^\/demo\/uploads\/([-\w]+)$/.exec(path);
      if (req.method==="PUT" && upload) {
        const data=await bytes(req,5_000_000);
        await repository.run(true,s=>new Workflow(s,actors["demo-admin"],base)
          .verifyUpload(upload[1],req.headers["content-type"],data));
        return reply(res,204,null);
      }
      const route=endpoints.find(r=>r.method===req.method && r.pattern.test(path));
      check(route,"Route not found.",404,"not_found");
      const actor=authenticate(req,route.operation["x-nourvia-roles"]);
      const match=route.pattern.exec(path)!;
      const params: Fields=Object.fromEntries(route.names.map((name,i)=>[name,match[i+1]]));
      for (const p of route.operation.parameters??[]) {
        const value=p.in==="header" ? req.headers[p.name.toLowerCase()] :
          p.in==="query" ? url.searchParams.get(p.name)??undefined : params[p.name];
        if (value!==undefined || p.required) validate(value,p.schema,p.name);
        if (p.in==="query" && value!==undefined) params[p.name]=value;
      }
      check(!params.cursor,"The local demo returns a single result page.",400,"validation_error");
      const bodySchema=route.operation.requestBody?.content["application/json"].schema;
      const body=bodySchema ? await readJSON(req) : {};
      if (bodySchema) validate(body,bodySchema,"body");
      const write=route.method!=="GET";
      const keyValue=write ? req.headers["idempotency-key"] : undefined;
      const operationKey=`${actor.subject}|${route.method.toLowerCase()}|${path}|${keyValue}`;
      const fingerprint=hash(canonical(body));
      const status=route.operation.responses["201"] ? 201 : 200;
      const result=await repository.run(write,state=>{
        if (keyValue && state.operations[operationKey]) {
          const saved=state.operations[operationKey];
          check(saved.fingerprint===fingerprint,"This idempotency key was used with a different payload.");
          return saved.result;
        }
        const value=apply(new Workflow(state,actor,base),route.operation,body,params);
        const response=route.operation.responses[String(status)].content["application/json"].schema;
        try { validate(value,response,"response"); }
        catch { throw new Error(`Response contract mismatch in ${route.operation.operationId}`); }
        if (keyValue) state.operations[operationKey]={fingerprint,result:value};
        return value;
      });
      return reply(res,status,result);
    } catch (e) {
      if (e instanceof DomainError) return reply(res,e.status,{code:e.code,message:e.message,requestId:id()});
      console.error(e);
      return reply(res,500,{code:"internal_error",message:"The operation could not be completed.",requestId:id()});
    }
  });
}
