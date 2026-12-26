async page => {
  const api = "http://127.0.0.1:8000";
  const session = await (await page.request.get(api+"/session")).json();
  if (!session.development || session.tenant_id !== "preview") throw Error("Preview only");
  const receipt = await (await page.request.post(api+"/applications", {data:{
    income:98000,age:57,utilisation:0.05,ead:10000,plan_id:"extended-v1"
  }})).json();
  if(receipt.outcome!=="approve") throw Error("Expected approved example");
  const path = "/decisions/"+receipt.decision_id;
  const url = "http://127.0.0.1:5173"+path;
  const second = await page.context().newPage();
  const review = tab => tab.locator(".guarantee-review");
  const button = tab => review(tab).locator("button");
  const events = tab => review(tab).locator("li");
  try {
    for(const tab of [page,second]){
      tab.setDefaultTimeout(7500);
      await tab.goto(url);
      await review(tab).waitFor();
    }
    await second.bringToFront();
    let release, captured;
    const hold = new Promise(resolve => { release = resolve });
    const snapshot = new Promise(resolve => { captured = resolve });
    await page.route(api+path, async route => {
      const response = await route.fetch();
      captured();
      await hold;
      await route.fulfill({response});
    }, {times:1});
    await page.bringToFront();
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await Promise.race([snapshot, page.waitForTimeout(5000).then(()=>{throw Error("No refresh")})]);
    await second.bringToFront();
    await button(second).click();
    await events(second).first().waitFor().catch(()=>{throw Error("Second tab receipt failed")});
    await page.waitForTimeout(250);
    release();
    await events(page).first().waitFor().catch(()=>{throw Error("First tab refresh failed")});
    await page.bringToFront();
    await page.locator("#agent-question").fill("Guarantee status?");
    await page.locator(".agent-question-form button").click();
    await page.locator(".agent-answer-text").waitFor();
    const update=await page.request.post(api+path+"/guarantee",{data:{status:"correction",revision:1}});
    if(!update.ok()) throw Error("Competing review failed");
    const rejected=page.waitForResponse(api+path+"/guarantee");
    await button(page).last().click();
    if((await rejected).status()!==409) throw Error("Stale action accepted");
    await events(page).nth(1).waitFor();
    if(await page.locator(".agent-answer-text").count()) throw Error("Stale answer");
    await page.reload();
    await events(page).nth(1).waitFor();
    const saved=await (await page.request.get(api+path)).json();
    if(saved.guarantee_history.length!==2 || saved.guarantee_history[1].status!=="correction"
      ||saved.outcome!=="approve") throw Error("Unexpected saved state");
    return {crossTabRefresh:true,conflict:409,status:"correction",id:receipt.decision_id};
  } finally {await second.close()}
}
