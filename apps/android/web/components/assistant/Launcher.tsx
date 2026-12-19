"use client";
import {useEffect,useState} from "react";
import dynamic from "next/dynamic";
import {Sparkles} from "lucide-react";
import type {Role} from "@/lib/types";
import type {Agent} from "@/lib/ai/types";
const Panel=dynamic(()=>import("./Panel"),{ssr:false,loading:()=> <div className="novaLoading">Opening NOVA…</div>});
export const suggestions:Record<Role,string[]>={
 kitchen:["Help plan 200 dinner registrations","Show service history"],
 donor:["Show my latest donation","What information is missing?"],
 admin:["Find eligible destinations","Summarize confirmed impact","What needs review?"],
 shelter:["Show remaining demand","Confirm delivery receipt"],
 volunteer:["Show assigned trip","Cancel trip","Report delay"],
 recovery:["Show recovery status","Record collection","Record processing"]
};
export default function Launcher({role,agent,disabled,event,mode}:{role:Role;agent:Agent;disabled?:boolean;event?:string;mode:"demo"|"api"}){
 const [open,set]=useState(false),[mounted,load]=useState(false),[dismissed,dismiss]=useState("");
 const [forecastId,setForecastId]=useState<string>();
 useEffect(()=>{
  if(role!=="kitchen"||mode!=="api")return;
  const explain=(e:Event)=>{const id=(e as CustomEvent).detail;if(typeof id==="string"){setForecastId(id);load(true);set(true)}};
  window.addEventListener("nourvia:forecast-explain",explain);
  return ()=>window.removeEventListener("nourvia:forecast-explain",explain);
 },[role,mode]);
 return <><button className="novaLauncher" title="Open NOVA assistant" aria-label="Open NOVA assistant" aria-expanded={open} onClick={()=>{load(true);set(x=>!x)}}><Sparkles size={22}/><span>NOVA</span></button>
 {!open&&event&&dismissed!==event&&<div className="novaNotice"><strong>NOVA · Workspace update</strong><p>{event}</p><button onClick={()=>{load(true);set(true);dismiss(event)}}>Ask NOVA</button><button onClick={()=>dismiss(event)}>Dismiss</button></div>}
 {mounted&&<Panel forecastId={forecastId} open={open} close={()=>set(false)} role={role} agent={agent} disabled={disabled} mode={mode}/>}</>
}
