// ================================================================
// 深空星疆 —— Engine.Cargo：货柜桥接层（2026-11-27 S1/S2）
// ----------------------------------------------------------------
// 背景：1 代货柜系统 `js/lib/eveidle/data/cargo.js`（659 行）已完整搬入，但**没接线**。
//   直接调用会踩四个坑（见「行星维护费与货柜_实施计划.md」§3.2）：
//     1. 资源键不兼容 —— cargo 走 1 代 `ResourceRegistry`（读写 state.resources[pool]），
//        本作是扁平 `state.res[asciiKey]`。不桥接 → 货柜写进幽灵库存，UI 读不到、存档清洗管不着。
//     2. 宿主函数缺失 —— cargo 用 `typeof X === "function"` 守卫，缺了就静默丢奖励。
//     3. 掉落接线点没接（战斗击坠 / 考古周期）。
//     4. 具名战利品没有出口。
//
// 本文件只做桥，**不改 cargo.js 一行**（保持与 1 代数据可比对）：
//   · 资源 id 映射表 `ID_MAP`：1 代 "namespace:中文" → 本作 ASCII 键
//   · 覆盖 ResourceRegistry.get/add/spend → 代理到 state.res
//   · 覆盖 addAmmo → 折算成本作真实弹药资源（本作战斗真的在烧 ammo_*，不是死库存）
//   · 覆盖 grantImplant → 真桥到 NSK.Engine.Implants.grant：首发真发放，重复/未知返回 null
//   · 补 IMPLANT_DB 空表兜底（仅在 1 代 data/implants.js 未加载时生效）
//
// ⚠️ 弹药折算：本作无「弹药实例（T1/T2 × 武器类型 × 弹匣）」体系，只有三种弹药资源。
//    1 代 T2 弹 = dmgMult 1.1 / hitMult 1.1（≈1.21 战力）⇒ 折算系数取 **1.2**（提议值待标定）。
// ⚠️ 脑插：2026-11-29 植入体已实装（`state.implants` + `Engine.Implants.grant`，存档已保留）。
//    首发真发放；**重复**照 1 代转 1 个小型脑突触加速提取剂（5 分钟）。
//    1 代原值 `data/implants.js:501-504 addExtractor(state,"small",1)`；2026-11-30 接广告系统时对齐。
//    AdBuff 未加载时退回 200 功勋（防御性，理论不发生）。
// ================================================================
(function () {
  "use strict";
  if (typeof window === "undefined") return;
  const NSK = window.NSK = window.NSK || {};
  NSK.Engine = NSK.Engine || {};

  // ================================================================
  // 1. 资源 id 映射（权威口径：game/js/data/recipes.js:60-62 的「1 代中文 → 本作 ASCII 键」表）
  // ================================================================
  const ID_MAP = {
    // 货柜本体（1 代 special:货柜S/M/L/XL）
    "special:货柜S": "cargo_S",
    "special:货柜M": "cargo_M",
    "special:货柜L": "cargo_L",
    "special:货柜XL": "cargo_XL",
    // 矿物（1 代五阶矿 ↔ 本作精炼后矿材）
    "mineral:三钛合金": "fe_alloy",
    "mineral:类银超金属": "ni_alloy",
    "mineral:类晶体胶矿": "mx_alloy",
    "mineral:同位聚合体": "bo_alloy",
    "mineral:超新星诺克石": "no_alloy",
    "mineral:基腹断岩": "zr_alloy",
    "mineral:超噬矿": "px_alloy",
    "mineral:莫尔石": "morph_alloy",
    // 行星产物
    "planetary:重金属": "planet_lava",
    "planetary:稀有气体": "planet_gas",
    "planetary:同位素": "planet_ice",
    "planetary:等离子体": "planet_plasma",
    "planetary:生物质": "planet_bio",
    "planetary:磁场聚合物": "planet_mag",
    // 战术材料（1 代 special:XX ↔ 本作 tactic:tN）
    "special:战术残液": "tactic:t1",
    "special:活性战术凝胶": "tactic:t2",
    "special:高能战术萃取物": "tactic:t3",
    "special:极化战术介质": "tactic:t4",
    // 通货
    "currency:isk": "credits",
  };

  const AMMO_KEY = { laser: "ammo_laser", missile: "ammo_missile", cannon: "ammo_cannon" };
  // 2026-11-28：T2 弹药不再折算成 ×1.2 数量，改为真发 T2 实例栈（1 代原式）。
  // 1 代 T2 的 dmgMult/hitMult 独立乘区在战斗引擎里生效（×1.1），不再压扁成数量。
  const IMPLANT_REP = 200;          // 脑插折算功勋（提议值待标定）
  // 1 代 ISK → 本作 credits 换算比。★ 2026-12-04：唯一真源改为 data/resources.js 的
  //   ISK_TO_CREDITS（由「1 代行星部署 138,000 ISK ↔ 本作统一 3,000 星币」推出），
  //   本文件不再单独硬编码，避免两处漂移。
  const ISK_TO_CREDITS = (function () {
    const R = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Resources : null;
    const v = R ? Number(R.ISK_TO_CREDITS) : NaN;
    return (v > 0) ? v : 46;
  })();

  // 未映射 id 的观测点（正常应为空；非空说明 cargo.js 池子里出现了本表没覆盖的资源）
  const unmapped = Object.create(null);

  function mapId(id) { return ID_MAP[id] || null; }

  // ================================================================
  // 2. ResourceRegistry 适配：get/add/spend 全部代理到 state.res
  // ----------------------------------------------------------------
  // ⚠️ 只改这三个方法，其余（register/getDefinition/spendCost/…）保持 1 代原实现不动 ——
  //    那些方法本作没人调，改了反而制造不必要的行为差异。
  // ⚠️ 不映射的 id **不发放**（而不是塞进 state.resources 变成幽灵库存）。
  // ================================================================
  function installResourceBridge() {
    const RR = window.ResourceRegistry;
    if (!RR || RR.__nskBridged) return false;
    RR.get = function (state, id) {
      const k = mapId(id);
      if (!k) { if (id != null) unmapped[id] = (unmapped[id] || 0) + 1; return 0; }
      return Math.max(0, Number((state && state.res && state.res[k]) || 0));
    };
    RR.add = function (state, id, n) {
      const k = mapId(id);
      if (!k) { if (id != null) unmapped[id] = (unmapped[id] || 0) + 1; return 0; }
      if (!state || !state.res) return 0;
      const v = Math.max(0, Number(n) || 0);
      if (!(v > 0)) return 0;
      state.res[k] = (Number(state.res[k]) || 0) + v;
      return v;
    };
    RR.spend = function (state, id, n) {
      const k = mapId(id);
      if (!k) return false;
      if (!state || !state.res) return false;
      const v = Math.max(0, Number(n) || 0);
      if ((Number(state.res[k]) || 0) < v) return false;
      state.res[k] -= v;
      return true;
    };
    RR.__nskBridged = true;
    return true;
  }

  // ================================================================
  // 3. 宿主函数：弹药 / 脑插（其余缺失的宿主守卫走 cargo 自带 fallback，恰好等于本作契约）
  // ----------------------------------------------------------------
  // 不需要补的（核对过 fallback 正好对）：
  //   · getEquipmentBlueprintOwnershipKey → "equipment:"+id，本作 equipment.js bpKey 同式
  //   · hasEquipmentBlueprintFromState  → state.ownedBlueprints.includes(key)，本作同式
  //   · EQUIPMENT_DB                     → lib/eveidle/data/equipment.js 已挂 window，
  //                                        且 cargo 蓝图池 19 个 id 与本作 118 件装备**全量命中**
  //   · getBoosterRecipe                 → lib/eveidle/data/boosters.js 已挂 window
  //   · getResourceDisplayName           → lib/eveidle/core/resources.js 已挂 window
  //   · getSquadSalvageEfficiency        → 本作无打捞臂科技，fallback 0（= 无加成）正确
  //   · getEliteDropMult                 → 本作无难度档，fallback 1 正确
  //   · GameEvents                       → cargo 只在 `typeof` 守卫后 emit，缺失即跳过
  // ================================================================
  function installHostStubs() {
    window.addAmmo = function (state, opts) {
      if (!state || !opts || !AMMO_KEY[opts.type]) return;
      const AS = (typeof window !== "undefined" && window.NSK && window.NSK.Core)
        ? window.NSK.Core.AmmoStacks : null;
      const tier = opts.tier === "T2" ? "T2" : "T1";
      const k0 = AMMO_KEY[opts.type];
      const q0 = Math.max(1, Math.round(Number(opts.qty) || 1));
      if (AS && AS.add) {
        // 1 代原式：tier/props/name 原样传入；addAmmo 自动并入同型同档堆，T1/T2 严格分离。
        AS.add(state, { type: opts.type, tier: tier, props: opts.props, qty: opts.qty, name: opts.name });
        // ★ 12-06：res 是总量权威，两条分支都要显式加（旧实现主分支靠 syncMirror 覆盖，
        //   会把同键里已有的 T1 库存抹掉，见 ammo-stacks.js syncMirror 注释）。
        state.res[k0] = (Number(state.res[k0]) || 0) + q0;
      } else {
        // 兜底：实例模块未加载（不应发生）时退回计数镜像，保持旧行为
        state.res[k0] = (Number(state.res[k0]) || 0) + q0;
      }
    };
    if (!window.IMPLANT_DB) window.IMPLANT_DB = {};
    // 脑插真桥接（2026-11-30 修）：1 代 `data/cargo.js:609` 靠本函数返回值区分首发/重复。
    //   首发 → 返回 id，cargo 产出 `{ implant:true, implantId }`，由 normalizeRolls 走 IM.grant 真发放；
    //   重复/未知 id → 返回 null，cargo 产出 `{ id:"implantdup:…" }`，由 normalizeRolls 折 IMPLANT_REP 功勋。
    // ⚠️ 必须显式返回 null（cargo 用 `=== null` 判定），返回 undefined 会被当成「首发」而误发。
    // 旧实现是 `()=>null` 恒「已拥有」，导致所有脑插（含首发）都被折成功勋、真发放分支不可达。
    window.grantImplant = function (state, id) {
      const IM = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Implants : null;
      const r = (IM && IM.grant) ? IM.grant(state, id) : null;
      return (r && r.ok) ? id : null;
    };
  }

  // ================================================================
  // 4. 开箱结果归一化：把 cargo 的 1 代文案/口径改成玩家在本作里看得懂的东西
  // ================================================================
  function resNameOf(k) {
    const R = (NSK.Data && NSK.Data.Resources);
    const m = (R && R.meta) ? R.meta(k) : null;
    return (m && m.name) || k;
  }

  // 重复脑插 → 1 个小型脑突触加速提取剂（5 分钟），照 1 代 `data/implants.js:501-504`。
  // AdBuff 未加载（理论不发生）时退回 200 功勋，避免静默吞掉奖励。
  function markSmallExtractor(state, g) {
    const A = (NSK.Engine && NSK.Engine.AdBuff) ? NSK.Engine.AdBuff : null;
    if (A && A.addExtractor) {
      A.addExtractor(state, "small", 1);
      g.resKey = null;
      g.qty = 1;
      g.name = "脑突触加速提取剂·小型";
      g.note = "重复奇珍已折算：5 分钟脑突触加速";
      return;
    }
    // 2026-12-01：重复脑插折算为功勋（1 代 LP 原样），不再折星币
    if (state && state.res) state.res.lp = (Number(state.res.lp) || 0) + IMPLANT_REP;
    g.resKey = "lp"; g.qty = IMPLANT_REP;
    g.name = "奇珍·折算功勋";
    g.note = "已拥有该奇珍，按 " + IMPLANT_REP + " 功勋折算";
  }

  // ★ 2026-12-25（编号 14 方案 B）：具名战利品统一改成「星币口径」。
  //   1 代 cargoGrantLoot 铸入的 isk 战利品 value 是 ISK 面值（如 39,000），本作此前
  //   在报价/回收时才 ÷46，于是仓库显示「面值 39K」而实收只有 848 星币。
  //   这里在开箱后（normalizeRolls）与老档首次读取时一次性折算成星币并打标，
  //   之后报价 / 回收 / UI 全部直接读同一个 value，不再二次折算。幂等（unit==="credits" 跳过）。
  function normalizeCargoLoot(state) {
    const arr = Array.isArray(state && state.cargoLoot) ? state.cargoLoot : null;
    if (!arr) return 0;
    let changed = 0;
    for (const it of arr) {
      if (!it || it.kind !== "isk" || it.unit === "credits") continue;
      const raw = Math.max(0, Number(it.value) || 0);
      if (!(raw > 0)) continue;
      it.value = Math.max(1, Math.round(raw / ISK_TO_CREDITS));
      it.unit = "credits";
      changed++;
    }
    if (changed) state._dirty = true;
    return changed;
  }

  function normalizeRolls(state, res) {
    normalizeCargoLoot(state);
    if (!res || !Array.isArray(res.rolls)) return res;
    for (const g of res.rolls) {
      if (!g) continue;
      if (g.ammo) {
        const k = AMMO_KEY[g.weaponType];
        g.resKey = k || null;
        // 2026-11-28：T2 不再折算，展示档位专属名（1 代 ammoDisplayName）
        const AS = (typeof window !== "undefined" && window.NSK && window.NSK.Core)
          ? window.NSK.Core.AmmoStacks : null;
        const tier = (g.tier === "T2" || (typeof g.id === "string" && g.id.indexOf("ammo:T2") === 0)) ? "T2" : "T1";
        g.name = (AS && AS.ammoDisplayName) ? AS.ammoDisplayName(g.weaponType, tier) : (g.name || "弹药");
        g.note = (tier === "T2") ? "高级弹药：伤害与命中 ×1.10（可独立装载）" : "基础弹药（战斗直接消耗）";
      } else if (g.implant === true && g.implantId) {
        // 植入体首发（2026-11-29）：1 代 data/cargo.js:613 `{ implant:true, implantId }`，
        // 由调用方写入 state.implants。现已接上，抽到即永久生效、不入库存。
        const IM = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
          ? window.NSK.Engine.Implants : null;
        const r = (IM && IM.grant) ? IM.grant(state, g.implantId) : { ok: false };
        g.resKey = null;
        g.converted = true;
        if (r && r.ok) {
          g.name = g.name || "宇宙奇珍";
          g.note = "宇宙奇珍已收集：永久生效，不占装备槽";
        } else {
          // grant 失败/重复：2026-11-30 起照 1 代转 1 个小型脑突触加速提取剂（5 分钟）
          markSmallExtractor(state, g);
        }
      } else if (typeof g.id === "string" && g.id.indexOf("implantdup:") === 0) {
        // 货柜重复脑插（cargo.js:611 产出 implantdup 标记，因为 grantImplant 返回 null）
        markSmallExtractor(state, g);
        g.converted = true;
      } else if (g.loot) {
        // 开箱结果卡与仓库同一口径：星币战利品直接显示折算后的星币数，不再显示 1 代 ISK 面值
        if (g.kind === "isk" && Number(g.qty) > 0)
          g.qty = Math.max(1, Math.round(Number(g.qty) / ISK_TO_CREDITS));
        g.note = "具名战利品，已入库至仓库「交易品」（" + (g.kind === "isk" ? "可出售换星币" : "可兑换功勋") + "）";
      }
    }
    return res;
  }

  // ================================================================
  // 5. 对外 API（唯一入口，禁止 UI 直接调全局 rollCargoDrop / openCargoContainer）
  // ================================================================
  function sizes() { return (typeof CARGO_SIZES !== "undefined") ? CARGO_SIZES.slice() : ["S", "M", "L", "XL"]; }
  function dropChance() { return (typeof CARGO_DROP_CHANCE !== "undefined") ? CARGO_DROP_CHANCE : { normal: 0.006, elite: 0.010, boss: 0.015 }; }
  // #85（2027-01-01 用户拍板）：货柜/打捞触发率按**敌舰船级**衰减——高级船更难被捞。
  // 与 salvage.js CLASS_MULT 同一套数值（护卫1.0/驱逐0.8/巡洋0.6/战列0.45/旗舰0.25/超旗0.1），乘在 50% 帽之前。
  const CLASS_MULT = Object.freeze({ frigate: 1.0, destroyer: 0.8, cruiser: 0.6, battleship: 0.45, capital: 0.25, supercapital: 0.1 });
  function itemIdOf(size) { return mapId("special:货柜" + size); }

  function containerCount(state, size) {
    const k = itemIdOf(size);
    if (!k) return 0;
    return Math.max(0, Math.floor(Number((state && state.res && state.res[k]) || 0)));
  }

  // 击坠掷货柜：enemy = {kind:"normal"|"elite"|"boss", type}；zone = {faction}
  // 返回 {size, itemId} 或 null。**掉率只由该敌人的 kind 决定**，与据点安等无关（1 代 1:1）。
  function rollDrop(state, enemy, zone, rng) {
    if (typeof rollCargoDrop !== "function") return null;
    return rollCargoDrop(enemy, zone, rng || Math.random, state);
  }

  function open(state, size, rng) {
    if (typeof openCargoContainer !== "function") return null;
    return normalizeRolls(state, openCargoContainer(state, size, rng || Math.random));
  }

  function openMany(state, size, count, rng) {
    if (typeof openCargoContainers !== "function") return null;
    return normalizeRolls(state, openCargoContainers(state, size, count, rng || Math.random));
  }

  // ================================================================
  // 6. 战斗掉落：按**敌舰模板 key** 逐组抽（2026-12-12 与 1 代结构对齐）
  // ----------------------------------------------------------------
  // 1 代是逐只掷：`resolveCombatEnemyDefeat(enemy, zone)` 里每一只敌舰各自
  //   （a）按 `enemy.kind` 掷一次掉率（data/cargo.js:537，含精英难度 em 与打捞臂放大）
  //   （b）按 `enemy.type` 查自己的船级（data/cargo.js:543 getEnemyCargoClass）
  //   （c）按该船级掷尺寸（CARGO_CLASS_SIZES 权重）
  // 本作 §14.5 折叠段没有「只」，只有按模板 key 的计数账（Combat 的 kills.byType，浮点期望）。
  // ⇒ 等价做法：**每个模板 key 一组**，各自掷次数、各自查船级、各自掷尺寸。
  //   为什么不能先按 kind 汇总：一个 kind 下可能有多个模板（船级不同），汇总会把大箱子摊给小船。
  // 为什么不能直接循环调 rollCargoDrop：整轮折叠一次结算可能跨上百轮，击坠数上千，
  //   逐只调用会把 O(1) 的离线结算打回 O(击杀数)。改为「每组抽一次次数」（drawCount）。
  // ================================================================
  const MAX_DRAW_PER_GROUP = 200;      // 防呆：单次结算单组最多发 200 个（正常远低于此）

  // ================================================================
  // 6.1 敌舰模板 key → 船级（1 代 js/data/cargo.js:72-103 的 ENEMY_CARGO_CLASS 逐值照搬）
  // ----------------------------------------------------------------
  // 为什么必须逐 key 查表、不能按 kind 写死：1 代同一 kind 在相邻 band 的船级是跳变的
  //   （band1 boss 是护卫级 commander、band2 boss 也是护卫级 hunter_commander；
  //     band5 全档旗舰、band6 全档超级旗舰），按 kind 固定映射会把「越危险越出大箱」整条曲线压平。
  // ⚠️ 查不到一律兜底 frigate（1 代 data/cargo.js:113 同款），但先 warn（去重）——
  //   兜底的后果是「只掉 S 货柜」，静默降级最难查。
  // ⚠️ 本作 band7 是「1 代 10/10 先驱编队**跨势力共用**」（data/pirates.js:95/105/129/139 注释），
  //   三家都用 `abyssal_supercapital` / `abyssal_commander` ⇒ blood / sansha 表必须同时登记这两条，
  //   否则这两家在 band7 会被兜底成 frigate（1 代那两条只登记在 angel 表里）。
  // ================================================================
  const ENEMY_CARGO_CLASS = {
    angel: {
      scout: "frigate", raider: "frigate", commander: "frigate",
      patrol_destroyer: "destroyer", raider_destroyer: "destroyer", hunter_commander: "frigate",
      strike_cruiser: "cruiser", war_cruiser: "cruiser", fleet_commander: "cruiser",
      siege_battleship: "battleship", marauder_battleship: "battleship", war_master: "battleship",
      frontier_capital: "capital", domination_capital: "capital", outer_reach_overseer: "capital",
      frontier_commander: "capital",
      abyssal_supercapital: "supercapital", seraph_supercapital: "supercapital", deep_domain_overlord: "supercapital",
      marauder_commander: "battleship", abyssal_commander: "supercapital",
      deathspace_10_overlord: "supercapital",
    },
    blood: {
      acolyte: "frigate", priest: "frigate", cardinal: "frigate",
      ritual_destroyer: "destroyer", blood_destroyer: "destroyer", high_priest: "frigate",
      sermon_cruiser: "cruiser", sacrament_cruiser: "cruiser", blood_archon: "cruiser",
      iron_battleship: "battleship", apostle_battleship: "battleship", blood_sovereign: "battleship",
      covenant_capital: "capital", apostolic_capital: "capital", outer_reliquary_overseer: "capital",
      covenant_commander: "capital",
      abyssal_blood_supercapital: "supercapital", crimson_supercapital: "supercapital", deep_reliquary_overlord: "supercapital",
      apostle_commander: "battleship", abyssal_blood_commander: "supercapital",
      // 本作 band7 跨势力共用 1 代 10/10 先驱编队（见上方 ⚠️）
      abyssal_supercapital: "supercapital", abyssal_commander: "supercapital",
      deathspace_10_overlord: "supercapital",
    },
    sansha: {
      drone: "frigate", sentinel: "frigate", overlord: "frigate",
      control_destroyer: "destroyer", sentinel_destroyer: "destroyer", control_overlord: "frigate",
      assimilation_cruiser: "cruiser", dominion_cruiser: "cruiser", nexus_overlord: "cruiser",
      command_battleship: "battleship", domination_battleship: "battleship", matrix_overlord: "battleship",
      nexus_capital: "capital", dominion_capital: "capital", outer_array_overseer: "capital",
      nexus_commander: "capital",
      abyssal_nexus_supercapital: "supercapital", ascendant_supercapital: "supercapital", deep_nexus_overlord: "supercapital",
      domination_commander: "battleship", abyssal_nexus_commander: "supercapital",
      // 本作 band7 跨势力共用 1 代 10/10 先驱编队（见上方 ⚠️）
      abyssal_supercapital: "supercapital", abyssal_commander: "supercapital",
      deathspace_10_overlord: "supercapital",
    },
  };

  // 兜底告警去重（每个「势力|band|kind|id」只告一次，避免热路径刷屏）
  const warnSeen = Object.create(null);

  function piratesApi() {
    if (typeof window !== "undefined" && window.NSK && window.NSK.Data && window.NSK.Data.Pirates) return window.NSK.Data.Pirates;
    return null;
  }

  // 告警去重（热路径同一 key 只刷一条）
  function warnOnce(key, msg) {
    if (warnSeen[key] === true) return;
    warnSeen[key] = true;
    if (typeof console !== "undefined" && console.warn) console.warn(msg);
  }

  // 唯一出口：**敌舰模板 key** → 1 代船级（frigate/destroyer/cruiser/battleship/capital/supercapital）
  //   与 1 代 `getEnemyCargoClass(faction, enemyKey)`（data/cargo.js:105-114）同名同义同兜底。
  // ⚠️ 入参就是模板 key（= 1 代 enemy.type = 本作 SHIPS 条目的 id）。账本已按 key 记账，
  //   任何「(band, kind) → 唯一 id」的反查都是多余的中间层，已随 2026-12-12 重构删除。
  function cargoClassOf(faction, enemyKey) {
    if (!enemyKey) {
      // 1 代 data/cargo.js:107-110 同款：缺 key 时明确告警再兜底
      //   （曾因离线敌人快照漏拷 type 导致所有离线星带掉 S 货柜）
      warnOnce("__nokey__", "[cargo] 敌舰模板 key 缺失，兜底 frigate：faction=" + faction);
      return "frigate";
    }
    // 势力缺省与 Pirates.factionKey 同口径（data/pirates.js 缺省 sansha），
    //   否则 key 走 sansha 表、船级表走 undefined ⇒ 一致地掉 S 箱，谁都看不出错。
    const map = ENEMY_CARGO_CLASS[faction] || ENEMY_CARGO_CLASS.sansha;
    const cls = (map && map[enemyKey]) ? map[enemyKey] : "";
    if (cls) return cls;
    warnOnce(String(faction) + "|" + String(enemyKey),
      "[cargo] 船级未登记，兜底 frigate：faction=" + faction + " 模板key=" + enemyKey);
    return "frigate";
  }

  // 尺寸构成（UI 掉落预览用）：该 (band, kind) 在本势力下的**全部模板**按船级尺寸权重合并归一。
  //   与结算**同一出口**（cargoClassOf）与**同一张表**（CARGO_CLASS_SIZES）——
  //   预览绝不允许自己再写一份尺寸概率，否则改表之后面板与实收立刻分叉。
  //   今天每 (band, kind) 只有 1 个模板 ⇒ 与单模板时逐值一致；
  //   将来某档混入两种精英时，这里自然给出两类船加权后的构成（1 代 enemyPool 同 kind 各模板等权）。
  // 返回 { cls, classes:[船级…], sizes:[{size, weight}] }（weight 已归一化）
  function cargoMixOf(faction, band, kind) {
    const Pi = piratesApi();
    const types = (Pi && Pi.templatesOf) ? Pi.templatesOf(band, kind, faction) : [];
    const specAll = (typeof CARGO_CLASS_SIZES !== "undefined") ? CARGO_CLASS_SIZES : null;
    const classes = [];
    const acc = Object.create(null);
    for (const t of types) {
      const cls = cargoClassOf(faction, t);
      classes.push(cls);
      const spec = (specAll && specAll[cls]) || { sizes: ["S"], weights: [1] };
      for (let i = 0; i < spec.sizes.length; i++) {
        acc[spec.sizes[i]] = (acc[spec.sizes[i]] || 0) + (Number(spec.weights[i]) || 0);
      }
    }
    // 拿不到模板时与结算同样兜底 frigate（结算此时也只可能发 S 箱）
    if (!classes.length) { classes.push("frigate"); acc.S = 1; }
    const out = [];
    let sum = 0;
    for (const s of sizes()) {
      const w = acc[s] || 0;
      if (w > 0) { out.push({ size: s, weight: w }); sum += w; }
    }
    if (!(sum > 0)) { out.length = 0; out.push({ size: "S", weight: 1 }); sum = 1; }
    for (const it of out) it.weight = it.weight / sum;
    return { cls: classes[0], classes: classes, sizes: out };
  }

  // 兼容别名：旧调用名（sizeMixOf）保留，语义已是「多模板合并后的尺寸构成」
  const sizeMixOf = cargoMixOf;

  function drawCount(tries, chance, rng) {
    const exp = Math.max(0, tries) * Math.max(0, chance);
    if (!(exp > 0)) return 0;
    let n = Math.floor(exp);
    if (rng() < (exp - n)) n += 1;
    return n;
  }

  // 逐组掷货柜。入参 kills 是 Combat 的击杀账（`byType` = 按敌舰模板 key 的计数，浮点期望或整数）。
  // 每组（= 一个模板 key）独立走 1 代的「掷掉率 → 查船级 → 掷尺寸」三步，
  //   与「每只敌舰各自掷一次」在期望上等价；不同模板船级不同，所以**绝不能先按 kind 汇总**。
  function drawKills(state, kills, faction, rng, salvageEff, dropMult, flatChanceBonus) {
    const fn = (typeof rng === "function") ? rng : Math.random;
    const out = { total: 0, bySize: { S: 0, M: 0, L: 0, XL: 0 }, clipped: 0 };
    if (!state || !state.res || !kills) return out;
    const byType = (kills.byType && typeof kills.byType === "object") ? kills.byType : null;
    if (!byType) {
      // 只给 kind 汇总无法还原船级（1 代这一步读的是实例的 type）。
      // 显式告警而不是猜一个船级：静默猜错的后果是「整档只掉 S 箱」，线上根本看不出来。
      warnOnce("__notype__",
        "[cargo] kills 缺少 byType（按模板 key 的击杀账），本次货柜不发放 —— 调用方账本不全？");
      return out;
    }
    const base = dropChance();
    // ★ 2026-11-27 打捞臂被动：1 代 data/cargo.js:539 同一句
    //   chance = min(baseChance × (1 + ΣsalvageEfficiency), 0.5)
    //   上限 50% 只对「被放大后的值」生效，所以基础掉率低的档位永远到不了上限（1 代原样）。
    // ★ 12-04 精英难度：1 代 cargo.js:537 的 em 乘在**基础掉率**上、且在打捞放大与 50% 封顶之前
    //   （`baseChance = CARGO_DROP_CHANCE[kind] * em; chance = min(baseChance*(1+salvage), 0.5)`）。
    //   顺序不能调：先乘 em 再封顶，与先封顶再乘 em 的结果不同（前者更接近 1 代）。
    const se = Math.max(0, Number(salvageEff) || 0);
    const em = (Number(dropMult) > 0) ? Number(dropMult) : 1;
    const flat = Math.max(0, Number(flatChanceBonus) || 0);
    const specAll = (typeof CARGO_CLASS_SIZES !== "undefined") ? CARGO_CLASS_SIZES : null;
    const Pi = piratesApi();
    for (const type in byType) {
      const tries = Math.max(0, Number(byType[type]) || 0);
      if (!(tries > 0)) continue;
      // 掉率档来自模板的 kind（1 代 CARGO_DROP_CHANCE[enemy.kind]）
      const kind = (Pi && Pi.kindOfType) ? Pi.kindOfType(faction, type) : null;
      if (!kind) {
        warnOnce("kind|" + String(faction) + "|" + String(type),
          "[cargo] 模板 key 未登记 kind，本组不发：faction=" + faction + " 模板key=" + type);
        continue;
      }
      // 船级来自模板 key（1 代 getEnemyCargoClass(zone.faction, enemy.type)）；
      // #85：船级衰减乘区先算船级再乘掉率，公式变为 chance = min((base×(1+se)+flat)×em×classMult, 0.5)
      const cls = cargoClassOf(faction, type);
      const chance = Math.min((((base[kind] || 0) * (1 + se) + flat) * em) * (CLASS_MULT[cls] || 1), 0.5);
      let n = drawCount(tries, chance, fn);
      if (n <= 0) continue;
      if (n > MAX_DRAW_PER_GROUP) { out.clipped += n - MAX_DRAW_PER_GROUP; n = MAX_DRAW_PER_GROUP; }
      const spec = (specAll && specAll[cls]) || { sizes: ["S"], weights: [1] };
      const items = spec.sizes.map(function (s, i) { return { id: s, weight: spec.weights[i] }; });
      for (let i = 0; i < n; i++) {
        const size = cargoWeightedPick(items, fn).id;
        const k = itemIdOf(size);
        if (!k) continue;
        state.res[k] = (Number(state.res[k]) || 0) + 1;
        out.bySize[size] += 1;
        out.total += 1;
      }
    }
    return out;
  }

  // 掉落档位预览（UI 用）：返回 {S:{chance...}} 之类？直接用 cargo 的 getCargoDropInfo
  function infoOf(size, state) {
    if (typeof getCargoDropInfo !== "function") return null;
    try { return getCargoDropInfo(size, state); } catch (e) { return null; }
  }

  // ================================================================
  // 7. 具名战利品兑换（坑 4 的出口）
  // ----------------------------------------------------------------
  // 1 代把 loot:isk / loot:lp 铸成背包具名物（state.cargoLoot），靠**兑换 UI** 变现；
  // 本作没搬那个 UI，直接留着就是「看得见卖不掉」的死物品。
  // 这里补唯一出口：kind=isk → credits（÷46）、kind=lp → credits（1:1）。
  //   ⚠️ 2026-12-01：宇宙声望已删除，lp 不再进 rep 池，统一折星币。
  // ================================================================
  // 只数可兑换件（isk/lp 且 value>0），与 sellLoot/lootQuote 口径一致——
  // 其他 kind 留在背包但不占「战利品」标签的件数，也不显示成「回收 0」的死卡。
  function lootCount(state) {
    normalizeCargoLoot(state);
    const arr = Array.isArray(state && state.cargoLoot) ? state.cargoLoot : [];
    let n = 0;
    for (const it of arr) {
      if (!it || !(Number(it.value) > 0)) continue;
      if (it.kind === "isk" || it.kind === "lp") n++;
    }
    return n;
  }

  // 纯读报价：UI「预计回收」与 sellLoot 实际入账必须同一口径，不许两边各写一遍。
  // 1 代 getRecycleQuote 的写法；本作无回收凭证加成，故不加 ×1.10。
  function lootQuote(state) {
    normalizeCargoLoot(state);
    const arr = Array.isArray(state && state.cargoLoot) ? state.cargoLoot : [];
    let count = 0, credits = 0, lp = 0;
    for (const it of arr) {
      const v = Math.max(0, Number(it && it.value) || 0);
      if (!it || !(v > 0)) continue;
      // 与 sellLoot 逐值一致：isk 已归一化为星币口径；lp 1:1 进功勋。
      if (it.kind === "isk") { credits += Math.round(v); count++; }
      else if (it.kind === "lp") { lp += Math.round(v); count++; }
    }
    return { count: count, credits: credits, lp: lp };
  }

  function sellLoot(state) {
    normalizeCargoLoot(state);
    const arr = Array.isArray(state && state.cargoLoot) ? state.cargoLoot : [];
    let credits = 0, lp = 0, n = 0;
    const keep = [];
    for (const it of arr) {
      const v = Math.max(0, Number(it && it.value) || 0);
      if (!it || !(v > 0)) continue;
      // 具名战利品已归一化为星币口径（isk）/功勋口径（lp），报价与入账同一数值。
      if (it.kind === "isk") { credits += Math.round(v); n++; }
      else if (it.kind === "lp") { lp += Math.round(v); n++; }
      else keep.push(it);
    }
    if (n > 0) {
      state.cargoLoot = keep;
      if (!state.res) state.res = {};
      if (credits) state.res.credits = (Number(state.res.credits) || 0) + credits;
      if (lp) state.res.lp = (Number(state.res.lp) || 0) + lp;
    }
    return { count: n, credits: credits, lp: lp, rep: 0, left: keep.length };
  }

  installResourceBridge();
  installHostStubs();

  NSK.Engine.Cargo = {
    // 数据
    ID_MAP, AMMO_KEY, IMPLANT_REP,
    sizes, dropChance, itemIdOf,
    // 运行时
    installResourceBridge, installHostStubs,
    containerCount, rollDrop, open, openMany, infoOf,
    drawKills, drawCount,
    cargoClassOf, ENEMY_CARGO_CLASS, cargoMixOf, sizeMixOf,
    lootCount, lootQuote, sellLoot, normalizeCargoLoot, ISK_TO_CREDITS,
    unmappedIds: function () { return Object.keys(unmapped); },
    __unmapped: unmapped,
  };
})();
