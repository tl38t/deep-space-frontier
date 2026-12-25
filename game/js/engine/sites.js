// ================================================================
// 深空星疆 —— Engine.Sites：行星采集设施（EVE 式「收菜」，2026-10-27 方案 B）
// 行星不再是成员派遣岗：军团在行星部署「采集装置」（设施），装置按时间戳
// 持续产出该行星的专属产物，累积到**行星本地缓冲**（有上限，溢出浪费 =
// 收菜节奏来源）。玩家回到该星系手动回收（全额）；不在该星系时，可由
// 舰队泊位「星际物流」驻员远程提取（按物流效率折算，见 remoteCollect）。
// ★ 2026-12-07：删除旧的「物流岗按 0.5/s 自动抽缓冲」——自动全收会让远程提取失去意义。
// 装置槽位数随舰基等级（bodyLevel）开放；装置等级提升产率。
// ★ 2026-11-27 S5：补 1 代「每 24h 维护费 → 到期停产 → 付费续期」链路
//   （1 代 data/planets.js:3「到期后停产，需手动支付 maintenanceCostISK 续期」）。
//   维护费按**行星类型**固定（1 代无等级系统，用户拍板 P0-A：不随等级缩放），
//   金额表见 Data.Planets；减免走科技 planCost（1 代 planfin，每级 −1.8%）。
//   到期只停产、**不清 buffer**（对应 1 代「storage 保留」），物流岗仍可把已有 buffer 收走。
// ⚠️ 标定待定（B2 提议值）：DEPLOY_COST / UP_COSTS / SITE_RATE / BUFFER_HOURS。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Sites = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Sites = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const Data = (typeof window !== "undefined" ? window.NSK.Data : null);

  // —— 标定常量（提议值，待标定）——
  const SITE_RATE = 0.45;        // Lv1 基础产率 /秒（richness=1）
  const LEVEL_MULT = 0.5;        // 每级 +50% 产率
  const MAX_LEVEL = 3;
  const BUFFER_HOURS = 6;        // 缓冲上限 = 当前产率 × 6h
  // HAUL_RATE 已退役（2026-12-07）：旧「按秒自动抽缓冲」整套删除，远程提取改为玩家手动触发。
  const DEPLOY_COST = { credits: 3000, fe_alloy: 20 };
  const UP_COSTS = { 2: { credits: 6000, ni_alloy: 10 }, 3: { credits: 12000, bo_alloy: 10 } };

  // 惰性取用 Logistics（注册顺序无关）
  function _Logi() { return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Logistics : null; }
  // 惰性取用 Tech（维护费减免 planCost，1 代 research.js:284 的 planfin）
  function _Tech() { return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null; }
  function _Planets() { return (Data && Data.Planets) ? Data.Planets : null; }

  function ensure(state) { if (!state.sites || typeof state.sites !== "object") state.sites = {}; }
  function slots(state) { return 2 + Data.Ships.hullBonus(state,"sites") + ((state.base && state.base.bodyLevel) || 0) * 2; }  // Lv1 本体=2 … Lv4=8
  function byBody(state, bodyId) { ensure(state); return state.sites[bodyId] || null; }

  // 行星资源测绘：部署与升级共用同一建设成本折扣，星币和材料按 0.01 精度计价。
  function buildCostOf(state, baseCost) {
    if (!baseCost) return null;
    const T = _Tech();
    const mult = (T && T.planBuildCostMult) ? T.planBuildCostMult(state) : 1;
    const out = {};
    for (const k in baseCost) {
      const qty = Math.max(0, Number(baseCost[k]) || 0);
      if (qty > 0) out[k] = Math.round(qty * mult * 100) / 100;
    }
    return out;
  }
  function deployCostOf(state) { return buildCostOf(state, DEPLOY_COST); }

  // 天体查找（nodeById + bodies，读星图不改数据）
  function findBody(state, nodeId, bodyId) {
    if (!Data || !Data.StarMap || !Data.StarMap.nodeById) return null;
    const node = Data.StarMap.nodeById(state.starMap, nodeId);
    if (!node || !node.bodies) return null;
    return node.bodies.find(b => b.id === bodyId) || null;
  }

  // 产物资源 id：planetType → PLANET 资源（复用 Logistics 映射）
  function resKeyOf(state, bodyId) {
    const site = byBody(state, bodyId);
    if (!site) return null;
    const body = findBody(state, site.nodeId, bodyId);
    const L = _Logi();
    return (body && L && L.resourceForPlanetType) ? L.resourceForPlanetType(body.planetType) : null;
  }

  // 产率 /秒：SITE_RATE × 等级乘区 × 行星丰度（body.id 哈希 0.8~1.4，确定性）
  function levelMult(level) { return 1 + LEVEL_MULT * ((level || 1) - 1); }
  function rateOf(state, bodyId) {
    const site = byBody(state, bodyId);
    if (!site) return 0;
    const body = findBody(state, site.nodeId, bodyId);
    const L = _Logi();
    const rich = (body && L && L.planetRichness) ? L.planetRichness(body) : 1;
    // 潜能芯片·行星工业（2026-11-29）：本作行星工业不是技能，该芯片改为「采集装置产出 ×1.10 / 10 分钟」。
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const C = E ? E.Chips : null;
    const chipMult = (C && C.planetMult) ? C.planetMult(state) : 1;
    // 植入体·行星加速（1 代 planetSpeed ×1.05）：独立乘区，与芯片同为「产出侧」。
    const ImpM = E ? E.Implants : null;
    const impPlanet = (ImpM && ImpM.bonuses) ? (ImpM.bonuses(state).planetSpeed || 1) : 1;
    // 1 代主树补完·行星工业管理（2026-11-30）：planProd 科研乘子作用于采集装置产率。
    const T = _Tech();
    const planProd = (T && T.planProdMult) ? T.planProdMult(state) : 1;
    return SITE_RATE * (1+Data.Ships.hullBonus(state,"planet")) * levelMult(site.level) * rich * chipMult * impPlanet * planProd;
  }
  function capOf(rate) { return rate * BUFFER_HOURS * 3600; }
  function capOfSite(state, bodyId) {
    // 植入体·行星扩展（1 代 planetSlot +1）：本作没有「行星槽位数」，语义映射为
    // 「采集装置缓冲容量 +1 小时」—— 与本作唯一的行星容量概念（capOf 的 BUFFER_HOURS）对齐。
    const cap = capOf(rateOf(state, bodyId));
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const ImpM = E ? E.Implants : null;
    const extra = (ImpM && ImpM.bonuses) ? (ImpM.bonuses(state).planetSlot || 0) : 0;
    return cap + extra * SITE_RATE * 3600;
  }

  // ================================================================
  // 维护费 / 到期 / 续期（★ 2026-11-27 S5）
  // ----------------------------------------------------------------
  // 1 代口径：每 maintenanceDuration(86400s) 付一次 maintenanceCostISK，到期不付即停产，
  //   只停产不清 storage。本作把「ISK」换成 credits（换算比 46，见 data/planets.js）。
  // ⚠️ 时基：全部用**墙钟 ms**（deployedAt 时间戳），与 settle 的离线模型一致 ——
  //   离线 24h 回来只 tick 一次，靠这个时间戳判「窗口内哪一段有效」，不能只看 dt。
  // ================================================================
  function planetTypeOf(state, bodyId) {
    const site = byBody(state, bodyId);
    if (!site) return null;
    const body = findBody(state, site.nodeId, bodyId);
    return (body && body.planetType) || null;
  }
  function baseMaintOf(state, bodyId) {
    const P = _Planets();
    return (P && P.maintenanceOf) ? P.maintenanceOf(planetTypeOf(state, bodyId)) : 0;
  }
  function durationOf(state, bodyId) {
    const site = byBody(state, bodyId);
    if (site && Number(site.duration) > 0) return Number(site.duration);
    const P = _Planets();
    return (P && P.durationOf) ? P.durationOf(planetTypeOf(state, bodyId)) : 86400;
  }
  // ★ 维护费唯一公式：ceil(基准 × max(0, 1 − planCost减免))
  //   手动续费 / 自动续费 / UI 报价**全部**只准调它，不许另起一套乘法。
  function renewCostOf(state, bodyId) {
    if (!byBody(state, bodyId)) return 0;
    const base = baseMaintOf(state, bodyId);
    const T = _Tech();
    const cut = (T && T.bonusSum) ? T.bonusSum(state, "planCost") : 0;
    const mult = Math.max(0, 1 - (Number(cut) || 0));
    return Math.ceil(base * mult);
  }
  function expiresAtOf(state, bodyId) {
    const site = byBody(state, bodyId);
    if (!site) return 0;
    return (Number(site.deployedAt) || 0) + durationOf(state, bodyId) * 1000;
  }
  function remainingSecOf(state, bodyId) {
    const site = byBody(state, bodyId);
    if (!site || site.active === false) return 0;
    const GT = globalThis.window?.NSK?.Engine?.GameTime;
    const now = GT && GT.now ? GT.now(state) : Date.now();
    return Math.max(0, (expiresAtOf(state, bodyId) - now) / 1000);
  }
  function isActive(state, bodyId) {
    const site = byBody(state, bodyId);
    if (!site || site.active === false) return false;
    const GT = globalThis.window?.NSK?.Engine?.GameTime;
    const now = GT && GT.now ? GT.now(state) : Date.now();
    return expiresAtOf(state, bodyId) > now;
  }

  // 手动续费：仅「已停产」可执行（1 代只能到期后付，不能提前囤时长）。
  // buffer 不重置 —— 停产期间攒下的东西续费后照旧在（1 代「保留 storage」）。
  function renew(state, bodyId, nowMs) {
    const site = byBody(state, bodyId);
    if (!site) return { ok: false, reason: "无装置" };
    if (site.active !== false && remainingSecOf(state, bodyId) > 0) {
      return { ok: false, reason: "尚未到期，无需续费" };
    }
    const cost = renewCostOf(state, bodyId);
    if ((state.res.credits || 0) < cost) return { ok: false, reason: "星币不足（需 " + cost + "）" };
    state.res.credits -= cost;
    const GT = globalThis.window?.NSK?.Engine?.GameTime;
    const now = Number(nowMs) || (GT && GT.now ? GT.now(state) : Date.now());
    site.deployedAt = now;
    site.active = true;
    if (!(Number(site.duration) > 0)) site.duration = durationOf(state, bodyId);
    if (site.lastRenewFail !== undefined) delete site.lastRenewFail;
    return { ok: true, cost: cost, expiresAt: expiresAtOf(state, bodyId) };
  }

  // 自动续费（用户拍板 P0-B「做」）：只在到期那一刻尝试一次，走**同一个** renew()。
  // 科技门槛已接：Tech.autoRenewUnlocked() = planauto Lv≥1（data/tech.js:820）；
  // UI 未解锁时禁用开关，引擎侧到期再复核一次；老档已开启的仍可关闭。
  function autoRenewUnlocked(state) {
    const T = _Tech();
    if (T && typeof T.autoRenewUnlocked === "function") return !!T.autoRenewUnlocked(state);
    return true;
  }
  function tryAutoRenew(state, bodyId, nowMs) {
    const site = byBody(state, bodyId);
    if (!site) return { ok: false, reason: "无装置" };
    const ar = site.autoRenew;
    if (!ar || !ar.enabled) return { ok: false, reason: "未开启自动续费" };
    if (!autoRenewUnlocked(state)) return { ok: false, reason: "未解锁自动续费" };
    const cost = renewCostOf(state, bodyId);
    const credits = state.res.credits || 0;
    const reserve = Math.max(0, Number(ar.minIskReserve) || 0);
    if (credits < cost) return { ok: false, reason: "余额不足（需 " + cost + "）" };
    if (credits - cost < reserve) return { ok: false, reason: "续费后低于储备金 " + reserve };
    return renew(state, bodyId, nowMs);
  }

  function setAutoRenew(state, bodyId, enabled, minReserve) {
    const site = byBody(state, bodyId);
    if (!site) return { ok: false, reason: "无装置" };
    if (!site.autoRenew || typeof site.autoRenew !== "object") site.autoRenew = { enabled: false, minIskReserve: 0 };
    // enabled 省略 = 只改储备金，不动开关（UI 两个控件各改各的）
    if (enabled !== undefined && enabled !== null) site.autoRenew.enabled = !!enabled;
    if (minReserve !== undefined && minReserve !== null && minReserve !== "") {
      let v = Math.floor(Number(minReserve) || 0);
      if (!isFinite(v) || v < 0) v = 0;
      site.autoRenew.minIskReserve = v;
    }
    return { ok: true, autoRenew: site.autoRenew };
  }

  // —— 部署：舰基需在该星系（亲自部署），槽位 + 成本门禁 ——
  function canDeploy(state, nodeId, bodyId) {
    ensure(state);
    if (state.base.nodeId !== nodeId) return { ok: false, reason: "舰基需在该星系（亲自部署）" };
    const body = findBody(state, nodeId, bodyId);
    if (!body || body.kind !== "planet") return { ok: false, reason: "只能部署在行星" };
    if (state.sites[bodyId]) return { ok: false, reason: "该行星已有装置" };
    if (Object.keys(state.sites).length >= slots(state)) return { ok: false, reason: "装置槽已满（升级舰基核心可扩展）" };
    const cost = deployCostOf(state);
    if ((state.res.credits || 0) < cost.credits) return { ok: false, reason: "星币不足" };
    if ((state.res.fe_alloy || 0) < (cost.fe_alloy || 0)) return { ok: false, reason: "标准钛材不足" };
    return { ok: true };
  }
  function deploy(state, nodeId, bodyId) {
    const chk = canDeploy(state, nodeId, bodyId);
    if (!chk.ok) return chk;
    const cost = deployCostOf(state);
    state.res.credits -= cost.credits;
    state.res.fe_alloy -= cost.fe_alloy;
    const body = findBody(state, nodeId, bodyId);
    const P = _Planets();
    const type = (body && body.planetType) || null;
    state.sites[bodyId] = {
      bodyId: bodyId, nodeId: nodeId, level: 1, buffer: 0,
      // ★ S5 维护费字段（1 代部署即开始计时，24h 后到期）
      deployedAt: (globalThis.window?.NSK?.Engine?.GameTime?.now || Date.now)(state),
      duration: (P && P.durationOf) ? P.durationOf(type) : 86400,
      active: true,
      autoRenew: { enabled: false, minIskReserve: 0 },
    };
    // 新手任务·行星开发（2026-12-08）：部署成功才记一步，门禁失败不计。
    const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
    if (Tm) Tm.record(state, "base", 1);
    return { ok: true, expiresAt: expiresAtOf(state, bodyId) };
  }

  // —— 升级：Lv1→3，成本递增（提议值）——
  function upCost(level) { return UP_COSTS[level + 1] || null; }
  function upgradeCostOf(state, level) { return buildCostOf(state, upCost(level)); }
  function upgrade(state, bodyId) {
    const site = byBody(state, bodyId);
    if (!site) return { ok: false, reason: "无装置" };
    const cost = upgradeCostOf(state, site.level);
    if (!cost) return { ok: false, reason: "已满级" };
    if ((state.res.credits || 0) < cost.credits) return { ok: false, reason: "星币不足" };
    for (const k in cost) { if (k !== "credits" && (state.res[k] || 0) < cost[k]) return { ok: false, reason: "材料不足" }; }
    state.res.credits -= cost.credits;
    for (const k in cost) { if (k !== "credits") state.res[k] -= cost[k]; }
    site.level += 1;
    return { ok: true };
  }

  // —— 结算：判到期/自动续费 → 产缓冲（封顶溢出浪费）——
  // 缓冲只会留在行星本地，直到玩家亲自回收或远程提取（2026-12-07 起不再自动抽走）。
  // O(设施数)，与成员产出同一 dt（时间戳驱动，离线同核）。
  // ★ S5：dt 可能很大（离线 24h 一次 tick），所以到期判定必须按**墙钟**算窗口内有效秒数，
  //   不能只判「现在到期了没」——否则离线跨过到期点会多产一整个窗口。
  function tick(state, dt, onYield, nowMs) {
    ensure(state);
    const GT = globalThis.window?.NSK?.Engine?.GameTime;
    const now = Number.isFinite(nowMs) ? nowMs : (GT && GT.now ? GT.now(state) : Date.now());
    const dtMs = Math.max(0, (Number(dt) || 0) * 1000);
    for (const k in state.sites) {
      const site = state.sites[k];
      const resKey = resKeyOf(state, k);
      if (!resKey) continue;

      // 1) 到期判定：算出本窗口内「装置仍有效」的秒数
      let effSec = Math.max(0, Number(dt) || 0);
      if (site.active === false) {
        effSec = 0;
      } else {
        const limit = durationOf(state, k) * 1000;
        const elapsed = now - (Number(site.deployedAt) || now);
        if (elapsed >= limit) {
          // 到期时刻 T = deployedAt + limit 落在 [now-dt, now] 内 ⇒ 有效时长 = T − 窗口起点
          const validMs = Math.max(0, Math.min(dtMs, limit - (elapsed - dtMs)));
          effSec = validMs / 1000;
          site.active = false;
          const ar = tryAutoRenew(state, k, now);
          if (ar.ok) { effSec = Math.max(0, Number(dt) || 0); }
          else site.lastRenewFail = ar.reason;
        }
      }

      // 2) 产缓冲（封顶：满了溢出浪费——收菜节奏来源）
      if (effSec > 0) {
        const rate = rateOf(state, k);
        const before = site.buffer || 0;
        site.buffer = Math.min(capOf(rate), before + rate * effSec);
        if (onYield && site.buffer > before) onYield(k, site.buffer - before);
      }

    }
  }

  // —— 手动回收（收菜）：舰基亲自到该星系，全额入仓 ——
  function collect(state, bodyId) {
    const site = byBody(state, bodyId);
    if (!site) return { ok: false, reason: "无装置" };
    if (state.base.nodeId !== site.nodeId) return { ok: false, reason: "舰基需在该星系（亲自回收）" };
    const resKey = resKeyOf(state, bodyId);
    if (!resKey) return { ok: false, reason: "产物映射缺失" };
    const amount = site.buffer || 0;
    if (amount <= 0) return { ok: false, reason: "缓冲为空" };
    state.res[resKey] = (state.res[resKey] || 0) + amount;
    globalThis.window?.NSK?.Engine?.Achievements?.add(state,"G09",amount);
    site.buffer = 0;
    // 新手任务·行星开发：手动收取成功（缓冲非空）记一步。
    const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
    if (Tm) Tm.record(state, "collect", 1);
    // 2026-12-22：返回值补一条「物品入表」形状的 log（与 Settle.produced 条目同形：out / qty / outType），
    // 供 UI 日报与后续统计消费；不写 state，不影响存档、成就、教程。
    return { ok: true, amount: amount, resKey: resKey, log: { out: resKey, qty: amount, outType: "site" } };
  }

  // —— 拆除（2026-12-11 用户拍板补，口径照 1 代 actions.js:1240-1252）——
  // 删设施即释放槽位；建设/升级投入不返还，未收缓冲随之销毁，已入仓资源不动。
  // 1 代 2026-09-26 起拆除恒可点（不再要求先清空库存），风险改由 UI 确认弹窗明示。
  function demolish(state, bodyId) {
    ensure(state);
    const site = byBody(state, bodyId);
    if (!site) return { ok: false, reason: "无采集装置" };
    const resKey = resKeyOf(state, bodyId); // 必须在删 site 前取：resKeyOf 依赖 byBody
    const lost = Math.max(0, Number(site.buffer) || 0);
    const level = site.level || 1;
    delete state.sites[bodyId];
    return { ok: true, resKey: resKey, lost: lost, level: level, nodeId: site.nodeId };
  }

  // —— 远程提取（2026-12-07 用户定案）——
  // 舰基不在该星系时，凭舰队泊位「星际物流」驻员把缓冲折算运回。
  //   实收 = 缓冲 × clamp(100% − 20%×跳数 + 补偿, 0%, 100%)
  // 门禁唯一出口：Base.dockDutyOf(state, "logistics")，没有值班就不给提。
  // ⚠️ 一次性全取并清缓冲；不消耗燃料、不占货舱；停产装置仍可提（1 代 storage 保留口径）。
  function remoteCollect(state, bodyId) {
    const site = byBody(state, bodyId);
    if (!site) return { ok: false, reason: "无采集装置" };
    const resKey = resKeyOf(state, bodyId);
    if (!resKey) return { ok: false, reason: "产物映射缺失" };
    const amount = site.buffer || 0;
    if (amount <= 0) return { ok: false, reason: "缓冲为空" };

    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const B = E && E.Base;
    const worker = (B && B.dockDutyOf) ? B.dockDutyOf(state, "logistics") : null;
    if (!worker) return { ok: false, reason: "舰队泊位需派驻「星际物流」岗" };

    const L = _Logi();
    if (!L) return { ok: false, reason: "物流模块未就绪" };
    const hops = L.hopsTo(state, site.nodeId);
    const comp = L.compensationOf(state);
    const eff = L.jobEfficiency(state, site.nodeId);
    if (!(eff > 0)) return { ok: false, reason: "超出物流航程（效率 0%），请先跃迁或提升驾驶等级" };

    const gained = amount * eff;
    const lost = amount - gained;
    state.res[resKey] = (state.res[resKey] || 0) + gained;
    globalThis.window?.NSK?.Engine?.Achievements?.add(state,"G09",gained);
    site.buffer = 0;
    // 远程提取同属「手动收取」：有星际物流值班才有这条路径，成功即记一步。
    const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
    if (Tm) Tm.record(state, "collect", 1);
    if (Tm && hops > 0) Tm.record(state, "logisticsRemote", 1);
    return {
      ok: true, resKey: resKey, amount: amount, gained: gained, lost: lost,
      eff: eff, hops: hops, comp: comp, workerId: worker.id, workerName: worker.name,
      // 2026-12-22：实收入库量（gained，已扣途中损耗）作为入表条目；与 collect 同形。
      log: { out: resKey, qty: gained, outType: "site" },
    };
  }

  return {
    ensure, slots, byBody, findBody, resKeyOf,
    levelMult, rateOf, capOf, capOfSite,
    canDeploy, deploy, deployCostOf, upCost, upgradeCostOf, upgrade, demolish,
    tick, collect, remoteCollect,
    // ★ S5 维护费 / 到期 / 续费
    planetTypeOf, baseMaintOf, renewCostOf, durationOf, expiresAtOf, remainingSecOf, isActive,
    renew, tryAutoRenew, setAutoRenew, autoRenewUnlocked,
    SITE_RATE, LEVEL_MULT, MAX_LEVEL, BUFFER_HOURS, DEPLOY_COST, UP_COSTS,
  };
});
