// Isolated browser fixture: real production handler and trained artifact, fictional identities only.
// No alternate auth route is added to production. Requests to .invalid are intercepted in Playwright.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {prepare} from "../../../backend/test/support.ts";
const base=process.env.BASE||"http://127.0.0.1:4173/";
const live = process.argv.includes("--bedrock");
if (live) {
  assert.equal(base, "http://127.0.0.1:4173/", "Use the local browser demo server.");
  assert.equal(process.env.ML_INTERACTIVE, "1", "Bedrock is for the interactive demo only.");
  assert.ok(process.env.AWS_PROFILE?.trim(), "Please set AWS_PROFILE to an authorized test profile.");
  process.env.NOURVIA_AI_MAX_RETRIES = "0";
}
const api="https://nourvia-ml-demo.invalid";
process.env.NOURVIA_ML_DEMO="true";process.env.NOURVIA_ML_DEMO_ORG="ml-demo";
process.env.NOURVIA_AI_ENABLED="true";process.env.NOURVIA_AI_MODE="mock";
const fixture=prepare();fixture.user("fixture","kitchen","ml-demo");
for (let i=1;i<=5;i++)await fixture.call("POST","/services","fixture",{input:{serviceDate:"2026-01-0"+i,slot:"dinner",registered:200,menu:["rice","dal"],weather:"clear"},actuals:{cooked:200,served:165+i,unmet:0,leftover:35-i}},201);
const token="e30."+Buffer.from(JSON.stringify({sub:"fixture",token_use:"access","cognito:groups":["kitchen"],exp:Math.floor(Date.now()/1000)+3600})).toString("base64url")+".fixture";
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:process.env.ML_INTERACTIVE!=="1",args:["--no-sandbox","--enable-unsafe-swiftshader"]});
try{
 const page=await browser.newPage({viewport:process.env.ML_INTERACTIVE==="1" ? null : {width:1366,height:768},serviceWorkers:"block",reducedMotion:"reduce"});
 const errors         =[];page.on("pageerror",e=>errors.push(e.message));
 let result                                 ;
 await page.route("**/*",async r=>{
  const req=r.request(),u=new URL(req.url());
  if(u.href===base+"config.json")return r.fulfill({json:{mode:"api",apiUrl:api,novaEnabled:true}});
  if(u.origin===new URL(base).origin)return r.continue();
  if(u.origin!==api)return r.abort();
  const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,PUT,PATCH,OPTIONS","access-control-allow-headers":"Authorization,Content-Type,Idempotency-Key,*"};
  if(req.method()==="OPTIONS")return r.fulfill({status:204,headers});
  if(u.pathname==="/auth/login"){
   const b=req.postDataJSON();
   assert.deepEqual(b,{username:"fixture",password:"fixture"});
   return r.fulfill({headers,json:{accessToken:token,role:"kitchen",organization:"ml-demo",zone:"one",expiresIn:3600,tokenType:"Bearer"}});
  }
  assert.equal(req.headers().authorization,"Bearer "+token);
  const answer=await fixture.run({version:"2.0",rawPath:u.pathname,rawQueryString:u.search.slice(1),requestContext:{http:{method:req.method()},authorizer:{jwt:{claims:{sub:"fixture",token_use:"access","cognito:groups":"kitchen"}}}},headers:{"idempotency-key":req.headers()["idempotency-key"]??randomUUID()},body:req.postData()??undefined});
  if(u.pathname==="/forecasts"&&answer.statusCode===201)result=JSON.parse(answer.body);
  return r.fulfill({headers:{...answer.headers,...headers},status:answer.statusCode,body:answer.body});
 });
 await page.goto(base+"partner-access/");
 await page.getByLabel("Username or email").fill("fixture");await page.getByLabel("Password",{exact:true}).fill("fixture");
 await page.getByRole("button",{name:"Sign in",exact:true}).click();
 await page.waitForURL("**/kitchen/");
 await page.getByLabel("Service date").fill("2026-02-01");await page.locator("select[name=slot]").selectOption("dinner");await page.getByLabel("Registered",{exact:true}).fill("200");await page.getByLabel("Menu · comma separated").fill("rice, dal");await page.getByLabel("Weather",{exact:true}).fill("clear");
 await page.getByRole("button",{name:"Generate forecast"}).click();
 await page.getByText("Synthetic ML demonstration — not real kitchen validation").waitFor();
 assert.equal(result?.estimateSource,"synthetic_ml_demo");
 console.log("Real model result",result);
 if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+"/ml-dashboard.png"});
 await page.getByRole("button",{name:"Explain this forecast with NOVA"}).click();
 await page.getByRole("button",{name:"Send question"}).click();
 await page.getByText("This is the stored backend forecast.",{exact:false}).waitFor();
 await page.getByRole("textbox",{name:"Ask NOVA"}).fill("What if I prepare 190 portions?");
 await page.getByRole("button",{name:"Send question"}).click();
 await page.getByText("Hypothetical preparation comparison",{exact:false}).waitFor();
 if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+"/ml-nova.png"});
 if(process.env.ML_INTERACTIVE!=="1"){
  const ask=async message=>{
   await page.getByRole("textbox",{name:"Ask NOVA"}).fill(message);
   const [reply]=await Promise.all([
    page.waitForResponse(r=>new URL(r.url()).pathname==="/ai/chat"&&r.request().method()==="POST"),
    page.getByRole("button",{name:"Send question"}).click()
   ]);
   assert.equal(reply.status(),200);
   return reply.request().postDataJSON();
  };
  assert.equal((await ask("Show my latest donation")).selectedId,undefined);
  await page.getByText("No donation batches are visible",{exact:false}).waitFor();
  assert.equal((await ask("What if I prepare 220 portions?")).selectedId,result.forecastId);
  console.log("Forecast context stays separate from batch queries.");
 }
 await page.getByRole("button",{name:"Minimize NOVA"}).click();
 await page.getByLabel("Weather",{exact:true}).fill("rain");
 await Promise.all([
   page.waitForResponse(r=>new URL(r.url()).pathname==="/forecasts" && r.request().method()==="POST" && r.status()===201),
   page.getByRole("button",{name:"Generate forecast"}).click()
 ]);
 assert.equal(result?.initial,150);
 assert.equal(result?.estimateSource,"synthetic_ml_demo");
 console.log("Rain inference",result);
 assert.deepEqual(errors,[]);
 console.log("Browser: actual backend inference, NOVA stored forecast explanation and what-if passed");
 if (live) {
   // Keep automated assertions offline. Only manual questions can invoke Bedrock.
   process.env.NOURVIA_AI_MODE="bedrock";
   console.warn("LIVE Bedrock enabled for manual NOVA questions. Charges may apply. Fictional data only.");
   console.log("Open NOVA and send: Help me plan dinner for 200 registrations. Watch for nova_inference / parsed.");
 }
 if(process.env.ML_INTERACTIVE==="1"){console.log("Interactive fictional demo: close the browser to exit.");await new Promise      (resolve=>browser.on("disconnected",()=>resolve()));}
}finally{await browser.close();}
