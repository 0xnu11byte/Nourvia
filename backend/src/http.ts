import { createServer } from "node:http";
import { contract } from "./contracts/openapi.ts";
import type { Repository } from "./models/model.ts";
import { applyCors } from "./middleware/cors.ts";
import { reply, reportError } from "./middleware/response.ts";
import { handleContractRoute } from "./routes/contract.ts";
import { handleDemoRoute } from "./routes/demo.ts";

export function api(repository: Repository) {
  return createServer(async (req,res)=>{
    try {
      applyCors(req,res);
      if (req.method==="OPTIONS") return reply(res,204,null);
      const address=req.socket.localAddress==="::1" ? "[::1]" : req.socket.localAddress??"127.0.0.1";
      const base=`http://${address}:${req.socket.localPort}/`;
      const url=new URL(req.url??"/",base), path=url.pathname.replace(/\/$/,"")||"/";
      if (req.method==="GET" && path==="/openapi.json") return reply(res,200,contract);
      if (req.method==="GET" && path==="/") {
        return reply(res,200,{name:"Nourvia TypeScript backend",mode:"local-demo",contract:"/openapi.json"});
      }
      if (await handleDemoRoute(req,res,repository,path,base)) return;
      return await handleContractRoute(req,res,repository,url,path,base);
    } catch (error) {
      return reportError(res,error);
    }
  });
}
