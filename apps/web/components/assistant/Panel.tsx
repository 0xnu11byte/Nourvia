"use client";
import {useState,useRef,useEffect} from "react";
import {X,Sparkles,Send,ImagePlus} from "lucide-react";
import {Button} from "../ui/button";
import type {Role} from "@/lib/types";
import type {Agent,Reply,Chat,RecordData} from "@/lib/ai/types";
import {suggestions} from "./Launcher";
import {KitchenSummary} from "./KitchenSummary";
import {drafts} from "./drafts";
function Values({value}:{value:unknown}){
 if(value===null||value===undefined)return <span>—</span>;
 if(Array.isArray(value))return value.length?<div className="novaItems">{value.map((v,i)=><div className="novaItem" key={i}><Values value={v}/></div>)}</div>:<span>None</span>;
 if(typeof value==="object")return <dl>{Object.entries(value).filter(([k])=>!["photoUrl","putUrl","evidenceKey","photoObjectKey"].includes(k)).map(([k,v])=><div key={k}><dt>{k.replace(/([A-Z])/g," $1")}</dt><dd><Values value={v}/></dd></div>)}</dl>;
 return <span>{String(value)}</span>;
}
export default function Panel({open,close,role,agent,disabled,mode,forecastId}:{forecastId?:string;open:boolean;close:()=>void;role:Role;agent:Agent;disabled?:boolean;mode:"demo"|"api"}){
 const [messages,set]=useState<{question:string;reply:Reply}[]>([]),[question,edit]=useState(forecastId?"Explain this forecast":""),[selectedId,select]=useState(""),[activeForecast,setForecast]=useState(forecastId),[reason,why]=useState(""),[busy,wait]=useState(""),[error,fail]=useState(""),[pending,setPending]=useState<Reply["proposal"]>(),[operation,choose]=useState(""),[draft,setDraft]=useState("{}"),[params,setParams]=useState("{}");
 const lock=useRef(false),last=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
 useEffect(()=>{const explain=(e:Event)=>{if(role==="kitchen"&&mode==="api"&&typeof (e as CustomEvent).detail==="string"){setForecast((e as CustomEvent).detail);select("");edit("Explain this forecast")}};window.addEventListener("nourvia:forecast-explain",explain);return ()=>window.removeEventListener("nourvia:forecast-explain",explain)},[role,mode]);
 useEffect(()=>{if(open)input.current?.focus({preventScroll:true})},[open]);
 useEffect(()=>{if(open)last.current?.scrollIntoView({block:"nearest"})},[messages,open]);
 async function run(label:string,q:string,fn:()=>Promise<Reply>){
  if(lock.current||disabled)return;
  lock.current=true;wait(label);fail("");
  try{const reply=await fn();set(old=>[...old.slice(-7),{question:q,reply}]);setPending(reply.proposal);if(reply.selectedId){
   if(reply.card?.kind==="forecast"||reply.intent==="FORECAST_EXPLANATION"){
    setForecast(reply.selectedId);
    select("");
   }else select(reply.selectedId);
  }}
  catch(e){if(e&&typeof e==="object"&&"status" in e&&e.status===409)setPending(undefined);fail(e instanceof Error?e.message:"NOVA unavailable. Continue manually.");}
  finally{lock.current=false;wait("")}
 }
 function ask(q:string,extra:Partial<Chat>={}){
  if(!q.trim())return;
  // A saved forecast is never a batch ID. Only pin it for forecast follow-ups.
  const followUp=role==="kitchen"&&!extra.operation&&/what if|how close|compare.*actual|explain.*forecast|reserve recommendation|^(why|kyu|kyun)\b/i.test(q.trim());
  const record=selectedId.trim()||(followUp?activeForecast:undefined);
  edit("");const ctx:Chat={message:q.trim(),selectedId:record,priorIntent:messages.at(-1)?.reply.intent,reason:reason.trim()||undefined,...extra};
  void run("Checking records",q,()=>agent.chat(ctx));
 }
 return <section className="novaPanel" hidden={!open} aria-label="NOVA assistant" onKeyDown={e=>{if(e.key==="Escape")close()}}>
 <header><div className="novaOrb"><Sparkles/></div><div><strong>NOVA</strong><small>Operations assistant · {role}</small></div><Button variant="outline" onClick={close} aria-label="Minimize NOVA"><X size={18}/></Button></header>
 <div className="novaBody">
 <p className="novaMode">{mode==="demo"?"Simulation · shared replay":"Authorized records · server-confirmed actions"}</p>
 {messages.length===0&&<><h2>How can I help?</h2><p>Ask about your current workflow or prepare an action for review.</p><div className="novaSuggestions">{suggestions[role].map(q=><button key={q} disabled={!!busy||disabled} onClick={()=>ask(q)}>{q}</button>)}</div></>}
 {messages.map(({question:q,reply:r},i)=><div key={i} className="novaTurn"><p className="novaQuestion">{q}</p><article><small>{r.source.replaceAll("_"," ")} · {r.intent.replaceAll("_"," ")}</small><p>{r.message}</p>{r.card&&(["forecast","what_if","history"].includes(r.card.kind)?
 <><KitchenSummary card={r.card}/><details className="novaTechnical"><summary>View technical details</summary><Values value={r.card.data}/></details></>:
 <details open><summary>{r.card.kind.replaceAll("_"," ")}</summary><Values value={r.card.data}/>{r.card.kind==="evidence"&&agent.applyDish&&Array.isArray(r.card.data.possibleDishNames)&&r.card.data.possibleDishNames.filter((x):x is string=>typeof x==="string").map(name=><Button key={name} variant="outline" onClick={()=>{agent.applyDish!(name);close()}}>Apply dish: {name}</Button>)}</details>)}</article></div>)}
 {pending&&<article className="novaProposal"><small>AWAITING CONFIRMATION</small><h3>{pending.operation}</h3><Values value={pending.data}/>{Object.keys(pending.params).length>0&&<Values value={pending.params}/>}<p>Expires {new Date(pending.expiresAt).toLocaleTimeString()}</p><div className="novaActions"><Button disabled={!!busy||disabled} onClick={()=>void run("Confirming operation","Confirm "+pending.operation,()=>agent.confirm(pending.id))}>Confirm action</Button><Button variant="outline" disabled={!!busy} onClick={()=>setPending(undefined)}>Discard</Button></div></article>}
 {error&&<p className="novaError" role="alert">{error}</p>}<p role="status">{busy}</p><div ref={last}/>
 </div>
 <div className="novaTools"><details><summary>Context and action drafts</summary><label>Selected record ID<input value={selectedId} onChange={e=>{select(e.target.value);setForecast(undefined)}} placeholder="Optional exact record ID"/></label><label>Reason (if needed)<input value={reason} onChange={e=>why(e.target.value)}/></label>
 {mode==="api"&&<><label>Prepare action<select value={operation} onChange={e=>{const name=e.target.value;choose(name);const item=drafts[role].find(x=>x.name===name);setDraft(JSON.stringify(item?.data??{},null,2));setParams(JSON.stringify(item?.params??{},null,2))}}><option value="">Choose an operation</option>{drafts[role].map(x=><option key={x.name} value={x.name}>{x.name}</option>)}</select></label>{operation&&<><label>Review input JSON<textarea value={draft} onChange={e=>setDraft(e.target.value)} rows={4}/></label><label>Record / action parameters<textarea value={params} onChange={e=>setParams(e.target.value)} rows={2}/></label><Button disabled={!!busy||disabled} onClick={()=>{try{ask("Prepare "+operation,{operation,draft:JSON.parse(draft) as RecordData,params:JSON.parse(params) as RecordData})}catch{fail("Invalid JSON draft.")}}}>Prepare proposal</Button></>}</>}
 </details>
 <form onSubmit={e=>{e.preventDefault();ask(question)}}><input ref={input} aria-label="Ask NOVA" placeholder="Ask NOVA…" value={question} onChange={e=>edit(e.target.value)} maxLength={2000}/><Button aria-label="Send question" type="submit" disabled={!question.trim()||!!busy||disabled}><Send size={18}/></Button></form>
 {agent.screenBatch&&["kitchen","donor","admin"].includes(role)&&<Button variant="outline" disabled={!selectedId||!!busy||disabled} onClick={()=>void run("Analyzing evidence","Analyze selected batch",()=>agent.screenBatch!(selectedId))}>Analyze selected batch</Button>}
 {agent.screen&&["kitchen","donor","admin"].includes(role)&&<label className="novaPhoto"><ImagePlus size={16}/> Analyze photo<input type="file" accept="image/jpeg,image/png" disabled={!!busy||disabled||role==="admin"&&mode==="api"} onChange={e=>{const f=e.target.files?.[0];if(f&&agent.screen)void run("Analyzing image","Analyze "+f.name,()=>agent.screen!(f));e.target.value=""}} /></label>}
 </div></section>
}
