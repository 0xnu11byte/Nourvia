import {chromium} from "playwright-core";
import assert from "node:assert/strict";
const browser=await chromium.launch({executablePath:process.env.CHROME||"/usr/bin/chromium",args:["--no-sandbox","--enable-unsafe-swiftshader"]});
const page=await browser.newPage({reducedMotion:"reduce"});const errors=[];
page.on("pageerror",e=>errors.push(e.message));
const base=process.env.BASE||"http://127.0.0.1:4173/";
try{
 for(const size of [[1366,768],[390,844]]){
  await page.setViewportSize({width:size[0],height:size[1]});
  for(const role of ["kitchen","donor","admin","shelter","volunteer","recovery"]){
   await page.goto(base+"demo/"+role+"/");await page.getByRole("button",{name:"Open NOVA assistant"}).click();
   const panel=page.getByRole("region",{name:"NOVA assistant"});
   await panel.getByText("How can I help?").waitFor();
   assert.equal(await panel.locator(".novaSuggestions button").count()>=2,true);
   const rect=await panel.boundingBox();assert.ok(rect&&rect.x>=0&&rect.x+rect.width<=size[0]+1&&rect.y>=0);
   if(role==="kitchen"){
    await panel.getByRole("button",{name:"Help plan 200 dinner registrations"}).click();
    await panel.getByText("AWAITING CONFIRMATION").waitFor();
    await panel.getByRole("button",{name:"Confirm action"}).click();
    await panel.getByText("The demo operation was recorded in shared workspace state.").waitFor();
   }else{await panel.locator(".novaSuggestions button").first().click();await panel.locator(".novaTurn article").first().waitFor()}
   await panel.getByRole("button",{name:"Minimize NOVA"}).click();
   assert.equal(await panel.isVisible(),false);
   await page.getByRole("button",{name:"Open NOVA assistant"}).click();
   await panel.locator(".novaTurn article").first().waitFor();
   console.log("NOVA",role,size[0],"passed");
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
