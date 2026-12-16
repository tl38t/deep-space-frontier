// 势力商店重做 · 真实界面验收（headless Chrome + CDP）
//   1) 真实点击链路：UI 点击 → 支付 → 库存/燃料入库 → 保存 → 重载（含二次确认/取消/双击）
//   2) 1366×850 与 390×844 截图：共享商品、锁定、缺钱、售罄、二次确认、切换势力、跨店检索、母舰直达
// 运行：node sim/faction_shop_ui_selftest.mjs
// 说明：自起 headless Chrome（独立临时 user-data-dir，不碰真实存档），结束自动清理。
import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GAME_URL = "file:///" + path.join(ROOT, "index.html").replace(/\\/g, "/");
const SHOT_DIR = path.resolve(ROOT, "..", "势力商店重做-验收截图");
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9347;
const PROFILE = path.join(os.tmpdir(), "nsk_shop_ui_" + Date.now());
const sleep = ms => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0; const fails = [];
function ok(name, cond, extra) {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; fails.push(name); console.log("  FAIL  " + name + (extra !== undefined ? "  -> " + JSON.stringify(extra) : "")); }
}

fs.mkdirSync(SHOT_DIR, { recursive: true });

const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars",
  "--remote-debugging-port=" + PORT, "--user-data-dir=" + PROFILE,
  "--no-first-run", "--no-default-browser-check", "--allow-file-access-from-files",
  "--window-size=1366,850", "about:blank",
], { stdio: "ignore" });

async function waitPort() {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) return; } catch (e) {}
    await sleep(250);
  }
  throw new Error("Chrome 调试端口未就绪");
}
function connect(wsUrl) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(wsUrl); let id = 0; const pending = new Map();
    ws.onopen = () => res({
      send(method, params = {}) {
        return new Promise((ok, bad) => { const i = ++id; pending.set(i, { ok, bad }); ws.send(JSON.stringify({ id: i, method, params })); });
      },
      close() { try { ws.close(); } catch (e) {} },
    });
    ws.onerror = rej;
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.bad(new Error(JSON.stringify(m.error))) : p.ok(m.result); }
    };
  });
}

async function main() {
  await waitPort();
  const r = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent("about:blank")}`, { method: "PUT" });
  const page = await r.json();
  const cdp = await connect(page.webSocketDebuggerUrl);
  await cdp.send("Page.enable"); await cdp.send("Runtime.enable");
  let vw = 1366, vh = 850;

  async function evalJs(expression) {
    const res = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) throw new Error("JS 异常：" + JSON.stringify(res.exceptionDetails.exception && res.exceptionDetails.exception.description || res.exceptionDetails.text));
    return res.result ? res.result.value : undefined;
  }
  async function waitFor(expr, timeout = 8000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try { if (await evalJs(expr)) return true; } catch (e) {}
      await sleep(120);
    }
    return false;
  }
  async function setViewport(w, h, mobile) {
    vw = w; vh = h;
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: !!mobile });
    if (mobile) await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    else await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  }
  async function shot(name) {
    const s = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
    const file = path.join(SHOT_DIR, name);
    fs.writeFileSync(file, Buffer.from(s.data, "base64"));
    return file;
  }
  async function dismissFloat() {
    await sleep(300);
    await evalJs(`(()=>{ const b=document.querySelector('#nsk-quest-float .qx-x'); if(b){ b.click(); return true; } return false; })()`);
  }
  // 在页面内生成一份新档并写入 localStorage，然后重载直达 hash
  async function seed(mutator, hash) {
    const expr = `(() => {
      const NSK = window.NSK;
      const st = NSK.Engine.State.defaultState(Date.now(), NSK.Data);
      if (NSK.Engine.Base && NSK.Engine.Base.normalize) NSK.Engine.Base.normalize(st);
      for (const m of (st.members || [])) if (m && m.assignment && m.assignment.slotType === "command") m.assignment = null;
      (function (st) { ${mutator} })(st);
      st.lastSeen = Date.now();
      if (!st.factionSupply) {
        st.factionSupply = { version: 1, day: NSK.Engine.FactionShop.dayOf(Date.now()), counts: {} };
      }
      localStorage.setItem(NSK.Core.SAVE_KEY, NSK.Core.encodeLocalSave(st));
      return true;
    })()`;
    await evalJs(expr);
    await cdp.send("Page.navigate", { url: "about:blank" });
    await sleep(80);
    await cdp.send("Page.navigate", { url: GAME_URL + (hash || "") });
    const ready = await waitFor(`!!document.querySelector('.sr-root')`);
    await sleep(350);
    await dismissFloat();
    return ready;
  }
  const readSaved = `(() => { const s = window.NSK.Core.load(); if (!s) return null; return {
      credits: s.res.credits, lp: s.res.lp, fe_ore: s.res.fe_ore, baseFuel: s.base && s.base.fuel, resFuel: s.res && s.res.fuel,
      counts: (s.factionSupply && s.factionSupply.counts) || {}, day: s.factionSupply && s.factionSupply.day,
      speed: window.NSK.Engine.Base && window.NSK.Engine.Base.maintenance ? window.NSK.Engine.Base.maintenance(s).speed : null
    }; })()`;

  console.log("== 势力商店重做 · 真实界面验收 ==");
  await setViewport(1366, 850, false);
  await cdp.send("Page.navigate", { url: GAME_URL + "#factions:shop" });
  await waitFor(`!!document.querySelector('.sr-root')`);
  await dismissFloat();

  // ============================================================
  // 一、真实点击链路（1366）
  // ============================================================
  console.log("[真实操作链：点击 → 支付 → 入库 → 保存 → 重载]");
  {
    // 中立、100,000 星币、100 LP；铁硅原矿 0，燃料 0
    const ready = await seed(`
      st.factions.forEach(f => { f.rep = 0; });
      st.frontierPermit.unlocked = false; st.deepSpacePermit.unlocked = false;
      st.res.credits = 100000; st.res.lp = 100;
      st.res.fe_ore = 0; st.res.fuel = 0; st.base.fuel = 0;
      st.factionSupply = { version: 1, day: NSK.Engine.FactionShop.dayOf(Date.now()), counts: {} };
    `, "#factions:shop:federation:supply");
    ok("直达 #factions:shop:federation:supply 渲染商店", ready === true);

    const card0 = await evalJs(`(()=>{ const c=document.querySelector('[data-shop-card="fe_ore"]'); return c ? c.textContent : null; })()`);
    ok("铁硅原矿卡：共享标记/数量/双价/已购 0/5", !!card0 && card0.includes("多店共享今日次数") && card0.includes("×200") && card0.includes("3,000") && card0.includes("今日已购 0/5") && card0.includes("本次 ×1"), card0 && card0.slice(0, 120));

    // 点击第 1 份（星币 3,000，无确认）
    const c1 = await evalJs(`(()=>{ const b=document.querySelector('[data-act="shopRwBuy:federation|fe_ore|credits"]'); if(!b) return {ok:false}; b.click(); return {ok:true}; })()`);
    await sleep(250);
    const s1 = await evalJs(readSaved);
    const card1 = await evalJs(`document.querySelector('[data-shop-card="fe_ore"]').textContent`);
    ok("点击支付第一份：扣 3,000 星币、入库 200、共享次数 1", c1.ok && s1.credits === 97000 && s1.fe_ore === 200 && s1.counts.fe_ore === 1, s1);
    ok("界面即时刷新：今日已购 1/5、按钮 6,000、下次 12.0K", card1.includes("今日已购 1/5") && card1.includes("6,000") && card1.includes("下次 12.0K"), card1.slice(0, 160));

    // 第二份（6,000）：弹二次确认；先取消，检查不扣款且滚动位置不变
    await evalJs(`document.querySelector('[data-shop-card="fe_ore"]').scrollIntoView({block:'center'})`);
    await sleep(150);
    const y0 = await evalJs(`window.scrollY`);
    await evalJs(`document.querySelector('[data-act="shopRwBuy:federation|fe_ore|credits"]').click()`);
    await sleep(200);
    const cfm = await evalJs(`(()=>{ const m=document.querySelector('.cfm-box'); return m ? m.textContent : null; })()`);
    ok("第二份弹确认框：含币种/数量/实付/购买后余额/剩余次数", !!cfm && cfm.includes("6,000 星币") && cfm.includes("铁硅原矿 ×200") && cfm.includes("购买后余额") && cfm.includes("购买后剩余次数：3 / 5") && cfm.includes("确认支付 6,000 星币"), cfm && cfm.replace(/\\s+/g, " ").slice(0, 220));
    const cfmShot = await shot("05_1366_二次确认.png");
    await evalJs(`(()=>{ const bs=[...document.querySelectorAll('.cfm-box [data-cfmclose]')]; (bs[bs.length-1]||bs[0]).click(); })()`);
    await sleep(250);
    const s2 = await evalJs(readSaved);
    const y1 = await evalJs(`window.scrollY`);
    const cfmGone = await evalJs(`!document.querySelector('.cfm-box')`);
    ok("取消确认：不扣款/不加次数/关闭弹窗/滚动位置保持", s2.credits === 97000 && s2.fe_ore === 200 && s2.counts.fe_ore === 1 && cfmGone === true && Math.abs(y1 - y0) <= 2, { s2, y0, y1 });

    // 再次点击并确认
    await evalJs(`document.querySelector('[data-act="shopRwBuy:federation|fe_ore|credits"]').click()`);
    await sleep(180);
    const cfm2 = await evalJs(`!!document.querySelector('.cfm-box [data-cfmok]')`);
    await evalJs(`document.querySelector('.cfm-box [data-cfmok]').click()`);
    await sleep(300);
    const s3 = await evalJs(readSaved);
    const card3 = await evalJs(`document.querySelector('[data-shop-card="fe_ore"]').textContent`);
    ok("确认支付第二份：扣 6,000 → 91,000，入库 400，次数 2，界面已购 2/5", cfm2 === true && s3.credits === 91000 && s3.fe_ore === 400 && s3.counts.fe_ore === 2 && card3.includes("今日已购 2/5") && card3.includes("12.0K"), { s3, card: card3.slice(0, 140) });

    // 买燃料（2,000，首份无确认）：0 → 100，缺油速度恢复 1
    await evalJs(`document.querySelector('[data-shop-card="fuel"]').scrollIntoView({block:'center'})`);
    await sleep(120);
    await evalJs(`document.querySelector('[data-act="shopRwBuy:federation|fuel|credits"]').click()`);
    await sleep(280);
    const s4 = await evalJs(readSaved);
    ok("点击买燃料：base.fuel 与 res.fuel 同步 100，缺油 0.3 恢复 1.0，次数 1", s4.baseFuel === 100 && s4.resFuel === 100 && s4.speed === 1 && s4.counts.fuel === 1 && s4.credits === 89000, s4);

    // 切换分类不误买
    const beforeCat = JSON.stringify(s4.counts);
    await evalJs(`document.querySelector('[data-act="shopRwCat:equip"]').click()`);
    await sleep(250);
    const afterCat = await evalJs(readSaved);
    const equipCards = await evalJs(`document.querySelectorAll('.sr-perm-card').length`);
    ok("切换分类到装备蓝图：不产生任何购买，装备卡正常渲染", JSON.stringify(afterCat.counts) === beforeCat && afterCat.credits === 89000 && equipCards > 0, { beforeCat, afterCat: afterCat.counts, equipCards });
    await evalJs(`document.querySelector('[data-act="shopRwCat:supply"]').click()`);
    await sleep(200);

    // 重载（两次）验证落档
    await cdp.send("Page.reload");
    await waitFor(`!!document.querySelector('.sr-root')`);
    await dismissFloat();
    const r1 = await evalJs(readSaved);
    const cardR1 = await evalJs(`(()=>{ const c=document.querySelector('[data-shop-card="fe_ore"]'); return c?c.textContent:''; })()`);
    await cdp.send("Page.reload");
    await waitFor(`!!document.querySelector('.sr-root')`);
    await dismissFloat();
    const r2 = await evalJs(readSaved);
    ok("重载两次：星币 89,000 / 铁硅原矿 400 / 燃料 100 / 次数 2+1 全部持久化且不重复", r1.credits === 89000 && r1.fe_ore === 400 && r1.baseFuel === 100 && r1.counts.fe_ore === 2 && r1.counts.fuel === 1
      && r2.credits === 89000 && r2.fe_ore === 400 && r2.baseFuel === 100 && r2.counts.fe_ore === 2 && r2.counts.fuel === 1 && cardR1.includes("今日已购 2/5"), { r1, r2, cardR1: cardR1.slice(0, 120) });

    // 双击同一按钮只买一份
    await seed(`
      st.factions.forEach(f => { f.rep = 0; });
      st.res.credits = 100000; st.res.lp = 100; st.res.fe_ore = 0;
      st.factionSupply = { version: 1, day: NSK.Engine.FactionShop.dayOf(Date.now()), counts: {} };
    `, "#factions:shop:federation:supply");
    await evalJs(`(()=>{ const b=document.querySelector('[data-act="shopRwBuy:federation|fe_ore|credits"]'); b.click(); b.click(); })()`);
    await sleep(300);
    const dbl = await evalJs(readSaved);
    ok("同一按钮连点两次只成交一份（第二次 stale 被拒）", dbl.credits === 97000 && dbl.fe_ore === 200 && dbl.counts.fe_ore === 1, dbl);

    // 确认框打开期间跨日（倒计时归零）：安全刷新，旧确认不能按旧价/旧次数成交
    await seed(`
      st.factions.forEach(f => { f.rep = 0; });
      st.factions.find(f => f.id === 'federation').rep = 600;
      st.res.credits = 100000; st.res.lp = 100; st.res.fe_ore = 0;
      st.factionSupply = { version: 1, day: NSK.Engine.FactionShop.dayOf(Date.now()), counts: { fe_ore: 1 } };
    `, "#factions:shop:federation:supply");
    // 注入时钟：当前北京日 23:59:59.6，随后跨到次日 00:00:00.001
    const clk = await evalJs(`(()=>{ const now=Date.now(), off=8*3600*1000, dayMs=86400000;
      const d=Math.floor((now+off)/dayMs); const end=d*dayMs - off + dayMs;
      window.__clk = end - 400; window.NSK.Engine.FactionShop.setSupplyClock(()=>window.__clk);
      window.NSK.UI.FactionShopView.tick(); return { d, end }; })()`);
    await evalJs(`document.querySelector('[data-act="shopRwBuy:federation|fe_ore|credits"]').click()`);
    await sleep(200);
    const cfmBefore = await evalJs(`!!document.querySelector('.cfm-box [data-cfmok]')`);
    const cdBefore = await evalJs(`document.querySelector('[data-shop-cd]') ? document.querySelector('[data-shop-cd]').textContent : null`);
    ok("确认框打开且倒计时进入最后 1 秒（00:00:00）", cfmBefore === true && cdBefore === "00:00:00", { cfmBefore, cdBefore, clk });
    // 跨日
    await evalJs(`window.__clk = ${clk.end} + 5; window.NSK.UI.FactionShopView.tick();`);
    await sleep(350);
    const afterDay = await evalJs(`(()=>{ const c=document.querySelector('[data-shop-card="fe_ore"]'); return {
      cfm: !!document.querySelector('.cfm-box [data-cfmok]'), card: c ? c.textContent : '',
      saved: (()=>{ const s=window.NSK.Core.load(); return { credits:s.res.credits, fe_ore:s.res.fe_ore, counts:(s.factionSupply&&s.factionSupply.counts)||{}, day:s.factionSupply&&s.factionSupply.day }; })(),
      cd: document.querySelector('[data-shop-cd]') ? document.querySelector('[data-shop-cd]').textContent : null,
    }; })()`);
    ok("确认中跨日：界面安全刷新为次日首份（今日已购 0/5 / 2,850），未成交", afterDay.card.includes("今日已购 0/5") && afterDay.card.includes("2,850") && afterDay.saved.credits === 100000 && afterDay.saved.fe_ore === 0 && afterDay.cd === "23:59:59", afterDay.card.slice(0, 160) + " | " + JSON.stringify(afterDay.saved) + " | cd=" + afterDay.cd);
    let oldConfirmClick = "modal-gone";
    if (afterDay.cfm) {
      oldConfirmClick = await evalJs(`(()=>{ document.querySelector('.cfm-box [data-cfmok]').click(); return 'clicked'; })()`);
      await sleep(250);
    }
    const afterOld = await evalJs(readSaved);
    const toastShown = await evalJs(`document.body.textContent.indexOf('报价已更新') >= 0`);
    const afterOldCard = await evalJs(`document.querySelector('[data-shop-card="fe_ore"]').textContent`);
    ok("跨日后旧确认框点击被拒绝（提示报价已更新、不扣款、不计入新日次数）", afterOld.credits === 100000 && afterOld.fe_ore === 0 && afterOldCard.includes("今日已购 0/5") && (oldConfirmClick === "modal-gone" || toastShown === true), { oldConfirmClick, toastShown, afterOld, card: afterOldCard.slice(0, 120) });
  }

  // ============================================================
  // 二、1366×850 截图
  // ============================================================
  console.log("[1366×850 截图]");
  {
    // 共享商品与本次倍率
    await setViewport(1366, 850, false);
    await seed(`
      st.factions.forEach(f => { f.rep = 0; });
      st.factions.find(f => f.id === 'federation').rep = 600;
      st.factions.find(f => f.id === 'mining_guild').rep = 600;
      st.res.credits = 100000; st.res.lp = 100;
      st.factionSupply = { version: 1, day: NSK.Engine.FactionShop.dayOf(Date.now()), counts: { fe_ore: 2 } };
    `, "#factions:shop:federation:supply");
    await evalJs(`document.querySelector('[data-shop-card="fe_ore"]').scrollIntoView({block:'start'}); window.scrollBy(0,-70);`);
    await sleep(200);
    await shot("01_1366_共享商品与倍率.png");

    // 锁定（矿业公会，全部声望 0）
    await seed(`
      st.factions.forEach(f => { f.rep = 0; });
      st.frontierPermit.unlocked = false; st.deepSpacePermit.unlocked = false;
      st.res.credits = 1000000; st.res.lp = 1000;
      st.factionSupply = { version: 1, day: NSK.Engine.FactionShop.dayOf(Date.now()), counts: {} };
    `, "#factions:shop:mining_guild:supply");
    await evalJs(`(()=>{ const c=document.querySelector('.sr-card.sr-g-locked'); if(c) c.scrollIntoView({block:'start'}); window.scrollBy(0,-70); })()`);
    await sleep(200);
    await shot("02_1366_锁定卡.png");

    // 缺钱（友善但两种货币都 0）
    await seed(`
      st.factions.forEach(f => { f.rep = 600; });
      st.frontierPermit.unlocked = false; st.deepSpacePermit.unlocked = false;
      st.res.credits = 0; st.res.lp = 0;
      st.factionSupply = { version: 1, day: NSK.Engine.FactionShop.dayOf(Date.now()), counts: {} };
    `, "#factions:shop:federation:supply");
    await evalJs(`(()=>{ const c=document.querySelector('.sr-card.sr-g-poor'); if(c) c.scrollIntoView({block:'start'}); window.scrollBy(0,-70); })()`);
    await sleep(200);
    await shot("03_1366_缺钱卡.png");

    // 售罄（星币充足 + 三项已满）
    await seed(`
      st.factions.forEach(f => { f.rep = 600; });
      st.res.credits = 1000000; st.res.lp = 1000;
      st.factionSupply = { version: 1, day: NSK.Engine.FactionShop.dayOf(Date.now()), counts: { fe_ore: 5, ni_ore: 5, fuel: 5, fe_alloy: 5 } };
    `, "#factions:shop:federation:supply");
    await evalJs(`(()=>{ const c=document.querySelector('.sr-card.sr-g-soldout'); if(c) c.scrollIntoView({block:'start'}); window.scrollBy(0,-70); })()`);
    await sleep(200);
    await shot("04_1366_售罄卡.png");

    // 切换势力：点击左侧矿业公会
    await seed(`
      st.factions.forEach(f => { f.rep = 600; });
      st.res.credits = 500000; st.res.lp = 500;
    `, "#factions:shop:federation:supply");
    await evalJs(`document.querySelector('[data-act="shopRwStore:mining_guild"]').click()`);
    await sleep(300);
    const hdr = await evalJs(`(()=>{ const e=document.querySelector('.sr-contact-name, .sr-fac-name, .sr-top'); return e?e.textContent:document.body.textContent.slice(0,200); })()`);
    await evalJs(`window.scrollTo(0,0)`);
    await sleep(120);
    await shot("06_1366_切换势力_矿业公会.png");

    // 跨店检索：输入「矿」
    await seed(`
      st.factions.forEach(f => { f.rep = 600; });
      st.factions.find(f => f.id === 'federation').rep = 3800;
      st.factions.find(f => f.id === 'mining_guild').rep = 12600;
      st.frontierPermit.unlocked = true; st.deepSpacePermit.unlocked = true;
      st.res.credits = 200000; st.res.lp = 200;
    `, "#factions:shop:federation:supply");
    await evalJs(`(()=>{ const i=document.querySelector('#sr-search-input'); i.value='矿'; i.dispatchEvent(new Event('input',{bubbles:true})); })()`);
    await sleep(350);
    const srCount = await evalJs(`document.querySelectorAll('.sr-search-card').length`);
    await evalJs(`window.scrollTo(0,0)`);
    await sleep(120);
    await shot("07_1366_跨店检索.png");

    // 母舰直达
    await seed(`
      st.factions.forEach(f => { f.rep = 0; });
      st.res.credits = 100000; st.res.lp = 100;
    `, "#factions:shop:angel:hull");
    await sleep(250);
    await evalJs(`window.scrollTo(0,0)`);
    await shot("08_1366_母舰直达_苍穹.png");
    ok("1366 截图已生成（8 张）", fs.readdirSync(SHOT_DIR).filter(f => f.startsWith("0") && f.includes("1366")).length >= 8, { srCount, hdr: String(hdr).slice(0, 40) });
  }

  // ============================================================
  // 三、390×844 截图 + 手机端无横向溢出
  // ============================================================
  console.log("[390×844 截图]");
  {
    await setViewport(390, 844, true);
    await seed(`
      st.factions.forEach(f => { f.rep = 0; });
      st.factions.find(f => f.id === 'federation').rep = 600;
      st.factions.find(f => f.id === 'mining_guild').rep = 600;
      st.res.credits = 100000; st.res.lp = 100;
      st.factionSupply = { version: 1, day: NSK.Engine.FactionShop.dayOf(Date.now()), counts: { fe_ore: 2 } };
    `, "#factions:shop:federation:supply");
    const mob = await evalJs(`(()=>{ return { vw: window.innerWidth, sw: document.documentElement.scrollWidth, bodyW: document.body.scrollWidth,
      cardCols: getComputedStyle(document.querySelector('.sr-grid')||document.body).gridTemplateColumns }; })()`);
    ok("390 视口无页面级横向溢出（scrollWidth<=innerWidth）", mob.vw === 390 && mob.sw <= 390, mob);
    await evalJs(`document.querySelector('[data-shop-card="fe_ore"]').scrollIntoView({block:'start'}); window.scrollBy(0,-70);`);
    await sleep(200);
    await shot("09_390_共享商品.png");

    // 手机二次确认
    await evalJs(`document.querySelector('[data-shop-card="fe_ore"]').scrollIntoView({block:'center'})`);
    await sleep(120);
    await evalJs(`document.querySelector('[data-act="shopRwBuy:federation|fe_ore|credits"]').click()`);
    await sleep(250);
    await shot("11_390_二次确认.png");
    await evalJs(`(()=>{ const bs=[...document.querySelectorAll('.cfm-box [data-cfmclose]')]; (bs[bs.length-1]||bs[0]).click(); })()`);
    await sleep(200);

    // 手机跨店检索
    await evalJs(`(()=>{ const i=document.querySelector('#sr-search-input'); i.value='矿'; i.dispatchEvent(new Event('input',{bubbles:true})); })()`);
    await sleep(350);
    const mobSearch = await evalJs(`(()=>{ return { vw: window.innerWidth, sw: document.documentElement.scrollWidth, n: document.querySelectorAll('.sr-search-card').length }; })()`);
    await evalJs(`window.scrollTo(0,0)`);
    await sleep(120);
    await shot("12_390_跨店检索.png");
    ok("手机端跨店检索正常且无横向溢出", mobSearch.n > 0 && mobSearch.sw <= 390, mobSearch);

    await evalJs(`(()=>{
      const st=NSK.Core.Persistence.state;
      st.factions.forEach(f=>f.rep=f.id==="federation"?600:0);
      const input=document.querySelector('#sr-search-input');
      input.value='标准钛材';input.dispatchEvent(new Event('input',{bubbles:true}));
    })()`);
    await sleep(350);
    await evalJs(`document.querySelector('[data-act="shopRwOnly"]').click()`);
    await sleep(350);
    ok("跨店筛选保留同商品唯一已解锁店",await evalJs(`document.querySelectorAll('.sr-ss-row').length===1 && !!document.querySelector('[data-act="shopRwJump:federation|fe_alloy"]')`));
    await evalJs(`(()=>{const i=document.querySelector('#sr-search-input');i.value='极星矿';i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await sleep(350);
    ok("全部锁定时不显示空卡并提示取消筛选",await evalJs(`!document.querySelector('.sr-search-card') && document.querySelector('.sr-root').innerText.includes('取消“仅看已解锁”')`));
    await evalJs(`document.querySelector('[data-act="shopRwOnly"]').click()`);
    await sleep(350);
    ok("关闭筛选恢复锁定结果",await evalJs(`!!document.querySelector('[data-act="shopRwJump:mining_guild|px_ore"]')`));

    // 手机锁定卡
    await seed(`
      st.factions.forEach(f => { f.rep = 0; });
      st.res.credits = 1000000; st.res.lp = 1000;
    `, "#factions:shop:mining_guild:supply");
    await evalJs(`(()=>{ const c=document.querySelector('.sr-card.sr-g-locked'); if(c) c.scrollIntoView({block:'start'}); window.scrollBy(0,-70); })()`);
    await sleep(200);
    await shot("10_390_锁定卡.png");

    // 手机母舰直达
    await seed(`
      st.factions.forEach(f => { f.rep = 0; });
      st.res.credits = 100000; st.res.lp = 100;
    `, "#factions:shop:angel:hull");
    await sleep(250);
    await evalJs(`window.scrollTo(0,0)`);
    await shot("13_390_母舰直达.png");
    const hullCard = await evalJs(`document.querySelectorAll('.sr-hull-card').length`);
    ok("390 手机端截图已生成（5 张）", hullCard > 0 && fs.readdirSync(SHOT_DIR).filter(f => f.includes("390")).length >= 5, { hullCard });

    // 最长商品名称无溢出：遍历 10 家补给货架（全解锁/高余额），逐卡检查卡片与标题
    await seed(`
      st.factions.forEach(f => { f.rep = 25200; });
      st.frontierPermit.unlocked = true; st.deepSpacePermit.unlocked = true;
      st.res.credits = 1e9; st.res.lp = 1e9;
    `, "#factions:shop:federation:supply");
    const storeIds = await evalJs(`window.NSK.Data.Supply.stores.map(s => s.id)`);
    const overflow = [];
    let cardSeen = 0;
    for (const sid of storeIds) {
      await evalJs(`(()=>{ const b=document.querySelector('[data-act="shopRwStore:${sid}"]'); if(b) b.click(); })()`);
      await sleep(220);
      const res = await evalJs(`(()=>{ const out=[]; const cards=document.querySelectorAll('.sr-card');
        for (const c of cards) {
          const title=c.querySelector('.sr-card-title b'); const r=c.getBoundingClientRect();
          if (c.scrollWidth > c.clientWidth + 1 || (title && title.scrollWidth > title.clientWidth + 1) || r.right > window.innerWidth + 0.5 || r.left < -0.5)
            out.push({ key:c.getAttribute('data-shop-card'), sw:c.scrollWidth, cw:c.clientWidth, tw:title?title.scrollWidth:0, tcw:title?title.clientWidth:0, right:r.right, left:r.left });
        } return { n: cards.length, out, sw: document.documentElement.scrollWidth }; })()`);
      cardSeen += res.n;
      if (res.out.length) overflow.push({ sid, out: res.out });
      if (res.sw > 390) overflow.push({ sid, pageSW: res.sw });
    }
    const longestName = await evalJs(`(()=>{ const p=window.NSK.Data.Supply.products.reduce((a,b)=> (b.name.length>a.name.length?b:a)); return { key:p.key, name:p.name, len:p.name.length }; })()`);
    ok("390 最长商品名称与 10 家补给货架无横向溢出", overflow.length === 0 && cardSeen >= 56 && longestName.len >= 4, { overflow, cardSeen, longestName });
  }

  cdp.close();
  console.log("\n结果：" + pass + " PASS / " + fail + " FAIL");
  console.log("截图目录：" + SHOT_DIR);
  if (fail) { console.log("失败项：\n - " + fails.join("\n - ")); process.exitCode = 1; }
}

try { await main(); }
catch (e) { console.error("UI 验收脚本异常：", e); process.exitCode = 1; }
finally {
  try { chrome.kill(); } catch (e) {}
  await sleep(300);
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (e) {}
}
