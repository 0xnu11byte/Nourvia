import type {Workflow} from "../services/workflow.ts";
import type {Fields} from "../models/model.ts";
import {requireState as check} from "../models/model.ts";
import {tool} from "./registry.ts";
export interface ForecastProvider { predict(workflow:Workflow,input:Fields):Promise<Fields> }
export const existingForecast:ForecastProvider={predict:(w,input)=>tool(w,"forecast",input)};
export async function history(w:Workflow,date?:string,slot?:string,pastOnly=false){
 const rows=(await tool(w,"listServices")).items as Fields[];
 const cutoff=date??w.now.slice(0,10);
 const matches=rows.filter(r=>(!slot||r.input.slot===slot)&&(!pastOnly||r.input.serviceDate<cutoff));
 if(pastOnly)matches.sort((a,b)=>b.input.serviceDate.localeCompare(a.input.serviceDate));
 return {services:matches.slice(0,28),comparable:matches.filter(r=>r.actuals&&r.input.registered>0&&(!date||r.input.serviceDate<date)).length};
}
export function ingredient(portions:number,servings:number,grams:number){
 check([portions,servings,grams].every(Number.isSafeInteger)&&portions>0&&servings>0&&grams>=0&&Number.isSafeInteger(portions*grams),"Supply positive whole portions, recipe servings and measured grams.",400,"validation_error");
 return Math.ceil(portions*grams/servings);
}

/** Read only the authenticated kitchen's forecast. Never trust client-supplied numerical values. */
export async function storedForecast(w:Workflow,id?:string,date?:string){
 check(w.actor.role==="kitchen","Only kitchens can read forecasts.",403,"forbidden");
 if(id){
  const row=w.scope(await w.get("FORECAST#"+id));
  check(row.entity==="Forecast","Forecast not found.",404,"not_found");
  return row;
 }
 const rows=(await w.ledger.list("KITCHEN#"+w.actor.org,{kind:"PRED#",limit:100}))
  .filter(r=>r.org===w.actor.org&&r.zone===w.actor.zone&&(!date||r.input.serviceDate===date))
  .sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||b.SK.localeCompare(a.SK));
 return rows[0];
}
