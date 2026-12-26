async page => {
  const app = "http://127.0.0.1:5173";
  const api = "http://127.0.0.1:8000";
  const session = await (await page.request.get(api+"/session")).json();
  if (!session.development || session.tenant_id !== "preview") throw Error("Preview only");
  page.setDefaultTimeout(7500);
  const receipts = [];
  const pause = () => page.waitForTimeout(800);
  const next = () => page.locator("form button").first().click();
  for (const [plan, count] of [["short-v1",4],["extended-v1",12]]) {
    await page.setViewportSize({width:320,height:800});
    await page.goto(app+"/apply");
    await page.locator(".plan-picker select").selectOption(plan);
    await page.locator("#age").fill("57");
    await page.locator("#income").fill("98000");
    await page.locator("#used").fill("5");
    await pause();
    await next();
    const label=count.toLocaleString("fa-IR");
    if(!(await page.locator(".plan-confirm").innerText()).includes(label)) throw Error("Review mismatch");
    await page.locator("input[type=checkbox]").check();
    await pause();
    await next();
    await page.locator(".journey-otp").fill("123456");
    const pending = page.waitForResponse(api+"/applications");
    await next();
    const result=await (await pending).json();
    const headline=await page.locator("h1").innerText();
    if(result.outcome!=="approve" || headline.includes("بررسی ضمانت")!==(count===12))
      throw Error("Unexpected approval or guarantee headline");
    const terms=await page.locator(".plan-terms").innerText();
    if(result.plan.installments!==count || result.plan.guarantee_required!==(count===12) ||
       !terms.includes(label) || result.decision_id!==await page.locator(".receipt bdi").innerText())
      throw Error("Applicant receipt mismatch");
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error("Overflow");
    await page.screenshot({path:".playwright-cli/"+plan+".png",fullPage:true});
    await pause();
    await page.setViewportSize({width:1200,height:800});
    await page.goto(app+"/applications");
    await page.locator(".search-control input").fill(result.decision_id);
    await page.locator(".case-search button").first().click();
    await page.locator(".case-reference").waitFor();
    await page.locator(".ledger-row").filter({hasText:result.decision_id}).click();
    if(await page.locator(".plan-terms").innerText()!==terms) throw Error("Manager terms mismatch");
    await page.locator(".plan-terms").scrollIntoViewIfNeeded();
    await pause();
    await page.locator(".agent-suggestion").filter({hasText:"ضمانت"}).click();
    const explanation=page.waitForResponse(api+"/support/explain");
    await page.locator(".agent-question-form button").click();
    const answer=await (await explanation).json();
    if(answer.provider_mode!=="local" || answer.cited_chunk_ids[0]!==plan ||
       answer.decision_id!==result.decision_id) throw Error("Support source mismatch");
    const phrase=count===12?"بررسی ضمانت باقی":"به ضمانت نیاز ندارد";
    await page.locator(".agent-answer-text").filter({hasText:phrase}).waitFor();
    await page.locator(".agent-source summary").click();
    await pause();
    const replay=page.waitForResponse(api+"/decisions/"+result.decision_id+"/replay");
    await page.locator(".agent-panel button").first().click();
    const data=await (await replay).json();
    if(data.mode!=="historical" || data.original_plan.plan_id!==plan || data.outcome_changed ||
       data.score_delta!==0 || data.probability_delta!==0) throw Error("Replay mismatch");
    await page.locator(".replay-result").scrollIntoViewIfNeeded();
    await pause();
    receipts.push({plan,id:result.decision_id,score:data.original_score,outcome:result.outcome});
  }
  if(receipts[0].score!==receipts[1].score || receipts[0].outcome!==receipts[1].outcome)
    throw Error("Terms affected risk");
  await page.setViewportSize({width:320,height:800});
  await page.goto(app+"/");
  await page.locator(".guarantee-link").click();
  const status=page.locator(".case-search select").last();
  const matches=page.locator(".ledger-row").filter({hasText:receipts[1].id});
  await matches.locator(".guarantee-label").waitFor();
  if(await status.inputValue()!=="guarantee" ||
     await page.locator(".ledger-row").filter({hasText:receipts[0].id}).count())
    throw Error("Wrong plan filter");
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))
    throw Error("Guarantee queue overflow");
  await matches.click();
  const review = page.locator(".guarantee-review");
  const actions = review.locator("button");
  const events = review.locator("li");
  for (const [index, action] of [0,0,0,1].entries()) {
    await actions.nth(action).click();
    await events.nth(index).waitFor();
    if(await page.locator(".agent-answer-text").count()) throw Error("Stale answer visible");
    await page.locator(".agent-suggestion").filter({hasText:"ضمانت"}).click();
    await page.locator(".agent-question-form button").click();
    const expected=["در انتظار بررسی","نیاز به اصلاح","در انتظار بررسی","تأیید شده است"][index];
    await page.locator(".agent-answer-text").filter({hasText:expected}).waitFor();
    const source=page.locator(".agent-source").last();
    await source.locator("summary").filter({hasText:"guarantee-"+(index+1)}).click();
    await source.locator("time").waitFor();
    await pause();
  }
  await events.nth(3).waitFor();
  if (await actions.count() || !(await review.locator("strong").innerText()).includes("تأیید شد"))
    throw Error("Verification did not persist");
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))
    throw Error("Review overflow");
  await page.locator(".back-link").click();
  await matches.locator(".guarantee-label").filter({hasText:"تأیید شد"}).waitFor();
  await matches.waitFor();
  if(await status.inputValue()!=="guarantee") throw Error("Guarantee filter lost");
  await page.setViewportSize({width:1200,height:800});
  return receipts;
}
