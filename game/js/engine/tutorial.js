// ================================================================
// 深空星疆 —— Engine.Tutorial：新手引导任务运行时（零 DOM 依赖）
// ----------------------------------------------------------------
// 状态：state.tutorial = {
//   v:1, progress:{ore,operator,smelt,base,collect,component,ship,warp,research},
//   done:[chapterId], active:chapterId|null, chat:{chapterId:[line]},
//   badge:bool, track:bool
// }
//   · 挂在 state 上随存档走；ensure 幂等补字段，不升 STATE_VERSION。
//   · 完成判定唯一出口 = record(state,key,amount) → sync(state)，
//     全部由真实游戏事件调用（采矿结算 / 驻舱指派 / 冶炼出仓 / 行星部署收取 / 部件出仓 / 造船入库 / 跃迁 / 科技完成）。
//
// 对外 API：
//   ensure(state) / chapters() / byId(id)
//   record(state,key,amount)  -> { changed, completed:[{id,title,next}] }
//   note(state,key,text)      聊天右侧回执（同 key 连续事件合并，防刷屏）
//   chatOf(state,id) / current(state) / track(state)
//   markBadgeRead(state) / hasBadge(state) / toggleTrack(state) / reset(state)
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Tutorial = mod;   // 命名子键，禁 flat assign
  }
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const BOOL_KEYS = {
    operator: true, base: true, collect: true, component: true, ship: true,
    fuel: true, warp: true, logistics: true, research: true,
    combatWeapon: true, combatDispatch: true, combatWave: true,
    diplomacyRecruit: true, diplomacyMission: true, diplomacyFriendly: true, diplomacyBlueprint: true, logisticsRemote: true,
    advancedLab: true, boosterMade: true, boosterFullSlots: true, boosterRefinedMade: true, boosterLegendaryMade: true,
    combatDestroyer: true, combatDestroyerKit: true, combatCruiser: true, combatDeathspace: true,
    shipEnhance: true, equipmentEnhance: true,
    archDestroyer: true, archDestroyerKit: true, archExplore: true, archSell: true, archBlueprint: true,
    industryDestroyer: true, industryDestroyerKit: true, industrialCommandCruiser: true, industrialAura: true,
  };
  const NUM_KEYS = { industryore1: true, industryore2: true, industryore3: true, industryore4: true, industrygas1: true, industrygas2: true, industrygas3: true, industrygas4: true, ore: true, smelt: true, exploreHigh: true, exploreBorder: true };

  function data() {
    const w = (typeof window !== "undefined") ? window : null;
    return (w && w.NSK && w.NSK.Data && w.NSK.Data.Tutorial) || null;
  }
  function chapters() {
    const d = data();
    return (d && Array.isArray(d.chapters)) ? d.chapters : [];
  }
  // 星域勘察采用星图里的既有发现记录回填进度，因此任务解锁前探明的星系也计入。
  // 缓存发现列表和节点标记的数量，避免每次读任务状态都扫描整张星图；
  // 两种数据都检查，兼容旧存档及仅更新 node.discovered 的发现记录。
  function syncDiscoveryProgress(state, t) {
    const map = state && state.starMap;
    if (!map || !Array.isArray(map.nodes)) return;
    const ids = new Set(Array.isArray(map.discovered) ? map.discovered : []);
    let discoveredFlags = 0;
    for (const n of map.nodes) if (n && n.discovered) discoveredFlags++;
    const scanKey = map.nodes.length + ":" + (Array.isArray(map.discovered) ? map.discovered.length : 0) + ":" + discoveredFlags;
    if (t._discoveryScanKey === scanKey) return;
    for (const n of map.nodes) if (n && n.discovered && n.id) ids.add(n.id);
    const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const SM = D && D.StarMap;
    let high = 0, border = 0;
    for (const id of ids) {
      const node = (SM && SM.nodeById) ? SM.nodeById(map, id) : map.nodes.find(n => n && n.id === id);
      if (!node) continue;
      const region = (map.regions || []).find(r => r && r.id === node.region);
      if (!region) continue;
      if (region.secLevel === "1.0-0.8") high++;
      else if (region.secLevel === "0.7-0.5") border++;
    }
    t.progress.exploreHigh = high;
    t.progress.exploreBorder = border;
    t._discoveryScanKey = scanKey;
  }
  function fittedIds(state, member) {
    const out = { high: [], mid: [], low: [], rig: [] };
    const fitted = member && member.fitted;
    const Core = (typeof window !== "undefined" && window.NSK && window.NSK.Core) ? window.NSK.Core : null;
    const EI = Core && Core.EquipInstances;
    for (const slot of ["high", "mid", "low", "rig"]) {
      const arr = fitted && Array.isArray(fitted[slot]) ? fitted[slot] : [];
      for (const uid of arr) {
        const id = EI && EI.itemIdOf ? EI.itemIdOf(state, uid) : uid;
        if (id) out[slot].push(String(id));
      }
    }
    return out;
  }
  function hasKit(state, member, kind) {
    const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const Ships = D && D.Ships, Equipment = D && D.Equipment;
    if (!Ships || !Equipment || !Equipment.byId || !member) return false;
    const ship = Ships.shipById && Ships.shipById(member.shipId);
    if (!ship) return false;
    const slots = fittedIds(state, member);
    const item = id => Equipment.byId(id);
    const has = (slot, pred) => slots[slot].some(id => { const e = item(id); return !!(e && pred(e)); });
    const made = state.tutorial && Array.isArray(state.tutorial.manufactured) ? state.tutorial.manufactured : [];
    const wasMade = id => !!(state.tutorial && state.tutorial.manufacturingLegacy) || made.indexOf(id) >= 0;
    if (kind === "combat" && Ships.shipClassOf(ship.id) === 2 && !ship.industrialClass && !(ship.archaeologyScanStrength > 0)) {
      const weapon = slots.high.map(item).find(e => e && e.combat && e.combat.kind === "weapon"
        && ["t1_small_laser", "t1_light_missile_launcher", "t1_small_cannon"].includes(e.id));
      const ammoKey = weapon && ({ laser: "ammo_laser", missile: "ammo_missile", cannon: "ammo_cannon" })[weapon.combat.weaponType];
      const repair = slots.low.map(item).find(e => e && (e.id === "t1_armor_repairer" || e.id === "t1_structure_repairer"));
      return !!weapon
        && has("mid", e => e.id === "t1_shield_booster")
        && !!repair && !!ammoKey && Number(state.res && state.res[ammoKey]) > 0
        && wasMade(weapon.id) && wasMade("t1_shield_booster") && wasMade(repair.id) && wasMade(ammoKey);
    }
    if (kind === "archaeology" && Ships.shipClassOf(ship.id) === 2 && ship.archaeologyScanStrength > 0) {
      const probes = state.archaeology && state.archaeology.probes || {};
      return has("high", e => e.id === "analyzer_t1")
        && has("mid", e => e.id === "stabilizer_t1")
        && has("low", e => e.id === "decoder_t1")
        && Number(probes.core_probe_i) > 0
        && wasMade("analyzer_t1") && wasMade("stabilizer_t1")
        && wasMade("decoder_t1") && wasMade("core_probe_i");
    }
    if (kind === "mining" && ship.id === "miner_destroyer") {
      return has("high", e => e.id === "t1_mining_laser")
        && has("mid", e => e.id === "t1_drone_control")
        && has("low", e => e.id === "t1_mining_booster")
        && wasMade("t1_mining_laser") && wasMade("t1_drone_control") && wasMade("t1_mining_booster");
    }
    return false;
  }
  // 旧存档按可核对的现有资产回填进阶任务，避免重复制造已拥有的舰船与已装配的套件。
  function syncManufacturingProgress(state, t) {
    if (!state || !t || !t.progress) return;
    const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const Ships = D && D.Ships;
    const owned = Array.isArray(state.ships) ? state.ships : [];
    if (!t.progress.advancedLab && state.base && state.base.modules && Array.isArray(state.base.modules.owned)) {
      t.progress.advancedLab = state.base.modules.owned.filter(m => m && m.type === "booster").length > 1;
    }
    if (!t.progress.boosterMade && state.res) {
      t.progress.boosterMade = Object.keys(state.res).some(k => k.indexOf("booster:") === 0 && Number(state.res[k]) > 0);
    }
    const boosterSlots = typeof window !== "undefined" ? window.BOOSTER_SLOTS || [] : [];
    const activeBoosters = state.boosters && state.boosters.active || {};
    if (boosterSlots.length && boosterSlots.every(slot => activeBoosters[slot] && activeBoosters[slot].itemId && Number(activeBoosters[slot].remainingMs) > 0)) t.progress.boosterFullSlots = true;
    if (Ships && Ships.shipClassOf && Ships.shipById) {
      for (const s of owned) {
        const ship = s && Ships.shipById(s.shipId);
        if (!ship) continue;
        const physicalClass = Ships.shipClassOf(ship.id);
        if (!t.progress.combatDestroyer && physicalClass === 2 && !ship.industrialClass && !(ship.archaeologyScanStrength > 0)) t.progress.combatDestroyer = true;
        if (!t.progress.archDestroyer && physicalClass === 2 && ship.archaeologyScanStrength > 0) t.progress.archDestroyer = true;
        if (!t.progress.industryDestroyer && ship.id === "miner_destroyer") t.progress.industryDestroyer = true;
        // #90：与生产引擎同口径，不再限定蓝图舰（任意非工业/非考古战斗巡洋舰）
        if (!t.progress.combatCruiser && physicalClass === 3 && !ship.industrialClass && !(ship.archaeologyScanStrength > 0)) t.progress.combatCruiser = true;
        if (!t.progress.industrialCommandCruiser && ship.id === "dolphin") t.progress.industrialCommandCruiser = true;
      }
    }
    const members = Array.isArray(state.members) ? state.members : [];
    if (!t.progress.combatDestroyerKit && members.some(m => hasKit(state, m, "combat"))) t.progress.combatDestroyerKit = true;
    if (!t.progress.archDestroyerKit && members.some(m => hasKit(state, m, "archaeology"))) t.progress.archDestroyerKit = true;
    if (!t.progress.industryDestroyerKit && members.some(m => hasKit(state, m, "mining"))) t.progress.industryDestroyerKit = true;
    if (!t.progress.combatDeathspace && state.dsClears && typeof state.dsClears === "object") {
      const DS = D && D.DeathSpace;
      if (DS && DS.SITES && DS.SITES.some(site => site && site.dedTier === 2 && Number(state.dsClears[site.id]) > 0)) {
        t.progress.combatDeathspace = true;
      }
    }
  }
  function byId(id) {
    if (!id) return null;
    const list = chapters();
    for (let i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
    return null;
  }

  // 仅在一次同步检查内复用已校验的进度，不跨存档或游戏帧缓存资产。
  const checking = new WeakMap();
  function ensure(state) {
    if (!state || typeof state !== "object") return null;
    if (checking.has(state)) return checking.get(state);
    const hadTutorial = !!(state.tutorial && typeof state.tutorial === "object");
    if (!state.tutorial || typeof state.tutorial !== "object") {
      state.tutorial = { v: 1, progress: {}, done: [], active: null, chat: {}, badge: false, track: true };
    }
    const t = state.tutorial;
    if (!t.progress || typeof t.progress !== "object") t.progress = {};
    if (!Array.isArray(t.done)) t.done = [];
    if (!Array.isArray(t.rewarded)) t.rewarded = [];
    if (!Array.isArray(t.manufactured)) t.manufactured = [];
    if (!t.chat || typeof t.chat !== "object") t.chat = {};
    if (t.active === undefined) t.active = null;
    if (typeof t.badge !== "boolean") t.badge = false;
    if (typeof t.track !== "boolean") t.track = true;
    const D = data();
    const contentVersion = Number(D && D.version) || 1;
    const previousContentVersion = Number(t.contentVersion) || 0;
    if (previousContentVersion < 7 && contentVersion >= 7) {
      // v7 把旧战斗入门的「制造驱逐舰」迁入进阶制造，并新增整套装备目标。
      // 旧存档的舰船进度和实物回填仍保留，只清除旧章节完成标记，让新装备目标能继续出现。
      t.done = t.done.filter(id => id !== "combatDestroyer");
      if (hadTutorial) t.manufacturingLegacy = true;
    }
    if (Number(t.contentVersion) !== contentVersion) {
      t.chat = {};                 // 文案更新后重建会话；任务进度与完成记录保留。
      t.contentVersion = contentVersion;
    }
    for (const k in NUM_KEYS) {
      const v = Number(t.progress[k]);
      t.progress[k] = (isFinite(v) && v > 0) ? v : 0;
    }
    for (const k in BOOL_KEYS) t.progress[k] = t.progress[k] === true;
    syncDiscoveryProgress(state, t);
    syncManufacturingProgress(state, t);
    syncAssemblyComponentProgress(state, t);
    return t;
  }

  // 组件被造船队列扣除后，仍视为已备齐。取消或消耗后重新按库存判断。
  function syncAssemblyComponentProgress(state, t) {
    if (t.progress.ship || t.done.includes("assembly")) { t.progress.component = true; return; }
    const id = byId("assembly")?.buildShip;
    const cost = typeof window !== "undefined" && window.NSK?.Data?.Ships?.SHIPS?.[id]?.cost;
    if (!cost) return;
    const items = Object.keys(cost).filter(k => cost[k] > 0);
    t.progress.component = !!state.base?.industry?.buildQueue?.some(j => j.shipId === id)
      || (items.length > 0 && items.every(k => Number(state.res?.[k]) >= cost[k]));
  }

  // 同一种资源允许多个章节使用不同里程碑。
  function capOf(key) {
    let cap = 0;
    for (const ch of chapters()) for (const step of ch.steps || []) {
      if (step.key === key) cap = Math.max(cap, Number(step.max || 1));
    }
    return cap || Infinity;
  }
  function valueOf(state, key) {
    const t = ensure(state);
    if (!t) return 0;
    if (BOOL_KEYS[key]) return t.progress[key] ? 1 : 0;
    return Math.min(capOf(key), Number(t.progress[key]) || 0);
  }
  // 组件 id 唯一真源 = Data.Recipes.COMPONENT[].out，不另抄一份键表
  function isComponentId(id) {
    if (!id) return false;
    const w = (typeof window !== "undefined") ? window : null;
    const R = (w && w.NSK && w.NSK.Data && w.NSK.Data.Recipes) || null;
    const list = (R && Array.isArray(R.COMPONENT)) ? R.COMPONENT : [];
    for (let i = 0; i < list.length; i++) if (list[i] && list[i].out === id) return true;
    return false;
  }
  function chapterDone(state, ch) {
    const t = ensure(state);
    return !!(t && ch && t.done.indexOf(ch.id) >= 0);
  }
  function chapterUnlocked(state, ch) {
    const t = ensure(state);
    if (!t || !ch) return false;
    if (chapterDone(state, ch)) return true;
    if (Array.isArray(ch.requires)) return ch.requires.every(id => t.done.indexOf(id) >= 0);
    const list = chapters(), idx = list.indexOf(ch);
    return idx <= 0 || chapterDone(state, list[idx - 1]);
  }
  function kitPlan(state, ch) {
    const {Ships,Equipment} = window.NSK.Data;
    const EI = window.NSK.Core?.EquipInstances;
    const loose = new Set(Object.keys(state.equipment || {}).filter(id => state.equipment[id] > 0));
    for (const item of EI?.looseInstances?.(state) || []) loose.add(item.itemId);
    const made = id => ch.id === "combatWeapon" || state.tutorial.manufacturingLegacy || state.tutorial.manufactured.includes(id);
    const weapons = ["t1_small_laser","t1_light_missile_launcher","t1_small_cannon"];
    const kit = ch.kit || [{id:weapons[0],alts:weapons,slot:"high"}];
    const ships = (state.ships || []).filter(s => {
      if (!s || s.destroyed || s.status === "lost") return false;
      if (ch.id === "archDestroyer") return s.shipId === "tracer";
      if (ch.id === "industryDestroyer") return s.shipId === "miner_destroyer";
      if (ch.id === "combatWeapon") return !!s.memberId && Ships.slotLayout(s.shipId,state)?.high > 0;
      const def = Ships.shipById(s.shipId);
      return def && Ships.shipClassOf(s.shipId) === 2 && !def.industrialClass && !def.archaeologyScanStrength;
    });
    function slots(s) {
      return fittedIds(state, s?.fitted ? s : state.members?.find(m => m.id === s?.memberId));
    }
    function score(s) {
      const bySlot = slots(s);
      return (s.memberId ? 1 : 0) + 2 * kit.filter(p => p.slot && (p.alts || [p.id]).some(id => bySlot[p.slot].includes(id))).length;
    }
    const ship = ships.sort((a,b) => score(b)-score(a))[0];
    const fitted = slots(ship);
    let ammo = "ammo_laser";
    const parts = kit.map(p => {
      const choices = p.id === "ammo_laser" ? [ammo] : [...(p.alts || [p.id])];
      if (ch.id === "combatWeapon") for (const id of loose) if (Equipment?.byId(id)?.combat?.kind === "weapon") choices.push(id);
      const equipped = id => !!fitted[p.slot]?.includes(id);
      const id = choices.find(x => equipped(x) && made(x)) || choices.find(x => loose.has(x) && made(x)) || choices[0];
      if (weapons.includes(id)) ammo = ["ammo_laser","ammo_missile","ammo_cannon"][weapons.indexOf(id)];
      const resource = p.kind === "res";
      const have = resource ? Number(state.res?.[id] || state.archaeology?.probes?.[id] || 0) : Number(state.equipment?.[id] || (loose.has(id) ? 1 : 0));
      return {...p,id,choices,have,made:made(id),fitted:equipped(id),ready:made(id) && (equipped(id) || have > 0)};
    });
    const shipName = window.NSK.Engine.Fleet?.displayNameOf(ship) || Ships.shipById(ship?.shipId)?.name || "目标驱逐舰";
    return {ship,shipName,parts};
  }

  function guidedStep(ch, step, state) {
    const k = step.key;
    if (k !== "combatWeapon" && !k.endsWith("Kit") && k !== "boosterFullSlots") return step;
    const D = window.NSK.Data;
    const route = (path, target, guide) => ({...step, path, target, guide});
    if (k === "boosterFullSlots") {
      const slot = (window.BOOSTER_SLOTS || []).find(id => !(state.boosters?.active?.[id]?.remainingMs > 0));
      const group = window.NSK.Engine.Booster?.slotGroup(slot);
      const modules = {refining:["smelt","精炼环"],ship:["manufacture","总装船坞"],equipment:["equip","制造车间"],booster:["booster","反应实验室"]};
      const pair = modules[group];
      if (pair) return route("舰基 → "+pair[1], {kind:"baseModule",moduleType:pair[0],stage:"load"}, "点击增强剂空槽的「装载」，选择对应瓶剂。所有槽位须同时生效。");
      const bodyKind = {mining:"belt",gas:"gas",archaeology:"derelict"}[group];
      return route("星系 → "+({mining:"小行星带",gas:"气云",archaeology:"遗迹",combat:"海盗据点"}[group] || "派遣"), bodyKind ? {kind:"body",bodyKind} : {kind:"tab",tab:"system"}, "在派遣面板的增强剂空槽点击「装载」。所有槽位须同时生效。");
    }
    const plan = kitPlan(state,ch);
    if (k.endsWith("Kit") && plan.ship && !plan.ship.memberId) {
      const label = "为" + plan.shipName + "配属驾驶员";
      return {...route("舰队 → 配属给成员", {kind:"tab",tab:"fleet",ship:plan.ship.id,assign:true}, label + "，装备保留在这艘舰船上。"), label};
    }
    for (const part of plan.parts) {
      if (part.ready) continue;
      const choices = part.choices, resource = part.kind === "res";
      const category = resource ? (part.id === "core_probe_i" ? "probe" : "ammo") : part.slot;
      const name = D.Resources.displayName(choices[0], part.label || "所需装备");
      return route("舰基 → 制造车间 → "+({high:"高槽",mid:"中槽",low:"低槽",probe:"考古探针",ammo:"弹药"})[category],
        {...step.target,category,choices}, "制作「"+name+"」"+(choices.length>1 ? "或清单中的替代品" : "")+"，完工后按清单继续。");
    }
    return route("舰队 → 装配", {kind:"tab",tab:"fleet",ship:plan.ship?.id,part:plan.parts.find(p => p.slot && !p.fitted)}, k === "combatWeapon" ? "点击任一在役或库存舰船的「装配」。\n选择空的高槽，装入一件战斗武器。" : "为目标驱逐舰配属驾驶员，把清单装备装到同一艘船上。弹药或探针保留在库存。");
  }

  function stepOf(ch, state) {
    if (!ch || !Array.isArray(ch.steps)) return null;
    for (let i = 0; i < ch.steps.length; i++) {
      const st = ch.steps[i];
      if (valueOf(state, st.key) < Number(st.max || 1)) return guidedStep(ch, st, state);
    }
    return null;
  }
  function chapterMet(state, ch) {
    return !stepOf(ch, state);
  }

  const basicTasks = new Set(["mining", "refine", "planet", "assembly", "research"]);
  function grantsMastery(ch) { return !!ch && !basicTasks.has(ch.id); }

  // 精通点独立于实物奖励。重置任务会清空 done，但保留 rewarded。
  function reconcileTaskMastery(state) {
    const t = state?.tutorial, sources = state?.mastery?.sources;
    if (!t || !sources) return;
    if (!Array.isArray(t.rewarded)) t.rewarded = [];
    const ids = new Set(t.rewarded);
    if (Array.isArray(t.done)) for (const id of t.done) ids.add(id);
    let count = 0;
    for (const ch of chapters()) {
      if (!grantsMastery(ch) || !ids.has(ch.id)) continue;
      count++;
      if (!t.rewarded.includes(ch.id)) t.rewarded.push(ch.id);
    }
    if (count <= (Number(sources.advancedTasks) || 0)) return;
    sources.advancedTasks = count;
    globalThis.window?.NSK?.Engine?.Mastery?.refresh?.(state);
  }

  function grantReward(state, ch) {
    const t = ensure(state);
    const resources = ch && ch.reward && ch.reward.resources;
    if (!t || !ch.reward || t.rewarded.indexOf(ch.id) >= 0) return [];
    const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const R = D && D.Resources;
    if (!state.res || typeof state.res !== "object") state.res = {};
    const granted = [];
    for (const id in resources) {
      const qty = Math.floor(Number(resources[id]) || 0);
      if (qty <= 0 || (R && R.meta && !R.meta(id))) continue;
      if (id === "fuel") {
        const Base = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Base : null;
        if (Base && Base.grantFuel) { Base.grantFuel(state, qty); granted.push({ id: id, qty: qty }); continue; }
      }
      state.res[id] = (Number(state.res[id]) || 0) + qty;
      granted.push({ id: id, qty: qty });
    }
    const ships = ch.reward.ships || {};
    if (!Array.isArray(state.ships)) state.ships = [];
    for (const id in ships) {
      const ship = D && D.Ships && D.Ships.shipById(id);
      if (!ship) continue;
      for (let i = 0; i < Math.floor(Number(ships[id]) || 0); i++) {
        const rewardId = "tutorial_" + ch.id + "_" + id + "_" + i;
        if (!state.ships.some(s => s.id === rewardId)) state.ships.push({ id: rewardId, shipId: ship.id, name: ship.name, status: "idle", nodeId: state.base && state.base.nodeId, memberId: null });
      }
    }
    t.rewarded.push(ch.id);
    // 科技研究任务奖励 2 小时科研工时。
    if (ch.id === "research") {
      const Tech = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null;
      if (Tech && Tech.addResearchHours) Tech.addResearchHours(state, 2 * 3600, "tutorial_research");
    }
    return granted;
  }

  function chatOf(state, chapterId) {
    const t = ensure(state);
    const ch = byId(chapterId);
    if (!t || !ch) return [];
    if (!Array.isArray(t.chat[ch.id])) {
      t.chat[ch.id] = (ch.lines || []).map(x => ({ type: x.type, text: x.text }));
      if (chapterDone(state, ch)) {
        (ch.doneLines || []).forEach(x => t.chat[ch.id].push({ type: x.type, text: x.text }));
        t.chat[ch.id].push({ type: "sys", text: "✓ 「" + ch.title + "」已完成" });
      }
    }
    return t.chat[ch.id];
  }

  function current(state) {
    sync(state);
    const t = ensure(state);
    const list = chapters();
    const active = t && byId(t.active);
    if (active && !chapterDone(state, active) && chapterUnlocked(state, active)) return active;
    for (let i = 0; i < list.length; i++) {
      if (!chapterDone(state, list[i]) && chapterUnlocked(state, list[i])) {
        if (t) t.active = list[i].id;
        return list[i];
      }
    }
    return null;
  }

  function nextAvailable(state, ch) {
    const list = chapters();
    const children = list.filter(x => Array.isArray(x.requires) && x.requires.indexOf(ch.id) >= 0
      && !chapterDone(state, x) && chapterUnlocked(state, x));
    if (children.length) return children[0];
    for (const x of list) if (!chapterDone(state, x) && chapterUnlocked(state, x)) return x;
    return null;
  }

  // 章节完成：追加原文完成台词 + 一条系统解锁提示（系统提示不是用户文案，仅 UI 提示）
  function markDone(state, ch, out) {
    const t = ensure(state);
    if (!t || chapterDone(state, ch)) return;
    const a = chatOf(state, ch.id);
    t.done.push(ch.id);
    const reward = grantReward(state, ch);
    reconcileTaskMastery(state);
    (ch.doneLines || []).forEach(x => a.push({ type: x.type, text: x.text }));
    const list = chapters();
    const children = list.filter(x => Array.isArray(x.requires) && x.requires.indexOf(ch.id) >= 0 && !chapterDone(state, x) && chapterUnlocked(state, x));
    const nx = nextAvailable(state, ch);
    const active = byId(t.active);
    const keepActive = active && !chapterDone(state, active) && chapterUnlocked(state, active);
    const completionText = children.length > 1
      ? "✓ 「" + ch.title + "」已完成 · 多条制造任务线已开放"
      : nx ? ("✓ 「" + ch.title + "」已完成 · 解锁「" + nx.title + "」")
        : (t.done.length >= list.length ? "✓ 新手训练全部完成" : ("✓ 「" + ch.title + "」已完成"));
    a.push({
      type: "sys",
      text: completionText,
    });
    t.active = keepActive ? active.id : (nx ? nx.id : null);
    t.badge = true;
    out.push({ id: ch.id, title: ch.title, next: nx ? nx.id : null, reward: reward });
  }

  // 唯一的完成判定出口：按依赖顺序推进，可一次跨多章（离线批量结算时不会卡住）
  function sync(state) {
    const out = [];
    const t = ensure(state);
    if (!t) return { changed: false, completed: out };
    if (checking.has(state)) return { changed: false, completed: out };
    checking.set(state, t);
    try { return syncChapters(state, t, out); }
    finally { checking.delete(state); }
  }
  function syncChapters(state, t, out) {
    const before = t.done.length;
    // 任意势力达到友善即完成外交线的声望节点。
    if (state.factions && state.factions.some(f => f && Number(f.rep) >= 600)) t.progress.diplomacyFriendly = true;
    for (let i = 0; i < chapters().length; i++) {
      const ch = chapters()[i];
      if (chapterDone(state, ch)) continue;
      if (chapterUnlocked(state, ch) && chapterMet(state, ch)) markDone(state, ch, out);
    }
    if (t.active && (!byId(t.active) || chapterDone(state, byId(t.active)) || !chapterUnlocked(state, byId(t.active)))) t.active = null;
    if (!t.active) {
      const next = chapters().find(ch => !chapterDone(state, ch) && chapterUnlocked(state, ch));
      if (next) t.active = next.id;
    }
    return { changed: t.done.length !== before, completed: out };
  }

  // 每次结算首次命中仍同步前置条件并即时发奖。只跳过本次已达标的重复事件。
  const batches = new WeakMap();
  function duringSettlement(state, run) {
    if (batches.has(state)) return run();
    batches.set(state, new Set());
    try { return run(); }
    finally { batches.delete(state); }
  }
  function recorded(state, key) {
    return batches.get(state)?.has(key) || false;
  }
  function record(state, key, amount) {
    if (recorded(state, key)) return { changed: false, completed: [] };
    const t = ensure(state);
    if (!t || !(key in t.progress)) return { changed: false, completed: [] };
    if (key === "component") syncAssemblyComponentProgress(state, t);
    else if (BOOL_KEYS[key]) t.progress[key] = true;
    else {
      const n = Math.max(0, Number(amount) || 0);
      if (n <= 0) return { changed: false, completed: [] };
      // 封顶到该 step 的 max：满了就停在 10/10，不再往上加（否则 UI 会显示 12/10）。
      t.progress[key] = Math.min(capOf(key), (Number(t.progress[key]) || 0) + n);
    }
    const result = sync(state);
    if (BOOL_KEYS[key] ? t.progress[key] : t.progress[key] >= capOf(key)) batches.get(state)?.add(key);
    return result;
  }
  function setActive(state, chapterId) {
    const t = ensure(state), ch = byId(chapterId);
    if (!t || !ch || !chapterUnlocked(state, ch)) return false;
    t.active = ch.id;
    return true;
  }
  function recordManufactured(state, itemId) {
    const key = "made:" + itemId;
    if (recorded(state, key)) return false;
    const t = ensure(state);
    if (!t || !itemId) return false;
    const id = String(itemId);
    if (t.manufactured.indexOf(id) < 0) t.manufactured.push(id);
    batches.get(state)?.add(key);
    return true;
  }

  // 右侧事件回执：按 key 回写它所属章节（不是当前 active，避免越章串台），
  // 同 key 连续事件只更新最后一条，避免采集每秒刷屏。
  function note(state, key, text) {
    const t = ensure(state);
    if (!t) return;
    let owner = null;
    const list = chapters();
    for (let i = 0; i < list.length && !owner; i++) {
      const steps = list[i].steps || [];
      for (let j = 0; j < steps.length; j++) if (steps[j].key === key) { owner = list[i]; break; }
    }
    if (!owner || chapterDone(state, owner)) return;
    const a = chatOf(state, owner.id);
    const last = a[a.length - 1];
    if (last && last.type === "event" && last.key === key) last.text = text;
    else a.push({ type: "event", key: key, text: String(text || "") });
  }

  function track(state) {
    const t = ensure(state);
    const ch = current(state);
    const chapterCount = chapters().length;
    if (!t || !ch) {
      const allDone = !t || chapters().every(x => chapterDone(state, x));
      return { allDone: allDone, doneCount: t ? t.done.length : chapterCount, total: chapterCount, track: !!(t && t.track) };
    }
    const st = stepOf(ch, state);
    const list = ch.steps || [];
    const got = list.reduce((a, s) => a + Math.min(Number(s.max || 1), valueOf(state, s.key)), 0);
    const max = list.reduce((a, s) => a + Number(s.max || 1), 0);
    return {
      allDone: false, chapter: ch, title: ch.title, id: ch.id,
      goal: st ? st.label : "已完成", value: st ? Math.min(st.max || 1, valueOf(state, st.key)) : 0, max: st ? Number(st.max || 1) : 1,
      got: got, total: max, path: st?.path || ch.path || "", doneCount: t.done.length, chapterCount: chapterCount,
      track: t.track,
    };
  }

  function markBadgeRead(state) { const t = ensure(state); if (t) t.badge = false; }
  function hasBadge(state) { const t = ensure(state); return !!(t && t.badge); }
  function toggleTrack(state) { const t = ensure(state); if (!t) return false; t.track = !t.track; return t.track; }

  function reset(state) {
    const t = ensure(state);
    if (!t) return;
    reconcileTaskMastery(state);
    const keepTrack = t.track;
    state.tutorial = { v: 1, contentVersion: Number(data() && data().version) || 1, progress: {}, done: [], rewarded: (t.rewarded || []).slice(), active: null, chat: {}, badge: false, track: keepTrack };
    const first = chapters()[0];
    if (first) state.tutorial.active = first.id;
  }

  return {
    ensure, chapters, grantsMastery, reconcileTaskMastery, kitPlan, byId, chapterDone, chapterUnlocked, setActive, stepOf, chapterMet, chatOf, current, isComponentId,
    record, recordManufactured, sync, note, track, valueOf, duringSettlement, recorded,
    markBadgeRead, hasBadge, toggleTrack, reset,
  };
});
