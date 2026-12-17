import type { IncomingMessage, ServerResponse } from "node:http";
import { validate } from "../contracts/openapi.ts";
import { actors, seed } from "../models/model.ts";
import type { Repository } from "../models/model.ts";
import { authenticate } from "../middleware/auth.ts";
import { bytes, readJSON } from "../middleware/body.ts";
import { reply } from "../middleware/response.ts";
import { Workflow } from "../services/workflow.ts";

export async function handleDemoRoute(
  req: IncomingMessage,res: ServerResponse,repository: Repository,path: string,base: string
): Promise<boolean> {
  if (req.method==="GET" && path==="/demo/session") {
    const actor=authenticate(req);
    const clock=await repository.run(false,s=>new Workflow(s,actor,base).now);
    reply(res,200,{role:actor.role,subject:actor.subject,organization:actor.org??null,clock,mode:"demo"});
    return true;
  }
  if (req.method==="POST" && path==="/demo/reset") {
    authenticate(req,["admin"]);
    await repository.run(true,state=>{Object.assign(state,seed());});
    reply(res,200,{reset:true});
    return true;
  }
  if (req.method==="POST" && path==="/demo/clock") {
    const actor=authenticate(req,["admin"]), body=await readJSON(req);
    validate(body,{type:"object",required:["clock"],additionalProperties:false,properties:{
      clock:{type:"string",format:"date-time",pattern:"^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$"}
    }});
    reply(res,200,await repository.run(true,s=>new Workflow(s,actor,base).advanceClock(body.clock)));
    return true;
  }
  const upload=/^\/demo\/uploads\/([-\w]+)$/.exec(path);
  if (req.method==="PUT" && upload) {
    const data=await bytes(req,5_000_000);
    await repository.run(true,s=>new Workflow(s,actors["demo-admin"],base)
      .verifyUpload(upload[1],req.headers["content-type"],data));
    reply(res,204,null);
    return true;
  }
  return false;
}
