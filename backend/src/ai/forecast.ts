import type {Workflow} from "../services/workflow.ts";
import type {Fields} from "../models/model.ts";
import {requireState as check} from "../models/model.ts";
import {tool} from "./registry.ts";
export interface ForecastProvider { predict(workflow:Workflow,input:Fields):Promise<Fields> }
export const existingForecast:ForecastProvider={predict:(w,input)=>tool(w,"forecast",input)};
export async function history(w:Workflow,date?:string,slot?:string){
 const rows=(await tool(w,"listServices")).items as Fields[];
 return {services:rows.filter(r=>!slot||r.input.slot===slot).slice(0,28),comparable:rows.filter(r=>r.actuals&&r.input.registered>0&&(!slot||r.input.slot===slot)&&(!date||r.input.serviceDate<date)).length};
}
export function ingredient(portions:number,servings:number,grams:number){
 check([portions,servings,grams].every(Number.isSafeInteger)&&portions>0&&servings>0&&grams>=0&&Number.isSafeInteger(portions*grams),"Supply positive whole portions, recipe servings and measured grams.",400,"validation_error");
 return Math.ceil(portions*grams/servings);
}
