import assert from "node:assert/strict";
import { createHandler } from "../src/lambda.ts";
import type { Ledger,Change } from "../src/db/ledger.ts";
import { DomainError } from "../src/models/model.ts";
import type { Fields,Row } from "../src/models/model.ts";
import type { AuthProvider } from "../src/services/auth.ts";
import type { Providers } from "../src/services/providers.ts";

export class Memory implements Ledger {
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

export function prepare(auth?:AuthProvider) {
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
  return {store,user,call,providers,run,roles};
}

