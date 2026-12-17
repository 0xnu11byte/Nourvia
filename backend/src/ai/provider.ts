import {BedrockRuntimeClient, ConverseCommand} from "@aws-sdk/client-bedrock-runtime";
import {DomainError} from "../models/model.ts";
import {settings} from "./config.ts";
import {promptVersion} from "./prompts.ts";
export type Image={bytes:Uint8Array,format:"jpeg"|"png"};
let cached:{region:string,client:BedrockRuntimeClient}|undefined;
export async function inference(system:string,data:unknown,image?:Image,correlationId="connectivity",send?: (command:ConverseCommand,signal:AbortSignal)=>Promise<any>){
 const cfg=settings();
 if(cfg.mode!=="bedrock")throw new DomainError(503,"ai_configuration","Bedrock inference requires bedrock mode.");
 if(!cached||cached.region!==cfg.region)cached={region:cfg.region,client:new BedrockRuntimeClient({region:cfg.region,maxAttempts:1})};
 const start=Date.now(); const deadline=start+cfg.timeout; let last="provider_error";
 for(let i=0;i<Math.min(cfg.maxCalls,1+cfg.retries);i++){
  try{
   const remaining=deadline-Date.now();if(remaining<250)break;
   const cmd=new ConverseCommand({modelId:cfg.model,system:[{text:system}],messages:[{role:"user",content:[{text:JSON.stringify(data).slice(0,18000)},...(image?[{image:{format:image.format,source:{bytes:image.bytes}}} as const]:[])]}],inferenceConfig:{maxTokens:cfg.tokens,temperature:0}});
   const signal=AbortSignal.timeout(remaining);
   const out=send?await send(cmd,signal):await cached.client.send(cmd,{abortSignal:signal});
   const raw=out.output?.message?.content?.filter(x=>x.text).map(x=>x.text).join("")??"";
   if(out.stopReason==="max_tokens"||raw.length>14000)throw new SyntaxError("InvalidOutput");
   const parsed=JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/g,""));
   console.info(JSON.stringify({event:"nova_inference",correlationId,promptVersion,model:cfg.model,ms:Date.now()-start,calls:i+1,status:"parsed",inputTokens:out.usage?.inputTokens,outputTokens:out.usage?.outputTokens}));
   return parsed;
  }catch(e){last=e instanceof Error?e.name:"UnknownError";if(!/Throttl|Timeout|Abort|ServiceUnavailable|SyntaxError|InternalServer|ModelNotReady|ModelTimeout|ECONNRESET/.test(last)||Date.now()>=deadline)break}
 }
 console.warn(JSON.stringify({event:"nova_inference",correlationId,promptVersion,model:cfg.model,ms:Date.now()-start,status:"failed",reason:last}));
 throw new DomainError(503,"ai_provider_unavailable","NOVA could not complete model inference. Retry or use the manual dashboard.");
}
