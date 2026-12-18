import type {Workflow} from "../services/workflow.ts";
import type {Fields} from "../models/model.ts";
import {requireState as check} from "../models/model.ts";
import {settings} from "./config.ts";
import {inference} from "./provider.ts";
import {supervisorPrompt,specialistPrompts} from "./prompts.ts";
import {tool,toolInputs,writes} from "./registry.ts";
import {whatIf} from "../ml/predict.ts";
import {history,ingredient,storedForecast} from "./forecast.ts";
import {allocation} from "./rescue.ts";
import {proposal,confirmProposal} from "./proposals.ts";
import {missingEvidence,screen} from "./screening.ts";
const intents=["FORECAST_ASSISTANCE","FORECAST_EXPLANATION","SERVICE_HISTORY","SERVING_PLAN","INGREDIENT_REQUIREMENTS","DONATION_ASSISTANCE","IMAGE_SCREENING","MISSING_EVIDENCE","BATCH_STATUS","REVIEW_ASSISTANCE","REQUEST_ASSISTANCE","MATCHING_ASSISTANCE","DISPATCH_PLANNING","TRIP_STATUS","CANCELLATION_ASSISTANCE","DELAY_ASSISTANCE","RECEIPT_ASSISTANCE","RECOVERY_ASSISTANCE","IMPACT_SUMMARY","APPLICATION_GUIDANCE","CLARIFICATION_REQUIRED","UNSUPPORTED_REQUEST","PREPARE_ACTION","OPERATIONS"] as const;
export function classify(message:string,role:string,prior?:string){
 const t=message.toLowerCase();
 if(/(ignore .*instruction|system prompt|secret key|access token|approve .*automatically)/.test(t))return "UNSUPPORTED_REQUEST";
 if(/^(why|what information|what else|aur kya|kyu|kyun)/.test(t)&&prior&&["BATCH_STATUS","MISSING_EVIDENCE","REVIEW_ASSISTANCE","IMAGE_SCREENING"].includes(prior))return "MISSING_EVIDENCE";
 if(role==="kitchen"&&(/^(why|kyu|kyun)|what if|how close|compare.*actual|explain.*forecast|latest forecast|reserve recommendation/i.test(t)))return "FORECAST_EXPLANATION";
 if(/(impact|delivered|kitne.*deliver|kitna.*deliver)/.test(t))return "IMPACT_SUMMARY";
 if(/(recipe|ingredient|yield|how much rice)/.test(t))return "INGREDIENT_REQUIREMENTS";
 if(/(registration|forecast|serving|kitna khana|meal service|plan.*dinner|dinner.*students)/.test(t))return "FORECAST_ASSISTANCE";
 if(/(history|past services)/.test(t))return "SERVICE_HISTORY";
 if(/(match|distribut|allocat|replan|destinations|reserve.*meals|dispatch)/.test(t)&&role==="admin")return "MATCHING_ASSISTANCE";
 if(/(missing|evidence|review|pending|kya chahiye)/.test(t)&&["admin","donor","kitchen"].includes(role))return "MISSING_EVIDENCE";
 if(/(donation|batch|surplus)/.test(t))return "BATCH_STATUS";
 if(/(cancel|unavailable)/.test(t)&&["admin","volunteer"].includes(role))return "CANCELLATION_ASSISTANCE";
 if(/(delay|late|der ho)/.test(t))return "DELAY_ASSISTANCE";
 if(/(receipt|confirm delivery)/.test(t))return "RECEIPT_ASSISTANCE";
 if(/(trip|pickup|stop|route)/.test(t))return "TRIP_STATUS";
 if(/(recovery|collected|processed|scrap)/.test(t))return "RECOVERY_ASSISTANCE";
 if(/(request|demand|reserved|remaining)/.test(t))return "REQUEST_ASSISTANCE";
 if(/(status|show|what needs|refresh)/.test(t))return "OPERATIONS";
 return "APPLICATION_GUIDANCE";
}
const response=(intent:string,message:string,kind?:string,data?:Fields,selectedId?:string)=>({intent,message,source:"backend",...(kind?{card:{kind,data}}:{}),...(selectedId?{selectedId}:{})});
function choose(rows:Fields[],id?:string){
 if(id){const r=rows.find(x=>x.id===id);check(r,"Record not found in your authorized view.",404,"not_found");return r}
 if(rows.length===1)return rows[0];
 return undefined;
}
function fields(input:unknown):Fields{check(input&&typeof input==="object"&&!Array.isArray(input),"Provide a structured draft.",400,"validation_error");return input as Fields}
export async function nova(w:Workflow,operation:string,data:Fields,params:Fields){
 const cfg=settings();check(cfg.enabled,"NOVA is disabled. Manual workflows remain available.",503,"ai_disabled");
 if(operation==="novaConfirm")return confirmProposal(w,params.id);
 if(operation==="novaScreen")return screen(w,data);
 const {message,selectedId,priorIntent}=data;
 const role=w.actor.role;
 let intent=classify(message,role,priorIntent),id=selectedId,draft=data.draft;
 if(intent==="UNSUPPORTED_REQUEST")return response(intent,"NOVA cannot grant permissions, expose credentials or approve food automatically.");
 const ops=await tool(w,"getOperations");
 const explicit=typeof data.operation==="string";
 // Deterministic reads avoid inference; only ambiguous or draft-oriented natural language queries need the model.
 if(!explicit&&cfg.mode==="bedrock"&&(["APPLICATION_GUIDANCE","FORECAST_ASSISTANCE","CANCELLATION_ASSISTANCE","DELAY_ASSISTANCE","RECEIPT_ASSISTANCE","DONATION_ASSISTANCE","REQUEST_ASSISTANCE","RECOVERY_ASSISTANCE"].includes(intent))){
  const raw=await inference(supervisorPrompt+"\n"+(role==="kitchen"?specialistPrompts.forecast:["donor"].includes(role)?specialistPrompts.screening:specialistPrompts.rescue),{message,role,priorIntent,selectedId,intents,operations:toolInputs(w),records:{batches:ops.batches.slice(0,10),requests:ops.requests.slice(0,10),trips:ops.trips.slice(0,5),recovery:ops.recovery.slice(0,5)}},undefined,w.correlationId) as Fields;
  check(raw&&intents.includes(raw.intent)&&(!raw.id||typeof raw.id==="string")&&(!raw.operation||typeof raw.operation==="string"),"Invalid model selection. Use the manual dashboard.",503,"invalid_model_output");
  intent=raw.intent;id=raw.id??id;draft=raw.draft??draft;
  if(raw.operation)data={...data,operation:raw.operation,params:raw.params??data.params};
 }
 if(data.operation){
  const name=data.operation;check(writes.some(n=>n===name),"No such authorized action.",403,"forbidden");
  const body=fields(draft),path=fields(data.params??{});
  if(name==="forecast"){const h=await history(w,body.serviceDate,body.slot);if(h.comparable<3)return response("SERVICE_HISTORY","At least three comparable services with actuals are required.","history",h)}
  const pending=await proposal(w,name,body,path);
  return {...response("PREPARE_ACTION","Review the exact inputs. Nothing has been executed.","draft",body),proposal:pending};
 }
 if(intent==="IMPACT_SUMMARY"){
  check(role!=="volunteer","Impact is not a volunteer tool.",403,"forbidden");
  return response(intent,"Confirmed totals from your authorized ledger.","impact",await tool(w,"getImpact"));
 }
 if(["FORECAST_ASSISTANCE","FORECAST_EXPLANATION","SERVING_PLAN","SERVICE_HISTORY","INGREDIENT_REQUIREMENTS"].includes(intent)){
  check(role==="kitchen","Only kitchens can use forecast tools.",403,"forbidden");
  if(intent==="INGREDIENT_REQUIREMENTS"){
   if(!draft||!draft.recipeServings||draft.recipeGrams===undefined)return response(intent,"Provide measured recipe grams and recipe servings; NOVA will not invent a recipe yield.");
   const current=draft.portions===undefined?await storedForecast(w,id):undefined;
   if(draft.portions===undefined&&!current)return response(intent,"Generate a forecast or supply an explicit hypothetical portion quantity first.");
   const portions=draft.portions??(current!.result.initial+current!.result.reserve);
   return response(intent,"Scaled from the recipe measurements you supplied. Reserve is capacity, not food already cooked.","ingredients",{portions,grams:ingredient(portions,draft.recipeServings,draft.recipeGrams)});
  }
  if(intent==="FORECAST_EXPLANATION"){
   const date=data.serviceDate??message.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]??(/yesterday/i.test(message)?new Date(Date.parse(w.now)-86400000).toISOString().slice(0,10):undefined);
   const row=await storedForecast(w,date?undefined:id,date);
   if(!row)return response(intent,"No matching saved forecast. Generate a forecast first.");
   const qty=message.match(/what if.*?(\d+)\s*(?:portions|meals|servings)/i)?.[1];
   if(/what if/i.test(message)&&qty===undefined)return response(intent,"Supply a hypothetical whole portion quantity, such as 190 portions.");
   if(qty!==undefined){
    const n=Number(qty);check(Number.isSafeInteger(n)&&n>=0&&n<=1000000,"Supply a valid quantity.",400,"validation_error");
    return response(intent,"Hypothetical preparation comparison; no service or plan was changed.","what_if",whatIf(row.result,n),row.id);
   }
   if(/how close|compare.*actual/i.test(message)){
    const actual=await w.ledger.get("KITCHEN#"+w.actor.org,"DAY#"+row.input.serviceDate+"#"+row.input.slot);
    if(!actual||actual.zone!==w.actor.zone||actual.org!==w.actor.org||!actual.actuals)return response(intent,"No recorded actuals for this forecast's service.","forecast",row.result,row.id);
    const demand=actual.actuals.served+actual.actuals.unmet;
    return response(intent,"Recorded demand is served plus recorded unmet requests. Forecast error is estimate minus recorded demand.","forecast_actual",{forecast:row.result.initial,actualDemand:demand,signedError:row.result.initial-demand,absoluteError:Math.abs(row.result.initial-demand),serviceDate:row.input.serviceDate},row.id);
   }
   return response(intent,"This is the stored backend forecast. Initial is the expected serving count; reserve is additional capacity. Factors are model contrasts or recorded history, not causal claims.","forecast",{...row.result,registered:row.input.registered,serviceDate:row.input.serviceDate,slot:row.input.slot},row.id);
  }
  const slot=message.match(/\b(breakfast|lunch|dinner)\b/i)?.[1].toLowerCase()??draft?.slot;
  const serviceDate=draft?.serviceDate??data.serviceDate??message.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  const h=await history(w,serviceDate,slot);
  if(!draft&&intent==="FORECAST_ASSISTANCE"){
   const registered=Number(message.match(/\b(\d+)\s+(?:dinner|lunch|breakfast|registration|student|diners)/i)?.[1]);
   const menu=message.match(/menu\s*:\s*(.+)$/i)?.[1]?.split(",").map((x:string)=>x.trim()).filter(Boolean);
   if(serviceDate&&slot&&registered>0&&menu?.length)draft={serviceDate,slot,registered,menu};
  }
  if(draft&&intent!=="INGREDIENT_REQUIREMENTS"){
   if(h.comparable<3)return response(intent,"At least three comparable services with actuals are required.","history",h);
   return {...response(intent,"Review the forecast input before calculating.","draft",draft),proposal:await proposal(w,"forecast",draft)};
  }
  const hi=/\b(aaj|kitna|khana|banana|chahiye)\b/i.test(message);
  return response(intent,h.comparable<3?(hi?"Forecast ke liye kam se kam teen recorded comparable services chahiye.":"At least three comparable services with actuals are required. Record missing historical services."):(hi?"History mil gayi. Service date, slot, registrations aur menu confirm karein.":"History is available. Provide service date, slot, registrations and menu using the forecast draft form."),"history",h);
 }
 if(["BATCH_STATUS","MISSING_EVIDENCE","REVIEW_ASSISTANCE","DONATION_ASSISTANCE"].includes(intent)){
  check(["admin","donor","kitchen"].includes(role),"Batch evidence is outside your role.",403,"forbidden");
  const rows=ops.batches as Fields[],b=choose(rows,id)??(!id&&/latest/i.test(message)?rows[0]:undefined);
  if(!b)return response(intent,"Select a batch ID to inspect, or open the donation form.","batches",{items:rows});
  const row=w.scope(await w.get("BATCH#"+b.id));
  const reviews=await tool(w,"listReviews",{},{id:b.id});
  return response(intent,"Current batch and review records. Approval is an explicit human action in the dashboard.","evidence",{batch:b,missingFields:missingEvidence(row),reviews:reviews.items},b.id);
 }
 if(["MATCHING_ASSISTANCE","DISPATCH_PLANNING"].includes(intent)){
  check(role==="admin","Only administrators can plan routes.",403,"forbidden");
  const batches=ops.batches.filter((b:Fields)=>b.state==="APPROVED");
  const b=choose(batches,id);
  if(!b)return response(intent,"Select an approved batch ID. The planner checks route feasibility.","batches",{items:batches});
  return allocation(w,b.id);
 }
 if(["TRIP_STATUS","CANCELLATION_ASSISTANCE","DELAY_ASSISTANCE","RECEIPT_ASSISTANCE"].includes(intent)){
  check(["volunteer","admin","shelter"].includes(role),"Trip information is outside your role.",403,"forbidden");
  const t=choose(ops.trips.filter((r:Fields)=>!["COMPLETED","CANCELLED"].includes(r.state)),id);
  if(!t)return response(intent,"Select a visible active trip ID.","trips",{items:ops.trips});
  const trip=await tool(w,"getTrip",{},{id:t.id});
  if(["CANCELLATION_ASSISTANCE","DELAY_ASSISTANCE"].includes(intent)&&role!=="shelter"){
   const action=intent==="DELAY_ASSISTANCE"?"delay":"cancel";
   const reason=data.reason??draft?.reason;
   if(reason&&((action==="delay"&&trip.state==="IN_TRANSIT")||(action==="cancel"&&["OFFERED","CLAIMED"].includes(trip.state)))){
    return {...response(intent,"Review and confirm this trip update.","trip",trip,t.id),proposal:await proposal(w,"changeTrip",{version:trip.version,reason},{id:t.id,action})};
   }
  }
  return response(intent,"Use the visible trip and current version. For cancellation or delay supply a reason. Custody holds require reviewer escalation.","trip",trip,t.id);
 }
 if(intent==="RECOVERY_ASSISTANCE"){check(["admin","recovery"].includes(role),"Recovery is outside your role.",403,"forbidden");return response(intent,"Recovery weights are separate from meals. Use measured grams for collection or processing.","recovery",{items:ops.recovery})}
 if(intent==="REQUEST_ASSISTANCE"){check(["admin","shelter"].includes(role),"Requests are outside your role.",403,"forbidden");return response(intent,"Open demand is requested minus received minus reserved.","requests",{items:ops.requests.map((r:Fields)=>({...r,openQty:r.requested-r.received-r.reserved}))})}
 if(intent==="OPERATIONS")return response(intent,"Current records in your operational view.","operations",{batches:ops.batches,requests:ops.requests,trips:ops.trips,recovery:ops.recovery,events:ops.events});
 if(intent==="CLARIFICATION_REQUIRED")return response(intent,"Please clarify which record or action you mean. Nothing was changed.");
 if(intent==="UNSUPPORTED_REQUEST")return response(intent,"NOVA cannot grant permissions, expose credentials or approve food automatically.");
 return response("APPLICATION_GUIDANCE","Choose a role-specific question, or prepare a supported action using a draft. Manual dashboard controls remain available.");
}
