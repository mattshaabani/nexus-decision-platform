async page => {
  const api = "http://127.0.0.1:8000";
  const root = "http://127.0.0.1:5173";
  const session = await (await page.request.get(api + "/session")).json();
  if (!session.development || session.tenant_id !== "preview") throw Error("Preview only");
  const read = async path => {
    const response = await page.request.get(api + path);
    if (!response.ok()) throw Error(path+" "+response.status());
    return response.json();
  };
  const submit = async (path, data, outcome) => {
    const response = await page.request.post(api + path, {data});
    if (!response.ok()) throw Error(path+" "+response.status());
    const result = await response.json();
    if (result.outcome !== outcome) throw Error("Unexpected synthetic outcome");
    return result.decision_id;
  };
  const before = await read("/dashboard");
  const id = await submit("/applications", {
    income:98000,age:57,utilisation:0.05,ead:10000,plan_id:"extended-v1"
  }, "approve");
  for (let i=0; i<101; i++) {
    await submit("/score", {
      person_id:"provider-demo-731",income:10000,age:21,utilisation:0.98,ead:10000
    }, "decline");
  }
  const expected = {...before.counts};
  expected.approve++;
  expected.decline+=101;
  const total = Object.values(expected).reduce((a,b)=>a+b,0);
  const recent = await read("/decisions");
  if (recent.length!==100 || recent.some(row=>row.decision_id===id)) throw Error("Invalid sample");
  await page.goto(root+"/");
  const links = page.locator(".ledger-key a");
  await links.first().waitFor({timeout:8000});
  const fa = n => new Intl.NumberFormat("fa-IR").format(n);
  for (const width of [1280,390,320]) {
    await page.setViewportSize({width,height:800});
    await page.locator("h2").filter({hasText:fa(total)+" درخواست ثبت‌شده"}).waitFor({timeout:4000});
    for (const [i,key] of ["approve","refer","decline"].entries()) {
      if (!(await links.nth(i).innerText()).endsWith("· "+fa(expected[key]))) throw Error("Wrong "+key);
    }
    if (await page.locator(".ledger-row").count()!==6) throw Error("Wrong summary length");
    if (await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error("Overflow "+width);
  }
  const guarantees = page.locator(".guarantee-link");
  if (!(await guarantees.innerText()).endsWith("· "+fa(before.guaranteed+1))) throw Error("Guarantee count");
  await guarantees.click();
  await page.locator(".ledger-row").filter({hasText:id}).waitFor({timeout:5000});
  await page.setViewportSize({width:1200,height:800});
  await page.goto(root+"/");
  await links.first().waitFor();
  return {total,expected,olderApprovalFound:true};
}
