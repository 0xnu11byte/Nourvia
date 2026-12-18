import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {prepare} from "./support.ts";
import {evaluateModel,loadModel,whatIf} from "../src/ml/predict.ts";
const input={serviceDate:"2026-02-01",slot:"dinner",registered:200,menu:["rice","dal"]};
async function fixture(){
 const f=prepare();f.user("k","kitchen","demo-k");f.user("other","kitchen","other");f.user("donor","donor","donor");
 for(let i=1;i<=3;i++)await f.call("POST","/services","k",{input:{...input,serviceDate:"2026-01-0"+i},actuals:{cooked:200,served:170+i,unmet:0,leftover:30-i}},201);
 return f;
}
test("portable artifact matches actual sklearn holdout predictions",()=>{
 const model=loadModel(),vectors=JSON.parse(readFileSync(new URL("../../ml/reports/parity_vectors.json",import.meta.url),"utf8"));
 for(const v of vectors)assert(Math.abs(evaluateModel(model.model,v.features)-v.expected)<1e-5);
 assert.throws(()=>evaluateModel(model.model,[1,2]));
});
test("demo ML is organization-scoped, real default fallback; forecast idempotency and NOVA read-only scenarios",async()=>{
 process.env.NOURVIA_ML_DEMO="true";process.env.NOURVIA_ML_DEMO_ORG="demo-k";
 process.env.NOURVIA_AI_ENABLED="true";process.env.NOURVIA_AI_MODE="mock";
 try{
 const f=await fixture();
 const first=await f.call("POST","/forecasts","k",input,201,"ml-forecast");
 assert.equal(first.estimateSource,"synthetic_ml_demo");assert(first.low<=first.initial&&first.initial<=first.high);
 assert.deepEqual(await f.call("POST","/forecasts","k",input,201,"ml-forecast"),first);
 await f.call("POST","/forecasts","other",input,409);
 for(let i=1;i<=3;i++)await f.call("POST","/services","other",{input:{...input,serviceDate:"2026-01-0"+i},actuals:{cooked:200,served:180,unmet:0,leftover:20}},201);
 assert.equal((await f.call("POST","/forecasts","other",input,201)).modelVersion,"attendance-percentiles-1");
 const explain=await f.call("POST","/ai/chat","k",{message:"Why are you recommending this quantity?",selectedId:first.forecastId});
 assert.equal(explain.card.data.initial,first.initial);
 await f.call("POST","/ai/chat","other",{message:"Explain forecast",selectedId:first.forecastId},403);
 const hypothetical=await f.call("POST","/ai/chat","k",{message:"What if I prepare 190 portions?",selectedId:first.forecastId});
 assert.deepEqual(hypothetical.card.data,whatIf(first,190));assert.equal(hypothetical.proposal,undefined);
 const ingredient=await f.call("POST","/ai/chat","k",{message:"Ingredient requirements",selectedId:first.forecastId,draft:{recipeServings:1,recipeGrams:80}});
 assert.equal(ingredient.card.data.grams,(first.initial+first.reserve)*80);
 const changed=await f.call("POST","/forecasts","k",{...input,weather:"rain",event:"exam"},201);
 assert.equal(changed.estimateSource,"synthetic_ml_demo");
 const far=await f.call("POST","/forecasts","k",{...input,registered:500},201);assert.equal(far.estimateSource,"recorded_history");
 const pending=await f.call("POST","/ai/chat","k",{message:"Forecast",draft:input});
 const confirmed=await f.call("POST","/ai/proposals/"+pending.proposal.id+"/confirm","k",{});
 assert.equal(confirmed.card.data.estimateSource,"synthetic_ml_demo");
 await f.call("POST","/services","k",{input,actuals:{cooked:200,served:175,unmet:0,leftover:25}},201);
 const actual=await f.call("POST","/ai/chat","k",{message:"Compare with actual",selectedId:first.forecastId});
 assert.equal(actual.card.data.actualDemand,175);
 assert.equal(actual.card.data.signedError,first.initial-175);
 }finally{delete process.env.NOURVIA_ML_DEMO;delete process.env.NOURVIA_ML_DEMO_ORG;}
});

test("missing or corrupted artifacts fail integrity checks in isolated copy",async()=>{
 const {mkdtemp,copyFile,writeFile,rm}=await import("node:fs/promises");
 const {tmpdir}=await import("node:os");
 const {join}=await import("node:path");
 const {pathToFileURL}=await import("node:url");
 const d=await mkdtemp(join(tmpdir(),"nourvia-ml-"));
 try{
  await copyFile(new URL("../src/ml/predict.ts",import.meta.url),join(d,"predict.ts"));
  const isolated=await import(pathToFileURL(join(d,"predict.ts")).href);
  assert.throws(()=>isolated.loadModel());
  await writeFile(join(d,"model.json"),'{"schema":1}');await writeFile(join(d,"model.sha256"),"invalid");
  assert.throws(()=>isolated.loadModel(),/integrity/);
 }finally{await rm(d,{recursive:true,force:true});}
});
