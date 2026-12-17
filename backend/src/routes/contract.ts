import type { IncomingMessage, ServerResponse } from "node:http";
import { contract, validate } from "../contracts/openapi.ts";
import type { Operation } from "../contracts/openapi.ts";
import { hash, requireState as check } from "../models/model.ts";
import type { Fields, Repository } from "../models/model.ts";
import { authenticate } from "../middleware/auth.ts";
import { readJSON } from "../middleware/body.ts";
import { reply } from "../middleware/response.ts";
import { Workflow } from "../services/workflow.ts";

const endpoints = Object.entries(contract.paths).flatMap(([path,operations])=>{
  const names=[...path.matchAll(/\{(\w+)\}/g)].map(m=>m[1]);
  return Object.entries(operations).map(([method,operation])=>({
    pattern:new RegExp("^"+path.replace(/\{\w+\}/g,"([^/]+)")+"/?$"),names,method:method.toUpperCase(),operation,
  }));
}).sort((a,b)=>a.names.length-b.names.length);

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

export async function handleContractRoute(
  req: IncomingMessage,res: ServerResponse,repository: Repository,url: URL,path: string,base: string
) {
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
}
