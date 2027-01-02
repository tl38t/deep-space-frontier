// ================================================================
// 深空星疆 —— Engine.FactionShop：势力商店（蓝图永久买断）
//
// 设计正本：深空星疆·势力商店_设计稿.md（2026-11-25 定稿，2026-11-28 实装）
//   商品池 41 张 = 装备 27 + 舰船 14
//     · 装备：equipment.js 现有 faction 字段（federation 6 / angel 10 / blood 11）
//             faction 为空的 7 件是考古稀有池专属（RARE_BLUEPRINT_ONLY），**不进商店**
//     · 舰船：ships.js SHIP_BLUEPRINT_DEFS 14 艘（1 代 18 艘扣掉 sansha 4 艘）
//   ★ 2026-12-15：2 级舱段 28 件全 blueprint（19 势力型 + 9 拓殖议会 II 型）。
//     19 势力型：友善 600 + 星堡，1,500 功勋 + 500,000 星币双币付清；
//     9 张 II 型：拓殖议会，700 功勋 + 10,000 星币。
//     ⚠️ 买断写 ownedBlueprints（键 `module:<配方键>`），回总装船坞制造，可重复制造。
//   sansha 静默集群 14 张（10 装备 + 4 舰船）**挂起**：商店不展示、不加门禁，走战斗掉落。
//
// ★ 2026-12-01 变更：26 张增强剂蓝图**移出商店**（对回 1 代）。
//   1 代增强剂蓝图从来不可购买 —— 24 张在考古 location.boosterBlueprints（archaeology.js:470），
//   2 张（neural_booster_r/l）在货柜掉落（1 代 data/cargo.js:266-271）。
//   本作考古池已完整搬入这 24 张，商店再卖就是双渠道 ⇒ 能买谁还去挖，考古整条线变死内容。
//   因此 BOOSTER_PRICE（自创 15/35/70）与 BOOSTER_SERIES_OWNER 一并删除。
//
// 键格式铁律（与 1 代 actions.js:196/339 同口径，三套互不冲突）：
//   装备   "equipment:<equipId>"
//   舰船   裸 shipId
//   2 级舱段 "module:<配方键>"（28 型全蓝图，见 Ships.tier2BlueprintKey / hasTier2Blueprint）
//
// 校验顺序严格照 1 代 Base.buyBlueprint：
//   已拥有 → 归属合法 → 关系门槛（仅装备）→ 舰基等级（仅舰船）→ 余额 → 扣款 → 写键
//
// 付款：装备/阵营舰船付 lp（功勋，1 代 LP）；中立 6 艘付 credits（1 代 ISK 50,000）。
//
// ★ 2026-12-16 势力商店重做（DS-势力商店重做/00-实装说明.md）：
//   · 新增「每日补给」独立供货（Data.Supply，56 商品 / 105 上架位 / 10 家可交易势力）：
//     quoteSupply / buySupply / supplyProducts / supplyStores；共享次数 state.factionSupply。
//   · 永久品保留 items/check/buy 契约，仅同步 14 项声望门槛（6 装备 + 8 舰船）并统一关系判定。
//   · 日常补给不写 ownedBlueprints、不触发任何生产/采集/任务/教程计数，只发普通消耗库存。
//
// ⚠️ 本模块只写 state.ownedBlueprints —— 它同时是「装备制造 / 增强剂制造 / 舰船制造」三处
//    门禁的唯一事实源（production.buildEquipment / Booster.canCraft / production.buildShip），
//    商店之外**不得**再有别的授予通道（迁移与初始免费集除外，见 migrate）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.FactionShop = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.FactionShop = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // 势力商店**永不展示**的势力（挂起）；sansha 的装备/舰船数据仍在，只是没有购买入口。
  const SUSPENDED = { sansha: 1 };

  // 中立舰船挂在哪一势力的页签下（设计稿 §1.3：联邦拓殖公社页的「中立船坞」）
  const NEUTRAL_HOME = "federation";

  const EQ_CAT_NAME = {
    archaeology: "考古", mining: "采矿", gas: "气云", combat: "战斗",
    shield: "护盾", repair: "维修", salvage: "打捞", industry: "工业",
  };

  function G() {
    if (typeof window !== "undefined" && window.NSK) return window.NSK;
    if (typeof globalThis !== "undefined" && globalThis.NSK) return globalThis.NSK;
    return null;
  }
  function EqData() { const N = G(); return (N && N.Data && N.Data.Equipment) || null; }
  function ShipData() { const N = G(); return (N && N.Data && N.Data.Ships) || null; }
  function FacData() { const N = G(); return (N && N.Data && N.Data.Factions) || null; }
  function ResData() { const N = G(); return (N && N.Data && N.Data.Resources) || null; }
  function RepData() { const N = G(); return (N && N.Data && N.Data.Reputation) || null; }
  function SupplyData() { const N = G(); return (N && N.Data && N.Data.Supply) || null; }

  // 资源显示名/图标（lp=功勋、credits=星币，均取 data/resources.js 的 TOP 登记）
  function curMeta(cur) {
    const R = ResData();
    const m = R && R.meta ? R.meta(cur) : null;
    return m ? { name: m.name, icon: m.icon } : { name: "星币", icon: "" };
  }

  // 门槛文案：把声望值翻成档名（玩家不该看到 25200 这种数）
  function relText(value) {
    const N = G();
    const Rep = (N && N.Data && N.Data.Reputation) ? N.Data.Reputation : null;
    if (Rep) { const t = Rep.tierOf(value); return t ? t.name : String(value); }
    return String(value);
  }

  // 装备加成 → 一行中文。2026-12-07：改用 Data.Equipment 的共用口径，
  // 不再自己猜「|v|<1 才算百分比」（1.2 其实是 +120%，旧写法会显示成 +1.2）。
  function eqDesc(eq) {
    if(eq.drone)return eq.description+" · "+eq.drone.mbps+" Mbit/s";
    const Eq = EqData();
    const labels = (Eq && Eq.BONUS_LABELS) || {};
    if (eq.deathspaceTier && eq.combat) {
      const c = eq.combat;
      return c.kind === "weapon" ? "基础伤害 " + c.baseDamage + " · 命中 " + c.baseHit + "%" : "单次修复 " + c.amount;
    }
    const b = (eq && eq.bonuses) || {};
    const out = [];
    for (const k in b) {
      const v = b[k];
      const txt = (typeof v !== "number") ? String(v)
        : ((Eq && Eq.bonusTextOf) ? Eq.bonusTextOf(k, v)
          : ((Math.abs(v) < 1 ? (v > 0 ? "+" : "") + (v * 100).toFixed(0) + "%" : (v > 0 ? "+" : "") + v)));
      out.push((labels[k] || k) + " " + txt);
    }
    return out.join(" · ") || (EQ_CAT_NAME[eq && eq.cat] || "装备");
  }

  // 目录：一次性构建（纯派生，无状态依赖），UI 每次渲染重取以跟随数据热改
  //   → [{ kind:"equip"|"booster"|"ship"|"module", id, key, name, factionId, price, currency,
  //        relFaction, relMin, bodyLevel, tag, desc, neutral, reqMat }]
  // ================================================================
  // 加密数据作为蓝图「解锁材料」（2026-12-12 回填，1 代 LP_STORE_BLUEPRINTS 原值）
  //   1 代买这 6 张蓝图，除功勋外还要付对应档位的势力加密数据：
  //     天使低级 ×5 / 天使低级 ×5 / 血袭者中级 ×8 / 萨沙高级 ×10 ×3
  //   本作此前只收功勋 —— 加密数据只剩「造船稀有材料」一个出口（SHIP_MATERIAL_COST），
  //   这里按 1 代补回第二个出口，两张出口表都改了才算「消费方补齐」。
  //   ⚠️ 键必须是 Resources.encKey 的产物（enc_<势力>_<档位>）；改表前先核对 Resources.ENC。
  // ================================================================
  const BP_DATA_COST = {
    raider_mining_laser:           { key: "enc_angel_low",   qty: 5 },
    raider_gas_harvester:          { key: "enc_angel_low",   qty: 5 },
    alliance_drone_link:           { key: "enc_blood_mid",   qty: 8 },
    alliance_mineral_assimilation: { key: "enc_sansha_high", qty: 10 },
    alliance_gas_assimilation:     { key: "enc_sansha_high", qty: 10 },
    alliance_salvage_injector:     { key: "enc_sansha_high", qty: 10 },
  };
  function matNameOf(key) {
    const N = G();
    const R = (N && N.Data) ? N.Data.Resources : null;
    const m = (R && R.meta) ? R.meta(key) : null;
    return m ? m.name : R?.displayName?.(key) || "未知材料";
  }

  function items() {
    const out = [];
    const Eq = EqData(), Ship = ShipData(), Fac = FacData();
    const facs = (Fac && Fac.FACTIONS) || [];
    const known = {};
    facs.forEach(f => { known[f.id] = f; });

    // ① 装备蓝图
    if (Eq && Eq.all) {
      for (const eq of Eq.all()) {
        if (!eq.requiresBlueprint) continue;
        if (!eq.faction) continue;                    // 考古稀有 7 件：只走稀有池，不进商店
        if (eq.deathspaceTier <= 6 && eq.sourceDeathspaceId) {
          const site = G()?.Data?.DeathSpace?.byId(eq.sourceDeathspaceId);
          const home = SUSPENDED[eq.faction] ? NEUTRAL_HOME : eq.faction;
          out.push({
            kind: "equip", id: eq.id, key: Eq.bpKey(eq.id), name: eq.name, img: eq.img,
            factionId: home, relFaction: home, relMin: 0, bodyLevel: 0,
            price: Eq.shopPrice(eq), currency: "lp",
            tag: eq.deathspaceTier + "/10 · Lv" + eq.level,
            desc: eqDesc(eq) + (site ? " · 材料来源：" + site.name : "")
          });
          continue;
        }
        if (SUSPENDED[eq.faction]) continue;          // sansha：挂起
        if (!known[eq.faction]) continue;
        out.push({
          kind: "equip", id: eq.id, key: Eq.bpKey(eq.id), name: eq.name, img: eq.img,
          factionId: eq.faction,
          price: (Eq.shopPrice ? Eq.shopPrice(eq) : 40), currency: "lp",
          relFaction: eq.faction,
          relMin: (eq.requiresRel && eq.requiresRel[eq.faction]) || 0,
          bodyLevel: 0,
          tag: "装备 · Lv" + (eq.level || 1) + " · " + (eq.drone ? eq.drone.size+"无人机" : EQ_CAT_NAME[eq.cat] || "通用"),
          desc: eqDesc(eq),
          // ★ 12-12：1 代这 6 张蓝图另收加密数据（见 BP_DATA_COST）
          reqMat: BP_DATA_COST[eq.id] || null,
        });
      }
    }

    // ② 舰船蓝图（ships.js SHIP_BLUEPRINT_DEFS 为唯一真值）
    const defs = (Ship && Ship.SHIP_BLUEPRINT_DEFS) || {};
    for (const sid in defs) {
      const d = defs[sid];
      if (SUSPENDED[d.factionId]) continue;
      const sh = Ship.shipById(d.shipId);
      if (!sh) continue;
      const home = d.factionId || NEUTRAL_HOME;
      if (!known[home]) continue;
      out.push({
        kind: "ship", id: d.shipId, key: d.shipId, name: sh.name,
        factionId: home,
        price: d.price, currency: (d.currency === "rep" ? "lp" : d.currency),
        relFaction: home, relMin: d.relMin || 0, bodyLevel: d.bodyLevelReq || 0,
        neutral: !d.factionId,
        tag: "舰船蓝图 · 需舰基 Lv." + ((d.bodyLevelReq || 0) + 1),
        desc: "解锁后可在总装船坞建造「" + sh.name + "」（一次性买断，无限建造）",
      });
    }

    // ③ 2 级舱段势力蓝图 19 型（2026-12-15，见下方 tier2ModuleItems）
    tier2ModuleItems(Ship, known, out);
    // ④ 拓殖议会 II 型蓝图（2026-12-14 v6，见下方 tier2IIBlueprintItems）
    tier2IIBlueprintItems(Ship, known, out);
    return out;
  }

  // ③ 2 级舱段势力蓝图（19 型，唯一真值 Ships.MODULE_TIER2_SHOP_DEFS）
  //   · 归属按 v6 表；门槛友善 600 + 星堡；价 1,500 功勋 + 500,000 星币（reqMat 通道）双币同扣。
  //   · 2026-12-15 用户最终口径：卖的是**蓝图**，买断写 ownedBlueprints（键 `module:<配方键>`），
  //     再回总装船坞按造价表制造（1 级星币 ×5 + 材料 6 项 + 1800s），可重复制造。
  function tier2ModuleItems(Ship, known, out) {
    const defs = (Ship && Ship.MODULE_TIER2_SHOP_DEFS) || {};
    for (const rk in defs) {
      const d = defs[rk];
      if (!d || SUSPENDED[d.factionId]) continue;
      if (!known[d.factionId]) continue;
      const sp = (Ship.moduleSpec ? Ship.moduleSpec(rk) : null);
      if (!sp) continue;
      out.push({
        kind: "modulebp", id: rk,
        key: (Ship.tier2BlueprintKey ? Ship.tier2BlueprintKey(rk) : ("module:" + rk)),
        name: sp.name,
        factionId: d.factionId,
        price: d.price, currency: (d.currency === "rep" ? "lp" : (d.currency || "lp")),
        relFaction: d.factionId, relMin: d.relMin || 0,
        bodyLevel: d.bodyLevelReq || 0,
        cap: d.cap || 1,
        tag: "2 级舱段蓝图",
        effect: (sp.effect || "永久产能"),
        desc: "解锁后可在总装船坞制造「" + sp.name + "」（一次性买断，可重复制造）",
        reqMat: (d.credits ? { key: "credits", qty: d.credits } : null),
      });
    }
  }

  // ④ 拓殖议会「II 型」蓝图（2026-12-14 v6）：9 张，1 级 9 类各一张。
  //   · 唯一真值 Ships.MODULE_TIER2_II_DEFS；价 700 功勋 + 10,000 星币（reqMat 通道）。
  //   · 这是**蓝图**：买断写 ownedBlueprints（键 `module:<配方键>`），之后回总装船坞制造成品。
  //   · 与 19 型势力蓝图同属 kind="modulebp"，只是价格与造价走 ×0.7 的独立表。
  function tier2IIBlueprintItems(Ship, known, out) {
    const defs = (Ship && Ship.MODULE_TIER2_II_DEFS) || {};
    for (const rk in defs) {
      const d = defs[rk];
      if (!d || SUSPENDED[d.factionId]) continue;
      if (!known[d.factionId]) continue;
      const sp = (Ship.moduleSpec ? Ship.moduleSpec(rk) : null);
      if (!sp) continue;
      out.push({
        kind: "modulebp", id: rk,
        key: (Ship.tier2BlueprintKey ? Ship.tier2BlueprintKey(rk) : ("module:" + rk)),
        name: sp.name,
        factionId: d.factionId,
        price: d.price, currency: (d.currency === "rep" ? "lp" : (d.currency || "lp")),
        relFaction: d.factionId, relMin: d.relMin || 0,
        bodyLevel: d.bodyLevelReq || 0,
        cap: d.cap || 1,
        tag: "2 级舱段蓝图",
        effect: (sp.effect || "通用效果"),
        desc: "解锁后可在总装船坞制造「" + sp.name + "」（一次性买断，可重复制造）",
        reqMat: (d.credits ? { key: "credits", qty: d.credits } : null),
      });
    }
  }

  // 按势力分组（含 sansha 空页，供 UI 展示「已挂起」说明）
  //   → { list:[{ id,name,color,tier,questGiver,items[],equip[],booster[],ship[],hull[] }], total }
  function catalog() {
    const Fac = FacData(), Ship = ShipData();
    const all = items();
    const list = [];
    const byId = {};
    ((Fac && Fac.FACTIONS) || []).forEach(f => {
      const row = { id: f.id, name: f.name, color: f.color, tier: f.tier, questGiver: f.questGiver !== false,
        suspended: !!SUSPENDED[f.id], items: [], equip: [], booster: [], ship: [], module: [], modulebp: [], hull: [] };
      list.push(row); byId[f.id] = row;
    });
    for (const it of all) {
      const row = byId[it.factionId];
      if (!row) continue;
      row.items.push(it);
      (it.kind === "equip" ? row.equip : it.kind === "booster" ? row.booster
        : it.kind === "module" ? row.module : it.kind === "modulebp" ? row.modulebp : row.ship).push(it);
    }
    // 母舰信息卡（只读，购买入口仍在舰基页 Base.buyBlueprint）
    ((Ship && Ship.BASE_HULLS) || []).forEach(h => {
      const row = byId[h.factionId];
      if (row && h.relationReq > 0) row.hull.push(h);
    });
    return { list, total: all.length, byId };
  }

  function relationOf(state, fid) {
    const ent = ((state && state.factions) || []).find(x => x.id === fid);
    return ent ? (Number(ent.rep) || 0) : 0;
  }
  // 关系档判定（2026-12-16）：声望八档只认 Data.Reputation.signOf；
  //   警戒/敌对/死敌（sign<0）只看不买；中立门槛 0 表示「大于 -200」，不能用 rep >= 0 直接比。
  function relationSign(rep) {
    const R = RepData();
    if (R && R.signOf) return R.signOf(rep);
    const r = Number(rep) || 0;
    return r >= 600 ? 1 : (r > -200 ? 0 : -1);
  }
  function tierNameOf(rep) {
    const R = RepData();
    return R && R.tierName ? R.tierName(rep) : String(rep);
  }
  function thresholdOfSign(sign) {
    const R = RepData();
    if (R && R.entryRep) return R.entryRep(sign);
    if (R && R.thresholdOf) return R.thresholdOf(sign);
    return [0, 600, 3800, 12600, 25200][sign] || 0;
  }
  // 永久品 check / buy 共用的关系判断（item.relMin<=0 视为中立档：要求 sign>=0）
  function relationGate(state, relFaction, relMin) {
    const rep = relationOf(state, relFaction);
    const sign = relationSign(rep);
    const min = Number(relMin) || 0;
    const reqSign = min > 0 ? relationSign(min) : 0;
    if (sign >= reqSign) return { ok: true, rep: rep, sign: sign, reqSign: reqSign, need: 0, gap: 0 };
    const need = thresholdOfSign(reqSign);
    return { ok: false, rep: rep, sign: sign, reqSign: reqSign, need: need, gap: Math.max(0, need - rep) };
  }
  function factionAccountOf(state, fid) {
    return ((state && state.factions) || []).find(x => x && x.id === fid) || null;
  }

  // 付账（2026-12-01，1 代 core/actions.js:211 原式）：currency 二选一，不是双扣。
  //   · "lp"      = 功勋 → state.res.lp（势力装备/舰船蓝图）
  //   · "credits" = 星币 → 中立船坞的基础舰
  //   声望 f.rep 只做**门槛**（八档，等价于 1 代的「装备生产许可 D/C/B/A/S」），永不因消费而减少，
  //   所以不存在「买了就掉档」的问题 —— 1 代就是靠「许可管门槛、LP 管钱」这两本账分离的。
  function balanceOf(state, item) {
    if (!item) return 0;
    return Number((state && state.res && state.res[item.currency]) || 0);
  }
  // 扣款：返回 false 表示账目不存在（不静默吞掉）
  function spend(state, item, amount) {
    if (!state || !item) return false;
    if (!state.res) return false;
    state.res[item.currency] = (Number(state.res[item.currency]) || 0) - amount;
    return true;
  }
  function hasKey(state, key) {
    return Array.isArray(state && state.ownedBlueprints) && state.ownedBlueprints.indexOf(key) >= 0;
  }

  // 实际售价（2026-12-04 外交线「市场准入」乘区）
  //   只折售价，不动声望门槛 / 舰基等级 / 已拥有判定；下限 1（折扣再深也不会白送）。
  //   check / buy 必须共用同一函数 —— 否则会出现「按钮亮着但买不动」。
  function priceOf(state, item) {
    if (!item) return 0;
    const base = Math.max(0, Number(item.price) || 0);
    const N = G();
    const Th = (N && N.Engine) ? N.Engine.Tech : null;
    const m = (Th && Th.shopPriceMult) ? Th.shopPriceMult(state) : 1;
    return Math.max(1, Math.round(base * m * (1-(N?.Engine?.State?.Traits?.commander(state)?.mods?.shop||0))));
  }

  // 单件可购性判定（UI 显示与 buy 共用同一套规则，避免「按钮亮着但买不动」）
  //   → { ok, why, tone } tone: "ok" | "owned" | "lock"
  function check(state, item) {
    if (!item) return { ok: false, why: "商品不存在", tone: "lock" };
    // 归属判定：全部 28 型 2 级都是蓝图，统一走键（2026-12-15）
    if (hasKey(state, item.key)) return { ok: false, why: "已拥有", tone: "owned" };
    // 缺失账户 / 挂起势力 / 负声望档：只看不买（2026-12-16 与 buy 共用同一判定）
    if (item.relFaction) {
      if (!factionAccountOf(state, item.relFaction)) return { ok: false, why: "该势力账户缺失，无法交易", tone: "lock" };
      const rg = relationGate(state, item.relFaction, item.relMin);
      if (!rg.ok) return { ok: false, why: "需「" + tierNameOf(rg.need) + "」（当前 " + tierNameOf(rg.rep) + "）", tone: "lock" };
    }
    // 舰船蓝图 / 2 级舱段蓝图（含 II 型）受舰基核心等级约束
    if ((item.kind === "ship" || item.kind === "module" || item.kind === "modulebp") && item.bodyLevel > ((state && state.base && state.base.bodyLevel) || 0))
      return { ok: false, why: "需舰基 Lv." + (item.bodyLevel + 1), tone: "lock" };
    // ★ 12-12：蓝图解锁材料（加密数据）—— 与 buy 同判据，避免「按钮亮着但买不动」
    if (item.reqMat) {
      const haveM = Number((state && state.res && state.res[item.reqMat.key]) || 0);
      if (haveM < item.reqMat.qty) {
        return { ok: false, why: "另需 " + matNameOf(item.reqMat.key) + " ×" + item.reqMat.qty + "（持有 " + haveM + "）", tone: "lock" };
      }
    }
    const have = balanceOf(state, item);
    if (have < priceOf(state, item)) return { ok: false, why: curMeta(item.currency).name + "不足", tone: "lock" };
    return { ok: true, why: "购买", tone: "ok" };
  }

  // 购买：校验顺序照 1 代 Base.buyBlueprint（已拥有 → 归属 → 关系 → 舰基等级 → 余额 → 扣款 → 写键）
  //   2 级舱段（kind=modulebp）：付清后只写 ownedBlueprints，回总装船坞制造，不给成品。
  function buy(state, kind, id) {
    if (!state || typeof state !== "object") return { ok: false, err: "存档未就绪" };
    const it = items().find(x => x.kind === kind && x.id === id);
    if (!it) return { ok: false, err: "商品不存在（或已挂起）" };
    if (!Array.isArray(state.ownedBlueprints)) state.ownedBlueprints = [];
    if (hasKey(state, it.key)) return { ok: false, item: it, err: "已拥有该蓝图" };
    if (it.relFaction) {
      if (!factionAccountOf(state, it.relFaction)) return { ok: false, item: it, err: "该势力账户缺失，无法交易" };
      const rg = relationGate(state, it.relFaction, it.relMin);
      if (!rg.ok) {
        const f = FacData() && FacData().factionById ? FacData().factionById(it.relFaction) : null;
        return { ok: false, item: it, err: "声望不足（" + (f ? f.name : it.relFaction) + " 需「" + tierNameOf(rg.need) + "」，当前「" + tierNameOf(rg.rep) + "」）" };
      }
    }
    if (it.kind === "ship" || it.kind === "module" || it.kind === "modulebp") {
      const body = (state.base && state.base.bodyLevel) || 0;
      if (body < it.bodyLevel) return { ok: false, item: it, err: "舰基核心等级不足（需 Lv." + (it.bodyLevel + 1) + "）" };
    }
    const have = balanceOf(state, it);
    const paid = priceOf(state, it);
    if (have < paid) {
      return { ok: false, item: it, err: curMeta(it.currency).name + "不足（需 " + paid + "，当前 " + Math.floor(have) + "）" };
    }
    if (!spend(state, it, paid)) return { ok: false, item: it, err: "账目异常，扣款失败" };
    // ★ 12-12：蓝图解锁材料最后扣（功勋先过账再扣材料，避免「材料扣了但功勋不足」的半截状态）
    if (it.reqMat) {
      const haveM = Number((state.res && state.res[it.reqMat.key]) || 0);
      if (haveM < it.reqMat.qty) {
        state.res[it.currency] = (Number(state.res[it.currency]) || 0) + paid;   // 回滚
        return { ok: false, item: it, err: "另需 " + matNameOf(it.reqMat.key) + " ×" + it.reqMat.qty + "（持有 " + haveM + "）" };
      }
      state.res[it.reqMat.key] = haveM - it.reqMat.qty;
    }
    // 授予：28 型 2 级全是蓝图 —— 统一写 ownedBlueprints，回总装船坞制造（2026-12-15）
    state.ownedBlueprints.push(it.key);
    const Tm = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
    if (Tm) Tm.record(state, "diplomacyBlueprint", 1);
    if (it.currency === "lp" && paid > 0) globalThis.window?.NSK?.Engine?.Achievements?.mark(state,"K09");
    return { ok: true, item: it, paid: paid, currency: it.currency };
  }

  // —— 老档迁移 A（设计稿 §3，一次性回落，幂等，不升 STATE_VERSION）——
  //   老档被 BP_GRANT_ALL 全量污染，留着门禁形同虚设 → 清空 → 发初始免费集 → 打标记。
  //   新档（ownedBlueprints 本就是空）同样走一遍，只是本来就没东西可清。
  function migrate(state) {
    if (!state || typeof state !== "object") return { ok: false, changed: false };
    if (state.shopMigrated === true) return { ok: true, changed: false, owned: Array.isArray(state.ownedBlueprints) ? state.ownedBlueprints.length : 0 };
    const Eq = EqData();
    const free = (Eq && Eq.FREE_BLUEPRINT_KEYS) ? Eq.FREE_BLUEPRINT_KEYS.slice() : [];
    const before = Array.isArray(state.ownedBlueprints) ? state.ownedBlueprints.length : 0;
    state.ownedBlueprints = free.slice();
    state.shopMigrated = true;
    return { ok: true, changed: true, cleared: before, granted: free.length };
  }

  // ================================================================
  // 每日补给（2026-12-16 势力商店重做）
  //   · 唯一设计清单 Data.Supply（由 DS-势力商店重做/01-supply.json 生成，随游戏打包离线可用）
  //   · 价格：F = clamp((1-声望优惠) × 科技系数 × (1-指挥官 mods.shop), 0.60, 1)
  //           首份 P = max(1, floor(配置首价 × F + 0.5))（整数定点半入），第 n+1 份 = P × 2^n
  //   · 共享次数：state.factionSupply = { version:1, day, counts:{key:n} }（只存非零合法次数）
  //   · 日号：floor((UTC ms + 8h) / 24h)（北京时间 00:00 重置，与系统时区无关）
  // ================================================================
  const SUPPLY_VERSION = 1;
  const SUPPLY_RESET_OFFSET_MS = 8 * 3600 * 1000;
  const SUPPLY_DAY_MS = 24 * 3600 * 1000;
  const SUPPLY_REP_DISCOUNT = [0, 0.05, 0.10, 0.15, 0.20];   // sign 0 中立 .. 4 崇拜
  const SUPPLY_FLOOR = 0.60;
  const SUPPLY_PRICE_SCALE = 1000000;                        // 定点十进制：F 取 6 位小数
  const SUPPLY_CONFIRM = { credits: 50000, lp: 50 };

  // 测试可注入时钟（毫秒）；游戏内不传参，统一走 Date.now()
  let supplyClock = null;
  function supplyNow() { return supplyClock ? Number(supplyClock()) : Date.now(); }
  function setSupplyClock(fn) { supplyClock = (typeof fn === "function") ? fn : null; }
  function dayOf(ms) { return Math.floor((Number(ms || 0) + SUPPLY_RESET_OFFSET_MS) / SUPPLY_DAY_MS); }
  function msUntilReset(ms) {
    const cur = Number(ms || 0) + SUPPLY_RESET_OFFSET_MS;
    return (Math.floor(cur / SUPPLY_DAY_MS) + 1) * SUPPLY_DAY_MS - cur;
  }
  function fmtNum(v) {
    const n = Math.round(Number(v) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  // 目录索引（纯派生缓存，按 Data.Supply.products 引用失效）
  let _supplyIdx = null, _supplySrc = null;
  function supplyIndex() {
    const S = SupplyData();
    if (!S || !Array.isArray(S.products)) {
      return { byKey: Object.create(null), list: [], stores: [], storeById: Object.create(null), order: Object.create(null) };
    }
    if (_supplyIdx && _supplySrc === S.products) return _supplyIdx;
    const byKey = Object.create(null), list = [], storeById = Object.create(null), order = Object.create(null);
    S.products.forEach(function (p, i) {
      if (!p || typeof p.key !== "string" || !p.key) return;
      if (byKey[p.key]) return;                               // 重复 key 只认首条
      const row = Object.assign({}, p, { index: i });
      byKey[p.key] = row; list.push(row);
    });
    const stores = Array.isArray(S.stores) ? S.stores.slice() : [];
    stores.forEach(function (st, i) {
      if (st && st.id) { storeById[st.id] = Object.assign({}, st, { order: i }); order[st.id] = i; }
    });
    _supplyIdx = { byKey: byKey, list: list, stores: stores, storeById: storeById, order: order };
    _supplySrc = S.products;
    return _supplyIdx;
  }

  // 货物名称/图标一律走游戏现有定义，配置里的 name 只作兜底
  function supplyDisplay(p) {
    const N = G();
    if (!p) return { name: "", icon: "" };
    if (p.kind === "res" || p.kind === "fuel" || p.kind === "ammo") {
      const R = ResData();
      const m = R && R.meta ? R.meta(p.key) : null;
      return { name: (m && m.name) || p.name || p.key, icon: (m && m.icon) || "" };
    }
    if (p.kind === "probe") {
      const AC = N && N.Data && N.Data.ArchaeologyContent;
      const pr = AC && AC.probeById ? AC.probeById(p.key) : null;
      return { name: (pr && pr.name) || p.name || p.key, icon: "📡" };
    }
    if (p.kind === "booster") {
      const B = N && N.Engine && N.Engine.Booster;
      const it = B && B.getItem ? B.getItem(p.key) : null;
      return { name: (it && it.name) || p.name || p.key, icon: "🧪" };
    }
    return { name: p.name || p.key, icon: "" };
  }

  // 货物定义有效性（数量/价格/库存入口都能落地才允许上架）
  function supplyDefValid(p) {
    if (!p) return { ok: false, err: "货物不存在" };
    const N = G();
    if (!(Number(p.qty) > 0) || !(Number(p.limit) >= 1)) return { ok: false, err: "货物配置无效" };
    if (!(Number(p.credits) > 0) || !(Number(p.lp) > 0)) return { ok: false, err: "货物价格无效" };
    const R = ResData();
    if (p.kind === "res") {
      if (!R || !R.ALL || !R.ALL[p.key]) return { ok: false, err: "资源定义缺失" };
    } else if (p.kind === "fuel") {
      if (p.key !== "fuel") return { ok: false, err: "燃料键无效" };
      if (!R || !R.ALL || !R.ALL.fuel) return { ok: false, err: "燃料定义缺失" };
    } else if (p.kind === "ammo") {
      if (!["ammo_laser", "ammo_missile", "ammo_cannon"].includes(p.key) || !R || !R.ALL || !R.ALL[p.key])
        return { ok: false, err: "弹药定义缺失" };
    } else if (p.kind === "probe") {
      const AC = N && N.Data && N.Data.ArchaeologyContent;
      if (!AC || !AC.probeById || !AC.probeById(p.key)) return { ok: false, err: "探针定义缺失" };
    } else if (p.kind === "booster") {
      const B = N && N.Engine && N.Engine.Booster;
      if (!B || !B.getItem || !B.getItem(p.key)) return { ok: false, err: "增强剂定义缺失" };
    } else return { ok: false, err: "未知货物类别" };
    return { ok: true };
  }

  // 10 家可交易势力（按 Data.Supply.stores 顺序；挂起/无效势力无入口）
  function supplyStores() {
    const idx = supplyIndex();
    const Fac = FacData();
    const out = [];
    idx.stores.forEach(function (st) {
      if (!st || !st.id || SUSPENDED[st.id]) return;
      const meta = Fac && Fac.factionById ? Fac.factionById(st.id)
        : ((Fac && Fac.FACTIONS) || []).find(function (f) { return f.id === st.id; });
      if (!meta) return;
      out.push({
        id: st.id, name: st.name || meta.name, color: meta.color || "#4fc4d3",
        theme: st.theme || "", tier: meta.tier || "minor", contact: meta.contact || null,
        order: idx.order[st.id],
      });
    });
    return out;
  }

  // 全部商品（附显示名/图标/索引/所属店顺序），供 UI 搜索与跨店合并用
  function supplyProducts() {
    const idx = supplyIndex();
    const Fac = FacData();
    return idx.list.map(function (p) {
      const disp = supplyDisplay(p);
      return {
        key: p.key, name: disp.name, icon: disp.icon, kind: p.kind,
        qty: Number(p.qty) || 0, credits: Number(p.credits) || 0, lp: Number(p.lp) || 0,
        limit: Math.max(1, Math.floor(Number(p.limit) || 1)), rep: Number(p.rep) || 0,
        permit: p.permit || "none", factionIds: (p.factionIds || []).slice(),
        index: p.index, stores: (p.factionIds || []).map(function (fid) {
          const meta = Fac && Fac.factionById ? Fac.factionById(fid)
            : ((Fac && Fac.FACTIONS) || []).find(function (f) { return f.id === fid; });
          return { id: fid, name: meta ? meta.name : fid, color: meta ? meta.color : "#4fc4d3" };
        }),
      };
    });
  }

  // 单店 + 单商品解析（必须真的属于该店，否则拒绝）
  function supplyProductFor(storeId, key) {
    if (typeof storeId !== "string" || !storeId || typeof key !== "string" || !key)
      return { ok: false, err: "商品参数无效" };
    if (SUSPENDED[storeId]) return { ok: false, err: "该势力已挂起，不开放交易" };
    const idx = supplyIndex();
    const store = idx.storeById[storeId];
    if (!store) return { ok: false, err: "无效势力或不开放交易" };
    const Fac = FacData();
    const meta = Fac && Fac.factionById ? Fac.factionById(storeId)
      : ((Fac && Fac.FACTIONS) || []).find(function (f) { return f.id === storeId; });
    if (!meta) return { ok: false, err: "无效势力" };
    if (!Object.prototype.hasOwnProperty.call(idx.byKey, key)) return { ok: false, err: "货物不存在" };
    const p = idx.byKey[key];
    if (!Array.isArray(p.factionIds) || p.factionIds.indexOf(storeId) < 0)
      return { ok: false, err: "该店不出售此货物" };
    const dv = supplyDefValid(p);
    if (!dv.ok) return { ok: false, err: dv.err };
    return { ok: true, product: p, store: store, meta: meta };
  }

  // 规范化/清洗 state.factionSupply（幂等；旧档无字段→补空；跨日清零；回拨保留）
  function ensureSupply(state, nowIn) {
    const now = (nowIn == null) ? supplyNow() : Number(nowIn);
    const day = dayOf(now);
    if (!state || typeof state !== "object") return { version: SUPPLY_VERSION, day: day, counts: {} };
    let fs = state.factionSupply;
    if (!fs || typeof fs !== "object" || Array.isArray(fs))
      fs = state.factionSupply = { version: SUPPLY_VERSION, day: day, counts: {} };
    fs.version = SUPPLY_VERSION;
    let d = Math.floor(Number(fs.day));
    if (!isFinite(d)) d = day;
    const raw = fs.counts;
    let counts = (raw && typeof raw === "object" && !Array.isArray(raw)) ? raw : {};
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) counts = {};
    // 跨日（正向前进）：只清一次；回拨（day < d）：保留较大日号与次数
    if (day > d) { d = day; counts = {}; }
    const idx = supplyIndex();
    const clean = {};
    const keys = Object.keys(counts);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
      if (!Object.prototype.hasOwnProperty.call(idx.byKey, k)) continue;   // 异常条目隔离
      let v = Number(counts[k]);
      if (!isFinite(v) || v <= 0) continue;
      v = Math.floor(v);
      const lim = Math.max(1, Math.floor(Number(idx.byKey[k].limit) || 1));
      if (v > lim) v = lim;
      if (v > 0) clean[k] = v;
    }
    fs.day = d;
    fs.counts = clean;
    state.factionSupply = fs;
    return fs;
  }
  function ownCount(counts, key) {
    if (!counts || typeof counts !== "object") return 0;
    if (!Object.prototype.hasOwnProperty.call(counts, key)) return 0;
    const v = Number(counts[key]);
    return isFinite(v) && v > 0 ? Math.floor(v) : 0;
  }

  // 库存读法（与下次实际消耗共用同一字段）
  function supplyStockOf(state, p) {
    if (!state || !p) return 0;
    const N = G();
    if (p.kind === "fuel") {
      const v = (state.base && state.base.fuel != null) ? state.base.fuel : (state.res && state.res.fuel);
      return Math.max(0, Number(v) || 0);
    }
    if (p.kind === "res" || p.kind === "ammo") return Math.max(0, Number(state.res && state.res[p.key]) || 0);
    if (p.kind === "probe") {
      const A = state.archaeology;
      return Math.max(0, Number(A && A.probes && A.probes[p.key]) || 0);
    }
    if (p.kind === "booster") {
      const B = N && N.Engine && N.Engine.Booster;
      if (B && B.inventoryCount) return Math.max(0, Number(B.inventoryCount(state, p.key)) || 0);
      return Math.max(0, Number(state.res && state.res[p.key]) || 0);
    }
    return 0;
  }

  // 声望优惠（负档封锁，不给折扣）
  function supplyRepDiscountOf(rep) {
    const sign = relationSign(rep);
    if (sign < 0) return 0;
    return SUPPLY_REP_DISCOUNT[Math.min(4, sign)] || 0;
  }
  // 综合系数 F：声望 × 外交科技 shopPriceMult × 当前指挥官 mods.shop，再乘军团精通·采购协议
  //   (1−0.02×级)，最后统一夹到 [0.60, 1]（先乘再夹，避免下限被二次压低）。
  function supplyFactor(state, rep) {
    const N = G();
    let tech = 1;
    const Th = N && N.Engine && N.Engine.Tech;
    if (Th && Th.shopPriceMult) {
      const v = Number(Th.shopPriceMult(state));
      if (isFinite(v) && v > 0) tech = v;
    }
    let cmd = 0;
    const Tr = N && N.Engine && N.Engine.State && N.Engine.State.Traits;
    const c = Tr && Tr.commander ? Tr.commander(state) : null;
    if (c && c.mods && isFinite(Number(c.mods.shop))) cmd = Number(c.mods.shop);
    const repD = supplyRepDiscountOf(rep);
    const M = N && N.Engine && N.Engine.Mastery;
    const mg = (M && M.tradeSupplyFactor) ? Number(M.tradeSupplyFactor(state)) : 1;
    let F = (1 - repD) * tech * (1 - cmd) * (isFinite(mg) ? mg : 1);
    if (!isFinite(F)) F = 1;
    F = Math.max(SUPPLY_FLOOR, Math.min(1, F));
    return F;
  }
  // 精通节点配置签名：任何加点/重置/洗点都让旧报价失效（限购计数不变）
  function masterySigOf(state) {
    const m = state && state.mastery;
    if (!m || !m.nodes || typeof m.nodes !== "object") return "";
    const ks = Object.keys(m.nodes).sort();
    const parts = [];
    for (const k of ks) if (m.nodes[k] > 0) parts.push(k + ":" + m.nodes[k]);
    return parts.join(",");
  }
  // 次数倍率：普通 2^bought；战略采购（trade_purchase）当天倍率序列 1,2,3,8,16…
  function supplyMultOf(state, bought) {
    const b = Math.max(0, Math.floor(Number(bought) || 0));
    const N = G();
    const M = N && N.Engine && N.Engine.Mastery;
    if (M && M.strategicPurchase && M.strategicPurchase(state)) {
      const seq = [1, 2, 3, 8, 16];
      if (b < seq.length) return seq[b];
      return seq[seq.length - 1] * Math.pow(2, b - (seq.length - 1));
    }
    return Math.pow(2, b);
  }
  // 首份实价：max(1, floor(配置首价 × F + 0.5))，整数定点（F 取 6 位小数）避免浮点半入偏差
  function supplyFirstPrice(cfg, F) {
    let f = Number(F);
    if (!isFinite(f)) f = 1;
    f = Math.max(SUPPLY_FLOOR, Math.min(1, f));
    const fi = Math.round(f * SUPPLY_PRICE_SCALE);
    const base = Math.max(0, Number(cfg) || 0);
    const scaled = base * fi;
    return Math.max(1, Math.floor((scaled + SUPPLY_PRICE_SCALE / 2) / SUPPLY_PRICE_SCALE));
  }

  // 报价：包含日号/已购/上限/数量/库存/两种实价+余额+下次价/缺失条件/可操作原因
  function quoteSupply(state, storeId, key) {
    const now = supplyNow();
    const rawDay = dayOf(now);
    const rawResetInMs = msUntilReset(now);
    const base = { ok: false, storeId: storeId, key: key, day: rawDay, resetInMs: rawResetInMs };
    if (!state || typeof state !== "object") return Object.assign(base, { err: "存档未就绪" });
    const look = supplyProductFor(storeId, key);
    if (!look.ok) return Object.assign(base, { err: look.err });
    const p = look.product, meta = look.meta, store = look.store;
    const fs = ensureSupply(state, now);
    // 有效日号：回拨时 ensureSupply 保留较大日号，报价也按该日号计，避免旧确认跨回拨误判；
    // 回拨期间距下次重置显示 0（真正到达更大日号前不会清零）。
    const day = Math.max(rawDay, Number(fs.day) || rawDay);
    const resetInMs = day > rawDay ? 0 : rawResetInMs;
    const bought = ownCount(fs.counts, key);
    const limit = Math.max(1, Math.floor(Number(p.limit) || 1));
    const remaining = Math.max(0, limit - bought);
    const soldOut = remaining <= 0;
    const disp = supplyDisplay(p);

    // 声望
    const acct = factionAccountOf(state, storeId);
    const rep = acct ? (Number(acct.rep) || 0) : 0;
    const repSign = relationSign(rep);
    const minRep = Number(p.rep) || 0;
    const reqSign = minRep > 0 ? relationSign(minRep) : 0;
    const reqThreshold = thresholdOfSign(reqSign);
    const repOk = !!acct && repSign >= reqSign;
    const missing = [];
    let repGap = 0;
    if (!acct) {
      missing.push({ code: "account", text: "该势力账户缺失，无法交易" });
    } else if (!repOk) {
      repGap = Math.max(0, reqThreshold - rep);
      missing.push({
        code: "rep", factionId: storeId, need: reqThreshold, gap: repGap,
        text: "声望需「" + tierNameOf(reqThreshold) + "」（当前「" + tierNameOf(rep) + "」，还差 " + fmtNum(repGap) + "）",
      });
    }
    // 许可（只看是否已签发，不要求母舰位于该区域，也不看当前 Band）
    const fpOk = !!(state.frontierPermit && state.frontierPermit.unlocked === true);
    const dpOk = !!(state.deepSpacePermit && state.deepSpacePermit.unlocked === true);
    const permit = p.permit || "none";
    if (permit === "low" || permit === "zero") {
      if (!fpOk) missing.push({ code: "permit_low", text: "需已签发「拓荒许可」（低安）", action: "frontier" });
    }
    if (permit === "zero") {
      if (!dpOk) missing.push({ code: "permit_zero", text: "需已签发「0.0 开拓许可」", action: "deep" });
    }
    const permitOk = !missing.some(function (m) { return m.code === "permit_low" || m.code === "permit_zero"; });
    const allowed = !!acct && repOk && permitOk;
    const locked = !allowed;

    // 价格（每币种独立：P × 2^bought）
    const F = supplyFactor(state, rep);
    const firstC = supplyFirstPrice(p.credits, F);
    const firstL = supplyFirstPrice(p.lp, F);
    let mult = supplyMultOf(state, bought);
    let nextMult = bought + 1 < limit ? supplyMultOf(state, bought + 1) : null;
    const curC = firstC * mult, curL = firstL * mult;
    const balC = Math.max(0, Number(state.res && state.res.credits) || 0);
    const balL = Math.max(0, Number(state.res && state.res.lp) || 0);
    const enoughC = balC >= curC, enoughL = balL >= curL;
    const ci = {
      first: firstC, now: curC, next: nextMult == null ? null : firstC * nextMult,
      balance: balC, enough: enoughC, shortfall: Math.max(0, curC - balC),
      can: allowed && !soldOut && enoughC,
      confirm: bought >= 1 || curC >= SUPPLY_CONFIRM.credits,
    };
    const li = {
      first: firstL, now: curL, next: nextMult == null ? null : firstL * nextMult,
      balance: balL, enough: enoughL, shortfall: Math.max(0, curL - balL),
      can: allowed && !soldOut && enoughL,
      confirm: bought >= 1 || curL >= SUPPLY_CONFIRM.lp,
    };
    const anyCan = ci.can || li.can;
    const group = locked ? "locked" : soldOut ? "soldout" : anyCan ? "buyable" : "poor";
    let why = "";
    if (locked) why = missing.length ? missing[0].text : "当前不可购买";
    else if (soldOut) why = "今日已售罄";
    else if (!anyCan) why = "星币与功勋都不足";
    return {
      ok: true, storeId: storeId, key: key, day: day, resetInMs: resetInMs,
      product: {
        key: p.key, name: disp.name, icon: disp.icon, kind: p.kind,
        qty: Number(p.qty) || 0, limit: limit, rep: minRep, permit: permit,
        factionIds: (p.factionIds || []).slice(), index: p.index,
      },
      store: { id: storeId, name: store.name || meta.name, theme: store.theme || "", color: meta.color || "#4fc4d3" },
      stores: (p.factionIds || []).slice(), shared: (p.factionIds || []).length > 1,
      bought: bought, limit: limit, remaining: remaining, soldOut: soldOut, qty: Number(p.qty) || 0,
      stock: supplyStockOf(state, p), factor: F,
      rep: {
        value: acct ? rep : null, sign: repSign, tier: tierNameOf(rep),
        required: reqThreshold, requiredTier: tierNameOf(reqThreshold),
        ok: repOk, gap: repGap,
      },
      permit: { type: permit, frontier: fpOk, deep: dpOk, ok: permitOk },
      credits: ci, lp: li,
      allowed: allowed, locked: locked, missing: missing,
      why: why, group: group, anyCan: anyCan,
      canBuy: { credits: ci.can, lp: li.can },
      mult: mult, nextMult: nextMult,
      sig: [day, bought, curC, curL, mult, F, masterySigOf(state)].join("|"),
    };
  }

  // 事务快照 / 还原（货币、库存、弹药栈及镜像、探针、增强剂、共享计数）
  function snapshotTx(state) {
    return {
      res: state.res ? Object.assign({}, state.res) : null,
      hadRes: !!state.res,
      fuel: (state.base && state.base.fuel !== undefined) ? state.base.fuel : undefined,
      hadFuel: !!(state.base && state.base.fuel !== undefined),
      ammo: Array.isArray(state.ammo) ? state.ammo.map(function (s) {
        return Object.assign({}, s, { props: s && s.props ? Object.assign({}, s.props) : (s ? s.props : s) });
      }) : state.ammo,
      ammoSeq: state.ammoSeq,
      probes: (state.archaeology && state.archaeology.probes) ? Object.assign({}, state.archaeology.probes) : undefined,
      factionSupply: state.factionSupply ? JSON.parse(JSON.stringify(state.factionSupply)) : undefined,
    };
  }
  function restoreTx(state, snap) {
    if (snap.hadRes) {
      if (!state.res) state.res = {};
      const cur = state.res;
      Object.keys(cur).forEach(function (k) { delete cur[k]; });
      Object.assign(cur, snap.res);
    } else if (state.res) {
      state.res = snap.res;
    }
    if (state.base) {
      if (snap.hadFuel) state.base.fuel = snap.fuel;
      else delete state.base.fuel;
    }
    state.ammo = snap.ammo;
    state.ammoSeq = snap.ammoSeq;
    if (state.archaeology) {
      if (snap.probes) state.archaeology.probes = snap.probes;
      else delete state.archaeology.probes;
    }
    if (snap.factionSupply) state.factionSupply = snap.factionSupply;
    else delete state.factionSupply;
  }

  // 保存（与游戏同一落档通道；返回 false 必须还原事务）
  function saveState(state) {
    const N = G();
    try {
      const P = (N && N.Persistence) || (typeof window !== "undefined" ? window.Persistence : null);
      if (P && typeof P.save === "function") return P.save(state) === true;
      const Core = N && N.Core;
      if (Core && Core.Store && typeof Core.Store.save === "function") return Core.Store.save(state) === true;
      if (Core && typeof Core.save === "function") return Core.save(state) === true;
      return false;
    } catch (e) { return false; }
  }

  // 发货：普通可消耗库存（不触碰任何进度/统计/教程/成就）
  function deliverSupply(state, p, qty) {
    const N = G();
    if (!(qty > 0)) return { ok: false, err: "发货数量无效" };
    if (p.kind === "res") {
      const R = ResData();
      if (!R || !R.ALL || !R.ALL[p.key]) return { ok: false, err: "资源定义缺失" };
      if (!state.res) state.res = {};
      state.res[p.key] = (Number(state.res[p.key]) || 0) + qty;
      return { ok: true };
    }
    if (p.kind === "fuel") {
      const B = N && N.Engine && N.Engine.Base;
      if (!state.base) return { ok: false, err: "母舰燃料池缺失" };
      const cur = Number(state.base.fuel != null ? state.base.fuel : (state.res && state.res.fuel)) || 0;
      if (B && typeof B.setFuel === "function") {
        const v = B.setFuel(state, cur + qty);
        if (!(Number(v) >= cur)) return { ok: false, err: "燃料写入失败" };
        if (Number(v) < cur + qty) return { ok: false, err: "燃料未足额入库" };
      } else {
        state.base.fuel = cur + qty;
        if (state.res) state.res.fuel = state.base.fuel;
      }
      return { ok: true };
    }
    if (p.kind === "ammo") {
      const ty = p.key.indexOf("ammo_") === 0 ? p.key.slice(5) : "";
      const AS = N && N.Core && N.Core.AmmoStacks;
      if (!["laser", "missile", "cannon"].includes(ty) || !AS || typeof AS.add !== "function")
        return { ok: false, err: "弹药定义缺失" };
      if (!state.res) state.res = {};
      const st = AS.add(state, { type: ty, tier: "T1", qty: qty, loaded: false });
      if (!st) return { ok: false, err: "弹药入库失败" };
      state.res[p.key] = (Number(state.res[p.key]) || 0) + qty;
      return { ok: true };
    }
    if (p.kind === "probe") {
      const AC = N && N.Data && N.Data.ArchaeologyContent;
      const pr = AC && AC.probeById ? AC.probeById(p.key) : null;
      if (!pr) return { ok: false, err: "探针定义缺失" };
      const A = N && N.Engine && N.Engine.Archaeology;
      const arch = (A && typeof A.ensureArch === "function") ? A.ensureArch(state) : (state.archaeology || (state.archaeology = {}));
      if (!arch.probes || typeof arch.probes !== "object") arch.probes = {};
      arch.probes[p.key] = (Number(arch.probes[p.key]) || 0) + qty;
      return { ok: true };
    }
    if (p.kind === "booster") {
      const B = N && N.Engine && N.Engine.Booster;
      const it = B && B.getItem ? B.getItem(p.key) : null;
      if (!it || !B || typeof B.addToInventory !== "function") return { ok: false, err: "增强剂定义缺失" };
      B.addToInventory(state, p.key, qty);
      return { ok: true };
    }
    return { ok: false, err: "未知货物类别" };
  }

  // 购买：只接受（店 ID、商品 key、币种、当前报价标识）；数量/折扣/余额/价格全部由引擎重算
  //   报价标识 = { day, bought, price }；与当前重算不符 → stale（界面只刷新并提示重新确认）
  function buySupply(state, storeId, key, currency, quoteRef) {
    if (currency !== "credits" && currency !== "lp") return { ok: false, err: "无效支付币种" };
    if (typeof storeId !== "string" || !storeId || typeof key !== "string" || !key)
      return { ok: false, err: "交易参数无效" };
    if (!state || typeof state !== "object") return { ok: false, err: "存档未就绪" };
    const q = quoteSupply(state, storeId, key);
    if (!q.ok) return { ok: false, err: q.err || "商品不存在" };
    const pw = currency === "credits" ? q.credits : q.lp;
    const ref = (quoteRef && typeof quoteRef === "object") ? quoteRef : null;
    if (!ref || Number(ref.day) !== q.day || Number(ref.bought) !== q.bought || Number(ref.price) !== pw.now
      || (ref.mult != null && Number(ref.mult) !== q.mult)
      || (ref.sig != null && String(ref.sig) !== q.sig))
      return { ok: false, stale: true, err: "报价已更新，请重新确认", quote: q };
    // 跨日边界保护：若报价到落单之间恰好跨过北京时间 00:00，按报价过期处理，避免把旧日次数带进新日
    const fs0 = ensureSupply(state);
    if (fs0.day !== q.day) {
      return { ok: false, stale: true, err: "报价已更新，请重新确认", quote: quoteSupply(state, storeId, key) };
    }
    if (!q.allowed) return { ok: false, locked: true, err: q.why || "当前不可购买", quote: q };
    if (q.soldOut) return { ok: false, soldOut: true, err: "今日已售罄", quote: q };
    if (!pw.enough || pw.balance < pw.now) {
      return { ok: false, short: true, err: (currency === "credits" ? "星币" : "功勋") + "不足", quote: q };
    }
    const p = supplyIndex().byKey[key];
    const price = pw.now, qty = q.qty;
    const snap = snapshotTx(state);
    try {
      if (!state.res) state.res = {};
      state.res[currency] = Number(state.res[currency]) - price;
      const del = deliverSupply(state, p, qty);
      if (!del || del.ok !== true) { const e = new Error((del && del.err) || "发货失败"); e.tx = true; throw e; }
      const fs = ensureSupply(state);
      // 回拨时 ensureSupply 保留较大日号，这里只允许抬高、禁止把日号改小（否则回到原日号会再触发一次清零）
      if (q.day > fs.day) fs.day = q.day;
      fs.version = SUPPLY_VERSION;
      const nv = q.bought + 1;
      if (nv > 0) fs.counts[key] = nv; else delete fs.counts[key];
      if (!saveState(state)) { const e = new Error("存档写入失败，交易已撤销，请重试"); e.tx = true; e.saveFail = true; throw e; }
    } catch (e) {
      restoreTx(state, snap);
      return { ok: false, rolledBack: true, saved: !(e && e.saveFail), err: (e && e.message) || "交易失败，已撤销" };
    }
    const after = quoteSupply(state, storeId, key);
    return {
      ok: true, item: q.product, storeId: storeId, key: key, currency: currency,
      paid: price, qty: qty, bought: q.bought + 1, limit: q.limit,
      remaining: Math.max(0, q.limit - (q.bought + 1)),
      next: after.ok ? after[currency].next : null,
      stockAdded: qty, quote: after,
    };
  }

  // 当前店铺「下一档」解锁数（声望档位 >= 下一档、且本店有售的补给种数）
  function supplyNextTier(state, storeId) {
    const idx = supplyIndex();
    const acct = factionAccountOf(state, storeId);
    const rep = acct ? (Number(acct.rep) || 0) : 0;
    const sign = relationSign(rep);
    if (sign >= 4) return { tier: null, count: 0, full: true };
    const nextSign = sign + 1;
    const nextTh = thresholdOfSign(nextSign);
    let count = 0;
    idx.list.forEach(function (p) {
      if (!Array.isArray(p.factionIds) || p.factionIds.indexOf(storeId) < 0) return;
      const minRep = Number(p.rep) || 0;
      const reqSign = minRep > 0 ? relationSign(minRep) : 0;
      if (reqSign === nextSign) count++;
    });
    return { tier: tierNameOf(nextTh), threshold: nextTh, count: count, full: false, gap: Math.max(0, nextTh - rep) };
  }

  // 专属涂装使用固定编号，独立于战域首通收藏。价格按整套舰系计。
  const liveries = [
    [4,2,'皇家禁卫','raylight','gale','fed_navy',3000,'#65baff','蓝白脉冲 · 三重扇盾'],
    [5,2,'鲜血圣约','spearfalcon','bloodthorn',null,2500,'#ff5774','猩红尾焰 · 血色法阵'],
    [6,2,'废土狂徒','swiftblade','umbra',null,2500,'#ffb645','工业警纹 · 铆接护板'],
    [7,3,'量子幽灵','dawnlight','thunder',null,3000,'#8ceeff','相位扫描 · 双层晶格'],
    [8,3,'虚空侵蚀','warfalcon','crimson',null,3000,'#48ffa3','数据流光 · 蜂巢碎盾'],
    [9,3,'死神追猎','stormblade','nether','bounty_league',5000,'#ff404d','哑黑装甲 · 猎杀准星'],
    [10,4,'星海琉璃','sunlance','dawnbreaker',null,4000,'#efabff','虹彩光谱 · 棱镜星盾'],
    [11,4,'黄金掠夺者','fortfalcon','crimson_bastion','angel',8000,'#ffcd54','黑金重甲 · 六面浮盾'],
    [12,4,'熔岩之心','thunderblade','spectre_frame',null,4000,'#ff692d','熔岩裂纹 · 陨石环带']
  ].map(([id,zone,name,a,b,store,price,color,desc])=>({id,zone,name,ships:[a,b],store,price,color,desc}));
  function liveryQuote(s,id,store){
    const item=liveries.find(x=>x.id===id&&x.store===store);
    if(!item)return '商品不可用';
    if(s.towerRewards?.liveries?.[id]===true)return '已拥有';
    if(store&&!relationGate(s,store,0).ok)return '需中立或以上';
    const funds=store?s.res.lp:s.towerRewards?.balance;
    if(!Number.isFinite(funds)||funds<item.price)return '还差 '+Math.ceil(item.price-(Number.isFinite(funds)?funds:0))+(store?' 功勋':' 勋章');
    return '';
  }
  function buyLivery(s,id,store,save){
    const reason=liveryQuote(s,id,store);
    if(reason)return reason;
    const item=liveries.find(x=>x.id===id),prev=s.towerRewards,lp=s.res.lp;
    const next={balance:0,claims:{},...prev,liveries:{...prev?.liveries,[id]:true}};
    if(store)s.res.lp-=item.price;else next.balance-=item.price;
    s.towerRewards=next;
    try{if(save())return ''}catch(e){}
    s.towerRewards=prev;if(store)s.res.lp=lp;
    return '存档失败，兑换已撤销';
  }
  return {
    liveries,liveryQuote,buyLivery,
    SUSPENDED, NEUTRAL_HOME, BP_DATA_COST,
    items, catalog, check, buy, migrate, relationOf, curMeta, relText, balanceOf, priceOf, matNameOf,
    relationGate, relationSign, tierNameOf, thresholdOfSign,
    supplyStores, supplyProducts, supplyProductFor, quoteSupply, buySupply,
    supplyStockOf, supplyFactor, supplyMultOf, supplyFirstPrice, ensureSupply, dayOf, msUntilReset,
    supplyNow, setSupplyClock, SUPPLY_CONFIRM, supplyNextTier,
  };
});
