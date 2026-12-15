// 人生志向 / 觉醒潜能 / 人物台词 独立自检（2026-12-15）
// 运行：node sim/lifegoals_probe.mjs
// 覆盖：定义数量、固定成员 ID 确定性抽取、六职业 × 五档分布、台词去重与回退、
//       旧档 0/1/2/3 项迁移幂等、赠礼原子扣库存、潜能合并不累加、三防上限不免费回血、
//       招募候选 → 签约 → 存读档字段稳定。
// 注意：本文件只做纯引擎断言（不加载 js/ui），不依赖浏览器 DOM。
import fs from "fs";
import vm from "vm";
import path from "path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const files = [...fs.readFileSync(path.join(ROOT, "index.html"), "utf8").matchAll(/<script src="(js\/[^"?]+)\?[^"]*"/g)].map(m => m[1]).filter(x => !x.includes("/ui/"));
const sandbox = { console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.module = undefined; sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
const { Data, Engine, Core } = sandbox.NSK;
const Npc = Engine.Npc;
const Names = Data.Names;

let pass = 0;
function ok(name, cond, extra) {
  if (!cond) throw new Error("FAIL " + name + (extra !== undefined ? " [" + JSON.stringify(extra) + "]" : ""));
  pass++;
  console.log("PASS " + name + (extra !== undefined ? "  [" + JSON.stringify(extra) + "]" : ""));
}

// ============================================================
// 1) 定义规模
// ============================================================
ok("目标总数 47（心愿 10 + 职业理想 24 + 夙愿 13）",
  Npc.GOAL_DEFS.length === 47 && Npc.WISH_DEFS.length === 10 && Npc.IDEAL_DEFS.length === 24 && Npc.ASP_DEFS.length === 13,
  { total: Npc.GOAL_DEFS.length, wish: Npc.WISH_DEFS.length, ideal: Npc.IDEAL_DEFS.length, asp: Npc.ASP_DEFS.length });
ok("潜能总数 18（6 职业 × 3）", Npc.POTENTIALS.length === 18, Npc.POTENTIALS.length);
ok("每职业 4 项职业理想", Npc.CAREER_KEYS.every(r => Npc.IDEAL_DEFS.filter(d => d.career === r).length === 4));
ok("每职业 3 项等权潜能", Npc.CAREER_KEYS.every(r => Npc.potentialsOfCareer(r).length === 3));
ok("后台夙愿池按职业去重复用（support 复用 3 项通用夙愿）", Npc.ASP_BY_CAREER.support.length === 3 &&
  Npc.ASP_BY_CAREER.support.every(d => d.pool === "generic"));
const ids = new Set(Npc.GOAL_DEFS.map(d => d.id));
ok("47 个目标 id 唯一", ids.size === 47, ids.size);
const badEff = Npc.POTENTIALS.filter(p => !p.effects || !Object.keys(p.effects).length);
ok("18 个潜能都有非空 effects", badEff.length === 0, badEff.map(p => p.id));

// ============================================================
// 2) 台词：12 谈吐 × 8 句 = 96，lineOf 回退，同批去重，第九人回退，旧成员稳定分配
// ============================================================
ok("12 种谈吐", Names.PERSONALITIES.length === 12);
ok("每种谈吐 8 句、合计 96 句", Names.PERSONALITIES.every(p => Array.isArray(p.lines) && p.lines.length === 8) &&
  Names.PERSONALITIES.reduce((a, p) => a + p.lines.length, 0) === 96);
ok("原固定台词保留为第 1 句", Names.PERSONALITIES.every(p => p.line === p.lines[0]));
{
  const pid = "stoic";
  const p = Names.personalityById(pid);
  const used = [];
  const batch = [];
  for (let i = 0; i < 8; i++) {
    const m = { id: "line_u_" + i, personalityId: pid };
    Names.assignLineFor(m, used);
    used.push(m.lineId);
    batch.push(m);
  }
  ok("同批 8 人同谈吐：8 句互不重复", new Set(batch.map(m => m.lineId)).size === 8, batch.map(m => m.lineId));
  const ninth = { id: "line_u_8", personalityId: pid };
  Names.assignLineFor(ninth, used);
  const maxUse = Math.max(...p.lines.map((_, i) => used.filter(u => u === pid + ":" + i).length));
  ok("第九人：池用尽后回退到重复 1 次的句子（不报错/不超高）", used.indexOf(ninth.lineId) >= 0 && maxUse === 1, ninth.lineId);
  ok("非法 lineId 回退该谈吐第 1 句", Names.lineOf({ personalityId: pid, lineId: "bad_id" }) === p.lines[0]);
  ok("缺失 lineId 回退该谈吐第 1 句", Names.lineOf({ personalityId: pid }) === p.lines[0]);
  ok("未知谈吐安全回退非空", typeof Names.lineOf({ personalityId: "no_such_pid" }) === "string" && Names.lineOf({ personalityId: "no_such_pid" }).length > 0);
  const quiet = Names.personalityById("quiet");
  ok("quiet 含纯动作句（括号包起，不加说话引号）", quiet.lines.some(t => /^（.*）$/.test(t)));
  const leg = [{ id: "m_9", personalityId: pid }, { id: "m_1", personalityId: pid }, { id: "m_5", personalityId: pid }];
  Names.ensureLines(leg);
  const sorted = leg.slice().sort((a, b) => String(a.id).localeCompare(String(b.id)));
  ok("旧成员按稳定 ID 顺序分配一次：第一人保留 :0", sorted[0].lineId === pid + ":0");
  ok("旧成员同谈吐三人句不重复", new Set(leg.map(m => m.lineId)).size === 3, leg.map(m => m.lineId));
  const snapL = JSON.stringify(leg);
  Names.ensureLines(leg);
  ok("ensureLines 幂等（二次不重排）", JSON.stringify(leg) === snapL);
}

// ============================================================
// 3) 固定成员 ID 确定性抽取：六职业 × 五档（品质/性格轮换）× 抽样
// ============================================================
{
  const seenGoals = new Set();
  const perRoleIdeal = {};
  for (const role of Npc.CAREER_KEYS) {
    perRoleIdeal[role] = new Set();
    for (let q = 0; q < 5; q++) {
      for (const pid of Names.PERSONALITIES.map(p => p.id)) {
        const memberId = "probe_" + role + "_" + q + "_" + pid;
        const c = {
          personalityId: pid,
          role,
          traits: [pid],
          passion: { [Npc.CAREER_SKILLS[role][q % Npc.CAREER_SKILLS[role].length]]: "major" },
          skills: {},
        };
        const g1 = Npc.rollGoalsFor(memberId, c);
        const g2 = Npc.rollGoalsFor(memberId, c);
        assert.deepEqual(g1, g2);
        assert.equal(g1.length, 3);
        assert.deepEqual([...g1.map(g => g.cat)], ["wish", "ideal", "aspiration"]);
        for (const g of g1) {
          assert.ok(Npc.GOAL_BY_ID[g.id], "unknown goal " + g.id);
          assert.equal(g.done, false);
          assert.equal(g.reward, undefined);
          seenGoals.add(g.id);
        }
        assert.equal(Npc.GOAL_BY_ID[g1[1].id].career, role);
        perRoleIdeal[role].add(g1[1].id);
        const bWish = Npc.GOAL_BY_ID[g1[0].id].behavior, bIdeal = Npc.GOAL_BY_ID[g1[1].id].behavior, bAsp = Npc.GOAL_BY_ID[g1[2].id].behavior;
        assert.ok(bAsp !== bWish && bAsp !== bIdeal, "aspiration behavior duplicate in " + memberId + " " + [bWish, bIdeal, bAsp].join(","));
      }
    }
  }
  ok("六职业 × 五档 × 12 谈吐：固定 ID 抽取确定性、三项齐全且无 reward 字段", true, { combos: 6 * 5 * 12 });
  ok("六职业 × 五档覆盖到 47 项目标的 ≥40 项", seenGoals.size >= 40, seenGoals.size);
  ok("每个职业均抽到本职业 4 项职业理想", Npc.CAREER_KEYS.every(r => perRoleIdeal[r].size === 4),
    Object.fromEntries(Npc.CAREER_KEYS.map(r => [r, perRoleIdeal[r].size])));
  // 权重验证：miser 词条把「第一桶金」权重 ×3
  let baseGold = 0, miserGold = 0;
  for (let i = 0; i < 400; i++) {
    const c0 = { personalityId: "stoic", role: "mine", traits: [], passion: {}, skills: {} };
    const c1 = { personalityId: "stoic", role: "mine", traits: ["miser"], passion: {}, skills: {} };
    if (Npc.rollGoalsFor("w_" + i, c0)[0].id === "wish_first_gold") baseGold++;
    if (Npc.rollGoalsFor("w_" + i, c1)[0].id === "wish_first_gold") miserGold++;
  }
  ok("守财奴词条显著偏向「第一桶金」（400 固定种子）", miserGold > baseGold, { baseGold, miserGold });
}
{
  const allPots = new Set();
  for (const role of Npc.CAREER_KEYS) {
    const seen = new Set();
    for (let i = 0; i < 40; i++) {
      const p = Npc.rollPotentialFor("pot_" + role + "_" + i, role);
      assert.ok(p && p.unlocked === false);
      assert.equal(Npc.POTENTIAL_BY_ID[p.id].career, role);
      seen.add(p.id);
      allPots.add(p.id);
    }
    assert.equal(seen.size, 3, role);
  }
  ok("潜能：每职业 3 项均可达、全 18 项覆盖", allPots.size === 18, allPots.size);
}

// ============================================================
// 4) 赠礼：确认时原子扣库存、库存不足不扣、重复不可再扣
// ============================================================
{
  const s = Engine.State.defaultState(1700000000000, Data);
  const m = s.members[0];
  m.goals = [{ id: "wish_first_gold", cat: "wish", name: "第一桶金", done: false }];
  m.potential = { id: Npc.potentialsOfCareer(m.profile.role)[0].id, unlocked: false };
  Npc.recomputeGoalXp(m);
  s.res.credits = 25000;
  const r1 = Npc.completeGift(s, m, "wish_first_gold");
  ok("赠礼 20,000 星币成功且原子扣除", r1.ok && s.res.credits === 5000 && m.goals[0].done === true, { credits: s.res.credits });
  ok("赠礼完成重算 goalXp ×1.1", Math.abs(m.mods.goalXp - 1.1) < 1e-9, m.mods.goalXp);
  const r2 = Npc.completeGift(s, m, "wish_first_gold");
  ok("重复赠礼被拒绝且不再扣款", !r2.ok && s.res.credits === 5000, r2.err || r2.reason);
  m.goals = [{ id: "wish_first_gold", cat: "wish", name: "第一桶金", done: false }];
  m.mods.goalXp = 1;
  s.res.credits = 100;
  const gi = Npc.giftInfo(s, m, m.goals[0]);
  const r3 = Npc.completeGift(s, m, "wish_first_gold");
  ok("库存不足：不扣款、不完成", !gi.ok && !r3.ok && s.res.credits === 100 && m.goals[0].done === false);
  m.goals = [{ id: "wish_collect", cat: "wish", name: "收藏爱好", done: false, item: "art_i_common_a" }];
  s.archaeology = s.archaeology || {};
  s.archaeology.artifacts = { art_i_common_a: 2 };
  const r4 = Npc.completeGift(s, m, "wish_collect");
  ok("古物赠礼：扣 1 件且保留余量", r4.ok && s.archaeology.artifacts.art_i_common_a === 1 && m.goals[0].done === true,
    { left: s.archaeology.artifacts.art_i_common_a });
}

// ============================================================
// 5) 潜能：与词条同类合并、重算幂等不累加；三防上限变化不免费回血
// ============================================================
{
  const s = Engine.State.defaultState(1700000000000, Data);
  const Traits = Engine.State.Traits;
  const z = s.members[1];
  z.assignment = null;
  const pot = Npc.potentialsOfCareer(z.profile.role)[0];
  z.potential = { id: pot.id, unlocked: false };
  Traits.applyProfile(z, z.profile);
  const before = JSON.parse(JSON.stringify(z.mods));
  z.potential.unlocked = true;
  Traits.applyProfile(z, z.profile);
  const once = JSON.parse(JSON.stringify(z.mods));
  let effOk = true;
  for (const k in pot.effects) if (Math.abs((once[k] || 0) - ((before[k] || 0) + pot.effects[k])) > 1e-9) effOk = false;
  ok("觉醒潜能效果合并进 mods（加在词条基础值上）", effOk, { pot: pot.id, effects: pot.effects });
  Traits.applyProfile(z, z.profile);
  ok("反复 applyProfile 不累加潜能（幂等）", JSON.stringify(z.mods) === JSON.stringify(once));

  const w = s.members[2];
  w.assignment = null;
  w.potential = { id: "pot_unyielding", unlocked: true };
  Traits.applyProfile(w, w.profile);
  const cap = Data.Ships.maxHpOf(w, s);
  const capped = Npc.noFillCap(w, s, cap);
  let fillOk = true;
  for (const k of ["shield", "armor", "structure"]) {
    const ratio = (1 + (w.mods.hp - 0.10)) / (1 + w.mods.hp);
    if (Math.abs(capped[k] - cap[k] * ratio) > 0.002) fillOk = false;
  }
  ok("不屈意志上限 +10%：满血补层扣除潜能增量（不免费回血）", fillOk, { capShield: cap.shield, cappedShield: capped.shield });

  const a = s.members[0];
  a.potential = { id: "pot_earth_child", unlocked: true };
  a.assignment = { type: "mine", nodeId: "node_0" };
  const actMine = Npc.potentialActive(a, s);
  a.assignment = { type: "station", slotType: "invent" };
  const actIdle = Npc.potentialActive(a, s);
  ok("潜能作用域：采矿岗生效、科研岗未生效", actMine === true && actIdle === false, { actMine, actIdle });
}

// ============================================================
// 6) 旧档迁移：0/1/2/3 项完成、幂等、3/3 直接觉醒
// ============================================================
{
  const base = Engine.State.defaultState(1700000000000, Data);
  const proto = base.members[0];
  const fakeState = { reports: [] };
  const cases = [[false, false, false], [true, false, false], [true, true, false], [true, true, true]];
  for (const flags of cases) {
    const want = flags.filter(Boolean).length;
    const mm = JSON.parse(JSON.stringify(proto));
    mm.id = "old_probe_" + want;
    delete mm.goalStats; delete mm.lineId; delete mm.potential;
    for (const k in mm.skills) mm.skills[k] = 0;
    mm.milestones = [];
    mm.merit = 0;
    mm.goals = flags.map((d, i) => ({
      type: ["visit", "bindShip", "giveItem"][i],
      target: i === 0 ? "region_1" : (i === 1 ? 2 : "credits"),
      targetName: "星域一", targetTier: 2, done: d,
    }));
    Npc.migrateMember(fakeState, mm);
    Npc.recomputeGoalXp(mm);
    assert.equal(mm.goals.length, 3);
    assert.equal(Npc.doneCount(mm), want, "done count " + want);
    assert.equal(mm.goals.slice(0, want).every(g => g.cat === "legacy" && g.done === true), true);
    assert.equal(mm.goals.slice(want).every(g => g.cat !== "legacy" && !!Npc.GOAL_BY_ID[g.id] && g.done === false), true);
    assert.ok(mm.potential && Npc.POTENTIAL_BY_ID[mm.potential.id]);
    assert.ok(mm.goalStats && typeof mm.goalStats.workSec === "number");
    assert.equal(mm.potential.unlocked, want >= 3);
    const snap = JSON.stringify(mm);
    Npc.migrateMember(fakeState, mm);
    assert.equal(JSON.stringify(mm), snap, "migrate idempotent " + want);
  }
  ok("旧档 0/1/2/3 项迁移：保留原完成数为 legacy 占前槽、未完成槽补齐、3/3 直接觉醒、二次迁移字节一致", true);
}

// ============================================================
// 7) 招募候选 → 签约 → 存读档：志向/潜能/台词不重抽、不漂移
// ============================================================
{
  const s = Engine.State.defaultState(1700000000000, Data);
  Engine.Recruit.ensureRecruitState(s, Data, 1700000000000);
  s.res.credits = 1e9; s.res.lp = 1e6;   // 保证签约价可支付（回收自由名额外的递增签约费）
  const rs = Engine.Recruit.getState(s);
  ok("招募候选 3 人且各自带志向/潜能/台词", rs.candidates.length === 3 &&
    rs.candidates.every(c => Array.isArray(c.goals) && c.goals.length === 3 && c.potential && c.potential.id && c.lineId));
  const picked = rs.candidates[0];
  const preview = JSON.stringify({ goals: picked.goals, potential: picked.potential, lineId: picked.lineId });
  const r = Engine.Recruit.recruit(s, picked.id);
  ok("签约成功写入名册且志向/潜能/台词原样带入", r.ok && s.members.indexOf(picked) >= 0 &&
    JSON.stringify({ goals: picked.goals, potential: picked.potential, lineId: picked.lineId }) === preview);
  const snap1 = JSON.stringify(s.members.map(m => ({ id: m.id, goals: m.goals, potential: m.potential, lineId: m.lineId, goalXp: m.mods.goalXp })));
  const loaded = JSON.parse(JSON.stringify(s));
  Core.normalize(loaded);
  const snap2 = JSON.stringify(loaded.members.map(m => ({ id: m.id, goals: m.goals, potential: m.potential, lineId: m.lineId, goalXp: m.mods.goalXp })));
  ok("读档后志向/潜能/台词/goalXp 完全一致（不重抽）", snap1 === snap2);
  Core.normalize(loaded);
  const snap3 = JSON.stringify(loaded.members.map(m => ({ id: m.id, goals: m.goals, potential: m.potential, lineId: m.lineId, goalXp: m.mods.goalXp })));
  ok("连续读档两次结果一致", snap2 === snap3);
}


// 走真实结算入口，避免只检查手填的计数器。
function stationed(type, extra={}) {
  const s=Engine.State.defaultState(1700000000000,Data);
  Engine.Base.normalize(s);
  const m=s.members[0];
  const unit=s.base.modules.installed.find(e=>s.base.modules.owned.some(x=>x.id===e.moduleId&&x.type===type));
  m.assignment={type:"station",slotType:type,slotId:unit.slotId,nodeId:s.base.nodeId,...extra};
  m.status="stationed";
  m.goals=[{id:"wish_work",cat:"wish",done:false}];
  return s;
}
function advanceCopy(s, steps) {
  const c=JSON.parse(JSON.stringify(s));
  for (const seconds of steps) Engine.Settle.settle(c,c.lastSeen+seconds*1000);
  return c;
}
const close=(a,b)=>Math.abs(a-b)<0.001;
for (const repeat of [1,2]) {
  const s=stationed("smelt"), m=s.members[0];
  Npc.ensureStats(m).workSec=14300;
  s.res.fe_ore=1;
  const P=Engine.Production;
  assert.ok(P.enqueue(s,"smelt","smelt_fe_alloy",repeat).ok);
  const it=s.base.industry.smeltQueue[0];
  it.startedAt=s.lastSeen;
  const duration=P.processQueue(s,"smelt",s.lastSeen,Engine.Base.powerMult(s),it);
  const long=advanceCopy(s,[3600]), split=advanceCopy(s,[3,12,3585]);
  for(const c of [long,split]){
    const x=c.members[0];
    assert.equal(c.base.industry.smeltQueue.length,0);
    assert.ok(c.res.fe_alloy>s.res.fe_alloy);
    assert.ok(close(x.goalStats.industrySec,duration));
    assert.ok(close(x.goalStats.workSec,14300+duration));
    assert.equal(x.mods.goalXp,1);
  }
  ok(repeat===1?"单笔冶炼只计到完工，离线和分段一致":"续批缺料保留首批工时，不提前完成心愿",true);
  const dry=JSON.parse(JSON.stringify(s));
  Engine.Base.setFuel(dry,0);
  ok("断油按实际在岗时长计算",close(advanceCopy(dry,[120]).members[0].goalStats.industrySec,duration/0.3));
}
{
  const s=stationed("smelt");
  ok("空队列不计工时",advanceCopy(s,[3600]).members[0].goalStats.workSec===0);
}
{
  const s=stationed("dock",{duty:"maintain"}), ships=s.members.slice(1);
  for(const [i,x] of ships.entries()){
    x.hp=Data.Ships.maxHpOf(x,s);
    x.hp.shield-=10+i;
    x.status="repairing";
  }
  const eta=Math.max(...ships.map(x=>Engine.Repair.repairETA(x,s)));
  const c=advanceCopy(s,[600]);
  ok("并行维修按最长作业时段，次数归维修员",eta>0&&close(c.members[0].goalStats.workSec,eta)&&c.members[0].goalStats.repairs===2&&c.members[1].goalStats.repairs===0);
}
{
  const s=stationed("invent");
  s.tech.levels.combat_theory=1;
  s.res.credits=1e9;
  const job=Engine.Tech.start(s,"bounty_1",s.lastSeen);
  assert.ok(job.ok);
  const duration=(job.endsAt-s.lastSeen)/1000;
  const c=advanceCopy(s,[duration+100]);
  ok("研究完成后不累计空闲时长",!c.tech.active&&close(c.members[0].goalStats.workSec,duration));
}
{
  const s=stationed("habitat",{trainSkill:"mining"});
  Npc.ensureStats(s.members[0]).workSec=14340;
  const a=advanceCopy(s,[120]).members[0],b=advanceCopy(s,[60,60]).members[0];
  ok("演训跨越经验门槛，离线与分段一致",a.mods.goalXp===1.1&&close(a.skills.mining,b.skills.mining));
}
console.log("\nALL PASS " + pass + " checks");
