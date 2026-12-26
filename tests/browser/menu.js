async page => {
 const tab=await page.context().newPage();
 try {
  tab.setDefaultTimeout(5000);
  await tab.goto("http://127.0.0.1:5173/");
  const toggle=tab.locator(".menu-toggle");
  const nav=tab.locator("#manager-navigation");
  const report={};
  for(const width of [320,390,620,768,820]){
    await tab.setViewportSize({width,height:800});
    await toggle.waitFor();
    if(await nav.isVisible()) throw Error("Menu open on load");
    report[width]=await tab.locator("main").evaluate(e=>e.getBoundingClientRect().top);
    if(width===390) await tab.screenshot({path:".playwright-cli/compact-menu.png"});
    await toggle.press("Enter");
    await nav.waitFor();
    if(await tab.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error("Overflow "+width);
    await tab.keyboard.press("Tab");
    if(!await nav.locator("a").first().evaluate(e=>e===document.activeElement)) throw Error("Tab order");
    await tab.keyboard.press("Escape");
    if(await nav.isVisible() || !await toggle.evaluate(e=>e===document.activeElement)) throw Error("Escape");
  }
  await toggle.click();
  await nav.locator('a[href="/applications"]').click();
  await tab.locator(".case-search").waitFor();
  if(await nav.isVisible()) throw Error("Menu remained open");
  await tab.setViewportSize({width:1280,height:800});
  await nav.waitFor();
  if(await toggle.isVisible()) throw Error("Desktop toggle");
  return report;
 }finally{await tab.close()}
}
