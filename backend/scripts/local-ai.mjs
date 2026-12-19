// Local synthetic API only. No authentication bypass in the production handler.
import http from "node:http";
import {randomUUID} from "node:crypto";
import {prepare} from "../test/support.ts";
process.env.NOURVIA_AI_ENABLED="true";
// Ambient production settings must never turn a local replay into a paid call.
const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== "--bedrock")) {
  throw new Error("Usage: npm run ai:local [-- --bedrock]");
}
const live = args[0] === "--bedrock";
if (live && !process.env.AWS_PROFILE?.trim()) {
  throw new Error("Set AWS_PROFILE to your authorized test profile first.");
}
process.env.NOURVIA_AI_MODE = live ? "bedrock" : "mock";
if (live) {
  process.env.NOURVIA_AI_MAX_RETRIES = "0";
  console.warn("Live Bedrock requests may incur charges. Use fictional data only.");
}
process.env.NOURVIA_ML_DEMO="true";
process.env.NOURVIA_ML_DEMO_ORG="kitchen";
const {run,user,call}=prepare();
for(const role of ["admin","kitchen","donor","shelter","volunteer","recovery"])user(role,role,role);
for(const day of ["01","02","03"])await call("POST","/services","kitchen",{input:{serviceDate:"2026-01-"+day,slot:"dinner",registered:200,menu:["rice","dal"]},actuals:{cooked:200,served:170,leftover:30,unmet:0}},201);
http.createServer(async(req,res)=>{
 try{
  const role=String(req.headers["x-demo-role"]??"");
  if(!["admin","kitchen","donor","shelter","volunteer","recovery"].includes(role)||req.headers.origin){res.writeHead(403);return res.end("Local CLI only; specify X-Demo-Role.");}
  const chunks=[];let size=0;
  for await(const b of req){size+=b.length;if(size>64000){res.writeHead(413);res.end();return;}chunks.push(b);}
  const url=new URL(req.url,"http://127.0.0.1");
  const answer=await run({version:"2.0",rawPath:url.pathname,rawQueryString:url.search.slice(1),requestContext:{http:{method:req.method},authorizer:{jwt:{claims:{sub:role,token_use:"access","cognito:groups":role}}}},headers:{"idempotency-key":req.headers["idempotency-key"]??randomUUID()},body:size?Buffer.concat(chunks).toString("utf8"):undefined});
  res.writeHead(answer.statusCode,answer.headers);res.end(answer.body);
 }catch{res.writeHead(500);res.end("Local runner failed");}
}).listen(8787,"127.0.0.1", () => {
  console.log("Local NOVA http://127.0.0.1:8787 | provider=" + process.env.NOURVIA_AI_MODE + " | in-memory data | CLI only");
});
