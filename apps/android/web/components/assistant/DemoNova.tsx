"use client";
import {useState} from "react";
import {useDemo} from "../shared";
import type {Role} from "@/lib/types";
import {demoAgent} from "@/lib/ai/demo";
import Launcher from "./Launcher";
export default function DemoNova({role,actor}:{role:Role,actor:string}){
 const {s,run,busy,offline}=useDemo();
 const [pending]=useState(()=>new Map());
 const event=s.events.find(e=>role==="admin"&&/revoked|Replanning|evidence supplied/i.test(e.result)||role==="recovery"&&/Collected/.test(e.result));
 return <Launcher role={role} agent={demoAgent(role,actor,()=>s,c=>run(c,role,actor),pending)} disabled={busy||offline} mode="demo" event={event?event.time+" · "+event.result:undefined}/>;
}
