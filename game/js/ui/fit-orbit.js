// ================================================================
// 深空星疆 —— UI.FitOrbit：舰船装配 · 环带界面
// ----------------------------------------------------------------
// 来源（2026-11-01）：这是 1 代（EVE-IDLE）`js/ui/shell-render.js` 里
// `openEquipOrbit / buildOrbit / openOrbitSelect / updateOrbitLibrary / updateOrbitStats`
// 那一套的移植版。用户要求「直接用 1 代的装配界面」，故布局与交互照搬：
//   · 环形轨道：每个槽位一颗圆点，按槽位数均分角度
//   · 点槽位 → 环右侧浮出候选面板（当前槽对照条 + 候选卡 + 卸下）
//   · 下方「已装配装备」条 + 四格统计
//
// 刻意不搬的部分（本作没有对应子系统，搬过来就是死代码）：
//   · 装备实例 / 强化等级（1 代 state.equipment.instances + affixes 词条）
//   · 改装件谐振（rig 安装后拆卸即销毁、同系列递减）
//   · 泰坦末日武器占位槽、外接精炼泵管路锁定槽
//   · 候选卡上的「详情」按钮（指向 1 代仓库强化/拆解弹窗）
//   · 速度统计 → 换成回避（本作舰船有 dodge，没有 speed）
//
// 与 1 代的差异点（必须记住，否则改错）：
//   1. 1 代槽位按 `ship.fitted[type][slotIndex]` 定位；本作 `m.fitted[type]` 是
//      **无空洞数组**（卸下即 splice），所以「第 i 格」= 数组第 i 项，空格恒在末尾。
//   2. 替换时将槽号和原实例交给生产引擎，校验通过后原位换装。
//   3. 1 代直连 DOM 事件（弹窗常驻 index.html）；本作同样常驻，但数据来自传入的
//      getState()，不持有 state 引用（state 是 UI 层常量，这里只读）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.UI = window.NSK.UI || {};
    window.NSK.UI.FitOrbit = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.UI = root.NSK.UI || {};
    root.NSK.UI.FitOrbit = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const CENTER = 250;
  const RADIUS = 180;
  const SLOT_TYPES = ["high", "mid", "low", "rig"];
  const SLOT_CN = { high: "高槽", mid: "中槽", low: "低槽", rig: "改装件" };
  const SLOT_GLYPH = { high: "⚡", mid: "🛡", low: "⚙", rig: "🔮" };
  // 装备分类图标：本作没有 1 代的 ITEM_ICONS 表（那是逐件 emoji 映射），
  // 按 cat + combat.kind 归并成一套够用的字形。
  const CAT_GLYPH = {
    archaeology: "🏺", mining: "⛏", gas: "💨", combat: "⚔",
    repair: "🔧", salvage: "🪝", shield: "🛡", industry: "⚙",
  };
  // 绝对值型加成的判断表已收编到 Data.Equipment.ABS_BONUS_KEYS（2026-12-07），
  // 装配页不再自带一份，避免新增键时与配方弹窗/物品卡显示分裂。

  let deps = null;          // { getState, toast, onChanged }
  let openMemberId = null;
  let openShipUid = null;
  let selectedIndex = null;
  let bound = false;

  // ---------- 基础工具 ----------
  function ns() { return (typeof window !== "undefined" && window.NSK) || {}; }
  function D() { return ns().Data || {}; }
  function state() { return deps && deps.getState ? deps.getState() : null; }
  function toast(msg) { if (deps && deps.toast) deps.toast(msg); }
  function el(id) { return document.getElementById(id); }
  function EI() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Core)
      ? window.NSK.Core.EquipInstances : null;
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  // ---------- 数值摘要（对应 1 代 equipmentStatSummary / Number / Delta / TierText）----------
  function statSummary(eq) {
    if(eq?.droneGear)return eq.description;
    if (!eq) return "";
    if (eq.combat && eq.combat.kind === "weapon") return "伤害 " + (Number(eq.combat.baseDamage) || 0);
    if (eq.combat && eq.combat.kind === "repair") {
      const tgt = { shield: "护盾", armor: "装甲", structure: "结构" }[eq.combat.target] || "结构";
      return "恢复" + tgt + " " + (Number(eq.combat.amount) || 0);
    }
    if (eq.bonuses) {
      const EqD = D().Equipment || {};
      const labels = EqD.BONUS_LABELS || {};
      const fmt = EqD.bonusTextOf || function (k, v) { return "+" + Math.round((Number(v) || 0) * 100) + "%"; };
      for (const k in eq.bonuses) {
        const v = Number(eq.bonuses[k]) || 0;
        if (!v) continue;
        const label = labels[k] || k;
        // 绝对值/百分比口径现在只由 Data.Equipment.bonusTextOf 决定（见文件头）。
        // ⚠️ 1 代这里一律 ×100，绝对值型键会显示成 +500%，移植时已修正。
        return label + " " + fmt(k, v);
      }
    }
    return "";
  }
  function statNumber(eq) {
    if(eq?.droneGear)return Object.values(eq.droneGear)[0];
    if (!eq) return null;
    if (eq.combat && eq.combat.kind === "weapon") return Number(eq.combat.baseDamage) || 0;
    if (eq.combat && eq.combat.kind === "repair") return Number(eq.combat.amount) || 0;
    if (eq.bonuses) for (const k in eq.bonuses) { const v = Number(eq.bonuses[k]) || 0; if (v) return v; }
    return null;
  }
  // 只在「同类量纲」之间比差值（伤害 vs 采集效率没有可比性）
  function statKind(eq) {
    if(eq?.droneGear)return "drone:"+eq.group;
    if (!eq) return null;
    if (eq.combat) return "combat:" + eq.combat.kind + (eq.combat.target || "");
    if (eq.bonuses) { for (const k in eq.bonuses) if (Number(eq.bonuses[k])) return "bonus:" + k; }
    return null;
  }
  function statDelta(eq, cur) {
    if (!eq || !cur) return null;
    if (statKind(eq) !== statKind(cur)) return null;
    const a = statNumber(eq), b = statNumber(cur);
    if (a == null || b == null || a === b) return null;
    const d = Math.round((a - b) * 100) / 100;
    return d === 0 ? null : d;
  }
  const TIER_BY_LEVEL = { 1: "T1", 15: "T2", 35: "T3", 55: "T4", 80: "T5" };
  function tierText(eq) {
    if (!eq) return "";
    if (TIER_BY_LEVEL[eq.level]) return TIER_BY_LEVEL[eq.level];
    const m = String(eq.id || "").match(/^t(\d+)_/);
    return m ? "T" + m[1] : "";
  }
  function equipGlyph(eq) {
    if(eq?.droneGear)return "◈";
    if (!eq) return "";
    if (eq.combat) {
      if (eq.combat.kind === "weapon") return "⚔";
      if (eq.combat.kind === "repair") return "🔧";
      return "🛡";
    }
    return CAT_GLYPH[eq.cat] || "📦";
  }

  // ---------- 实例层视图：把「强化等级 + 词条」叠到静态定义上 ----------
  // 2026-12-22 修：装配界面此前只读 Data.Equipment 的**静态**定义，导致强化过的件
  //   装上船后看不出等级与实际数值（数据层 combat.js / archaeology.js 一直是按实例结算的，
  //   只是这里没显示）。这里产出「有效装备视图」：静态 def 的浅拷贝，
  //   bonuses 走 EquipInstances.bonusesOf（等级倍率 + 词条直加，与结算同口径），
  //   combat 数值按同一倍率放大 —— 展示与结算从此不会各说各话。
  function effectiveEq(st, ref, eq) {
    const ei = EI();
    if (!eq || !ei || !ei.looksLikeUid || !ei.looksLikeUid(ref)) return eq;
    const r = ei.resolve(st, ref);
    if (!r || !r.uid) return eq;
    const mult = ei.effectMultiplier(r.level);
    const view = Object.assign({}, eq);
    view.bonuses = ei.bonusesOf(st, ref);
    if(eq.droneGear && mult>1){
      view.droneGear={...eq.droneGear};
      if(eq.droneGear.link)view.description+=" · 节油 +"+Number(((mult-1)*10).toFixed(2))+"%";
      else {
        for(const key in view.droneGear)view.droneGear[key]*=mult;
        view.description=eq.description.replace(/\+(\d+)/g,(_,n)=>"+"+Number((Number(n)*mult).toFixed(2)));
      }
    }
    if (eq.combat) {
      const c = Object.assign({}, eq.combat);
      if (typeof c.baseDamage === "number") c.baseDamage = c.baseDamage * mult;
      if (typeof c.amount === "number") c.amount = c.amount * mult;
      view.combat = c;
    }
    view.__level = r.level;
    view.__mult = mult;
    view.__affixes = r.affixes || [];
    return view;
  }

  // 词条行文案（改装件强化的产物）：「系列名 品质 +x%」
  function affixText(affixes) {
    if (!affixes || !affixes.length) return "";
    return affixes.map(a => esc(a.label || a.series || "") + " " + esc(a.quality || "")
      + " +" + (Math.round((Number(a.value) || 0) * 1000) / 10) + "%").join(" · ");
  }
  function levelText(level, mult) {
    const L = Math.max(0, Math.floor(Number(level) || 0));
    if (!L) return "";
    return "Lv" + L + (mult ? " · ×" + Number(mult).toFixed(3) : "");
  }

  // ---------- 数据适配层（对应 1 代 getShipFittingDisplayState 的精简版）----------
  // 1 代那版 190+ 行，含实例池解析、强化、改装件谐振、泰坦末日槽、管路锁；
  // 本作全部没有，故只保留「成员 → 舰种 → 槽位 → 装备」这条主线。
  // ownerId 可以是成员 id（在役舰），也可以是船 uid（库存舰，无驾驶员）。
  // 编号 37 第二步：装备真源在船实例 s.fitted，库存舰同样可查看/装/卸。
  function buildDisplay(st, ownerId) {
    if (!st) return null;
    const Data = D();
    if (!Data.Ships || !Data.Equipment) return null;
    const m = (st.members || []).find(x => x.id === ownerId) || null;
    let ship, shipId, fitted, maxHp;
    if (m) {
      ship = (st.ships || []).find(s => s.id === m.shipUid);
      if (openShipUid && ownerId === openMemberId &&
          (m.shipUid !== openShipUid || !ship || ship.memberId !== m.id)) {
        close();
        toast("驾驶员已换船，请重新打开舰船装配");
        return null;
      }
      shipId = m.shipId;
      fitted = m.fitted;
      maxHp = Data.Ships.maxHpOf(m, st);
    } else {
      ship = (st.ships || []).find(s => s.id === ownerId);
      if (!ship) return null;
      shipId = ship.shipId;
      if (!ship.fitted || typeof ship.fitted !== "object") ship.fitted = { high: [], mid: [], low: [], rig: [] };
      fitted = ship.fitted;
      // 库存舰无驾驶员，按裸舰上限 + 船体强化等级算三防展示
      maxHp = Data.Ships.maxHp ? Data.Ships.maxHp(shipId, Number(ship.enhancementLevel) || 0) : { shield: 100, armor: 100, structure: 100 };
    }
    const def = Data.Ships.shipById(shipId) || null;
    const layout = Data.Ships.slotLayout(shipId, st);
    const orbitSlots = [];
    let index = 0;
    for (const type of SLOT_TYPES) {
      const cap = layout[type] || 0;
      const arr = (fitted && Array.isArray(fitted[type])) ? fitted[type] : [];
      const EI = (typeof window !== "undefined" && window.NSK && window.NSK.Core)
        ? window.NSK.Core.EquipInstances : null;
      for (let si = 0; si < cap; si++) {
        const ref = arr[si] || null;                       // 实例 uid（新）或裸 itemId（旧探针）
        const eqId = (EI && ref) ? EI.itemIdOf(st, ref) : ref;
        const baseEq = eqId ? Data.Equipment.byId(eqId) : null;
        // 强化等级 / 词条只挂在实例上，静态定义里没有 → 用有效视图渲染
        const equipment = effectiveEq(st, ref, baseEq);
        const inst = (EI && ref && EI.looksLikeUid(ref)) ? EI.resolve(st, ref) : null;
        orbitSlots.push({
          index: index, type: type, slotIndex: si, cap: cap,
          enabled: true,
          ref: ref,                                        // 原始 fitted 值，卸下时用
          equipmentId: baseEq ? eqId : null,               // 解析后的 itemId，供候选卡比较
          equipment: equipment,
          baseEquipment: baseEq,
          level: inst ? inst.level : 0,
          mult: inst ? EI.effectMultiplier(inst.level) : 1,
          affixes: inst ? (inst.affixes || []) : [],
          name: baseEq ? baseEq.name : "",
        });
        index++;
      }
    }
    return {
      ownerId: ownerId, fitted: fitted,
      memberId: m ? m.id : null, member: m, ship: ship, def: def, layout: layout, maxHp: maxHp,
      orbitSlots: orbitSlots,
      total: orbitSlots.length,
      filled: orbitSlots.filter(s => s.equipmentId).length,
    };
  }

  function subText(display) {
    const parts = [];
    if (display.ship) parts.push(window.NSK.Engine.Fleet.label(display.ship.id));
    if (display.def) {
      const S = D().Ships;
      parts.push(S && S.shipClassName ? S.shipClassName(display.def.id) : "舰船");
    }
    parts.push(display.member ? "驾驶者 " + display.member.name : "库存舰 · 未配属");
    parts.push("已装 " + display.filled + " / " + display.total + " 槽");
    return parts.join(" · ");
  }

  // ---------- 环带绘制（照搬 1 代 buildOrbit，去掉管路/末日/图标 image 分支）----------
  function buildOrbit(display) {
    const svg = el("fitOrbitSvg");
    if (!svg) return;
    const n = Math.max(1, display.orbitSlots.length);
    const segment = Math.PI * 2 / n;
    svg.innerHTML = "";
    for (const r of [180, 210, 150]) {
      const c = document.createElementNS(SVG_NS, "circle");
      c.setAttribute("cx", CENTER);
      c.setAttribute("cy", CENTER);
      c.setAttribute("r", r);
      c.setAttribute("class", r === 180 ? "fo-ring-glow" : (r === 210 ? "fo-ring-outer" : "fo-ring-inner"));
      svg.appendChild(c);
    }
    // 角度起点：候选面板浮在环右侧，若某个圆点正好落在 3 点钟方向会被整块盖住。
    // 槽位数为 4 的倍数时（4/8/12…）必须绕半格，否则 3 点方向必有一点；
    // 其余情况（2/3/5/6…）保持首点正上方反而都避开了右侧。
    const ANGLE_OFFSET = (n % 4 === 0) ? segment / 2 : 0;
    display.orbitSlots.forEach(slot => {
      const angle = slot.index * segment - Math.PI / 2 + ANGLE_OFFSET;
      const cx = CENTER + RADIUS * Math.cos(angle);
      const cy = CENTER + RADIUS * Math.sin(angle);
      const g = document.createElementNS(SVG_NS, "g");
      g.setAttribute("class", "slot-segment " + slot.type + (slot.equipmentId ? " filled" : " empty")
        + (selectedIndex === slot.index ? " sel" : ""));
      g.setAttribute("data-slot", String(slot.index));
      g.setAttribute("role", "button");
      g.setAttribute("tabindex", "0");
      g.setAttribute("aria-label", SLOT_CN[slot.type] + " " + (slot.slotIndex + 1) + (slot.equipmentId ? "：" + slot.name : "：空槽"));

      const marker = document.createElementNS(SVG_NS, "circle");
      marker.setAttribute("cx", cx);
      marker.setAttribute("cy", cy);
      marker.setAttribute("r", 22);
      marker.setAttribute("class", slot.equipmentId ? "slot-bg-active" : "slot-bg");
      g.appendChild(marker);

      const icon = document.createElementNS(SVG_NS, "text");
      icon.setAttribute("x", cx);
      icon.setAttribute("y", cy + 1);
      icon.setAttribute("class", "slot-icon");
      icon.textContent = slot.equipmentId ? equipGlyph(slot.equipment) : SLOT_GLYPH[slot.type];
      g.appendChild(icon);

      // 圆点下方常驻槽位名：空槽图标是 emoji，30px 下不一定能认出是哪类槽，
      // 补一行「高槽 / 高槽 2」比让玩家猜更稳（1 代只有图标，认错是常事）。
      const tag = document.createElementNS(SVG_NS, "text");
      tag.setAttribute("x", cx);
      tag.setAttribute("y", cy + 38);
      tag.setAttribute("class", "slot-tag");
      tag.textContent = SLOT_CN[slot.type]
        + ((display.layout[slot.type] || 0) > 1 ? " " + (slot.slotIndex + 1) : "")
        + (slot.level > 0 ? " Lv" + slot.level : "");
      g.appendChild(tag);

      g.addEventListener("click", function (ev) {
        ev.stopPropagation();
        selectSlot(slot.index, display);
      });
      g.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); selectSlot(slot.index, display); }
      });
      svg.appendChild(g);
    });
    const ship = document.createElementNS(SVG_NS, "text");
    ship.setAttribute("x", CENTER);
    ship.setAttribute("y", CENTER + 12);
    ship.setAttribute("class", "fo-ship-icon");
    ship.textContent = "🚀";
    svg.appendChild(ship);
  }

  // ---------- 候选面板 ----------
  // 候选 = 库存计数件（state.equipment[id]=n） + **游离实例**（强化产物，带等级 / 词条）。
  // 游离实例来自 EquipInstances，不在计数库存里，所以必须单独并入，否则强化完的件看不见。
  // 2026-12-22：改走 Core.EquipInstances.looseInstances（带 level），原先走 RigEnhance.looseInstances
  //   拿不到等级，候选卡只能写死「强化」二字，看不出强到几级。
  // 2026-12-31：舰种门禁过滤（照 1 代 shipTypes 白名单，唯一判定 Data.Equipment.canEquipOnShipType）。
  //   白名单外的库存/实例不列进候选，改为在面板下方一条提示说明「另有 N 种装备受舰种限制」。
  function candidates(type, shipId) {
    const Data = D();
    const st = state();
    const inv = (st && st.equipment) || {};
    const out = [];
    const blocked = [];
    const shipType = (Data.Ships && Data.Ships.shipTypeOf) ? Data.Ships.shipTypeOf(shipId) : "";
    const allowed = (eq) => (!Data.Equipment.canEquipOnShipType || Data.Equipment.canEquipOnShipType(eq, shipType));
    for (const k of Object.keys(inv)) {
      const count = Number(inv[k]) || 0;
      if (count <= 0) continue;
      const eq = Data.Equipment.byId(k);
      if (!eq || eq.slot !== type) continue;
      if (!allowed(eq)) { blocked.push({ itemId: k, eq: eq, name: eq.name, count: count }); continue; }
      out.push({ itemId: k, eq: eq, count: count, name: eq.name, level: 0, affixes: [] });
    }
    const ei = EI();
    if (ei && ei.looseInstances) {
      for (const it of ei.looseInstances(st)) {
        const baseEq = ei.defOf ? ei.defOf(it.itemId) : Data.Equipment.byId(it.itemId);
        if (!baseEq || baseEq.slot !== type) continue;
        if (!allowed(baseEq)) { blocked.push({ itemId: it.itemId, uid: it.uid, eq: baseEq, name: baseEq.name, count: 1 }); continue; }
        out.push({
          itemId: it.itemId, uid: it.uid, eq: effectiveEq(st, it.uid, baseEq), count: 1,
          name: baseEq.name, affixes: it.affixes || [], level: it.level || 0,
        });
      }
    }
    // 数值降序：先让玩家看到「更强的」；同值按名字，保证顺序稳定不跳动
    out.sort((a, b) => {
      const na = statNumber(a.eq), nb = statNumber(b.eq);
      if (na != null && nb != null && na !== nb) return nb - na;
      if (na == null && nb != null) return 1;
      if (na != null && nb == null) return -1;
      return String(a.name).localeCompare(String(b.name));
    });
    return { list: out, blocked: blocked };
  }

  function currentBarHtml(slot) {
    const label = SLOT_CN[slot.type] + " " + (slot.slotIndex + 1) + " · 当前";
    if (!slot.equipment) {
      return '<div class="fo-current is-empty"><span class="fo-cur-label">' + label
        + '</span><span class="fo-cur-main">空槽 · 未安装</span></div>';
    }
    const sub = statSummary(slot.equipment);
    const lv = levelText(slot.level, slot.mult);
    const af = affixText(slot.affixes);
    return '<div class="fo-current"><span class="fo-cur-label">' + label + "</span>"
      + '<span class="fo-cur-main">' + equipGlyph(slot.equipment) + " " + esc(slot.name)
      + (lv ? ' <span class="fo-lv">' + esc(lv) + "</span>" : "") + "</span>"
      + (sub ? '<span class="fo-cur-sub">' + esc(sub) + "</span>" : "")
      + (af ? '<span class="fo-cur-sub fo-affix">' + af + "</span>" : "") + "</div>";
  }

  function optionCardHtml(item, slot, display) {
    const fitted = !item.uid && slot.equipmentId === item.itemId;
    const delta = statDelta(item.eq, slot.equipment);
    const parts = [];
    const s = statSummary(item.eq);
    if (s) parts.push(esc(s));
    // ★ 2026-12-25：改装件谐振预览（与 Engine.RigResonance.previewOf 同口径）
    if (slot.type === "rig" && display) {
      const RR = ns().Engine && ns().Engine.RigResonance;
      const pv = RR && RR.previewOf ? RR.previewOf(state(), display.member || display.ship, item.itemId, item.affixes) : null;
      if (pv && pv.newPosition > 1) {
        parts.push('<span class="fo-reso">谐振 第' + pv.newPosition + '件 ×'
          + Math.round(pv.newPenalty * 100) + "%</span>");
      } else if (pv) {
        parts.push('<span class="fo-reso">谐振满效 ×100%</span>');
      }
    }
    if (delta != null) {
      parts.push('<span class="' + (delta > 0 ? "fo-up" : "fo-down") + '">('
        + (delta > 0 ? "+" : "") + delta + ")</span>");
    }
    const t = tierText(item.eq);
    if (t) parts.push(t);
    // 强化等级 / 词条（游离实例才有）：直接写在卡片二三行，玩家才知道这件是强化过的
    const ei = EI();
    const lv = levelText(item.level, ei ? ei.effectMultiplier(item.level) : 1);
    if (lv) parts.push('<span class="fo-lv">' + esc(lv) + "</span>");
    const affixTxt = affixText(item.affixes);
    if (affixTxt) parts.push('<span class="fo-affix">' + affixTxt + "</span>");
    const enhanced = item.uid && (item.level > 0 || (item.affixes && item.affixes.length));
    const act = item.uid ? ' data-fit-uid="' + esc(item.uid) + '"' : ' data-equip="' + esc(item.itemId) + '"';
    return '<button class="fo-opt duo' + (fitted ? " is-fitted" : "") + '"' + act + '>'
      + '<span class="fo-row1"><span class="fo-ic">' + equipGlyph(item.eq) + "</span>"
      + '<span class="fo-nm">' + esc(item.name) + "</span>"
      + '<span class="fo-badge' + (fitted ? " fitted" : "") + '">' + (fitted ? "已装" : (enhanced ? "强化" : (item.uid ? "实例" : "未装"))) + "</span>"
      + (item.count > 1 ? '<span class="fo-count">×' + item.count + "</span>" : "")
      + "</span>"
      + '<span class="fo-row2">' + parts.join(' <span class="fo-sep">·</span> ') + "</span>"
      + "</button>";
  }

  function panelHtml(display, slot) {
    const shipId = display && display.def ? display.def.id : (display && display.ship ? display.ship.shipId : null);
    const cand = candidates(slot.type, shipId);
    const list = cand.list, blocked = cand.blocked;
    let html = currentBarHtml(slot);
    // #88（2027-01-01）：装配面板顶部显示当前舰体的自带加成（与舰队名册/总装船坞共用 shipBonusLinesOf 唯一出口）
    const shipBonusLines = (shipId && D().Ships && D().Ships.shipBonusLinesOf)
      ? D().Ships.shipBonusLinesOf(shipId) : [];
    if (shipBonusLines.length) {
      html += '<div class="fo-ship-bonus"><span>舰船加成</span><div class="fo-ship-bonus-chips">'
        + shipBonusLines.map(line => '<span>' + esc(line) + "</span>").join("")
        + "</div></div>";
    }
    // ★ 2026-12-25：改装件一次性消耗事前说明（与 Engine.Production.unfitEquipment 同口径）
    if (slot.type === "rig") {
      html += '<div class="fo-hint fo-rig-note">⚠ 改装件为一次性消耗：卸下或被替换即销毁、不返还；'
        + '仅强化过 / 带词条的改装件会转为游离实例保留等级。同系列多件装配会触发谐振递减，详见候选卡片。</div>';
    }
    if (!list.length) {
      html += '<div class="fo-hint empty">' + (blocked.length
        ? "当前舰种没有可用的「" + SLOT_CN[slot.type] + "」装备（仓库里的都受舰种限制，见下方）"
        : "库存里没有「" + SLOT_CN[slot.type] + "」装备。前往「舰基」页制造车间制造。") + "</div>";
    } else {
      html += window.NSK.UI.GearSections.sections(list, item=>item.eq, item=>optionCardHtml(item, slot, display), "fit-"+slot.type);
    }
    // 舰种门禁提示（2026-12-31）：白名单外的库存/实例不列候选，但要让玩家知道它们为什么消失
    if (blocked.length) {
      const E = D().Equipment || {};
      const parts = blocked.slice(0, 4).map(b => esc(b.name) + (b.count > 1 ? "×" + b.count : "")
        + "（" + esc(E.shipTypesLabelOf ? E.shipTypesLabelOf(b.eq.shipTypes) : "") + "）");
      html += '<div class="fo-hint fo-type-gate">⚠ 另有 ' + blocked.length + ' 种装备受舰种限制、不适用于当前舰种：'
        + parts.join("、") + (blocked.length > 4 ? " 等" : "") + "</div>";
    }
    if (slot.equipmentId) {
      html += '<button class="fo-opt fo-unequip" data-unfit="1"><span class="fo-ic">○</span>'
        + '<span class="fo-nm">卸下装备' + (slot.type === "rig" ? "（改装件将销毁）" : "") + '</span></button>';
    }
    return html;
  }

  function selectSlot(index, display) {
    const d = display || buildDisplay(state(), openMemberId);
    if (!d) return;
    const slot = d.orbitSlots.find(s => s.index === index);
    if (!slot) return;
    selectedIndex = index;
    const title = el("fitOrbitPanelTitle");
    if (title) title.textContent = SLOT_CN[slot.type] + " · " + (slot.equipmentId ? "更换装备" : "选择装备");
    const box = el("fitOrbitOptions");
    if (box) box.innerHTML = panelHtml(d, slot);
    const panel = el("fitOrbitPanel");
    if (panel) panel.classList.add("active");
    // 重画环，让选中槽高亮（buildOrbit 会读 selectedIndex）
    markSelected(index);
  }

  function markSelected(index) {
    const cssEsc = (typeof window !== "undefined" && window.CSS && CSS.escape) ? CSS.escape(String(index)) : String(index);
    const nodes = document.querySelectorAll("#fitOrbitSvg .slot-segment");
    for (const g of nodes) {
      if (g.getAttribute("data-slot") === cssEsc) g.classList.add("sel");
      else g.classList.remove("sel");
    }
  }

  function hidePanel() {
    selectedIndex = null;
    const panel = el("fitOrbitPanel");
    if (panel) panel.classList.remove("active");
    markSelected(-1);
  }

  // ---------- 已装条 / 统计 ----------
  function renderLibrary(display) {
    const box = el("fitOrbitLib");
    if (!box) return;
    const items = display.orbitSlots.filter(s => s.equipmentId);
    if (!items.length) {
      box.innerHTML = '<span class="fo-lib-item is-empty">暂无装备</span>';
      return;
    }
    box.innerHTML = items.map(s => '<span class="fo-lib-item">' + equipGlyph(s.equipment)
      + " " + esc(s.name)
      + (s.level > 0 ? ' <b class="fo-lv">Lv' + s.level + "</b>" : "")
      + (s.affixes && s.affixes.length ? ' <b class="fo-affix">词条×' + s.affixes.length + "</b>" : "")
      + '<i>' + SLOT_CN[s.type] + "</i></span>").join("");
  }

  function renderStats(display) {
    const mx = display.maxHp || {};
    const hp = display.member?.hp || display.ship?.hp || mx;
    const set = (id, v, max) => {
      const node = el(id);
      if (!node) return;
      node.textContent = Math.round(v || 0);
      node.setAttribute("title", max ? ("上限 " + Math.round(max)) : "");
    };
    set("foStatShield", hp.shield, mx.shield);
    set("foStatArmor", hp.armor, mx.armor);
    set("foStatHull", hp.structure, mx.structure);
    const dodgeNode = el("foStatDodge");
    if (dodgeNode) {
      dodgeNode.textContent = (display.def && Number(display.def.dodge)) || 0;
      dodgeNode.setAttribute("title", "回避值：参与命中率结算");
    }
  }

  // ---------- 装配动作（全部走 Engine.Production，不新增任何数值规则）----------
  function currentSlot() {
    const d = buildDisplay(state(), openMemberId);
    if (!d) return null;
    return d.orbitSlots.find(s => s.index === selectedIndex) || null;
  }

  // ref = 库存 itemId（计数件）或 实例 uid（改装件强化的游离实例，带词条）
  function doFit(ref, isUid, confirmed) {
    const st = state();
    const d = buildDisplay(st, openMemberId);
    if (!st || !d) return;
    const slot = d.orbitSlots.find(s => s.index === selectedIndex);
    if (!slot) return;
    const P = ns().Engine && ns().Engine.Production;
    if (!P) { toast("装配模块未加载"); return; }
    const replaced = slot.ref;
    const EI = ns().Core.EquipInstances;
    if (confirmed && (confirmed.owner !== openMemberId || confirmed.index !== selectedIndex || confirmed.ref !== replaced)) {
      toast("槽位已变化，请重新选择"); refresh(); return;
    }
    if (!confirmed && slot.type === "rig" && replaced && !EI.isPersistent(st, replaced)) {
      const box = el("fitOrbitOptions");
      const incoming = ns().Data.Equipment.byId(isUid ? EI.itemIdOf(st, ref) : ref);
      if (!incoming) { toast("装备不存在"); return; }
      const expected = { owner:openMemberId, index:selectedIndex, ref:replaced };
      box.innerHTML = '<div class="fo-hint fo-rig-note" role="alert">替换改装件 ' + (slot.slotIndex+1)
        + ' 将永久销毁「' + esc(slot.name) + '」，并装入「' + esc(incoming.name) + '」。</div>'
        + '<button type="button" class="fo-opt">取消</button><button type="button" class="fo-opt">确认销毁并替换</button>';
      box.scrollTop = 0;
      const [cancel, accept] = box.querySelectorAll("button");
      cancel.onclick = ev => { ev.stopPropagation(); selectSlot(selectedIndex); };
      accept.onclick = ev => { ev.stopPropagation(); doFit(ref, isUid, expected); };
      cancel.focus();
      return;
    }
    const target = {index:slot.slotIndex, ref:replaced};
    const res = isUid
      ? P.fitInstance(st, openMemberId, slot.type, ref, target)
      : P.fitEquipment(st, openMemberId, slot.type, ref, target);
    if (!res.ok) { toast(res.err); refresh(); return; }
    const replacedRes = res.replaced;
    const repNote = !replaced ? ""
      : (replacedRes && replacedRes.keptInstance) ? "（替换下的旧件已保留强化等级，可在仓库或候选列表里再装）"
      : (slot.type === "rig" ? "（替换的改装件已销毁）" : "（替换旧件已退回仓库）");
    toast("已装配 " + (res.equip ? res.equip.name : ref) + repNote);
    refresh();
    if (deps.onChanged) deps.onChanged();
  }

  function doUnfit() {
    const st = state();
    const d = buildDisplay(st, openMemberId);
    if (!st || !d) return;
    const slot = d.orbitSlots.find(s => s.index === selectedIndex);
    if (!slot || !slot.equipmentId) { toast("该槽位没有装备"); return; }
    const P = ns().Engine && ns().Engine.Production;
    const res = P.unfitEquipment(st, openMemberId, slot.type, slot.ref || slot.equipmentId);
    if (!res.ok) { toast(res.err); return; }
    // 强化过 / 带词条的件卸下后转为游离实例（不回计数池、不销毁），必须说清楚去哪找
    toast("已卸下 " + (res.equip ? res.equip.name : "")
      + (res.keptInstance ? "，强化等级已保留（可在仓库「舰船装备」或本槽候选列表里找到）"
        : (res.destroyed ? "，改装件已销毁（不返还）" : "，退回仓库")));
    refresh();
    if (deps.onChanged) deps.onChanged();
  }

  function clearAll() {
    const st = state();
    const d = buildDisplay(st, openMemberId);
    if (!st || !d) return;
    const P = ns().Engine && ns().Engine.Production;
    let n = 0, kept = 0;
    for (const slot of d.orbitSlots) {
      if (!slot.equipmentId) continue;
      const res = P.unfitEquipment(st, openMemberId, slot.type, slot.ref || slot.equipmentId);
      if (res.ok) { n++; if (res.keptInstance) kept++; }
    }
    toast(n ? ("已卸下全部 " + n + " 件装备" + (kept ? "，其中 " + kept + " 件保留强化等级（见仓库「舰船装备」）" : "，退回仓库"))
      : "没有已装装备");
    hidePanel();
    refresh();
    if (deps.onChanged) deps.onChanged();
  }

  // ---------- 刷新 / 开合 ----------
  function refresh() {
    if (!openMemberId) return;
    const d = buildDisplay(state(), openMemberId);
    if (!d) { close(); return; }
    const title = el("fitOrbitTitle");
    if (title) title.textContent = d.ship?.customName || d.def?.name || "舰船装配";
    const sub = el("fitOrbitSub");
    if (sub) sub.textContent = subText(d);
    buildOrbit(d);
    renderLibrary(d);
    renderStats(d);
    if (selectedIndex != null) {
      const still = d.orbitSlots.find(s => s.index === selectedIndex);
      if (still) selectSlot(selectedIndex, d); else hidePanel();
    }
  }

  function open(ownerId, shipUid) {
    if (!bound) bind();
    const d = buildDisplay(state(), ownerId);
    if (!d) { toast("找不到该舰船"); return; }
    if (shipUid && d.ship?.id !== shipUid) {
      toast("舰船配属已变化，请重新选择");
      return;
    }
    openMemberId = ownerId;
    openShipUid = shipUid || (d.ship && d.ship.id);
    selectedIndex = null;
    const panel = el("fitOrbitPanel");
    if (panel) panel.classList.remove("active");
    const overlay = el("fitOrbitModal");
    if (overlay) {
      overlay.classList.add("active");
      overlay.setAttribute("aria-hidden", "false");
    }
    document.body.style.overflow = "hidden";
    refresh();
  }

  function close() {
    const overlay = el("fitOrbitModal");
    if (overlay) {
      overlay.classList.remove("active");
      overlay.setAttribute("aria-hidden", "true");
    }
    const panel = el("fitOrbitPanel");
    if (panel) panel.classList.remove("active");
    document.body.style.overflow = "";
    openMemberId = null;
    openShipUid = null;
    selectedIndex = null;
  }

  function isOpen() {
    const overlay = el("fitOrbitModal");
    return !!(overlay && overlay.classList.contains("active"));
  }

  function bind() {
    if (bound) return;
    bound = true;
    const overlay = el("fitOrbitModal");
    if (overlay) {
      overlay.addEventListener("click", function (ev) {
        if (ev.target.closest(".fo-modal")) return;
        close();
      });
    }
    const x = el("fitOrbitClose"); if (x) x.addEventListener("click", close);
    const px = el("fitOrbitPanelClose"); if (px) px.addEventListener("click", function (ev) { ev.stopPropagation(); hidePanel(); });
    const done = el("fitOrbitDone"); if (done) done.addEventListener("click", close);
    const clear = el("fitOrbitClear"); if (clear) clear.addEventListener("click", clearAll);
    const options = el("fitOrbitOptions");
    if (options) {
      options.addEventListener("click", function (ev) {
        const unfit = ev.target.closest("[data-unfit]");
        if (unfit) { ev.stopPropagation(); doUnfit(); return; }
        const pickUid = ev.target.closest("[data-fit-uid]");
        if (pickUid) { ev.stopPropagation(); doFit(pickUid.getAttribute("data-fit-uid"), true); return; }
        const pick = ev.target.closest("[data-equip]");
        if (pick) { ev.stopPropagation(); doFit(pick.getAttribute("data-equip"), false); }
      });
    }
    document.addEventListener("keydown", function (ev) {
      if (ev.key !== "Escape" || !isOpen()) return;
      if (selectedIndex != null) hidePanel(); else close();
    });
  }

  function init(options) {
    deps = options || {};
    bind();
  }

  return {
    init, open, close, isOpen, refresh,
    // 暴露给自测探针：纯函数部分可单独验，不必开 DOM
    _buildDisplay: buildDisplay,
    _statSummary: statSummary,
    _statDelta: statDelta,
    _tierText: tierText,
    SLOT_CN, SLOT_TYPES,
  };
});
