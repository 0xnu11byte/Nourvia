import type {Workflow} from "../services/workflow.ts";
import type {Fields} from "../models/model.ts";
import {requireState as check,DomainError} from "../models/model.ts";
import {settings} from "./config.ts";
import {inference} from "./provider.ts";
import {specialistPrompts} from "./prompts.ts";
import {imageSize} from "image-size";
import jpeg from "jpeg-js";
import pngjs from "pngjs";
export function sanitizeImage(bytes:Uint8Array){
 check(bytes.length>0&&bytes.length<=5_000_000,"Photo must be at most 5 MB.",400,"invalid_photo");
 try{
  const dims=imageSize(bytes);
  check(["jpg","png"].includes(dims.type??"")&&dims.width>0&&dims.height>0&&dims.width*dims.height<=8_000_000,"NOVA analyzes JPEG/PNG images up to 8 million pixels. Use manual review for other images.",400,"invalid_photo");
  const decoded=dims.type==="jpg"?jpeg.decode(bytes,{useTArray:true,maxResolutionInMP:8,maxMemoryUsageInMB:96}):pngjs.PNG.sync.read(Buffer.from(bytes));
  check(decoded.width===dims.width&&decoded.height===dims.height,"Invalid dimensions.",400,"invalid_photo");
  const scale=Math.min(1,1024/Math.max(decoded.width,decoded.height)),width=Math.max(1,Math.round(decoded.width*scale)),height=Math.max(1,Math.round(decoded.height*scale));
  const rgba=Buffer.alloc(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const from=4*(Math.min(decoded.height-1,Math.floor(y/scale))*decoded.width+Math.min(decoded.width-1,Math.floor(x/scale))),to=4*(y*width+x);
   for(let c=0;c<4;c++)rgba[to+c]=decoded.data[from+c];
  }
  return {format:"jpeg" as const,bytes:jpeg.encode({data:rgba,width,height},80).data};
 }catch(e){if(e instanceof DomainError)throw e;throw new DomainError(400,"invalid_photo","Photo could not be safely decoded. Use manual review.")}
}
export function cleanObservation(raw:unknown){
 const r=raw as Fields;
 const array=(v:unknown)=>Array.isArray(v)&&v.length<=8&&v.every(s=>typeof s==="string"&&s.length<=200);
 check(r&&typeof r==="object"&&array(r.possibleDishNames)&&array(r.visibleConcerns)&&typeof r.visiblePackaging==="string"&&r.visiblePackaging.length<=200&&["high","medium","low"].includes(r.uncertainty),"Model returned an invalid observation. Continue manual review.",503,"invalid_model_output");
 // No model-selected decision or safety fields are accepted.
 const safe=(s:string)=>!/(safe to eat|edible|certif|allergen.free|approved|no contamination|safe for consumption|expiry|expires|shelf.life|temperature)/i.test(s);
 return {possibleDishNames:r.possibleDishNames.filter(safe),visiblePackaging:safe(r.visiblePackaging)?r.visiblePackaging:"Requires manual assessment",visibleConcerns:r.visibleConcerns.filter(safe),uncertainty:r.uncertainty,requiresHumanReview:true,recommendedAction:"REQUEST_INFORMATION"};
}
export function missingEvidence(row:Fields){
 return ["dish","qty","cookedAt","storage","locationRef"].filter(key=>!row[key]).concat(row.storage&&!row.storage.packaging?["packaging"]:[]);
}
export async function screen(w:Workflow,data:Fields){
 const {batchId,uploadId}=data;
 check(Boolean(batchId)!==Boolean(uploadId),"Select exactly one batch or upload.",400,"validation_error");
 let key:string,version:string,known:Fields={};
 if(batchId){
  const row=w.scope(await w.get("BATCH#"+batchId));known=row;key=row.photoObjectKey;version=row.photoVersion;
 }else{
  check(w.actor.role!=="admin","Administrators screen submitted batches.",403,"forbidden");
  const row=w.scope(await w.get("UPLOAD#"+uploadId));key=row.objectKey;version=await w.providers.verifyObject(key,row.mime,row.sizeBytes);
 }
 check(key&&version&&w.providers.readImage,"No accessible photo. Continue manual review.",409);
 const image=sanitizeImage(await w.providers.readImage(key,version));
 const cfg=settings();
 const observation=cfg.mode==="bedrock"?cleanObservation(await inference(specialistPrompts.screening,{task:"Describe visible food and packaging only. Do not transcribe private text."},image,w.correlationId)):{possibleDishNames:[],visiblePackaging:"Not visually assessed in mock provider",visibleConcerns:[],uncertainty:"high",requiresHumanReview:true,recommendedAction:"REQUEST_INFORMATION"};
 return {intent:"IMAGE_SCREENING",source:cfg.mode==="bedrock"?"model_observation":"mock_provider",message:"Visual observations are suggestions only. Confirm handling, preparation time, quantity and ingredients manually. Human review remains mandatory.",card:{kind:"evidence",data:{...observation,missingFields:missingEvidence(known)}}};
}
