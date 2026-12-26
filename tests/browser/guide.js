async page => {
  const tab = await page.context().newPage();
  try {
    await tab.setViewportSize({width:320,height:800});
    await tab.addInitScript(() => Object.defineProperty(navigator,"clipboard",{
      value:{writeText:async text=>{window.copied=text}}
    }));
    const id="00000000-0000-4000-8000-000000000001";
    await tab.route("**/applications", route=>route.fulfill({
      json:{decision_id:id,outcome:"decline",guidance:[
        {source:"guide-fa-v1-2",title:"اعتبار مصرف‌شده",text:"صورت‌حساب را بررسی کنید."},
        {source:"guide-fa-v1-1",title:"بررسی درآمد",text:"درآمد ثبت‌شده را بررسی کنید."},
        {source:"guide-fa-v1-4",title:"بازبینی درخواست",text:"با پشتیبانی تماس بگیرید."}
      ]}
    }));
    const calls={improve:0,amount:0,review:0};
    await tab.route("**/applications/guidance",async route=>{
      const payload=route.request().postDataJSON();
      if(Object.keys(payload).join()!=="topic") throw Error("Unexpected guide payload");
      const {topic}=payload;
      calls[topic]++;
      if(topic==="improve") await tab.waitForTimeout(1200);
      if(topic==="review"&&calls.review===1) return route.abort();
      await route.fulfill({json:{text:topic,source:"fixture"}});
    });
    await tab.goto("http://127.0.0.1:5173/apply");
    const next=()=>tab.locator("form button").first().click();
    await tab.locator("#used").fill("۸۷");
    await tab.locator("#income").fill("۴۲۰۰۰");
    await next();
    await tab.locator("input[type=checkbox]").check();
    await next();
    await tab.locator(".journey-otp").fill("۱۲۳۴۵۶");
    await next();
    const buttons=tab.locator(".follow-up button[aria-expanded]");
    const plan=tab.locator(".journey-help");
    await plan.locator("progress").waitFor();
    const values=await plan.locator(".review-value").allTextContents();
    if(values.length!==2||!values[0].includes("۸۷ درصد")||!values[1].includes("۴۲٬۰۰۰"))
      throw Error("Unexpected review fields "+values);
    const checks=plan.getByRole("checkbox");
    await checks.first().check();
    await plan.locator("summary").nth(1).click();
    await checks.nth(1).check();
    await plan.locator('progress[value="2"][max="2"]').waitFor();
    await checks.first().uncheck();
    await plan.locator('progress[value="1"]').waitFor();
    const search=tab.locator(".guide-search input");
    await search.fill("چرا درخواست من رد شد؟");
    if(await tab.locator(".follow-up details").count()!==2) throw Error("Missing case factors");
    await search.fill("درآمدم");
    if(await tab.locator(".follow-up details").count()!==1) throw Error("Wrong income matches");
    await search.fill("هواشناسی");
    await tab.locator(".follow-up > [role=status]").filter({hasText:"پیدا نشد"}).waitFor();
    for(const [text,expected] of [
      ["چطور امتيازم را بهتر كنم؟","امتیاز"],
      ["مبلغ کمتر","مبلغ"],
      ["چطور اعتراض کنم؟","بازبینی"]
    ]) {
      await search.fill(text);
      if(await buttons.count()!==1 || !(await buttons.first().innerText()).includes(expected))
        throw Error("Wrong topic for "+text);
    }
    if(Object.values(calls).some(Boolean)) throw Error("Search contacted provider");
    await search.fill("");
    const answer=tab.locator(".follow-up p");
    await buttons.nth(0).click();
    await buttons.nth(1).click();
    await answer.filter({hasText:"amount"}).waitFor();
    await tab.waitForTimeout(1500);
    if(await answer.innerText()!=="amount") throw Error("Late answer replaced selection");
    await buttons.nth(0).click();
    await answer.filter({hasText:"improve"}).waitFor();
    const action=tab.locator(".guide-action");
    await action.locator("strong").filter({hasText:"اعتبار مصرف‌شده"}).waitFor();
    await action.locator("button").click();
    if(!(await plan.locator("summary").first().evaluate(el=>el===document.activeElement)))
      throw Error("Focus did not reach next field");
    await checks.first().check();
    await action.getByText("همه موارد را بررسی کردید").waitFor();
    await checks.nth(1).uncheck();
    await action.locator("strong").filter({hasText:"درآمد"}).waitFor();
    await buttons.nth(2).click();
    await tab.getByRole("button",{name:"تلاش دوباره"}).click();
    await answer.filter({hasText:"review"}).waitFor();
    await action.locator("button").click();
    const draft=await tab.evaluate(()=>window.copied);
    if(!draft.includes(id)||!draft.includes("بررسی درآمد")||!draft.includes("اعتبار مصرف‌شده")
      ||/[۰-۹]/.test(draft)||draft.replace(id,"").match(/[0-9]/)) throw Error("Unexpected draft content");
    await tab.locator(".receipt button").click();
    if(await tab.evaluate(()=>window.copied)!==id) throw Error("Wrong tracking ID");
    if(await tab.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error("Overflow");
    if(calls.improve!==1||calls.review!==2) throw Error("Unexpected request count");
    return calls;
  } finally {
    await tab.close();
  }
}
