"use client";
import { useState } from "react";
import { ChefHat, ClipboardCheck, HandHeart, Check, Clock3, ArrowRight } from "lucide-react";

const examples = [
  {
    label: "Plan portions", icon: ChefHat, scene: "Campus kitchen · Dinner",
    question: "How much should we cook?",
    advice: "200 people signed up. Based on similar dinners, Nourvia estimates 172 will attend.",
    owner: "Kitchen lead",
    action: "The kitchen lead starts with 172 portions and keeps ingredients ready for 8 more if demand rises.",
    note: "28 fewer portions cooked upfront. Actual waste depends on attendance and leftovers.",
  },
  {
    label: "Check surplus", icon: ClipboardCheck, scene: "Riverside Catering · Surplus",
    question: "Can these meals be donated?",
    advice: "A caterer offers 45 packed meals. The photo shows the packaging, but the temperature record is missing.",
    owner: "Food reviewer",
    action: "The reviewer keeps the batch on hold and requests the missing record before deciding whether to release it.",
    note: "A photo alone cannot establish food safety.",
  },
  {
    label: "Find shelters", icon: HandHeart, scene: "Riverside Catering · After approval",
    question: "Who can use all 45 meals?",
    advice: "Shelter A is full. Nourvia finds two shelters with open requests and a volunteer route that fits the pickup window.",
    owner: "Dispatcher",
    action: "The dispatcher reserves 30 meals for Shelter B and 15 for Shelter C. A volunteer accepts the trip.",
    note: "The meal count updates only when each shelter confirms receipt.",
  },
];

function Illustration({step}:{step:number}) {
  if (step===0) return <>
    <div className="wgNumber">172 <span>/ 200 registrations</span></div>
    <div className="wgGrid" aria-hidden="true">
      {Array.from({length:200},(_,i)=><i key={i} style={{animationDelay:(i%20)*22+"ms"}} />)}
    </div>
    <div className="wgLegend"><span>172 to start</span><span>28 held back</span></div>
  </>;
  if (step===1) return <>
    <div className="wgNumber">45 <span>meals on hold</span></div>
    <div className="wgLine"><Check/>Packaging visible</div>
    <div className="wgLine"><Check/>Preparation time recorded</div>
    <div className="wgLine wgAlert"><Clock3/>Missing temperature record</div>
  </>;
  return <>
    <div className="wgNumber">45 <span>approved meals</span></div>
    <div className="wgRoute" aria-hidden="true"><i/><i/></div>
    <div className="wgLine">Shelter B <ArrowRight/> 30 meals</div>
    <div className="wgLine">Shelter C <ArrowRight/> 15 meals</div>
  </>;
}

export default function WasteGuide(){
  const [step,pick]=useState(0);
  const example=examples[step];
  return <section className="chapter wasteGuide" id="technology" aria-labelledby="wgTitle">
    <small>How it works / Interactive examples</small>
    <h2 id="wgTitle">Prevent waste before cooking.<br/><em>Rescue what’s left.</em></h2>
    <div className="wgOptions" role="group" aria-label="Choose a food waste example">
      {examples.map(({icon:Icon,label},index)=>
        <button key={label} type="button" aria-pressed={step===index} aria-controls="wgExample" onClick={()=>pick(index)}>
          <Icon aria-hidden="true" size={20}/>{label}
        </button>)}
    </div>
    <div id="wgExample" aria-live="polite" aria-atomic="true">
      <div className="wgExample" key={step}>
        <div className="wgVisual">
          <small>{example.scene}</small>
          <Illustration step={step}/>
          <p>{example.note}</p>
        </div>
        <div className="wgDecision">
          <h3>{example.question}</h3>
          <p>{example.advice}</p>
          <div><small>Decision by the {example.owner.toLowerCase()}</small>
          <p>{example.action}</p></div>
        </div>
      </div>
    </div>
    <p className="wgCaption">Simulated examples. The caterer’s surplus is separate from the campus dinner.</p>
  </section>;
}
