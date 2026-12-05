import {expect,test,type Page} from "@playwright/test";

async function installSpotFixture(page:Page){
  await page.route("**/api/**", async route=>{
    // Each successful provider reply represents a newly fetched snapshot.
    const snapshot = Math.floor(Date.now()/1000);
    const url=new URL(route.request().url());
    const json=(body:unknown,status=200)=>route.fulfill({json:body,status});
    const low = url.searchParams.get("symbol")==="XRPUSDT";
    const amounts=["0.147","0.6328","2.19","0.326","1.71","0.034"];
    const prices=[1.01,1.02,1.04,1.06,2.08,2.99];
    if (route.request().method()!=="GET") return json({ok:false},405);
    if(url.pathname==="/api/depth") return json({ok:true,source:"isolated-fixture",snapshotTs:snapshot,
      bids:prices.map((v,i)=>[low?(0.1250-v/10000).toFixed(6):(65000-v).toFixed(2),amounts[i]]),
      asks:prices.map((v,i)=>[low?(0.1250+v/10000).toFixed(6):(65000+v).toFixed(2),amounts[5-i]])});
    if(url.pathname==="/api/market") return json({ok:true,markets:[{sym:"BTC",price:65000,chg:1.32,high:66820,low:63500,vol:"100000",source:"fixture"},{sym:"XRP",price:0.125,chg:1.2,high:0.13,low:0.12,vol:"100000",source:"fixture"}],data:{BTC:{ts:snapshot,source:"fixture"},XRP:{ts:snapshot,source:"fixture"}}});
    if(url.pathname==="/api/market/pairs") return json({ok:true,markets:["BTC","XRP"].map(base_asset=>({base_asset,quote_asset:"USDT",enabled:true,trading_enabled:true,price_tick:"0.01",quantity_step:"0.00001",min_quantity:"0.00001",min_notional:"5"}))});
    if(url.pathname==="/api/account") return json({ok:true,uid:"mock-visual",username:"mock_trader",has_login_password:true,kyc:{status:"approved"},unpriced_assets:[],balances:{USDT:{free:"1054.73",frozen:"0"},BTC:{free:"0.0147",frozen:"0"}}});
    if(url.pathname==="/api/orders") return json({ok:true,orders:[],has_more:false,next_cursor:null});
    if(url.pathname==="/api/trading/status") return json({ok:true,spot_order_entry_enabled:true,spot_cancel_enabled:true,supported_order_types:["limit"]});
    if(url.pathname==="/api/auth-client-config") return json({ok:true,supabase_url:"https://btcbox-visual.invalid",publishable_key:"isolated-fixture",google_enabled:false,wallet_enabled:false});
    if(url.pathname==="/api/kline") return json({ok:true,source:"fixture",klines:Array.from({length:18},(_,i)=>({time:(snapshot-60*(18-i))*1000,open:65000+i,close:65002+i,high:65008+i,low:64998+i,volume:i+1}))});
    return json({ok:false},503);
  });
  await page.route("https://btcbox-visual.invalid/**",route=>route.abort());
}

test("phone spot polish fits six levels and preserves native precision and order targets", async ({page}, info) => {
  test.skip(info.project.name !== "mobile-chromium", "Phone layout fixture");
  await page.addInitScript(()=>{const value=new URLSearchParams(location.search).get("visualLocale"); if(value)localStorage.setItem("btcbox-language",value);});
  await installSpotFixture(page);
  for(const width of [320,390]){
    await page.setViewportSize({width,height:844});
    for(const locale of ["en","zh-CN","ja","de","es","pt","it"]){
      await page.goto("/trade/BTCUSDT?visualLocale="+locale);
      const entry=page.locator("#trade-entry");
      const book=page.locator("#trade-depth");
      const toolbar=book.locator(".spot-book-toolbar--top");
      const precision=toolbar.locator("select");
      const face=toolbar.locator(".spot-depth-precision-face");
      const row=(side:string)=>book.locator(`.spot-book-row[data-side="${side}"]`);
      await expect(row("ask")).toHaveCount(6);
      await expect(row("bid")).toHaveCount(6);
      await expect(entry.locator(".spot-submit")).toBeVisible();
      await expect(page.getByRole("alert")).toHaveCount(0);
      await expect(face).toHaveText("0.01");
      const [e,b,t,p,f,v,ask,slot]=await Promise.all([entry,book,toolbar,precision,face,toolbar.locator(".spot-book-view"),row("ask").first(),toolbar.locator(".spot-depth-precision-control")].map(el=>el.boundingBox()));
      expect(e!.width/(e!.width+b!.width)).toBeCloseTo(width<360?0.55:0.54,2);
      expect(e!.x+e!.width).toBeLessThan(b!.x);
      expect(p!.width).toBeGreaterThanOrEqual(54);
      expect(p!.height).toBeGreaterThanOrEqual(32);
      expect(f!.width).toBeLessThan(50);
      expect(slot!.width).toBeLessThan(50);
      expect(slot!.width).toBeCloseTo(f!.width,1);
      const prior = await toolbar.locator(".spot-depth-precision-control").evaluate(el=>{
        const label=el as HTMLElement;
        const old=label.style.minWidth;
        label.style.minWidth="54px";
        const width=label.getBoundingClientRect().width;
        label.style.minWidth=old;
        return width;
      });
      expect(prior-slot!.width).toBeGreaterThan(4);
      expect(p!.x).toBeGreaterThanOrEqual(t!.x-1);
      const nativeHit = await precision.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return [r.left+1,r.right-1].every(x=>document.elementFromPoint(x,r.top+r.height/2)===el);
      });
      expect(nativeHit).toBe(true);
      expect(f!.height).toBe(28);
      expect(await face.evaluate(e=>getComputedStyle(e).fontSize)).toBe("16px");
      expect(v!.x).toBeGreaterThanOrEqual(p!.x+p!.width-1);
      expect(v!.x+v!.width).toBeLessThanOrEqual(t!.x+t!.width+1);
      expect(ask!.height).toBeGreaterThanOrEqual(28);
      const clipped = await row("ask").locator("span:nth-child(-n+2)").evaluateAll(els=>els.some(e=>e.scrollWidth>e.clientWidth+1));
      expect(clipped,`ask prices and quantities fit in ${locale} at ${width}px`).toBe(false);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(await entry.locator(".spot-side button").first().boundingBox().then(b=>b!.height)).toBeGreaterThanOrEqual(44);
      if(locale==="en"||locale==="zh-CN"){
        await precision.selectOption("1");
        await expect(face).toHaveText("1");
        await expect(row("ask")).toHaveCount(2);
        await precision.selectOption("0.01");
        await expect(row("ask")).toHaveCount(6);
        const views=toolbar.locator(".spot-book-view button");
        await views.nth(1).click();
        await expect(views.nth(1)).toHaveAttribute("aria-pressed","true");
        await expect(row("ask").first()).toBeHidden();
        await views.nth(2).click();
        await expect(row("bid").first()).toBeHidden();
        await views.nth(0).click();
        await expect(row("ask").first()).toBeVisible();
      }
      if(locale==="zh-CN"&&process.env.BTC_UI_SCREENSHOTS){
        await page.screenshot({path:info.outputPath(`spot-zh-${width}.png`),animations:"disabled"});
      }
    }
    await page.goto("/trade/XRPUSDT?visualLocale=zh-CN");
    const toolbar = page.locator("#trade-depth .spot-book-toolbar--top");
    const face = toolbar.locator(".spot-depth-precision-face");
    const precision = toolbar.locator("select");
    await precision.selectOption("0.0001");
    await expect(face).toHaveText("0.0001");
    await expect(precision).toHaveValue("0.0001");
    const [f,t,v] = await Promise.all([face,toolbar,toolbar.locator(".spot-book-view")].map(el=>el.boundingBox()));
    expect(f!.height).toBe(28);
    expect(f!.x+f!.width).toBeLessThanOrEqual(t!.x+t!.width+1);
    expect(v!.x+v!.width).toBeLessThanOrEqual(t!.x+t!.width+1);
    expect(v!.y>=f!.y+f!.height||v!.x>=f!.x+f!.width-1).toBe(true);
    const contentFits=await face.evaluate(e=>e.scrollWidth<=e.clientWidth+1);
    expect(contentFits).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await precision.selectOption("0.001");
    await expect(face).toHaveText("0.001");
  }
});

test("spot desktop dimensions match the concurrently rendered baseline", async({page},info)=>{
  const baseline=process.env.BTC_SPOT_BASELINE;
  test.skip(info.project.name!=="desktop-chromium"||!baseline,"Requires a local baseline bundle");
  await installSpotFixture(page);
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(()=>localStorage.setItem("btcbox-language","en"));
  await page.setViewportSize({width:1440,height:900});
  const sample=async (url:string)=>{
    await page.goto(url);
    await expect(page.locator(".term-chart canvas").first()).toBeVisible();
    await expect(page.locator('.term-col--book button[data-side="ask"]')).toHaveCount(6);
    await expect(page.locator("#trade-entry form")).toBeVisible();
    await page.evaluate(()=>document.fonts.ready);
    return page.evaluate(()=>{
      const selectors=[".term-top-price",".term-chart",".term-col--book","#trade-entry",".term-col--book [data-side=ask]",".term-col--book button",".term-col--book [data-side=ask] span","#trade-entry input",".term-col--book .term-book-body"];
      return selectors.map(s=>{
        const el=document.querySelector(s)!;
        const rect=el.getBoundingClientRect(),css=getComputedStyle(el);
        return [s,rect.x,rect.y,rect.width,rect.height,css.fontSize,css.lineHeight,css.padding,css.borderRadius];
      });
    });
  };
  const before=await sample(baseline+"/trade/BTCUSDT");
  const after=await sample("/trade/BTCUSDT");
  expect(after).toEqual(before);
});

test("phone order capsules keep full width while only the visual height shrinks", async ({page}, info) => {
  test.skip(info.project.name !== "mobile-chromium", "Phone order entry");
  await page.addInitScript(()=>localStorage.setItem("btcbox-language",new URLSearchParams(location.search).get("visualLocale") || "zh-CN"));
  await installSpotFixture(page);
  await page.emulateMedia({reducedMotion:"reduce"});
  for(const width of [320,390]){
    await page.setViewportSize({width,height:844});
    for(const locale of ["zh-CN","en","ja","de","es","pt","it"]){
      await page.goto("/trade/BTCUSDT?visualLocale="+locale);
      await expect(page.locator("#trade-depth .spot-book-row")).toHaveCount(12);
      await page.evaluate(()=>document.fonts.ready);
      const entry=page.locator("#trade-entry");
      const select=entry.locator(".spot-order-type select");
      const side=entry.locator(".spot-side button");
      const qty=entry.locator(".spot-qty-control input");
      const orderFace=entry.locator(".spot-order-type-face");
      const screenshots=locale==="zh-CN" && process.env.BTC_UI_SCREENSHOTS;
      const flip=async (enabled:boolean)=>page.evaluate(on=>{
        for(const sheet of Array.from(document.styleSheets)){
          let rules:CSSRuleList;
          try {rules=sheet.cssRules;} catch {continue;}
          for(const rule of Array.from(rules)){
            if(rule instanceof CSSMediaRule && Array.from(rule.cssRules).some(child=>
              child instanceof CSSStyleRule && child.selectorText===".spot-terminal .exchange-entry .spot-side .spot-text-capsule")){
              rule.media.mediaText=on?"(max-width: 767px)":"not all";
              return true;
            }
          }
        }
        return false;
      },enabled);
      const geometry=()=>page.evaluate(()=>[
        ".spot-side button:first-child",".spot-side button:last-child",".spot-order-type select",
        ".spot-qty-control",".spot-qty-control input",".spot-qty-control button:first-child",
        ".spot-qty-control button:last-child",".spot-price-control",".spot-submit","#trade-depth"
      ].map(s=>{
        const node=document.querySelector(s)!;
        const r=node.getBoundingClientRect();
        return [r.x,r.y,r.width,r.height,getComputedStyle(node).fontSize];
      }));
      const settle=()=>page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      await expect(select).toHaveValue("limit");
      if(screenshots){ await qty.fill("0.00123"); await qty.blur(); }
      expect(await flip(false)).toBe(true);
      await settle();
      const before=await geometry();
      if(screenshots) await page.screenshot({path:info.outputPath(`spot-capsules-before-${width}.png`),animations:"disabled"});
      expect(await flip(true)).toBe(true);
      await settle();
      expect(await geometry()).toEqual(before);
      if(screenshots) await page.screenshot({path:info.outputPath(`spot-capsules-after-${width}.png`),animations:"disabled"});
      const expectShort=async ()=>{
        const sizes=await entry.evaluate(el=>[
          [".spot-side button:first-child",".spot-side button:first-child .spot-text-capsule"],
          [".spot-side button:last-child",".spot-side button:last-child .spot-text-capsule"],
          [".spot-order-type select",".spot-order-type-face"]
        ].map(([target,face])=>{
          const control=el.querySelector(target)!;
          const visual=el.querySelector(face)!;
          const a=control.getBoundingClientRect(), b=visual.getBoundingClientRect();
          const label=visual.firstElementChild!;
          const text=label.getBoundingClientRect();
          return {target,x:a.x,y:a.y,width:a.width,height:a.height,faceX:b.x,faceY:b.y,faceWidth:b.width,faceHeight:b.height,controlFont:getComputedStyle(control).fontSize,textFont:getComputedStyle(label).fontSize,textTop:text.y,textBottom:text.bottom};
        }));
        for(const item of sizes){
          expect(item.faceX).toBe(item.x);
          expect(item.faceWidth).toBe(item.width);
          expect(item.height).toBeGreaterThanOrEqual(44);
          expect(item.faceHeight).toBe(32);
          expect(item.faceY-item.y).toBeCloseTo((item.height-32)/2);
          expect(item.textFont).toBe(item.controlFont);
          expect(item.textTop).toBeGreaterThanOrEqual(item.faceY);
          expect(item.textBottom).toBeLessThanOrEqual(item.faceY+item.faceHeight);
        }
      };
      await expectShort();
      const qtyRow=entry.locator(".spot-qty-control");
      const quantityFace=await qtyRow.evaluate(el=>{
        const css=getComputedStyle(el,"::before");
        const input=el.querySelector("input")!;
        const r=input.getBoundingClientRect();
        return {height:css.height,width:parseFloat(css.width),rowWidth:el.getBoundingClientRect().width,
          inputReceivesTopEdge:document.elementFromPoint(r.x+r.width/2,r.y+1)===input,
          childBorders:Array.from(el.children).map(child=>getComputedStyle(child).borderTopColor)};
      });
      expect(quantityFace.height).toBe("32px");
      expect(quantityFace.width).toBeCloseTo(quantityFace.rowWidth);
      expect(quantityFace.inputReceivesTopEdge).toBe(true);
      expect(quantityFace.childBorders).toEqual(["rgba(0, 0, 0, 0)","rgba(0, 0, 0, 0)","rgba(0, 0, 0, 0)"]);
      // The right edge of the original control is still a native hit target.
      expect(await select.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return document.elementFromPoint(r.right-2,r.top+r.height/2)===el;
      })).toBe(true);
      await side.nth(1).tap({position:{x:3,y:6}});
      await expect(side.nth(1)).toHaveAttribute("aria-pressed","true");
      await side.nth(0).tap({position:{x:3,y:6}});
      await expect(side.nth(0)).toHaveAttribute("aria-pressed","true");
      await select.selectOption("market");
      expect(await orderFace.locator(".spot-text-capsule").textContent()).toBe(await select.locator("option:checked").textContent());
      await expectShort();
      await select.selectOption("limit");
      expect(await orderFace.locator(".spot-text-capsule").textContent()).toBe(await select.locator("option:checked").textContent());
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if(locale==="zh-CN"){
        await qty.fill("0.01234");
        await entry.locator(".spot-qty-control button").last().tap();
        await expect(qty).toHaveValue("0.01235");
        await entry.locator(".spot-qty-control button").first().tap();
        await expect(qty).toHaveValue("0.01234");
      }
    }
  }
});

test("phone open orders show plain localized status with no editable field", async ({page},info)=>{
  test.skip(info.project.name!=="mobile-chromium","Phone open orders");
  await installSpotFixture(page);
  await page.addInitScript(()=>localStorage.setItem("btcbox-language",new URLSearchParams(location.search).get("visualLocale") || "zh-CN"));
  await page.route("**/api/orders**",route=>route.request().method()==="GET" ? route.fulfill({json:{ok:true,orders:[
    {order_id:"layout-sim-1",symbol:"BTCUSDT",side:"buy",status:"open",price:"64880",quantity:"0.0025",remaining_quantity:"0.0025"},
    {order_id:"layout-sim-2",symbol:"BTCUSDT",side:"sell",status:"partially_filled",price:"65750",quantity:"0.003",remaining_quantity:"0.0012"}
  ],has_more:false,next_cursor:null}}) : route.fulfill({status:405,json:{ok:false}}));
  for (const width of [320,390]) {
    await page.setViewportSize({width,height:844});
    for(const [locale,labels] of [
      ["zh-CN",["挂单中","部分成交"]],
      ["de",["In Orders","Teilweise ausgeführt"]],
    ] as const) {
      await page.goto("/trade/BTCUSDT?visualLocale="+locale);
      const orders=page.locator("#trade-orders-body");
      const rows=orders.locator(".spot-order-row");
      await expect(rows).toHaveCount(2);
      await expect(orders.locator("input, textarea, select, [contenteditable]")).toHaveCount(0);
      for(let i=0;i<2;i++){
        const row=rows.nth(i),status=row.locator(".spot-order-state");
        await expect(status).toHaveText(labels[i]);
        await expect(row.locator(".spot-order-state-legacy")).toBeHidden();
        await expect(row.getByRole("button")).toBeEnabled();
        const border=await status.evaluate(el=>getComputedStyle(el).borderTopWidth);
        expect(border).toBe("0px");
      }
      await expect(page.locator(".spot-qty-control input")).toBeVisible();
      await rows.last().scrollIntoViewIfNeeded();
      await rows.last().evaluate(node=>{
        for(let el=node.parentElement;el;el=el.parentElement){
          if(el.scrollHeight>el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) {
            el.scrollTop=el.scrollHeight;
            break;
          }
        }
      });
      const last=await rows.last().boundingBox();
      expect(last!.y+last!.height).toBeLessThan(790);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
      if(locale==="zh-CN" && width===390 && process.env.BTC_UI_SCREENSHOTS) {
        await page.screenshot({path:info.outputPath("spot-orders-plain-zh.png"),animations:"disabled"});
      }
    }
  }
});
