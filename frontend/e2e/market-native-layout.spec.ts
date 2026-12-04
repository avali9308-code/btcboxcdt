import { expect, test, type Page } from "@playwright/test";

async function quotes(page: Page, hold?: Promise<void>) {
  const symbols=["BTC","ETH","PEPE","SOL","XRP","DOGE","ADA","TRX","LINK","AVAX","DOT","LTC","ATOM","NEAR","UNI","BCH","ETC","SUI"];
  return page.route("**/api/market",async route=>{
    if(hold)await hold;
    const ts=Math.floor(Date.now()/1000);
    const markets=symbols.map((sym,i)=>{
      const price=i===1?64001:i===2?0.00001234:6500-i*200;
      return {sym,price,high:price*1.1,low:price*.9,chg:i===0?0:i===1?-2:3,vol:String(40000-i*500),source:"provider"};
    });
    return route.fulfill({json:{ok:true,markets,data:Object.fromEntries(symbols.map(sym=>[sym,{ts,source:"provider"}]))}});
  });
}

test("phone quote row opens the pair, while the separate star only favorites it",async ({page},info)=>{
  test.skip(info.project.name!=="mobile-chromium","touch viewport and swipe");
  await page.setViewportSize({width:320,height:640});
  await quotes(page);
  await page.goto("/markets");
  const main=page.getByRole("main");
  const list=main.getByTestId("mobile-market-list");
  await expect(list).toBeVisible();
  await expect(main.getByTestId("desktop-market-table")).toBeHidden();
  const sort=main.getByRole("combobox",{name:"Sort by"});
  const filters=main.getByRole("group",{name:"Spot markets"});
  const [sortBox,filterBox]=await Promise.all([sort.boundingBox(),filters.boundingBox()]);
  expect(sortBox!.height).toBeGreaterThanOrEqual(43);
  expect(sortBox!.y).toBeGreaterThanOrEqual(filterBox!.y-3);
  expect(sortBox!.y).toBeLessThan(filterBox!.y+filterBox!.height);
  expect(await main.getByRole("searchbox").evaluate(el=>getComputedStyle(el).fontSize)).toBe("16px");
  await expect(list.locator('a[href="/trade/PEPEUSDT"] .market-price')).toHaveText("0.00001234");
  await expect(list.locator('a[href="/trade/BTCUSDT"] [data-direction]')).toHaveAttribute("data-direction","flat");
  const star=list.getByRole("button",{name:"Add to favorites BTC",exact:true});
  await expect(star).toHaveCount(1);
  expect((await star.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await star.tap();
  await expect(page).toHaveURL(/\/markets$/);
  await expect(list.getByRole("button",{name:"Remove from favorites BTC",exact:true})).toHaveAttribute("aria-pressed","true");
  await sort.selectOption("price");
  await expect(list.getByRole("link").first()).toHaveAttribute("href","/trade/ETHUSDT");

  const client=await page.context().newCDPSession(page);
  const nav=page.getByRole("navigation",{name:"Primary navigation"});
  const dock=(await nav.boundingBox())!.y;
  await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:100,y:dock-30}]});
  for(let i=1;i<=5;i++){
    await client.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:100,y:dock-30-64*i}]});
    await new Promise(resolve=>setTimeout(resolve,16));
  }
  await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await expect.poll(()=>main.evaluate(e=>e.scrollTop)).toBeGreaterThan(60);
  const tail=list.getByRole("link").last();
  await tail.scrollIntoViewIfNeeded();
  const tailBox=(await tail.boundingBox())!;
  expect(tailBox.y+tailBox.height).toBeLessThanOrEqual(dock+1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
  await main.evaluate(el=>el.scrollTop=0);
  await list.locator('a[href="/trade/ETHUSDT"] .market-price').tap();
  await expect(page).toHaveURL(/\/trade\/ETHUSDT$/);
});

test("desktop renders a full keyboard-sortable table with one active sort header",async ({page},info)=>{
  test.skip(info.project.name!=="desktop-chromium","desktop controls");
  await page.setViewportSize({width:1024,height:850});
  await quotes(page);
  await page.goto("/markets");
  const main=page.getByRole("main");
  const table=main.getByTestId("desktop-market-table");
  await expect(table).toBeVisible();
  await expect(main.getByTestId("mobile-market-list")).toBeHidden();
  await expect(table.getByRole("columnheader")).toHaveCount(7);
  await expect(table.getByRole("columnheader",{name:"24h turnover (USDT)"})).toHaveAttribute("aria-sort","descending");
  const price=table.getByRole("button",{name:"Last price",exact:true});
  await price.focus();
  await page.keyboard.press("Enter");
  await expect(table.getByRole("columnheader",{name:"Last price"})).toHaveAttribute("aria-sort","descending");
  await expect(table.locator("[aria-sort]")).toHaveCount(1);
  await expect(table.locator("tbody tr").first()).toContainText("ETH");
  await expect(main.getByRole("combobox",{name:"Sort by"})).toHaveValue("price");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(1024);
  const search=main.getByRole("searchbox",{name:"Search symbol"});
  await main.focus();
  await page.keyboard.press("Control+k");
  await expect(search).toBeFocused();
  await search.fill("PEPE/USDT");
  await expect(table.locator("tbody tr")).toHaveCount(1);
  await expect(table.locator("tbody tr")).toContainText("0.00001234");
});

test("connecting text is static and the blue indicator is absent",async ({page})=>{
  let release!:()=>void;
  await quotes(page,new Promise<void>(resolve=>{release=resolve;}));
  await page.goto("/markets",{waitUntil:"domcontentloaded"});
  try{
    const status=page.getByTestId("public-market-page").getByText("Connecting",{exact:true});
    await expect(status).toBeVisible();
    await expect(status.locator('span[aria-hidden="true"]')).toHaveCount(0);
  }finally{release();}
  await expect(page.getByTestId("public-market-page").getByText("Live market",{exact:true})).toBeVisible();
});
