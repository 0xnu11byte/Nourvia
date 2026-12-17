import assert from "node:assert/strict";
import { test } from "node:test";
import { createHandler } from "../src/lambda.ts";
import type { Ledger,Change } from "../src/db/ledger.ts";
import { current,DomainError,minutes } from "../src/models/model.ts";
import type { Fields,Row } from "../src/models/model.ts";
import type { Providers } from "../src/services/providers.ts";
import type { AuthProvider } from "../src/services/auth.ts";

class Memory implements Ledger {
  rows=new Map<string,Row>();
  key(pk:string,sk="META"){return `${pk}|${sk}`;}
  async get(pk:string,sk="META"){return structuredClone(this.rows.get(this.key(pk,sk)));}
  async list(pk:string,{kind,limit=100}:{kind?:string;limit?:number}={}) {
    return structuredClone([...this.rows.values()].filter(r=>(r.PK===pk||r.G1PK===pk)&&(!kind||r.SK.startsWith(kind))).slice(0,limit));
  }
  async commit(changes:Change[]) {
    assert.equal(new Set(changes.map(c=>this.key(c.row.PK,c.row.SK))).size,changes.length,"Each row can be written only once");
    for(const {row,expect} of changes) {
      if(this.rows.get(this.key(row.PK,row.SK))?.version!==expect) {
        throw new DomainError(409,"state_conflict","Revision changed");
      }
    }
    for(const {row} of changes)this.rows.set(this.key(row.PK,row.SK),structuredClone(row));
  }
  put(PK:string,fields:Fields,SK="META"){
    const row={PK,SK,version:1,entity:"Test",...fields};
    this.rows.set(this.key(PK,SK),row);
  }
}

function prepare(auth?:AuthProvider) {
  const store=new Memory();
  const providers:Providers={
    signPut:async key=>`https://upload.example.test/${key}`,
    verifyObject:async()=>"v1",
    signGet:async(key,ver)=>`https://read.example.test/${key}?version=${ver}`,
    driveMinutes:async()=>7,
  };
  const run=createHandler(store,providers,auth,"one");
  const identities:Record<string,string>={};
  const orgs=new Set();
  const roles:Record<string,string>={};
  function user(sub:string,role:string,org:string,zone="one") {
    identities[sub]=org;
    roles[sub]=role;
    if(!orgs.has(org)){
      store.put(`ORG#${org}`,{org,zone,kind:role,active:true,verified:true,G1PK:`ZONE#${zone}#Organization`,
        acceptedMaterials:["prepared_food"],capacityGrams:10000});
      store.put(`LOC#${org}`,{org,zone,lng:77,lat:29});
      orgs.add(org);
    }
    store.put(`USER#${sub}`,{sub,role,org,zone,active:true},"MEMBERSHIP");
  }
  let seq=0;
  async function call(method:string,rawPath:string,sub?:string,body?:Fields,status=200,key?:string,override?:Fields){
    const event={
      version:"2.0",rawPath,requestContext:{http:{method},authorizer:sub?{jwt:{claims:{
        sub,token_use:"access","cognito:groups":roles[sub],...override,
      }}}:undefined},
      headers:{"idempotency-key":key??`key-${++seq}`},
      body:body===undefined?undefined:JSON.stringify(body),
    };
    const res=await run(event);
    assert.equal(res.statusCode,status,res.body);
    return JSON.parse(res.body);
  }
  return {store,user,call};
}

test("Self-registration verifies email, creates isolated membership, and returns the selected partner role",async()=>{
  const signup = new Map<string,{email:string; password:string; sub:string; confirmed:boolean}>();
  const groups:string[]=[];
  let failGroup=true;
  const auth:AuthProvider={
    async signUp(username,email,password) {
      signup.set(username,{email,password,sub:`sub-${username}`,confirmed:false});
      return `sub-${username}`;
    },
    async confirm(username,code) {
      if(code!=="123456") throw new DomainError(400,"validation_error","Wrong code");
      signup.get(username)!.confirmed=true;
    },
    async login(username,password) {
      const account=signup.get(username);
      if(!account?.confirmed || account.password!==password) throw new DomainError(401,"unauthorized","Invalid credentials");
      return {accessToken:username};
    },
    async user(accessToken) {
      const account=signup.get(accessToken)!;
      return {sub:account.sub,email:account.email,emailVerified:account.confirmed};
    },
    async assignGroup(_username,role) {
      if(failGroup) {
        failGroup=false;
        throw new DomainError(409,"state_conflict","Retry group assignment");
      }
      groups.push(role);
    },
    async challenge() {
      throw new Error("No Cognito challenge expected");
    },
  };
  const {store,user,call}=prepare(auth);
  user("existing-kitchen","kitchen","existing");
  const password="A-long-password-123!";
  const input={email:"member@example.test",password,role:"kitchen",organizationName:"New kitchen"};
  await call("POST","/auth/register",undefined,{...input,role:"admin"},400);
  await call("POST","/auth/register",undefined,{...input,organization:"existing"},400);
  await call("POST","/auth/register",undefined,{...input,zone:"other"},400);
  assert.equal(signup.size,0);
  const start=await call("POST","/auth/register",undefined,input,201);
  assert.equal(start.status,"confirmation_required");
  const username=signup.keys().next().value!;
  const sub=signup.get(username)!.sub;
  const confirmation={registrationId:start.registrationId,code:"123456",password};
  await call("POST","/auth/login",undefined,{username:input.email,password},401);
  await call("POST","/auth/register/confirm",undefined,{...confirmation,code:"654321"},400);
  await call("POST","/auth/register/confirm",undefined,{...confirmation,password:"wrong-password"},401);
  assert.equal(await store.get(`USER#${sub}`,"MEMBERSHIP"),undefined);
  await call("POST","/auth/register/confirm",undefined,confirmation,409);
  const session=await call("POST","/auth/register/confirm",undefined,confirmation);
  assert.deepEqual([session.role,session.zone,session.accessToken],["kitchen","one",username]);
  assert.notEqual(session.organization,"existing");
  assert.equal((await store.get(`ORG#${session.organization}`))?.verified,false);
  assert.deepEqual(groups,["kitchen"]);
  assert.deepEqual(await call("POST","/auth/login",undefined,{username:input.email,password}),session);
  assert.deepEqual(await call("GET","/health",sub,undefined,200,undefined,{"cognito:groups":"kitchen"}),{authenticated:true,seeded:false});
  await call("POST","/auth/register",undefined,input,409);
  assert.equal(signup.size,1);

  const volunteer=await call("POST","/auth/register",undefined,{...input,email:"driver@example.test",role:"volunteer"},201);
  const volunteerSession=await call("POST","/auth/register/confirm",undefined,{registrationId:volunteer.registrationId,code:"123456",password});
  assert.equal(volunteerSession.role,"volunteer");
  assert.deepEqual(groups,["kitchen","volunteer"]);
});

test("Empty ledger requires a Cognito access token, active membership and a matching group",async()=>{
  const {store,user,call}=prepare();
  assert.equal(store.rows.size,0);
  await call("GET","/health",undefined,undefined,401);
  await call("GET","/health","missing",undefined,403,undefined,{"cognito:groups":"admin"});
  user("alice","admin","operator");
  await call("GET","/health","alice",undefined,401,undefined,{token_use:"id"});
  await call("GET","/health","alice",undefined,403,undefined,{"cognito:groups":"donor"});
  assert.deepEqual(await call("GET","/health","alice"),{authenticated:true,seeded:false});
  const operations=await call("GET","/operations","alice");
  assert.deepEqual([operations.batches,operations.requests,operations.trips],[[],[],[]]);
  await call("POST","/demo/reset","alice",{},404);
});

test("Authenticated route runs on recorded windows, reassigns a claim and counts receipts once",async()=>{
  const {user,call}=prepare();
  user("alice","admin","operator");
  user("owner","donor","kitchen-a");
  user("review-other","admin","outside","other-zone");
  user("shelter-a","shelter","shelter-a");
  user("shelter-b","shelter","shelter-b");
  user("driver-a","volunteer","drivers");
  user("driver-b","volunteer","drivers");
  const now=current();
  const reservation=(locationRef:string,requested:number)=>({locationRef,requested,diet:"veg",allergenExclusions:[],
    urgency:"normal",receiveFrom:minutes(now,-30),closeAt:minutes(now,120)});
  const reqA=await call("POST","/requests","shelter-a",reservation("shelter-a",30),201);
  const reqB=await call("POST","/requests","shelter-b",reservation("shelter-b",15),201);
  for(const u of ["driver-a","driver-b"]) await call("PUT","/volunteers/me/availability",u,{available:true,capacity:45});
  const photo=await call("POST","/uploads","owner",{mime:"image/jpeg",sizeBytes:125},201);
  const batch=await call("POST","/batches","owner",{source:"external",dish:"Packed meals",qty:45,unit:"meal",diet:"veg",allergens:[],
    cookedAt:minutes(now,-20),storage:{storage:"verified storage",previouslyServed:false,packaging:"sealed"},locationRef:"kitchen-a",
    uploadId:photo.id},201);
  await call("GET",`/batches/${batch.id}`,"review-other",undefined,403);
  const evidence=await call("GET",`/batches/${batch.id}/evidence`,"alice");
  assert.match(evidence.photoUrl,/version=v1/);
  await call("POST",`/batches/${batch.id}/reviews`,"alice",{version:1,decision:"APPROVED",missing:[],
    reason:"Reviewer approved records",cutoffAt:minutes(now,45),useBy:minutes(now,90)},201);
  const plan=await call("POST","/plans","alice",{batchId:batch.id},201);
  assert.deepEqual(plan.stops.map((s:Fields)=>[s.requestId,s.qty]),[[reqA.id,30],[reqB.id,15]]);
  const trip=await call("POST","/reservations","alice",{planId:plan.id,batchVersion:2},201,"reserve-key");
  assert.deepEqual(await call("POST","/reservations","alice",{planId:plan.id,batchVersion:2},201,"reserve-key"),trip);
  await call("POST",`/trips/${trip.id}/accept`,"driver-a",{version:1});
  await call("POST",`/trips/${trip.id}/cancel`,"driver-a",{version:2,reason:"Driver unavailable"});
  await call("POST",`/trips/${trip.id}/accept`,"driver-b",{version:3});
  await call("POST",`/trips/${trip.id}/pickup`,"driver-a",{version:4},403);
  await call("POST",`/trips/${trip.id}/pickup`,"driver-b",{version:4});
  const input={allocationId:plan.stops[0].allocationId,acceptedQty:30};
  await call("POST","/receipts","shelter-b",input,403);
  const receipt=await call("POST","/receipts","shelter-a",input,201,"first-receipt");
  assert.deepEqual(await call("POST","/receipts","shelter-a",input,201,"first-receipt"),receipt);
  assert.deepEqual(await call("POST","/receipts","shelter-a",input,201),receipt);
  await call("POST","/receipts","shelter-b",{allocationId:plan.stops[1].allocationId,acceptedQty:15},201);
  assert.equal((await call("GET","/impact","alice")).mealsDelivered,45);
  assert.equal((await call("GET","/impact","shelter-a")).mealsDelivered,30);
  assert.equal((await call("GET",`/trips/${trip.id}`,"alice")).state,"COMPLETED");
});

test("Forecast requires recorded services; recovery uses measured weight",async()=>{
  const {user,call}=prepare();
  user("operator","admin","operator");
  user("kitchen-owner","kitchen","kitchen");
  user("processor","recovery","processor");
  const input={serviceDate:"2025-02-01",slot:"dinner",registered:100,menu:["rice"]};
  await call("POST","/forecasts","kitchen-owner",input,409);
  for (const [day,served] of [["01",70],["02",80],["03",90]] as const) {
    await call("POST","/services","kitchen-owner",{input:{...input,serviceDate:`2025-01-${day}`},
      actuals:{cooked:100,served,leftover:100-served,unmet:0}},201);
  }
  assert.equal((await call("POST","/forecasts","kitchen-owner",input,201)).initial,80);
  const batch=await call("POST","/batches","kitchen-owner",{source:"kitchen",dish:"Prepared material",qty:2800,unit:"g",
    diet:"unspecified",allergens:[]},201);
  await call("POST",`/batches/${batch.id}/reviews`,"operator",{version:1,decision:"RECOVERY_ONLY",missing:[],reason:"Recovery eligible"},201);
  const recovery=await call("POST","/recovery","operator",{batchId:batch.id,material:"prepared_food",estimatedGrams:2800},201);
  await call("POST",`/recovery/${recovery.id}/accept`,"processor",{version:1});
  await call("POST",`/recovery/${recovery.id}/collect`,"processor",{version:2,grams:2500});
  await call("POST",`/recovery/${recovery.id}/process`,"processor",{version:3,grams:2200});
  assert.deepEqual(await call("GET","/impact","operator"),{mealsDelivered:0,gramsCollected:2500,gramsProcessed:2200});
});
