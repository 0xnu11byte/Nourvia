import {DomainError} from "../models/model.ts";
export function settings(){
 const number=(name:string,def:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,Math.trunc(process.env[name]!==undefined&&Number.isFinite(Number(process.env[name]))?Number(process.env[name]):def)));
 const mode=process.env.NOURVIA_AI_MODE??"mock";
 if(!["mock","bedrock"].includes(mode))throw new DomainError(503,"ai_configuration","Unknown NOVA provider.");
 return {enabled:process.env.NOURVIA_AI_ENABLED==="true",mode,model:process.env.NOURVIA_BEDROCK_MODEL_ID||"eu.amazon.nova-lite-v1:0",region:process.env.NOURVIA_BEDROCK_REGION||process.env.AWS_REGION||"eu-north-1",timeout:number("NOURVIA_AI_TIMEOUT_MS",8500,1000,10000),tokens:number("NOURVIA_AI_MAX_OUTPUT_TOKENS",600,100,1000),ttl:number("NOURVIA_AI_PROPOSAL_TTL_SECONDS",180,30,240),maxCalls:number("NOURVIA_AI_MAX_MODEL_CALLS",3,1,3),retries:number("NOURVIA_AI_MAX_RETRIES",1,0,1)};
}
