async page => {
  const tab=await page.context().newPage();
  const app="http://127.0.0.1:5173";
  try {
    await tab.setViewportSize({width:390,height:800});
    await tab.goto(app+"/");
    await tab.locator(".ledger-key a").nth(2).click({timeout:5000});
    const rows=tab.locator(".ledger-row");
    const kind=tab.locator(".case-search select").first();
    const status=tab.locator(".case-search select").last();
    const input=tab.locator(".search-control input");
    await rows.first().waitFor({timeout:5000});
    if (await status.inputValue()!=="decline") throw Error("Dashboard filter");
    await kind.selectOption("person_id");
    await input.fill("provider-demo-731");
    await tab.locator(".case-search button").first().click();
    await tab.locator(".case-reference").waitFor({timeout:5000});
    await tab.locator("nav.ledger-heading button").last().click({timeout:5000});
    await tab.locator("nav.ledger-heading button:enabled").first().waitFor({timeout:5000});
    const id=await rows.first().locator("bdi").innerText();
    for(const browserBack of [false,true]){
      await rows.first().click();
      await tab.locator(".record-id-heading").waitFor({timeout:5000});
      if(browserBack) await tab.goBack();
      else await tab.locator(".back-link").click();
      await rows.first().waitFor({timeout:5000});
      if(await input.inputValue()!=="provider-demo-731" || await status.inputValue()!=="decline" ||
         await kind.inputValue()!=="person_id" || await rows.first().locator("bdi").innerText()!==id ||
         await tab.locator("nav.ledger-heading button").first().isDisabled()) throw Error("Queue position lost");
      if(await tab.evaluate(()=>JSON.stringify(history.state).includes("provider-demo-731") ||
          location.href.includes("provider-demo-731") || document.documentElement.scrollWidth>innerWidth))
        throw Error("Reference persisted or layout overflow");
    }
    return {dashboard:true, page:2, backLink:true, browserBack:true};
  } finally {await tab.close()}
}
