// ================================================================
// 深空星疆 —— Engine.Fleet：舰队名册（船只资产 / 配属 / 换乘）
// ----------------------------------------------------------------
// 设计意图（2026-11-01）：
//   · 在此之前 state.ships 是一条**死数据**——造船只往数组里 push 一艘
//     {id, shipId, name, status, nodeId}，全工程读它的地方全都是 `.length`，
//     没有任何分配 / 换乘入口。造出来的船对玩法零影响。
//   · 本模块把「船」确立为**独立资产**：每艘船有唯一 id 与主人（memberId 为
//     null 即库存），成员通过 shipUid 指向自己驾驶的那艘。
//
// 关键约束（为什么这样设计）：
//   1. **m.shipId 必须保留**。战斗 / 考古 / 维修 / 装配 / 装备 全部直接读
//      `m.shipId`（combat.js:287、archaeology.js:61、repair.js:36、equipment.js:169…），
//      改这些调用点风险极高。所以 m.shipId 降级为「shipUid 指向那艘船的舰种镜像」，
//      换船时两个字段一起写，所有既有链路零改动。
//   2. 旧档迁移**不升 STATE_VERSION**。ensure() 幂等：老玩家每个成员自动获得一艘
//      「初始配发舰」，与当前 m.shipId 一致，血量不变。
//   3. 换船不白送修复。hp 按**损伤比例**迁移到新船上限（打残的船换到更大的船
//      仍然是同样比例残血），避免「换船 = 免费满血」。
//   4. 换船会改槽位数。新船槽位比旧船少时，溢出装备退回 state.equipment 库存，
//      与 store.js 旧档越界回收同口径，不凭空消失。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {}
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Fleet = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Fleet = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const Data = (typeof window !== "undefined" ? window.NSK.Data : null);
  const SLOTS = ["high", "mid", "low", "rig"];

  // 出勤中 / 维修中不能换船：换船会改三防上限与槽位，中途换等于白嫖一次维修，
  // 也会让战斗快照与实船对不上。
  const BUSY_STATUS = { dispatched: 1, traveling: 1, repairing: 1 };
  function isBusy(m) { return !!(m && (BUSY_STATUS[m.status] || m.shipRepairing)); }
  // 舰船自定义名（2026-12-16）：纯展示字段 customName，空/缺省回退到舰种名。
  //   与 s.name（舰种名，迁移/兼容旧逻辑用）分开存，避免和按 shipId 查表的口径混淆。
  const NAME_MAX = 12;

  function shipsOf(state) { return (state && Array.isArray(state.ships)) ? state.ships : []; }

  // 清洗玩家输入：去控制字符 + 折叠空白 + 首尾去空；按字符（码点）截到 NAME_MAX。
  function cleanCustomName(raw) {
    let s = String(raw == null ? "" : raw).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
    const arr = Array.from(s);
    if (arr.length > NAME_MAX) s = arr.slice(0, NAME_MAX).join("").trim();
    return s;
  }

  // 船的展示名：有自定义名用自定义名，否则舰种名。
  function displayNameOf(ship) {
    if (!ship) return "";
    if (typeof ship.customName === "string" && ship.customName) return ship.customName;
    const def = (Data && Data.Ships && Data.Ships.shipById) ? Data.Ships.shipById(ship.shipId) : null;
    return (def && def.name) || ship.name || ship.shipId || "";
  }

  // 改名 / 恢复默认名（传空串或传回舰种名 = 删除自定义名）。不改状态机，战损舰也可改名。
  function setCustomName(state, shipUid, raw) {
    const ship = shipsOf(state).find(s => s && s.id === shipUid);
    if (!ship) return { ok: false, err: "舰船不存在" };
    const def = (Data && Data.Ships && Data.Ships.shipById) ? Data.Ships.shipById(ship.shipId) : null;
    const defName = (def && def.name) || ship.name || ship.shipId || "";
    const nm = cleanCustomName(raw);
    if (!nm || nm === defName) {
      delete ship.customName;
      return { ok: true, reset: true, customName: "", displayName: defName };
    }
    ship.customName = nm;
    return { ok: true, reset: false, customName: nm, displayName: nm };
  }
  function maxHp(shipId, enhLvl) { return Data.Ships.maxHp(shipId, enhLvl); }

  // 舰船显示编号：s_<时间戳36>_<随机36> → S-XXXX
  // ⚠️ 必须取**尾部随机段**而不是头部：id 头部是 Date.now().toString(36)，
  // 同一毫秒连造的几艘船前缀完全相同，取头部会让所有同批船编号撞成一样的。
  function label(id) {
    const s = String(id || "");
    const parts = s.split("_");
    const tail = parts.length > 2 ? parts[parts.length - 1] : s;
    const code = tail.toUpperCase().slice(-4);
    return "S-" + (code.length >= 4 ? code : code.padStart(4, "0"));
  }

  function newShip(state, shipId, memberId) {
    const def = Data.Ships.shipById(shipId);
    return {
      id: "s_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1e9).toString(36),
      shipId: shipId,
      name: def ? def.name : shipId,
      status: "idle",
      nodeId: (state && state.base) ? state.base.nodeId : null,
      memberId: memberId || null,
      // 舰船强化等级（2026-12-02）：单一真源在船实例上，对齐 1 代 actions.js:1913
      // `instance.enhancementLevel`。成员不再持有该字段——换船不会把等级带走。
      enhancementLevel: 0,
    };
  }

  // ---- 旧档迁移 / 一致性修复（幂等）----
  // 三件事：每个成员必有船、船的 memberId 必须指回成员、阵亡成员的船标为 lost。
  function ensure(state) {
    if (!state || typeof Data === "undefined" || !Data.Ships) return state;
    if (!Array.isArray(state.ships)) state.ships = [];
    const members = Array.isArray(state.members) ? state.members : [];
    const byId = {};
    for (const s of state.ships) {
      if (!s || !s.id) continue;
      byId[s.id] = s;
      // 强化等级补 0（含库存船）：船是独立资产，库存船同样可以有强化等级
      if (typeof s.enhancementLevel !== "number" || !isFinite(s.enhancementLevel) || s.enhancementLevel < 0) s.enhancementLevel = 0;
      else s.enhancementLevel = Math.floor(s.enhancementLevel);
      // 自定义名清洗（2026-12-16，幂等）：旧档无此字段不动；非法/空/与舰种名相同 → 删掉回退默认。
      if (s.customName !== undefined) {
        const d0 = Data.Ships.shipById ? Data.Ships.shipById(s.shipId) : null;
        const nm0 = cleanCustomName(s.customName);
        if (!nm0 || (d0 && nm0 === d0.name)) delete s.customName; else s.customName = nm0;
      }
    }

    for (const m of members) {
      if (!m.shipId) m.shipId = "rookie_corvette";
      // 1) 成员的 shipUid 是否有效（船存在、且主人是自己）
      let ship = m.shipUid ? byId[m.shipUid] : null;
      if (ship && ship.memberId !== m.id) ship = null;
      // 2) 退一步：有没有别的一艘船记着这个主人（防止 shipUid 丢失但船还在）
      if (!ship) ship = state.ships.find(s => s && s.memberId === m.id) || null;
      // 2.5) 待配船（2026-12-07）：新档第 3 人开局无舰（舰队只发 2 艘启程级）。
      //      不自动补船，也不动 shipUid —— 由玩家在总装船坞造出后到「舰队」页交付（Fleet.assign 清标记）。
      if (!ship && m.pendingHull) { m.shipUid = null; continue; }
      // 3) 都没有 → 初始配发一艘，舰种取成员当前 m.shipId（与迁移前行为完全一致）
      if (!ship) {
        ship = newShip(state, m.shipId, m.id);
        state.ships.push(ship);
        byId[ship.id] = ship;
      }
      ship.memberId = m.id;
      ship.shipId = m.shipId;          // 成员侧为准：m.shipId 是既有链路的真相源
      if (!ship.name) { const d = Data.Ships.shipById(ship.shipId); ship.name = d ? d.name : ship.shipId; }
      if (!ship.nodeId) ship.nodeId = (state.base ? state.base.nodeId : null);
      if (m.destroyed) ship.status = "lost";
      else if (ship.status === "lost") ship.status = "idle";
      m.shipUid = ship.id;
      m.pendingHull = false;   // 有实体船即不处于「待配船」（含老档/迁移回来的船）
      // 旧档迁移（2026-12-02，幂等）：成员级强化等级搬到其驾驶的船上，随后删除成员字段。
      // 只在成员字段存在时动作；搬过一次后字段消失，再调 ensure 不会重复累加。
      if (typeof m.enhancementLevel === "number" && m.enhancementLevel > 0
          && !(Number(ship.enhancementLevel) > 0)) {
        ship.enhancementLevel = Math.floor(m.enhancementLevel);
      }
      delete m.enhancementLevel;
    }

    // 孤儿船：主人在名册里已不存在（被解雇）→ 收回库存，别让船跟着幽灵绑定
    const alive = {};
    for (const m of members) alive[m.id] = 1;
    for (const s of state.ships) {
      if (s.memberId && !alive[s.memberId]) s.memberId = null;
      if (!s.status) s.status = "idle";
    }

    // ★ 2026-12-25 编号 37 第一步：装备真源从 m.fitted 迁回船实例 s.fitted（与 1 代一致）。
    //   一次性迁移 + 幂等：equipOwnerVersion=2 后不再搬装备，只在内存里把 m.fitted
    //   绑成 s.fitted 的别名，让尚未改造的只读链路继续工作；后续步骤逐条切到 fittedOf 后删别名。
    const migrating = state.equipOwnerVersion !== 2;
    for (const m of members) {
      if (!m || m.destroyed) continue;
      const ship = m.shipUid ? byId[m.shipUid] : null;
      if (!ship) continue;
      if (migrating) {
        const merged = emptyFit();
        const from = m.fitted || emptyFit();
        for (const k of SLOTS) {
          const seen = new Set();
          merged[k] = (Array.isArray(ship.fitted && ship.fitted[k]) ? ship.fitted[k] : [])
            .concat(Array.isArray(from[k]) ? from[k] : [])
            .filter(function (ref) { if (!ref || seen.has(ref)) return false; seen.add(ref); return true; });
        }
        ship.fitted = merged;
        delete m.fitted;
      } else {
        ship.fitted = ensureFitObj(ship.fitted);
      }
      bindFitted(m, ship);   // 不可枚举内存别名：读写等价，存档不再写 m.fitted
      reclaimOverflow(state, m);
    }
    // 待配船成员不留 fitted 字段
    for (const m of members) if (m && !m.shipUid && m.pendingHull) delete m.fitted;
    if (migrating) { state.equipOwnerVersion = 2; state._dirty = true; }
    return state;
  }

  // m.fitted 是纯内存别名（不可枚举、不进存档），真源始终是船实例 s.fitted。
  function bindFitted(m, ship) {
    if (!m) return;
    Object.defineProperty(m, 'fitted', {
      configurable: true, enumerable: false,
      get: function () { return ship ? ship.fitted : null; }
    });
  }

  function emptyFit() { return { high: [], mid: [], low: [], rig: [] }; }
  function ensureFitObj(o) {
    if (!o || typeof o !== "object") o = emptyFit();
    for (const k of SLOTS) if (!Array.isArray(o[k])) o[k] = [];
    return o;
  }
  // 后续步骤的统一读取口（当前 ensure 已把 m.fitted 绑成 s.fitted 别名）
  function fittedShip(state, m) {
    if (!state || !m || !m.shipUid) return null;
    return (state.ships || []).find(s => s && s.id === m.shipUid) || null;
  }
  function fittedOf(state, m) {
    const s = fittedShip(state, m);
    return s ? ensureFitObj(s.fitted = s.fitted || emptyFit()) : null;
  }

  // ---- 三防按损伤比例迁移到新船上限 ----
  // 强化等级挂在船实例上（2026-12-02），换船时取「旧船等级 → 新船等级」分别算上限，
  // 等级本身不跟着人走（1 代 instance.enhancementLevel 口径）。
  function carryHp(m, oldShipId, oldLvl, newShipId, newLvl) {
    const from = maxHp(oldShipId, oldLvl || 0);
    const to = maxHp(newShipId != null ? newShipId : oldShipId, newLvl || 0);
    const ratio = (k) => (from[k] > 0 ? Math.max(0, Math.min(1, (m.hp[k] || 0) / from[k])) : 1);
    const r = { shield: ratio("shield"), armor: ratio("armor"), structure: ratio("structure") };
    m.hp = {
      shield: Math.round(to.shield * r.shield),
      armor: Math.round(to.armor * r.armor),
      structure: Math.round(to.structure * r.structure),
    };
  }

  // ---- 槽位缩水：溢出装备退回库存（与 store.js 旧档越界回收同口径）----
  function reclaimOverflow(state, m) {
    if (!m.fitted) return;
    const layout = m.pendingHull ? {} : Data.Ships.slotLayout(m.shipId, state);
    for (const slot of SLOTS) {
      const cap = layout[slot] || 0;
      const arr = Array.isArray(m.fitted[slot]) ? m.fitted[slot] : [];
      if (arr.length > cap) {
        const over = arr.splice(cap);
        const EI = (typeof window !== "undefined" && window.NSK && window.NSK.Core)
          ? window.NSK.Core.EquipInstances : null;
        state.equipment = state.equipment || {};
        for (const ref of over) {
          // 实例 uid → 取回 itemId 再退库存，并销毁实例；裸 id → 原样退回。
          const itemId = EI ? EI.itemIdOf(state, ref) : ref;
          const key = itemId || ref;
          const keep = !!(EI && EI.isPersistent && EI.isPersistent(state, ref));
          if (!keep) state.equipment[key] = (state.equipment[key] || 0) + 1;
          if (EI && EI.looksLikeUid(ref) && !keep) EI.remove(state, ref);
        }
      }
      m.fitted[slot] = arr;
    }
  }

  // ---- 配属 / 换乘 ----
  // assign(state, shipUid, memberId)：把这艘船交给这个成员。
  //   · 船本来在别人手上 → 两人交换（对方接走本成员的旧船）
  //   · 成员旧船无人接手 → 回库存（memberId = null）
  function assign(state, shipUid, memberId) {
    ensure(state);
    const target = shipsOf(state).find(s => s.id === shipUid);
    if (!target) return { ok: false, err: "舰船不存在" };
    if (target.status === "lost") return { ok: false, err: "该舰已在战斗中损失，无法配属" };
    const m = (state.members || []).find(x => x.id === memberId);
    if (!m) return { ok: false, err: "成员不存在" };
    if (m.destroyed) return { ok: false, err: "该成员已阵亡，无法配属舰船" };
    if (isBusy(m)) return { ok: false, err: "成员正在出勤或舰船维修，完成后才能换乘" };
    const myShip = shipsOf(state).find(s => s.id === m.shipUid) || null;
    if (myShip && myShip.id === target.id) return { ok: false, err: "该成员已经驾驶这艘船" };

    const prev = target.memberId ? (state.members || []).find(x => x.id === target.memberId) : null;
    if (isBusy(prev)) return { ok: false, err: "目标舰正在出勤或维修，暂时无法换乘" };
    // 编号 37 第一步：装备真源在船实例，换驾驶者不再交换装备，只重排归属并重新绑定别名。
    target.fitted = ensureFitObj(target.fitted);
    if (myShip) myShip.fitted = ensureFitObj(myShip.fitted);
    const oldShipId = m.shipId;
    const prevOldShipId = prev && prev.id !== m.id ? prev.shipId : null;
    // 强化等级跟着船走（2026-12-02）：记录两艘船各自的等级，迁移 hp 时各取各的上限。
    const myLvl = myShip ? (Number(myShip.enhancementLevel) || 0) : 0;
    const tgtLvl = Number(target.enhancementLevel) || 0;

    // 1) 重排归属 + 重绑 m.fitted 别名（装备始终留在原船实例上）
    target.memberId = m.id;
    if (prev && prev.id !== m.id) {
      // 交换：原主人接走本成员的旧船（若本成员没有旧船则对方回库存）
      if (myShip) { myShip.memberId = prev.id; prev.shipUid = myShip.id; prev.shipId = myShip.shipId; prev.pendingHull = false; bindFitted(prev, myShip); }
      else { prev.shipUid = null; prev.pendingHull = true; bindFitted(prev, null); }   // 对方换不到船 → 转「待配船」，ensure 不再自动补
    } else if (myShip) {
      myShip.memberId = null;   // 旧船回库存，装配仍留在 myShip.fitted
    }
    bindFitted(m, target);
    m.shipUid = target.id;
    m.shipId = target.shipId;
    m.pendingHull = false;   // 交付完成：解除「待配船」标记（新档第 3 人从此可出征）
    target.nodeId = state.base ? state.base.nodeId : target.nodeId;

    // 2) 三防按比例迁移 + 槽位溢出回收（先迁移 hp 再回收装备，顺序无关但都要做）
    carryHp(m, oldShipId, myLvl, m.shipId, tgtLvl);
    reclaimOverflow(state, m);
    if (prev && prev.id !== m.id && prevOldShipId) {
      // 交换：prev 接手 myShip（用 myLvl）；若 prev 被踢回库存（无新船）则沿用 target 等级。
      carryHp(prev, prevOldShipId, tgtLvl, prev.shipId, prev.shipUid ? myLvl : tgtLvl);
      reclaimOverflow(state, prev);
    }
    return {
      ok: true, ship: target, member: m,
      swapped: !!(prev && prev.id !== m.id), prev: (prev && prev.id !== m.id) ? prev : null,
      shipName: displayNameOf(target),
      memberName: m.name,
    };
  }

  // ---- 汇总（舰队页头部统计）----
  function summary(state) {
    ensure(state);
    const list = shipsOf(state);
    let crewed = 0, stock = 0, lost = 0, damaged = 0;
    for (const s of list) {
      if (s.status === "lost") { lost++; continue; }
      if (s.memberId) crewed++; else stock++;
    }
    for (const m of (state.members || [])) {
      if (m.destroyed || !m.hp) continue;
      const mx = maxHp(m.shipId, Data.Ships.enhLevelOf(state, m));
      if (m.hp.shield < mx.shield || m.hp.armor < mx.armor || m.hp.structure < mx.structure) damaged++;
    }
    return { total: list.length, crewed: crewed, stock: stock, lost: lost, damaged: damaged };
  }

  // ---- 舰队页展示行（把船 + 主人 + 三防 + 槽位拼成一份只读视图）----
  function rows(state) {
    ensure(state);
    const out = [];
    for (const s of shipsOf(state)) {
      const def = Data.Ships.shipById(s.shipId) || null;
      const owner = s.memberId ? ((state.members || []).find(x => x.id === s.memberId) || null) : null;
      const mx = def ? maxHp(s.shipId, s.enhancementLevel) : null;
      const layout = Data.Ships.slotLayout(s.shipId, state);
      const fitted = s.fitted || (owner && owner.fitted);
      const used = {};
      for (const slot of SLOTS) used[slot] = fitted && Array.isArray(fitted[slot]) ? fitted[slot].length : 0;
      out.push({
        id: s.id, shipId: s.shipId, name: s.name || (def ? def.name : s.shipId),
        customName: (typeof s.customName === "string" && s.customName) ? s.customName : "",
        displayName: displayNameOf(s),
        label: label(s.id), tier: def ? Data.Ships.shipClassOf(s.shipId) : 1, def: def,
        status: s.status || "idle", owner: owner,
        enhancementLevel: Number(s.enhancementLevel) || 0,
        hp: owner ? owner.hp : (mx ? { shield: mx.shield, armor: mx.armor, structure: mx.structure } : null),
        max: mx, layout: layout, used: used,
        fittedCount: used.high + used.mid + used.low + used.rig,
        slotTotal: Data.Ships.totalSlots(s.shipId, state),
        nodeId: s.nodeId || (state.base ? state.base.nodeId : null),
      });
    }
    // 排序：在役优先 → 舰级降序 → 编号，保证列表稳定不跳动
    out.sort((a, b) => {
      const rank = (r) => r.status === "lost" ? 2 : (r.owner ? 0 : 1);
      return rank(a) - rank(b) || b.tier - a.tier || String(a.label).localeCompare(String(b.label));
    });
    return out;
  }

  // 可换乘的库存船（给「换船」选择器用）
  function stockShips(state) {
    ensure(state);
    return shipsOf(state).filter(s => !s.memberId && s.status !== "lost");
  }

  // 成员当前驾驶的船实例 / 该船强化等级（2026-12-02 单一真源 = 船实例）
  function shipOf(state, member) {
    ensure(state);
    return Data.Ships.shipInstanceOf(state, member);
  }
  function enhLevelOf(state, member) {
    if (!state || !Data || !Data.Ships) return 0;
    return Data.Ships.enhLevelOf(state, member);
  }

  // 解除配属（2026-12-25）：把驾驶员从舰船上撤下，装配交回船实例，成员转「待配船」。
  // 与 assign / 辞退成员同口径：在役由驾驶员持有装配，入库由船实例持有，只移交引用不复制。
  // 出勤 / 作业 / 维修中禁止调整（与 assign 的 isBusy 一致，并额外挡 assignment 脏数据）。
  function unassign(state, shipUid) {
    ensure(state);
    const target = shipsOf(state).find(s => s.id === shipUid);
    if (!target) return { ok: false, err: "舰船不存在" };
    if (target.status === "lost") return { ok: false, err: "该舰已战损，无法解除配属" };
    if (!target.memberId) return { ok: false, err: "该舰没有驾驶员" };
    const m = (state.members || []).find(x => x.id === target.memberId);
    if (!m) { target.memberId = null; state._dirty = true; return { ok: true, ship: target, member: null }; }
    if (isBusy(m) || m.assignment) return { ok: false, err: "成员正在作业或舰船维修中，完成后才能解除配属" };
    // 装备真源在船实例：撤下驾驶员不动装备，只清归属与 m.fitted 别名。
    target.fitted = ensureFitObj(target.fitted);
    target.memberId = null;
    m.shipUid = null;
    m.pendingHull = true;   // ensure 不自动补船，等玩家重新配属
    bindFitted(m, null);
    state._dirty = true;
    return { ok: true, ship: target, member: m, shipName: displayNameOf(target), memberName: m.name };
  }

  // 可接收舰船的成员（给「配属」选择器用）
  function assignableMembers(state) {
    return (state.members || []).filter(m => !m.destroyed && !isBusy(m));
  }

  return {
    SLOTS, BUSY_STATUS, NAME_MAX, isBusy,
    ensure, assign, unassign, fittedOf, fittedShip, summary, rows, stockShips, assignableMembers,
    label, newShip, maxHp, shipOf, enhLevelOf,
    cleanCustomName, displayNameOf, setCustomName,
  };
});
