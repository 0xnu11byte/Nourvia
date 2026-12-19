// The original schema validation, authentication and retry logic all remain in
// transport.ts and cognito.ts. Only the network I/O is swapped on Android.
type Bridge = {
  postMessage(message: string): void;
  onmessage: ((event: { data: string }) => void) | null;
};
type Reply = { id: string; status?: number; body?: string; headers?: Record<string,string>; error?: string };
type Waiting = { resolve: (r: Response) => void; reject: (e: Error) => void; cleanup: () => void };
const pending = new Map<string,Waiting>();
let installed: Bridge | undefined;
const native = () => typeof window === "undefined" ? undefined :
  (window as unknown as { NourviaNative?: Bridge }).NourviaNative;

function listen(bridge: Bridge) {
  if (installed === bridge) return;
  installed=bridge;
  bridge.onmessage = ({data}) => {
    let r: Reply;
    try { r=JSON.parse(data); } catch { return; }
    const p=pending.get(r.id); if(!p)return;
    pending.delete(r.id);p.cleanup();
    if(r.error || !r.status) {p.reject(new TypeError(r.error || "Network request failed"));return;}
    try { p.resolve(new Response([204,205,304].includes(r.status)?null:r.body ?? "",{status:r.status,headers:r.headers})); }
    catch {p.reject(new TypeError("Invalid native response"));}
  };
}
export const androidFetch: typeof fetch = async (input,init) => {
  const bridge=native();
  if(!bridge)return globalThis.fetch(input,init);
  const req=new Request(input,init);
  const url=new URL(req.url);
  if(url.origin===window.location.origin)return globalThis.fetch(input,init);
  listen(bridge);
  const id=crypto.randomUUID();
  const signal=req.signal;
  if(signal.aborted)throw signal.reason;
  let body="",encoding="text";
  if(req.body){
    const mime=req.headers.get("content-type")??"";
    if(req.method==="PUT"&&mime.startsWith("image/")){
      const bytes=new Uint8Array(await req.arrayBuffer());
      if(bytes.length>5_000_000)throw new TypeError("Photo too large");
      const chunks:string[]=[];
      for(let i=0;i<bytes.length;i+=16384)chunks.push(String.fromCharCode(...bytes.subarray(i,i+16384)));
      body=btoa(chunks.join(""));encoding="base64";
    }else body=await req.text();
  }
  if(signal.aborted)throw signal.reason;
  const headers:Record<string,string>={};
  for(const k of ["authorization","content-type","idempotency-key"]) {
    const v=req.headers.get(k);if(v!==null)headers[k]=v;
  }
  return new Promise<Response>((resolve,reject)=>{
    const abort=()=>{
      pending.delete(id);
      signal.removeEventListener("abort",abort);
      try {bridge.postMessage(JSON.stringify({id,type:"cancel"}));}catch{}
      reject(signal.reason ?? new DOMException("Request aborted","AbortError"));
    };
    const cleanup=()=>signal.removeEventListener("abort",abort);
    pending.set(id,{resolve,reject,cleanup});
    signal.addEventListener("abort",abort,{once:true});
    try {bridge.postMessage(JSON.stringify({id,type:"request",url:req.url,method:req.method,headers,body,encoding}));}
    catch(e){pending.delete(id);cleanup();reject(e);}
  });
};
