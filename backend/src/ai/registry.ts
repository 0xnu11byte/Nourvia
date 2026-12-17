import {contract,validate} from "../contracts/openapi.ts";
import {requireState as check} from "../models/model.ts";
import type {Fields} from "../models/model.ts";
import type {Workflow} from "../services/workflow.ts";
const reads=["listServices","listBatches","getBatch","listReviews","getEvidence","getTrip","getRecovery","getOperations","getImpact"];
export const writes=["forecast","recordService","createBatch","addEvidence","createRequest","updateRequest","reservePlan","changeTrip","updateAvailability","confirmReceipt","requestRecovery","changeRecovery"] as const;
export const allowedTools=[...reads,...writes,"proposePlan"];
const registry=Object.fromEntries(Object.entries(contract.paths).flatMap(([path,methods])=>Object.entries(methods).filter(([,v])=>allowedTools.includes(v.operationId)).map(([method,v])=>[v.operationId,{...v,path,method}])));
export function toolSpec(w:Workflow,name:string){
 const def=registry[name];check(allowedTools.includes(name)&&def?.["x-nourvia-roles"].includes(w.actor.role),"Tool is outside your assigned role.",403,"forbidden");
 return def;
}
export function validateTool(w:Workflow,name:string,data:Fields={},params:Fields={}){
 const def=toolSpec(w,name); const schema=def.requestBody?.content["application/json"].schema;
 if(schema)validate(data,schema,"draft");
 const pathParams=(def.parameters??[]).filter(p=>p.in==="path");
 for(const p of pathParams)validate(params[p.name],p.schema,p.name);
 check(Object.keys(params).every(k=>pathParams.some(p=>p.name===k)),"Unknown tool path parameter.",400,"validation_error");
}
export async function tool(w:Workflow,name:string,data:Fields={},params:Fields={}){
 validateTool(w,name,data,params);
 const def=toolSpec(w,name),start=Date.now();
 try{
  const result=await w.operation({operation:name,data,params});
  validate(result,(def.responses["201"]||def.responses["200"]).content["application/json"].schema,"tool response");
  console.info(JSON.stringify({event:"nova_tool",correlationId:w.correlationId,tool:name,role:w.actor.role,ms:Date.now()-start,status:"verified"}));
  return result;
 }catch(e){console.info(JSON.stringify({event:"nova_tool",correlationId:w.correlationId,tool:name,ms:Date.now()-start,status:"failed"}));throw e}
}
export function toolInputs(w:Workflow){
 return Object.fromEntries(writes.filter(n=>registry[n]["x-nourvia-roles"].includes(w.actor.role)).map(n=>{
  const ref=registry[n].requestBody?.content["application/json"].schema.$ref;
  return [n,{body:ref?contract.components.schemas[ref.split("/").at(-1)!]:{},params:(registry[n].parameters??[]).filter(p=>p.in==="path")}];
 }));
}
