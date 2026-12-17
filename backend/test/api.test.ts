import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { api } from "../src/http.ts";
import { DynamoRepository } from "../src/dynamo.ts";
import { SqliteRepository } from "../src/sqlite.ts";
import type { Fields, Repository } from "../src/model.ts";
import { DynamoDouble } from "./dynamo-double.ts";

async function start(repo: Repository) {
  const server=api(repo).listen(0,"127.0.0.1");
  await once(server,"listening");
  const address=server.address();
  assert(address && typeof address!=="string");
  const url=`http://127.0.0.1:${address.port}`;
  let seq=0;
  async function call(method: string,path: string,body?:Fields,role="demo-admin",expected=200,retry?:string) {
    const response=await fetch(url+path,{method,headers:{
      authorization:`Bearer ${role}`,"content-type":"application/json","idempotency-key":retry??`test-${++seq}`,
    },body:body===undefined?undefined:JSON.stringify(body)});
    const result=await response.json();
    assert.equal(response.status,expected,JSON.stringify(result));
    return result;
  }
  let closing: Promise<void> | undefined;
  const close=()=>closing??=(async()=>{
    try {
      await new Promise<void>((resolve,reject)=>server.close(error=>error ? reject(error) : resolve()));
    } finally {
      repo.close?.();
    }
  })();
  return {url,call,close};
}
const review={version:1,decision:"APPROVED",missing:[],reason:"Reviewed fictional handling.",
              cutoffAt:"2026-12-17T14:52:00Z",useBy:"2026-12-17T15:45:00Z"};
const clock=(time:string)=>({clock:`2026-12-17T${time}Z`});

async function reserve(call: Awaited<ReturnType<typeof start>>["call"]) {
  await call("POST","/plans",{batchId:"45"},"demo-admin",409);
  await call("POST","/batches/45/reviews",review,"demo-donor",403);
  await call("POST","/batches/45/reviews",review,"demo-admin",201);
  const plan=await call("POST","/plans",{batchId:"45"},"demo-admin",201);
  assert.deepEqual(plan.stops.map((s:Fields)=>[s.requestId,s.qty]),[["B",30],["C",15]]);
  assert.equal(plan.route.slackMinutes,7);
  const data={planId:plan.id,batchVersion:2};
  const trip=await call("POST","/reservations",data,"demo-admin",201,"first-reservation");
  assert.deepEqual(await call("POST","/reservations",data,"demo-admin",201,"first-reservation"),trip);
  await call("POST","/reservations",data,"demo-admin",409);
  return {plan,trip};
}

for(const store of ["sqlite","dynamodb"] as const) {
  test(`${store}: full rescue and recovery through the HTTP API`,async(t)=>{
    const client=new DynamoDouble();
    const repo=store==="sqlite" ? new SqliteRepository(":memory:") : new DynamoRepository(client,"demo-table");
    const {call,url,close}=await start(repo);
    t.after(close);
    assert.equal((await fetch(url+"/health")).status,401);
    assert.equal((await call("GET","/health")).seeded,true);
    const forecast=await call("POST","/forecasts",{serviceDate:"2026-12-17",slot:"dinner",registered:200,menu:["dal"]},
                              "demo-kitchen",201);
    assert.deepEqual([forecast.low,forecast.high,forecast.initial,forecast.reserve],[174,186,175,11]);
    const {plan,trip}=await reserve(call);
    await call("POST",`/trips/${trip.id}/accept`,{version:1},"demo-driver-1");
    await call("POST","/demo/clock",clock("14:38:00"));
    await call("POST",`/trips/${trip.id}/cancel`,{version:2,reason:"Unavailable"},"demo-driver-1");
    await call("POST",`/trips/${trip.id}/accept`,{version:3},"demo-driver-2");
    await call("POST",`/trips/${trip.id}/pickup`,{version:4},"demo-driver-1",403);
    await call("POST","/demo/clock",clock("14:45:00"));
    await call("POST",`/trips/${trip.id}/pickup`,{version:4},"demo-driver-2");
    const [b,c]=plan.stops.map((s:Fields)=>s.allocationId);
    const payload={allocationId:b,acceptedQty:30};
    await call("POST","/receipts",payload,"demo-shelter-C",403);
    await call("POST","/receipts",payload,"demo-shelter",409);
    await call("POST","/demo/clock",clock("15:00:00"));
    const receipt=await call("POST","/receipts",payload,"demo-shelter",201,"receipt-b");
    assert.equal((await call("GET","/impact")).mealsDelivered,30);
    await call("POST","/demo/clock",clock("15:13:00"));
    await call("POST","/receipts",{allocationId:c,acceptedQty:15},"demo-shelter-C",201);
    assert.deepEqual(await call("POST","/receipts",payload,"demo-shelter",201,"receipt-b"),receipt);
    assert.deepEqual(await call("POST","/receipts",payload,"demo-shelter",201),receipt);
    await call("POST","/receipts",{...payload,acceptedQty:29},"demo-shelter",409,"receipt-b");
    const shelterTrip=await call("GET",`/trips/${trip.id}`,undefined,"demo-shelter");
    assert.equal(shelterTrip.state,"COMPLETED");
    assert.equal(shelterTrip.stops.length,1);
    await call("POST","/recovery/scraps-1/accept",{version:1},"demo-recovery");
    await call("POST","/recovery/scraps-1/collect",{version:2,grams:2100},"demo-recovery");
    await call("POST","/recovery/scraps-1/process",{version:3,grams:1800},"demo-recovery");
    assert.deepEqual(await call("GET","/impact"),{mealsDelivered:45,gramsCollected:2100,gramsProcessed:1800});
    await call("POST","/demo/reset",{},"demo-donor",403);
    await call("POST","/demo/reset",{});
    assert.deepEqual(await call("GET","/impact"),{mealsDelivered:0,gramsCollected:0,gramsProcessed:0});
  });
}

test("DynamoDB rejects a competing claim and releases expired allocations",async(t)=>{
  const client=new DynamoDouble();client.deferRead=true;
  const {call,url,close}=await start(new DynamoRepository(client,"demo-table"));t.after(close);
  const {trip}=await reserve(call);
  const responses=await Promise.all([1,2].map(i=>fetch(url+`/trips/${trip.id}/accept`,{
    method:"POST",headers:{authorization:`Bearer demo-driver-${i}`,"idempotency-key":`parallel-${i}`},
    body:JSON.stringify({version:1}),
  })));
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  await Promise.all(responses.map(r=>r.json()));
  await call("POST","/demo/clock",clock("14:53:00"));
  assert.equal((await call("GET",`/trips/${trip.id}`)).state,"CANCELLED");
  const requests=(await call("GET","/operations")).requests;
  assert.deepEqual(requests.filter((r:Fields)=>["B","C"].includes(r.id)).map((r:Fields)=>r.openQty),[30,15]);
  assert.equal(client.rows.get("BATCH#45|META")?.G1PK.S,"SD#APPROVED");
});

test("SQLite survives reopening and enforces donor scope and media intake",async(t)=>{
  const directory=await mkdtemp(join(tmpdir(),"nourvia-test-"));
  const db=join(directory,"demo.sqlite3");
  const first=await start(new SqliteRepository(db));
  let reopened: Awaited<ReturnType<typeof start>> | undefined;
  t.after(async()=>{
    await reopened?.close();
    await first.close();
    await rm(directory,{recursive:true,force:true,maxRetries:8,retryDelay:100});
  });
  const {call}=first;
  const png=Buffer.from("89504e470d0a1a0a00","hex");
  const upl=await call("POST","/uploads",{mime:"image/png",sizeBytes:png.length},"demo-donor",201);
  assert.equal((await fetch(upl.putUrl,{method:"PUT",body:png,headers:{"content-type":"image/png"}})).status,204);
  const saved=await call("POST","/batches",{source:"external",dish:"Demo trays",qty:12,unit:"meal",
                         diet:"veg",allergens:[],uploadId:upl.id,locationRef:"Caterer"},"demo-donor",201);
  assert.equal(saved.state,"HOLD");
  await call("GET",`/batches/${saved.id}`,undefined,"demo-kitchen",403);
  await first.close();
  reopened=await start(new SqliteRepository(db));
  assert.equal((await reopened.call("GET",`/batches/${saved.id}`,undefined,"demo-donor")).dish,"Demo trays");
});

test("DynamoDB does not overwrite an existing seed item",async()=>{
  const client=new DynamoDouble();
  const old={PK:{S:"DEMO#01"},SK:{S:"READY"}};
  client.rows.set("DEMO#01|READY",old);
  await assert.rejects(new DynamoRepository(client,"demo").run(false,s=>s),/fresh demo table/);
  assert.deepEqual([...client.rows.values()],[old]);
});
