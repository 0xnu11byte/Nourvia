import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {KitchenSummary} from "../components/assistant/KitchenSummary";

const render=(kind:string,data:Record<string,unknown>)=>renderToStaticMarkup(createElement(KitchenSummary,{card:{kind,data}}));
test("Kitchen summaries expose estimates and caveats without raw metadata",()=>{
 const forecast=render("forecast",{initial:160,low:143,high:177,reserve:7,estimateSource:"synthetic_ml_demo",forecastId:"hidden-id"});
 assert.match(forecast,/143–177/);
 assert.match(forecast,/Synthetic demo/);
 assert.doesNotMatch(forecast,/hidden-id/);
 assert.match(render("what_if",{quantity:280,forecast:160}),/\+120/);
 assert.match(render("what_if",{quantity:140,forecast:160}),/-20/);
 const history=render("history",{services:[{id:"hidden-id",input:{slot:"dinner",serviceDate:"2026-01-05"},actuals:{served:170,leftover:30}}]});
 assert.match(history,/170 served · 30 left over/);
 assert.doesNotMatch(history,/hidden-id/);
});
