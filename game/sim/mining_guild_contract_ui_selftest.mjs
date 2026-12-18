// 第五轮 · 矿业公会专项委托 · 真实浏览器操作验收（headless Chrome + CDP）
// 运行：node sim/mining_guild_contract_ui_selftest.mjs
// 复用 faction_shop_ui_selftest.mjs 的 CDP 通道；独立临时 user-data-dir，不碰真实存档。
// 输出：只打印汇总与首个失败；截图落在 DS-势力委托/05-验收截图。
import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GAME_URL = "file:///" + path.join(ROOT, "index.html").replace(/\\/g, "/");
const SHOT_DIR = path.resolve(ROOT, "..", "DS-势力委托", "05-验收截图");
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9352;
const PROFILE = path.join(os.tmpdir(), "nsk_mgc_ui_" + Date.now());
const sleep = ms => new Promise(r => setTimeout(r, ms));

let pass = 0; const fails = [];
function ok(name, cond, extra) { if (cond) pass++; else fails.push({ name, extra }); }
function shotName(name) { return path.join(SHOT_DIR, name); }

fs.mkdirSync(SHOT_DIR, { recursive: true });
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars",
  "--no-sandbox", "--disable-crash-reporter", "--disable-features=Crashpad",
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
  await cdp.send("Page.navigate", { url: GAME_URL });

  async function js(expression) {
    const res = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) throw new Error(String(res.exceptionDetails.exception && res.exceptionDetails.exception.description || res.exceptionDetails.text));
    return res.result ? res.result.value : undefined;
  }
  async function waitFor(expr, timeout = 10000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) { try { if (await js(expr)) return true; } catch (e) {} await sleep(120); }
    return false;
  }
  await waitFor(`!!(window.NSK && window.NSK.Engine && window.NSK.Engine.MiningGuildContract)`);
  async function viewport(w, h, mobile) {
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: !!mobile });
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: !!mobile, maxTouchPoints: 5 });
  }
  async function shot(file) {
    await js(`(()=>{['nsk-toast','nsk-quest-float'].forEach(id=>{const e=document.getElementById(id);if(e)e.style.display='none';});return true;})()`);
    const s = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
    fs.writeFileSync(file, Buffer.from(s.data, "base64"));
  }
  async function dismissFloat() {
    await sleep(200);
    await js(`(()=>{ const b=document.querySelector('#nsk-quest-float .qx-x'); if(b){b.click();return true;} return false; })()`);
  }
  async function seed(mutator, hash) {
    const expr = `(() => {
      const N = window.NSK, st = N.Engine.State.defaultState(Date.now(), N.Data);
      for (const m of (st.members||[])) { m.destroyed=false; m.assignment=null; m.status='idle'; m.passion={}; }
      st.rngSeed = 0x5EED1234; st.lastSeen = Date.now();
      for (const f of (st.factions||[])) f.rep = 0;
      const mf = st.factions.find(f=>f.id==='mining_guild'); if (mf) mf.rep = 600;
      st.res.credits = 1000; st.res.lp = 0;
      N.Engine.MiningGuildContract.ensure(st, Date.now());
      (function(st){ ${mutator} })(st);
      localStorage.setItem(N.Core.SAVE_KEY, N.Core.encodeLocalSave(st));
      return true;
    })()`;
    await js(expr);
    await cdp.send("Page.navigate", { url: "about:blank" });
    await sleep(80);
    await cdp.send("Page.navigate", { url: GAME_URL + (hash || "#factions:missions:special") });
    const ready = await waitFor(`!!document.querySelector('.mgc-card')`);
    await sleep(350); await dismissFloat();
    return ready;
  }
  const saved = `(() => { const s = window.NSK.Core.load(); if(!s) return null; return {
    credits: s.res.credits, lp: s.res.lp, rep: (s.factions.find(f=>f.id==='mining_guild')||{}).rep,
    story: s.miningGuildContract && (s.miningGuildContract.active ? s.miningGuildContract.active.storyId : s.miningGuildContract.pendingStoryId),
    progress: s.miningGuildContract && s.miningGuildContract.active ? s.miningGuildContract.active.progress : null,
    status: s.miningGuildContract && s.miningGuildContract.active ? s.miningGuildContract.active.status : null,
    mementos: s.miningGuildContract ? Object.keys(s.miningGuildContract.mementos||{}) : []
  }; })()`;
  const storyTitle = `(() => { const e=document.querySelector('.mgc-story b'); return e?e.textContent:null; })()`;
  const overflow = `(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))()`;

  try {
    // ---------- 1366×850：预览 → 长文 → 接取 ----------
    await viewport(1366, 850, false);
    const ready = await seed(`
      const c = st.miningGuildContract;
      c.pendingStoryId='furnace'; c.pendingDay=window.NSK.Engine.MiningGuildContract.dayOf(Date.now()); c.used=['furnace']; c.seen=[];
      st.lastSeen = Date.now() - 3600000;
      const nd = st.starMap.nodes.find(n=>(n.bodies||[]).some(b=>Object.keys(b.abundance||{}).some(k=>window.NSK.Data.Resources.ORE[k])));
      if (nd) { const body=nd.bodies.find(b=>Object.keys(b.abundance||{}).some(k=>window.NSK.Data.Resources.ORE[k]));
        const ore=Object.keys(body.abundance).find(k=>window.NSK.Data.Resources.ORE[k]); const m=st.members[0];
        m.assignment={type:'mine',nodeId:nd.id,bodyId:body.id,oreId:ore,startedAt:Date.now()-3600000,eventRoll:0}; m.status='dispatched'; }
    `);
    ok("桌面:直达专项页渲染矿业公会卡", ready === true);
    ok("桌面:未横溢 1366", await js(`(()=>{const o=${overflow};return o.sw<=o.iw+1;})()`), await js(overflow));
    await shot(shotName("05-1366-预览卡.png"));
    await js(`document.querySelector('[data-act="mgcOpen:1"]').click()`);
    await sleep(200);
    const modalState = await js(`(() => { const b=document.querySelector('.mgc-letter-body'); return b ? {text:b.textContent, sh:b.scrollHeight, ch:b.clientHeight} : null; })()`);
    ok("长文:首次完整展示且通讯窗可滚动", !!modalState && modalState.text.includes("八万六千星币") && modalState.sh > modalState.ch + 10, modalState && { sh: modalState.sh, ch: modalState.ch });
    await shot(shotName("05-1366-长文通讯.png"));
    await js(`document.querySelector('[data-act="mgcClose:1"]').click()`);
    await sleep(150);
    await js(`document.querySelector('[data-act="mgcOpen:1"]').click()`);
    await sleep(150);
    const repeat = await js(`(() => { const b=document.querySelector('.mgc-letter-body'); return b ? {text:b.textContent, hasExpand:!!document.querySelector('[data-act="mgcExpand:1"]')} : null; })()`);
    ok("重复:只有简报且可展开原文", !!repeat && repeat.hasExpand && !repeat.text.includes("八万六千星币"), repeat);
    await js(`document.querySelector('[data-act="mgcExpand:1"]').click()`);
    await sleep(150);
    ok("重复:展开后恢复全文", await js(`(()=>{const b=document.querySelector('.mgc-letter-body');return !!b && b.textContent.includes('八万六千星币');})()`));
    await js(`document.querySelector('[data-act="mgcSkip:1"]').click()`);
    await sleep(150);

    const t0 = await js(storyTitle);
    await js(`document.querySelector('[data-act="factionView:factions"]').click()`);
    await sleep(150);
    ok("切页:切到势力档案不显示专项卡", await js(`!document.querySelector('.mgc-card')`));
    await js(`document.querySelector('[data-act="factionView:missions"]').click()`);
    await sleep(200);
    ok("切页:返回任务终端仍在专项分段且故事不变", await js(`!!document.querySelector('.mgc-card')`) && await js(storyTitle) === t0);

    await js(`document.querySelector('[data-act^="mgcAccept:"]').click()`);
    await sleep(300);
    const s1 = await js(saved);
    ok("接取:先结算到点击时刻，接取前产量不回灌", s1 && s1.status === "accepted" && (!s1.progress || s1.progress < 1), s1);
    ok("接取:故事 ID 落档稳定", s1 && s1.story === "furnace", s1);
    await shot(shotName("05-1366-已接取.png"));

    await cdp.send("Page.navigate", { url: "about:blank" }); await sleep(80);
    await cdp.send("Page.navigate", { url: GAME_URL + "#factions:missions:special" });
    await waitFor(`!!document.querySelector('.mgc-card')`); await sleep(300); await dismissFloat();
    ok("重载:在途单与故事 ID 保持", await js(`(()=>{const s=${saved};return s&&s.status==='accepted'&&s.story==='furnace';})()`), await js(saved));

    // ---------- 放弃二次确认（独立夹具）----------
    await seed(`
      const c=st.miningGuildContract, d=window.NSK.Engine.MiningGuildContract.dayOf(Date.now());
      c.pendingStoryId=null; c.pendingDay=d; c.day=d; c.used=['silent_vein'];
      c.active={id:'mgc:abandon',storyId:'silent_vein',acceptedDay:d,progress:321,status:'accepted'};
    `);
    await js(`document.querySelector('[data-act^="mgcAbandon:"]').click()`);
    await sleep(180);
    ok("放弃:弹二次确认", await js(`!!document.querySelector('.cfm-box')`));
    await js(`document.querySelector('[data-cfmok]').click()`);
    await sleep(250);
    const sab = await js(saved);
    ok("放弃:进度清零且当日不再出单", sab && sab.status === null && await js(`!!document.querySelector('.mgc-spent')`), sab);

    // ---------- 领取 / 回看 / 纪念物 ----------
    await seed(`
      const c=st.miningGuildContract, d=window.NSK.Engine.MiningGuildContract.dayOf(Date.now());
      c.pendingStoryId=null; c.pendingDay=d; c.day=d; c.used=['uneven_bet']; c.seen=['uneven_bet'];
      c.active={id:'mgc:claim',storyId:'uneven_bet',acceptedDay:d,progress:19999,status:'accepted'};
      const nd=st.starMap.nodes.find(n=>(n.bodies||[]).some(b=>Object.keys(b.abundance||{}).some(k=>window.NSK.Data.Resources.ORE[k])));
      if (nd) { const body=nd.bodies.find(b=>Object.keys(b.abundance||{}).some(k=>window.NSK.Data.Resources.ORE[k]));
        const ore=Object.keys(body.abundance).find(k=>window.NSK.Data.Resources.ORE[k]);
        body.abundance[ore]=1e9; const m=st.members[0]; m.skills.mining=1e9;
        m.assignment={type:'mine',nodeId:nd.id,bodyId:body.id,oreId:ore,startedAt:Date.now(),eventRoll:0}; m.status='dispatched'; }
    `);
    await waitFor(`!!document.querySelector('[data-act^="mgcClaim:"]:not([disabled])')`, 10000);
    ok("领取:真实采矿把进度推到待领取", await js(`document.body.textContent.includes('待领取')`));
    await shot(shotName("05-1366-待领取.png"));
    ok("存档失败:写入抛错后仍可领取且未发纪念物", await js(`(()=>{
      const original=Storage.prototype.setItem;let blocked=false;
      try {
        Storage.prototype.setItem=function(){blocked=true;throw new Error("test storage full")};
        document.querySelector('[data-act^="mgcClaim:"]').click();
        return blocked && !!document.querySelector('[data-act^="mgcClaim:"]') && !document.querySelector('.mgc-memento');
      } finally {Storage.prototype.setItem=original}
    })()`));
    await js(`document.querySelector('[data-act^="mgcClaim:"]').click()`);
    await sleep(350);
    const s2 = await js(saved);
    ok("领取:星币/LP/声望精确入账", s2 && s2.credits === 46000 && s2.lp === 12 && s2.rep === 780, s2);
    ok("纪念物:首次完成赌局篇入独立收藏", s2 && s2.mementos.length === 1 && await js(`document.body.textContent.includes('戈登珍藏的威士忌')`), s2);
    await shot(shotName("05-1366-领取与纪念物.png"));
    await js(`document.querySelector('[data-act="mgcOpen:uneven_bet:done"]').click()`);
    await sleep(200);
    ok("回看:完成后通讯记录可读", await js(`(()=>{const b=document.querySelector('.mgc-letter-body');return !!b&&b.textContent.includes('地球威士忌');})()`));
    await shot(shotName("05-1366-完成通讯回看.png"));
    await js(`document.querySelector('[data-act="mgcClose:1"]').click()`);

    // ---------- 390×844 手机端 ----------
    await viewport(390, 844, true);
    await seed(`
      const c=st.miningGuildContract, d=window.NSK.Engine.MiningGuildContract.dayOf(Date.now());
      c.pendingStoryId='old_wrench'; c.pendingDay=d; c.day=d; c.used=['old_wrench']; c.seen=[];
    `);
    ok("手机:390 宽不横溢", await js(`(()=>{const o=${overflow};return o.sw<=o.iw+1;})()`), await js(overflow));
    await shot(shotName("05-390-预览卡.png"));
    await js(`document.querySelector('[data-act="mgcOpen:1"]').click()`);
    await sleep(200);
    ok("手机:长文窗可滚动且不横溢", await js(`(()=>{const b=document.querySelector('.mgc-letter-body');const o=${overflow};return !!b&&b.scrollHeight>b.clientHeight+10&&o.sw<=o.iw+1;})()`));
    await shot(shotName("05-390-长文通讯.png"));
    await js(`document.querySelector('[data-act="mgcClose:1"]').click()`);
    await js(`document.querySelector('[data-act^="mgcAccept:"]').click()`);
    await sleep(250);
    ok("手机:接取按钮真实点击生效", await js(`(()=>{const s=${saved};return s&&s.status==='accepted';})()`));
    await shot(shotName("05-390-已接取.png"));
  } catch (err) {
    fails.push({ name: "运行时异常", extra: (err && err.stack) || String(err) });
  }
  cdp.close();
  chrome.kill();
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (e) {}
  console.log("UI " + pass + "/" + (pass + fails.length) + " PASS · FAIL " + fails.length);
  if (fails.length) console.log("FIRST_FAIL " + fails[0].name + " :: " + JSON.stringify(fails[0].extra));
  process.exitCode = fails.length ? 1 : 0;
}

main().catch(err => {
  chrome.kill();
  console.log("UI 0/1 PASS · FAIL 1");
  console.log("FIRST_FAIL 启动失败 :: " + String(err && err.stack || err));
  process.exitCode = 1;
});
