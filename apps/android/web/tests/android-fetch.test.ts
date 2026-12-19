import test from "node:test";
import assert from "node:assert/strict";
import { androidFetch } from "../lib/androidFetch";

test("Android bridge preserves request method, URL, JSON, bearer, idempotency and response errors",async()=>{
  let sent:any;
  const bridge={onmessage:null as null|((event:{data:string})=>void),postMessage(raw:string){
    sent=JSON.parse(raw);
    queueMicrotask(()=>this.onmessage?.({data:JSON.stringify({id:sent.id,status:409,body:'{"code":"STALE"}',headers:{"x-amzn-requestid":"trace"}})}));
  }};
  Object.defineProperty(globalThis,"window",{configurable:true,value:{location:{origin:"https://appassets.androidplatform.net"},NourviaNative:bridge}});
  try{
    const url="https://api.example/stage/requests/R1";
    const response=await androidFetch(url,{method:"PATCH",headers:{"Authorization":"Bearer test","Idempotency-Key":"key","Content-Type":"application/json"},body:'{"version":1}'});
    assert.equal(sent.url,url);
    assert.equal(sent.method,"PATCH");
    assert.equal(sent.body,'{"version":1}');
    assert.deepEqual(sent.headers,{"authorization":"Bearer test","idempotency-key":"key","content-type":"application/json"});
    assert.equal(response.status,409);
    assert.equal(response.headers.get("x-amzn-requestid"),"trace");
    assert.deepEqual(await response.json(),{code:"STALE"});
  }finally{Reflect.deleteProperty(globalThis,"window")}
});

test("Android bridge preserves binary upload and never adds an API bearer",async()=>{
  let sent:any;
  const bridge={onmessage:null as null|((event:{data:string})=>void),postMessage(raw:string){
    sent=JSON.parse(raw);
    queueMicrotask(()=>this.onmessage?.({data:JSON.stringify({id:sent.id,status:200,body:"",headers:{}})}));
  }};
  Object.defineProperty(globalThis,"window",{configurable:true,value:{location:{origin:"https://appassets.androidplatform.net"},NourviaNative:bridge}});
  try {
    await androidFetch("https://storage.example/key?signature=x",{method:"PUT",headers:{"Content-Type":"image/png"},body:new Uint8Array([0,255,1,2])});
    assert.equal(sent.encoding,"base64");
    assert.deepEqual(Array.from(Buffer.from(sent.body,"base64")),[0,255,1,2]);
    assert.deepEqual(sent.headers,{"content-type":"image/png"});
  }finally{Reflect.deleteProperty(globalThis,"window")}
});

test("Android bridge forwards cancellation",async()=>{
  const sent:any[]=[];
  const bridge={onmessage:null,postMessage(raw:string){sent.push(JSON.parse(raw));}};
  Object.defineProperty(globalThis,"window",{configurable:true,value:{location:{origin:"https://appassets.androidplatform.net"},NourviaNative:bridge}});
  try {
    const ctrl=new AbortController();
    const p=androidFetch("https://api.example/stage/health",{signal:ctrl.signal});
    ctrl.abort();
    await assert.rejects(p,/abort/i);
    assert.equal(sent[0].type,"request");
    assert.equal(sent[1].type,"cancel");
    assert.equal(sent[0].id,sent[1].id);
  }finally{Reflect.deleteProperty(globalThis,"window")}
});
