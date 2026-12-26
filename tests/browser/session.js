async (page) => {
  // The preview must be configured with the fictional origins below.
  const app = "http://127.0.0.1:4181";
  const issuer = "https://identity.example.invalid";
  const api = "https://api.example.invalid";
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const results = [];
  for (const [scope, destination, selector] of [
    ["application:create", "/apply", ".journey-fields"],
    ["decision:read", "/applications", ".case-search"],
    ["policy:preview", "/policy", ".policy-lab"],
    ["", "/", "main h1"],
  ]) {
    const tab = await page.context().newPage();
    const calls = [];
    let authorization;
    let expired = false;
    try {
      await tab.goto(app);
      const idToken = await tab.evaluate(async issuer => {
        const algorithm = {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"};
        const pair = await crypto.subtle.generateKey({...algorithm,modulusLength:2048,
          publicExponent:new Uint8Array([1,0,1])},false,["sign","verify"]);
        const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
        const part = value => encode(new TextEncoder().encode(JSON.stringify(value)));
        const now = Math.floor(Date.now()/1000);
        const claims = {iss:issuer,sub:"fictional",aud:"nexus-browser-demo",iat:now,exp:now+300};
        const content = part({alg:"RS256",typ:"JWT"})+"."+part(claims);
        const signature = await crypto.subtle.sign(algorithm,pair.privateKey,new TextEncoder().encode(content));
        return content+"."+encode(new Uint8Array(signature));
      },issuer);
      await tab.route(issuer + "/**", async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.includes("well-known")) {
          return route.fulfill({json: {
            issuer, authorization_endpoint: issuer + "/authorize",
            token_endpoint: issuer + "/token", jwks_uri: issuer + "/keys",
          }});
        }
        if (url.pathname === "/authorize") {
          authorization = url.searchParams;
          return route.fulfill({body:"Synthetic sign-in"});
        }
        if (url.pathname === "/token") {
          return route.fulfill({json: {
            id_token:idToken,access_token:"fixture-session", token_type:"Bearer", expires_in:300,
          }});
        }
        return route.abort();
      });
      await tab.route(api + "/**", async (route) => {
        const req = route.request();
        const path = new URL(req.url()).pathname;
        calls.push(path);
        if (expired || req.headers().authorization !== "Bearer fixture-session")
          return route.fulfill({status:401,json:{}});
        if (path === "/session")
          return route.fulfill({json:{tenant_id:"demo",development:false,scopes:scope?[scope]:[]}});
        if (path === "/decisions/search")
          return route.fulfill({json:{items:[],next:null}});
        if (path === "/policy/preview")
          return route.fulfill({json:{count:0,version:"v1",current:{approve_max_pd:0.08,refer_max_pd:0.18},proposed:{approve_max_pd:0.08,refer_max_pd:0.18}}});
        return route.fulfill({json:{status:"ok",version:"test"}});
      });
      await tab.goto(app + "/applications");
      await tab.locator(".journey button").first().click({timeout:5000});
      await tab.waitForURL(issuer + "/authorize**",{timeout:5000});
      check(authorization.get("code_challenge_method")==="S256","Missing PKCE");
      check(authorization.get("redirect_uri")===app+"/auth/callback","Wrong redirect");
      const state=encodeURIComponent(authorization.get("state"));
      await tab.goto(app+"/auth/callback?code=fixture&state="+state);
      await tab.waitForURL(app+destination,{timeout:5000});
      await tab.locator(selector).first().waitFor({timeout:5000});
      if(scope==="policy:preview")await tab.getByText("برای مقایسه، ابتدا",{exact:false}).waitFor({timeout:5000});
      if(!scope)await tab.getByText("دسترسی فعال نیست",{exact:true}).waitFor({timeout:5000});
      check(calls.includes("/session"),"No session lookup");
      check(!calls.some(p=>p.startsWith("/decisions")&&scope!=="decision:read"),"Unexpected case request");
      check(!calls.some(p=>p.startsWith("/policy")&&scope!=="policy:preview"),"Unexpected policy request");
      check(await tab.evaluate(()=>![localStorage,sessionStorage].some(store=>JSON.stringify(store).includes("fixture-session"))),"Persistent token");
      if(scope==="decision:read"){
        expired=true;
        await tab.locator(".ledger-heading button").first().click();
      } else {
        await tab.getByText("خروج از نکسوس",{exact:true}).first().click({timeout:5000});
      }
      await tab.getByText("ورود به نکسوس",{exact:true}).waitFor({timeout:5000});
      results.push(scope || "no access");
    } catch(error){throw new Error(scope+" "+calls.join(",")+" "+error)} finally {
      await tab.close();
    }
  }
  return results;
}
