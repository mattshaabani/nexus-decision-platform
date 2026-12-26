async page => {
 const root="http://127.0.0.1:5173";
 const session=await (await page.request.get("http://127.0.0.1:8000/session")).json();
 if(!session.development || session.tenant_id!=="preview")throw Error("Requires the isolated preview");
 await page.bringToFront();
 await page.goto(root+"/apply");
 const pause=(ms=1200)=>page.waitForTimeout(ms);
 const input=s=>page.locator(s).first();
 const click=async s=>{await input(s).click({timeout:4500});await pause()};
 const type=async(s,value)=>{const box=input(s);await box.click();await box.fill("");await box.pressSequentially(value,{delay:145});await pause(550)};
 const next=()=>click("form button");
 const results=[];
 const check=async (name,s)=>{await input(s).waitFor({timeout:5000});results.push(name);await pause(500)};
 for(const width of [1024,768,390]){
   await page.setViewportSize({width,height:800});await pause();
   if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error("overflow "+width);
 }
 await type("#ead","۰");await next();await check("zero amount blocked","[role=alert]");
 await type("#ead","۱۰۰۰۰");
 await type("#income","۶۲۰۰۰");
 await type("#age","۱۷");await next();await check("underage blocked","[role=alert]");
 await type("#age","۳۸");
 await type("#used","۱۰۱");await next();await check("over 100 blocked","[role=alert]");
 await type("#used","۲۸");await next();await next();
 await check("consent required","input:invalid[type=checkbox]");
 await click("input[type=checkbox]");await next();
 await type(".journey-otp","۱۱۱۱۱۱");await next();await check("wrong OTP blocked","[role=alert]");
 await type(".journey-otp","۱۲۳۴۵۶");await next();
 await check("receipt",".receipt bdi");
 await page.screenshot({path:".playwright-cli/live-result.png",fullPage:true});
 const id=await input(".receipt bdi").innerText();
 if(await page.locator(".follow-up button").count()){
   for(const button of await page.locator(".follow-up button").all()){
     await button.click();await pause(1600);
   }
 }
 await page.setViewportSize({width:1180,height:800});
 await page.goto(root+"/applications");await pause();
 await input(".search-control input").fill(id);await pause();
 await click(".case-search button");await click(".ledger-row");
 if(await input(".record-id-heading").innerText()!==id)throw Error("Case mismatch");
 for(const tab of await page.locator(".evidence-tab").all()){await tab.click();await pause()}
 await page.getByText("بازسازی تصمیم اصلی",{exact:true}).click();
 await check("historical replay",".replay-result");
 await page.locator(".replay-result").scrollIntoViewIfNeeded();await pause(1800);
 return results;
}
