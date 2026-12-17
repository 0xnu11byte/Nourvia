import fs from "node:fs";
const j=JSON.parse(fs.readFileSync("openapi.json","utf8"));
const str=(max=2000)=>({type:"string",minLength:1,maxLength:max});
const id={type:"string",pattern:"^[A-Za-z0-9_-]{1,100}$"},obj=(properties,required=[])=>({type:"object",properties,required,additionalProperties:false}),any={type:"object",additionalProperties:true};
const ref=n=>({$ref:"#/components/schemas/"+n});
Object.assign(j.components.schemas,{
 NovaChat:obj({message:str(),selectedId:id,priorIntent:str(80),operation:str(80),draft:any,params:any,reason:str(),serviceDate:{type:"string",format:"date"}},["message"]),
 NovaScreen:obj({batchId:id,uploadId:id}),
 NovaConfirm:obj({}),
 NovaProposal:obj({id,operation:str(80),data:any,params:any,expiresAt:{type:"string",format:"date-time"}},["id","operation","data","params","expiresAt"]),
 NovaResponse:obj({intent:str(80),message:str(),source:{type:"string",enum:["backend","backend_planner","model_observation","mock_provider"]},selectedId:id,id,card:obj({kind:str(80),data:any},["kind","data"]),proposal:ref("NovaProposal")},["intent","message","source"])
});
const refBody=n=>({content:{"application/json":{schema:ref(n)}}});
const e=j.paths["/forecasts"].post;
for(const [path,op,body,roles] of [["/ai/chat","novaChat","NovaChat",j.paths["/health"].get["x-nourvia-roles"]],["/ai/screen","novaScreen","NovaScreen",["donor","kitchen","admin"]],["/ai/proposals/{id}/confirm","novaConfirm","NovaConfirm",j.paths["/health"].get["x-nourvia-roles"]]]){
 j.paths[path]={post:{...structuredClone(e),operationId:op,"x-nourvia-roles":roles,parameters:[...e.parameters,...(path.includes("{id}")?[{name:"id",in:"path",required:true,schema:id}]:[])],requestBody:{required:true,...refBody(body)},responses:{...Object.fromEntries(Object.entries(e.responses).filter(([k])=>k!=="201")),"200":{description:"Validated NOVA result",...refBody("NovaResponse")},"503":{description:"NOVA unavailable",...refBody("Error")}}}}
}
fs.writeFileSync("openapi.json",JSON.stringify(j,null,2)+"\n");
