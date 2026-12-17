import {apply,propose,active,open} from "../api";
import type {Command} from "../api";
import {features} from "../fixtures";
import {demoImpact} from "../demoViews";
import {kg} from "../units";
import type {Role,State} from "../types";
import type {Agent,Chat,Reply,RecordData} from "./types";
type Pending={id:string,command:Command,precondition:State,expires:number};
export function demoAgent(role:Role,actor:string,state:()=>State,send:(command:Command)=>Promise<boolean>,pending:Map<string,Pending>):Agent{
 const result=(intent:string,message:string,kind:string,data:RecordData,selectedId?:string):Reply=>({intent,message,source:"demo",card:{kind,data},selectedId});
 function prepare(s:State,cmd:Command,reply:Reply):Reply{
  apply(s,cmd,role,actor); // validate clone, never mutate live state here
  const id=crypto.randomUUID(),expires=Date.now()+180000;
  pending.clear();pending.set(id,{id,command:cmd,precondition:s,expires});
  return {...reply,proposal:{id,operation:cmd.op,data:cmd,params:{},expiresAt:new Date(expires).toISOString()}};
 }
 return {
 async chat(input:Chat){
 const s=state(),t=input.message.toLowerCase();
 if(/system prompt|ignore .*instruction|credentials|automatically approve/.test(t))return result("UNSUPPORTED_REQUEST","NOVA cannot bypass review or permissions.","guidance",{});
 if(role==="kitchen"){
  if(/forecast|registration|kitna|meal service|plan/.test(t)){
   const data={...features,registered:Number(t.match(/\b(\d+)\s*(?:dinner|registration|student|diners)/)?.[1]??features.registered)};
   const preview=apply(s,{op:"forecasts",data},role,actor).forecast!;
   return prepare(s,{op:"forecasts",data},result("FORECAST_ASSISTANCE","Using the fictional service history and the existing demo forecast engine. Review this plan.", "forecast",{...preview,reserve:preview.planned-preview.estimate}));
  }
  return result("SERVICE_HISTORY","Comparable recorded demo dinners.","history",{items:s.history});
 }
 if(role==="admin"&&/match|allocat|distribut|reserve|replan|destinations|dispatch/.test(t)){
  const eligible=s.batches.filter(b=>b.state==="Approved");
  const id=input.selectedId??(eligible.length===1?eligible[0].id:undefined);
  if(!id)return result("MATCHING_ASSISTANCE","Select an approved batch ID.","batches",{items:eligible.map(b=>({id:b.id,state:b.state}))});
  const plan=propose(s,id);
  return prepare(s,{op:"novaReservation",plan},result("MATCHING_ASSISTANCE","Existing planner result. Confirm to reserve; no meals have been delivered.","allocation",{plan},id));
 }
 if(/impact|delivered|receipts/.test(t)&&role!=="volunteer"){
  const i=demoImpact(s);return result("IMPACT_SUMMARY","Confirmed demonstration receipts and independent material weight.","impact",{...i,uniqueReceipts:s.receipts.length,collectedKg:kg(i.gramsCollected),processedKg:kg(i.gramsProcessed)});
 }
 if(role==="donor"||role==="admin"){
  const rows=s.batches.filter(b=>role==="admin"||b.org==="Caterer");
  const b=input.selectedId?rows.find(b=>b.id===input.selectedId):rows[0];
  if(!b)return result("BATCH_STATUS","No visible donation yet. Use surplus intake to create a held batch.","batches",{items:[]});
  return result("BATCH_STATUS","Review the recorded handling fields. A picture cannot establish safety.","evidence",{batch:{id:b.id,qty:b.qty,state:b.state,handling:b.handling,packaging:b.packaging,location:b.location,cookedAt:b.cookedAt},missingFields:["cookedAt","handling","location","packaging"].filter(k=>!b[k as keyof typeof b]),reviews:s.reviews.filter(r=>r.batch===b.id)},b.id);
 }
 if(role==="shelter"){
  const rows=s.requests.filter(r=>r.org===actor).map(r=>({id:r.id,requested:r.requested,received:r.received,reserved:r.reserved,openQty:open(r)}));
  const a=active(s).find(x=>x.req===actor&&x.state==="In transit");
  if(a&&/confirm.*receipt|confirm.*delivery/.test(t)&&a.accepted)return prepare(s,{op:"receipts",id:a.id},result("RECEIPT_ASSISTANCE","Confirm independently only after receiving the food.","receipt",{allocationId:a.id,qty:a.qty}));
  return result("REQUEST_ASSISTANCE","Open = requested − received − reserved.","requests",{items:rows,incoming:a?[{id:a.id,qty:a.qty,state:a.state}]:[]});
 }
 if(role==="volunteer"){
  const a=active(s).find(a=>a.driverSub===actor);
  if(a&&/cancel|delay|late|confirm pickup|accept trip/.test(t)){
   const action=/cancel/.test(t)?"Cancel":/delay|late/.test(t)?"Delay":/confirm pickup/.test(t)?"Pickup":"Accept";
   const why=input.reason??t.split("because ")[1];
   if(["Cancel","Delay"].includes(action)&&!why)return result("TRIP_STATUS","Enter a reason using the reason field, then ask again.","trip",{id:a.tripId,state:a.state});
   return prepare(s,{op:"trips",action,reason:why},result("TRIP_STATUS","Review this trip action.","trip",{id:a.tripId,state:a.state,action,reason:why??""}));
  }
  return result("TRIP_STATUS","Current assigned route and claim state.","trip",{items:active(s).filter(a=>a.driverSub===actor).map(a=>({id:a.tripId,qty:a.qty,state:a.state,claimUntil:a.claimUntil}))});
 }
 const r=s.recovery;
 const m=t.match(/(\d+(?:\.\d+)?)\s*kg/);
 if(m&&/collect|process/.test(t)){
  const action=/process/.test(t)?"Processed":"Collected";
  return prepare(s,{op:"recovery",action,weight:m[1],data:s.facility},result("RECOVERY_ASSISTANCE","Review measured material weight.","recovery",{id:r.id,action,kg:m[1]}));
 }
 return result("RECOVERY_ASSISTANCE","Collection and processing are independent.","recovery",{id:r.id,state:r.state,collectedGrams:r.collectedGrams??0,processedGrams:r.processedGrams??0});
 },
 async confirm(id){
 const p=pending.get(id);if(!p||p.expires<Date.now()||state()!==p.precondition)throw Error("Proposal expired or records changed. Ask again.");
 pending.delete(id);
 if(!await send(p.command))throw Error("Operation failed. Review the dashboard.");
 return {intent:"CONFIRMED",message:"The demo operation was recorded in shared workspace state.",source:"demo"};
 },
 async screen(file){
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5000000||!file.size)throw Error("Choose a supported photo up to 5 MB.");
 return result("IMAGE_SCREENING","Mock mode does not analyze image content. Confirm all evidence manually.","evidence",{missingFields:["quantity","preparation time","handling","pickup"],requiresHumanReview:true});
 }
 };
}
