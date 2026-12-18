import type {Workflow} from "../services/workflow.ts";
import type {Fields} from "../models/model.ts";
import {canonical,hash,requireState as check,uid,iso} from "../models/model.ts";
import {settings} from "./config.ts";
import {validateTool,tool,writes} from "./registry.ts";
import {existingForecast} from "./forecast.ts";
export async function proposal(w:Workflow,operation:string,data:Fields,params:Fields={}){
 check(writes.some(n=>n===operation),"Unsupported confirmation operation.",403,"forbidden");
 validateTool(w,operation,data,params);
 const guards:Fields[]=[];
 const guard=async(pk:string,sk="META",scope=true,owner="org")=>{
  const row=await w.ledger.get(pk,sk);
  if(row&&scope)w.scope(row,true,owner);
  guards.push({pk,sk,version:row?.version??null});
  return row;
 };
 if(operation==="recordService")await guard("KITCHEN#"+w.actor.org,"DAY#"+data.input.serviceDate+"#"+data.input.slot);
 if(operation==="updateAvailability")await guard("USER#"+w.actor.sub,"SHIFT");
 if(operation==="updateRequest")await guard("REQ#"+params.id);
 if(operation==="addEvidence")await guard("BATCH#"+params.id);
 if(operation==="changeTrip"){await tool(w,"getTrip",{},{id:params.id});await guard("TRIP#"+params.id,"META",false)}
 if(operation==="confirmReceipt")await guard("ALLOC#"+data.allocationId);
 if(operation==="requestRecovery")await guard("BATCH#"+data.batchId);
 if(operation==="changeRecovery")await guard("RECOVERY#"+params.id,"META",true,"facility");
 if(operation==="reservePlan"){
  // The plan may be staged by this same chat transaction.
  const planned=w.changes.find(c=>c.row.PK==="PLAN#"+data.planId)?.row??await w.get("PLAN#"+data.planId);
  w.scope(planned,false);
  check(planned.batchVersion===data.batchVersion,"Batch version has changed.");
 }
 const id=uid(),expiresAt=iso(Math.floor(Date.now()/1000)*1000+settings().ttl*1000);
 w.insert("NovaProposal","NOVA#"+id,{id,org:w.actor.org,sub:w.actor.sub,role:w.actor.role,operation,data,params,guards,expiresAt,state:"PENDING",digest:hash(canonical({operation,data,params})),purgeAt:Math.floor(Date.parse(expiresAt)/1000)+86400},"META",false);
 return {id,operation,data,params,expiresAt};
}
export async function confirmProposal(w:Workflow,id:string){
 const p=await w.get("NOVA#"+id);
 check(p.zone===w.actor.zone&&p.org===w.actor.org&&p.role===w.actor.role&&p.sub===w.actor.sub,"Proposal belongs to another session identity.",403,"forbidden");
 check(p.state==="PENDING"&&Date.parse(p.expiresAt)>Date.now(),"Proposal was confirmed or expired. Prepare a new action.");
 check(p.digest===hash(canonical({operation:p.operation,data:p.data,params:p.params}))&&writes.some(n=>n===p.operation),"Proposal is invalid.");
 validateTool(w,p.operation,p.data,p.params);
 for(const guard of p.guards??[]){
  const row=await w.ledger.get(guard.pk,guard.sk);
  check((row?.version??null)===guard.version,"Records changed. Prepare a fresh proposal.");
 }
 if(p.operation==="reservePlan"){
  const plan=w.scope(await w.get("PLAN#"+p.data.planId),false);
  const qty=plan.stops.reduce((total:number,stop:Fields)=>total+stop.qty,0);
  const shifts=await w.zone("Shift");
  check(shifts.some(s=>s.available&&!s.activeTripId&&s.capacity>=qty),"Volunteer capacity changed. Request a new route.");
 }
 // The existing transaction includes the conditional proposal revision, domain writes, counters and idempotency record.
 const result=p.operation==="forecast"?await existingForecast.predict(w,p.data):await tool(w,p.operation,p.data,p.params);
 for(const guard of p.guards??[]){
  const change=w.changes.find(c=>c.row.PK===guard.pk&&c.row.SK===guard.sk);
  if(change)check((change.expect??null)===guard.version,"Records changed while confirming.");
 }
 w.revise(p,{state:"CONFIRMED"});
 return {intent:"CONFIRMED",message:"Backend confirmed "+p.operation+". Review the refreshed dashboard.",source:"backend",card:{kind:p.operation==="forecast"?"forecast":"confirmation",data:result},id:result.id??result.forecastId??p.id,...(p.operation==="forecast"&&result.forecastId?{selectedId:result.forecastId}:{})};
}
