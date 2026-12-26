async page=>{
 const app="http://127.0.0.1:5173";
 const pages=["/","/applications","/decisioning","/policy","/models","/monitoring","/fpa","/apply"];
 const failures=[];
 const widths=[1280,768,390,320];
 let tested=0;
 await page.bringToFront();
 for(const path of pages){
   await page.setViewportSize({width:1280,height:800});
   await page.goto(app+path);
   await page.locator("h1").first().waitFor({timeout:5000});
   await page.waitForTimeout(600);
   if(path==="/applications"){
     const row=page.locator(".ledger-row").first();
     await row.click({timeout:5000});
     await page.waitForURL("**/decisions/*");
     pages.push(new URL(page.url()).pathname);
     await page.goto(app+path);
     await row.waitFor();
   }
   for(const width of widths){
     await page.setViewportSize({width,height:800});
     await page.waitForTimeout(850);
     const result=await page.evaluate(()=>{
       const overflow=document.documentElement.scrollWidth-innerWidth;
       const outside=[...document.querySelectorAll("input,button,select,textarea,a")].filter(e=>{
         const r=e.getBoundingClientRect();
         return r.width>0 && (r.left < -1 || r.right>innerWidth+1);
       }).map(e=>e.tagName+"."+e.className).slice(0,4);
       return {overflow,outside};
     });
     if(result.overflow>0||result.outside.length) failures.push({path,width,...result});
     tested++;
     const name=path.startsWith("/decisions/")?"detail":path.slice(1)||"overview";
     if(width===390||result.overflow>0||path==="/apply"&&width===320)await page.screenshot({path:".playwright-cli/layout-"+name+"-"+width+".png",fullPage:true});
   }
   await page.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:"smooth"}));
   await page.waitForTimeout(950);
 }
 await page.setViewportSize({width:1200,height:800});
 await page.goto(app+"/");
 return {tested,failures};
}
