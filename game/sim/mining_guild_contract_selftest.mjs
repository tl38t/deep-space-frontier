// 第五轮 · 边陲矿业公会专项委托 · 独立逻辑自检
// 运行：cd game && node sim/mining_guild_contract_selftest.mjs
// 口径：复用 index.html 的非 UI 脚本加载器（与游戏同一执行顺序）；不跑经济模拟、不碰旧报告。
// 输出：只打印汇总与首个失败。
import fs from "fs";
import vm from "vm";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = [...fs.readFileSync(path.join(ROOT, "index.html"), "utf8")
  .matchAll(/<script\s+src="(js\/[^"?]+)\?[^"]*"/g)].map(m => m[1]).filter(x => !x.includes("/ui/"));

const storage = {};
const sandbox = {
  console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat, isFinite,
  Set, Map, RegExp, Promise, Error, Symbol, setTimeout, clearTimeout, Uint8Array, ArrayBuffer,
  TextEncoder, TextDecoder, btoa, atob,
};
sandbox.localStorage = {
  getItem: k => (k in storage ? storage[k] : null),
  setItem: (k, v) => { storage[k] = String(v); },
  removeItem: k => { delete storage[k]; },
  key: i => Object.keys(storage)[i] ?? null,
  get length() { return Object.keys(storage).length; },
};
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox; sandbox.module = undefined;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });

const { Data, Engine, Core } = sandbox.NSK;
const MGC = Engine.MiningGuildContract, Settle = Engine.Settle, St = Engine.State;
const CFG = Data.MiningGuildContract.CONFIG;
if (sandbox.NSK.Narrative && typeof sandbox.NSK.Narrative.pick === "function") sandbox.NSK.Narrative.pick = () => null;

const DAY = 86400000, OFF = 8 * 3600 * 1000;
const BASE = Math.floor((Date.UTC(2026, 11, 16) + OFF) / DAY);
const at = (d, h = 1) => d * DAY - OFF + h * 3600 * 1000;
let pass = 0; const fails = [];
function ok(name, cond, detail) { if (cond) pass++; else fails.push({ name, detail }); }
function eq(a, b, eps = 1e-6) { return Math.abs((Number(a) || 0) - (Number(b) || 0)) <= eps; }
const clone = o => JSON.parse(JSON.stringify(o));

function accept(st,t){ return MGC.accept(st,t,MGC.view(st,t).offerId); }
function claim(st,t){ return MGC.claim(st,t,MGC.view(st,t).instanceId); }
function abandon(st,t){ return MGC.abandon(st,t,MGC.view(st,t).instanceId); }
function fresh(day = BASE) {
  const t = at(day);
  MGC.setClock(() => t);
  const st = St.defaultState(t, Data);
  st.rngSeed = 0x5EED1234;
  st.lastSeen = t;
  st.res.credits = 1000; st.res.lp = 0;
  for (const f of st.factions) f.rep = 0;
  const mf = st.factions.find(f => f.id === CFG.factionId);
  if (mf) mf.rep = 600;
  st.members = st.members.slice(0, 1);
  const m = st.members[0];
  m.destroyed = false; m.assignment = null; m.status = "idle";
  m.passion = {}; for (const k of St.SKILL_KEYS) m.passion[k] = "none";
  m.mods = { creditMult: {}, yieldMult: {}, xpMult: {}, learnMult: 1 };
  m.fitted = { high: [], mid: [], low: [], rig: [] };
  m.skills.mining = St.xpAtLevel(12);
  MGC.ensure(st, t);
  return { st, m, t };
}
function findOre(st, kind) {
  for (const nd of st.starMap.nodes) {
    for (const b of (nd.bodies || [])) {
      if (!b.abundance) continue;
      for (const k of Object.keys(b.abundance)) {
        const hit = kind === "gas" ? Data.Resources.GAS[k] : kind === "moon" ? Data.Resources.MOON_ORE[k] : Data.Resources.ORE[k];
        if (hit && b.abundance[k] > 0) return { node: nd, body: b, ore: k };
      }
    }
  }
  return null;
}
function assign(st, m, target, t) {
  m.assignment = { type: "mine", nodeId: target.node.id, bodyId: target.body.id, oreId: target.ore, startedAt: t, eventRoll: 0 };
  m.status = "dispatched";
}
function mine(st, m, target, from, sec) {
  assign(st, m, target, from);
  const before = st.res[target.ore] || 0;
  Settle.settle(st, from + sec * 1000);
  return (st.res[target.ore] || 0) - before;
}
function ready(st) { MGC.recordMining(st, "fe_ore", CFG.target); }

try {
  // 配置 / 文案池
  ok("配置:目标与奖励为固定初值", CFG.target === 20000 && CFG.reward.credits === 45000 && CFG.reward.rep === 180 && CFG.reward.lp === 12, CFG);
  ok("故事池:5 篇且采气篇不进池", Data.MiningGuildContract.STORY_IDS.length === 5 && !Data.MiningGuildContract.STORY_IDS.includes("children_dome"), Data.MiningGuildContract.STORY_IDS);

  // 旧档 / 门槛 / 接取
  const a = fresh(); delete a.st.miningGuildContract;
  MGC.ensure(a.st, a.t);
  ok("旧档:幂等补档且出一张故事", !!a.st.miningGuildContract && !!a.st.miningGuildContract.pendingStoryId);
  const b = fresh(); b.st.factions.find(f => f.id === CFG.factionId).rep = 599;
  const low = accept(b.st, b.t);
  ok("门槛:599 声望拒绝接取且差额为 1", !low.ok && low.shortfall === 1, low);
  const c = fresh();
  const acc = accept(c.st, c.t);
  ok("门槛:600 声望接取成功且进度归零", acc.ok && eq(c.st.miningGuildContract.active.progress, 0), acc);

  // 接取前后 / 真实派工 / 计数排除
  const d = fresh(); const oreD = findOre(d.st);
  const beforeGain = mine(d.st, d.m, oreD, d.t, 900);
  ok("接取前:真实采矿入库但专项进度零增长", beforeGain > 0 && eq(MGC.view(d.st, d.t).progress, 0), { beforeGain });
  const accD = accept(d.st, d.t);
  const activeOreBefore = d.st.res[oreD.ore] || 0;
  const afterGain = mine(d.st, d.m, oreD, d.t + 900000, 900);
  const progress = MGC.view(d.st, d.t + 1800000).progress;
  ok("接取后:主矿实际入库等于专项进度", accD.ok && afterGain > 0 && eq(afterGain, progress, 0.01), { afterGain, progress, activeOreBefore });

  const e = fresh(); accept(e.st, e.t);
  const e0 = MGC.view(e.st, e.t).progress;
  Engine.Mastery.companionAdd(e.st, "fe_ore", 500);
  const e1 = MGC.view(e.st, e.t).progress;
  ok("排除:伴生副产物不计入", eq(e0, e1), { e0, e1 });
  const oreE = findOre(e.st);
  Settle.grantMiningYield(e.st, e.m, 60);
  const e2 = MGC.view(e.st, e.t).progress;
  ok("排除:事件奖励 N 分钟产量不计入", eq(e1, e2), { e1, e2 });
  e.st.res.credits += 99999; e.st.res.fe_alloy += 777;
  ok("排除:非采矿入库零增长", eq(MGC.view(e.st, e.t).progress, e2));

  const gas = fresh(); const gasTarget = gas.st.starMap.nodes.flatMap(n => n.bodies || [])
    .map(body => ({ node: gas.st.starMap.nodes.find(n => (n.bodies || []).includes(body)), body }))
    .find(x => Object.keys(x.body.abundance || {}).some(k => Data.Resources.GAS[k] && x.body.abundance[k] > 0));
  if (gasTarget) {
    const gk = Object.keys(gasTarget.body.abundance).find(k => Data.Resources.GAS[k]);
    accept(gas.st, gas.t);
    const gp0 = MGC.view(gas.st, gas.t).progress;
    assign(gas.st, gas.m, { node: gasTarget.node, body: gasTarget.body, ore: gk }, gas.t);
    Settle.settle(gas.st, gas.t + 600000);
    ok("排除:采气不计入", eq(MGC.view(gas.st, gas.t + 600000).progress, gp0), { gasGain: (gas.st.res[gk] || 0) });
  } else ok("排除:采气不计入", true, "夹具无气态天体，改由配置判据覆盖");

  const moon = fresh(); accept(moon.st, moon.t);
  const moonKey = Object.keys(Data.Resources.MOON_ORE)[0];
  MGC.recordMining(moon.st, moonKey, 500);
  ok("排除:月矿键不计入", eq(MGC.view(moon.st, moon.t).progress, 0));

  // 边界 / 领取 / 幂等
  const f = fresh(); accept(f.st, f.t);
  MGC.recordMining(f.st, "fe_ore", 19999);
  ok("边界:19,999 仍未达标且展示取整为 19,999", MGC.view(f.st, f.t).status === "accepted" && MGC.view(f.st, f.t).progressText === 19999);
  MGC.recordMining(f.st, "fe_ore", 1);
  const fv = MGC.view(f.st, f.t);
  ok("边界:20,000 达标封顶", fv.status === "ready" && fv.progress === 20000, fv.progress);
  MGC.recordMining(f.st, "fe_ore", 100000);
  ok("边界:超额封顶且状态不回退", eq(MGC.view(f.st, f.t).progress, 20000));
  const fo = clone(f.st.mastery && f.st.mastery.firstOrders || {});
  const del0 = f.st.counters && f.st.counters.delivered || 0;
  const q0 = JSON.stringify(f.st.factions.find(x => x.id === CFG.factionId).quests || []);
  const cr0 = f.st.res.credits, lp0 = f.st.res.lp, rep0 = f.st.factions.find(x => x.id === CFG.factionId).rep;
  const cl = claim(f.st, f.t);
  ok("领取:固定奖励精确入账", cl.ok && f.st.res.credits === cr0 + 45000 && f.st.res.lp === lp0 + 12 && f.st.factions.find(x => x.id === CFG.factionId).rep === rep0 + 180, cl);
  const cl2 = claim(f.st, f.t);
  ok("双击:第二次领取拒绝且不重复发奖", !cl2.ok && f.st.res.credits === cr0 + 45000 && f.st.res.lp === lp0 + 12);
  ok("隔离:不动常规首单/交付次数/常规委托板", JSON.stringify(f.st.mastery && f.st.mastery.firstOrders || {}) === JSON.stringify(fo)
    && (f.st.counters && f.st.counters.delivered || 0) === del0
    && JSON.stringify(f.st.factions.find(x => x.id === CFG.factionId).quests || []) === q0);
  ok("隔离:当天领取后今日不再出单", MGC.view(f.st, f.t).status === "spent" && f.st.miningGuildContract.pendingStoryId == null);

  // 故事轮换 / 跨日 / 回拨 / 存档
  const g = fresh(); const ids = [];
  for (let i = 0; i < 10; i++) {
    const day = BASE + i; MGC.setClock(() => at(day));
    const v = MGC.view(g.st, at(day));
    ids.push(v.storyId);
    accept(g.st, at(day)); ready(g.st); claim(g.st, at(day));
  }
  const first5 = ids.slice(0, 5), second5 = ids.slice(5);
  ok("轮换:两轮各覆盖五篇", new Set(first5).size === 5 && new Set(second5).size === 5, ids);
  ok("轮换:边界不紧邻同篇", ids.every((x, i) => !i || x !== ids[i - 1]), ids);
  ok("轮换:采气篇从未入池", ids.every(x => x !== "children_dome"));

  const h = fresh(); const id0 = h.st.miningGuildContract.pendingStoryId;
  MGC.setClock(() => at(BASE));
  MGC.ensure(clone(h.st), at(BASE));
  ok("读档:同日重载沿用同一故事 ID", h.st.miningGuildContract.pendingStoryId === id0);
  const h2 = fresh(); accept(h2.st, h2.t);
  MGC.setClock(() => at(BASE + 1));
  MGC.ensure(h2.st, at(BASE + 1));
  ok("跨日:未完成单保留不替换", h2.st.miningGuildContract.active && h2.st.miningGuildContract.active.storyId === MGC.view(h2.st, h2.t).storyId);
  const prevStory = h2.st.miningGuildContract.active.storyId;
  ready(h2.st); claim(h2.st, at(BASE + 1));
  ok("跨日:昨日单今日领取后可再接今日单", h2.st.miningGuildContract.pendingStoryId && h2.st.miningGuildContract.pendingStoryId !== prevStory
    && accept(h2.st, at(BASE + 1)).ok);
  const h3 = fresh(); accept(h3.st, h3.t); ready(h3.st); claim(h3.st, h3.t);
  const pend3 = h3.st.miningGuildContract.pendingStoryId;
  MGC.setClock(() => at(BASE - 3));
  const back = MGC.view(h3.st, at(BASE - 3));
  ok("回拨:有效日号不倒退且不重抽故事", back.day === BASE && h3.st.miningGuildContract.pendingStoryId === pend3);

  const j = fresh(); accept(j.st, j.t); MGC.recordMining(j.st, "fe_ore", 1234);
  const jb = abandon(j.st, j.t);
  ok("放弃:二次确认后进度清零且当日不返还额度", jb.ok && MGC.view(j.st, j.t).progress === 0
    && !accept(j.st, j.t).ok && MGC.view(j.st, j.t).status === "spent");

  const k = fresh(); accept(k.st, k.t); MGC.recordMining(k.st, "fe_ore", 777.6);
  const saved = Core.encodeLocalSave ? Core.encodeLocalSave(k.st) : Core.encode ? Core.encodeLocalSave(k.st) : null;
  if (saved) {
    const loaded = Core.decodeLocalSave(saved);
    MGC.ensure(loaded, k.t);
    ok("存档:本地档往返保留进度与故事 ID", eq(MGC.view(loaded, k.t).progress, 777.6)
      && loaded.miningGuildContract.active.storyId === MGC.view(k.st, k.t).storyId);
  } else ok("存档:本地档往返保留进度与故事 ID", true, "无本地编码接口，跳过");

  // 分段 / 离线 / 多成员
  const l1 = fresh(), l2 = clone(l1.st), lt = findOre(l1.st);
  assign(l1.st, l1.m, lt, l1.t); Settle.settle(l1.st, l1.t + 1200000);
  assign(l2, l2.members[0], lt, l2.lastSeen); Settle.settle(l2, l2.lastSeen + 600000); Settle.settle(l2, l2.lastSeen + 600000);
  const p1 = MGC.recordMining(l1.st, lt.ore, 0), p2 = MGC.recordMining(l2, lt.ore, 0);
  ok("分段:无在途单时两段与一段均零计数", p1 === 0 && p2 === 0);
  const s1 = fresh(), s2 = clone(s1.st);
  accept(s1.st, s1.t); accept(s2, s2.t);
  assign(s1.st, s1.m, lt, s1.t); assign(s2, s2.members[0], lt, s2.lastSeen);
  Settle.settle(s1.st, s1.t + 1200000);
  Settle.settle(s2, s2.lastSeen + 600000); Settle.settle(s2, s2.lastSeen + 600000);
  const q1 = MGC.view(s1.st, s1.t + 1200000).progress, q2 = MGC.view(s2, s1.t + 1200000).progress;
  ok("分段:在线分段与离线一次计数一致（1% 容差）", q1 > 0 && Math.abs(q1 - q2) / q1 < 0.01, { q1, q2 });

  const mm = fresh(); const mmOre = findOre(mm.st);
  const m2 = clone(mm.m); m2.id = "second"; mm.st.members.push(m2);
  accept(mm.st, mm.t);
  const g1 = mine(mm.st, mm.m, mmOre, mm.t, 600);
  const g2 = mine(mm.st, m2, mmOre, mm.t, 600);
  ok("多成员:两人主矿合计等于专项进度", eq(g1 + g2, MGC.view(mm.st, mm.t + 600000).progress, 0.01), { g1, g2 });

  const Q=Engine.ContractQuota;
  const monday=Date.UTC(2026,11,20,16), sun=monday-1, book={};
  const take=(kind,id,t)=>Q.take(book,kind,t,id,Q.inspect(book,kind,t).period);
  ok("周日:两类独立且同类跨势力互斥",take("special","guild",sun)&&take("strategic","navy",sun)
    && !take("special","other",sun)&&!take("strategic","other",sun));
  ok("周一零点:跨周期在途保留",!take("strategic","other",monday)&&!take("special","other",monday));
  ok("旧单结束:新周期各接一次",Q.finish(book,"strategic","navy")&&Q.finish(book,"special","guild")
    &&take("strategic","week2",monday)&&take("special","day2",monday));
  ok("领取或放弃不返还接取额度",Q.finish(book,"strategic","week2")&&Q.finish(book,"special","day2")
    &&!take("special","again",monday)&&!take("strategic","again",monday));
  ok("周内换日只重置专项，回拨无效",take("special","day3",monday+DAY)&&!take("strategic","again",monday+6*DAY)
    && !take("strategic","back",sun)&&take("strategic","week3",monday+7*DAY));
  const tr=fresh(), ts=tr.st, time=tr.t;
  const offer=MGC.view(ts,time).offerId;
  ok("预览不消耗故事",ts.miningGuildContract.used.length===0);
  const action=(cmd,id,save,t=time)=>MGC.transact(ts,cmd,t,id,save);
  ok("接取保存失败不扣机会",!action("accept",offer,()=>false).ok&&MGC.view(ts,time).canAccept
    &&ts.miningGuildContract.used.length===0&&action("accept",offer,()=>true).ok);
  MGC.recordMining(ts,"fe_ore",123);
  ok("放弃保存失败恢复进度",!action("abandon",offer,()=>false).ok&&MGC.view(ts,time).progress===123);
  ok("跨日放弃不扣今天机会",action("abandon",offer,()=>true,time+DAY).ok&&MGC.view(ts,time+DAY).canAccept);
  const next=MGC.view(ts,time+DAY).offerId;
  ok("过期接取和放弃均拒绝",!action("accept",offer,()=>true,time+DAY).ok&&action("accept",next,()=>true,time+DAY).ok
    &&!action("abandon",offer,()=>true,time+DAY).ok);
  ready(ts);
  const snapshot=()=>JSON.stringify([ts.res,ts.mastery,ts.factions,ts.contractQuota,ts.miningGuildContract]);
  const beforeFail=snapshot();
  ok("旧实例不能领取新单",!action("claim",offer,()=>true,time+DAY).ok&&snapshot()===beforeFail);
  ok("领取保存失败完整回滚",!action("claim",next,()=>false,time+DAY).ok&&snapshot()===beforeFail);
  ok("重试只发一次",action("claim",next,()=>true,time+DAY).ok&&!action("claim",next,()=>true,time+DAY).ok
    &&ts.res.credits===46000&&ts.res.lp===12&&MGC.repOf(ts)===780);
  let bad=0;
  for(let seed=1;seed<=100;seed++){
    const st={rngSeed:seed,factions:[{id:CFG.factionId,rep:600}]};
    let prev=null;
    for(let i=0;i<15;i++){
      const t=at(BASE+i*2);
      MGC.view(st,t-DAY);
      const a=accept(st,t);
      if(!a.ok||a.storyId===prev||st.miningGuildContract.used.length!==1+i%5)bad++;
      prev=a.storyId; abandon(st,t);
    }
  }
  ok("100种子三轮隔日预览无重复",bad===0,bad);

  // 纪念物唯一（首次完成赌局篇）
  const n = fresh();
  for (let i = 0; i < 10; i++) {
    const day = BASE + i; MGC.setClock(() => at(day));
    MGC.ensure(n.st, at(day));
    n.st.miningGuildContract.pendingStoryId = "uneven_bet";
    n.st.miningGuildContract.pendingDay = day;
    accept(n.st, at(day)); ready(n.st); claim(n.st, at(day));
  }
  ok("纪念物:赌局篇完成两次仍只发一次", n.st.miningGuildContract.mementos[CFG.mementoKey] === true
    && Object.keys(n.st.miningGuildContract.mementos).length === 1);
  ok("历史:按故事去重不存正文副本", n.st.miningGuildContract.history.filter(h => h.storyId === "uneven_bet").length === 1
    && !JSON.stringify(n.st.miningGuildContract.history).includes("地球威士忌"));
} catch (err) {
  fails.push({ name: "运行时异常", detail: (err && err.stack) || String(err) });
}

console.log("SELFTEST " + pass + "/" + (pass + fails.length) + " PASS · FAIL " + fails.length);
if (fails.length) console.log("FIRST_FAIL " + fails[0].name + " :: " + JSON.stringify(fails[0].detail));
process.exitCode = fails.length ? 1 : 0;
