async (page) => {
  // Run only with the isolated development fixture. Writes one synthetic case.
  const app = "http://127.0.0.1:5173";
  const session = await page.request.get("http://127.0.0.1:8000/session");
  if (!session.ok() || (await session.json()).development !== true)
    throw new Error("Expected the synthetic development server");
  await page.goto(app + "/apply");
  const next = () => page.locator("form button").first().click({ timeout:5000 });
  await page.locator("#income").fill("۶۲۰۰۰");
  await page.locator("#age").fill("۳۸");
  await page.locator("#used").fill("۲۸");
  await next();
  await page.locator("input[type=checkbox]").check();
  await next();
  await page.locator(".journey-otp").fill("۱۲۳۴۵۶");
  const pending = page.waitForResponse(r =>
    r.url() === "http://127.0.0.1:8000/applications" && r.request().method() === "POST",
    {timeout:10000});
  await next();
  const result = await (await pending).json();
  if (Object.keys(result).sort().join(",") !== "decision_id,guidance,outcome")
    throw new Error("Unexpected applicant response fields");
  const id = await page.locator(".receipt bdi").innerText({timeout:5000});
  if (result.decision_id !== id) throw new Error("Receipt mismatch");
  if (result.outcome !== "approve") {
    await page.locator(".follow-up button").first().click();
    await page.locator(".follow-up p").filter({hasText:"تضمین"}).waitFor({timeout:5000});
  }
  await page.goto(app + "/applications");
  await page.locator(".search-control input").fill(id);
  await page.locator(".case-search button").first().click();
  await page.locator(".case-reference").waitFor({timeout:5000});
  await page.locator(".ledger-row").filter({hasText:id}).click({timeout:5000});
  if (id !== await page.locator(".record-id-heading").innerText({timeout:5000}))
    throw new Error("Manager opened a different case");
  await page.getByText("بازسازی تصمیم اصلی",{exact:true}).click();
  await page.locator(".replay-result").filter({hasText:"خیر"}).waitFor({timeout:5000});
  return {outcome:result.outcome, history:"matched", replay:"unchanged"};
}
