async page => {
  const api = "http://127.0.0.1:8000";
  const session = await (await page.request.get(api + "/session")).json();
  if (!session.development || session.tenant_id !== "preview") throw Error("Preview only");
  const tab = await page.context().newPage();
  const report = [];
  try {
    for (const applicant of [false, true]) {
      const endpoint = applicant ? "/applications" : "/score";
      const attempts = [];
      await tab.route(api + endpoint, async route => {
        const key = route.request().headers()["idempotency-key"];
        const response = await route.fetch();
        const body = await response.json();
        attempts.push({key, id:body.decision_id});
        if (attempts.length === 1) return route.abort("connectionreset");
        await route.fulfill({response});
      });
      await tab.goto("http://127.0.0.1:5173" + (applicant ? "/apply" : "/decisioning"));
      const submit = () => tab.locator("form button").first().click({timeout:5000});
      if (applicant) {
        await submit();
        await tab.locator("input[type=checkbox]").check();
        await submit();
        await tab.locator(".journey-otp").fill("123456");
      } else {
        await tab.locator("form input").first().fill("demo-retry-"+Date.now());
      }
      await submit();
      await tab.locator("[role=alert]").waitFor({timeout:5000});
      await tab.waitForTimeout(1000);
      await submit();
      const receipt = tab.locator(applicant ? ".receipt bdi" : ".record-id b");
      await receipt.waitFor({timeout:5000});
      const [first, retry] = attempts;
      if (!first.key || first.key !== retry.key || !first.id || first.id !== retry.id ||
          first.id !== await receipt.innerText()) throw Error(endpoint+" duplicate or mismatched decision");
      await tab.waitForTimeout(1000);
      if (!applicant) {
        await submit();
        await receipt.waitFor({timeout:5000});
        if (!attempts[2]?.id || attempts[2].id===first.id || attempts[2].key===first.key)
          throw Error("Confirmed submission incorrectly reused");
      }
      report.push({endpoint, attempts:attempts.length, decisions:new Set(attempts.map(a=>a.id)).size});
    }
    return report;
  } finally { await tab.close(); }
}
