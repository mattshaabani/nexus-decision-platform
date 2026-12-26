async page => {
  const tab = await page.context().newPage();
  const requests = [];
  try {
    tab.setDefaultTimeout(5000);
    await tab.setViewportSize({width:320,height:800});
    await tab.route("http://127.0.0.1:8000/applications", async route => {
      requests.push(route.request().postDataJSON());
      await route.fulfill({json:{decision_id:"fixture", outcome:"approve", guidance:[]}});
    });
    await tab.goto("http://127.0.0.1:5173/apply");
    const next = () => tab.locator("form button").first().click();
    const amount = tab.locator("#ead");
    const invalid = ["100000000","۵۰٬۰۰۰٬۰۰۱","۱٬۰۰","1,234٬567","1.5","۰","1e4",""];
    for(const text of invalid) {
      await amount.fill(text);
      await next();
      await tab.locator("#field-error").waitFor();
      if(await amount.inputValue() !== text || !(await amount.evaluate(e=>document.activeElement===e && e.ariaInvalid==="true")))
        throw Error("Truncated or missing feedback: "+text);
      if(await tab.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error("Overflow");
    }
    await amount.fill("۵۰٬۰۰۰٬۰۰۰");
    await tab.locator("#income").fill("١٠,٠٠٠,٠٠٠");
    await tab.locator("#age").fill("۳۸");
    await tab.locator("#used").fill("۰");
    await next();
    const review = await tab.locator("dl").innerText();
    if(!review.includes("۵۰٬۰۰۰٬۰۰۰") || !review.includes("۱۰٬۰۰۰٬۰۰۰")) throw Error("Wrong review");
    await tab.locator("input[type=checkbox]").check();
    await next();
    await tab.locator(".journey-otp").fill("۱۲۳۴۵۶۷");
    await next();
    await tab.locator("[role=alert]").waitFor();
    if(requests.length) throw Error("Overlong code submitted");
    await tab.locator(".journey-otp").fill("۱۲۳۴۵۶");
    await next();
    await tab.locator(".receipt").waitFor();
    const [body]=requests;
    if(requests.length!==1 || body.ead!==50000000 || body.income!==10000000 ||
        body.age!==38 || body.utilisation!==0) throw Error("Payload changed");
    return {invalidAmountsBlocked:invalid.length,overlongCodeBlocked:true,body};
  } finally {await tab.close()}
}
