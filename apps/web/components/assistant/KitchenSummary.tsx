import type {Reply} from "@/lib/ai/types";

export function KitchenSummary({card}:{card:NonNullable<Reply["card"]>}){
 const d=card.data;
 if(card.kind==="forecast"&&typeof d.initial==="number"){
  const demo=d.estimateSource==="synthetic_ml_demo";
  const factors=Array.isArray(d.explanationFactors)?d.explanationFactors.filter((x):x is string=>typeof x==="string"):[];
  return <div className="novaEstimate">
   <div className="novaMetrics">
    <span>Estimate<strong>{d.initial}</strong></span>
    {typeof d.low==="number"&&typeof d.high==="number"&&<span>Range<strong>{d.low}–{d.high}</strong></span>}
    {typeof d.reserve==="number"&&<span>Reserve capacity<strong>{d.reserve}</strong></span>}
   </div>
   {factors.map((factor,i)=><p key={i}>{factor}</p>)}
   {demo?<p>Synthetic demo · Unvalidated on real kitchens. Reserve is extra capacity, not cooked food.</p>:typeof d.reason==="string"&&<p>{d.reason}</p>}
  </div>;
 }
 if(card.kind==="what_if"&&typeof d.quantity==="number"&&typeof d.forecast==="number"){
  const diff=d.quantity-d.forecast;
  return <div className="novaEstimate">
   <div className="novaMetrics">
    <span>What if<strong>{d.quantity}</strong></span><span>Estimate<strong>{d.forecast}</strong></span>
    <span>Difference<strong>{diff>0?"+":""}{diff}</strong></span>
   </div>
   <p>Hypothetical only. The difference is not measured waste.</p>
   {typeof d.note==="string"&&<p>{d.note}</p>}
  </div>;
 }
 if(card.kind==="history"&&Array.isArray(d.services)){
  return <div className="novaEstimate">{d.services.slice(0,5).map((row,i)=>{
   if(typeof row?.input?.serviceDate!=="string"||typeof row.input.slot!=="string")return null;
   return <p key={i}><b>{row.input.serviceDate} · {row.input.slot}</b><br/>
    {typeof row.actuals?.served==="number"?row.actuals.served+" served":"Actuals pending"}
    {typeof row.actuals?.leftover==="number"&&" · "+row.actuals.leftover+" left over"}</p>;
  })}</div>;
 }
 return null;
}
