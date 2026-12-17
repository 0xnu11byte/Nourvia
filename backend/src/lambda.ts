import { contract,validate } from "./contracts/openapi.ts";
import type { Operation } from "./contracts/openapi.ts";
import { docsResponse } from "./contracts/docs.ts";
import { awsAuth, confirmRegistration, register, sessionWithMembership, signIn } from "./services/auth.ts";
import type { AuthProvider } from "./services/auth.ts";
import { DomainError,requireState as check,uid } from "./models/model.ts";
import type { Actor,Fields } from "./models/model.ts";
import { awsLedger } from "./db/ledger.ts";
import type { Ledger } from "./db/ledger.ts";
import { awsProviders } from "./services/providers.ts";
import type { Providers } from "./services/providers.ts";
import { Workflow } from "./services/workflow.ts";

type Claims = Record<string,string|string[]|undefined>;
type GatewayEvent = {
  version?:string;rawPath?:string;rawQueryString?:string;headers?:Record<string,string|undefined>;
  body?:string;isBase64Encoded?:boolean;
  requestContext?:{http?:{method?:string};authorizer?:{jwt?:{claims?:Claims}}};
};
const routes=Object.entries(contract.paths).flatMap(([path,ops])=>{
  const vars=[...path.matchAll(/\{(\w+)\}/g)].map(m=>m[1]);
  const regex=new RegExp("^"+path.replace(/\{\w+\}/g,"([^/]+)")+"$");
  return Object.entries(ops).map(([method,operation])=>({vars,regex,method:method.toUpperCase(),operation}));
}).sort((a,b)=>a.vars.length-b.vars.length);
const groups=(claim:string|string[]|undefined)=>{
  if(Array.isArray(claim)) return claim;
  return (claim??"").replace(/^\[|\]$/g,"").split(/,\s*|\s+/).map(s=>s.replace(/^"|"$/g,""));
};
async function identity(ledger:Ledger,claims:Claims|undefined,op:Operation):Promise<Actor> {
  check(claims?.token_use==="access" && typeof claims.sub==="string" && /^[\w-]+$/.test(claims.sub),
    "A verified Cognito access token is required.",401,"unauthorized");
  const identified=claims.sub;
  const roles=groups(claims["cognito:groups"]);
  const membership=await ledger.get(`USER#${identified}`,"MEMBERSHIP");
  check(membership?.active && membership.sub===identified && typeof membership.org==="string" &&
    typeof membership.zone==="string" && roles.includes(membership.role) && op["x-nourvia-roles"].includes(membership.role),
    "Your account is not assigned to this role.",403,"forbidden");
  const org=await ledger.get(`ORG#${membership.org}`);
  check(org?.active && org.zone===membership.zone,"Your organization is not active in this service area.",403,"forbidden");
  return {sub:identified,org:membership.org,zone:membership.zone,role:membership.role};
}
function result(statusCode:number, payload:unknown) {
  return {statusCode,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"},body:JSON.stringify(payload)};
}
export function createHandler(ledger:Ledger,providers:Providers,auth?:AuthProvider,registrationZone?:string) {
  return async(event:GatewayEvent)=>{
    const requestId=uid();
    try {
      check(event.version==="2.0","Expected API Gateway HTTP API payload v2.",400,"validation_error");
      const path=(event.rawPath??"/").replace(/\/$/,"")||"/";
      const route=routes.find(r=>r.method===event.requestContext?.http?.method && r.regex.test(path));
      check(route,"Route not found.",404,"not_found");
      const operation=route.operation.operationId;
      const publicAuth=["login","loginChallenge","register","confirmRegistration"].includes(operation);
      const actor=publicAuth?undefined:await identity(ledger,event.requestContext?.authorizer?.jwt?.claims,route.operation);
      const match=route.regex.exec(path)!;
      const params=Object.fromEntries(route.vars.map((v,i)=>[v,match[i+1]]));
      const query=new URLSearchParams(event.rawQueryString??"");
      const headers=Object.fromEntries(Object.entries(event.headers??{}).map(([k,v])=>[k.toLowerCase(),v]));
      for(const p of route.operation.parameters??[]) {
        const value=p.in==="header"?headers[p.name.toLowerCase()]:p.in==="query"?query.get(p.name)??undefined:params[p.name];
        if(value!==undefined||p.required) validate(value,p.schema,p.name);
        if (p.in==="query" && value!==undefined) params[p.name]=value;
      }
      check(!params.cursor,"Cursor pagination is not available in this release.",400,"validation_error");
      const bodySchema=route.operation.requestBody?.content["application/json"].schema;
      let data:Fields={};
      if(bodySchema) {
        const bytes=Buffer.from(event.body??"",event.isBase64Encoded?"base64":"utf8");
        check(bytes.length<=64_000,"Request body is too large.",413,"payload_too_large");
        try{data=JSON.parse(bytes.toString("utf8"));}
        catch{throw new DomainError(400,"validation_error","Provide valid JSON.");}
        validate(data,bodySchema,"body");
      }
      const status=route.operation.responses["201"]?201:200;
      const responseSchema=route.operation.responses[String(status)].content["application/json"].schema;
      if (publicAuth) {
        if (!auth) throw new Error("Missing Cognito authentication provider.");
        let body;
        switch (operation) {
          case "login":
            body=await signIn(ledger,auth,data.username,data.password);
            break;
          case "loginChallenge":
            body=await sessionWithMembership(ledger,auth,await auth.challenge(data.username,data.session,data.challengeName,data.response));
            break;
          case "register":
            if (!registrationZone) throw new Error("Missing public registration service area.");
            body=await register(ledger,auth,registrationZone,{email:data.email,password:data.password,role:data.role,organizationName:data.organizationName});
            break;
          default:
            body=await confirmRegistration(ledger,auth,data.registrationId,data.code,data.password);
        }
        validate(body,responseSchema,"response");
        return result(status,body);
      }
      check(actor,"A verified Cognito access token is required.",401,"unauthorized");
      if(operation.startsWith("nova")) {params.actorScope=JSON.stringify(actor);check(process.env.NOURVIA_AI_ENABLED==="true","NOVA is disabled.",503,"ai_disabled");}
      const body=await new Workflow(ledger,providers,actor,undefined,requestId).execute({
        operation:route.operation.operationId,key:route.method==="GET"?undefined:headers["idempotency-key"],
        params,data,verify:value=>{
          try {validate(value,responseSchema,"response");}
          catch {throw new Error("Response does not match the API contract");}
        },
      });
      return result(status,body);
    } catch(error) {
      if(error instanceof DomainError) return result(error.status,{code:error.code,message:error.message,requestId});
      console.error("Nourvia request failed",requestId,error instanceof Error?error.name:"UnknownError");
      return result(500,{code:"internal_error",message:"The operation could not be completed.",requestId});
    }
  };
}
let live:ReturnType<typeof createHandler>|undefined;
export async function handler(event:GatewayEvent) {
  if (event.version === "2.0" && event.requestContext?.http?.method === "OPTIONS") {
    // API Gateway supplies the CORS headers from the deployed origin allowlist.
    return { statusCode: 204, headers: { "cache-control": "no-store" }, body: "" };
  }
  if (event.version === "2.0" && event.requestContext?.http?.method === "GET" && event.rawPath === "/docs") {
    return docsResponse();
  }
  if(!live) {
    const table=process.env.NOURVIA_TABLE,bucket=process.env.NOURVIA_BUCKET;
    const pool=process.env.NOURVIA_POOL,clientId=process.env.NOURVIA_CLIENT;
    if(!table||!bucket) throw new Error("Missing AWS storage configuration.");
    const [ledger,providers,auth]=await Promise.all([awsLedger(table),awsProviders(bucket),pool && clientId ? awsAuth(pool,clientId) : undefined]);
    live=createHandler(ledger,providers,auth,process.env.NOURVIA_REGISTRATION_ZONE);
  }
  return live(event);
}
