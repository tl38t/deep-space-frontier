// ================================================================
// 深空星疆 —— Engine.FactionShop：势力商店（蓝图永久买断）
//
// 设计正本：深空星疆·势力商店_设计稿.md（2026-11-25 定稿，2026-11-28 实装）
//   商品池 41 张 = 装备 27 + 舰船 14
//     · 装备：equipment.js 现有 faction 字段（federation 6 / angel 10 / blood 11）
//             faction 为空的 7 件是考古稀有池专属（RARE_BLUEPRINT_ONLY），**不进商店**
//     · 舰船：ships.js SHIP_BLUEPRINT_DEFS 14 艘（1 代 18 艘扣掉 sansha 4 艘）
//   ★ 2026-12-14：+2 级舱段 8 件（Ships.MODULE_TIER2_SHOP_DEFS）⇒ 合计 49 件在售。
//     研习 6 型归深空研究院、速炼环归拾荒者联合体、富矿精炼环归边陲矿业公会；
//     统一「友善」门槛、1,500 功勋 + 500,000 星币双币付清（见下方 tier2ModuleItems）。
//     ⚠️ 这 8 件**不是蓝图**：用户口径「买蓝图就是造舱段」——付清即由 Base.grantModule
//        直接生成舱段实例进 base.modules.owned（成品，每型 1 座），没有第二道制造工序。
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
//   2 级舱段 无键（成品，归属判据 = base.modules.owned 里同型座数，见 Ships.tier2OwnedCount）
//
// 校验顺序严格照 1 代 Base.buyBlueprint：
//   已拥有 → 归属合法 → 关系门槛（仅装备）→ 舰基等级（仅舰船）→ 余额 → 扣款 → 写键
//
// 付款：装备/阵营舰船付 lp（功勋，1 代 LP）；中立 6 艘付 credits（1 代 ISK 50,000）。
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
    const Eq = EqData();
    const labels = (Eq && Eq.BONUS_LABELS) || {};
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
    return m ? m.name : key;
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
        if (SUSPENDED[eq.faction]) continue;          // sansha：挂起
        if (!known[eq.faction]) continue;
        out.push({
          kind: "equip", id: eq.id, key: Eq.bpKey(eq.id), name: eq.name,
          factionId: eq.faction,
          price: (Eq.shopPrice ? Eq.shopPrice(eq) : 40), currency: "lp",
          relFaction: eq.faction,
          relMin: (eq.requiresRel && eq.requiresRel[eq.faction]) || 0,
          bodyLevel: 0,
          tag: "装备 · Lv" + (eq.level || 1) + " · " + (EQ_CAT_NAME[eq.cat] || "通用"),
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
        relFaction: home, relMin: 0, bodyLevel: d.bodyLevelReq || 0,
        neutral: !d.factionId,
        tag: "舰船蓝图 · 需舰基 Lv." + ((d.bodyLevelReq || 0) + 1),
        desc: "解锁后可在总装船坞建造「" + sh.name + "」（一次性买断，无限建造）",
      });
    }

    // ③ 2 级舱段成品（2026-12-14，见下方 tier2ModuleItems）
    tier2ModuleItems(Ship, known, out);
    // ④ 拓殖议会 II 型蓝图（2026-12-14 v6，见下方 tier2IIBlueprintItems）
    tier2IIBlueprintItems(Ship, known, out);
    return out;
  }

  // ③ 2 级舱段（2026-12-14）：8 型随「对应势力」上架 —— 唯一真值 Ships.MODULE_TIER2_SHOP_DEFS。
  //   · 研习 6 型 → 深空研究院；速炼环 → 拾荒者联合体；富矿精炼环 → 边陲矿业公会。
  //   · 门槛：声望「友善 600」+ 舰基「星堡」（bodyLevel ≥ 1），与 1 级舱段建造时代的门禁同层。
  //   · 付款：1,500 功勋（price/currency）+ 500,000 星币（reqMat 通道，与 6 张装备蓝图的
  //     「功勋 + 加密数据」同一段代码）**同时扣**。
  //   · 产出：**成品**。buy() 付清后调 Base.grantModule 直接生成实例进 owned（每型 cap 1）。
  //     ⚠️ 不写 ownedBlueprints、不存在 "module:*" 键；已拥有判定走 Ships.tier2OwnedCount。
  function tier2ModuleItems(Ship, known, out) {
    const defs = (Ship && Ship.MODULE_TIER2_SHOP_DEFS) || {};
    for (const rk in defs) {
      const d = defs[rk];
      if (!d || SUSPENDED[d.factionId]) continue;
      if (!known[d.factionId]) continue;
      const sp = (Ship.moduleSpec ? Ship.moduleSpec(rk) : null);
      if (!sp) continue;
      out.push({
        kind: "module", id: rk,
        key: null,                       // 无蓝图键：这是成品，不是图纸
        name: sp.name,
        factionId: d.factionId,
        price: d.price, currency: (d.currency === "rep" ? "lp" : (d.currency || "lp")),
        relFaction: d.factionId, relMin: d.relMin || 0,
        bodyLevel: d.bodyLevelReq || 0,
        cap: d.cap || 1,
        tag: "2 级舱段 · " + (sp.effect || "永久产能"),
        desc: "购买即得成品「" + sp.name + "」：直接进舱段库，拖到格位即可装配（每型 1 座）。",
        reqMat: (d.credits ? { key: "credits", qty: d.credits } : null),
      });
    }
  }

  // ④ 拓殖议会「II 型」蓝图（2026-12-14 v6）：9 张，1 级 9 类各一张。
  //   · 唯一真值 Ships.MODULE_TIER2_II_DEFS；价 700 功勋 + 10,000 星币（reqMat 通道）。
  //   · 这是**蓝图**：买断写 ownedBlueprints（键 `module:<配方键>`），之后回总装船坞制造成品。
  //   · 与其他 2 级（商店直接给成品 kind="module"）是两条独立通道。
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
        key: (Ship.tier2IIBlueprintKey ? Ship.tier2IIBlueprintKey(rk) : ("module:" + rk)),
        name: sp.name,
        factionId: d.factionId,
        price: d.price, currency: (d.currency === "rep" ? "lp" : (d.currency || "lp")),
        relFaction: d.factionId, relMin: d.relMin || 0,
        bodyLevel: d.bodyLevelReq || 0,
        cap: d.cap || 1,
        tag: "2 级舱段蓝图 · " + (sp.effect || "通用效果"),
        desc: "解锁后可在总装船坞制造「" + sp.name + "」（一次性买断，每型 1 座）：" + (sp.effect || ""),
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
      if (row) row.hull.push(h);
    });
    return { list, total: all.length, byId };
  }

  function relationOf(state, fid) {
    const ent = ((state && state.factions) || []).find(x => x.id === fid);
    return ent ? (Number(ent.rep) || 0) : 0;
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
    return Math.max(1, Math.round(base * m));
  }

  // 单件可购性判定（UI 显示与 buy 共用同一套规则，避免「按钮亮着但买不动」）
  //   → { ok, why, tone } tone: "ok" | "owned" | "lock"
  function check(state, item) {
    if (!item) return { ok: false, why: "商品不存在", tone: "lock" };
    // 归属判定：蓝图看键；2 级舱段（成品）看库存里同型座数是否已到上限
    if (item.kind === "module") {
      const Sd = ShipData();
      const have = (Sd && Sd.tier2OwnedCount) ? Sd.tier2OwnedCount(state, item.id) : 0;
      if (have >= (item.cap || 1)) return { ok: false, why: "已拥有", tone: "owned" };
    } else if (hasKey(state, item.key)) return { ok: false, why: "已拥有", tone: "owned" };
    if (item.relMin > 0) {
      const cur = relationOf(state, item.relFaction);
      if (cur < item.relMin) return { ok: false, why: "需「" + relText(item.relMin) + "」（当前 " + relText(cur) + "）", tone: "lock" };
    }
    // 舰船蓝图 / 2 级舱段成品 / II 型蓝图受舰基核心等级约束（2026-12-14 起 kind=module/modulebp 同判）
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

  // 购买：校验顺序照 1 代 Base.buyBlueprint（已拥有 → 归属 → 关系 → 舰基等级 → 余额 → 扣款 → 授予）
  //   2 级舱段（kind=module）：付清后由 Base.grantModule 生成**成品实例**，授予失败全额回滚双币。
  function buy(state, kind, id) {
    if (!state || typeof state !== "object") return { ok: false, err: "存档未就绪" };
    const it = items().find(x => x.kind === kind && x.id === id);
    if (!it) return { ok: false, err: "商品不存在（或已挂起）" };
    if (!Array.isArray(state.ownedBlueprints)) state.ownedBlueprints = [];
    if (it.kind === "module") {
      const Sd = ShipData();
      const have = (Sd && Sd.tier2OwnedCount) ? Sd.tier2OwnedCount(state, it.id) : 0;
      if (have >= (it.cap || 1)) return { ok: false, item: it, err: "已拥有该舱段（每型 " + (it.cap || 1) + " 座）" };
    } else if (hasKey(state, it.key)) return { ok: false, item: it, err: "已拥有该蓝图" };
    if (it.relMin > 0) {
      const cur = relationOf(state, it.relFaction);
      if (cur < it.relMin) {
        const f = FacData() && FacData().factionById ? FacData().factionById(it.relFaction) : null;
        return { ok: false, item: it, err: "声望不足（" + (f ? f.name : it.relFaction) + " 需「" + relText(it.relMin) + "」，当前「" + relText(cur) + "」）" };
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
    // 授予：2 级舱段 = 成品实例（走 Base.grantModule，唯一构造路径）；其余 = 写蓝图键
    const N = (typeof window !== "undefined") ? window.NSK : null;
    if (it.kind === "module") {
      const B = (N && N.Engine) ? N.Engine.Base : null;
      const g = (B && B.grantModule) ? B.grantModule(state, it.id) : { ok: false, err: "舰基引擎未就绪，无法入库" };
      if (!g.ok) {
        // 全额回滚（功勋 + 星币），不留半截状态
        state.res[it.currency] = (Number(state.res[it.currency]) || 0) + paid;
        if (it.reqMat) state.res[it.reqMat.key] = (Number(state.res[it.reqMat.key]) || 0) + it.reqMat.qty;
        return { ok: false, item: it, err: g.err || "舱段入库失败" };
      }
      const Tm2 = (N && N.Engine) ? N.Engine.Tutorial : null;
      if (Tm2) Tm2.record(state, "diplomacyBlueprint", 1);
      return { ok: true, item: it, paid: paid, currency: it.currency, module: g.module };
    }
    state.ownedBlueprints.push(it.key);
    const Tm = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
    if (Tm) Tm.record(state, "diplomacyBlueprint", 1);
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

  return {
    SUSPENDED, NEUTRAL_HOME, BP_DATA_COST,
    items, catalog, check, buy, migrate, relationOf, curMeta, relText, balanceOf, priceOf, matNameOf,
  };
});
