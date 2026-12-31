/* 深空星疆 · 死亡空间引擎（engine/deathspace.js）
 *
 * 2026-11-27：1 代死亡空间（DED 2/10~10/10，16 副本）复刻。A3 方案 = 独立状态机 +
 *   自动续本 + 整本闭式折叠。核心原则：
 *
 * ① 完全独立于普通 20 波引擎：普通据点走 Combat.advance（state.combatWave[nodeId] 循环），
 *    死亡空间走本文件的 dsRuns[nodeId]（3~6 波有限副本，打穿 final 出本）。两套状态零交叉。
 * ② O(1) 离线契约：一本期望 = 3~6 波的闭式之和（waveOutcomeOfFleet），k 本一次乘除算完，
 *    循环次数与离线时长无关。受钥匙数 / 血池 / 弹药 / 燃料四道闸门约束。
 * ③ 逐波真仿真只在焦点 + dt≤6s 时发生（复用 advanceCore 单波原语，注入自定义 fleet）。
 * ④ 逐敌状态写进独立键 stateKey = "ds@" + nodeId，绝不污染同节点普通据点。
 *
 * 数据来源：data/deathspace.js（16 副本，逐值照搬 1 代 combat.js DEATHSPACE_DATABASE）。
 * 编队：data/pirates.js fleetForSite()（1 代 systems/combat.js buildDeathspaceWave 原式）。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    var NSK = root.NSK || (root.NSK = {});
    NSK.Engine = NSK.Engine || {};
    NSK.Engine.DeathSpace = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function gameNow(state) {
    const GT = typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.GameTime;
    return GT && GT.now ? GT.now(state) : Date.now();
  }

  const RESERVE_DEFAULT = 1;        // 钥匙保留阈值：默认留 1 把（防止刷光后连最低档都进不去）
  const DS_GUARD = 64;              // 单本逐波硬闸（3~6 波，64 远够）
  const MAX_RESUME = 512;           // A3 自动续本单次结算的副本数上限（成本硬顶）

  function _D() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
  }
  function _E() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
  }
  function _rareDropMult(state) {
    const E = _E();
    const A = E && E.AdFree;
    const value = A && A.perkMultiplier ? Number(A.perkMultiplier(state, "rareDrop")) : 1;
    return Number.isFinite(value) && value > 0 ? value : 1;
  }
  // 植入体掉落（2026-11-29，1 代固定 5% / 仅 6/10 三处）。确定性种子：
  // rngSeed ^ siteId 哈希 ^ 已清本数 —— 在线逐本与离线折叠走同一序列，不出现「挂机回来白给/白不给」。
  function _impDrop(state, siteId, books, chanceMult) {
    const E = _E();
    const IM = E ? E.Implants : null;
    if (!IM) return null;
    const seed = ((Number(state && state.rngSeed) || 0) ^ _hashStr(String(siteId))
      ^ Math.imul((Number(state.dsClears && state.dsClears[siteId]) || 0) + 1, 0x9E3779B1)) >>> 0;
    const rng = (window.NSK && window.NSK.Core && window.NSK.Core.makeRng) ? window.NSK.Core.makeRng(seed) : null;
    if (!rng) return null;
    return books > 1 ? IM.dropDeathspaceMany(state, siteId, books, rng, chanceMult)
      : IM.dropDeathspace(state, siteId, rng, chanceMult);
  }
  function _hashStr(s) {
    let h = 0x811c9dc5 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h >>> 0;
  }
  // 校准核心/改良协议的**真键**：site.coreMaterial 只是中文显示名，绝不能当 state.res 键
  // （会被 store.js 的 ALL 白名单清洗删掉）。键由 faction+dedTier 派生，与 Resources.DS_MAT 对齐。
  function _dsMatKey(site, kind) {
    const D = _D();
    const R = D && D.Resources;
    if (!R || typeof R.dsMatKey !== "function" || !site) return null;
    return R.dsMatKey(site.faction, site.dedTier, kind);
  }

  // 泰坦原矿产出（2026-11-29 补死链）：1 代是「虫洞采集」，本作虫洞按用户指令延后，
  // 而 star_corpse_titanium / phase_iridium_core 原本零产出、被 3 条冶炼配方 + tier≥5 舰船强化消耗
  // ⇒ 泰坦整链（合金→9 部件→3 总成→泰坦舰）玩家永远走不通。改由终局死亡空间清场固定产出：
  //   8/10 三处 → 40 / 30；10/10 先驱 → 80 / 60。
  // ⚠️ 数值为**提议值待标定**。算式（由 _titan_probe 用真实配方递归展开校验）：
  //   1 艘泰坦 = 165 结构合金 + 195 相能合金 + 84 复合板
  //   ⇒ 星骸 165×3+84 = 579、相位 195×3+84 = 669（recipes.js:43-45,93-105 + ships.js:81）。
  //   当前参数下主刷 8/10 约 15 / 23 次清场、主刷 10/10 约 8 / 12 次。
  // ⚠️ 10/10 先驱站点（precursor_ded_10_10，band 0）当前 UI 判定为「暂未开放」，
  //    该档掉落等底层深渊星带开放后自动生效，不是死代码，别删。
  const TITAN_ORE_DROP = {
    8: { star_corpse_titanium: 40, phase_iridium_core: 30 },
    10: { star_corpse_titanium: 80, phase_iridium_core: 60 },
  };
  function titanOreOf(site, books) {
    const t = TITAN_ORE_DROP[site && site.dedTier];
    if (!t) return null;
    const n = Math.max(1, Number(books) || 1);
    const out = {};
    for (const k in t) out[k] = t[k] * n;
    return out;
  }
  // ================================================================
  // 签名装掉落（1 代 systems/combat.js:1147-1157 的实际生效分支）
  //   ⚠ 1 代 `rollDeathspaceSignatureDrops`（:826）是「逐件 2%」的死代码，全仓零调用；
  //     真正跑的是 resolveCombatEnemyDefeat 里「每次 boss 击杀掷 1 次 2%，中了 6 选 1」。
  //     这里照搬生效口径，不照搬死代码。
  //   本作库存 = id→数量计数池（1 代是 instances[]），故发进 state.equipment；
  //   fitEquipment 从该池扣 1 建实例，Θ 型 inputEquipment 也扣同一池，语义等价。
  //   确定性种子与 _impDrop 同构：rngSeed ^ siteHash ^ 第几本（1-based），
  //   在线逐本与离线折叠 k 本走同一序列，不会「挂机回来白给 / 白不给」。
  // ================================================================
  const SIG_DROP_CHANCE = 0.02;
  function dropSignature(state, site, fromClear, count, chanceMult) {
    if (!site || site.dedTier !== 10) return null;
    const D = _D();
    const ids = (D && D.Equipment && D.Equipment.SIGNATURE_DROP_IDS) || null;
    if (!ids || !ids.length || !(count > 0)) return null;
    const CORE = (typeof window !== "undefined" && window.NSK) ? window.NSK.Core : null;
    if (!CORE || typeof CORE.makeRng !== "function") return null;
    const out = {};
    const pool = state.equipment || (state.equipment = {});
    const chance = Math.min(1, SIG_DROP_CHANCE * Math.max(1, Number(chanceMult) || 1));
    for (let i = 0; i < count; i++) {
      const idx = Math.max(1, (Number(fromClear) || 1) + i);
      const seed = ((Number(state && state.rngSeed) || 0) ^ _hashStr(String(site.id))
        ^ Math.imul(idx, 0x9E3779B1)) >>> 0;
      const rng = CORE.makeRng(seed);
      if (rng() >= chance) continue;
      const id = ids[Math.floor(rng() * ids.length) % ids.length];
      pool[id] = (pool[id] || 0) + 1;
      out[id] = (out[id] || 0) + 1;
    }
    return Object.keys(out).length ? out : null;
  }

  function _siteById(id) {
    const D = _D();
    return (D && D.DeathSpace && D.DeathSpace.byId) ? D.DeathSpace.byId(id) : null;
  }
  function _siteForNode(state, nodeId) {
    const D = _D();
    if (!D || !D.Raids || !state.starMap) return null;
    const raid = D.Raids.raidAt(state.starMap, nodeId);
    if (!raid) return null;
    return (D.DeathSpace && D.DeathSpace.siteFor)
      ? D.DeathSpace.siteFor(raid.band, raid.faction) : null;
  }

  function ensure(state) {
    if (!state.dsRuns || typeof state.dsRuns !== "object") state.dsRuns = {};
    if (!state.dsClears || typeof state.dsClears !== "object") state.dsClears = {};
    if (typeof state.dsTicketReserve !== "number") state.dsTicketReserve = RESERVE_DEFAULT;
    if (!state.stats) state.stats = {};
    if (!state.stats.deathspace) state.stats.deathspace = { clears: 0, waves: 0, lastSite: null };
    return state;
  }

  function ticketCount(state, ticket) {
    return Math.max(0, Number(state.res && state.res[ticket]) || 0);
  }
  function reserveOf(state) {
    return Math.max(0, Math.floor(Number(state.dsTicketReserve) || 0));
  }
  function setReserve(state, n) {
    ensure(state);
    state.dsTicketReserve = Math.max(0, Math.min(99, Math.round(Number(n) || 0)));
    return state.dsTicketReserve;
  }
  function spendTicket(state, ticket) {
    if (!state.res) return false;
    if (ticketCount(state, ticket) <= 0) return false;
    state.res[ticket] = ticketCount(state, ticket) - 1;
    return true;
  }

  // ★ 2026-12-24 与一代一致：死亡空间入口只校验副本 + 通行密钥，与星带派遣彻底解耦。
  //   参战成员由面板单独勾选传入（与战斗一样单独选人）；一人同时只干一份工——
  //   进本时把所选成员从原岗位撤下并改派到本副本，出本后还原原岗位。
  function canEnter(state, nodeId) {
    ensure(state);
    const site = _siteForNode(state, nodeId);
    if (!site || !site.ticket) return { ok: false, reason: "本星系无对应死亡空间" };
    const have = ticketCount(state, site.ticket);
    const need = 1 + reserveOf(state);
    if (have < need) return { ok: false, reason: "通行密钥不足（需 " + need + "，保留 " + reserveOf(state) + "）", site: site, have: have, need: need };
    return { ok: true, site: site };
  }

  // 进入副本：按面板单独勾选的名单扣 1 钥匙、把成员从原岗位撤下改派到本副本（保存原岗位快照）。
  function enter(state, nodeId, memberIds) {
    const chk = canEnter(state, nodeId);
    if (!chk.ok) return chk;
    const site = chk.site;
    ensure(state);
    if (state.dsRuns[nodeId]) return { ok: false, reason: "本星系已在死亡空间中" };
    const ids = [...new Set(memberIds || [])];
    if (!ids.length) return { ok: false, reason: "请先选择参战成员" };
    const E = _E();
    const cap = (E && E.Combat && E.Combat.squadCapacity) ? E.Combat.squadCapacity(state)
      : (E && E.Dispatch && E.Dispatch.squadCapOf ? E.Dispatch.squadCapOf(state) : 99);
    if (ids.length > cap) return { ok: false, reason: "编制上限 " + cap + " 人" };
    const workers = [];
    for (const id of ids) {
      const m = (state.members || []).find(x => x.id === id);
      if (!m || m.destroyed || m.pendingHull) return { ok: false, reason: "所选成员不可用（需未阵亡且已配船）" };
      if (m.shipRepairing || m.status === "repairing") return { ok: false, reason: "该舰船正在维修，无法出战" };
      if (m.assignment && m.assignment.mode) return { ok: false, reason: "所选成员正在执行其它副本任务" };
      workers.push(m);
    }
    if (!spendTicket(state, site.ticket)) return { ok: false, reason: "扣密钥失败" };
    for (const m of workers) {
      m._dsPrevAssignment = m.assignment ? Object.assign({}, m.assignment) : null;
      m._dsPrevStatus = m.status;
      m.assignment = Object.assign({}, m.assignment || {}, { type: "combat", nodeId: nodeId, mode: "deathspace" });
      m.status = "dispatched";
    }
    state.dsRuns[nodeId] = {
      siteId: site.id,
      ticket: site.ticket,
      ticketPaid: true,
      wave: 1,
      clears: 0, // 本次入场独立计数，自动续本时保留
      crew: workers.map(m => m.id),
      startedAt: gameNow(state),
    };
    if (state.stats.deathspace) state.stats.deathspace.lastSite = site.id;
    globalThis.window?.NSK?.Engine?.Achievements?.mark(state,"E26");
    return { ok: true, site: site, workers: workers.length };
  }

  // 主动撤离：退还**未打波次**不现实（逐波已结算），按 1 代「失败/撤离不返还」——成员还原原岗位。
  function leave(state, nodeId, reason) {
    ensure(state);
    const run = state.dsRuns[nodeId];
    if (!run) return null;
    delete state.dsRuns[nodeId];
    const dk = "ds@" + nodeId;
    if (state.combatEnemies) delete state.combatEnemies[dk];
    for (const m of (state.members || [])) {
      if (m.assignment && m.assignment.nodeId === nodeId && m.assignment.mode === "deathspace") {
        if (m._dsPrevAssignment) {
          m.assignment = m._dsPrevAssignment;
          m.status = m._dsPrevStatus || (m.assignment ? "dispatched" : "idle");
        } else {
          delete m.assignment.mode;
        }
      }
      delete m._dsPrevAssignment;
      delete m._dsPrevStatus;
    }
    return { reason: reason || "撤离", siteId: run.siteId, wave: run.wave };
  }

  // 据点精英/BOSS 掉落通行密钥（1 代 ticketChances 各 5%）。
  // kills: {normal, elite, boss}；faction/band 用于只掉「本 band 本势力」的那一种副本钥匙。
  // ⚠️ 掉率逐值照搬 1 代，不入 ALL 之外的键；掉落直接写 state.res。
  function dropTickets(state, kills, faction, band, rng, dropMult, rareMult) {
    ensure(state);
    const D = _D();
    if (!D || !D.DeathSpace || !D.DeathSpace.SITES || !kills) return 0;
    const roll = (typeof rng === "function") ? rng : Math.random;
    // ★ 12-04 精英难度：通行密钥同吃 drop ×1.2（1 代 combat.js:679 `value >= chance * getEliteDropMult`）。
    const em = (Number(dropMult) > 0) ? Number(dropMult) : 1;
    const rm = Math.max(1, Number(rareMult) || 1);
    let got = 0;
    for (const site of D.DeathSpace.SITES) {
      if (site.band !== band || site.faction !== faction) continue;
      if (!site.ticket) continue;
      const ch = site.ticketChances || {};
      let n = 0;
      const ek = Math.max(0, Number(kills.elite) || 0);
      const bk = Math.max(0, Number(kills.boss) || 0);
      for (let i = 0; i < ek; i++) if (roll() < Math.min(1, Math.min(1, (ch.elite || 0) * rm) * em)) n++;
      for (let i = 0; i < bk; i++) if (roll() < Math.min(1, Math.min(1, (ch.boss || 0) * rm) * em)) n++;
      if (n > 0) {
        state.res[site.ticket] = ticketCount(state, site.ticket) + n;
        got += n;
      }
    }
    return got;
  }

  // 二项抽样：把「期望件数」按 n 次伯努利还原成真实件数（保签名装/校准核心的真实分布）。
  function binomial(expected, p, rng) {
    const mu = Math.max(0, Number(expected) || 0);
    if (mu <= 0) return 0;
    const prob = Math.max(1e-9, Math.min(1, Number(p) || 0));
    const n = Math.max(1, Math.round(mu / prob));
    const roll = (typeof rng === "function") ? rng : Math.random;
    let k = 0;
    for (let i = 0; i < n; i++) if (roll() < prob) k++;
    return k;
  }

  // 两条路径共用逐层抽取。这里只记账，资源由 Settle 统一发放一次。
  function rollLayerDrops(drops, site, index, eliteMult, rareMult) {
    const wave = site.waves[index];
    if (!wave) return;
    const mult = eliteMult > 0 ? eliteMult : 1;
    const rare = Math.max(1, Number(rareMult) || 1);
    function roll(kind, chance) {
      if (!(chance > 0) || Math.random() >= Math.min(1, Math.min(1, chance * rare) * mult)) return;
      const key = _dsMatKey(site, kind);
      if (key) drops[key] = (drops[key] || 0) + 1;
    }
    roll("core", wave.coreChance);
    roll("proto", site.protocolChance);
  }

  // ===== 探针掉落（2026-11-27 P6）=====
  // 1 代 rollDeathspaceProbeDrops：boss 用 bossChance、其余用 normalChance(=boss×0.25)，
  // 每只击杀独立掷骰，中则入 probe:<id> qty 支。本作探针存 state.archaeology.probes[id]
  // （不是 state.res，resources.js 的 probe: 只做显示名解析）。
  // kills: { normal, elite, boss }；site 决定掉哪种探针。返回 { probeId: 支数 } 供账本/战报。
  function rollProbeDrops(state, site, kills, rng, chanceMult) {
    const roll = (typeof rng === "function") ? rng : Math.random;
    const got = {};
    if (!state || !site || !kills) return got;
    const D = _D();
    const cfgs = (D && D.DeathSpace && D.DeathSpace.probeDropsFor) ? D.DeathSpace.probeDropsFor(site) : [];
    if (!cfgs.length) return got;
    if (!state.archaeology || typeof state.archaeology !== "object") {
      // 引擎侧兜底：正常启动 store.ensure 已建，这里只防探针模块被独立调用。
      state.archaeology = { probes: {}, artifacts: {}, vouchers: {}, protocols: {} };
    }
    if (!state.archaeology.probes || typeof state.archaeology.probes !== "object") state.archaeology.probes = {};
    const probes = state.archaeology.probes;
    const rare = Math.max(1, Number(chanceMult) || 1);
    const bk = Math.max(0, Math.floor(Number(kills.boss) || 0));
    // 1 代普通小怪才是数量主体：非 boss 一律按 normalChance（含 elite，1 代此处无 elite 档）。
    const nk = Math.max(0, Math.floor(Number(kills.normal) || 0))
      + Math.max(0, Math.floor(Number(kills.elite) || 0));
    for (const c of cfgs) {
      if (!c || !c.probe) continue;
      let n = 0;
      for (let i = 0; i < bk; i++) if (roll() < Math.min(1, (c.bossChance || 0) * rare)) n += (c.qty || 1);
      for (let i = 0; i < nk; i++) if (roll() < Math.min(1, (c.normalChance || 0) * rare)) n += (c.qty || 1);
      if (n > 0) {
        probes[c.probe] = (probes[c.probe] || 0) + n;
        got[c.probe] = (got[c.probe] || 0) + n;
      }
    }
    return got;
  }

  // 折叠路径探针掉落：整本击杀构成 = ΣescortNormal 小怪 + waves.length 个 boss，
  // k 本期望件数 → binomial 二项抽样，保真实分布且与 k（离线时长）线性、循环次数不随 dt 增长
  // （binomial 的 n = 期望/概率，副本最多 6 波、k 受 512 本硬顶，恒定有界）。
  function foldProbeDrops(state, site, booksFolded, rng, chanceMult) {
    const roll = (typeof rng === "function") ? rng : Math.random;
    const got = {};
    if (!state || !site || !(booksFolded > 0)) return got;
    const D = _D();
    const cfgs = (D && D.DeathSpace && D.DeathSpace.probeDropsFor) ? D.DeathSpace.probeDropsFor(site) : [];
    if (!cfgs.length) return got;
    if (!state.archaeology || typeof state.archaeology !== "object") state.archaeology = { probes: {} };
    if (!state.archaeology.probes || typeof state.archaeology.probes !== "object") state.archaeology.probes = {};
    const probes = state.archaeology.probes;
    const rare = Math.max(1, Number(chanceMult) || 1);
    let mobsPerBook = 0;
    for (const w of site.waves) mobsPerBook += Math.max(0, Math.round(w.escortNormal || 0));
    const bossPerBook = Math.max(0, (site.waves || []).length);   // 每波 1 个 leader
    for (const c of cfgs) {
      if (!c || !c.probe) continue;
      const bossChance = Math.min(1, (c.bossChance || 0) * rare);
      const normalChance = Math.min(1, (c.normalChance || 0) * rare);
      const nBoss = binomial(bossPerBook * booksFolded * bossChance, bossChance, roll);
      const nMob = binomial(mobsPerBook * booksFolded * normalChance, normalChance, roll);
      const n = (nBoss + nMob) * (c.qty || 1);
      if (n > 0) {
        probes[c.probe] = (probes[c.probe] || 0) + n;
        got[c.probe] = (got[c.probe] || 0) + n;
      }
    }
    return got;
  }

  // 一本的闭式期望：Σ每波 waveOutcomeOfFleet + 弹药/承伤/耗时。
  // 每层按实际敌方编队重新计算命中和承伤。
  // 一本内逐层继承每艘船的血量。只复用整本结果，不要求维修机在每层结束时修满。
  function expectedBook(state, nodeId, P, site, mode) {
    const Combat = _E().Combat, Pirates = _D().Pirates;
    let units = P.units.map(u => ({id:u.id, hp:{...u.hp}}));
    const book = {sec:0, net:0, ammo:{laser:0,missile:0,cannon:0}, waves:site.waves.length,
      repFuel:0, repSec:0, kills:{normal:0,elite:0,boss:0,byType:{}}};
    for (let i=0; i<site.waves.length; i++) {
      const fleet = Pirates.fleetForSite(site, i+1);
      if (!fleet) return null;
      const wave = Combat.prepareNode(state,nodeId,"ds_wave_"+(i+1),{
        fleet, band:site.band, faction:site.faction, noLoot:true, stateKey:"ds@"+nodeId
      });
      if (!wave) return null;
      const result = Combat.waveOutcomeOfFleet(wave,wave.fleet,null,mode,units);
      if (!result || !(result.sec>0) || result.unitsAfter.some(u=>u.withdrew)) return null;
      units = result.unitsAfter;
      book.sec += result.sec;
      book.repFuel += result.repFuel;
      book.repSec += result.repSec;
      for (const ty of Combat.AMMO_TYPES) book.ammo[ty] += (wave.ammoRate[ty]||0)*result.sec;
      for (const enemy of fleet.ships||[]) {
        const kind = enemy.kind==="boss" ? "boss" : enemy.kind==="elite" ? "elite" : "normal";
        Combat.mergeKill(book.kills,enemy.type||null,kind,1);
      }
    }
    book.unitsAfter = units;
    for (const u of P.units) {
      const end = units.find(x=>x.id===u.id);
      for (const layer of ["shield","armor","structure"]) book.net += Math.max(0,u.hp[layer]-end.hp[layer]);
    }
    return book;
  }

  function advance(state, nodeId, dtSec, focus) {
    const E = _E();
    const Combat = E && E.Combat;
    ensure(state);
    const run = state.dsRuns[nodeId];
    const EMPTY = {
      waves: 0, credits: 0, rep: 0, damage: 0, fightSec: 0, fuelUsed: 0,
      ammoUsed: null, drops: null, probeDrops: null, signatureDrops: null, kills: { normal: 0, elite: 0, boss: 0 },
      wiped: false, allDry: false, simmed: false,
      dsClears: 0, dsTickets: 0, dsSpent: 0, siteId: run ? run.siteId : null,
      // 战斗技能经验账本（settle 的 grantCombatSkillXp 消费）：
      //   1 代副本战斗与普通战斗共用同一段经验循环，故这里必须与 Combat.advance 同形暴露。
      combatants: null, fuelPerVolley: 0, band: 0, difficulty: null,
      // ★ 12-06：维修账（与正常返回同形，settle 读不到就当 0）
      repSecBy: null, repSec: 0, repFuelUsed: 0,
    };
    if (!run || !Combat) return EMPTY;
    const site = _siteById(run.siteId);
    if (!site) return EMPTY;
    const dt = Math.max(0, dtSec || 0);
    const dk = "ds@" + nodeId;
    const mode = Combat.targetModeOf
      ? Combat.targetModeOf(state, nodeId)
      : "formation";

    // 用真实 nodeId prepare（成员筛选按 assignment.nodeId），注入首波 fleet 让 prepareNode 不依赖 raid 编队
    const firstFleet = (_D().Pirates && _D().Pirates.fleetForSite) ? _D().Pirates.fleetForSite(site, run.wave) : null;
    if (!firstFleet) return EMPTY;
    const ovBase = { fleet: firstFleet, band: site.band, faction: site.faction, noLoot: true, stateKey: dk };
    const P = Combat.prepareNode(state, nodeId, "ds_wave_" + run.wave, ovBase);
    if (!P) return EMPTY;
    const rareMult = _rareDropMult(state);

    const acc = {
      waves: 0, credits: 0, rep: 0, damage: 0, fightSec: 0, fuelUsed: 0,
      ammoUsed: {}, drops: {}, probeDrops: {}, signatureDrops: {}, kills: { normal: 0, elite: 0, boss: 0 },
      wiped: false, allDry: false, simmed: false,
      dsClears: 0, dsTickets: 0, dsSpent: 0, siteId: site.id,
      // 与 Combat.advance 同形：参战成员技能键 + 每齐射燃料 + 安等（供 settle 统一发战斗经验）
      combatants: P.combatants || null, fuelPerVolley: P.fuelPerVolley || 0, band: site.band,
      difficulty: P.elite || null,   // ★ 12-04：与 Combat.advance 同形，供 settle 发经验烈度
      // ★ 12-06：与 Combat.advance 同形暴露维修账（settle 的防御经验「修理动作 +1」要读它）。
      //   逐波路径填 {shield,armor,structure} 秒数；折叠路径只有三层合计（见下方 repSec）。
      repSecBy: null, repSec: 0, repFuelUsed: 0,
    };
    // ★ 12-06：维修燃料唯一扣费口。advanceCore 内部只扣**武器**那份（见 combat.js:2207），
    //   维修那份必须由调用方扣 —— 普通据点由 Combat.advance 扣，副本这里自己扣，
    //   否则副本内修理完全免费（并让「燃料耗尽即停火」对副本失效）。
    const spendRepairFuel = function (amount) {
      if (!(amount > 0) || !state.base) return;
      const B = E && E.Base;
      const now = (typeof state.base.fuel === "number") ? state.base.fuel : 0;
      const left = Math.max(0, now - amount);
      if (B && B.setFuel) B.setFuel(state, left); else state.base.fuel = left;
      acc.repFuelUsed += Math.min(amount, now);
      if (left <= 1e-9) acc.fuelStarved = true;
    };
    const absorb = function (r) {
      if (!r) return;
      acc.waves += r.waves || 0;
      acc.damage += r.damage || 0;
      acc.fightSec += r.fightSec || 0;
      if (r.simmed) acc.simmed = true;
      if (r.wiped) acc.wiped = true;
      if (r.allDry) acc.allDry = true;
      if (r.ammoUsed) for (const k in r.ammoUsed) acc.ammoUsed[k] = (acc.ammoUsed[k] || 0) + r.ammoUsed[k];
      if (r.killed && r.fleet) {
        // 探针掉落按本段真实击杀逐只掷（1 代原式）；账本只记数量，探针另有分支写 state.archaeology.probes。
        const segKills = { normal: 0, elite: 0, boss: 0 };
        for (const idx of r.killed) {
          const s = r.fleet.ships[idx];
          const k = s && s.kind === "boss" ? "boss" : (s && s.kind === "elite" ? "elite" : "normal");
          if (Combat.mergeKill) Combat.mergeKill(acc.kills, s && s.type ? s.type : null, k, 1);
          else acc.kills[k]++;
          segKills[k]++;
        }
        const pd = rollProbeDrops(state, site, segKills, Math.random, rareMult);
        for (const pid in pd) acc.probeDrops[pid] = (acc.probeDrops[pid] || 0) + pd[pid];
      }
    };
    const finishBook = function () {
      acc.dsClears++;
      run.clears = (run.clears || 0) + 1;
      const hullCoreChance = Math.min(1, (globalThis.window?.NSK?.Data?.Ships?.hullBonus?.(state,"ds") || 0) * rareMult);
      if (hullCoreChance > 0 && Math.random() < hullCoreChance) {
        const key=_dsMatKey(site,"core");
        if(key) acc.drops[key]=(acc.drops[key]||0)+1;
      }
      acc.rep += (site.waveLp || 1) * site.waves.length + (site.clearLpBonus || 0);
      state.dsClears[site.id] = (state.dsClears[site.id] || 0) + 1;
      if (state.stats.deathspace) {
        state.stats.deathspace.clears++;
        state.stats.deathspace.waves += site.waves.length;
      }
      // 植入体·舰构精通（1 代固定 5% / 仅 6/10 三处，清 1 本掷 1 次）
      const got = _impDrop(state, site.id, 1, rareMult);
      if (got) acc.implants = (acc.implants || []).concat([got]);
      // 泰坦原矿（8/10、10/10 清场固定产出，每本一份）
      const to = titanOreOf(site, 1);
      if (to) for (const k in to) acc.drops[k] = (acc.drops[k] || 0) + to[k];
      // 签名装（10/10 boss 每次击杀一次 2%，6 选 1）
      const sig = dropSignature(state, site, state.dsClears[site.id], 1, rareMult);
      if (sig) for (const sid in sig) acc.signatureDrops[sid] = (acc.signatureDrops[sid] || 0) + sig[sid];
    };

    if (dt <= 0) return acc;
    // 12-20 暂停提示：每次推进先清旧标记，下面若因缺弹/缺油/打不过而停住会重设。
    if (state.dsStalled && state.dsStalled.nodeId === nodeId) delete state.dsStalled;

    // 入场时已付首本（旧档同样如此）。整本结算后才进入待续本状态。
    const prepaid = run.ticketPaid !== false;
    const reserve = reserveOf(state);
    const usable = Math.max(0, Math.floor(ticketCount(state, site.ticket)) - reserve);
    if (!prepaid && !usable) {
      leave(state, nodeId, "密钥见底出本");
      return acc;
    }

    // ---- 逐波真仿真：焦点 + 短 dt（在线看血条）----
    if (focus && dt <= Combat.SIM_MAX_SEC) {
      if (!prepaid) {
        if (!spendTicket(state, site.ticket)) return acc;
        run.ticketPaid = true;
        acc.dsSpent = 1;
      }
      run.foldSec = 0;
      // 12-19 燃料停火提示：每次焦点推进先清旧标记，燃料见底或本场因油停火时重设。
      if (state.dsStalled && state.dsStalled.nodeId === nodeId) delete state.dsStalled;
      if ((Number(state.base && state.base.fuel) || 0) <= 1e-9) {
        state.dsStalled = { nodeId: nodeId, reason: "fuel", at: gameNow(state) };
      }
      // ★ 12-06 逐单位血量状态（1 代 legion-combat-squad 编队口径：每艘船各自三层血池）。
      //   一本内多波之间必须逐波推进 —— 旧实现每波都拿 members 的现值当血池，
      //   同一 tick 内每波都以为自己满血，分层修理也拿不到真上限。
      const unitHp = [];
      for (const u of (P.units || [])) {
        unitHp.push({
          id: u.id,
          hp: {
            shield: Math.max(0, u.hp.shield || 0),
            armor: Math.max(0, u.hp.armor || 0),
            structure: Math.max(0, u.hp.structure || 0),
          },
        });
      }
      // 起手快照：settle 判「掉哪层」用（多波推进会把成员血量同步，现值已不是本 tick 起手）
      const unitsBefore = {};
      for (const x of unitHp) {
        unitsBefore[String(x.id)] = { shield: x.hp.shield, armor: x.hp.armor, structure: x.hp.structure };
      }
      let remaining = dt;
      let guard = 0;
      let exitReason = null;
      while (remaining > 1e-9 && guard++ < DS_GUARD && run.wave <= site.waves.length) {
        const fleet = _D().Pirates.fleetForSite(site, run.wave);
        if (!fleet) break;
        const ov = {
          fleet: fleet, band: site.band, faction: site.faction,
          noLoot: true, stateKey: dk,
        };
        // 单波原语一次只推进一段：焦点 dt≤6s 直接整段喂进去，advanceCore 内部走
        //   volleyEnemies 真抽签，波打穿由 r.waves 判定（无需预探测 remainSec，首次逐敌状态还没建）。
        const segSec = remaining;
        const r = Combat.advanceCore(state, nodeId, segSec, 0, true,
          "ds_wave_" + run.wave, state.res, { units: unitHp }, ov);
        absorb(r);
        // ★ 12-06：逐单位血量由引擎账本回传（含真回血），逐波接管并同步回成员
        if (r.unitsAfter) {
          const byId = {};
          for (const x of unitHp) byId[String(x.id)] = x;
          const memById = {};
          for (const m of (state.members || [])) memById[String(m.id)] = m;
          for (const ua of r.unitsAfter) {
            const x = byId[String(ua.id)];
            if (!x || !ua.hp) continue;
            x.hp.shield = Math.max(0, ua.hp.shield || 0);
            x.hp.armor = Math.max(0, ua.hp.armor || 0);
            x.hp.structure = Math.max(0, ua.hp.structure || 0);
            // 同步回成员：下一波 prepareNode 才能看到谁已打穿（1 代打穿即移出目标池/停止开火）
            const mem = memById[String(ua.id)];
            if (mem) {
              mem.hp = mem.hp || {};
              mem.hp.shield = x.hp.shield;
              mem.hp.armor = x.hp.armor;
              mem.hp.structure = x.hp.structure;
            }
          }
          acc.unitsAfter = r.unitsAfter;
          acc.unitsBefore = unitsBefore;
        }
        if (r.hpAfter) {
          acc.hp = { shield: Math.max(0, r.hpAfter.shield || 0), armor: Math.max(0, r.hpAfter.armor || 0), structure: Math.max(0, r.hpAfter.structure || 0) };
        }
        // ★ 12-06：维修秒数按层累加（防御经验）＋ 维修燃料扣费。必须写在下面的 break 之前 ——
        //   本段就算收场，修过的秒数与烧掉的油仍要记账。
        if (r.repSecBy) {
          if (!acc.repSecBy) acc.repSecBy = { shield: 0, armor: 0, structure: 0 };
          for (const lk of ["shield", "armor", "structure"]) acc.repSecBy[lk] += Math.max(0, r.repSecBy[lk] || 0);
        }
        spendRepairFuel(r.repFuelUsed || 0);
        remaining -= (r.fightSec || 0);
        // 当前波已清空才发奖。P 对应本次推进的首波，不能用它的血量判定后续波次。
        if (r.waves > 0) {
          rollLayerDrops(acc.drops, site, run.wave - 1, P.elite?.drop, rareMult);
          run.wave++;
          if (state.combatEnemies) delete state.combatEnemies[dk];
          if (run.wave > site.waves.length) finishBook();
        }
        if (r.wiped || r.allDry) { exitReason = r.wiped ? "hull" : "ammo"; break; }
        if (r.fuelStarved) {
          state.dsStalled = { nodeId: nodeId, reason: "fuel", at: gameNow(state) };
          break;     // 燃料烧光 → 本场停火（1 代同口径：不出本，有油后自动继续）
        }
      }
      // ★ 12-19 失败出本（照 1 代口径）：团灭/弹尽结束本次 run、密钥不返还。
      //   团灭的船留「修好回原节点普通据点」标记（repair.js 经 Dispatch.assign 复职；死亡空间本身不续）；
      //   弹尽返港待命，补弹后由玩家手动派遣（避免无弹↔返港来回抖动）。
      if (exitReason) {
        for (const m of (state.members || [])) {
          if (!m.assignment || m.assignment.type !== "combat" || m.assignment.nodeId !== nodeId || m.assignment.mode !== "deathspace") continue;
          if (exitReason === "hull" && (Number(m.hp && m.hp.structure) || 0) <= 1e-6) {
            // 修好后回原岗位所在星系（切割后原岗位可能不在本节点）
            m.repairReturnNodeId = (m._dsPrevAssignment && m._dsPrevAssignment.nodeId) || nodeId;
            m.achievementRecovery = "damaged";
          } else if (exitReason === "ammo") {
            m.assignment = null;
            m.status = "idle";
            delete m._dsPrevAssignment;
            delete m._dsPrevStatus;
          }
        }
        acc.dsExitReason = exitReason;
        leave(state, nodeId, exitReason === "hull" ? "舰体重创出本" : "弹药耗尽出本");
        return acc;
      }
      // ★ 12-18 焦点路径对齐 A3 自动续本：此前整本通关直接 leave（全通出本），盯着画面打就只打一本就停。
      //   有下一本密钥（扣掉保留阈值仍 ≥1）→ wave 回 1、ticketPaid 置 false（下一 tick 由上方续付 1 把密钥），
      //   副本间回血按 11-27 拍板复原（每本独立血池）：把参战成员三防回满再开下一本；密钥见底才出本。
      if (run.wave > site.waves.length) {
        const reserveNow = reserveOf(state);
        if (ticketCount(state, site.ticket) > reserveNow) {
          run.wave = 1;
          run.ticketPaid = false;
          const Ships = _D() && _D().Ships;
          if (Ships && Ships.maxHpOf) {
            for (const m of (state.members || [])) {
              if (m.destroyed || !m.assignment || m.assignment.type !== "combat"
                || m.assignment.nodeId !== nodeId || m.assignment.mode !== "deathspace") continue;
              const cap = Ships.maxHpOf(m, state);
              if (!cap) continue;
              m.hp = m.hp || {};
              m.hp.shield = Math.max(0, cap.shield || 0);
              m.hp.armor = Math.max(0, cap.armor || 0);
              m.hp.structure = Math.max(0, cap.structure || 0);
            }
          }
        } else {
          leave(state, nodeId, "密钥见底出本");
        }
      }
      return acc;
    }

    // ---- A3 整本闭式折叠：非焦点（含离线大 dt）----
    const book = expectedBook(state, nodeId, P, site, mode);
    if (!book || !(book.sec > 0)) {
        state.dsStalled = { nodeId: nodeId, reason: "combat", at: gameNow(state) };
      return acc;
    }

    // 四道闸门：钥匙数 / 血池 / 弹药 / 燃料 / 时间
    const kTickets = usable + (prepaid ? 1 : 0);
    // 非焦点短步也能攒满一本；不把缺弹、缺油时的整本时间存到下次。
    const elapsed = dt + Math.min(book.sec, Math.max(0, Number(run.foldSec) || 0));
    const completedByTime = Math.floor(elapsed / book.sec);
    run.foldSec = elapsed % book.sec;
    let k = Math.min(kTickets, MAX_RESUME);
    // 已验证全员可撑过一本，副本间回满，不再按同一管血限制整段离线通关数。
    let ammoShort = false;
    for (const ty of Combat.AMMO_TYPES) {
      const rate = book.ammo[ty] || 0;
      if (!(rate > 0)) continue;
      const stock = Math.max(0, Number(state.res && state.res[Combat.AMMO_OF[ty]]) || 0);
      const can = Math.floor(stock / rate);
      if (can < 1) ammoShort = true;
      k = Math.min(k, can);
    }
    // 燃料：一本的耗油 = 武器每秒 × 一本时长 + 一本的维修燃料（★ 12-06 补上维修那份，
    //   旧实现只算武器，副本折叠等于「修理免费」，与逐段路径口径分叉）。
    let bookFuel = 0;
    let fuelShort = false;
    if (state.base && typeof state.base.fuel === "number") {
      const fuelPerVolley = P.fuelPerVolley || 0;
      if (fuelPerVolley > 0) {
        const capLv = Combat.maxCapacitorLevel ? Combat.maxCapacitorLevel(state) : 1;
        // ★ 2026-12-07：死亡空间=战斗（用户定），与 combat.js 两处同口径接制造折减。
        const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
        const R = E && E.Repair;
        const save = (R && R.fuelSaveOf) ? R.fuelSaveOf(state) : 0;
        const perSec = fuelPerVolley / (1 + capLv * 0.02) * (1 - save) / Combat.ROUND_SEC;
        if (perSec > 0) bookFuel += perSec * book.sec;
      }
      bookFuel += Math.max(0, book.repFuel || 0);
      if (bookFuel > 1e-12) {
        const can = Math.floor(state.base.fuel / bookFuel);
        if (can < 1) fuelShort = true;
        k = Math.min(k, can);
      }
    }
    // 12-20 折叠路径不再静默卡「解析中」：缺弹出本（与焦点同口径），缺油/打不过给可见暂停原因。
    if (ammoShort) {
      acc.dsExitReason = "ammo";
      leave(state, nodeId, "弹药耗尽出本");
      return acc;
    }
    if (fuelShort) {
      state.dsStalled = { nodeId: nodeId, reason: "fuel", at: gameNow(state) };
      return acc;
    }
    if (k <= 0) {
      state.dsStalled = { nodeId: nodeId, reason: "combat", at: gameNow(state) };
      return acc;
    }

    // 战力和补给均足够，单纯未攒满一本的时间不属于停战。
    k = Math.min(k, completedByTime);
    if (!k) return acc;

    // 真扣燃料（唯一写入口 Engine.Base.setFuel，与 Combat.advance 同源）
    if (bookFuel > 1e-12) {
      const B = E && E.Base;
      const left = Math.max(0, state.base.fuel - bookFuel * k);
      if (B && B.setFuel) B.setFuel(state, left); else state.base.fuel = left;
      acc.repFuelUsed += Math.max(0, book.repFuel || 0) * k;
      if (left <= 1e-9) acc.fuelStarved = true;
    }

    // 一次算完 k 本：纯乘除，与 dt 大小无关（O(1)）
    acc.waves += k * book.waves;
    acc.damage += book.net;
    acc.unitsBefore = Object.fromEntries(P.units.map(u=>[u.id,{...u.hp}]));
    acc.unitsAfter = book.unitsAfter;
    // 已有续本密钥时，与前台一样回满，避免短步反复结算累积上一本的伤害。
    if (k < kTickets) {
      for (const u of acc.unitsAfter) u.hp = {...P.units.find(x=>x.id===u.id).caps};
    }
    acc.hp = {shield:0,armor:0,structure:0};
    for (const u of acc.unitsAfter) for (const layer of Object.keys(acc.hp)) acc.hp[layer]+=u.hp[layer];
    acc.fightSec += book.sec * k;
    // ★ 12-06：维修秒数（三层合计）× k —— 折叠路径的防御经验锚（与逐波逐层累加同口径，
    //   一本内每波继承耐久，故一本的维修秒数 × k 即 k 本的合计）。
    acc.repSec = (acc.repSec || 0) + Math.max(0, book.repSec || 0) * k;
    for (const ty of Combat.AMMO_TYPES) {
      if (book.ammo[ty] > 0) acc.ammoUsed[Combat.AMMO_OF[ty]] = book.ammo[ty] * k;
    }
    acc.dsClears = k;
    run.clears = (run.clears || 0) + k;
    acc.rep += ((site.waveLp || 1) * site.waves.length + (site.clearLpBonus || 0)) * k;
    // 2026-12-15：折叠 k 本的期望击坠并入同一本账（与逐波路径的 acc.kills 同口径）
    if (Combat.mergeKills && book.kills) Combat.mergeKills(acc.kills, book.kills, k);
    acc.dsSpent = k - (prepaid ? 1 : 0);
    state.res[site.ticket] = ticketCount(state, site.ticket) - acc.dsSpent;
    run.ticketPaid = false;
    state.dsClears[site.id] = (state.dsClears[site.id] || 0) + k;
    if (state.stats.deathspace) {
      state.stats.deathspace.clears += k;
      state.stats.deathspace.waves += k * site.waves.length;
    }
    // 首本可能从观战切到后台，已经完成的层不能重复发放。
    for (let i = 0; i < k; i++) {
      const start = i === 0 ? Math.max(0, run.wave - 1) : 0;
      for (let wi = start; wi < site.waves.length; wi++) {
        rollLayerDrops(acc.drops, site, wi, P.elite?.drop, rareMult);
      }
    }
    const chance=Math.min(1, (globalThis.window?.NSK?.Data?.Ships?.hullBonus?.(state,"ds") || 0) * rareMult), key=_dsMatKey(site,"core");
    if(chance && key) acc.drops[key]=(acc.drops[key]||0)+binomial(k*chance,chance,Math.random);
    // 泰坦原矿：折叠 k 本 = 每本一份 × k（确定性，不掷骰 —— 与逐本路径逐值相等）
    {
      const toK = titanOreOf(site, k);
      if (toK) for (const tk in toK) acc.drops[tk] = (acc.drops[tk] || 0) + toK[tk];
    }
    // 签名装：折叠 k 本 = k 次独立 2%（逐本同种子序列，不做 1-(1-p)^k 近似，
    // 因为 6 选 1 的具体 id 也是账本内容，必须逐次掷才能与在线逐本逐值相等）。
    {
      const sigK = dropSignature(state, site, state.dsClears[site.id] - k + 1, k, rareMult);
      if (sigK) for (const sid in sigK) acc.signatureDrops[sid] = (acc.signatureDrops[sid] || 0) + sigK[sid];
    }
    // 探针掉落：折叠整本一次算（写 state.archaeology.probes），账本单独记供 UI 显示。
    const pdr = foldProbeDrops(state, site, k, Math.random, rareMult);
    for (const pid in pdr) acc.probeDrops[pid] = (acc.probeDrops[pid] || 0) + pdr[pid];
    // 植入体·舰构精通：折叠 k 本只掷 1 次，概率 1-(1-0.05)^k（与逐本独立同分布，O(1)）
    {
      const gotImp = _impDrop(state, site.id, k, rareMult);
      if (gotImp) acc.implants = (acc.implants || []).concat([gotImp]);
    }
    // 逐敌状态作废（折叠跨过 k 本，下一本按新编队满血重建）
    if (state.combatEnemies) delete state.combatEnemies[dk];
    run.wave = 1;
    // A3 自动续本后仍在副本中：成员保持 mode，下一次 tick 继续；钥匙见底则自动出本
    if (ticketCount(state, site.ticket) <= reserve) leave(state, nodeId, "密钥见底出本");
    return acc;
  }

  return {
    RESERVE_DEFAULT: RESERVE_DEFAULT,
    ensure: ensure,
    canEnter: canEnter,
    enter: enter,
    leave: leave,
    advance: advance,
    dropTickets: dropTickets,
    rollProbeDrops: rollProbeDrops,
    foldProbeDrops: foldProbeDrops,
    reserveOf: reserveOf,
    setReserve: setReserve,
    ticketCount: ticketCount,
    binomial: binomial,
    expectedBook: expectedBook,
    siteForNode: _siteForNode,
    titanOreOf: titanOreOf,
    TITAN_ORE_DROP: TITAN_ORE_DROP,
  };
});
