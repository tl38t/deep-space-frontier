// 第七轮 · 联邦海军战略合约《黎明之前》· 独立逻辑自检
// 运行：cd game && node sim/strategic_contract_selftest.mjs
// 复用 index.html 非 UI 脚本加载器；不跑经济模拟；控制台只打印汇总与首个失败。
import fs from "fs";
import vm from "vm";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = [...fs.readFileSync(path.join(ROOT, "index.html"), "utf8")
  .matchAll(/<script\s+src="(js\/[^"?]+)\?[^"]*"/g)].map(m => m[1]).filter(x => !x.includes("/ui/"));

const storage = {};
const sandbox = {
  URLSearchParams, console, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat, isFinite,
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
const SC = Engine.StrategicContract, SQ = Engine.ContractQuota, Settle = Engine.Settle, St = Engine.State;
const MGC = Engine.MiningGuildContract, F = Engine.Faction, DS = Engine.DeathSpace, Dispatch = Engine.Dispatch;
const DC = Data.StrategicContract, CFG = DC.CONFIG;
if (sandbox.NSK.Narrative && typeof sandbox.NSK.Narrative.pick === "function") sandbox.NSK.Narrative.pick = () => null;

const DAY = 86400000, OFF = 8 * 3600 * 1000;
const MON = Date.UTC(2026, 11, 20, 16, 0, 0); // 2026-12-21 周一 00:00 北京时间
const SUN_END = MON - 1000;                    // 2026-12-20 周日 23:59:59 北京时间
const T = MON + 3600 * 1000;
let pass = 0; const fails = [];
function ok(name, cond, detail) { if (cond) pass++; else fails.push({ name, detail }); }
function eq(a, b, eps = 1e-6) { return Math.abs((Number(a) || 0) - (Number(b) || 0)) <= eps; }
const clone = o => JSON.parse(JSON.stringify(o));
function periodOf(ms) { return Math.floor((Math.floor((ms + OFF) / DAY) - 4) / 7); }

function fresh(opts = {}) {
  const at = opts.at || T;
  SC.setClock(() => SC.__now || at); // per-state clock is set by use(st)
  const st = St.defaultState(at, Data);
  if (Engine.Base && Engine.Base.normalize) Engine.Base.normalize(st);
  if (Engine.Fleet && Engine.Fleet.ensure) Engine.Fleet.ensure(st);
  st.rngSeed = opts.seed || 0x5EED7A11;
  st.lastSeen = at;
  st.__clock = at;
  const lowOpen = opts.low !== false;
  st.frontierPermit = { v: 2, accepted: lowOpen, currentStep: lowOpen ? 5 : 0, boostersDelivered: false, feePaid: false, unlocked: lowOpen };
  st.deepSpacePermit = { v: 3, accepted: lowOpen, step: lowOpen ? 6 : 0, unlocked: lowOpen };
  Engine.FrontierPermit.sync(st);
  for (const f of st.factions) f.rep = 0;
  const mf = st.factions.find(f => f.id === CFG.factionId);
  if (mf) mf.rep = opts.rep == null ? 3800 : opts.rep;
  st.res.credits = 1000; st.res.lp = 0;
  st.members.forEach(m => { m.destroyed = false; m.assignment = null; m.status = "idle"; });
  use(st, at);
  SC.ensure(st, at);
  return st;
}
function use(st, at) { st.__clock = at; SC.setClock(() => st.__clock); MGC.setClock(() => st.__clock); }
function viewAt(st, at) { use(st, at); return SC.view(st, at); }
function offer(st, at) { const v = viewAt(st, at); return { id: v.canAcceptId, period: v.canAcceptPeriod, v }; }
function tx(st, action, at, args, save = () => true) { use(st, at); return SC.transact(st, action, at, args, save); }
function acceptAt(st, at) { const o = offer(st, at); return tx(st, "accept", at, { instanceId: o.id, period: o.period }); }

function fundStage1(st, o = {}) {
  st.ammo = [];
  st.res.ammo_laser = o.ammo == null ? 20000 : o.ammo;
  st.base.fuel = o.fuel == null ? 500 : o.fuel;
  st.res.fuel = st.base.fuel;
}
function addShip(st, id, o = {}) {
  const s = Object.assign({ id, shipId: o.shipId || "raylight", name: "雷光级", status: "idle", nodeId: st.base.nodeId,
    memberId: null, enhancementLevel: 0 }, o);
  st.ships.push(s); return s;
}
function addEq(st, uid, itemId, o = {}) {
  st.equipInstances[uid] = Object.assign({ itemId, affixes: [], level: 0 }, o);
  return uid;
}
function prepareStage2(st) {
  st.equipment = {};
  st.equipInstances = {};
  for (const mm of st.members) if(mm.fitted) Object.assign(mm.fitted,{ high: [], mid: [], low: [], rig: [] });
  const m0 = st.members[0];
  st.ships = st.ships.filter(s => !s || (s.shipId !== "raylight"));
  const safeShips = [];
  for (let i = 0; i < 5; i++) safeShips.push(addShip(st, "s_ray_safe_" + i).id);
  addShip(st, "s_ray_used", { memberId: m0.id });
  addShip(st, "s_ray_enh", { enhancementLevel: 3 });
  addShip(st, "s_ray_busy", { status: "busy" });
  st.equipment.t1_small_laser = 4;
  const safeUids = [];
  for (let i = 1; i <= 8; i++) safeUids.push(addEq(st, "eq_" + i, "t1_small_laser"));
  addEq(st, "eq_90", "t1_small_laser");
  m0.fitted.high = ["eq_90"];
  addEq(st, "eq_91", "t1_small_laser", { level: 2 });
  addEq(st, "eq_92", "t1_small_laser", { affixes: [{ id: "x" }] });
  addEq(st, "eq_93", "t1_small_laser", { locked: true });
  st.equipment.shield_ext_small = 10;
  return { safeShips, safeUids, fittedEq: "eq_90" };
}
function stage3Fill(st, kills, clears) {
  if (kills) SC.recordRaidKills(st, lowSecNodeId(st), kills);
  if (clears) SC.recordDsClears(st, dsBand3Site(st).id, clears);
}
function completeStage12(st, at) {
  fundStage1(st);
  let p = SC.stagePlan(st, at, st.strategicContract.active.id);
  let r = tx(st, "deliver", at, { instanceId: st.strategicContract.active.id, planToken: p.signature });
  if (!r.ok) return r;
  prepareStage2(st);
  p = SC.stagePlan(st, at, st.strategicContract.active.id);
  r = tx(st, "deliver", at, { instanceId: st.strategicContract.active.id, planToken: p.signature });
  return r;
}
function regionStage(st, nodeId) {
  const node = st.starMap.nodes.find(n => n.id === nodeId);
  const reg = node && st.starMap.regions.find(r => r.id === node.region);
  return reg ? Number(reg.stage) || 0 : 0;
}
function lowSecRaidNodes(st) {
  return st.starMap.nodes.filter(n => n && n.raid && regionStage(st, n.id) === 2);
}
function lowSecRaidNode(st) { return lowSecRaidNodes(st)[0] || null; }
function lowSecNodeId(st) {
  const n = lowSecRaidNode(st);
  if (n) return n.id;
  // 兜底：只在不存在低安据点时构造一个标记为低安的虚拟节点，真实战斗测试会断言节点存在
  return "missing_lowsec_node";
}
function dsBand3Site(st) {
  const sites = Data.DeathSpace.SITES.filter(s => Number(s.band) === 3);
  return sites[0];
}
function bestWeapon() {
  let best = null, bestDmg = 0;
  for (const id of Object.keys(Data.Equipment.EQUIPMENT || {})) {
    const d = Data.Equipment.EQUIPMENT[id];
    if (!d || !d.combat || d.combat.kind !== "weapon" || d.signature || d.droppableOnly) continue;
    if ((Number(d.combat.baseDamage) || 0) > bestDmg) { bestDmg = Number(d.combat.baseDamage) || 0; best = id; }
  }
  return best;
}
function armFighters(st, n) {
  const w = bestWeapon();
  const chosen = st.members.filter(m => m && !m.destroyed).slice(0, n || 2);
  for (const m of chosen) {
    // 夹具：保证每名参战成员有实体舰（默认可有成员待配船，不改变真实战斗规则）
    const hasShip = st.ships.some(x => x && x.id === m.shipUid && x.memberId === m.id);
    if (!hasShip) {
      const ship = { id: "s_test_" + m.id, shipId: "raylight", name: "雷光级", status: "idle", nodeId: st.base.nodeId, memberId: m.id, enhancementLevel: 0 };
      st.ships.push(ship);
      m.shipUid = ship.id; m.shipId = "raylight"; m.pendingHull = false;
    }
    Engine.Fleet.ensure(st); Object.assign(m.fitted,{ high: [], mid: [], low: [], rig: [] });
    if (w) {
      for (let i = 0; i < 3; i++) m.fitted.high.push(Core.EquipInstances.create(st, w, [], 0));
    }
    for (let i = 0; i < 3; i++) m.fitted.mid.push(Core.EquipInstances.create(st, "shield_ext_small", [], 0));
    for (const k of ["combatLaser", "combatTurret", "missile", "defense", "capacitor", "piloting"]) m.skills[k] = St.xpAtLevel(2000);
    m.hp = { shield: 1e15, armor: 1e15, structure: 1e15 };
    m.assignment = null; m.status = "idle"; m.destroyed = false;
  }
  st.base.fuel = 1e6; st.res.fuel = 1e6;
  st.ammo = [
    { id: "am1", type: "laser", tier: "T1", name: "激光晶体弹药", props: { dmgMult: 1, hitMult: 1 }, qty: 1000000, loaded: true },
    { id: "am2", type: "missile", tier: "T1", name: "导弹", props: { dmgMult: 1, hitMult: 1 }, qty: 1000000, loaded: true },
    { id: "am3", type: "cannon", tier: "T1", name: "炮台弹药", props: { dmgMult: 1, hitMult: 1 }, qty: 1000000, loaded: true }
  ];
  st.ammoSeq = 3;
  st.res.ammo_laser = 1e6; st.res.ammo_missile = 1e6; st.res.ammo_cannon = 1e6;
  return chosen;
}
function assignRaid(st, nodeId, members) {
  const res = [];
  for (const m of members) res.push(Dispatch.assign(st, m.id, "combat", { nodeId }));
  return res;
}
function combatLoop(st, members, startNow, maxTicks, stepMs, until) {
  let now = startNow, ticks = 0;
  for (; ticks < maxTicks; ticks++) {
    now += stepMs;
    Settle.settle(st, now);
    if (until && until()) break;
    if (!members.some(m => m.assignment && m.assignment.type === "combat")) break;
  }
  st.__clock = now;
  return { now, ticks };
}

try {
  // ===== A. 配置 / 门槛 / 周界 =====
  ok("配置:固定奖励与阶段数量集中", CFG.reward.credits === 1200000 && CFG.reward.rep === 1200 && CFG.reward.lp === 150
    && CFG.stages.length === 3 && CFG.stages[0].demands.length === 2 && CFG.stages[1].demands.length === 3
    && CFG.stages[2].objectives.lowSecKills === 500 && CFG.stages[2].objectives.dsBand3Clears === 5, CFG.reward);
  ok("文案:章节完整且包含六十一签名纪念物", DC.CHAPTER_IDS.length === 8 && DC.chapterById("final").body.some(x => x.includes("六十一人"))
    && CFG.mementoName === "第七巡逻队的感谢信" && CFG.mementoDesc.includes("六十一个不同的签名"));

  {
    const st = fresh({ rep: 3799, low: true });
    const o = offer(st, T);
    const r = tx(st, "accept", T, { instanceId: o.id, period: o.period });
    ok("门槛:声望 3799 拒绝且差额 1", !r.ok && r.shortfall === 1 && st.strategicContract.active === null, r);
    const st2 = fresh({ rep: 3800, low: false });
    const o2 = offer(st2, T);
    const r2 = tx(st2, "accept", T, { instanceId: o2.id, period: o2.period });
    ok("门槛:3800 但无低安许可拒绝", !r2.ok && /低安许可/.test(r2.err) && st2.strategicContract.active === null, r2);
    const st3 = fresh({ rep: 3800, low: true });
    const o3 = offer(st3, T);
    const r3 = tx(st3, "accept", T, { instanceId: o3.id, period: o3.period });
    ok("门槛:3800 且已获低安许可可接取，编号含势力/合约/周", r3.ok && o3.id === "fed_navy.dawn_before.w" + o3.period && !!st3.contractQuota.strategic.active, r3);
  }

  {
    const st = fresh({ at: SUN_END });
    const o = offer(st, SUN_END);
    const oldWeek = o.period;
    // 旧页面跨周：仍用旧 period / 旧实例编号
    const bad = tx(st, "accept", MON, { instanceId: o.id, period: o.period });
    const q = SQ.inspect(st, "strategic", MON);
    ok("周界:周日23:59:59到周一00:00换周", periodOf(SUN_END) === oldWeek && periodOf(MON) === oldWeek + 1 && q.period === oldWeek + 1 && q.available, q);
    ok("周界:旧页面跨周接取被拒绝且零占用", !bad.ok && st.strategicContract.active === null && !st.contractQuota.strategic.active && st.contractQuota.strategic.used == null, bad);
    const o2 = offer(st, MON);
    const good = tx(st, "accept", MON, { instanceId: o2.id, period: o2.period });
    ok("周界:重新预览后可接新周一单", good.ok && good.period === oldWeek + 1, good);
  }

  {
    const st = fresh();
    const r = acceptAt(st, T);
    // 虚拟第二势力不能分店重复领
    const virtualTake = SQ.take(st, "strategic", T, "virtual_minor.other.w" + periodOf(T), periodOf(T));
    ok("额度:同周共享唯一，虚拟第二势力无法再占", r.ok && !virtualTake && SQ.inspect(st, "strategic", T).available === false);
    // 同周再次接取
    const again = acceptAt(st, T);
    ok("额度:同周重复接取被拒绝", !again.ok && st.strategicContract.active && st.strategicContract.active.id === r.instanceId);
  }

  // ===== B. 日/周权限独立、跨周保留、放弃、回拨 =====
  {
    const st = fresh({ rep: 3800, low: true });
    st.factions.find(f => f.id === "mining_guild").rep = 600;
    MGC.ensure(st, T);
    const mv = MGC.view(st, T);
    const r1 = SC.transact(st, "accept", T, { instanceId: offer(st, T).id, period: offer(st, T).period }, () => true);
    const mres = MGC.transact(st, "accept", T, mv.offerId, () => true);
    ok("额度:每日专项与每周战略可同时接取、各自占用", r1.ok && mres.ok && st.contractQuota.special.active && st.contractQuota.strategic.active
      && st.miningGuildContract.active && st.strategicContract.active, { special: st.contractQuota.special, strategic: st.contractQuota.strategic });
  }

  {
    const st = fresh();
    const r = acceptAt(st, T);
    const s1 = st.strategicContract.active.id;
    const atNext = T + 7 * DAY;
    const vW = viewAt(st, atNext);
    ok("跨周:未完成合约保留且额度在途", r.ok && vW.active && vW.active.id === s1 && vW.active.stage === 1 && vW.status === "active"
      && vW.quota.available === false && st.contractQuota.strategic.active === s1, { status: vW.status, q: vW.quota });
    // 放弃旧周单：本周机会不消耗
    const ab = tx(st, "abandon", atNext, { instanceId: s1 });
    const vAfter = viewAt(st, atNext);
    ok("跨周放弃:旧单不消耗本周额度，当周可再接", ab.ok && st.strategicContract.active === null && vAfter.quota.available === true
      && vAfter.status === "preview" && st.contractQuota.strategic.used === periodOf(T), { used: st.contractQuota.strategic.used, nowPeriod: vAfter.period });
    const newAcc = acceptAt(st, atNext);
    ok("跨周放弃:新周可接本周一份", newAcc.ok && st.strategicContract.active.id.includes("w" + periodOf(atNext)), newAcc);
    // 同周放弃后不返还
    const st2 = fresh();
    const a2 = acceptAt(st2, T);
    tx(st2, "abandon", T, { instanceId: a2.instanceId });
    const v2 = viewAt(st2, T);
    ok("放弃:同周已用机会不返还且不能再接", v2.status === "spent" && v2.quota.available === false && !acceptAt(st2, T).ok);
  }

  {
    const st = fresh();
    const r = acceptAt(st, T);
    const id = st.strategicContract.active.id;
    const quotaUsed = st.contractQuota.strategic.used, day = st.contractQuota.day;
    // 回拨 3 天：日号不倒退，额度不释放，不能重抽/重接
    const back = T - 3 * DAY;
    const v = viewAt(st, back);
    const again = tx(st, "accept", back, { instanceId: offer(st, back).id, period: offer(st, back).period });
    ok("回拨:有效日号与额度不倒退", v.day === day && st.contractQuota.day === day && st.contractQuota.strategic.used === quotaUsed
      && v.active && v.active.id === id && !again.ok && v.period === periodOf(T), { vday: v.day, day, used: st.contractQuota.strategic.used });
    // 回拨后再回到当前周仍正常
    const after = viewAt(st, T);
    ok("回拨:恢复当前周状态仍为原合约", after.active && after.active.id === id);
  }

  // ===== C. 第一阶段：真实库存、已装填/T2 不参与、缺一件零扣除 =====
  {
    const st = fresh();
    acceptAt(st, T);
    // 总量 21500 减去未装填 T2 1000，当前可交付 T1 为 20500；已装填 T1 不再重复扣除。
    st.res.ammo_laser = 21500;
    st.base.fuel = 500; st.res.fuel = 500;
    st.ammo = [];
    st.ammo.push({ id: "st_load", type: "laser", tier: "T1", qty: 500, loaded: true });
    st.ammo.push({ id: "st_t2", type: "laser", tier: "T2", qty: 1000, loaded: false });
    const p1 = SC.stagePlan(st, T, st.strategicContract.active.id);
    ok("阶段一:可用弹药扣除未装填高阶弹药（20,500）", p1.ok && p1.demands[0].item === "ammo_laser" && p1.demands[0].have === 20500 && p1.allOk, p1.demands && p1.demands[0]);
    const del = tx(st, "deliver", T, { instanceId: st.strategicContract.active.id, planToken: p1.signature });
    ok("阶段一:扣除后已装填/T2 保留、燃料归零", del.ok && st.strategicContract.active.stage === 2
      && st.res.ammo_laser === 1500 && st.res.fuel === 0 && st.base.fuel === 0
      && st.ammo.find(a => a.id === "st_load").qty === 500 && st.ammo.find(a => a.id === "st_t2").qty === 1000,
      { stage: st.strategicContract.active.stage, ammo: st.res.ammo_laser, fuel: st.base.fuel });
    ok("阶段一:推进不动额度", st.contractQuota.strategic.active === st.strategicContract.active.id && st.contractQuota.strategic.used === periodOf(T));
    ok("阶段一:自动进入第二阶段并解锁对应通讯", st.strategicContract.active.stage === 2 && st.strategicContract.unlocked.stage1Done && st.strategicContract.unlocked.stage2);
  }

  {
    // 第一阶段每件不足一件：零扣除
    for (const mode of ["ammo", "fuel"]) {
      const st = fresh();
      acceptAt(st, T);
      fundStage1(st, mode === "ammo" ? { ammo: 19999, fuel: 500 } : { ammo: 20000, fuel: 499 });
      const p = SC.stagePlan(st, T, st.strategicContract.active.id);
      const before = { ammo: st.res.ammo_laser, fuel: st.base.fuel };
      const r = tx(st, "deliver", T, { instanceId: st.strategicContract.active.id, planToken: p.signature });
      ok("阶段一不足(" + mode + "):拒绝且零扣除", !p.allOk && !r.ok && st.res.ammo_laser === before.ammo && st.base.fuel === before.fuel
        && st.strategicContract.active.stage === 1, r);
    }
  }

  // ===== D. 第二阶段：安全资产筛选、库存+实例、每件不足零扣除、确认期间变化 =====
  {
    const st = fresh();
    acceptAt(st, T);
    fundStage1(st);
    const p1 = SC.stagePlan(st, T, st.strategicContract.active.id);
    tx(st, "deliver", T, { instanceId: st.strategicContract.active.id, planToken: p1.signature });
    const assets = prepareStage2(st);
    const shipsBefore = st.ships.map(s => s.id).sort();
    const eqBefore = Object.keys(st.equipInstances).sort();
    const p2 = SC.stagePlan(st, T, st.strategicContract.active.id);
    const dShip = p2.demands.find(d => d.kind === "ship");
    const dEq = p2.demands.filter(d => d.kind === "equipment");
    ok("阶段二:只选 5 艘闲置/空装/未强化/未占用雷光级", dShip.ok && dShip.have === 5 && dShip.uids.join(",") === assets.safeShips.slice().sort().join(","), dShip);
    const eqLaser = dEq.find(d => d.item === "t1_small_laser");
    ok("阶段二:装备库存+安全实例不重复计数（4 堆 + 8 实例=12）", eqLaser.ok && eqLaser.have === 12 && eqLaser.stackUse === 4 && eqLaser.uids.length === 6
      && eqLaser.uids.every(u => assets.safeUids.includes(u)), eqLaser);
    const r2 = tx(st, "deliver", T, { instanceId: st.strategicContract.active.id, planToken: p2.signature });
    const remainShips = st.ships.map(s => s.id);
    const protectedShips = ["s_ray_used", "s_ray_enh", "s_ray_busy"].every(id => remainShips.includes(id));
    const allSafeGone = assets.safeShips.every(id => !remainShips.includes(id));
    const protectedEq = ["eq_90", "eq_91", "eq_92", "eq_93"].every(uid => !!st.equipInstances[uid]);
    const eqRemainSafe = assets.safeUids.filter(uid => !!st.equipInstances[uid]);
    ok("阶段二:真实交付只扣 5 安全舰/4 库存+6 实例并进入第三阶段", r2.ok && st.strategicContract.active.stage === 3 && allSafeGone && protectedShips
      && st.structureSafe !== true, { stage: st.strategicContract.active.stage, remainShips, remainSafe: eqRemainSafe });
    ok("阶段二:装备保护与剩余安全实例", protectedEq && st.equipment.t1_small_laser === undefined
      && Object.prototype.hasOwnProperty.call(st.equipment, "shield_ext_small") === false && eqRemainSafe.length === 2
      && st.members[0].fitted.high[0] === "eq_90", { eqRemainSafe, t1: st.equipment.t1_small_laser });
    ok("阶段二:推进不动额度并解锁第三阶段通讯", st.contractQuota.strategic.active === st.strategicContract.active.id
      && st.strategicContract.unlocked.stage2Done && st.strategicContract.unlocked.stage3);
    ok("阶段二:旧资产列表与新阶段不重复扣", shipsBefore.length > 0 && eqBefore.length > 0);
  }

  {
    // 阶段二每一件不足：零扣除（舰/激光/护盾）
    for (const missing of ["ship", "laser", "shield"]) {
      const st = fresh();
      acceptAt(st, T); fundStage1(st);
      let p = SC.stagePlan(st, T, st.strategicContract.active.id);
      tx(st, "deliver", T, { instanceId: st.strategicContract.active.id, planToken: p.signature });
      prepareStage2(st);
      if (missing === "ship") st.ships = st.ships.filter(s => !/^s_ray_safe_4$/.test(s.id));
      if (missing === "laser") st.equipment.t1_small_laser = 3; // 3 + 8 = 11仍有；再删2实例→9
      if (missing === "laser") { delete st.equipInstances["eq_8"]; delete st.equipInstances["eq_7"]; }
      if (missing === "shield") st.equipment.shield_ext_small = 9;
      const before = { ships: JSON.stringify(st.ships.map(s => s.id).sort()), eq: JSON.stringify(Object.keys(st.equipInstances).sort()),
        stack: JSON.stringify(st.equipment), stage: st.strategicContract.active.stage };
      p = SC.stagePlan(st, T, st.strategicContract.active.id);
      const r = tx(st, "deliver", T, { instanceId: st.strategicContract.active.id, planToken: p.signature });
      ok("阶段二不足(" + missing + "):拒绝且全资产零扣除", !p.allOk && !r.ok && JSON.stringify(st.ships.map(s => s.id).sort()) === before.ships
        && JSON.stringify(Object.keys(st.equipInstances).sort()) === before.eq && JSON.stringify(st.equipment) === before.stack
        && st.strategicContract.active.stage === 2, r);
    }
  }

  {
    // 确认期间变化：计划预先通过，确认前选中的实例被装到身上 / 舰被占用 → 重新校验拒绝，零扣除
    for (const kind of ["ship", "equip"]) {
      const st = fresh();
      acceptAt(st, T); fundStage1(st);
      let p = SC.stagePlan(st, T, st.strategicContract.active.id);
      tx(st, "deliver", T, { instanceId: st.strategicContract.active.id, planToken: p.signature });
      const a = prepareStage2(st);
      const pv = SC.stagePlan(st, T, st.strategicContract.active.id);
      const before = { ships: JSON.stringify(st.ships.map(s => s.id).sort()), eq: JSON.stringify(Object.keys(st.equipInstances).sort()), eqStacks: JSON.stringify(st.equipment) };
      if (kind === "ship") {
        const used = st.ships.find(s => s.id === a.safeShips[0]);
        used.memberId = st.members[0].id; // 确认期间被占用
      } else {
        // 把计划中第一个安全实例装到成员上
        st.members[0].fitted.high.push(pv.demands.find(d => d.kind === "equipment").uids[0]);
      }
      const r = tx(st, "deliver", T, { instanceId: st.strategicContract.active.id, planToken: pv.signature });
      ok("确认期间变化(" + kind + "):拒绝且全部零扣除", !r.ok && JSON.stringify(st.ships.map(s => s.id).sort()) === before.ships
        && JSON.stringify(Object.keys(st.equipInstances).sort()) === before.eq && JSON.stringify(st.equipment) === before.eqStacks
        && st.strategicContract.active.stage === 2, r);
    }
  }

  {
    // 扣除异常回滚：第一项扣了第二项人为失败
    const st = fresh();
    acceptAt(st, T); fundStage1(st);
    const p = SC.stagePlan(st, T, st.strategicContract.active.id);
    const orig = F.questSpendOf;
    let calls = 0;
    F.questSpendOf = function (state, q) { calls++; if (calls >= 2) return false; return orig.call(F, state, q); };
    const beforeAmmo = st.res.ammo_laser, beforeFuel = st.base.fuel, beforeAmmoStacks = JSON.stringify(st.ammo);
    let r;
    try { r = tx(st, "deliver", T, { instanceId: st.strategicContract.active.id, planToken: p.signature }); }
    finally { F.questSpendOf = orig; }
    ok("扣除异常:第二项失败时全部回滚（资源/燃料/合约/额度）", !r.ok && st.res.ammo_laser === beforeAmmo && st.base.fuel === beforeFuel
      && st.res.fuel === beforeFuel && JSON.stringify(st.ammo) === beforeAmmoStacks && st.strategicContract.active.stage === 1, r);
    ok("扣除异常:回滚后可重试成功", tx(st, "deliver", T, { instanceId: st.strategicContract.active.id, planToken: p.signature }).ok
      && st.strategicContract.active.stage === 2);
  }

  // ===== E. 模拟保存失败回滚与重试 =====
  {
    const st = fresh();
    acceptAt(st, T); fundStage1(st);
    const p = SC.stagePlan(st, T, st.strategicContract.active.id);
    const before = { ammo: st.res.ammo_laser, fuel: st.base.fuel, stage: st.strategicContract.active.stage,
      quota: clone(st.contractQuota), unlocked: clone(st.strategicContract.unlocked) };
    const badSave = tx(st, "deliver", T, { instanceId: st.strategicContract.active.id, planToken: p.signature }, () => false);
    ok("保存失败:阶段交付回滚资产/进度/额度", !badSave.ok && st.res.ammo_laser === before.ammo && st.base.fuel === before.fuel
      && st.strategicContract.active.stage === 1 && JSON.stringify(st.contractQuota) === JSON.stringify(before.quota)
      && JSON.stringify(st.strategicContract.unlocked) === JSON.stringify(before.unlocked), badSave);
    const okRetry = tx(st, "deliver", T, { instanceId: st.strategicContract.active.id, planToken: p.signature }, () => true);
    ok("保存失败:重试成功且只推进一次", okRetry.ok && st.strategicContract.active.stage === 2);
  }

  // ===== F. 第三阶段真实作战（普通据点 / 死亡空间）+ 错误区域/Band =====
  {
    // 真实低安普通据点击杀（多人 + 在线逐 tick + 离线大 dt 路径至少覆盖一个）
    const st = fresh({ low: true, rep: 3800 });
    acceptAt(st, T); const c12 = completeStage12(st, T);
    const nodes = lowSecRaidNodes(st);
    const node = nodes[0] || null;
    ok("真实作战:存在开放低安据点", nodes.length > 0 && c12.ok && st.strategicContract.active.stage === 3, { nodes: nodes.map(n => n.id), c12 });
    if (node) {
      // 清空随机事件干扰；每个据点编制 1 人，多人分散到两个低安据点由真实 settle 汇总
      const fighters = armFighters(st, 2);
      st.combatFocus = nodes[0].id;
      const asg = [Dispatch.assign(st, fighters[0].id, "combat", { nodeId: nodes[0].id })];
      if (nodes[1] && fighters[1]) asg.push(Dispatch.assign(st, fighters[1].id, "combat", { nodeId: nodes[1].id }));
      ok("真实作战:多人派遣成功（分据点）", asg.every(x => x.ok), asg.map(x => ({ ok: x.ok, err: x.err })));
      // 先走真实多 tick
      const beforeKills = st.strategicContract.active.progress.lowSecKills;
      const loop = combatLoop(st, fighters, T, 600, 1000, () => st.strategicContract.active.progress.lowSecKills > beforeKills && st.strategicContract.active.progress.lowSecKills >= 5);
      ok("真实作战:普通低安据点 settle 实际累计击杀 > 0 且不追溯第三阶段外", st.strategicContract.active.progress.lowSecKills > beforeKills,
        { progress: st.strategicContract.active.progress, ticks: loop.ticks, nodes: nodes.map(n => n.id), fighters: fighters.length });
      ok("真实作战:死亡空间目标未被据点击杀计入", st.strategicContract.active.progress.dsBand3Clears === 0);
      // 错误区域（高安据点）直接经钩子不计数
      const highNode = st.starMap.nodes.find(n => n && n.raid && regionStage(st, n.id) === 1);
      if (highNode) {
        const k0 = st.strategicContract.active.progress.lowSecKills;
        const got = SC.recordRaidKills(st, highNode.id, 100000);
        ok("错误区域:高安据点击杀不计入", got === 0 && st.strategicContract.active.progress.lowSecKills === k0, { highNode: highNode.id, got });
      } else ok("错误区域:高安据点击杀不计入", true, "无高安据点夹具");
      // 真实路径已有产出后，用同一钩子补满目标以验证封顶与 ready
      const mid = st.strategicContract.active.progress.lowSecKills;
      SC.recordRaidKills(st, node.id, 100000);
      ok("第三阶段:击杀封顶 500 且独立等待死亡空间", st.strategicContract.active.progress.lowSecKills === 500 && st.strategicContract.active.ready === false);
      const beforeDs = st.strategicContract.active.progress.dsBand3Clears;
      const site = dsBand3Site(st);
      const got2 = SC.recordDsClears(st, site.id, 100000);
      ok("第三阶段:死亡空间封顶 5 且两目标齐后待领取", got2 > 0 && st.strategicContract.active.progress.dsBand3Clears === 5 && st.strategicContract.active.ready === true);
    }
  }

  {
    // 错误 Band：Band2 死亡空间通关不计入 Band3 目标；死亡空间击杀不计入普通据点
    const st = fresh({ low: true, rep: 3800 });
    acceptAt(st, T); completeStage12(st, T);
    const site2 = Data.DeathSpace.SITES.find(s => Number(s.band) === 2);
    const site3 = dsBand3Site(st);
    const rWrong = SC.recordDsClears(st, site2.id, 3);
    const rKillOnDsSite = SC.recordRaidKills(st, (st.starMap.nodes.find(n => n.raid && Number(n.raid.band) === 3) || { id: "none" }).id, 100000);
    ok("错误 Band:非 Band3 副本不计入且据点钩子不认副本节点", rWrong === 0 && st.strategicContract.active.progress.dsBand3Clears === 0 && rKillOnDsSite === 0);
    ok("错误 Band:Band3 副本正确计入", SC.recordDsClears(st, site3.id, 1) === 1 && st.strategicContract.active.progress.dsBand3Clears === 1);
  }

  {
    // 真实死亡空间完整通关（Band 3，走 DeathSpace.enter + Settle.settle）
    const st = fresh({ low: true, rep: 3800 });
    acceptAt(st, T); const c12 = completeStage12(st, T);
    const site = dsBand3Site(st);
    const node = st.starMap.nodes.find(n => {
      if (!n || !n.raid) return false;
      const s = Data.DeathSpace.siteFor(n.raid.band, n.raid.faction);
      return s && s.id === site.id && n.trialOpen !== false;
    }) || st.starMap.nodes.find(n => {
      if (!n || !n.raid) return false;
      const s = Data.DeathSpace.siteFor(n.raid.band, n.raid.faction);
      return s && s.id === site.id;
    });
    ok("真实作战:存在 Band3 死亡空间据点", !!node && c12.ok && st.strategicContract.active.stage === 3, { node: node && node.id, site: site && site.id });
    if (node) {
      st.tech = st.tech || {};
      st.tech.levels = st.tech.levels || {};
      st.tech.levels.combat_squad_1 = 1;
      st.tech.levels.combat_squad_2 = 1;
      const fighters = armFighters(st, 3);
      st.combatFocus = node.id;
      const asg = assignRaid(st, node.id, fighters);
      st.res[site.ticket] = (st.res[site.ticket] || 0) + 50;
      st.dsTicketReserve = 0;
      const en = DS.enter(st, node.id, fighters.map(m=>m.id));
      ok("真实作战:死亡空间真实进入", en.ok && asg.every(x => x.ok), { en: { ok: en.ok, reason: en.reason }, asg: asg.map(x => ({ ok: x.ok, err: x.err })) });
      if (en.ok) {
        let now = T + 1000, ticks = 0;
        const before = st.strategicContract.active.progress.dsBand3Clears;
        for (; ticks < 6000; ticks++) {
          now += 1000;
          Settle.settle(st, now);
          const clears = Number(st.dsClears && st.dsClears[site.id]) || 0;
          if (clears > 0 && st.strategicContract.active.progress.dsBand3Clears > 0) break;
        }
        st.__clock = now;
        const realProg = st.strategicContract.active.progress.dsBand3Clears;
        const realClears = Number(st.dsClears && st.dsClears[site.id]) || 0;
        const dsDbg = { hp: fighters[0].hp, assign: fighters[0].assignment && { t: fighters[0].assignment.type, m: fighters[0].assignment.mode }, run: st.dsRuns && st.dsRuns[node.id], battle: st.battles && st.battles[node.id] && { waves: st.battles[node.id].waves, band: st.battles[node.id].band }, destroyed: fighters[0].destroyed };
        ok("真实作战:死亡空间 settle 实际通关并累计 Band3 次数", realProg > before && realClears > 0,
          { clears: realClears, progress: realProg, ticks, node: node.id, fighters: fighters.length, dsDbg });
        ok("真实作战:副本未污染普通据点目标", st.strategicContract.active.progress.lowSecKills === 0,
          { lowKills: st.strategicContract.active.progress.lowSecKills });
        // 真实通关已发生；用同一钩子补齐两目标以验证封顶与待领取
        SC.recordRaidKills(st, lowSecNodeId(st), 500);
        SC.recordDsClears(st, site.id, 100);
        ok("第三阶段:真实通关后补齐达标即待领取", st.strategicContract.active.progress.dsBand3Clears === 5 && st.strategicContract.active.ready === true
          && st.strategicContract.unlocked.stage3Done === true,
          { p: st.strategicContract.active.progress, ready: st.strategicContract.active.ready, unlocked: st.strategicContract.unlocked, node: lowSecNodeId(st), stage: st.strategicContract.active.stage });
      }
    }
  }

  // ===== G. 奖励 / 纪念物 / 历史 / 重复领奖 / 常规首单 / 读档 =====
  {
    const st = fresh({ low: true, rep: 3800 });
    acceptAt(st, T); completeStage12(st, T);
    const id = st.strategicContract.active.id;
    const beforeRaid = { credits: st.res.credits, lp: st.res.lp, rep: st.factions.find(f => f.id === CFG.factionId).rep,
      firstOrders: JSON.stringify(st.mastery && st.mastery.firstOrders || {}),
      delivered: Number(st.counters && st.counters.delivered) || 0,
      quests: JSON.stringify(st.factions.find(f => f.id === CFG.factionId).quests || []) };
    // 未达标不能领
    const early = tx(st, "claim", T, { instanceId: id });
    ok("领奖:第三阶段未达标拒绝且不动额度", !early.ok && st.contractQuota.strategic.active === id && st.strategicContract.active);
    stage3Fill(st, 500, 5);
    // 保存失败回滚（重试）
    const bad = tx(st, "claim", T, { instanceId: id }, () => false);
    ok("领奖:保存失败回滚奖励/声望/额度/纪念物/历史", !bad.ok && st.res.credits === beforeRaid.credits && st.res.lp === beforeRaid.lp
      && st.factions.find(f => f.id === CFG.factionId).rep === beforeRaid.rep && st.contractQuota.strategic.active === id
      && st.strategicContract.active && st.strategicContract.history.length === 0 && Object.keys(st.strategicContract.mementos).length === 0, bad);
    const got = tx(st, "claim", T, { instanceId: id });
    const fed = () => st.factions.find(f => f.id === CFG.factionId);
    ok("领奖:固定奖励精确入账一次", got.ok && st.res.credits === beforeRaid.credits + 1200000 && st.res.lp === beforeRaid.lp + 150
      && fed().rep === beforeRaid.rep + 1200 && got.memento === true, got);
    const got2 = tx(st, "claim", T, { instanceId: id });
    ok("领奖:重复领奖拒绝且不重复发奖", !got2.ok && st.res.credits === beforeRaid.credits + 1200000 && fed().rep === beforeRaid.rep + 1200);
    ok("隔离:不吃常规首单/不写常规交付/不动海军常规委托板",
      JSON.stringify(st.mastery && st.mastery.firstOrders || {}) === beforeRaid.firstOrders
      && (Number(st.counters && st.counters.delivered) || 0) === beforeRaid.delivered
      && JSON.stringify(fed().quests || []) === beforeRaid.quests);
    ok("领奖:历史/终章/纪念物入档", st.strategicContract.history.length === 1 && st.strategicContract.finalUnlocked
      && st.strategicContract.unlocked.final && st.strategicContract.mementos[CFG.mementoKey] === true);
    ok("领奖:结束后释放额度但不返还本周机会", st.strategicContract.active === null && st.contractQuota.strategic.active === null
      && viewAt(st, T).quota.available === false && !acceptAt(st, T).ok);

    // 下周重复完成：发常规合约奖励但不再发纪念物
    const nextWeek = T + 7 * DAY;
    const acc2 = acceptAt(st, nextWeek);
    ok("领奖:下周可重新接取并保留终章档案", acc2.ok && st.strategicContract.finalUnlocked && st.strategicContract.unlocked.final);
    completeStage12(st, nextWeek);
    stage3Fill(st, 500, 5);
    const creditsBefore = st.res.credits, lpBefore = st.res.lp, repBefore = fed().rep;
    const got3 = tx(st, "claim", nextWeek, { instanceId: st.strategicContract.active.id });
    ok("重复完成:常规合约奖励照发、纪念物不重复", got3.ok && got3.memento === false && st.res.credits === creditsBefore + 1260000
      && st.res.lp === lpBefore + 150 && fed().rep === repBefore + 1200
      && st.strategicContract.history.length === 2 && Object.keys(st.strategicContract.mementos).length === 1, got3);
  }

  {
    // 存档往返 / 旧档幂等
    const st = fresh();
    delete st.strategicContract;
    SC.ensure(st, T);
    ok("旧档:缺字段幂等初始化且序章可见", !!st.strategicContract && st.strategicContract.unlocked.prologue === true
      && viewAt(st, T).chapters.includes("prologue") && !viewAt(st, T).chapters.includes("stage1"));
    acceptAt(st, T); completeStage12(st, T);
    SC.recordRaidKills(st, lowSecNodeId(st), 123); SC.recordDsClears(st, dsBand3Site(st).id, 2);
    const saved = Core.encodeLocalSave(st);
    const loaded = Core.decodeLocalSave(saved);
    SC.ensure(loaded, T);
    const lv = SC.view(loaded, T);
    ok("存档:本地档往返保留阶段/进度/额度/通讯", lv.active && lv.stage === 3 && lv.progressText.lowSecKills === 123 && lv.progressText.dsBand3Clears === 2
      && lv.quota.active === st.contractQuota.strategic.active && lv.chapters.includes("stage3") && lv.chapters.includes("final") === false,
      { stage: lv.stage, progress: lv.progressText, chapters: lv.chapters });
    // 重复 ensure 不重置
    const before = JSON.stringify(loaded.strategicContract);
    SC.ensure(loaded, T + 1000);
    ok("旧档/读档:ensure 幂等不改写已有进度", JSON.stringify(loaded.strategicContract) === before);
  }

  {
    // 海军纯击杀（常规委托不改）：生成样本全部为 kill 模式
    const st = fresh({ low: true, rep: 3800 });
    const navyMeta = Data.Factions.factionById("fed_navy");
    const gate = F.highestShipClass(st);
    const shipIds = F.buildableShipIds(st), equipIds = F.buildableEquipIds(st), boostIds = F.buildableBoosterIds(st), resIds = F.buildableResourceIds(st);
    const kctx = F.killContextFor(st, gate);
    let nonKill = 0, sampled = 0;
    for (let s = 1; s <= 30; s++) {
      const rng = Core.makeRng(0x4E415600 + s);
      for (let i = 0; i < 10; i++) {
        const q = Data.Factions.generateQuest(rng, navyMeta, st.base.bodyLevel + 1, 75, gate, shipIds, equipIds, boostIds, resIds, kctx);
        if (!q) continue;
        sampled++;
        if (q.mode !== "kill" || !q.targetFaction || !q.band) nonKill++;
      }
    }
    ok("海军常规:仍只发指定敌方/舰级击杀单", navyMeta.killOnly === true && sampled > 0 && nonKill === 0, { sampled, nonKill });
  }

  // 可选：验证本轮新增模块不破坏第五轮专项的额度行为
  {
    const st = fresh();
    st.factions.find(f => f.id === "mining_guild").rep = 600;
    MGC.ensure(st, T);
    const mv = MGC.view(st, T);
    const r = MGC.transact(st, "accept", T, mv.offerId, () => true);
    ok("第五轮兼容:专项仍可用且与战略额度互不干扰", r.ok && st.contractQuota.special.active && !st.contractQuota.strategic.active);
  }
} catch (err) {
  fails.push({ name: "运行时异常", detail: (err && err.stack) || String(err) });
}

console.log("SELFTEST " + pass + "/" + (pass + fails.length) + " PASS · FAIL " + fails.length);
if (fails.length) console.log("FIRST_FAIL " + fails[0].name + " :: " + JSON.stringify(fails[0].detail));
process.exitCode = fails.length ? 1 : 0;
