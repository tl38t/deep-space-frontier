// ================================================================
// 深空星疆 —— Engine.Production：工业三队列结算
// 精炼(smelt)/制造部件+总装(manufacture)/发明(invent)。
// 入队时扣原料，完成一批产一批（离散批次 + repeat，支持离线 O(批次数)）。
// 精炼恒可；manufacture 造舰种受 bodyLevel 门禁（见 ships.js）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Engine = window.NSK.Engine || {};
    window.NSK.Engine.Production = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Engine = root.NSK.Engine || {};
    root.NSK.Engine.Production = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const Core = (typeof window !== "undefined" ? window.NSK.Core : require("./core/rng.js"));
  const Data = (typeof window !== "undefined" ? window.NSK.Data : require("../data/resources.js"));
  const Base = (typeof window !== "undefined" && window.NSK.Engine) ? window.NSK.Engine.Base : null;
  const Booster = (typeof window !== "undefined" && window.NSK.Engine) ? window.NSK.Engine.Booster : null;
  // 精通点强化用惰性取用（mastery.js 可能晚于本文件注册，避免 load-time 捕获为 null）
  function _Mastery() { return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Mastery : null; }
  function gameNow(state) {
    const GT = typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.GameTime;
    return GT && GT.now ? GT.now(state) : Date.now();
  }
  // 蓝图效率研究（ME/TE）：同样惰性取用，避免与 UMD 注册顺序耦合
  function _Invention() { return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Invention : null; }
  // 科技树（④ 泰坦子系统 requiresTech 门禁校验用）：惰性取用，避免 load-time 捕获为 null
  function _Tech() { return (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tech : null; }
  // 考古内容表（探针制造配方真值）：Node 探针环境与浏览器双通道惰性取用
  function _AC() {
    if (typeof window !== "undefined" && window.NSK && window.NSK.Data && window.NSK.Data.ArchaeologyContent)
      return window.NSK.Data.ArchaeologyContent;
    if (typeof require === "function") {
      try { return require("../data/archaeology-content.js"); } catch (e) { return null; }
    }
    return null;
  }
  // 读取某科技节点已达等级（1 代同义：state.tech.levels[id]，未研究=0）
  function techLevelOf(state, id) {
    const lv = state && state.tech && state.tech.levels ? state.tech.levels[id] : 0;
    return lv || 0;
  }
  function techNameOf(id) {
    const T = _Tech();
    const n = (T && T.byId) ? T.byId(id) : null;
    return (n && n.name) || id;
  }
  function isTitanRecipe(queueType, recipeId) {
    const recipes = Data && Data.Recipes;
    const list = queueType === "smelt" ? (recipes && recipes.SMELT)
      : queueType === "manufacture" ? (recipes && recipes.COMPONENT) : null;
    const recipe = Array.isArray(list) ? list.find(r => r && r.id === recipeId) : null;
    return !!recipe && (!!recipe.titan || (typeof recipe.requiresTech === "string" && recipe.requiresTech.indexOf("titan_") === 0));
  }
  function titanMaterialCost(state, cost) {
    const T = _Tech();
    const mult = T && T.titanMaterialCostMult ? T.titanMaterialCostMult(state) : 1;
    if (!(mult > 0) || mult >= 1 || !cost || typeof cost !== "object") return cost;
    const out = {};
    for (const k in cost) {
      if (!Object.prototype.hasOwnProperty.call(cost, k)) continue;
      out[k] = Math.max(1, Math.ceil((Number(cost[k]) || 0) * mult));
    }
    return out;
  }

  function isMaterialCostKey(key) {
    if (key === "credits" || key === "rep" || key.indexOf("art:") === 0 || key.indexOf("calibration:") === 0) return false;
    const R = Data && Data.Resources;
    return !R || !R.meta || !!R.meta(key);
  }
  // 把小配方的节材比例跨重复批次累计，再按整数原料扣费；避免 T1 弹药每批只有 4~5 份料而永远吃不到 1% 折扣。
  // extraRate：军团精通·精密加工，仅对白名单材料（普通矿/气/精炼材/行星原料）叠加，不作用于其它键。
  function materialCostAtBatch(baseCost, rate, batchIndex, extraRate) {
    const base = baseCost && typeof baseCost === 'object' ? baseCost : {};
    const baseRate = Math.max(-.1, Math.min(0.5, Number(rate) || 0));
    const ex = Math.max(0, Math.min(0.5, Number(extraRate) || 0));
    const Mg = ex ? _Mastery() : null;
    const wlFn = (Mg && Mg.isWhitelistMaterial) ? Mg.isWhitelistMaterial : null;
    const idx = Math.max(0, Math.floor(Number(batchIndex) || 0));
    const out = {};
    for (const key in base) {
      const amount = Math.max(0, Number(base[key]) || 0);
      if (amount <= 0 || !isMaterialCostKey(key)) { out[key] = base[key]; continue; }
      const p = Math.max(-.1, Math.min(0.5, baseRate + (ex && wlFn && wlFn(key) ? ex : 0)));
      if (!p) { out[key] = base[key]; continue; }
      const perBatch = amount * (1 - p);
      out[key] = Math.max(0, Math.min(Math.ceil(amount*1.1),
        Math.round(perBatch * (idx + 1)) - Math.round(perBatch * idx)));
    }
    return out;
  }
  function masteryPrecisionOf(state) {
    const M = _Mastery();
    return (M && M.precisionRate) ? M.precisionRate(state) : 0;
  }
  function operatorMods(state,type,slotId) {
    return Base?.stationWorker?.(state,type,slotId)?.member?.mods || {};
  }
  function operatorPlan(state,base,type,slotId,equipment=false) {
    const mods=operatorMods(state,type,slotId);
    const rate=(mods.cut||0)+(equipment?mods.equipCut||0:0);
    const mrate=masteryPrecisionOf(state);
    return {base,rate,mrate,first:materialCostAtBatch(base,rate,0,mrate)};
  }
  function equipmentPlan(state,eq,slotId) {
    const base=Booster?.discountedCost ? Booster.discountedCost(state,eq.cost,"equip") : eq.cost;
    return operatorPlan(state,base,"equip",slotId,true);
  }
  function materialCostPlan(state, baseCost, category,slotId) {
    const T = _Tech();
    const base = Object.assign({}, baseCost || {});
    const rate = (operatorMods(state,category==="component"?"manufacture":category==="booster"?"booster":"equip",slotId).cut||0) + ((T && T.manufacturingMaterialDiscount) ? T.manufacturingMaterialDiscount(state, category) : 0) + (category==="component"?Data.Ships.hullBonus(state,"materials"):0);
    const mrate = masteryPrecisionOf(state);
    return { base: base, rate: rate, mrate: mrate, first: materialCostAtBatch(base, rate, 0, mrate) };
  }
  function maxBatchesForCost(state, baseCost, rate, extraRate) {
    const base = baseCost && typeof baseCost === "object" ? baseCost : {};
    const ex = Math.max(0, Math.min(0.5, Number(extraRate) || 0));
    const Mg = ex ? _Mastery() : null;
    let max = Infinity;
    for (const key in base) {
      const amount = Math.max(0, Number(base[key]) || 0);
      if (!(amount > 0)) continue;
      const have = key.indexOf("art:") === 0
        ? artQty(state, key.slice(4))
        : Math.max(0, Number((state && state.res && state.res[key]) || 0));
      const pKey = Math.max(-.1, Math.min(0.5, (Number(rate) || 0) + (ex && Mg && Mg.isWhitelistMaterial && Mg.isWhitelistMaterial(key) ? ex : 0)));
      const discounted = (pKey && isMaterialCostKey(key));
      if (!discounted) { max = Math.min(max, Math.floor(have / amount)); continue; }
      const perBatch = amount * (1 - pKey);
      let lo = 0, hi = Math.max(1, Math.ceil(have / Math.max(perBatch, 1e-9)) + 2);
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (Math.round(perBatch * mid) <= have) lo = mid;
        else hi = mid - 1;
      }
      max = Math.min(max, lo);
    }
    return max === Infinity ? 0 : max;
  }
  // 批次付款快照：零损耗 / 超额资格 / 精密加工率（按付款时精通配置锁定；下一批重新取）
  function _isRecycleType(queueType, it) {
    return queueType === "smelt" || queueType === "manufacture" || queueType === "equip" || queueType === "booster";
  }
  function _isExtraType(queueType, it) {
    if (!it) return false;
    if (queueType === "smelt" || queueType === "booster") return true;
    if (queueType === "manufacture") return !!(it.out && Data.Resources && Data.Resources.COMPONENT && Data.Resources.COMPONENT[it.out]);
    if (queueType === "equip") {
      if (it.outType === "fuel" || it.outType === "ammoStack") return true;
      return !!(it.out && /^ammo_/.test(String(it.out)) && it.outType === "res");
    }
    return false;
  }
  function masterySnapBatch(state, queueType, it) {
    const M = _Mastery();
    if (!it) return;
    it.inPrecision = masteryPrecisionOf(state);
    it.paidRecycle = !!(M && M.recycleActive && M.recycleActive(state) && _isRecycleType(queueType, it));
    it.paidExtra = !!(M && M.extraActive && M.extraActive(state) && _isExtraType(queueType, it));
  }
  function fuelCostPlan(state, recipeId,slotId) {
    const r = ((Data.Recipes && Data.Recipes.FUEL) || []).find(x => x.id === recipeId);
    if (!r) return null;
    const base = (Booster && Booster.discountedCost) ? Booster.discountedCost(state, r.in || {}, "equip") : (r.in || {});
    return materialCostPlan(state, base, "fuel",slotId);
  }
  function ammoCostPlan(state, recipeId,slotId) {
    const r = ((Data.Recipes && Data.Recipes.AMMO) || []).find(x => x.id === recipeId);
    if (!r) return null;
    const base0 = (Booster && Booster.discountedCost) ? Booster.discountedCost(state, r.in || {}, "equip") : (r.in || {});
    const I = _Invention();
    const base = I ? I.applyMeReduction(base0, I.meReductionForRecipe(state, "manufacture", recipeId)) : base0;
    return materialCostPlan(state, base, "ammo",slotId);
  }
  function componentCostPlan(state, recipeId,slotId) {
    const r = ((Data.Recipes && Data.Recipes.COMPONENT) || []).find(x => x.id === recipeId);
    if (!r) return null;
    const base0 = (Booster && Booster.discountedCost) ? Booster.discountedCost(state, r.in || {}, "ship") : (r.in || {});
    const I = _Invention();
    const base1 = I ? I.applyMeReduction(base0, I.meReductionForRecipe(state, "manufacture", recipeId)) : base0;
    if (isTitanRecipe("manufacture", recipeId)) {
      const base = titanMaterialCost(state, base1);
      return operatorPlan(state,base,"manufacture",slotId);
    }
    return materialCostPlan(state, base1, "component",slotId);
  }
  function boosterCostPlan(state, recipeId,slotId) {
    const base = (Booster && Booster.craftCost) ? Booster.craftCost(state, recipeId) : null;
    return base ? materialCostPlan(state, base, "booster",slotId) : null;
  }

  const MAX_BATCHES = 2000; // 单次 settle 安全上限，防离线巨量迭代冻结

  function canAfford(res, cost) {
    for (const k in cost) if ((res[k] || 0) < cost[k]) return false;
    return true;
  }
  function spend(res, cost) { for (const k in cost) res[k] = Math.max(0, (res[k] || 0) - cost[k]); }
  function gain(res, out, qty) { res[out] = (res[out] || 0) + qty; }

  // ---- 考古文物充作制造成本（2026-11-27 接线校准基体）----
  // 1 代把校准基体注册进 ResourceRegistry 的 "calibration:" 命名空间，与矿物同表，
  // 所以改装件 cost 里可以直接写 `calibration:art_i_calib`（data/equipment.js:223-228 的
  // RIG_TIER_META.calib / calibQty），造一件 rig 就是「矿物 + 校准基体」。
  // 本作文物真值在 state.archaeology.artifacts（**不镜像 state.res**，见 data/resources.js:222），
  // 两套存储不互通 → 这里按键前缀 `art:` 显式桥接，且只对走本函数的制造路径生效，
  // 不改 canAfford/spend 的通用语义（其余队列仍纯 state.res，避免波及全部产线）。
  function artKeyOf(k) { return (typeof k === "string" && k.indexOf("art:") === 0) ? k.slice(4) : null; }
  function artQty(state, id) {
    const A = state && state.archaeology;
    return Math.max(0, Math.floor(Number(A && A.artifacts && A.artifacts[id]) || 0));
  }
  function splitArtCost(cost) {
    const resCost = {}, artCost = {};
    for (const k in (cost || {})) {
      const id = artKeyOf(k);
      if (id) artCost[id] = (artCost[id] || 0) + cost[k];
      else resCost[k] = cost[k];
    }
    return { resCost: resCost, artCost: artCost };
  }
  // UI 用：一次判定「state.res + 考古文物」是否都够（不做扣减）
  function canAffordWithArt(state, cost) {
    const sp = splitArtCost(cost);
    if (!canAfford(state.res, sp.resCost)) return false;
    for (const id in sp.artCost) if (artQty(state, id) < sp.artCost[id]) return false;
    return true;
  }
  function spendWithArt(state, cost) {
    const sp = splitArtCost(cost);
    spend(state.res, sp.resCost);
    const A = state.archaeology;
    if (A && A.artifacts) {
      for (const id in sp.artCost) {
        A.artifacts[id] = Math.max(0, (artQty(state, id)) - sp.artCost[id]);
        if (A.artifacts[id] <= 0) delete A.artifacts[id];
      }
    }
  }
  function canConsumeInputEquipment(state, input) {
    if (!input || !input.itemId) return true;
    return (Number((state.equipment || {})[input.itemId]) || 0) >= Math.max(1, Math.floor(Number(input.quantity) || 1));
  }
  function consumeInputEquipment(state, input) {
    if (!input || !input.itemId) return;
    const need = Math.max(1, Math.floor(Number(input.quantity) || 1));
    state.equipment[input.itemId] = (state.equipment[input.itemId] || 0) - need;
    if (state.equipment[input.itemId] <= 0) delete state.equipment[input.itemId];
  }
  // 队列槽位唯一出口（2026-12-06）：走 Base.queueCap（含已装同类舱段的 +1 加成）。
  // Node 探针里 Base 可能为 null（load-time 捕获），故惰性取；取不到回退到 bodyLevelPlan 保底。
  function _baseEngine() {
    if (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Base)
      return window.NSK.Engine.Base;
    if (Base) return Base;
    if (typeof require === "function") {
      try { return require("./base.js"); } catch (e) { return null; }
    }
    return null;
  }
  function _queueCap(state, queueType, fallbackPlan) {
    const B = _baseEngine();
    if (B && typeof B.queueCap === "function") return B.queueCap(state, queueType);
    return fallbackPlan[queueType] || 0;
  }

  const dockKeys = ["manufacture","build","module","enhance","equipEnhance"];
  function family(key) { return dockKeys.includes(key) ? "manufacture" : key; }
  function units(state, type) {
    const m = state.base.modules;
    return (m?.installed || []).filter(e => m.owned.some(x => x.id === e.moduleId && x.type === type));
  }
  // 旧存档的顺序任务归首座，已并行的精炼任务按安装顺序分配。移动后跟随实例。
  function lines(state, key) {
    const q = state.base.industry[key+"Queue"] || [];
    const list = units(state, family(key));
    let active = 0;
    for (const it of q) {
      if (!it.unitId && list.length) {
        const i = it.smeltActive ? active++ : 0;
        it.unitId = (list[i] || list[0]).moduleId;
      }
    }
    return list;
  }
  // 只在读档及成功改变布局时重算。按原始配方计时，不在旧折扣上继续乘。
  function layoutRecipeSeconds(key, it) {
    const recipes = Data.Recipes;
    const find = list => list?.find(r => r.id === it.recipeId)?.dur;
    if (it.outType === "componentRecovery") return recipes.COMPONENT.find(r => r.out === it.out)?.dur / 2;
    if (it.outType === "study") {
      const inv = _Invention(), bp = inv?.blueprintByKey(it.studyKey);
      return bp && inv.cycleSecondsOf(bp);
    }
    switch (key) {
      case "smelt": return find(recipes.SMELT);
      case "manufacture": return find(recipes.COMPONENT);
      case "invent": return find(recipes.INVENT);
      case "booster": return globalThis.window?.NSK?.Engine?.Booster?.getRecipe(it.recipeId)?.time;
      case "equip":
        if (it.outType === "probe") return _AC()?.probeById(it.out)?.craft?.time;
        return find(recipes.AMMO) || find(recipes.FUEL) || Data.Equipment?.byId(it.out)?.time;
      case "build": return Data.Ships.shipById(it.shipId)?.buildTime;
      case "module": return Data.Ships.moduleBuildTime(it.moduleType);
      case "enhance": case "equipEnhance": return 30;
    }
  }

  // 每座舱段、每条队列只有队首在计时。移动组合里的其他舱段也会影响该产线。
  function eachProductionLine(state, visit) {
    const ind = state?.base?.industry;
    if (!ind || !state.base.modules?.installed) return;
    for (const key of ["smelt","equip","booster","invent",...dockKeys]) {
      const q = ind[key + "Queue"];
      if (!Array.isArray(q) || !q.length) continue;
      const type = family(key);
      for (const unit of lines(state,key)) {
        const jobs = q.filter(it => it.unitId === unit.moduleId);
        if (jobs.length) visit(key,type,unit.slotId,jobs);
      }
    }
  }

  function shipBuildMultiplier(state, slotId) {
    const mult = Base?.queueDurationMultiplier?.(state, "manufacture", slotId) ?? 1;
    return mult / (1 + Data.Ships.hullBonus(state, "build"));
  }

  function repriceLayout(state, now, previous) {
    eachProductionLine(state, (key,type,slot,jobs) => {
      const head = jobs[0];
      const prior = previous?.get(head);
      const oldSeconds = prior?.seconds ?? head.pausedBatchSeconds ?? liveDurOf(state,key,head,now,slot);
      const mult = key === "build" ? shipBuildMultiplier(state, slot) : Base.queueDurationMultiplier(state,type,slot);
      for (const it of jobs) {
        const raw = layoutRecipeSeconds(key,it);
        if (raw > 0 && Number.isFinite(raw)) it.dur = raw * mult;
      }
      const seconds = liveDurOf(state,key,head,now,slot);
      const anchor = head.pausedAt ?? now;
      if (seconds > 0 && oldSeconds > 0 && seconds !== oldSeconds && anchor > head.startedAt) {
        head.startedAt = anchor - (anchor - head.startedAt) * seconds / oldSeconds;
      }
      delete head.pausedBatchSeconds;
      if (previous) {
        previous.delete(head);
        for (const it of jobs) {
          if (it.pausedAt == null) continue;
          it.startedAt += Math.max(0,now-it.pausedAt);
          delete it.pausedAt;
        }
      }
    });
    // 拆下的产线冻结，重装后按原进度恢复；等待项不提前生产。
    if (previous) for (const [head,line] of previous) {
      head.pausedBatchSeconds = line.seconds;
      for (const it of line.jobs) it.pausedAt ??= now;
    }
  }

  function changeProductionLayout(state, change) {
    const now = gameNow(state), previous = new Map();
    eachProductionLine(state, (key,type,slot,jobs) => {
      previous.set(jobs[0], {jobs, seconds:liveDurOf(state,key,jobs[0],now,slot)});
    });
    const result = change();
    if (result?.ok) repriceLayout(state,now,previous);
    return result;
  }

  function unitStats(state, type, slotId) {
    const keys = type === "manufacture" ? dockKeys : [type];
    const list = units(state,type);
    for (const k of keys) lines(state,k);
    const plan = Data.Ships.bodyLevelPlan(state.base.bodyLevel);
    const total = _queueCap(state,type,plan) - Math.max(0,list.length-1);
    const choices = list.map(e => {
      const used = keys.reduce((n,k) => n + (state.base.industry[k+"Queue"] || []).filter(it=>it.unitId===e.moduleId).length,0);
      const ME = globalThis.window?.NSK?.Engine?.ModuleEvolution;
      const bonus = ME?.genericQueueBonus;
      const cap = bonus ? total - bonus(state,type) + bonus(Base.unitEffects(state,e.slotId),type) : total;
      return {id:e.moduleId,slotId:e.slotId,used,total:cap};
    });
    if (slotId) return choices.find(x=>x.slotId===slotId) || {used:0,total:0};
    return choices.sort((a,b)=>Number(a.used>=a.total)-Number(b.used>=b.total)||a.used-b.used)[0] || {used:0,total:0};
  }
  // 队列按生产线和舱段实例分别施工。排队时已有 startedAt，不能据此判断是否开工。
  function cancelQuote(state,key,index,slotId) {
    if (![...dockKeys,"smelt","equip","invent","booster"].includes(key) || !Number.isInteger(index)) return null;
    const q=state.base.industry[key+"Queue"], it=q?.[index];
    if (!it) return null;
    const list=lines(state,key);
    if (slotId && !list.some(e=>e.slotId===slotId && e.moduleId===it.unitId)) return null;
    const active=q.find(x=>x.unitId===it.unitId)===it;
    const started=active || !!it.wasStarted || it.done>0;
    const missing=!started && !it.in && it.outType!=="componentRecovery";
    const refund={};
    if (!started && !missing && it.outType!=="componentRecovery") {
      // 仅退预付的当前一批，不按 repeat 乘算，也不按当前折扣重新报价。
      for (const [k,n] of Object.entries(it.in)) if (Number.isFinite(n) && n>0) refund[k]=n;
    }
    const input=!started && !missing && it.inEquip?.itemId ? it.inEquip : null;
    return {active,started,missing,refund,input};
  }
  function cancelJob(state,key,index,now,slotId) {
    const info=cancelQuote(state,key,index,slotId);
    if (!info) return false;
    const q=state.base.industry[key+"Queue"], it=q[index];
    q.splice(index,1);
    for (const [k,n] of Object.entries(info.refund)) {
      const art=artKeyOf(k);
      if (art) {
        state.archaeology ||= {};
        gain(state.archaeology.artifacts ||= {},art,n);
      } else if (key==="module" && k==="fuel") {
        Base.setFuel(state,(state.base.fuel ?? state.res.fuel ?? 0)+n);
      } else gain(state.res,k,n);
    }
    if (info.input?.instance) {
      const {uid,instance} = info.input;
      _EI().ensure(state);
      if (!state.equipInstances[uid]) state.equipInstances[uid] = instance;
      else _EI().create(state, instance.itemId, instance.affixes, instance.level);
    } else if (info.input) gain(state.equipment,info.input.itemId,Math.max(1,Math.floor(Number(info.input.quantity)||1)));
    if (key==="smelt") markSmelt(q);
    const next=info.active && q.find(x=>x.unitId===it.unitId);
    if (next) { next.startedAt=now; delete next.boostMarkAt; }
    state._dirty=true;
    return true;
  }
  function cancelSmelt(state,index,now) { return cancelJob(state,"smelt",index,now); }

  // ★ 2026-12-24 队列调序：在同一槽位（unitId）的局部队列内交换相邻两项，
  //   允许把正在生产的队首往后挪。已完成批次（done）保留，当前未完成批次从头计时；
  //   材料在入队时已预付并跟队列项走，调序不扣也不退。
  function moveJob(state, key, fromIndex, toIndex, now, slotId) {
    const q = state.base.industry[key + "Queue"];
    if (!q || !q[fromIndex] || !q[toIndex]) return false;
    const it = q[fromIndex], other = q[toIndex];
    if (it.unitId !== other.unitId) return false;   // 不跨槽位交换
    if (slotId) {
      const list = lines(state, key);
      if (!list.some(e => e.slotId === slotId && e.moduleId === it.unitId)) return false;
    }
    const prior=q.find(x=>x.unitId===it.unitId);
    q[fromIndex] = other;
    q[toIndex] = it;
    // 新队首从现在起表；runLines 的 qi>0 分支也会在结算时接力，这里让 UI 立即反映
    const local = q.filter(x => x.unitId === it.unitId);
    if (local[0] !== prior) {
      prior.wasStarted = true;
      if (prior.outType === "componentRecovery") {
        delete prior.recoveryCheckedAt;
        delete prior.pausedAt;
      }
      local[0].startedAt = now;
      delete local[0].boostMarkAt;
    }
    if (key === "smelt") markSmelt(q);
    return true;
  }
  function runLines(state,key,now,run,onWork) {
    const q=state.base.industry[key+"Queue"];
    if (!q?.length) return [];
    const list=lines(state,key), log=[], removed=new Set();
    for (const e of list) {
      const local=q.filter(it=>it.unitId===e.moduleId);
      if (!local.length) continue;
      const before=local.slice();
      for (const it of local) {
        if (it.pausedAt != null) {
          it.startedAt+=Math.max(0,now-it.pausedAt);
          if (it.outType === "componentRecovery") it.recoveryCheckedAt = now;
          delete it.pausedAt;
        }
      }
      // local 是本次结算临时队列。只向实际驻舱人报告作业区间，不写入存档。
      const worker = onWork && Base.stationedAt(state,e.slotId);
      if (worker && worker.assignment.slotType === family(key)) {
        local.reportWork = (start,end) => onWork(worker,start,end);
      }
      log.push(...run(local,e.slotId));
      for (const it of before) if (!local.includes(it)) removed.add(it);
    }
    for (const it of q) if (!list.some(e=>e.moduleId===it.unitId)) it.pausedAt ??= now;
    if (removed.size) q.splice(0,q.length,...q.filter(it=>!removed.has(it)));
    if (key==="smelt") markSmelt(q);
    return log;
  }
  function markSmelt(q) {
    const seen=new Set();
    for (const it of q) { it.smeltActive=!seen.has(it.unitId); seen.add(it.unitId); }
  }

  // 总装船坞（manufacture）槽位由「部件制造队列」+「造船队列」+「强化队列」+「舱段建造队列」共享
  function manufactureUsed(state) {
    const ind = state.base.industry;
    return (ind.manufactureQueue || []).length + (ind.buildQueue || []).length
      + (ind.enhanceQueue || []).length + (ind.moduleQueue || []).length
      + (ind.equipEnhanceQueue || []).length;
  }

  // 入队：检查槽位 + 原料，扣原料，写队列项
  function enqueue(state, queueType, recipeId, repeat, slotId) {
    const unit = unitStats(state, queueType, slotId);
    const Ship = Data.Ships;
    // —— 增强剂制造队列（反应实验室）：配方来自 1 代 BOOSTER_RECIPES，瓶身入库 state.res ——
    if (queueType === "booster") {
      // ★ 2026-12-13：槽位改走 _queueCap（原为 plan.booster 硬取值）。
      //   原来只有这条产线不吃「已装同类舱段 +1」，与 smelt/manufacture/equip 不一致，
      //   且 B 组排队奇珍（cosmic_spice）的 +2 会读不到 —— 两条都必须走同一出口。
      const plan = Ship.bodyLevelPlan(state.base.bodyLevel);
      if (unit.used >= unit.total)
        return { ok: false, err: "反应实验室槽位已满（需加装反应实验室舱段）" };
      const B = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Booster : null;
      if (!B) return { ok: false, err: "增强剂系统未就绪" };
      const cc = B.canCraft(state, recipeId);
      if (!cc.ok) return cc;
      const r = cc.recipe;
      const planCost = boosterCostPlan(state, recipeId,unit.slotId);
      const cost = planCost ? planCost.first : B.craftCost(state, recipeId); // 含蓝图 ME 与强化剂材料精算
      repeat = repeat || 1;
      if (!canAfford(state.res, cost)) return { ok: false, err: "原料不足" };
      spend(state.res, cost);
      const durationMult = Base && Base.queueDurationMultiplier ? Base.queueDurationMultiplier(state, "booster", unit.slotId) : 1;
      const queueItem = {
        recipeId: recipeId, dur: r.time * durationMult, out: r.itemId, qty: 1, outType: "res",
        in: cost, startedAt: gameNow(state), repeat: repeat, done: 0,
      };
      if (planCost) { queueItem.inBase = planCost.base; queueItem.inMaterialDiscount = planCost.rate; }
      masterySnapBatch(state, "booster", queueItem);
      queueItem.unitId = unit.id;
      state.base.industry.boosterQueue.push(queueItem);
      return { ok: true };
    }
    const plan = Ship.bodyLevelPlan(state.base.bodyLevel);

    // manufacture 槽位由「部件制造队列」与「造船队列」共享（同为总装船坞）
    if (unit.used >= unit.total) return { ok: false, err: "生产线槽位已满（需加装对应舱段）" };

    const tbl = queueType === "smelt" ? Data.Recipes.SMELT
      : queueType === "manufacture" ? Data.Recipes.COMPONENT
      : Data.Recipes.INVENT;
    const r = tbl.find(x => x.id === recipeId);
    if (!r) return { ok: false, err: "配方不存在" };
    // ④ 泰坦子系统：配方级科技门禁（requiresTech）。未达等级拒绝入队。
    if (r.requiresTech != null && techLevelOf(state, r.requiresTech) < 1)
      return { ok: false, err: "需先完成科技「" + techNameOf(r.requiresTech) + "」" };
    // 精炼门禁（复用 1 代精炼等级语义，落到本作 bodyLevel 轴）：bodyLevelReq 未满足拒绝入队
    if (r.bodyLevelReq != null && state.base.bodyLevel < r.bodyLevelReq)
      return { ok: false, err: "舰基等级不足，无法精炼该矿材" };
    const q = state.base.industry[queueType + "Queue"];

    // 总装整船走 manufacture 但引用 ships（此处仅部件/矿材/图纸）
    repeat = repeat || 1;
    // 精密配给剂材料折扣：仅总装部件(manufacture)享受舰船材料折扣（与 1 代 getShipBuildingQuote kind:"component" 同口径）；
    // 精炼/发明输入不受影响。折扣在入队时锁定到 it.in（与 1 代「报价即扣料」一致）。
    let inCost, inBase = null, materialDiscount = 0;
    if (queueType === "manufacture") {
      const plan = componentCostPlan(state, recipeId,unit.slotId);
      inCost = plan ? plan.first : (r.in || {});
      if (plan && plan.rate !== 0) { inBase = plan.base; materialDiscount = plan.rate; }
    } else {
      // 精炼只额外套泰坦材料精算；常规冶炼不属于这四类投料专精。
      inCost = (queueType === "smelt" && isTitanRecipe(queueType, recipeId))
        ? titanMaterialCost(state, r.in || {}) : (r.in || {});
      if(queueType==="smelt"){
        const plan=operatorPlan(state,inCost,queueType,unit.slotId);
        inCost=plan.first; inBase=plan.base; materialDiscount=plan.rate;
      }
    }
    if (!canAfford(state.res, inCost)) return { ok: false, err: "原料不足" };
    spend(state.res, inCost);
    const durationMult = Base && Base.queueDurationMultiplier ? Base.queueDurationMultiplier(state, queueType, unit.slotId) : 1;
    const queueItem = {
      recipeId: recipeId, dur: r.dur * durationMult, out: r.out, qty: r.qty,
      // T2 弹药走实例栈（2026-11-28）：配方带 tier 时不再写 res 计数镜像。
      outType: r.tier ? "ammoStack" : "res", tier: r.tier || null, weapon: r.weapon || null,
      in: inCost,
      startedAt: gameNow(state), repeat: repeat, done: 0,
    };
    if (inBase != null) {
      queueItem.inBase = inBase;
      queueItem.inMaterialDiscount = materialDiscount;
    }
    if (queueType === "smelt") queueItem.smeltActive = unit.used === 0;
    masterySnapBatch(state, queueType, queueItem);
    queueItem.unitId = unit.id;
    q.push(queueItem);
    return { ok: true };
  }

  // 燃料制造（2026-11-27 迁回制造车间）：1 代燃料属「装备工程」面板的 fuel 分类
  //   （ammunition.js `AMMO_ENG_RECIPES` category:"fuel" + `EQUIPMENT_ENGINEERING_CATEGORIES` {id:"fuel",name:"燃料"}），
  //   与装备 / 弹药 / 探针同面板同队列 → 本作对应制造车间（equipQueue / plan.equip）。
  //   ⚠️ 11-26 曾错挂总装船坞（manufactureQueue / plan.manufacture），已迁回；旧档队列项由 store.normalize 平移。
  //   成本套装备槽精密配给剂折扣，对回 1 代 getEquipEngBuildingQuote（装备工程全配方统一报价，燃料不用蓝图故无 ME）。
  function enqueueFuel(state, recipeId, repeat, slotId) {
    const unit = unitStats(state, "equip", slotId);
    const r = ((Data.Recipes && Data.Recipes.FUEL) || []).find(x => x.id === recipeId);
    if (!r) return { ok: false, err: "配方不存在" };
    // 等级门禁（2026-11-27 补）：1 代 ammunition.js fuel_t1/t2/t3 的 level = 1/20/55，
    // 本作沿用装备同一映射 equipGateLevel ⇒ 核心 Lv1 / Lv1 / Lv3。顺序同 buildEquipment：等级在槽位之前。
    const gate = equipGateLevel(r.level || 1);
    if (state.base.bodyLevel < gate) return { ok: false, err: "核心等级不足（需 Lv." + (gate + 1) + "）" };
    const eqQueue = state.base.industry.equipQueue || (state.base.industry.equipQueue = []);
    if (unit.used >= unit.total)
      return { ok: false, err: "制造车间槽位已满（需加装制造车间舱段）" };
    const plan = fuelCostPlan(state, recipeId,unit.slotId);
    const inCost = plan ? plan.first : (r.in || {});
    if (!r.in || !canAfford(state.res, inCost)) return { ok: false, err: "原料不足" };
    spend(state.res, inCost);   // 入队即扣第 1 批（与既有队列同口径）
    const durationMult = Base && Base.queueDurationMultiplier ? Base.queueDurationMultiplier(state, "equip", unit.slotId) : 1;
    const queueItem = {
      recipeId: recipeId, dur: r.dur * durationMult, out: "fuel", qty: r.qty, outType: "fuel",
      in: inCost, startedAt: gameNow(state), repeat: repeat || 1, done: 0,
    };
    if (plan) { queueItem.inBase = plan.base; queueItem.inMaterialDiscount = plan.rate; }
    masterySnapBatch(state, "equip", queueItem);
    queueItem.unitId = unit.id;
    eqQueue.push(queueItem);
    return { ok: true };
  }

  // 弹药制造（2026-12-06 迁回制造车间）：1 代弹药属「装备工程」产线 ——
  //   ammunition.js `AMMO_ENG_RECIPES` category:"ammunition"，技能统一映射 equipmentEngineering
  //   （actions.js:1328），与装备 / 燃料 / 探针同面板同队列。本作即制造车间（equipQueue / plan.equip）。
  //   此前错挂总装船坞（manufactureQueue），与燃料 11-26 的错误同型，一并迁回。
  //   产出分流：T1 → state.res 计数；T2 → 实例栈 state.ammo（由 applyQueue 的 ammoStack 分支写入）。
  //   ME（蓝图材料效率）只对 T1 三条生效（invention.keyForRecipe 按 mk_ammo_ 前缀识别），
  //   故这里沿用 "manufacture" 作 queueType 传给 ME 查询，保持旧存档的蓝图进度键不变。
  function enqueueAmmo(state, recipeId, repeat, slotId) {
    const unit = unitStats(state, "equip", slotId);
    const r = ((Data.Recipes && Data.Recipes.AMMO) || []).find(x => x.id === recipeId);
    if (!r) return { ok: false, err: "配方不存在" };
    // 等级门禁：1 代 AMMO_ENG_RECIPES 的 level 全为 1（T2 亦同）⇒ equipGateLevel(1) = 核心 Lv1。
    const gate = equipGateLevel(r.level || 1);
    if (state.base.bodyLevel < gate) return { ok: false, err: "核心等级不足（需 Lv." + (gate + 1) + "）" };
    const eqQueue = state.base.industry.equipQueue || (state.base.industry.equipQueue = []);
    if (unit.used >= unit.total)
      return { ok: false, err: "制造车间槽位已满（需加装制造车间舱段）" };
    // 报价顺序：配给剂折扣 → 蓝图 ME → 弹药材料精算。
    const plan = ammoCostPlan(state, recipeId,unit.slotId);
    const inCost = plan ? plan.first : (r.in || {});
    if (!r.in || !canAfford(state.res, inCost)) return { ok: false, err: "原料不足" };
    spend(state.res, inCost);   // 入队即扣第 1 批（与既有队列同口径）
    const durationMult = Base && Base.queueDurationMultiplier ? Base.queueDurationMultiplier(state, "equip", unit.slotId) : 1;
    const queueItem = {
      recipeId: recipeId, dur: r.dur * durationMult, out: r.out, qty: r.qty,
      outType: r.tier ? "ammoStack" : "res", tier: r.tier || null, weapon: r.weapon || null,
      in: inCost, startedAt: gameNow(state), repeat: repeat || 1, done: 0,
    };
    if (plan) { queueItem.inBase = plan.base; queueItem.inMaterialDiscount = plan.rate; }
    masterySnapBatch(state, "equip", queueItem);
    queueItem.unitId = unit.id;
    eqQueue.push(queueItem);
    return { ok: true };
  }

  // ---- 蓝图效率研究（ME / TE）入队：复用 inventQueue 通用批量队列 ----
  // 队列项 outType:"study"；扣费口径与 1 代等价（每循环 2000×tier 星币 + tier 个解析矩阵），
  // 差异仅在**扣费时机**：1 代每完成 1 循环才扣，本作通用队列入队扣第 1 批、之后每批续扣。
  // 设计稿已接受（改通用队列会影响其余 5 条产线，风险远大于收益）。
  // 2026-11-29：接发明树「支柱③ 蓝图效率」——入队费用走 cycleCostFor（含减免扩容 +
  //   矩阵循环免耗掷骰），耗时基线仍烘 static cycleSecondsOf，实验室速度在 effDur 里
  //   运行时叠（这样研究途中点完「研究加速」立刻变快，与 1 代 cycleSeconds 同语义）。
  function enqueueStudy(state, key, dir, repeat, slotId) {
    const unit = unitStats(state, "invent", slotId);
    const I = _Invention();
    if (!I) return { ok: false, err: "蓝图研究系统未就绪" };
    const bp = I.blueprintByKey(key);
    if (!bp) return { ok: false, err: "蓝图不存在" };
    if (!I.isUnlocked(state, bp)) return { ok: false, err: "科研 Lv" + bp.gate + " 解锁" };
    const plan = Data.Ships.bodyLevelPlan(state.base.bodyLevel);
    const q = state.base.industry.inventQueue || (state.base.industry.inventQueue = []);
    if (unit.used >= unit.total) return { ok: false, err: "科研舱槽位已满（需升级舰基）" };
    const d = dir === "te" ? "te" : "me";
    const startedAt = gameNow(state);
    // 第 1 批按「该图纸的第 0 循环」掷免耗；后续批由 processQueue 按已完成循环数重掷。
    // ⚠️ 种子是循环序号不是时刻：否则在线逐帧 / 离线跳帧的批边界不同 → 免耗次数分叉。
    const cost = I.cycleCostFor(state, bp, I.rollFreeMatrix(state, I.cycleIndexOf(state, key), key));
    repeat = repeat || 1;
    if (!canAfford(state.res, cost)) return { ok: false, err: "星币或解析矩阵不足" };
    spend(state.res, cost);   // 入队即扣第 1 循环；后续续批由 processQueue 的既有逻辑扣
    const durationMult = Base && Base.queueDurationMultiplier ? Base.queueDurationMultiplier(state, "invent", unit.slotId) : 1;
    q.push({ unitId: unit.id,
      recipeId: "study:" + key + ":" + d,
      studyKey: key, studyDir: d,
      dur: I.cycleSecondsOf(bp) * durationMult,
      out: "study", qty: 0, outType: "study",
      in: cost, startedAt: startedAt, repeat: repeat, done: 0,
    });
    return { ok: true };
  }

  // 精炼停摆的时间窗扣减（2026-12-03，事件「炉温失控 / 炉渣堆积」选停炉检修后 N 分钟不产出）。
  // ⚠️ 不能靠放大 effDur 来减速：elapsed 恒按 (now - startedAt) 全量计，减速一结束就把欠的批次
  //   一次性补回来（净产出为 0，只是延迟）。也不能在 elapsed 里「减 lost」——lost 按 startedAt 算，
  //   批次一推进 startedAt 前移，重叠数同步变小，惩罚会被批次推进吃掉（实测 900s 停摆只损失 0）。
  // 唯一正确做法：**把重叠窗口直接剪进 startedAt**（作业时钟整体后移），这样：
  //   · 停摆中 elapsed 恒为 0（进度冻结，UI 读 startedAt 也自动停住）；
  //   · 停摆结束后 startedAt 已越过窗口末端，不再重叠，天然幂等（反复结算不会重复扣）。
  // 返回本次剪掉的秒数（UI 也可用 penaltySecOf 读同一个数做进度补偿）。
  function penaltySecOf(state, queueType, it, nowMs) {
    if (queueType !== "smelt" || !state || !it) return 0;
    const list = state.debuffs;
    if (!Array.isArray(list) || !list.length) return 0;
    const B = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Base)
      ? window.NSK.Engine.Base : Base;
    const w = (B && B.stationWorker) ? B.stationWorker(state, "smelt", units(state,"smelt").find(e=>e.moduleId===it.unitId)?.slotId) : null;
    if (!w || !w.member) return 0;
    const now = nowMs == null ? gameNow(state) : nowMs;
    let lost = 0;
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      if (!d || d.kind !== "smeltSpeed" || d.memberId !== w.member.id) continue;
      const to = Number(d.until) || 0;
      const from = Number(d.from) || (to - 1800 * 1000);   // 老档缺 from 时按 30min 兜底
      if (!(to > from)) continue;
      const a = Math.max(from, it.startedAt), b = Math.min(to, now);
      if (b <= a) continue;
      const mult = Math.max(0, Math.min(3, typeof d.mult === "number" ? d.mult : 1));
      lost += (b - a) / 1000 * (1 - mult);
    }
    return lost;
  }
  // 把未结算的停摆窗口剪进 startedAt（每项每帧调一次，幂等）。
  function applyStallOf(state, queueType, it, nowMs) {
    // 先算超频再算停摆：超频首次游标要取「原始 startedAt」，停摆会把它后移。
    const boost = boostSecOf(state, queueType, it, nowMs);
    if (boost > 0) it.startedAt -= boost * 1000;
    const lost = penaltySecOf(state, queueType, it, nowMs);
    if (!(lost > 0)) return -boost;
    it.startedAt += lost * 1000;
    return lost - boost;
  }

  // 临时超频窗口（12-03「环舱段的私房菜」）：kind:"smeltBoost" 的 mult 是**效率倍率**，
  //   mult=1.5 ⇒ 精炼环效率 +50%，窗口内产出推进按 1.5 倍折算 = startedAt 前移 (mult-1)×时长。
  // ⚠️ 方向与停摆相反，**不能**照抄 penaltySecOf 那套「剪完让重叠自然消失」：
  //   停摆后移 startedAt ⇒ 重叠缩小 ⇒ 天然收敛；超频前移 startedAt ⇒ 重叠反而变大 ⇒
  //   每帧都会从窗口起点重算一遍 = 无限加速。所以这里给队列项一个**单调游标** boostMarkAt：
  //   每帧只结算「上次结算点 → 本次结算点」这一段，绝不回头。
  //   首次游标取 it.startedAt：作业在窗口开始之后才起步的，只享受起步之后那一段。
  //   游标跟着队列项（state.base.industry.smeltQueue[i]）持久化，下一批换新项时重新从新项起点算。
  function boostSecOf(state, queueType, it, nowMs) {
    if (queueType !== "smelt" || !state || !it) return 0;
    const list = state.debuffs;
    if (!Array.isArray(list) || !list.length) return 0;
    const B = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Base)
      ? window.NSK.Engine.Base : Base;
    const w = (B && B.stationWorker) ? B.stationWorker(state, "smelt", units(state,"smelt").find(e=>e.moduleId===it.unitId)?.slotId) : null;
    if (!w || !w.member) return 0;
    const now = nowMs == null ? gameNow(state) : nowMs;
    let gained = 0;
    let mark = Number(it.boostMarkAt) || Number(it.startedAt) || 0;
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      if (!d || d.kind !== "smeltBoost") continue;
      // 不按 memberId 过滤：这是「整条精炼环超频」，不是「某个人的作业状态」——
      // 换班/换人后只要还在窗口内就该继续生效（无人驻舱时上面已提前 return 0）。
      const to = Number(d.until) || 0;
      const from = Number(d.from) || 0;
      if (!(to > from)) continue;
      const mult = Math.max(0, Math.min(3, typeof d.mult === "number" ? d.mult : 1));
      if (!(mult > 1)) continue;                 // ≤1 是减速，归 penaltySecOf
      const a = Math.max(from, mark);
      const b = Math.min(to, now);
      if (b <= a) continue;
      gained += (b - a) / 1000 * (mult - 1);
      if (b > mark) mark = b;
    }
    if (gained > 0) it.boostMarkAt = mark;
    return gained;
  }

  // 增强剂速度乘区（按队列 + 队列项类型）：忠实 1 代 getBoosterEffectState 语义。
  // 总装队列里「装备制造」走装备工程加速，「部件/整船」走舰船工程加速；其余队列一一对应。
  function boosterSpeedFor(state, queueType, it) {
    const B = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Booster : null;
    if (!B || !B.getEffectState) return 1;
    const eff = B.getEffectState(state);
    const I = _Invention();
    if (queueType === "smelt") return eff.smeltSpeedMultiplier;
    if (queueType === "invent") return 1;   // 研究作业自身**不吃** TE（1 代同口径）
    if (queueType === "booster") {
      const r = eff.boosterSpeedMultiplier;
      const teR = I ? I.teReductionForRecipe(state, "booster", it && it.recipeId) : 0;
      return teR ? r / (1 - teR) : r;       // 1 代 manufacturing.js:182 原式，禁写 ×(1−teR)
    }
    // 制造车间（2026-11-03 独立队列）：吃「装备制造速度」增强剂
    if (queueType === "equip") return eff.equipmentSpeedMultiplier;
    if (queueType === "manufacture") {
      const isEquip = !!(it && it.recipeId && Data.Equipment && Data.Equipment.byId && Data.Equipment.byId(it.recipeId));
      const r = isEquip ? eff.equipmentSpeedMultiplier : eff.shipSpeedMultiplier;
      // 弹药 T1 三张蓝图有对应制造配方，TE 缩短其制造耗时
      const teR = I ? I.teReductionForRecipe(state, "manufacture", it && it.recipeId) : 0;
      return teR ? r / (1 - teR) : r;
    }
    return 1;
  }

  // ===== 运行时耗时乘区（2026-12-18）：结算与 UI 进度条共用同一份算式 =====
  // 背景：入队和布局变化时写入 it.dur 的只有布局乘区；电网棕化/增强剂/精通/科技/驻舱/欠薪/研究加速/
  //   植入体/泰坦工艺都是「运行时算」。UI 过去直接用 it.dur 算进度和剩余时间，被这些乘区拖慢时
  //   （断油×3.33 + 欠薪×2 + 无人驻舱×1.4 ≈ 9.3 倍）20s 就把进度条走满并定格在「剩余 ≈ 20s」，
  //   看起来像卡死。这里把 processQueue 的 effDur 原式整体提出，processQueue 与 liveDurOf 同调。
  // ⚠️ 断油不在这里：断油减速由 processWithFuel 后移 startedAt 实现（速度 = maintenance.speed），
  //   若这里再乘 1/drySpeed 会双重扣减；UI 同样读 startedAt，天然吃到断油的拖慢。
  // 只统计已配属舰船，出勤不影响基地加成。旧档兼容成员装配。
  function smeltEquipmentSpeed(state) {
    const engine = globalThis.window?.NSK?.Engine;
    if (!engine?.Archaeology?.fittedBonuses) return 0;
    let sum = 0;
    for (const m of state.members || []) {
      const ship = engine.Fleet?.fittedShip?.(state, m);
      const owner = ship?.fitted ? ship : m;
      if (owner.fitted) sum += engine.Archaeology.fittedBonuses(owner, state).smeltingSpeed || 0;
      if (sum >= 0.5) return 0.5;
    }
    return sum;
  }

  function durContext(state, queueType, now, powerMult, slotId) {
    const pm = (powerMult && powerMult > 0) ? powerMult : 1;
    const M = _Mastery();
    // 军团精通·工业速度：精炼/部件制造与装备/增强剂各自按对应节点换算为耗时除数（速度 +x% ⇒ 耗时 ÷(1+x)）
    const mgSpeedKind = queueType === "smelt" ? "smelt" : queueType === "manufacture" ? "manufacture"
      : queueType === "equip" ? "equip" : queueType === "booster" ? "booster" : null;
    const mgSpeed = (M && M.industrySpeedMult && mgSpeedKind) ? M.industrySpeedMult(state, mgSpeedKind) : 1;
    const mm = (mgSpeed > 0 ? 1 / mgSpeed : 1);
    const Tech = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Tech) ? window.NSK.Engine.Tech : null;
    const techManu = (Tech && Tech.manuSpeedFactor) ? Tech.manuSpeedFactor(state) : 1;       // 科技树·柔性产线（仅 manufacture 耗时）
    // 制造研究分队列：材料科学与循环工业作用于全部制造；三条 1 代专精只作用于各自产线。
    const allMfg = (Tech && Tech.allMfgMult) ? Tech.allMfgMult(state) : 1;
    const specificMfg = queueType === "booster"
      ? ((Tech && Tech.boosterMfgMult) ? Tech.boosterMfgMult(state) : 1)
      : queueType === "manufacture"
        ? ((Tech && Tech.shipCompMfgMult) ? Tech.shipCompMfgMult(state) : 1)
        : 1;
    const mfgQueues = { manufacture: 1, equip: 1, booster: 1, module: 1, probe: 1 };
    // 植入体（2026-11-29）：账号级一次性聚合，循环外取一次（22 条遍历，别放进逐批路径）。
    const ImpM = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Implants) ? window.NSK.Engine.Implants : null;
    const impB = ImpM ? ImpM.bonuses(state) : null;
    let smeltFit = 0;
    if (queueType === "smelt") {
      smeltFit = smeltEquipmentSpeed(state);
      // 宇宙奇珍·金属枝晶母核（2026-12-03）：全游戏唯一，持有即精炼环效率 +5%。
      //   放在 50% 封顶**之后**叠加——它是独立奇珍加成，不该被精炼泵/舰船加成封顶吃掉。
      //   读 state.res 真值（store.js 会按 Resources.ALL 补 0/清洗），无键时为 0、无任何回归。
      if ((Number(state.res && state.res.metal_crystal_core) || 0) > 0) smeltFit += 0.05;
      // 宇宙奇珍·恒星锻核（12-04）：事件链「不可能的配方」三阶段通关唯一产出，全游戏唯一。
      //   同样放在 50% 封顶之后独立叠加：smeltFit 进 effDur 的分母 /(1+smeltFit)，
      //   0.50 ⇒ 单批耗时 ÷1.5 ⇒ 单位时间产出 +50%，与批次大小无关（不是「每批 +1 件」，
      //   那种加法维度在本作不存在，且会随 qty 大小在 +100%~+0.2% 之间乱飘）。
      //   ⚠️ 键必须已在 Resources.ALL 登记，否则 store.js 读档会删掉它。
      if ((Number(state.res && state.res.stellar_forge_core) || 0) > 0) smeltFit += 0.50;
    }
    // 驻舱技能因子（2026-11-01）：**运行时算**。queueDurationMultiplier 在入队和换位时更新
    // 布局乘区，而驻舱的人随时会被撤走 —— 撤走就该立刻变慢，所以放这里。
    // 无人驻舱时 sf = 1.4（UNMANNED_PENALTY），不会被布局那一层的 clamp(0.65~1) 钳掉。
    const sf = (Base && Base.stationSpeedMult) ? Base.stationSpeedMult(state, queueType, slotId) : 1;
    // 发明树·研究加速（支柱③，2026-11-29）：实验室速度 ×(1+5%×级) ⇒ 单循环耗时 ÷ 该乘区。
    // 与驻舱技能同理**运行时算**：研究途中点完节点立刻变快（1 代 cycleSeconds 也是每 tick 重算）。
    // 只作用于发明队列的 study 项，别的产线一律 ×1。
    const _invMod = _Invention();
    const labFit = (it) => {
      if (queueType !== "invent" || !it || it.outType !== "study") return 1;
      const m = (_invMod && _invMod.labSpeedMult) ? _invMod.labSpeedMult(Base.unitEffects(state,slotId)) : 1;
      return 1 / (m > 0 ? m : 1);
    };
    // 植入体·舰船制造精通（1 代 shipMfgEff ×1.06）：舰船是单件产出，只能缩耗时 —— 效率越高耗时越短。
    const impShipFit = (impB && impB.shipMfgEff > 0) ? (1 / impB.shipMfgEff) : 1;
    // 脑突触加速（2026-11-30 广告系统）：1 代 selectors.js:786 冶炼效率 ×1.3，仅 smelt 队列。
    // 加速 = 耗时缩短 ⇒ 放分母。now 由 settle 传入，离线取结算时刻单点（与 1 代同口径）。
    const _adBuf = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.AdBuff : null;
    const adMult = (queueType === "smelt" && _adBuf) ? _adBuf.multiplier(state, now) : 1;
    // ★ 12-07 欠薪：工业效率减半 ⇒ 单批耗时 ×2（产出/成本等比，不产生小数件）。
    //   走耗时侧而非产出侧：原料已在入队/续批时扣除，改产出会白耗原料；耗时翻倍等价于「单位时间产出 ×0.5」。
    const _WgProd = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Wage : null;
    const wageTime = (_WgProd && Base.stationWorker(state, queueType, slotId) && _WgProd.teamOverdue(state)) ? (1 / _WgProd.OUTPUT_MULT_OVERDUE) : 1;
    const TitanTech = _Tech();
    const effDur = (it) => {
      const titanForge = queueType === "manufacture" && it && isTitanRecipe(queueType, it.recipeId)
        ? ((TitanTech && TitanTech.titanForgeTimeFactor) ? TitanTech.titanForgeTimeFactor(state) : 1) : 1;
      const mfgTech = mfgQueues[queueType] ? allMfg * specificMfg : 1;
      return (it.dur / (pm * boosterSpeedFor(state, queueType, it) * adMult) * mm / (1 + smeltFit) * sf * labFit(it) / (mfgTech > 0 ? mfgTech : 1) * ((queueType === "manufacture" || queueType === "equip") ? techManu : 1) * ((queueType === "manufacture" && it && it.outType === "ship") ? impShipFit : 1) * titanForge) * wageTime;
    }; // 棕化(pm<1)拉长；增强剂(逐队列项乘区)缩短；精通(mm<1)缩短；精炼泵缩短；驻舱技能缩短/无人拉长；研究加速缩短；材料科学与对应生产专精缩短；科技树·柔性产线缩短装备/部件制造；植入体·舰船制造精通缩短；泰坦制造工艺缩短；欠薪(×2)拉长
    return { effDur, impB, pm, mm, smeltFit, sf, impShipFit };
  }

  // 任意产线队列项的「当前真实单批耗时(秒)」：与各结算函数 effDur 逐项同源。
  //   processQueue 族（smelt / manufacture / equip / invent / booster）→ durContext
  //   build / module / enhance / equipEnhance → 照抄各自 process* 的 effDur 原式
  //   ⚠️ 不含断油（同 durContext 注释：断油由 startedAt 后移体现，UI 读 startedAt 已自动吃到）。
  function liveDurOf(state, queueType, it, nowMs, slotId) {
    if (!state || !it) return 0;
    const now = (typeof nowMs === "number" && isFinite(nowMs)) ? nowMs : gameNow(state);
    const pm = (Base && Base.powerMult) ? Base.powerMult(state) : 1;
    const ImpM = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Implants) ? window.NSK.Engine.Implants : null;
    const Tech = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Tech) ? window.NSK.Engine.Tech : null;
    const Bo = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Booster : null;
    const bmShip = (Bo && Bo.getEffectState) ? Bo.getEffectState(state).shipSpeedMultiplier : 1;
    if (queueType === "build") {
      // 与 processBuildQueue 的 effDur 同式
      const M = _Mastery();
      const _mgBSp = (M && M.industrySpeedMult) ? M.industrySpeedMult(state, "build") : 1;
      const mm = (_mgBSp > 0 ? 1 / _mgBSp : 1);
      const impShip = ImpM ? ImpM.bonuses(state).shipMfgEff : 1;
      const buildF = (Tech && Tech.buildSpeedFactor) ? Tech.buildSpeedFactor(state) : 1;
      const allMfg = (Tech && Tech.allMfgMult) ? Tech.allMfgMult(state) : 1;
      const shipAsm = (Tech && Tech.shipAsmMfgMult) ? Tech.shipAsmMfgMult(state) : 1;
      const titanForge = it.shipId === "titan" && Tech && Tech.titanForgeTimeFactor ? Tech.titanForgeTimeFactor(state) : 1;
      const op = operatorMods(state, "build", slotId);
      return it.dur / (1 + (op.build || 0) + (op.industry || 0) + (op.work || 0)) / (pm * bmShip * allMfg * shipAsm) * mm * buildF * titanForge / (impShip > 0 ? impShip : 1);
    }
    if (queueType === "module") {
      // 与 processModuleQueue 的 effDur 同式
      const M = _Mastery();
      const _mgSp = (M && M.industrySpeedMult) ? M.industrySpeedMult(state, "build") : 1;
      const mm = (_mgSp > 0 ? 1 / _mgSp : 1);
      const techManu = (Tech && Tech.manuSpeedFactor) ? Tech.manuSpeedFactor(state) : 1;
      const buildFm = (Tech && Tech.buildSpeedFactor) ? Tech.buildSpeedFactor(state) : 1;
      return it.dur / pm * mm * buildFm * techManu;
    }
    if (queueType === "enhance" || queueType === "equipEnhance") {
      // 与 processEnhanceQueue / processEquipEnhanceQueue 的 effDur 同式
      const buildF = (Tech && Tech.buildSpeedFactor) ? Tech.buildSpeedFactor(state) : 1;
      return it.dur / (pm * bmShip) * buildF;
    }
    return durContext(state, queueType, now, pm, slotId).effDur(it);
  }

  // 当前生效的「减速原因」清单（UI 在活跃队列行直示；与 liveDurOf / 各结算函数同源，只报真生效的）：
  //   fuel     断油：processWithFuel 按 maintenance.speed 后移起表点（全部 9 条队列）
  //   grid     电网棕化：Base.powerMult < 1（全部队列）
  //   unmanned 无人驻舱：仅 processQueue 族（build/module/enhance/equipEnhance 的 effDur 不含 sf）
  //   overdue  欠薪：仅 processQueue 族（其余队列的 effDur 未接 wageTime）
  // 返回 [{ key, mult }]，mult > 1 为耗时放大倍数。
  function slowdownsOf(state, queueType, slotId) {
    const out = [];
    if (!state) return out;
    const maint = (Base && Base.maintenance) ? Base.maintenance(state) : null;
    if (maint && maint.speed > 0 && maint.speed < 1) out.push({ key: "fuel", mult: 1 / maint.speed });
    const pm = (Base && Base.powerMult) ? Base.powerMult(state) : 1;
    if (pm > 0 && pm < 1) out.push({ key: "grid", mult: 1 / pm });
    const PQ = { smelt: 1, manufacture: 1, equip: 1, invent: 1, booster: 1 };
    if (PQ[queueType]) {
      if (Base && Base.stationWorker && !Base.stationWorker(state, queueType, slotId))
        out.push({ key: "unmanned", mult: (Base.UNMANNED_PENALTY || 1.4) });
      const Wg = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Wage : null;
      if (Wg && Base.stationWorker(state, queueType, slotId) && Wg.teamOverdue(state))
        out.push({ key: "overdue", mult: 1 / (Wg.OUTPUT_MULT_OVERDUE || 0.5) });
    }
    return out;
  }

  // 结算某队列（推进批次）。powerMult：电网棕化系数（§1.5 运行时降速，正常为 1）；
  //   boosterMult：增强剂整舱加速倍率（>=1，production 已在等效耗时中除以它）。返回产出日志 [{out, qty}]
  function processQueue(state, queueType, now, powerMult, previewItem, local, slotId, onWork) {
    if (previewItem) slotId = units(state,queueType).find(e=>e.moduleId===previewItem.unitId)?.slotId;
    if (!local && !previewItem) return runLines(state,queueType,now,(q,id)=>processQueue(state,queueType,now,powerMult,null,q,id),onWork);
    const pm = (powerMult && powerMult > 0) ? powerMult : 1;
    const Tech = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Tech) ? window.NSK.Engine.Tech : null;
    const operator=operatorMods(state,queueType,slotId);
    const smeltYieldMult = (Tech && Tech.smeltYieldMult) ? Tech.smeltYieldMult(state) : 1;   // 科技树·精炼工艺（仅 smelt 产出）
    // 2 级舱段「势力加成」：富矿精炼环产出倍率 + 研习型经验倍率（2026-12-12 起改读已装舱段的 tier/branch）。
    // 两者都只读已安装实例（库存里没装上的不生效），同类取最高、不连乘。
    const _ME = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
      ? window.NSK.Engine.ModuleEvolution : null;
    const meYield = (queueType === "smelt" && _ME && _ME.refineYieldMult) ? _ME.refineYieldMult(Base.unitEffects(state,slotId)) : 1;
    const meXp = (_ME && _ME.xpMultOfMember) ? _ME.xpMultOfMember : null;
    // 耗时运行时乘区（电网/增强剂/精通/科技/驻舱/欠薪/研究加速/植入体/泰坦工艺）整体来自 durContext，
    // 与 UI 进度条的 liveDurOf / slowdownsOf 同一份算式；impB 也从那里取，避免重复遍历植入体。
    const _dc = durContext(state, queueType, now, powerMult, slotId);
    const impB = _dc.impB;
    const effDur = _dc.effDur;
    if (previewItem) return effDur(previewItem);
    // 双倍产出（精炼环、制造车间燃料/弹药/探针、增强剂）：逐批确定性掷骰，保证在线/离线一致。
    const eff = (Booster && Booster.getEffectState) ? Booster.getEffectState(state) : null;
    // 植入体双生（冶炼 3% / 增强剂 3% 概率产出×2）：与增强剂同池相加，再统一掷一次骰。
    const impDbl = impB ? (queueType === "smelt" ? (impB.doubleChance.smelt || 0)
      : queueType === "booster" ? (impB.doubleChance.booster || 0) : 0) : 0;
    const techBoosterDbl = queueType === "booster" && Tech && Tech.boosterDoubleChance
      ? Tech.boosterDoubleChance(state) : 0;
    const ammoRecipeIds = queueType === "equip"
      ? new Set((((Data.Recipes && Data.Recipes.AMMO) || []).map(r => r && r.id).filter(Boolean))) : null;
    const equipDoubleCategoryOf = (it) => {
      if (!it) return null;
      if (it.outType === "fuel") return "fuel";
      if (it.outType === "probe") return "probe";
      if (it.outType === "ammoStack" || (ammoRecipeIds && ammoRecipeIds.has(it.recipeId))) return "ammo";
      return null;
    };
    const doubleChanceFor = (it) => {
      if (queueType === "smelt") {
        // 2026-12-14 v6：循环精炼环（smelt2_double）+8pp，与增强剂/植入体同池相加后统一封 1.0
        const meDouble = (_ME && _ME.refineDoubleChance) ? _ME.refineDoubleChance(Base.unitEffects(state,slotId)) : 0;
        return Math.min(1, (eff ? eff.doubleSmeltChance : 0) + impDbl + meDouble);
      }
      if (queueType === "booster") return Math.min(1, (eff ? eff.doubleBoosterChance : 0) + impDbl + techBoosterDbl);
      // 2026-12-14 v6：鸿运总装船坞 —— 制造舰船组件（18 个组件键）时 3% 概率本批 ×2
      if (queueType === "manufacture") {
        const meLucky = (_ME && _ME.luckyComponentDoubleChance) ? _ME.luckyComponentDoubleChance(Base.unitEffects(state,slotId)) : 0;
        if (!(meLucky > 0) || !it) return 0;
        const comps = (Data.Recipes && Data.Recipes.COMPONENT) || [];
        const isComp = comps.some(c => c && c.out === it.out);
        return isComp ? Math.min(1, meLucky) : 0;
      }
      const category = queueType === "equip" ? equipDoubleCategoryOf(it) : null;
      return category && Tech && Tech.manufacturingDoubleChance
        ? Tech.manufacturingDoubleChance(state, category) : 0;
    };
    const q = local, log = [], alive = [];
    let guard = 0, cursor = 0;
    for (let qi=0; qi<q.length; qi++) {
      const it=q[qi];
      if (qi>0) { it.startedAt=Math.max(cursor,it.startedAt); delete it.boostMarkAt; }
      let keep = true;   // false = 该项本帧结束（跑满 或 续不上料）
      let finishedAt = it.startedAt;  // 最后一批的完成时刻（ms），接力给下一项
      // 旧档幽灵项兼容（2026-12-12 修复前完成的项会留在队列里）：已完成 → 直接丢弃，不再白产一件。
      // ⚠️ 丢弃时也要把它的起表点接力出去，否则下一项会拿到 cursor=0（1970）并瞬间跑满 MAX_BATCHES。
      if (it.done >= it.repeat) { cursor = now; continue; }
      // 停摆结算：先把「本项作业区间内被停摆覆盖的时间」剪进 startedAt（幂等，剪完再判进度）。
      applyStallOf(state, queueType, it, now);
      const workStart = it.startedAt;
      // 拆解按完成时库存扣件，不预扣，不走普通冶炼的产量、双倍或返料乘区。
      if (queueType === "smelt" && it.outType === "componentRecovery") {
        const d = effDur(it);
        const returned = {};
        const S = window.NSK.Engine.Settle;
        while (guard < MAX_BATCHES && it.done < it.repeat) {
          const p = componentRecovery(state, slotId, it.out);
          // 撤岗或换班未达标时保留队列，沿用产线暂停时钟，不补算无人期间的产量。
          if (p && (!p.worker || p.refine < p.required)) {
            it.pausedAt = Math.min(now, Math.max(it.startedAt, it.recoveryCheckedAt ?? it.startedAt));
            break;
          }
          if (!p || p.err) { keep = false; break; }
          it.recoveryCheckedAt = now;
          if ((now - it.startedAt) / 1000 < d) break;
          state.res[it.out] -= 1;
          for (const [k,n] of Object.entries(p.back)) { gain(state.res,k,n); gain(returned,k,n); }
          for (const [skill,xp] of [["refine",p.refineXp],["manufacture",p.makeXp]]) {
            S.grantBatchXp(state,p.worker,skill,xp * (meXp ? meXp(state,p.worker,skill) : 1));
          }
          it.done++;
          guard++;
          it.startedAt += d * 1000;
          finishedAt = it.startedAt;
          if (state.res[it.out] < 1 || it.done >= it.repeat) { keep = false; break; }
        }
        for (const [out,qty] of Object.entries(returned)) log.push({out,qty,outType:"res"});
      } else while (guard < MAX_BATCHES) {
        const d = effDur(it);                        // 等效单批耗时（同一项在同一帧内恒定）
        const elapsed = (now - it.startedAt) / 1000; // 真实流逝（秒）；停摆已剪进 startedAt，这里不再二次扣
        if (typeof console !== "undefined" && state.__dbg) console.log("  PQ", queueType, "slot=", qi, "elapsed=", elapsed.toFixed(2), "effDur=", d.toFixed(2), "pm=", pm, "done=", it.done);
        if (elapsed < d) break; // 本项未到一批
        // 完成一批：装备入库，部件/矿材/图纸入 state.res
        // 双倍产出：以「本批起始时刻 + 产线/配方类别盐」派生确定性 rng 掷骰，命中则本批产量翻倍。
        // 该种子与在线/离线无关（恒由 it.startedAt 决定），保证在线离线一致。
        let outQty = it.qty;
        const doubleCategory = queueType === "equip" ? equipDoubleCategoryOf(it) : null;
        // 本订单累计实收，独立于已有库存和战斗消耗，含翻倍及精通额外批次。
        const ammoBefore = doubleCategory === "ammo" ? (state.res[it.out] || 0) : 0;
        const dblChance = doubleChanceFor(it);
        if (dblChance > 0) {
          const salt = queueType === "smelt" ? 0x5001 : queueType === "booster" ? 0x5002
            : queueType === "manufacture" ? 0x5007
            : doubleCategory === "fuel" ? 0x5003 : doubleCategory === "ammo" ? 0x5004
              : doubleCategory === "probe" ? 0x5005 : 0x5006;
          const seed = ((state.rngSeed || 0) ^ Math.imul(it.startedAt >>> 0, 0x9E3779B1) ^ salt) >>> 0;
          const rng = Core.makeRng(seed);
          if (rng() < dblChance) outQty = it.qty * 2;
        }
        if (queueType==="manufacture" && Data.Resources.COMPONENT[it.out] && Data.Ships.hullBonus(state,"extra") && Core.makeRng((state.rngSeed||0)^Math.imul(it.startedAt>>>0,0x9E3779B1)^0x81d4)()<Data.Ships.hullBonus(state,"extra")) outQty+=it.qty;
        if(queueType==="booster") outQty*=1+(operator.booster||0);
        if (queueType === "smelt") outQty = outQty * (1+(operator.smelt||0)) * smeltYieldMult * meYield * (impB ? impB.refiningEff : 1);   // 科技树·精炼工艺 × 富矿环（连乘）× 植入体·冶炼增效
        // 植入体·增强剂增效（1 代 boosterEff ×1.06，独立乘区，作用于增强剂产出量）。
        // 舰船那枚（shipMfgEff）走耗时侧见 effDur —— 舰船是单件产出，乘数量无意义。
        if (impB && queueType === "booster" && impB.boosterEff !== 1) outQty = outQty * impB.boosterEff;
        // 2026-12-14 v6：丰产反应实验室 —— 增强剂瓶数 +8%（独立乘区，与植入体同层相乘）
        if (queueType === "booster" && _ME && _ME.boosterYieldMult) {
          const by = _ME.boosterYieldMult(Base.unitEffects(state,slotId));
          if (by !== 1) outQty = outQty * by;
        }
        const isStudy = it.outType === "study";
        if (isStudy) {
          // 研究循环：不产出资源、不进产出日志（1 代研究不计工业产出，故也不给精通点）。
          // 扣费已由通用队列在「入队 / 上一批完成时续批」扣好 → paid:true，只推进计数。
          const I = _Invention();
          const r = I ? I.settleCycle(state, it.studyKey, it.studyDir, { paid: true }) : { ok: false };
          if (!r.ok) { keep = false; break; }   // 异形 study 项：零副作用丢弃
        } else if (it.outType === "equipment") {
          state.equipment[it.out] = (state.equipment[it.out] || 0) + outQty;
          log.push({ out: it.out, qty: outQty, outType: "equipment" });
          const permit = window.NSK && window.NSK.Engine && window.NSK.Engine.DeepSpacePermit;
          if (permit) permit.recordEquipment(state, it.out);
          const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
          if (Tm && Tm.recordManufactured?.(state, it.out) !== false) Tm.sync(state);
        } else if (it.outType === "probe") {
          // 探针唯一真值池 = state.archaeology.probes，不入 state.res（避免读档清洗/双真值）
          const A = state.archaeology || (state.archaeology = {});
          A.probes = A.probes || {};
          A.probes[it.out] = (A.probes[it.out] || 0) + outQty;
          log.push({ out: it.out, qty: outQty, outType: "probe" });
          const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
          if (Tm && Tm.recordManufactured?.(state, it.out) !== false) Tm.sync(state);
        } else if (it.outType === "fuel") {
          // 燃料进唯一池；无容量上限，产出全量入池（原料已在入队/续批时扣除）。
          const before = (state.base && state.base.fuel) || 0;
          if (Base && Base.setFuel) Base.setFuel(state, before + outQty);
          else gain(state.res, it.out, outQty);   // Node 探针无 Base 时的兜底
          log.push({ out: it.out, qty: Math.max(0, ((state.base && state.base.fuel) || 0) - before), outType: "fuel" });
          // 中级教程·探索：燃料真实入池后才完成燃料准备任务。
          const Tm = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
          if (Tm && it.recipeId === "fuel_t1") Tm.record(state, "fuel", 1);
        } else if (it.outType === "ammoStack") {
          // T2 弹药实例栈（2026-11-28）：1 代 manufacturing.js:334 addAmmo({type,tier,qty})。
          // ★ 12-06：res 计数必须**显式加**——旧实现靠 syncMirror 把 res 覆盖成「栈合计」，
          //   那会把同一资源键里已有的 T1 库存一起抹掉（T1 生产走 res 分支、不进栈）。
          const AS = (typeof window !== "undefined" && window.NSK && window.NSK.Core)
            ? window.NSK.Core.AmmoStacks : null;
          const ty = it.weapon || (it.out === "ammo_missile" ? "missile" : it.out === "ammo_cannon" ? "cannon" : "laser");
          if (AS && AS.add) AS.add(state, { type: ty, tier: it.tier || "T1", qty: outQty });
          gain(state.res, it.out, outQty);   // 总量权威 = res（T1 计数 + T2 栈，同键合计）
          log.push({ out: it.out, qty: outQty, outType: "ammoStack", tier: it.tier });
          const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
          if (Tm?.recordManufactured?.(state, it.out)) Tm.sync(state);
        } else {
          gain(state.res, it.out, outQty);
          log.push({ out: it.out, qty: outQty });
          if (queueType === "equip" && ["ammo_laser", "ammo_missile", "ammo_cannon"].includes(it.out)) {
            const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
            if (Tm?.recordManufactured?.(state, it.out)) Tm.sync(state);
          }
          if (queueType === "booster") {
            const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
            if (Tm) {
              Tm.record(state, "boosterMade", 1);
              const item = (window.BOOSTER_ITEMS || {})[String(it.out).replace(/^booster:/, "")];
              if (item && item.quality === "r") Tm.record(state, "boosterRefinedMade", 1);
              if (item && item.quality === "l") Tm.record(state, "boosterLegendaryMade", 1);
            }
          }
          // 新手任务（2026-12-08）：冶炼出仓 / 组件出仓都接真实队列完成点。
          const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
          if (Tm) {
            if (queueType === "smelt" && it.out === "fe_alloy" && !Tm.recorded?.(state, "smelt")) {
              const got = Math.min(10, Tm.valueOf(state, "smelt") + outQty);
              const resourceData = Data.Resources || Data;
              const alloyMeta = resourceData && typeof resourceData.meta === "function" ? resourceData.meta("fe_alloy") : null;
              const alloyName = alloyMeta && alloyMeta.name ? alloyMeta.name : "标准钛材";
              Tm.note(state, "smelt", "已冶炼 " + Math.floor(got) + " / 10 个" + alloyName);
              Tm.record(state, "smelt", outQty);
            } else if (queueType === "manufacture" && Tm.isComponentId(it.out)) {
              Tm.record(state, "component", 1);
            }
          }
        }
        if (!isStudy && queueType==="smelt") globalThis.window?.NSK?.Engine?.DailyContracts?.record(state,"smelt",1);
        if (!isStudy && ["manufacture","equip","booster"].includes(queueType) && it.outType!=="fuel") globalThis.window?.NSK?.Engine?.DailyContracts?.record(state,"make",Math.floor(outQty),it.out);
        if (!isStudy) globalThis.window?.NSK?.Engine?.Achievements?.make(state,queueType,it.out,log[log.length-1]?.qty,it.outType);
        // 军团精通·零损耗工艺 / 超额生产：按付款时快照判定；不发经验/成就/志向/教程
        {
          const MgB = _Mastery();
          if (it.paidExtra && MgB && MgB.rollExtra && MgB.rollExtra(state, true, queueType + ":" + it.unitId)) {
            const extraQty = it.qty || 0;
            if (extraQty > 0) {
              if (!isStudy && ["manufacture","equip","booster"].includes(queueType) && it.outType!=="fuel") globalThis.window?.NSK?.Engine?.DailyContracts?.record(state,"make",Math.floor(extraQty),it.out);
              if (it.outType === "fuel") {
                const curF = Number(state.base && state.base.fuel) || 0;
                if (Base && Base.setFuel) Base.setFuel(state, curF + extraQty);
                else gain(state.res, it.out, extraQty);
              } else if (it.outType === "ammoStack") {
                const ASx = (typeof window !== "undefined" && window.NSK && window.NSK.Core) ? window.NSK.Core.AmmoStacks : null;
                const tyx = it.weapon || (it.out === "ammo_missile" ? "missile" : it.out === "ammo_cannon" ? "cannon" : "laser");
                if (ASx && ASx.add) ASx.add(state, { type: tyx, tier: it.tier || "T1", qty: extraQty });
                gain(state.res, it.out, extraQty);
              } else {
                gain(state.res, it.out, extraQty);
              }
              state.counters = state.counters || {};
              state.counters.masteryExtraBatches = (state.counters.masteryExtraBatches || 0) + 1;
            }
          }
          if (it.paidRecycle && MgB && MgB.recycleReturn) {
            MgB.recycleReturn(state, it.in);
          }
        }
        if (doubleCategory === "ammo") {
          if (it.ammoProduced == null) {
            // 旧单只知道已完成批数，无法追溯先前翻倍。
            it.ammoProduced = it.done * it.qty;
            if (it.done > 0) it.ammoProducedPartial = true;
          }
          it.ammoProduced += Math.round(state.res[it.out] - ammoBefore);
        }
        it.done += 1;
        finishedAt = it.startedAt + d * 1000;   // 本批完成的虚拟时刻（接力给下一项起表）
        // ★ 2026-12-12：起表点必须**无条件**推进到本批完成时刻。原实现把它写在「跑满」判定之后，
        //   跑满那一批漏推进 ⇒ 完成后 elapsed 仍 ≥ d，该项每 tick 又白产一件
        //   （玩家看到「选了做一件，做完还自己接着做」，UI 显示「批 22/1」）。
        //   配套：跑满/断料的项必须出队（见本函数末尾 alive 分支），否则会变成占槽位的幽灵项。
        it.startedAt += d * 1000;
        // 驻舱工头经验（2026-11-01）：**真产出一批才涨**，与 1 代「真正使用才涨」同口径。
        // 无人驻舱 = 没人涨（这是驻舱的第二个动机，第一个是耗时倍率）。
        // 用 it.dur 而非 effDur 发经验：effDur 含技能因子，会造成「技能越高练得越慢」。
        const Sx = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Settle : null;
        if (Sx && Sx.grantBatchXp && Base && Base.stationWorker) {
          const w = Base.stationWorker(state, queueType, slotId);
          if (w) {
            const xpAmt = (Sx.recipeBatchXp ? Sx.recipeBatchXp(state, queueType, it) : (it.dur || 0) * 0.35)
              * (meXp ? meXp(state, w.member, w.skill) : 1);
            Sx.grantBatchXp(state, w.member, w.skill, xpAmt);
          }
        }
        if (it.done >= it.repeat) { keep = false; break; }
        // 续下一批：重新校验原料（用队列项快照 it.in，避免依赖配方表）
        // 研究循环例外（2026-11-29）：每批费用按「该图纸的下一循环序号」重算 —— 减免扩容已叠，
        // 「矩阵循环」按确定性种子逐循环掷免耗（settleCycle 已把刚完成的这一循环计入 count，
        // 所以此刻 cycleIndexOf 读到的正是下一循环的序号）。别的产线仍用入队快照。
        let nextIn = it.in;
        if (it.inBase) {
          // 下一批按当前精通配置重新取精密加工率；本批已完成按付款快照结算
          const curPrec = masteryPrecisionOf(state);
          it.inPrecision = curPrec;
          nextIn = materialCostAtBatch(it.inBase, Number(it.inMaterialDiscount) || 0, it.done, curPrec);
        }
        if (it.outType === "study") {
          const c = _Invention()?.nextCycleCost?.(state, it.studyKey);
          if (c) nextIn = c;
        }
        masterySnapBatch(state, queueType, it);
        if (it.outType === "equipment") {
          if (!nextIn || !canAffordWithArt(state, nextIn) || !canConsumeInputEquipment(state, it.inEquip)) { keep = false; break; }
          spendWithArt(state, nextIn);
          consumeInputEquipment(state, it.inEquip);
        } else {
          if (!nextIn || !canAfford(state.res, nextIn)) { keep = false; break; }
          spend(state.res, nextIn);
        }
        it.in = nextIn;   // 快照跟着走：取消/展示读到的都是真实扣过的那一份
        guard += 1;
      }
      if (it.pausedAt == null) q.reportWork?.(workStart, keep ? now : finishedAt);
      if (keep) {
        // 队首本帧没跑完 → 后续项都还排队，保持原样（不结算、不改 startedAt）。
        alive.push(it);
        for (let j = qi + 1; j < q.length; j++) alive.push(q[j]);
        break;   // 顺序队列：队首未完成，本帧不推进后面的排队项
      }
      // 跑满 / 续不上料 → 该项出队（1 代「料不够自动停队」）。
      // 原实现这里也 alive.push(it)：已完成项变成幽灵项，永远占一个槽位、每帧再产一件。
      // 用最后一批完成时刻作为下一项的起表点，保证离线依次推进、不丢时间。
      cursor = Math.max(finishedAt, it.startedAt);
    }
    if (alive.length !== q.length) q.splice(0,q.length,...alive);
    return log;
  }

  // ---- 造船队列（总装船坞，共享 manufacture 槽位；完成入 state.ships）----
  // 入队：检查总装槽位 + 核心门禁 + 材料，扣材料，写 buildQueue 项。
  function shipBuildQuote(state, shipId, ship,slotId) {
    const baseCost = Data.Ships.shipBuildCost ? Data.Ships.shipBuildCost(shipId) : ship.cost;
    const cost = Booster && Booster.discountedCost ? Booster.discountedCost(state, baseCost, "ship") : baseCost;
    const raw=shipId === "titan" ? titanMaterialCost(state, cost) : cost;
    const cut=Data.Ships.hullBonus(state,"materials")+(operatorMods(state,"build",slotId).cut||0);
    const MgS = _Mastery();
    const mpS = (MgS && MgS.precisionRate) ? MgS.precisionRate(state) : 0;
    const wlS = (MgS && MgS.isWhitelistMaterial) ? MgS.isWhitelistMaterial : null;
    return (cut || mpS) ? Object.fromEntries(Object.entries(raw).map(([k,v])=>{
      if (k === "credits") return [k, v];
      const c = cut + ((mpS && wlS && wlS(k)) ? mpS : 0);
      return [k, Math.max(1, Math.round(v*(1-c)))];
    })) : raw;
  }
  function buildShip(state, shipId, repeat, slotId) {
    const unit = unitStats(state, "manufacture", slotId);
    const Ship = Data.Ships;
    const ship = Ship.shipById(shipId);
    if (!ship) return { ok: false, err: "舰船不存在" };
    // 蓝图门禁（2026-11-28 势力商店上线）：照 1 代 SHIP_ASSEMBLY_RECIPES 的 requiresBlueprint，
    //   顺序同 1 代「蓝图 → 等级 → 船坞 → 材料」，蓝图排在最前。
    //   真值只来自 Data.Ships.SHIP_BLUEPRINT_DEFS（14 艘）；表外舰船（含 sansha 4 艘）放行。
    if (Ship.shipNeedsBlueprint && Ship.shipNeedsBlueprint(shipId)
        && !(Array.isArray(state.ownedBlueprints) && state.ownedBlueprints.indexOf(shipId) >= 0)) {
      return { ok: false, err: "缺少蓝图：需先在势力商店解锁「" + ship.name + "」的制造蓝图" };
    }
    if (!Ship.canBuildAt(shipId, state.base.bodyLevel)) return { ok: false, err: "核心等级不足（需 Lv." + (ship.bodyLevelReq + 1) + "）" };
    // 泰坦整舰门禁：制造线的单一泰坦生产许可 + 需成立军团 + 需完成星图主线
    if (ship.requiresTech != null && techLevelOf(state, ship.requiresTech) < 1)
      return { ok: false, err: "需先完成科技「" + techNameOf(ship.requiresTech) + "」" };
    if (ship.requiresAlliance && !(state.legion && state.legion.formed))
      return { ok: false, err: "需先成立军团（军团系统）" };
    if (ship.requiresStarMap && !state.starMapDone)
      return { ok: false, err: "需先完成星图主线" };
    if (unit.used >= unit.total)
      return { ok: false, err: "总装船坞槽位已满（需加装总装船坞舱段）" };
    // 精密配给剂舰船材料折扣（与 1 代 getShipBuildingQuote kind:"assembly" 同口径）
    // ★ A4（2026-11-29）：1 代 materialCost（加密数据/深层数据）与 componentCost 同走 assembly 报价折扣，
    //   本作 shipBuildCost() 合并两表后整份过折扣，口径一致；无稀有材料的舰船结果不变。
    const shipCost = shipBuildQuote(state, shipId, ship,unit.slotId);
    if (!canAfford(state.res, shipCost)) return { ok: false, err: "材料不足" };
    spend(state.res, shipCost);
    const durationMult = shipBuildMultiplier(state, unit.slotId);
    const q = state.base.industry.buildQueue || (state.base.industry.buildQueue = []);
    q.push({ unitId: unit.id, shipId: shipId, in: shipCost, dur: ship.buildTime * durationMult, startedAt: gameNow(state), repeat: repeat || 1, done: 0 });
    return { ok: true, ship: ship };
  }

  // ---- 舱段建造队列（2026-11-25：从「右栏即时建造」改为走总装船坞队列，与造船同管线）----
  // 与造船共用 manufacture 槽位、共用入队时的特化格/成套组合耗时乘区，完成入 state.base.modules.owned。
  // 🔒 2026-12-15 用户最终口径：28 型 2 级**全是蓝图**（买断写 ownedBlueprints → 回船坞造）。
  //   1 级直接可造；2 级先验蓝图键，再按 MODULE_TIER2_COST（1800s）或 II 型 ×0.7 表（1260s）扣料。
  function enqueueModule(state, type, repeat, slotId) {
    const unit = unitStats(state, "manufacture", slotId);
    const Ship = Data.Ships;
    const def = Ship.moduleSpec ? Ship.moduleSpec(type) : Ship.baseModuleByType(type);
    if (!def) return { ok: false, err: "未知舱段类型" };
    if ((def.tier || 1) > (Number(state.base.bodyLevel) || 0) + 1)
      return { ok: false, err: "舱段阶级超过母舰核心等级" };
    if (def.tier === 2) {
      const bd = (Ship.tier2BlueprintDef ? Ship.tier2BlueprintDef(type) : null)
        || (Ship.tier2ShopDef ? Ship.tier2ShopDef(type) : null);
      const FacD = (Data && Data.Factions) ? Data.Factions : null;
      const f = (bd && FacD && FacD.factionById) ? (FacD.factionById(bd.factionId) || null) : null;
      if (!Ship.hasTier2Blueprint || !Ship.hasTier2Blueprint(state, type)) {
        return { ok: false, err: "缺少 2 级蓝图：需在" + (f ? "「" + f.name + "」" : "对应势力") + "势力商店购买「" + def.name + "」蓝图" };
      }
      if ((state.base.bodyLevel || 0) < Ship.TIER2_BODY_LEVEL_REQ) {
        const lvName = "母舰核心 Lv." + (Ship.TIER2_BODY_LEVEL_REQ + 1);
        return { ok: false, err: "需舰基本体升到「" + lvName + "」" };
      }
    }
    const cost = Ship.moduleBuildCost(type);
    if (!cost) return { ok: false, err: "该舱段不可建造" };
    const ind = state.base.industry;
    if (unit.used >= unit.total)
      return { ok: false, err: "总装船坞槽位已满（需加装总装船坞舱段）" };
    const n = Number.isSafeInteger(Number(repeat)) && repeat > 0 ? Number(repeat) : 1;
    const shipCost = (Booster && Booster.discountedCost) ? Booster.discountedCost(state, cost, "ship") : cost;
    // 入队预付第一件，后续每件开工前续扣。
    if (!Base.payBaseCost(state, shipCost)) return { ok: false, err: "材料不足" };
    const dur = Ship.moduleBuildTime(type) * (Base && Base.queueDurationMultiplier ? Base.queueDurationMultiplier(state, "manufacture", unit.slotId) : 1);
    const q = ind.moduleQueue || (ind.moduleQueue = []);
    q.push({ unitId: unit.id, moduleType: type, in: shipCost, payPerBatch: true, dur: dur, startedAt: gameNow(state), repeat: n, done: 0 });
    return { ok: true, module: def, count: n };
  }

  // 结算舱段队列：并行槽位、逐项复利式推进，与造船共享制造乘区（特化格计入 dur，电网、增强剂和精通在运行时计算）。
  function processModuleQueue(state, now, q, slotId, onWork) {
    if (!q) return runLines(state,"module",now,(items,id)=>processModuleQueue(state,now,items,id),onWork);
    const pm = (Base && Base.powerMult) ? Base.powerMult(state) : 1;
    const M = _Mastery();
    const _mgSp = (M && M.industrySpeedMult) ? M.industrySpeedMult(state, "build") : 1;
    const mm = (_mgSp > 0 ? 1 / _mgSp : 1);
    const Tech = _Tech();
    const techManu = (Tech && Tech.manuSpeedFactor) ? Tech.manuSpeedFactor(state) : 1;
    const log = [];
    let guard = 0;
    const alive = [];
    // ★ 顺序队列（2026-12-11）：一次只施工队首，后续排队；用 cursor 接力起表。
    let cursor = q.length ? Number(q[0].startedAt) || now : now;
    for (let qi = 0; qi < q.length; qi++) {
      const it = q[qi];
      if (qi > 0) it.startedAt = cursor;   // 排队项此刻才起表
      // 旧档幽灵项兼容：已完成 → 丢弃（见 processQueue 同名守卫）
      if (it.done >= (it.repeat || 1)) { cursor = Math.max(cursor, now); continue; }
      // 1 代主树补完·工程统筹：build 科研乘子缩短舰基模块建设耗时。
    const buildFm = (Tech && Tech.buildSpeedFactor) ? Tech.buildSpeedFactor(state) : 1;
    const effDur = it.dur / pm * mm * buildFm * techManu;
      const workStart = it.startedAt;
      let finishedAt = it.startedAt;
      let bad = false;   // 异形项（模块类型已删）→ 本帧丢弃，避免永远卡在队首重试
      while (guard < MAX_BATCHES) {
        if ((now - it.startedAt) / 1000 < effDur) break;
        // 2026-12-12：队列只剩「造舱段」。原 2026-12-05 的「势力进化改造」项（kind:"evolution"）
        // 已随 2 级舱段改造一起删除；旧档遗留的这类项由 MEq.ensure 在加载时剔除，
        // 此处若仍撞见则 finishModuleBuild 拿不到规格 → bad=true 丢弃，不会永久卡队首。
        const MEq = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
          ? window.NSK.Engine.ModuleEvolution : null;
        const r = (Base && Base.finishModuleBuild) ? Base.finishModuleBuild(state, it.moduleType) : { ok: false };
        if (!r.ok) { bad = true; break; }   // 异形项（类型已删）丢弃，不阻塞后续槽位
        const def = Data.Ships.moduleSpec ? Data.Ships.moduleSpec(it.moduleType) : null;
        log.push({ moduleType: it.moduleType, name: def ? def.name : it.moduleType });
        it.done += 1;
        if (it.moduleType === "booster") {
          const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
          if (Tm) Tm.record(state, "advancedLab", 1);
        }
        finishedAt = it.startedAt + Math.round(effDur * 1000);
        it.startedAt += Math.round(effDur * 1000);
        // 驻舱工头制造经验：与造船同口径，真产出才涨。
        const Sx = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Settle : null;
        if (Sx && Sx.grantBatchXp && Base && Base.stationWorker) {
          const w = Base.stationWorker(state, "build", slotId);
          if (w) {
            // 经验基数取该舱段的建造时长（2 级 = 1800s）；2026-12-12 舱段落档 5/8/12/15 分。
            const xpBase = (def ? Data.Ships.moduleBuildTime(it.moduleType) : 0) || 300;
            const meMul = (MEq && MEq.xpMultOfMember) ? MEq.xpMultOfMember(state, w.member, w.skill) : 1;
            Sx.grantBatchXp(state, w.member, w.skill, xpBase * 0.35 * meMul);
          }
        }
        if (it.done >= (it.repeat || 1)) break;
        // 旧存档的舱段任务已预付整批，继续按原规则完成，避免重复扣费。
        if (it.payPerBatch) {
          if (!it.in || !Base.payBaseCost(state, it.in)) { bad = true; break; }
        }
        guard += 1;
      }
      const pending = it.done < (it.repeat || 1) && !bad;
      q.reportWork?.(workStart, pending ? now : finishedAt);
      if (pending) {
        alive.push(it);
        for (let j = qi + 1; j < q.length; j++) alive.push(q[j]);
        break;   // 顺序队列：队首未完工，后面排队项本帧不推进
      }
      // 完工 / 异形项 → 出队（原实现无条件 alive.push，完工项会永远占一个槽位）
      cursor = Math.max(finishedAt, it.startedAt);
    }
    if (alive.length !== q.length) { q.length = 0; for (const it of alive) q.push(it); }
    return log;
  }

  // ---- 装备制造（制造车间，独立 equip 队列；完成入 state.equipment 库存）----
  // 2026-11-03 从总装船坞独立出来：此前与部件/造船共用 manufacture 槽位，现走 equipQueue，
  // 槽位上限 = BODY_LEVELS[].equip（1/1/2/3）。舰体特化加成仍沿用总装坞的（见 Base.queueDurationMultiplier）。
  // 复刻 1 代舰船装配：装备按 T1-T5 分档（equipment.level: 1/15/35/55/80），
  // 映射到舰基核心等级门禁（bodyLevel 0-3，提议值）；消耗 equipment.cost，耗时 equipment.time。
  function equipGateLevel(equipLevel) { return Math.min(3, Math.floor((equipLevel - 1) / 20)); }
  // 配方卡、详情与实际入队共用同一组未满足的声望要求。
  function equipmentReputation(state, eq) {
    const missing = [];
    for (const [fid, need] of Object.entries(eq?.requiresRel || {})) {
      const cur = Number((state.factions || []).find(x => x.id === fid)?.rep) || 0;
      if (cur >= need) continue;
      const name = Data.Factions?.factionById?.(fid)?.name || fid;
      const tier = v => Data.Reputation?.tierName?.(v) || String(v);
      missing.push({ name, cur, need, current: tier(cur), required: tier(need) });
    }
    return missing;
  }
  // 只允许主动选择未装配、未参加强化的独立装备。普通批量生产始终仅消耗散件。
  function availableInstances(state, itemId) {
    const EI = _EI();
    const busy = new Set((state.base?.industry?.equipEnhanceQueue || []).map(it => it.uid));
    return (EI?.looseInstances(state) || []).filter(e => EI.looksLikeUid(e.uid)
      && (!itemId || e.itemId === itemId) && !busy.has(e.uid) && !state.equipInstances[e.uid].locked);
  }

  function buildEquipment(state, equipId, repeat, slotId, inputUid) {
    const unit = unitStats(state, "equip", slotId);
    const Eq = (Data.Equipment && Data.Equipment.byId) ? Data.Equipment.byId(equipId) : null;
    if (!Eq) return { ok: false, err: "装备不存在" };
    // 蓝图门禁（1 代 actions.js:339 同口径）：requiresBlueprint 为真且没解锁 → 拒绝。
    // 1 代顺序为「蓝图 → 等级 → 船坞 → 材料」，这里保持一致，蓝图排在最前。
    // ⚠️ 势力商店未实装期间由 Data.Equipment.BP_GRANT_ALL 在建档时全量授予，
    //    故当前走不到这条分支；开关翻成 false 后立即生效。
    if (Eq.requiresBlueprint) {
      const okBp = (Data.Equipment && Data.Equipment.hasBlueprint)
        ? Data.Equipment.hasBlueprint(state, equipId) : true;
      if (!okBp) return { ok: false, err: "缺少蓝图：需先解锁该装备的制造蓝图（势力商店）" };
    }
    // 势力声望门槛（Phase 2 → 2026-12-01 改刻度）：1 代「势力装备生产许可 A/B/C/D/S」
    //   改为本作声望档门槛（600/3800/12600/25200 = 友善/尊敬/崇敬/崇拜下界）。
    const missing = equipmentReputation(state, Eq)[0];
    if (missing) return { ok: false, err: "势力声望不足（" + missing.name + " 需「" + missing.required + "」，当前「" + missing.current + "」）" };
    // 装备输入门禁（10/10 Θ 型签名装，1 代 inputEquipment 原式）：先于资源扣费校验。
    // 本作制造成品走 state.equipment[itemId] 计数池（processQueue:353），故这里扣同一池。
    const inEq = Eq.inputEquipment;
    if (inputUid != null) {
      if (!inEq?.itemId || (inEq.quantity || 1) !== 1 || repeat !== 1 ||
          !availableInstances(state, inEq.itemId).some(e => e.uid === inputUid))
        return {ok:false, err:"选中的前置装备不可用，请重新选择"};
    } else if (inEq && inEq.itemId) {
      const need = Math.max(1, Math.floor(Number(inEq.quantity) || 1));
      const have = Number((state.equipment || {})[inEq.itemId]) || 0;
      if (have < need) {
        const src = Data.Equipment.byId ? Data.Equipment.byId(inEq.itemId) : null;
        return { ok: false, err: "缺少前置装备「" + ((src && src.name) || inEq.itemId) + "」×" + need + "（持有 " + have + "）" };
      }
    }
    const gate = equipGateLevel(Eq.level);
    if (state.base.bodyLevel < gate) return { ok: false, err: "核心等级不足（需 Lv." + (gate + 1) + "）" };
    if (unit.used >= unit.total)
      return { ok: false, err: "制造车间槽位已满（需加装制造车间舱段）" };
    // 精密配给剂装备材料折扣（与 1 代 getEquipEngBuildingQuote 同口径）
    const eqPlan=equipmentPlan(state,Eq,unit.slotId),eqCost=eqPlan.first;
    // 成本可能混入考古文物（`art:` 前缀，改装件吃校准基体，1 代 RIG_TIER_META.calib）：
    // 先查 state.res 那部分，再查 state.archaeology.artifacts 那部分，分开报错以便玩家知道缺什么。
    const spCost = splitArtCost(eqCost);
    if (!canAfford(state.res, spCost.resCost)) return { ok: false, err: "原料不足" };
    for (const artId in spCost.artCost) {
      const have = artQty(state, artId);
      if (have < spCost.artCost[artId]) {
        const m = (Data.Resources && Data.Resources.meta) ? Data.Resources.meta("art:" + artId) : null;
        return { ok: false, err: "校准基体不足（需 " + ((m && m.name) || artId) + " ×" + spCost.artCost[artId] + "，持有 " + have + "）" };
      }
    }
    const inputInstance = inputUid != null ? state.equipInstances[inputUid] : null;
    if (inputInstance && !_EI().remove(state, inputUid)) return {ok:false, err:"前置装备已变化"};
    spendWithArt(state, eqCost);
    if (!inputInstance) consumeInputEquipment(state, inEq);
    const durationMult = Base && Base.queueDurationMultiplier ? Base.queueDurationMultiplier(state, "equip", unit.slotId) : 1;
    const q = state.base.industry.equipQueue || (state.base.industry.equipQueue = []);
    const eqItem = { unitId: unit.id, recipeId: equipId, outType: "equipment", out: equipId, qty: 1, inBase:eqPlan.base,inMaterialDiscount:eqPlan.rate,in: eqCost, inEquip: inEq ? Object.assign({}, inEq) : null, dur: Eq.time * durationMult, startedAt: gameNow(state), repeat: repeat || 1, done: 0 };
    if (inputInstance) eqItem.inEquip = {itemId:inEq.itemId, quantity:1, uid:inputUid, instance:inputInstance};
    masterySnapBatch(state, "equip", eqItem);
    q.push(eqItem);
    return { ok: true, equip: Eq };
  }

  // ---- 考古探针制造（2026-11-27 S6）----
  // 1 代「基础探针在装备工程制造」→ 本作制造车间（equipQueue）：与装备共用槽位、
  // 共用「装备制造速度」增强剂，但产出写 state.archaeology.probes（唯一真值池，不镜像 state.res）。
  // 复原/深层探针 craft 字段缺失 → 只能从考古稀有池掉落，此处拒绝。
  function probeCostOf(probeId) {
    const AC = _AC();
    const p = AC && AC.probeById ? AC.probeById(probeId) : null;
    if (!p || !p.craft) return null;
    const cost = Object.assign({}, p.craft.cost || {});
    if (p.craft.credits) cost.credits = (cost.credits || 0) + p.craft.credits;
    if (p.repCost) for (const fid in p.repCost) cost.rep = (cost.rep || 0) + p.repCost[fid];
    return cost;
  }
  function probeCostPlan(state, probeId,slotId) {
    const cost = probeCostOf(probeId);
    return cost ? materialCostPlan(state, cost, "probe",slotId) : null;
  }
  function buildProbe(state, probeId, repeat, slotId) {
    const unit = unitStats(state, "equip", slotId);
    const AC = _AC();
    const p = AC && AC.probeById ? AC.probeById(probeId) : null;
    if (!p || !p.craft) return { ok: false, err: "该探针不可制造（仅考古稀有掉落）" };
    const gate = equipGateLevel(p.level);
    if (state.base.bodyLevel < gate) return { ok: false, err: "核心等级不足（需 Lv." + (gate + 1) + "）" };
    if (unit.used >= unit.total)
      return { ok: false, err: "制造车间槽位已满（需加装制造车间舱段）" };
    const plan = probeCostPlan(state, probeId,unit.slotId);
    const cost = plan ? plan.first : (probeCostOf(probeId) || {});
    if (!canAfford(state.res, cost)) return { ok: false, err: "原料不足" };
    spend(state.res, cost);   // 入队即扣第 1 批（与其余队列同口径）
    const durationMult = Base && Base.queueDurationMultiplier ? Base.queueDurationMultiplier(state, "equip", unit.slotId) : 1;
    const q = state.base.industry.equipQueue || (state.base.industry.equipQueue = []);
    const queueItem = {
      recipeId: probeId, outType: "probe", out: probeId,
      qty: Math.max(1, p.craft.batch || 1), in: cost,
      dur: Math.max(1, p.craft.time || 1) * durationMult,
      startedAt: gameNow(state), repeat: repeat || 1, done: 0,
    };
    if (plan) { queueItem.inBase = plan.base; queueItem.inMaterialDiscount = plan.rate; }
    masterySnapBatch(state, "equip", queueItem);
    queueItem.unitId = unit.id;
    q.push(queueItem);
    return { ok: true, probe: p };
  }

  // 装备拆解回收制造成本材料（2026-11-10 建闭环，2026-11-30 对回 1 代口径）。
  // 1 代真值（selectors.js:4363-4376）：rate = min(1, 0.35 + 0.002×(refiningLvl−1) + reclaim科研)。
  //   冶炼 1 级=35%，每级 +0.2%，326 级封顶；科研「拆解回收工程」perLevel 1%（research.js:142-145）。
  //   ⚠️ 科研加成与技能基线先相加再统一钳制；任一项单独封顶会把加成整块吞掉。
  // ⚠️ 旧版误把「冶炼产出倍率」smeltYieldMult（默认 1.0）当回收基线 → 恒 100%、科研加成全废，已删除。
  // 本作技能挂在成员身上（1 代为账号级），L 取全团最高 refine 有效等级（含芯片 buff，走 skillLvOf）。
  const RECLAIM_BASE = 0.35;
  const RECLAIM_PER_LV = 0.002;
  function refineLevelOf(state) {
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const Settle = E && E.Settle;
    let best = 1;
    const members = (state && state.members) || [];
    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      if (!m) continue;
      const lv = (Settle && Settle.skillLvOf)
        ? Settle.skillLvOf(state, m, "refine")
        : ((Settle && Settle.levelOf) ? Settle.levelOf((m.skills && m.skills.refine) || 0) : 1);
      if (lv > best) best = lv;
    }
    return best;
  }
  function salvageDock(state, slotId) {
    let best = null;
    for (const unit of units(state, "manufacture")) {
      if (slotId != null && slotId !== unit.slotId) continue;
      const m = Base.stationWorker(state, "build", unit.slotId)?.member;
      if (!m || (m.assignment.slotType && m.assignment.slotType !== "manufacture")) continue;
      const manufacture = Base.memberSkillLv(m, "manufacture", state);
      const refine = Base.memberSkillLv(m, "refine", state);
      const level = (manufacture + refine) / 2;
      if (!best || level > best.level) best = { slotId: unit.slotId, worker: m.name, manufacture, refine, level };
    }
    if (!best) return null;
    best.rate = salvageRate(state, best.level);
    return best;
  }
  function salvageRate(state, level) {
    // 拆船与组件拆解共用：从 35% 起，平均等级每提高 50 级，剩余提升空间减半。
    const cap = 0.75;
    const base = cap - (cap - RECLAIM_BASE) * Math.pow(0.5, (level - 1) / 50);
    const bonus = (_Tech()?.reclaimBonus?.(state) || 0) + Data.Ships.hullBonus(state, "recover");
    return Math.min(cap, base + bonus);
  }

  function componentRecovery(state, slotId, id) {
    const r = Data.Recipes.COMPONENT.find(x => x.out === id);
    if (!r || r.titan || id.startsWith("titan_")) return null;
    const required = ({destroyer:15, cruiser:35, battleship:55, capital:80, supercapital:90})[id.split("_")[0]] || 1;
    const m = Base.stationWorker(state, "smelt", slotId)?.member;
    const worker = m?.assignment.slotType === "smelt" ? m : null;
    const refine = worker ? Base.memberSkillLv(worker, "refine", state) : 0;
    const manufacture = worker ? Base.memberSkillLv(worker, "manufacture", state) : 0;
    const rate = worker ? salvageRate(state, (refine + manufacture) / 2) : 0;
    const back = {};
    for (const [k,v] of Object.entries(r.in)) {
      const n = Math.floor(v * rate / r.qty + 1e-9);
      if (n > 0 && k !== "credits") back[k] = n;
    }
    const stock = Math.floor(state.res[id] || 0);
    const err = !worker ? "请先为精炼环指派驻舱人员" : refine < required ? "需要冶炼 Lv." + required
      : stock < 1 ? "库存不足" : !Object.keys(back).length ? "无可回收材料" : "";
    const baseTime = r.dur / 2;
    return { worker, stock, required, rate, back, err, refine, manufacture,
      dur: baseTime * Base.queueDurationMultiplier(state, "smelt", slotId),
      refineXp: Math.max(1, Math.round(baseTime / 2)), makeXp: Math.max(1, Math.round(r.xp / 4)) };
  }

  function enqueueRecovery(state, slotId, id, count) {
    const unit = unitStats(state, "smelt", slotId);
    if (!unit.id || unit.slotId !== slotId || unit.used >= unit.total) return {err:"精炼环未安装或队列已满"};
    const p = componentRecovery(state, slotId, id);
    if (!p || p.err) return {err:p?.err || "该组件不可拆解"};
    if (!Number.isInteger(count) || count < 1 || count > 9999 || count > p.stock) return {err:"请检查拆解数量和库存"};
    state.base.industry.smeltQueue.push({unitId:unit.id, recipeId:"recycle_" + id, outType:"componentRecovery",
      out:id, qty:0, in:{}, startedAt:gameNow(state), dur:p.dur, repeat:count, done:0, smeltActive:unit.used === 0});
    return {ok:true};
  }

  function scrapQuote(state, uid, slotId) {
    const dock = salvageDock(state, slotId);
    if (!dock) return { err: "总装船坞无人驻舱，请先指派制造人员。" };
    const ship = state.ships.find(s => s.id === uid);
    if (!ship || ship.status !== "idle" || ship.memberId || state.members.some(m => m.shipUid === uid))
      return { err: "只能拆解已解除配属的闲置舰船。" };
    if (state.base.industry.enhanceQueue?.some(j => j.shipUid === uid))
      return { err: "舰船正在强化，请先完成或取消强化。" };
    if (ship.droneWing) return {ok:false,err:"请先卸下无人机"};
    if (Object.values(ship.fitted || {}).some(slots => slots.some(Boolean)))
      return { err: "请先卸下全部装备和改装件。" };
    const cost = Data.Ships.shipBuildCost(ship.shipId);
    if (!cost) return { err: "缺少造船配方，无法拆解。" };
    const total = {}, back = {};
    // 造船部件折回原料，成功强化的耗材按原品种返还。
    for (const [key, count] of Object.entries(cost)) {
      const recipe = Data.Recipes.COMPONENT.find(r => r.out === key);
      if (!recipe) gain(total, key, count);
      else for (const [k,v] of Object.entries(recipe.in)) gain(total, k, v * count / recipe.qty);
    }
    for (let i = 0; i < ship.enhancementLevel; i++) {
      const paid = window.NSK.Engine.ShipEnhancement.getCost(state, null, ship.shipId, i);
      for (const [k,v] of Object.entries(paid)) gain(total, k, v);
    }
    for (const [k,v] of Object.entries(total)) {
      const n = Math.floor(v * dock.rate + 1e-9);
      if (k !== "credits" && n > 0) back[k] = n;
    }
    if (!Object.keys(back).length) return { err: "没有可回收材料。" };
    return { ...dock, uid, back };
  }

  function scrapShip(state, quote) {
    const q = scrapQuote(state, quote.uid, quote.slotId);
    if (q.err) return q;
    if (JSON.stringify(q) !== JSON.stringify(quote)) return { err: "回收明细已变化，请重新确认。" };
    state.ships.splice(state.ships.findIndex(s => s.id === q.uid), 1);
    for (const [k,v] of Object.entries(q.back)) gain(state.res, k, v);
    state._dirty = true;
    return { ok: true };
  }

  function recoverRate(state, level = refineLevelOf(state)) {
    const Tech = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Tech) ? window.NSK.Engine.Tech : null;
    const base = Math.min(1.0, RECLAIM_BASE + RECLAIM_PER_LV * (level - 1));
    const rc = (Tech && Tech.reclaimBonus) ? Tech.reclaimBonus(state) : 0;
    return Math.min(1.0, base + rc + Data.Ships.hullBonus(state,"recover"));
  }
  // 纯计算（不落库）：返回某装备拆 count 件的回收明细，供 UI 预览。
  function dismantlePreview(state, equipId, count) {
    const Eq = (Data.Equipment && Data.Equipment.byId) ? Data.Equipment.byId(equipId) : null;
    const rate = recoverRate(state);
    const back = {};
    if (Eq && count > 0) {
      const cost = Eq.cost || {};
      for (const k in cost) {
        const q = Math.floor((cost[k] || 0) * rate);
        if (q > 0) back[k] = (back[k] || 0) + q;
      }
    }
    return { rate: rate, back: back };
  }
  // 实际拆解：校验库存 → 回收材料 → 扣库存。
  function dismantleEquipment(state, equipId, count, uid) {
    count = Math.floor(Number(count) || 0);
    if (count < 1) return { ok: false, err: "数量无效" };
    const Eq = (Data.Equipment && Data.Equipment.byId) ? Data.Equipment.byId(equipId) : null;
    if (!Eq) return { ok: false, err: "装备不存在" };
    const have = ((state.equipment && state.equipment[equipId]) || 0);
    if (uid != null) {
      if (count !== 1 || !availableInstances(state, equipId).some(e => e.uid === uid))
        return {ok:false, err:"选中的装备不可用，请重新选择"};
    } else if (have < count) return { ok: false, err: "库存不足（拥有 " + have + "）" };
    const rate = recoverRate(state);
    const back = {};
    const cost = Eq.cost || {};
    for (const k in cost) {
      const q = Math.floor((cost[k] || 0) * rate);
      if (q > 0) back[k] = (back[k] || 0) + q;
    }
    state.res = state.res || {};
    for (const k in back) state.res[k] = (state.res[k] || 0) + back[k];
    if (uid != null) _EI().remove(state, uid);
    else {
      state.equipment[equipId] = have - count;
      if (state.equipment[equipId] <= 0) delete state.equipment[equipId];
    }
    return { ok: true, back: back, rate: rate, count: count, name: Eq.name };
  }

  // 结算造船队列：完成一艘 → 推入 state.ships（{id, shipId, name, status, nodeId}），并记 counters.builtShips。
  function processBuildQueue(state, now, q, slotId, onWork) {
    if (!q) return runLines(state,"build",now,(items,id)=>processBuildQueue(state,now,items,id),onWork);
    const pm = (Base && Base.powerMult) ? Base.powerMult(state) : 1;
    const B = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Booster : null;
    const bm = (B && B.getEffectState) ? B.getEffectState(state).shipSpeedMultiplier : 1; // 造船复用舰船工程增强剂
    const M = _Mastery();
    const _mgBSp = (M && M.industrySpeedMult) ? M.industrySpeedMult(state, "build") : 1;
    const mm = (_mgBSp > 0 ? 1 / _mgBSp : 1);
    // 植入体·舰船制造精通（1 代 shipMfgEff ×1.06）：造船队列全部是舰船，直接缩耗时。
    const ImpM2 = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Implants) ? window.NSK.Engine.Implants : null;
    const impShip = ImpM2 ? ImpM2.bonuses(state).shipMfgEff : 1;
    // 1 代主树补完·工程统筹（2026-11-30）：build 科研乘子缩短建造耗时（1 代 station.js:135 ÷）。
    const TechB = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Tech) ? window.NSK.Engine.Tech : null;
    const buildF = (TechB && TechB.buildSpeedFactor) ? TechB.buildSpeedFactor(state) : 1;
    const allMfg = (TechB && TechB.allMfgMult) ? TechB.allMfgMult(state) : 1;
    const shipAsm = (TechB && TechB.shipAsmMfgMult) ? TechB.shipAsmMfgMult(state) : 1;
    const effDur = (it) => {
      const titanForge = it && it.shipId === "titan" && TechB && TechB.titanForgeTimeFactor
        ? TechB.titanForgeTimeFactor(state) : 1;
      const op=operatorMods(state,"build",slotId);
      return it.dur / (1+(op.build||0)+(op.industry||0)+(op.work||0)) / (pm * bm * allMfg * shipAsm) * mm * buildF * titanForge / (impShip > 0 ? impShip : 1);
    };
    const log = [];
    let guard = 0;
    // ★ 顺序队列（2026-12-11）：build 本就只推 q[0]，但下一艘此前沿用入队旧时刻起表 →
    // 离线一次性结算时会「瞬间完工」。改为按上一艘完工的虚拟时刻接力（与通用队列同口径）。
    let cursor = q.length ? Number(q[0].startedAt) || now : now;
    while (q.length && guard < MAX_BATCHES) {
      const it = q[0];
      it.startedAt = cursor;   // 队首起表 = 上一艘完工时刻（首艘保持其原 startedAt）
      const elapsed = (now - it.startedAt) / 1000;
      q.reportWork?.(cursor, Math.min(now, cursor + effDur(it) * 1000));
      if (elapsed < effDur(it)) break;
      const ship = Data.Ships.shipById(it.shipId);
      if (ship) {
        // memberId: null = 出厂入库待配属。舰队页（Engine.Fleet）负责把它配给成员；
        // 不直接给 m.shipId，否则会绕过「换船 = 按损伤比例迁移三防」的规则。
        state.ships.push({ id: "s_" + gameNow(state).toString(36) + "_" + Math.floor(Math.random() * 1e6).toString(36), shipId: ship.id, name: ship.name, status: "idle", nodeId: state.base.nodeId, memberId: null });
        if (ship.id === "titan" && TechB && TechB.recordTitanAssembly) TechB.recordTitanAssembly(state);
        globalThis.window?.NSK?.Engine?.DailyContracts?.record(state,"make",1,ship.id);
        log.push({ shipId: ship.id, name: ship.name });
        globalThis.window?.NSK?.Engine?.Achievements?.build(state,ship.id);
        state.counters = state.counters || {};
        state.counters.builtShips = (state.counters.builtShips || 0) + 1;
        // 新手任务·总装（2026-12-08）：真正入库一艘启程级船才算完成，入队不算。
        if (it.shipId === "rookie_corvette") {
          const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
          if (Tm) Tm.record(state, "ship", 1);
        }
        // 进阶制造：各舰船任务等对应舰体实际出厂入库后推进，加入制造队列不算。
        const TmBuild = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
        const physicalClass = Data.Ships.shipClassOf ? Data.Ships.shipClassOf(it.shipId) : 0;
        if (TmBuild && physicalClass === 2 && !ship.industrialClass && !(ship.archaeologyScanStrength > 0)) TmBuild.record(state, "combatDestroyer", 1);
        if (TmBuild && physicalClass === 2 && ship.archaeologyScanStrength > 0) TmBuild.record(state, "archDestroyer", 1);
        if (TmBuild && it.shipId === "miner_destroyer") TmBuild.record(state, "industryDestroyer", 1);
        // #90（2027-01-01）：与「战斗驱逐舰」同口径——任意舰级3的非工业/非考古战斗巡洋舰均算，
        // 不再额外要求 shipNeedsBlueprint（幽冥级等非蓝图巡洋舰此前造了不计任务，白耗加密数据）。
        if (TmBuild && physicalClass === 3 && !ship.industrialClass && !(ship.archaeologyScanStrength > 0)) TmBuild.record(state, "combatCruiser", 1);
        if (TmBuild && it.shipId === "dolphin") TmBuild.record(state, "industrialCommandCruiser", 1);
        // 整船制造经验：发给总装船坞驻舱者，走 manufacture 技能，用 ship.xp（1 代移植真值）。
        // ⚠️ 此前 processBuildQueue 完全没调 grantBatchXp → 造整船一直给 0 制造经验，本次一并补上。
        const Sx = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Settle : null;
        if (Sx && Sx.grantBatchXp && Base && Base.stationWorker) {
          const w = Base.stationWorker(state, "build", slotId);
          if (w) {
            const EM = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.ModuleEvolution : null;
            const xpAmt = (Sx.recipeBatchXp ? Sx.recipeBatchXp(state, "build", it) : (ship.buildTime || it.dur || 0) * 0.35)
              * (EM && EM.xpMultOfMember ? EM.xpMultOfMember(state, w.member, w.skill) : 1);
            Sx.grantBatchXp(state, w.member, w.skill, xpAmt);
            // 人生志向（2026-12-15）：参与造舰按实际完成入库的艘数归属驻坞者
            const NpcB = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Npc : null;
            if (NpcB && NpcB.recordShipBuilt) NpcB.recordShipBuilt(state, w.member);
          }
        }
      }
      cursor = it.startedAt + effDur(it) * 1000;   // 完工时刻接力给下一艘
      it.done = (Number(it.done) || 0) + 1;
      if (ship && it.done < (it.repeat || 1)) {
        const cost = it.in || shipBuildQuote(state, it.shipId, ship);
        if (canAfford(state.res, cost)) {
          spend(state.res, cost);
          it.in = cost;
          it.startedAt = cursor;
        } else q.shift();
      } else q.shift();
      guard += 1;
    }
    return log;
  }

  // ---- 舰船强化（总装船坞，共享 manufacture 槽位；短耗时到点掷骰）----
  // ② 2 代重做：每次尝试 = 从当前等级升 1 级（失败照扣、材料随等级指数递增），由成功率公式决定是否升级。
  // 入队即扣「本次（level=curL）」成本；结算逐次续扣（失败也扣，标准 genre）。
  // 单队列项 repeat=N：占 1 个槽位连续尝试 N 次，每次独立掷骰、等级随成功推进。
  // shipUid 可选（2026-12-16）：强化目标直接指定船实例（「强化舰船」页列的是舰船，不再是成员）；
  //   此时 memberId 可为 null（库存舰无人驾驶），舰船的驾驶员由 shipInst.memberId 决定，
  //   出勤/维修门禁也按该驾驶员判定。旧调用（只传 memberId）行为不变。
  function enhanceShip(state, memberId, repeat, slotId, shipUid) {
    const unit = unitStats(state, "manufacture", slotId);
    const Ship = Data.Ships;
    const m = memberId ? (state.members || []).find(x => x.id === memberId) : null;
    if (memberId && !m) return { ok: false, err: "成员不存在" };
    // 2026-12-02：强化对象是「船实例」，等级挂在 state.ships[i].enhancementLevel（换船不带走）。
    let shipInst = null;
    if (shipUid) shipInst = (state.ships || []).find(x => x && x.id === shipUid) || null;
    else shipInst = m && Ship.shipInstanceOf ? Ship.shipInstanceOf(state, m) : null;
    if (!shipInst) return { ok: false, err: shipUid ? "舰船不存在" : "该成员尚未配属舰船" };
    if (shipInst.status === "lost") return { ok: false, err: "该舰已在战斗中损失，无法强化" };
    const pilot = shipInst.memberId ? (state.members || []).find(x => x.id === shipInst.memberId) || null : null;
    const crew = pilot || m;
    if (crew && (crew.status === "dispatched" || crew.status === "traveling" || crew.status === "repairing" || crew.shipRepairing))
      return { ok: false, err: "驾驶员正在出勤/维修，回港后才能强化" };
    if ((state.base.industry.enhanceQueue || []).some(it => it.shipUid === shipInst.id))
      return { ok: false, err: "该舰船已有强化任务，请在原任务中连续强化" };
    const shipId = shipInst.shipId;
    const ship = Ship.shipById(shipId);
    if (!ship) return { ok: false, err: "舰船不存在" };
    if (ship.requiresTech != null && techLevelOf(state, ship.requiresTech) < 1)
      return { ok: false, err: "需先完成科技「" + techNameOf(ship.requiresTech) + "」" };
    if (unit.used >= unit.total)
      return { ok: false, err: "总装船坞槽位已满（需加装总装船坞舱段）" };
    const ES = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.ShipEnhancement : null;
    if (!ES) return { ok: false, err: "强化系统未就绪" };
    const curL = Math.max(0, Math.floor(Number(shipInst.enhancementLevel) || 0));
    const cost = ES.getCost(state, m || pilot || null, shipId, curL); // 升到 curL+1 的成本
    if (!canAfford(state.res, cost)) return { ok: false, err: "材料/星币/泰坦料不足" };
    spend(state.res, cost);
    const Base = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Base : null;
    const durationMult = Base && Base.queueDurationMultiplier ? Base.queueDurationMultiplier(state, "manufacture", unit.slotId) : 1;
    const dur = 30 * durationMult; // 短耗时（提议 30s，待标定）：与造船同构但快得多
    const q = state.base.industry.enhanceQueue || (state.base.industry.enhanceQueue = []);
    const queueMemberId = shipInst.memberId || (m && m.id) || null;
    q.push({ unitId: unit.id, memberId: queueMemberId, in: cost, shipUid: shipInst.id, shipId: shipId, level: curL, fromLevel: curL, toLevel: curL + 1, repeat: repeat || 1, dur: dur, startedAt: gameNow(state), done: 0 });
    return { ok: true, fromLevel: curL, toLevel: curL + 1, shipUid: shipInst.id };
  }

  // 结算强化队列：到点掷骰（确定性 rng，在线/离线一致），成功升级并放大 HP、给 manufacture 经验；失败等级不变（料已扣）。
  function processEnhanceQueue(state, now, q, slotId, onWork) {
    if (!q) return runLines(state,"enhance",now,(items,id)=>processEnhanceQueue(state,now,items,id),onWork);
    const pm = (Base && Base.powerMult) ? Base.powerMult(state) : 1;
    const B = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Booster : null;
    const bm = (B && B.getEffectState) ? B.getEffectState(state).shipSpeedMultiplier : 1;
    const M = _Mastery();
    const mm = 1;
    // 1 代主树补完·工程统筹：build 科研乘子缩短建造/强化耗时。
    const TechB = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Tech) ? window.NSK.Engine.Tech : null;
    const buildF = (TechB && TechB.buildSpeedFactor) ? TechB.buildSpeedFactor(state) : 1;
    const effDur = (it) => it.dur / (pm * bm) * mm * buildF;
    const log = [];
    let guard = 0;
    const alive = [];
    // ★ 顺序队列（2026-12-11）：一次只强化队首，后续排队；用 cursor 接力起表。
    let cursor = q.length ? Number(q[0].startedAt) || now : now;
    for (let qi = 0; qi < q.length; qi++) {
      const it = q[qi];
      if (qi > 0) it.startedAt = cursor;   // 排队项此刻才起表
      let keep = true;
      const workStart = it.startedAt;
      let finishedAt = it.startedAt;
      // 旧档幽灵项兼容：已完成 → 丢弃（见 processQueue 同名守卫）
      if (it.done >= it.repeat) { cursor = Math.max(cursor, now); continue; }
      while (guard < MAX_BATCHES) {
        const elapsed = (now - it.startedAt) / 1000;
        if (elapsed < effDur(it)) break;
        guard++;
        const m = (state.members || []).find(x => x.id === it.memberId);
        // 强化对象是船实例（2026-12-02）：优先按队列项的 shipUid 定位；
        //   旧档在途队列项没有 shipUid 时，退化为「执行者当前驾驶的船」。
        const shipInst = it.shipUid
          ? (state.ships || []).find(x => x && x.id === it.shipUid) || null
          : (m && Data.Ships.shipInstanceOf ? Data.Ships.shipInstanceOf(state, m) : null);
        if (!shipInst) { keep = false; break; } // 舰船丢失：丢弃该项（零副作用）；驾驶员可空（库存舰）
        const shipId = shipInst.shipId;
        const ship = Data.Ships.shipById(shipId);
        if (!ship) { keep = false; break; }
        const ES = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.ShipEnhancement : null;
        if (!ES || !ES.successChance) { keep = false; break; }
        const curL = Math.max(0, Math.floor(Number(shipInst.enhancementLevel) || 0));
        const pc = ES.successChance(state, shipId, curL, m, slotId);
        // 确定性掷骰：seed 由 rngSeed + startedAt + 已完成次数 派生（与 processQueue 双击骰同口径，在线离线一致）
        const seed = ((state.rngSeed || 0) ^ Math.imul(it.startedAt >>> 0, 0x85EBCA77) ^ Math.imul(it.done + 1, 2654435761)) >>> 0;
        const rng = Core.makeRng(seed);
        const ok = rng() < pc;
        if (ok) {
          // 2026-12-14 v6：鸿运总装船坞 —— 强化成功后 3% 概率额外再升 1 级（+1 变 +2），只扣一次成本
          let targetL = curL + 1;
          const MEJ = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.ModuleEvolution : null;
          const jumpChance = (MEJ && MEJ.luckyEnhanceJumpChance) ? MEJ.luckyEnhanceJumpChance(Base.unitEffects(state,slotId)) : 0;
          if (jumpChance > 0) {
            const seed2 = ((state.rngSeed || 0) ^ Math.imul(it.startedAt >>> 0, 0x27D4EB2F) ^ Math.imul(it.done + 1, 0x9E3779B1) ^ 0x5008) >>> 0;
            if (Core.makeRng(seed2)() < jumpChance) targetL = curL + 2;
          }
          const oldMult = ES.getBonuses(shipId, curL).hpMultiplier;
          const newMult = ES.getBonuses(shipId, targetL).hpMultiplier;
          const ratio = oldMult > 0 ? newMult / oldMult : 1;
          shipInst.enhancementLevel = targetL;
          // HP 上限随「船」的强化放大：只放大这艘船当前驾驶员的 hp（库存船无人可放大）。
          // 执行强化的成员未必是驾驶员（将来允许给库存船强化时），故按 shipInst.memberId 反查。
          const pilot = shipInst.memberId
            ? (state.members || []).find(x => x.id === shipInst.memberId) || null : null;
          if (pilot && pilot.hp) { pilot.hp.shield *= ratio; pilot.hp.armor *= ratio; pilot.hp.structure *= ratio; }
          it.level = targetL;
          // 总装坞制造经验（与 buildShip 同口径）：发给驻舱者，走 manufacture 技能
          const Sx = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Settle : null;
          if (Sx && Sx.grantBatchXp && Base && Base.stationWorker) {
            const w = Base.stationWorker(state, "build", slotId);
            if (w) {
              const EM = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.ModuleEvolution : null;
              const xpAmt = (Sx.recipeBatchXp ? Sx.recipeBatchXp(state, "build", it) : (it.dur || 30) * 0.35)
                * (EM && EM.xpMultOfMember ? EM.xpMultOfMember(state, w.member, w.skill) : 1);
              Sx.grantBatchXp(state, w.member, w.skill, xpAmt);
            }
          }
          log.push({ memberId: m ? m.id : null, shipUid: shipInst.id, shipId: shipId, level: targetL, ok: true });
          const TmEnh = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
          if (TmEnh) TmEnh.record(state, "shipEnhance", 1);
        } else {
          log.push({ memberId: m ? m.id : null, shipUid: shipInst.id, shipId: shipId, level: curL, ok: false }); // 失败：等级不变、料已扣
        }
        it.done += 1;
        finishedAt = it.startedAt + effDur(it) * 1000;
        it.startedAt += effDur(it) * 1000;   // 起表点无条件推进（跑满那批也要，见 processQueue 注释）
        if (it.done >= it.repeat) { keep = false; break; }
        // 续批扣下一级成本（失败照扣：同级也扣；成功则扣已晋级后的下一级）
        const nextCost = ES.getCost(state, m, shipId, Math.max(0, Math.floor(Number(shipInst.enhancementLevel) || 0)));
        if (!canAfford(state.res, nextCost)) { keep = false; break; }
        spend(state.res, nextCost);
        it.in = nextCost;
      }
      q.reportWork?.(workStart, keep ? now : finishedAt);
      if (keep) {
        alive.push(it);
        for (let j = qi + 1; j < q.length; j++) alive.push(q[j]);
        break;   // 顺序队列：队首未完工，后面排队项本帧不推进
      }
      // 跑满 / 续不上料 → 出队（原来无条件 alive.push，完成项会一直占槽位）
      cursor = Math.max(finishedAt, it.startedAt);
    }
    // 原地重写队列（保持数组引用不变，外部捕获的引用不失效）
    if (alive.length !== q.length) { q.length = 0; for (let k = 0; k < alive.length; k++) q.push(alive[k]); }
    return log;
  }

  // ---- 装备等级强化（2026-11-29）----
  // 等级存实例；里程碑「同型号 +0 件」从计数池扣。失败照扣、等级不变，与舰船强化同构。
  function _EE() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
      ? window.NSK.Engine.EquipmentEnhance : null;
  }
  function equipDonorOk(state, cost) {
    if (!cost || !cost.donor) return true;
    return (state.equipment && (state.equipment[cost.donor] || 0)) >= 1;
  }
  function spendEquipCost(state, cost) {
    if (!cost) return;
    spend(state.res, cost.res || {});
    if (cost.donor) state.equipment[cost.donor] = Math.max(0, (state.equipment[cost.donor] || 0) - 1);
  }

  function enhanceEquipment(state, memberId, ref, repeat, slotId) {
    const unit = unitStats(state, "manufacture", slotId);
    const m = (state.members || []).find(x => x.id === memberId);
    if (memberId != null && !m) return { ok: false, err: "成员不存在" };
    if (m && (m.status === "dispatched" || m.status === "traveling" || m.status === "repairing" || m.shipRepairing))
      return { ok: false, err: "成员正在出勤/维修，回港后才能强化" };
    const EI = _EI(), EE = _EE();
    if (!EI || !EE) return { ok: false, err: "装备强化系统未就绪" };
    let uid = ref, inst = null, fromStock = false;
    if (EI.looksLikeUid(ref)) {
      inst = (state.equipInstances || {})[ref];
      if (!inst) return { ok: false, err: "装备实例不存在" };
      if (!m && !availableInstances(state, inst.itemId).some(e => e.uid === uid))
        return { ok: false, err: "该装备已装配、锁定或正在强化" };
    } else {
      // 裸 itemId（探针/旧调用）：从计数池取一件生成 +0 实例，再按实例强化。
      if (!EqOf(state, ref)) return { ok: false, err: "装备不存在" };
      if ((state.equipment[ref] || 0) < 1) return { ok: false, err: "库存不足" };
      fromStock = true;
      inst = { itemId: ref };
    }
    if (EqOf(state,inst.itemId)?.drone) return {ok:false,err:"无人机本体不能强化"};
    if (!fromStock && (state.base.industry.equipEnhanceQueue || []).some(it => it.uid === uid))
      return { ok: false, err: "该装备已有强化任务，请等待完成" };
    if (unit.used >= unit.total)
      return { ok: false, err: "总装船坞槽位已满（需加装总装船坞舱段）" };
    const curL = fromStock ? 0 : EI.levelOf(state, uid);
    const cost = EE.costOf(inst.itemId, curL + 1);
    if (!cost || !canAfford(state.res, cost.res) || !equipDonorOk(state, cost) ||
        (fromStock && cost.donor === ref && state.equipment[ref] < 2))
      return { ok: false, err: "精炼矿/同型号 +0 装备不足" };
    if (fromStock) {
      state.equipment[ref] -= 1;
      uid = EI.create(state, ref, [], 0);
    }
    spendEquipCost(state, cost);
    const Base = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Base : null;
    const durationMult = Base && Base.queueDurationMultiplier ? Base.queueDurationMultiplier(state, "manufacture", unit.slotId) : 1;
    const dur = 30 * durationMult;
    const q = state.base.industry.equipEnhanceQueue || (state.base.industry.equipEnhanceQueue = []);
    q.push({ unitId: unit.id, memberId: memberId, uid: uid, itemId: inst.itemId, in:cost.res, inEquip:cost.donor ? {itemId:cost.donor,quantity:1} : null, level: curL, fromLevel: curL, toLevel: curL + 1,
      repeat: repeat || 1, dur: dur, startedAt: gameNow(state), done: 0 });
    return { ok: true, uid: uid, fromLevel: curL, toLevel: curL + 1 };
  }

  // 结算：种子由 rngSeed + startedAt + done 派生，在线/离线同源；成功才升级，失败料已扣。
  function processEquipEnhanceQueue(state, now, q, slotId, onWork) {
    if (!q) return runLines(state,"equipEnhance",now,(items,id)=>processEquipEnhanceQueue(state,now,items,id),onWork);
    const pm = (Base && Base.powerMult) ? Base.powerMult(state) : 1;
    const B = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Booster : null;
    const bm = (B && B.getEffectState) ? B.getEffectState(state).shipSpeedMultiplier : 1;
    const M = _Mastery();
    const mm = 1;
    // 1 代主树补完·工程统筹：build 科研乘子缩短建造/强化耗时。
    const TechB = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Tech) ? window.NSK.Engine.Tech : null;
    const buildF = (TechB && TechB.buildSpeedFactor) ? TechB.buildSpeedFactor(state) : 1;
    const effDur = (it) => it.dur / (pm * bm) * mm * buildF;
    const log = [];
    let guard = 0;
    const alive = [];
    // ★ 顺序队列（2026-12-11）：一次只强化队首，后续排队；用 cursor 接力起表。
    let cursor = q.length ? Number(q[0].startedAt) || now : now;
    for (let qi = 0; qi < q.length; qi++) {
      const it = q[qi];
      if (qi > 0) it.startedAt = cursor;   // 排队项此刻才起表
      let keep = true;
      const workStart = it.startedAt;
      let finishedAt = it.startedAt;
      // 旧档幽灵项兼容：已完成 → 丢弃（见 processQueue 同名守卫）
      if (it.done >= it.repeat) { cursor = Math.max(cursor, now); continue; }
      while (guard < MAX_BATCHES) {
        guard++;
        const elapsed = (now - it.startedAt) / 1000;
        if (elapsed < effDur(it)) break;
        const EI = _EI(), EE = _EE();
        const inst = (EI && state.equipInstances) ? state.equipInstances[it.uid] : null;
        if (!inst || !EE) { keep = false; break; }
        const m = (state.members || []).find(x => x.id === it.memberId);
        const curL = EI.levelOf(state, it.uid);
        const pc = EE.successChance(state, m, it.itemId, curL, slotId);
        const seed = ((state.rngSeed || 0) ^ Math.imul(it.startedAt >>> 0, 0x85EBCA77) ^ Math.imul(it.done + 1, 2654435761)) >>> 0;
        const ok = Core.makeRng(seed)() < pc;
        if (ok) {
          inst.level = curL + 1;
          it.level = curL + 1;
          const Sx = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Settle : null;
          if (Sx && Sx.grantBatchXp && Base && Base.stationWorker) {
            const w = Base.stationWorker(state, "build", slotId);
            const EM = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.ModuleEvolution : null;
            if (w) Sx.grantBatchXp(state, w.member, w.skill, EE.successXp(it.itemId, curL) * (EM && EM.xpMultOfMember ? EM.xpMultOfMember(state, w.member, w.skill) : 1));
          }
          log.push({ memberId: m && m.id, uid: it.uid, itemId: it.itemId, level: curL + 1, ok: true });
          const TmEqEnh = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
          if (TmEqEnh) TmEqEnh.record(state, "equipmentEnhance", 1);
          globalThis.window?.NSK?.Engine?.Achievements?.mark(state,"D16");
        } else {
          log.push({ memberId: m && m.id, uid: it.uid, itemId: it.itemId, level: curL, ok: false });
        }
        it.done += 1;
        finishedAt = it.startedAt + effDur(it) * 1000;
        it.startedAt += effDur(it) * 1000;   // 起表点无条件推进（跑满那批也要）
        if (it.done >= it.repeat) { keep = false; break; }
        const nextCost = EE.costOf(it.itemId, EI.levelOf(state, it.uid) + 1);
        if (!nextCost || !canAfford(state.res, nextCost.res) || !equipDonorOk(state, nextCost)) { keep = false; break; }
        spendEquipCost(state, nextCost);
        it.in = nextCost.res;
        it.inEquip = nextCost.donor ? {itemId:nextCost.donor,quantity:1} : null;
      }
      q.reportWork?.(workStart, keep ? now : finishedAt);
      if (keep) {
        alive.push(it);
        for (let j = qi + 1; j < q.length; j++) alive.push(q[j]);
        break;   // 顺序队列：队首未完工，后面排队项本帧不推进
      }
      // 跑满 / 续不上料 → 出队（原来无条件 alive.push，完成项会一直占槽位）
      cursor = Math.max(finishedAt, it.startedAt);
    }
    if (alive.length !== q.length) { q.length = 0; for (let k = 0; k < alive.length; k++) q.push(alive[k]); }
    return log;
  }

  // ---- 舰船装配（成员四槽；复用 1 代 fitted 数组模型）----
  // 装配：从 state.equipment 库存取一件装备，建实例后装入成员 m.fitted[slot]（存 uid）；
  // 卸下：解析 uid 取回 itemId 退回计数库存，并销毁实例（词条若有则随实例消失——本阶段 affixes 恒空）。
  const FIT_SLOTS = ["high", "mid", "low", "rig"];
  const SLOT_CN = { high: "高槽", mid: "中槽", low: "低槽", rig: "改装件" };
  function _EI() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Core)
      ? window.NSK.Core.EquipInstances : null;
  }
  function EqOf(state, itemId) {
    return (Data.Equipment && Data.Equipment.byId) ? Data.Equipment.byId(itemId) : null;
  }
  function noteCombatWeaponFitted(state, equipId) {
    const Eq = EqOf(state, equipId);
    if (!Eq || !Eq.combat || Eq.combat.kind !== "weapon") return;
    const Tm = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
    if (Tm) Tm.record(state, "combatWeapon", 1);
  }
  // 编号 37 第二步：装备真源在船实例 s.fitted。装配入口统一按「成员 id 或船 id」解析，
  // 让库存舰（无驾驶员）也能装/卸；在役时 m.fitted 是指向 s.fitted 的只读别名。
  function fitOwner(state, ownerId) {
    const m = (state.members || []).find(x => x.id === ownerId);
    if (m) return { shipId: m.shipId, fit: m.fitted, repairing: !!(m.shipRepairing || m.status === "repairing") };
    const s = (state.ships || []).find(x => x.id === ownerId);
    if (s) {
      if (!s.fitted || typeof s.fitted !== "object") s.fitted = { high: [], mid: [], low: [], rig: [] };
      return { shipId: s.shipId, fit: s.fitted, repairing: s.status === "repairing" };
    }
    return null;
  }
  // Validate the selected occupant before touching inventory. Empty slots remain packed.
  function fitTarget(arr, cap, target) {
    if (target && (!Number.isInteger(target.index) || target.index < 0 || target.index >= cap ||
        (arr[target.index] || null) !== target.ref))
      return { ok:false, err:"槽位已变化，请重新选择" };
    if (target?.ref) return { ok:true, index:target.index };
    if (arr.length >= cap) return { ok:false, err:"该槽位已满（" + cap + "）" };
    return { ok:true, index:arr.length };
  }
  function installAt(state, fit, slot, arr, index, uid) {
    const old = arr[index];
    const next = arr.slice();
    next[index] = uid;
    fit[slot] = next;
    return old ? releaseFitted(state, slot, old) : null;
  }
  // 装配舰种门禁（2026-12-31，照 1 代 canFitEquipmentOnShip）：
  //   受限装备（shipTypes 白名单）装到白名单外的舰直接拒；唯一判定出口 Data.Equipment.canEquipOnShipType
  //   （含「泰坦沿用 capital/supercapital」放宽）。无 shipTypes 的装备一律放行。
  function shipTypeGateErr(Eq, shipId) {
    const E = Data.Equipment || {};
    const S = Data.Ships || {};
    if (!Eq || !Array.isArray(Eq.shipTypes) || !Eq.shipTypes.length) return null;
    const st = S.shipTypeOf ? S.shipTypeOf(shipId) : "";
    if (!E.canEquipOnShipType || E.canEquipOnShipType(Eq, st)) return null;
    const allow = E.shipTypesLabelOf ? E.shipTypesLabelOf(Eq.shipTypes) : Eq.shipTypes.join("/");
    const cur = E.shipTypeLabelOf ? E.shipTypeLabelOf(st) : (st || "未知舰种");
    return "该装备仅限「" + allow + "」装配（当前：" + cur + "）";
  }
  function fitEquipment(state, memberId, slot, equipId, target) {
    if (slot === "drone") return {ok:false,err:"请使用无人机编队装配"};
    if (FIT_SLOTS.indexOf(slot) < 0) return { ok: false, err: "槽位类型非法" };
    const Eq = (Data.Equipment && Data.Equipment.byId) ? Data.Equipment.byId(equipId) : null;
    if (!Eq) return { ok: false, err: "装备不存在" };
    if (Eq.slot !== slot) return { ok: false, err: "装备槽位不匹配（需 " + (SLOT_CN[Eq.slot] || Eq.slot) + "）" };
    const o = fitOwner(state, memberId);
    if (!o) return { ok: false, err: "成员或舰船不存在" };
    { const gateErr = shipTypeGateErr(Eq, o.shipId); if (gateErr) return { ok: false, err: gateErr }; }
    if (o.repairing) return { ok: false, err: "舰船正在维修，完成后才能装配装备" };
    const layout = (Data.Ships && Data.Ships.slotLayout) ? Data.Ships.slotLayout(o.shipId, state) : {};
    const cap = layout[slot] || 0;
    if (cap <= 0) return { ok: false, err: "该舰无「" + (SLOT_CN[slot] || slot) + "」槽位" };
    const cur = (o.fit && o.fit[slot]) || [];
    const dest = fitTarget(cur, cap, target);
    if (!dest.ok) return dest;
    if (Eq.maxFit && cur.filter((ref,i)=>i!==dest.index && Data.Equipment.byId(_EI()?.itemIdOf(state,ref) || ref)?.group===Eq.group).length>=Eq.maxFit)
      return {ok:false,err:"该系列每舰限装 "+Eq.maxFit+" 件"};
    if ((state.equipment[equipId] || 0) <= 0) return { ok: false, err: "库存不足" };
    state.equipment[equipId] -= 1;
    const EI = _EI();
    const uid = EI ? EI.create(state, equipId, []) : equipId;  // 无实例模块时回退裸 id（防御）
    const replaced = installAt(state, o.fit, slot, cur, dest.index, uid);
    noteCombatWeaponFitted(state, equipId);
    const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
    if (Tm) Tm.sync(state);
    return { ok: true, replaced, equip: Eq, uid: uid };
  }
  // 装配**已有的游离实例**（改装件强化的产物）：不扣库存、不改词条，直接装进 fitted。
  // 存在的理由：本作库存是「id→数量」计数表，强化后的词条只能挂在实例上（EquipInstances），
  // 而 fitEquipment 只会从计数库存新建空词条实例。所以强化产物需要这条装配通道，
  // 等价于 1 代把 equipment.instances[] 里 installedOn=null 的实例装上去。
  function fitInstance(state, memberId, slot, uid, target) {
    if (FIT_SLOTS.indexOf(slot) < 0) return { ok: false, err: "槽位类型非法" };
    const EI = _EI();
    if (!EI) return { ok: false, err: "实例模块未加载" };
    const inst = EI.resolve(state, uid);
    if (!inst || !inst.uid) return { ok: false, err: "实例不存在" };
    const Eq = EqOf(state, inst.itemId);
    if (!Eq) return { ok: false, err: "装备不存在" };
    if (Eq.slot !== slot) return { ok: false, err: "装备槽位不匹配（需 " + (SLOT_CN[Eq.slot] || Eq.slot) + "）" };
    const o = fitOwner(state, memberId);
    if (!o) return { ok: false, err: "成员或舰船不存在" };
    { const gateErr = shipTypeGateErr(Eq, o.shipId); if (gateErr) return { ok: false, err: gateErr }; }
    if (o.repairing) return { ok: false, err: "舰船正在维修，完成后才能装配装备" };
    const layout = (Data.Ships && Data.Ships.slotLayout) ? Data.Ships.slotLayout(o.shipId, state) : {};
    const cap = layout[slot] || 0;
    if (cap <= 0) return { ok: false, err: "该舰无「" + (SLOT_CN[slot] || slot) + "」槽位" };
    const cur = (o.fit && o.fit[slot]) || [];
    const dest = fitTarget(cur, cap, target);
    if (!dest.ok) return dest;
    if (Eq.maxFit && cur.filter((ref,i)=>i!==dest.index && Data.Equipment.byId(_EI()?.itemIdOf(state,ref) || ref)?.group===Eq.group).length>=Eq.maxFit)
      return {ok:false,err:"该系列每舰限装 "+Eq.maxFit+" 件"};
    // 已装配在别处则拒绝（同一实例不能同时装两处）
    for (const mm of (state.members || []).concat(state.ships || [])) {
      const f = mm && mm.fitted;
      if (!f) continue;
      for (const sl in f) {
        if (Array.isArray(f[sl]) && f[sl].indexOf(inst.uid) >= 0) return { ok: false, err: "该实例已装配在别处" };
      }
    }
    const replaced = installAt(state, o.fit, slot, cur, dest.index, inst.uid);
    noteCombatWeaponFitted(state, inst.itemId);
    const Tm = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Tutorial : null;
    if (Tm) Tm.sync(state);
    return { ok: true, replaced, equip: Eq, uid: inst.uid };
  }
  function unfitEquipment(state, memberId, slot, ref) {
    if (FIT_SLOTS.indexOf(slot) < 0) return { ok: false, err: "槽位类型非法" };
    const o = fitOwner(state, memberId);
    if (!o) return { ok: false, err: "成员或舰船不存在" };
    if (o.repairing) return { ok: false, err: "舰船正在维修，完成后才能卸下装备" };
    const arr = (o.fit && o.fit[slot]) || [];
    // 兼容两种入参：实例 uid（新 UI 传 fitted 里的值）或裸 itemId（旧探针/旧调用）。
    const EI = _EI();
    let idx = (EI && EI.looksLikeUid(ref)) ? -1 : arr.indexOf(ref);
    if (idx < 0 && EI && EI.looksLikeUid(ref)) idx = arr.indexOf(ref);
    if (idx < 0) {
      // ref 是裸 itemId 但 fitted 存 uid：按 itemId 反查第一个匹配实例
      if (EI) {
        for (let i = 0; i < arr.length; i++) {
          if (EI.itemIdOf(state, arr[i]) === ref) { idx = i; break; }
        }
      }
    }
    if (idx < 0) return { ok: false, err: "该槽未装配此装备" };
    const stored = arr[idx];
    arr.splice(idx, 1);
    o.fit[slot] = arr;
    return releaseFitted(state, slot, stored);
  }
  function releaseFitted(state, slot, stored) {
    const EI = _EI();
    const itemId = EI ? EI.itemIdOf(state, stored) : stored;
    // 1 代原式：改装件（rig）卸下/被替换即销毁，不返库存（1 代 actions.js:2191,2212,2278
    //   destroyRigRefFromFitting + rig:destroyed 事件）；普通装备退回库存。
    const isRig = slot === "rig" || (EqOf(state, itemId) && EqOf(state, itemId).slot === "rig");
    // 2026-11-29：强化过 / 带词条的实例卸下后转为游离实例保留，不销毁、不回计数池，否则等级白费。
    const keep = !!(EI && EI.isPersistent && EI.isPersistent(state, stored));
    if (!isRig && !keep) state.equipment[itemId] = (state.equipment[itemId] || 0) + 1;
    if (EI && EI.looksLikeUid(stored) && !keep) EI.remove(state, stored);
    return { ok: true, equip: EqOf(state, itemId), destroyed: isRig && !keep, keptInstance: keep };
  }

  function buildStatus(state, now) {
    const q = state.base.industry.buildQueue || [];
    return q.map((it, idx) => {
      // 顺序队列（2026-12-11）：非队首还没起表，进度恒 0，不读 startedAt。
      const p = q.findIndex(x=>x.unitId===it.unitId)!==idx ? 0 : Core.clamp((now - it.startedAt) / 1000 / it.dur, 0, 1);
      const ship = Data.Ships.shipById(it.shipId);
      return { shipId: it.shipId, name: ship ? ship.name : it.shipId, progress: p, done: it.done, repeat: it.repeat };
    });
  }

  // 军团精通确认/重置时：进行中队列项的时间锚按「已完成比例」重排。
  //   oldSpeed/newSpeed 为各产线 mastery 速度乘区；未变化的产线比值为 1 自动跳过。
  //   newStartedAt = now − (now − oldStartedAt) × (oldSpeed / newSpeed)
  function rebaseMasteryProgress(state, now, oldSp, newSp) {
    if (!state || !state.base || !state.base.industry || !oldSp || !newSp) return;
    const ind = state.base.industry;
    const map = [["smeltQueue","smelt"],["manufactureQueue","manufacture"],["equipQueue","equip"],
      ["boosterQueue","booster"],["inventQueue","smelt_x"],["buildQueue","build"],["moduleQueue","build"]];
    for (const [qk, kind] of map) {
      const q = ind[qk];
      if (!Array.isArray(q) || !q.length) continue;
      const os = Number(oldSp[kind]), ns = Number(newSp[kind]);
      if (!(os > 0) || !(ns > 0)) continue;
      if (Math.abs(os - ns) < 1e-12) continue;
      const ratio = os / ns;
      for (const it of q) {
        if (!it || typeof it.startedAt !== "number") continue;
        if (it.startedAt >= now) continue;          // 尚未起表/排队项：等新配置下起表
        it.startedAt = now - (now - it.startedAt) * ratio;
        if (it.boostMarkAt != null) it.boostMarkAt = now - (now - it.boostMarkAt) * ratio;
      }
    }
  }

  // 只折算本段经过的工作时间，保留已经完成的进度。
  function processWithFuel(state, now, seconds, onWork) {
    if (!Base || !Base.maintenance || !(seconds > 0)) return processAll(state, now);
    const ind = state.base.industry, log = [];
    const _maint0 = Base.maintenance(state);
    const rate = _maint0.hourly / 3600000;
    const drySpeed = _maint0.drySpeed ?? 0.3;
    let cursor = now - seconds * 1000;
    const heads = ["smelt","manufacture","equip","invent","booster","build","module","enhance","equipEnhance"];
    // 超过离线结算上限的时间不产生免费工时。
    const clockSeen = Number.isFinite(Number(state.gameClock)) ? Number(state.gameClock) : state.lastSeen;
    const skip = Math.max(0, cursor - clockSeen);
    function delayHeads(from, until, fraction) {
      for (const key of heads) {
        const q = ind[key + "Queue"];
        if (!q || !q.length) continue;
        lines(state,key);
        const active = q.filter((it,i)=>q.findIndex(x=>x.unitId===it.unitId)===i);
        for (const it of active) it.startedAt += Math.max(0, until - Math.max(from, it.startedAt)) * fraction;
      }
    }
    if (skip > 0) delayHeads(clockSeen, cursor, 1);
    while (cursor < now) {
      const fuel = Math.max(0, Number(state.base.fuel) || 0);
      const speed = fuel > 0 ? 1 : drySpeed;
      const dryAt = rate > 0 ? cursor + fuel / rate : Infinity;
      let end = fuel > 0 ? Math.min(now, dryAt) : now;
      // 若期间可能断油，先在车间下一批完成时结算，覆盖前置排队和首次自产恢复。
      const q = ind.equipQueue;
      if (dryAt < now && q && q.some(it => it.outType === "fuel")) {
        for (const e of lines(state,"equip")) {
          const local = q.filter(it=>it.unitId===e.moduleId);
          if (!local.some(it=>it.outType==="fuel")) continue;
          const head = local[0];
          const dur = processQueue(state,"equip",cursor,Base.powerMult(state),head);
          const left = dur*1000-Math.max(0,cursor-head.startedAt);
          if (Number.isFinite(left)) end=Math.min(end,Math.max(cursor,head.startedAt)+Math.max(1,Math.ceil(left/speed)));
        }
      }
      if (fuel > 0) Base.setFuel(state, end >= dryAt ? 0 : fuel - rate * (end - cursor));
      else delayHeads(cursor, end, 1 - speed);
      // 断油时队首被推迟，按该段实际速度把虚拟完工时间换回真实在岗时间。
      const report = onWork && ((member, start, finish) => {
        const from = Math.max(cursor, end - (end - start) / speed);
        const to = Math.min(end, end - (end - finish) / speed);
        if (to > from) onWork(member, from, to);
      });
      log.push(...processAll(state, end, report));
      cursor = end;
    }
    return log;
  }

  function processAll(state, now, onWork) {
    const pm = (Base && Base.powerMult) ? Base.powerMult(state) : 1;
    const all = [];
    all.push(...processQueue(state, "smelt", now, pm, null, null, null, onWork));
    all.push(...processQueue(state, "manufacture", now, pm, null, null, null, onWork));
    all.push(...processQueue(state, "equip", now, pm, null, null, null, onWork));
    all.push(...processQueue(state, "invent", now, pm, null, null, null, onWork));
    all.push(...processQueue(state, "booster", now, pm, null, null, null, onWork));
    all.push(...processBuildQueue(state, now, null, null, onWork));
    all.push(...processModuleQueue(state, now, null, null, onWork));
    all.push(...processEnhanceQueue(state, now, null, null, onWork));
    all.push(...processEquipEnhanceQueue(state, now, null, null, onWork));
    return all;
  }

  function queueStatus(state, queueType, now) {
    const q = state.base.industry[queueType + "Queue"] || [];
    return q.map((it, idx) => {
      const active = q.findIndex(x=>x.unitId===it.unitId)===idx;
      const p = !active ? 0 : Core.clamp((now - it.startedAt) / 1000 / it.dur, 0, 1);
      return { recipeId: it.recipeId, progress: p, repeat: it.repeat, done: it.done };
    });
  }

  return { shipBuildMultiplier, smeltEquipmentSpeed, availableInstances, changeProductionLayout, repriceLayout, equipmentReputation, componentRecovery, enqueueRecovery, salvageDock, scrapQuote, scrapShip, unitStats, cancelQuote, cancelJob, moveJob, operatorPlan, equipmentPlan, shipBuildQuote, enqueue, cancelSmelt, enqueueFuel, enqueueAmmo, enqueueStudy, boosterSpeedFor, liveDurOf, slowdownsOf, penaltySecOf, boostSecOf, applyStallOf, processWithFuel, processAll, processQueue, processBuildQueue, processModuleQueue, processEnhanceQueue, enhanceEquipment, processEquipEnhanceQueue, buildShip, enqueueModule, enhanceShip, buildEquipment, probeCostOf, fuelCostPlan, ammoCostPlan, componentCostPlan, boosterCostPlan, probeCostPlan, maxBatchesForCost, rebaseMasteryProgress, buildProbe, equipGateLevel, fitEquipment, fitInstance, unfitEquipment, buildStatus, manufactureUsed, queueStatus, canAfford, canAffordWithArt, spend, spendWithArt, gain, dismantleEquipment, dismantlePreview, recoverRate };
});
