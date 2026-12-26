async page => {
  const tab=await page.context().newPage();
  try {
    await tab.setViewportSize({width:320,height:800});
    const cases=[
      [0.079999,"approve","تأیید"],
      [0.08,"refer","ارجاع"],
      [0.18,"decline","رد"],
      [0.25,"refer","رد","override"],
      [0.19,"approve","رد","mismatch"],
      [0.09,"refer",null,"missing"],
    ];
    for (const [i,[probability,outcome,label,mode]] of cases.entries()) {
      const id="fixture-"+i;
      await tab.route("http://127.0.0.1:8000/decisions/"+id,route=>route.fulfill({json:{
        decision_id:id,person_id:"synthetic",model_version:"v1",score:500,
        probability,outcome,reason_codes:["RC:HIGH_UTILISATION"],override:mode==="override",
        created_at:"2026-03-20T21:00:00Z",
        policy_config:mode==="missing"?null:{approve_max_pd:0.08,refer_max_pd:0.18,default_lgd:0.45}
      }}));
      await tab.goto("http://127.0.0.1:5173/decisions/"+id);
      const basis=tab.locator(".decision-basis");
      await basis.waitFor({timeout:5000});
      if(!((await basis.innerText()).includes("اعتبار مصرف‌شده"))) throw Error("Factor missing");
      if(label && await basis.locator("strong").innerText()!==label) throw Error("Wrong policy result");
      if(!label && await basis.locator(".threshold-result").count()) throw Error("Missing snapshot");
      if(i===0 && !(await basis.innerText()).includes("۷٫۹۹۹۹")) throw Error("Rounded across boundary");
      if(mode==="override" && !(await basis.innerText()).includes("تغییر دستی")) throw Error("Override hidden");
      if(mode==="mismatch" && !await basis.locator("[role=alert]").isVisible()) throw Error("Mismatch hidden");
      if(await tab.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error("Overflow");
    }
    return {checked:cases.length};
  } finally {await tab.close()}
}
