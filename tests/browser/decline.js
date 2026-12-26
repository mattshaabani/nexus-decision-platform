async page => {
  const api = "http://127.0.0.1:8000";
  const session = await (await page.request.get(api + "/session")).json();
  if (!session.development || session.tenant_id !== "preview") throw Error("Preview only");
  await page.setViewportSize({width:390,height:800});
  await page.goto("http://127.0.0.1:5173/apply");
  const next = () => page.locator("form button").first().click({timeout:5000});
  await page.locator("#income").fill("۱۰۰۰۰");
  await page.locator("#age").fill("۲۱");
  await page.locator("#used").fill("۹۸");
  await next();
  await page.locator("input[type=checkbox]").check();
  await next();
  await page.locator(".journey-otp").fill("۱۲۳۴۵۶");
  const pending = page.waitForResponse(api + "/applications");
  await next();
  const result = await (await pending).json();
  if(result.outcome !== "decline") throw Error("Expected decline, got "+result.outcome);
  const saved = await (await page.request.get(api + "/decisions/"+result.decision_id)).json();
  const mapping = {"RC:LOW_INCOME":"guide-fa-v1-1","RC:HIGH_UTILISATION":"guide-fa-v1-2","RC:AGE_BAND":"guide-fa-v1-3"};
  mapping["RC:INCOME_BAND"] = mapping["RC:LOW_INCOME"];
  mapping["RC:UTILISATION_BAND"] = mapping["RC:HIGH_UTILISATION"];
  const expected = [...new Set(saved.reason_codes.map(code=>mapping[code]).filter(Boolean))];
  const factors = result.guidance.filter(item=>item.source!=="guide-fa-v1-4");
  if(!expected.length || expected.join()!==factors.map(item=>item.source).join())
    throw Error("Guide and decision differ");
  const buttons = page.locator(".follow-up button[aria-expanded]");
  await buttons.first().click();
  await page.locator(".follow-up p").filter({hasText:"تضمین"}).waitFor({timeout:5000});
  const action = page.locator(".guide-action");
  for (const factor of factors) {
    await action.getByText(factor.text,{exact:true}).waitFor({timeout:5000});
    await action.locator("button").click();
    await page.locator("#review-"+factor.source+" input").check();
  }
  await action.getByText("همه موارد را بررسی کردید").waitFor({timeout:5000});
  await buttons.last().click();
  await action.getByText(result.decision_id,{exact:false}).waitFor({timeout:5000});
  await action.scrollIntoViewIfNeeded();
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error("Overflow");
  return {outcome:result.outcome, matched:expected};
}
