import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import type {Fields,Row} from "../models/model.ts";
const names=["registered","breakfast","lunch","weekend","month_sin","month_cos","special_menu","rain","weather_missing","event","hist_rate","hist_last","hist_count"];
const modelPath=new URL("./model.json",import.meta.url);
type Tree={left:number[];right:number[];feature:number[];threshold:number[];value:number[]};
type Artifact={schema:number;version:string;checksum?:string;provenance:string;features:string[];model:Fields;interval_radius:number;reserve:number;residuals:number[];calibration_n:number;registration_range:number[]};
let cached:Artifact|undefined;
export function loadModel():Artifact {
 if(cached)return cached;
 const bytes=readFileSync(modelPath), expected=readFileSync(new URL("./model.sha256",import.meta.url),"utf8").trim();
 if(bytes.length>8_000_000||createHash("sha256").update(bytes).digest("hex")!==expected)throw Error("Artifact integrity check failed");
 const a=JSON.parse(bytes.toString()) as Artifact;
 if(a.schema!==1||a.provenance!=="synthetic demonstration only"||JSON.stringify(a.features)!==JSON.stringify(names)||!["linear","forest","boost"].includes(a.model.kind)||!Number.isFinite(a.interval_radius)||a.interval_radius<0||!Number.isSafeInteger(a.reserve)||a.reserve<0||a.residuals.length!==a.calibration_n||!a.residuals.length||!a.residuals.every(Number.isFinite))throw Error("Incompatible model artifact");
 a.checksum=expected;cached=a;return a;
}
export function evaluateModel(m:Fields,x:number[]):number{
 if(x.length!==names.length||!x.every(Number.isFinite))throw Error("Feature schema mismatch");
 const tree=(t:Tree)=>{
  let n=0;
  for(let depth=0;depth<100;depth++){
   if(t.left[n]===-1)return t.value[n];
   n=Math.fround(x[t.feature[n]])<=t.threshold[n]?t.left[n]:t.right[n];
   if(!Number.isInteger(n)||n<0||n>=t.value.length)throw Error("Invalid tree");
  }
  throw Error("Invalid tree depth");
 };
 let p:number;
 if(m.kind==="linear")p=m.intercept+x.reduce((s,v,i)=>s+v*m.coef[i],0);
 else if(m.kind==="forest"||m.kind==="boost"){const values=m.trees.map(tree);const sum=values.reduce((a:number,b:number)=>a+b,0);p=m.kind==="forest"?sum/values.length:m.base+m.scale*sum;}
 else throw Error("Unknown model");
 if(!Number.isFinite(p))throw Error("Invalid prediction");
 return p;
}
const demand=(r:Row)=>r.actuals.served+r.actuals.unmet;
export function features(input:Fields,history:Row[]){
 const d=new Date(input.serviceDate+"T00:00:00Z");
 if(Number.isNaN(d.getTime()))throw Error("Invalid serviceDate");
 if(!history.length)throw Error("History must not be empty");
 const sorted=[...history].sort((a,b)=>String(b.input.serviceDate).localeCompare(String(a.input.serviceDate)));
 const month=d.getUTCMonth()+1;
 const rates=sorted.filter(r=>r.input.registered>0).map(r=>Math.min(1,demand(r)/r.input.registered)).sort((a,b)=>a-b);
 if(!rates.length)throw Error("No valid historical registration counts");
 const mid=Math.floor(rates.length/2), median=rates.length%2?rates[mid]:(rates[mid-1]+rates[mid])/2;
 const menu=Array.isArray(input.menu)?input.menu:[];
 return [input.registered,Number(input.slot==="breakfast"),Number(input.slot==="lunch"),Number([0,6].includes(d.getUTCDay())),Math.sin(month*Math.PI/6),Math.cos(month*Math.PI/6),Number(menu.some((v:string)=>/\bspecial\b/i.test(v))),Number(/\brain(y|fall)?\b/i.test(input.weather??"")),Number(!input.weather),Number(Boolean(input.event)),median,demand(sorted[0]),sorted.length];
}
export function demoEligible(org:string){
 return process.env.NOURVIA_ML_DEMO==="true"&&!!process.env.NOURVIA_ML_DEMO_ORG&&org===process.env.NOURVIA_ML_DEMO_ORG;
}
export function predictDemo(input:Fields,history:Row[]){
 const a=loadModel();
 if(input.registered<a.registration_range[0]||input.registered>a.registration_range[1]||history.length<3)throw Error("Outside demo model registration/history domain");
 const x=features(input,history),raw=evaluateModel(a.model,x),initial=Math.max(0,Math.round(raw));
 const low=Math.max(0,Math.floor(raw-a.interval_radius)),high=Math.ceil(raw+a.interval_radius);
 // Counterfactual feature effects at fixed other input values: not causal.
 const factors=[`Recent comparable attendance median: ${Math.round(x[10]*100)}% across ${history.length} records.`];
 for(const [i,name,label] of [[6,"special menu","no special menu"],[7,"rain","no rain"],[9,"event","no event"]] as const){
  if(x[i]){const alt=[...x];alt[i]=0;const delta=Math.round(raw-evaluateModel(a.model,alt));factors.push(`Model contrast: ${name} versus ${label}, ${delta>=0?"+":""}${delta} portions (not causal).`);}
 }
 if(x[8])factors.push("Weather missing: model uses its trained missing-weather feature.");
 return {initial,low,high,reserve:a.reserve,modelVersion:a.version+"-"+a.checksum!.slice(0,12),reason:"Synthetic demonstration model; not validated on real kitchens. Reserve is unprepared capacity, not recorded waste.",estimateSource:"synthetic_ml_demo",uncertaintyMethod:"80% nominal chronological residual interval; empirical simulation coverage only",explanationFactors:factors};
}
export function whatIf(result:Fields,quantity:number){
 if(!Number.isSafeInteger(quantity)||quantity<0||quantity>1000000)throw Error("Invalid hypothetical portions");
 const basic={quantity,forecast:result.initial,rangeLow:result.low,rangeHigh:result.high,pointShortage:Math.max(0,result.initial-quantity),pointExcess:Math.max(0,quantity-result.initial),hypothetical:true};
 if(result.estimateSource==="synthetic_ml_demo"){
  try{const a=loadModel();if(a.version+"-"+a.checksum!.slice(0,12)!==result.modelVersion)throw Error("Model version changed");
   const scenarios=a.residuals.map(r=>Math.max(0,result.initial+r));
   return {...basic,calibrationScenarios:scenarios.length,shortageScenarios:scenarios.filter(v=>v>quantity).length,excessScenarios:scenarios.filter(v=>v<quantity).length,meanScenarioShortage:Math.round(scenarios.reduce((s,v)=>s+Math.max(0,v-quantity),0)/scenarios.length),meanScenarioExcess:Math.round(scenarios.reduce((s,v)=>s+Math.max(0,quantity-v),0)/scenarios.length),note:"Simulated calibration residual scenarios, not real-world probabilities."};
  }catch(err){if(!(err instanceof Error&&err.message==="Model version changed"))throw err;}
 }
 return {...basic,note:"Historical range and point comparison only. No calibrated shortage probability."};
}
