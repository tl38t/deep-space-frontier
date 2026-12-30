// 势力信物与每日专项，使用独立 Chrome 临时档案。
import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GAME_URL = "file:///" + path.join(ROOT, "index.html").replace(/\\/g, "/");
const SHOT_DIR = path.resolve(ROOT, "..", "tmp", "daily09");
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
      if(m.method==="Runtime.exceptionThrown")console.log(m.params.exceptionDetails.exception?.description?.slice(0,300)); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.bad(new Error(JSON.stringify(m.error))) : p.ok(m.result); }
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
      st.story={seen:N.Narrative.Story.scenes().map(x=>x.id),cur:null,flags:{}}; st.rngSeed = 0x5EED1234; st.lastSeen = Date.now();
      for (const f of (st.factions||[])) f.rep = 0;
      const mf = st.factions.find(f=>f.id==='mining_guild'); if (mf) mf.rep = 600;
      st.res.credits = 1000; st.res.lp = 0;
      N.Engine.MiningGuildContract.ensure(st, Date.now());
      (function(st){ ${mutator} })(st);
      localStorage.setItem(N.Core.SAVE_KEY, N.Core.encodeLocalSave(st));
      return true;
    })()`;
    await js(expr);
    const raw=await js('localStorage.getItem(NSK.Core.SAVE_KEY)');
    const {identifier}=await cdp.send("Page.addScriptToEvaluateOnNewDocument",{source:"if(location.protocol==='file:')localStorage.setItem('nsk_save_v9',"+JSON.stringify(raw)+")"});
    await cdp.send("Page.navigate", { url: "about:blank" });
    await sleep(80);
    await cdp.send("Page.navigate", { url: GAME_URL + (hash || "#factions:missions:special") });
    const ready = await waitFor(hash==="#tech" ? `!!document.querySelector(".imp-card")` : `!!document.querySelector(".mgc-card")`);
    await sleep(350); await dismissFloat();
    await cdp.send("Page.removeScriptToEvaluateOnNewDocument",{identifier}); return ready;
  }
  try {
    // ---------- 1366×850：预览 → 长文 → 接取 ----------
    await viewport(1366, 850, false);

    ok("load",await seed('for(const f of st.factions)f.rep=600;'));
    ok("cards",await js("document.querySelectorAll('.mgc-card').length===6"));
    await js('document.querySelector("[data-act^=mgcDaily]").click()');
    await sleep(400);
    ok("accepted",await js('!!window.NSK.Core.load().dailyContracts?.active'));
    ok("quota",await js(`!document.querySelector('[data-act^="mgcDaily:accept"]')`));
    await viewport(390,844,true);
    await sleep(300);
    ok("mobile",await js("document.documentElement.scrollWidth<=window.innerWidth+1"));
    await js(`document.querySelector('[data-do="close"]')?.click(); document.querySelector('.mgc-card').scrollIntoView()`);
    await sleep(300);
    await shot(shotName("mobile.png"));
    await seed(`const d=N.Engine.ContractQuota.inspect(st,"special").day;const key="settlers."+d+".moons";
       N.Engine.ContractQuota.take(st,"special",Date.now(),key,d);
       st.dailyContracts={tokens:{},history:[],used:{settlers:["moons"]},active:{fid:"settlers",key,story:"moons",count:{ore:5000,smelt:2},parts:{},matches:{}}};`);
    await js(`document.querySelector('[data-act^="mgcDaily:claim"]').click()`);
    await sleep(250);
    ok("claim",await js("NSK.Core.load().dailyContracts.tokens.settlers && NSK.Core.load().res.credits===46000"));
    await seed('st.miningGuildContract.mementos.gordon_whiskey=true;', '#tech');
    ok("tokens",await js('document.body.innerText.includes("势力信物") && document.body.innerText.includes("戈登珍藏的威士忌")'));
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
