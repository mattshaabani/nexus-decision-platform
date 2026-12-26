async page => {
  const tab = await page.context().newPage();
  const posted = [];
  try {
    await tab.setViewportSize({width:390,height:800});
    await tab.route("**/support/fpa-investigate", async route => {
      posted.push(route.request().postDataJSON());
      await tab.waitForTimeout(500);
      await route.fulfill({json:{summary:"Demo",grounding:"fixture",model:"local"}});
    });
    for (const path of ["/decisioning","/fpa"]) {
      await tab.goto("http://127.0.0.1:5173"+path);
      const fields=tab.locator("form input");
      await fields.first().waitFor();
      for (const field of await fields.all()) {
        const original=await field.inputValue();
        const numeric=await field.getAttribute("type")==="number";
        await field.fill(numeric?"":"   ");
        if(await field.evaluate(e=>e.validity.valid)) throw Error("Blank accepted on "+path);
        await field.fill(original);
      }
      const zero=fields.nth(path==="/fpa"?1:3);
      await zero.fill("0");
      if(!await zero.evaluate(e=>e.validity.valid)) throw Error("Zero rejected");
    }
    await tab.locator("form button").click();
    await tab.locator("form input:disabled").first().waitFor();
    await tab.locator(".analysis-copy").waitFor();
    if(posted.length!==1||posted[0].actual!==0) throw Error("Wrong payload");
    await tab.locator("form input").nth(1).fill("0.03");
    if(await tab.locator(".analysis-copy").count()) throw Error("Stale result");
    return {checkedFields:9,explicitZero:true,staleResultCleared:true};
  } finally { await tab.close(); }
}
