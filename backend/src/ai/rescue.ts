import type {Workflow} from "../services/workflow.ts";
import type {Fields} from "../models/model.ts";
import {requireState as check} from "../models/model.ts";
import {tool} from "./registry.ts";
import {proposal} from "./proposals.ts";
export async function allocation(w:Workflow,id:string){
 const batch=await tool(w,"getBatch",{}, {id});
 check(batch.state==="APPROVED","Only approved batches may be planned.");
 const plan=await tool(w,"proposePlan",{batchId:id});
 const pending=await proposal(w,"reservePlan",{planId:plan.id,batchVersion:batch.version});
 const requests=(await tool(w,"getOperations")).requests as Fields[];
 const included=new Set(plan.stops.map((s:Fields)=>s.requestId));
 return {intent:"MATCHING_ASSISTANCE",message:"The backend prepared this route. Review the stops and timing before reserving.",source:"backend_planner",selectedId:id,card:{kind:"allocation",data:{plan,excluded:requests.filter(r=>!included.has(r.id)).map(r=>({id:r.id,openQty:r.openQty,reason:r.openQty===0?"No remaining demand":"Not included in the feasible planner result"}))}},proposal:pending};
}
