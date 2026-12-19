import {test} from "node:test";
import assert from "node:assert/strict";
import {demoAgent} from "../lib/ai/demo";
import {seed,sample} from "../lib/fixtures";
import {apply,active,impact} from "../lib/api";
import type {Role,State} from "../lib/types";
import type {Command} from "../lib/api";
import {replySchema} from "../lib/ai/types";
test("NOVA demo uses the same reducer across all six roles",async()=>{
 let s=seed();
 const go=(c:Command,r:Role,a:string=r)=>{s=apply(s,c,r,a)};
 const agent=(r:Role,a:string=r)=>demoAgent(r,a,()=>s,async c=>{go(c,r,a);return true},new Map());
 const kitchen=agent("kitchen");
 const forecast=replySchema.parse(await kitchen.chat({message:"Help plan 200 dinner registrations"}));
 assert.equal(forecast.card?.data.estimate,172);
 assert.equal(s.forecast,undefined);await kitchen.confirm(forecast.proposal!.id);
 assert.equal((s as State).forecast?.estimate,172);
 await assert.rejects(kitchen.confirm(forecast.proposal!.id));
 go({op:"batches",data:sample},"donor");
 const donor=agent("donor");assert.equal((await donor.chat({message:"Show latest donation"})).selectedId,"45");
 go({op:"reviews",id:"45",version:1,reason:"Manual reviewer",cutoffAt:30,useBy:75,decision:"Approved"},"admin");
 const admin=agent("admin"),p=await admin.chat({message:"Find eligible destinations"});
 assert.equal(active(s).length,0);await admin.confirm(p.proposal!.id);
 go({op:"trips",action:"Accept"},"volunteer","V1");
 const v1=agent("volunteer","V1");
 const cancel=await v1.chat({message:"Cancel trip",reason:"Unavailable"});await v1.confirm(cancel.proposal!.id);
 await assert.rejects(v1.confirm(cancel.proposal!.id));
 const replan=await admin.chat({message:"Replan",selectedId:"45"});await admin.confirm(replan.proposal!.id);
 go({op:"trips",action:"Accept"},"volunteer","V2");
 const v2=agent("volunteer","V2"); const pick=await v2.chat({message:"Confirm pickup"});await v2.confirm(pick.proposal!.id);
 assert.equal(impact(s).meals,0);
 for(const a of active(s)){
  go({op:"match",id:a.id},"shelter",a.req);
  const shelter=agent("shelter",a.req);const receipt=await shelter.chat({message:"Confirm delivery receipt"});await shelter.confirm(receipt.proposal!.id);
 }
 assert.equal(impact(s).meals,45);
 go({op:"recovery",action:"Schedule",data:s.facility},"recovery");
 const recovery=agent("recovery");const collected=await recovery.chat({message:"Collect 8 kg"});await recovery.confirm(collected.proposal!.id);
 go({op:"recovery",action:"Received",weight:"8",data:s.facility},"recovery");
 const processed=await recovery.chat({message:"Process 8 kg"});await recovery.confirm(processed.proposal!.id);
 assert.equal(impact(s).kg,8);
});
test("Demo changes invalidate existing proposal",async()=>{
 let s=seed();const a=demoAgent("kitchen","kitchen",()=>s,async()=>true,new Map());
 const p=await a.chat({message:" forecast 200 registrations"});
 s=structuredClone(s);
 await assert.rejects(a.confirm(p.proposal!.id),/changed/);
});
