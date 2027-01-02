// ================================================================
// 深空星疆 —— UI.Workbench：舱段工作台（独立弹窗）
// 点击舰基页工业舱段（精炼环 / 总装船坞 / 科研舱）后弹出。
// 精炼环 → smelt；总装船坞 → 部件(enqueue manufacture) + 造船(buildShip) 两个子页签（共享总装槽）；科研舱 → invent。
// 复用现有引擎入队契约（enqueue / buildShip / 队列 splice 取消），引擎层零改动。
// 设计确认（2026-11-02）：独立弹窗 + 精炼/制造/发明统一 + 造船并进 + 连续=入队 9999 批+随时取消。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.UI = window.NSK.UI || {};
    window.NSK.UI.Workbench = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.UI = root.NSK.UI || {};
    root.NSK.UI.Workbench = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  let CTX = null;            // { getState, renderView, toast, resIcon, resName, esc, fmt, openItemDetail }
  let cur = null;            // { slotId, type, tab, recipeId, count, overlay }
  let rdOverlay = null;      // 二级「配方详情」弹窗 DOM：盖在工作台之上，独立承载材料表+批量控制，解决右栏详情被挤没
  // ★ 舰船 3D 动态预览（2026-12-17；2026-12-18 改走 assetsFor，支持按系共用素材 + 逐素材几何）：
  //   素材登记表单一真源在 js/ui/ship-fx.js（SHIP_LINE_ASSETS / SHIP_ASSET_BASES），
  //   工作台详情、舰队卡片缩略图 / 动效弹窗、战斗观测共用同一套解析；
  //   没有任何匹配素材的船仍显示原「3D 预览 · 待接入」占位。
  function shipFxAssets(shipId) {
    const SF = window.NSK && window.NSK.UI && window.NSK.UI.ShipFx;
    return (SF && typeof SF.assetsFor === "function") ? SF.assetsFor(shipId) : null;
  }
  let shipFx = null;         // 详情弹窗内唯一的 ShipFx 实例（按需挂载；重渲染/关闭弹窗即 destroy，释放 WebGL 上下文）
  const RD_PREFIX = "workbench:rd";
  const MAX_CONTINUOUS = 1000000; // #81（2027-01-01）：9999 对后期玩家一轮冶炼就见顶，提到 1e6；引擎 repeat 无上限、单 tick MAX_BATCHES=2000 兜底，超大值安全
  // 工业舱段（点击弹出工作台）：精炼环 / 总装船坞 / 科研舱 / 反应实验室（增强剂制造）
  const INDUSTRIAL = { smelt: 1, manufacture: 1, invent: 1, booster: 1, equip: 1 };

  function init(ctx) {
    CTX = ctx;
    // Esc 关闭详情弹窗（优先于主台）；详情窗未开时不拦截，交给 app.js 的其它面板处理。
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && rdIsOpen()) { closeRecipeDetail(); ev.preventDefault(); }
    });
  }
  function state() { return CTX && CTX.getState(); }
  function syncTutorialHighlight() {
    if (!cur?.overlay) return;
    const root = cur.overlay;
    const target = CTX.getTutorialTarget?.();
    const active = target?.kind === "baseModule" && target.moduleType === cur.type && target.stage !== "assign" && target.stage !== "load";
    root.classList.toggle("quest-workbench-target", !!active);
    for (const host of [root,rdOverlay]) host?.querySelectorAll(".quest-workbench-item").forEach(el => el.classList.remove("quest-workbench-item"));
    filterGear(root);
    if (!active) { cur.guideNode=null; return; }
    const key = target.key, st = state(), D = Data();
    const mark = el => {
      if (!el || el.disabled) return;
      el.classList.add("quest-workbench-item");
      const group=el.closest("details.gs");
      if (group && cur.guideNode!==el) {
        if (el.hidden) {
          cur.gearQuery="";
          cur.onlyReady=false;
          root.querySelector(".gs-tools input[type=search]").value="";
          root.querySelector(".gs-tools input[type=checkbox]").checked=false;
          filterGear(root);
        }
        cur.guideNode=el;
        el.hidden=group.hidden=false;
        group.open=true;
        el.scrollIntoView?.({block:"nearest"});
      }
    };
    const action = id => root.querySelector('[data-act="workbench:' + id + '"]');
    const currentTab = cur.tab || (cur.type === "equip" ? "make" : cur.type);
    if (target.workbenchTab && currentTab !== target.workbenchTab) {
      mark(action("tab:"+target.workbenchTab)); return;
    }
    if (key === "smelt" && currentTab !== "smelt") { mark(action("tab:smelt")); return; }
    if (currentTab === "enhance") {
      const mode = key === "equipmentEnhance" ? "equip" : "ship";
      if (mode !== cur.enhMode) { mark(action("enhmode:"+mode)); return; }
      const add = action("add");
      if (add && !add.disabled) mark(add);
      else {
        const cmd = mode === "ship" ? "enhship" : root.querySelector('[data-act^="workbench:enhref:"]') ? "enhref" : "enhsel";
        mark(root.querySelector('[data-act^="workbench:'+cmd+':"]:not(.dis):not(:disabled)'));
      }
      return;
    }
    const cat = key === "fuel" ? "fuel" : target.category;
    if (cat && cat !== equipCat()) { mark(action("cat:"+cat)); return; }
    function matches(id) {
      if (key === "smelt") return id === "smelt_fe_alloy";
      if (key === "fuel") return id === "fuel_t1";
      if (key === "advancedLab") return id === "booster";
      if (key === "component") {
        const out = D.Recipes.COMPONENT.find(r => r.id === id)?.out;
        return D.Ships.SHIPS[target.shipId]?.cost?.[out] > (st.res[out] || 0);
      }
      if (target.choices) return target.choices.includes(id) || D.Recipes.AMMO.some(r => r.id === id && r.tier !== "T2" && target.choices.includes(r.out));
      if (cur.type === "booster") {
        const recipe = (window.BOOSTER_RECIPES || []).find(r => r.id === id);
        const quality = recipe && BEngine().getItem(recipe.itemId)?.quality;
        return !!quality && (key === "boosterMade" || quality === (key === "boosterRefinedMade" ? "r" : "l"));
      }
      if (currentTab !== "ship") return false;
      if (target.shipId) return id === target.shipId;
      if (key === "archDestroyer") return id === "tracer";
      if (key === "industryDestroyer") return id === "miner_destroyer";
      if (key === "industrialCommandCruiser") return id === "dolphin";
      const ship = D.Ships.shipById(id);
      if (!ship || ship.industrialClass || ship.archaeologyScanStrength > 0) return false;
      // #90：与生产引擎同口径，目标高亮不再限定蓝图舰（上方已排除工业/考古舰）
      return key === "combatDestroyer" ? D.Ships.shipClassOf(id) === 2 :
        key === "combatCruiser" && D.Ships.shipClassOf(id) === 3;
    }
    const cards = [...root.querySelectorAll('[data-act^="workbench:sel:"]')].filter(el => matches(el.dataset.act.slice("workbench:sel:".length)));
    const chosen = cards.find(el => el.dataset.act === "workbench:sel:"+cur.recipeId);
    if (chosen) mark(chosen);
    else if (cards.length) mark(cards.find(el => !el.matches(".locked,.dis,[data-status=short]")) || cards[0]);
    else if (currentTab === "ship") mark(action("shipline:all"));
    else if (key === "component") mark(action("compclass:all"));
    else if (cat) mark(action("eqsub:all"));
    else if (cur.type === "booster") {
      const option = boosterCatList().find(c => window.BOOSTER_RECIPES.some(r => bInCat(r,c.id) && matches(r.id)));
      if (option) mark(action("cat:"+option.id));
    }
    if (chosen) {
      mark(action("add"));
      mark(rdOverlay?.querySelector('[data-act="workbench:add"]'));
    }
  }
  function Engine() { return window.NSK.Engine; }
  function Data() { return window.NSK.Data; }
  function Prod() { return window.NSK.Engine && window.NSK.Engine.Production; }
  function Base() { return window.NSK.Engine && window.NSK.Engine.Base; }
  function BEngine() { return window.NSK.Engine && window.NSK.Engine.Booster; }
  function EData() { return (window.NSK.Data && window.NSK.Data.Equipment) || null; }
  // 考古探针制造（S6）：与装备共用「制造车间」，配方取 Data.ArchaeologyContent.PROBES[].craft
  function probeDef(id) { const D = Data(); const AC = D && D.ArchaeologyContent; return AC && AC.probeById ? AC.probeById(id) : null; }
  function probeCraftable() { const D = Data(); const AC = D && D.ArchaeologyContent; return AC && AC.PROBES ? AC.PROBES.filter(p => !!p.craft) : []; }
  // 燃料配方（制造车间 · 燃料分类，对齐 1 代装备工程 fuel 分类）：id ∈ recipes.FUEL 即走 enqueueFuel。
  function fuelRecipe(id) { const R = Data() && Data().Recipes; const L = (R && R.FUEL) || []; return L.find(x => x.id === id) || null; }
  // 弹药配方（制造车间 · 弹药分类，1 代属装备工程 ammunition）：id ∈ recipes.AMMO 即走 enqueueAmmo。
  function ammoRecipe(id) { const R = Data() && Data().Recipes; const L = (R && R.AMMO) || []; return L.find(x => x.id === id) || null; }
  // 产物图标（2026-12-06，唯一出口）：1 代按中文显示名映射表，本作经 Data.IconMap 解析。
  //   传入 null / 未接线时返回空串，卡片自动退化为纯文字（不抛错）。
  function iconOf(p) {
    const D = Data();
    const IM = (D && D.IconMap) ? D.IconMap : null;
    if (!IM || !p) return "";
    return '<span class="wb-ic">' + IM.img(p) + '</span> ';
  }
  function eqName(id) {
    const p = probeDef(id); if (p) return p.name;
    const E = EData(); const e = E && E.byId ? E.byId(id) : null; return e ? e.name : Data().Resources.displayName(id, "未知装备");
  }
  function boosterName(itemId) { const B = BEngine(); const it = B && B.getItem(itemId); return it ? it.name : Data().Resources.displayName(itemId, "增强剂"); }
  // 队列项产出名：精炼 / 发明 / 部件的队列项里存的是**资源内部键**（fe_alloy / struct / bp），
  // 直接上屏会露出英文标识符（玩家反馈「精炼下面还是显示的英文」）。一律过 Resources 显示名，
  // 与配方卡的写法（CTX.resName(r.out)）保持同口径。
  function outName(resId) { return CTX.resName(resId); }
  // 时长 → 可读文案。2026-12-12 舱段拉长到 5/8/12/15 分钟后，原来的 `+"s / 个"` 会吐「900s / 个」；
  // 统一走 Core 的 fmtDur（唯一实现，rng.js:52，⚠️ rng.js 是 **平铺** 挂到 NSK.Core，
  // 不是命名子键 —— 读的是 NSK.Core.fmtDur，写成 Core.Rng.fmtDur 会一直落到兜底分支）。
  // 输出形如 45s / 5m / 8m / 12m / 15m / 45m / 1h50m。
  function durFmt(sec) {
    const C = (window.NSK && window.NSK.Core) ? window.NSK.Core : null;
    if (C && typeof C.fmtDur === "function") return C.fmtDur(sec);
    const n = Math.max(0, Math.round(Number(sec) || 0));
    if (n < 60) return n + "s";
    const m = Math.floor(n / 60), s = n % 60;
    return m + "m" + (s ? s + "s" : "");
  }
  function clampN(n) { return Math.max(1, Math.min(MAX_CONTINUOUS, n | 0 || 1)); }
  function I() { return window.NSK.Engine && window.NSK.Engine.Invention; }
  function isStudy() { return !!cur && cur.type === "invent" && cur.tab === "study"; }
  function isModule() { return !!cur && cur.type === "manufacture" && cur.tab === "module"; }

  function isOpen() { return !!cur; }
  function rdIsOpen() { return !!(rdOverlay && rdOverlay.classList.contains("active")); }
  // 详情弹窗 panel（供 patch/refresh 同步步进器/库存/可负担态），未开返回 null。
  function rdPanel() { return rdIsOpen() ? rdOverlay.querySelector(".wb-rd-panel") : null; }

  // 供 app.js 判定：该舱位是否工业类且已装配（决定是否弹工作台）
  function slotIfIndustrial(st, slotId) {
    const B = Base(); if (!B || !st) return null;
    const slot = B.slotById(st, slotId);
    const inst = slot && B.moduleAt(st, slot.id);   // 折中：工业类型跟随已装舱段，而非槽位原生类型
    if (!slot || !inst || !INDUSTRIAL[inst.type]) return null;
    return slot;
  }

  // detailBuilder：可选，() => html 字符串。由 app.js 传入「舱段明细」HTML，
  // 渲染在工作台弹窗顶部，使工业舱段被点开时原右侧明细也一并呈现（移除右侧常驻面板后的补偿）。
  // 从成员面板「强化舰船」按钮跳转：打开总装船坞并预选增强子页签 + 成员
  function openEnhance(memberId) {
    const st = state();
    if (!st) return;
    const B = Base();
    if (!B) return;
    const insts = (st.base.modules && st.base.modules.installed) || [];
    let slotId = null;
    for (const inst of insts) {
      const slot = B.slotById(st, inst.slotId);
      const m = slot && B.moduleAt(st, slot.id);
      if (slot && m && m.type === "manufacture") { slotId = slot.id; break; }
    }
    if (!slotId) { CTX.toast("总装船坞未安装，无法强化"); return; }
    open(slotId);
    cur.tab = "enhance";
    cur.enhMember = memberId || null;
    // 强化目标是「舰船实例」不是成员：从成员面板跳来时反查其驾驶的船作为预选。
    const mem = memberId ? (st.members || []).find(x => x.id === memberId) : null;
    const si = (mem && Data().Ships.shipInstanceOf) ? Data().Ships.shipInstanceOf(st, mem) : null;
    cur.enhShip = si ? si.id : null;
    cur.enhMode = "ship";   // 成员面板按钮固定落在「舰船」段，装备段用页内切换进入
    cur.enhRef = null;
    cur.recipeId = null;
    render();
  }

  function open(slotId, detailBuilder) {
    const st = state();
    const slot = slotIfIndustrial(st, slotId);
    if (!slot) return;
    // ⚠️ 同一时刻只允许一个工作台。旧实现直接重建 cur 并 ensureOverlay 新建 DOM，
    //    旧 overlay 既不 close 也不从 DOM 移除 → 每点一个工业舱段就叠一层（实测连点
    //    精炼环→反应实验室→制造车间后 DOM 里有 3 个 .wb-overlay）。
    //    后果：① 点 × 只关最上面那个，玩家会看到「关了还开着」；② 残留 overlay 的明细
    //    容器一直留在文档里，全局选择器/点按命中会命中旧内容（station_selftest 因此长期假红）。
    if (cur && cur.overlay) close();
    const instType = (Base().moduleAt(st, slotId) || {}).type;
    cur = {
      slotId: slotId, type: instType,
      // 科研舱双子页签：效率研究（默认）/ 图纸合成。总装船坞沿用 component/ship。
      tab: instType === "manufacture" ? "component" : instType === "invent" ? "study" : null,
      shipLine: null,         // 造船子页签当前「线」（null = 默认护盾激光系；照 1 代 SHIP_ASSEMBLY_LINES）
      compClass: null,        // 部件子页签当前舰级（null = 默认护卫部件；照 1 代 SHIP_COMPONENT_CLASSES）
      boosterCat: null,       // 反应实验室当前分类（null = 取第一个有配方的分类）
      equipCat: null,         // 制造车间当前分类（高槽/中槽/低槽/改装件）
      equipSub: null,         // 制造车间二级子标签（功能类别 / 改装件系列；null = 「全部」）
      equipSub2: null,        // 制造车间三级子标签（仅武器 / 护盾 / 维修三处；null = 「全部」）
      dcnt: {},               // 拆解回收页：每装备选中的拆解数量 { equipId: n }
      studyTier: 0,            // 0 = 全部；1..5 = 按蓝图档位筛选
      studyQuery: "",          // 蓝图名 / key 搜索
      studyDir: "me",          // me | te
      recipeId: null, count: 1, overlay: null, enhMember: null,   // enhMember: 强化装备子页签的成员 id（装备段按成员列实例）
      enhShip: null,             // 强化舰船页选中的船实例 id（等级挂船实例，目标是船不是成员）
      enhMode: "ship", enhRef: null,   // 强化页签内切换：ship=舰船 / equip=装备；enhRef=选中装备实例 uid
      rigTarget: null,         // 改装件强化页：选中的 itemId
      rigFocus: null,          // 改装件强化页：焦点系列（null = 不指定，全池随机）
      detailBuilder: typeof detailBuilder === "function" ? detailBuilder : null,
    };
    ensureOverlay();
    cur.overlay.addEventListener("input", e => {
      if (e.target.matches(".wb-recovery-count")) updateRecovery(cur.overlay);
    });
    render();
    show();
  }

  function close() {
    cur?.cancelDialog?.remove();
    closeRecipeDetail();   // 主台关闭时详情弹窗一并收走，杜绝悬空
    if (cur && cur.overlay && cur.overlay.parentNode) cur.overlay.parentNode.removeChild(cur.overlay);
    cur = null;
  }

  function countInput() {
    return '<input class="wb-count" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="批次或次数" value="' + cur.count + '">';
  }

  function bindCountInput(root) {
    root.addEventListener("focusin", e => {
      if (e.target.matches("input.wb-count")) e.target.select();
    });
    root.addEventListener("input", e => {
      const field = e.target;
      if (!cur || !field.matches("input.wb-count") || e.isComposing) return;
      const digits = field.value.normalize("NFKC").replace(/[^0-9]/g, "");
      const value = digits ? String(Math.min(MAX_CONTINUOUS, Number(digits))) : "";
      if (field.value !== value) field.value = value;
      cur.count = clampN(Number(value));
      patch("count");
    });
    root.addEventListener("focusout", e => {
      if (cur && e.target.matches("input.wb-count")) e.target.value = String(cur.count);
    });
    root.addEventListener("keydown", e => {
      if (!e.target.matches("input.wb-count") || e.isComposing || e.key !== "Enter") return;
      e.preventDefault();
      e.stopPropagation();
      e.target.blur();
    });
  }

  function ensureOverlay() {
    if (cur.overlay && cur.overlay.parentNode) return;
    const ov = document.createElement("div");
    ov.className = "wb-overlay";
    ov.setAttribute("data-wb-overlay", "1");
    ov.addEventListener("click", function (e) { if (e.target === ov) close(); });
    // 蓝图搜索：只重建网格，绝不整面板 render —— 否则输入框失焦、光标归零，无法连续输入。
    // 与 refresh() 的「每秒只就地更新动态片段」纪律一致。
    ov.addEventListener("input", function (e) {
      if (e.target.closest?.(".gs-tools")) {
        if (e.target.type==="search") cur.gearQuery=e.target.value;
        else cur.onlyReady=e.target.checked;
        filterGear(ov);
        const grid=ov.querySelector(".wb-recipes");
        if(grid) grid.scrollTop=0;
        return;
      }
      if (!e.target || e.target.id !== "ivq" || !isStudy()) return;
      cur.studyQuery = e.target.value;
      const box = ov.querySelector(".wb-recipes");
      if (box) box.innerHTML = studyCards();
      const cnt = ov.querySelector(".iv-catcount");
      if (cnt) cnt.textContent = "共 " + studyList().length + " 张 · 当前 " + studyVisible().length + " 张";
      const panel = ov.querySelector(".wb-panel");
      if (panel) updateRecipeAffordability(panel);
    });
    bindCountInput(ov);
    document.body.appendChild(ov);
    cur.overlay = ov;
  }

  function show() { if (cur && cur.overlay) cur.overlay.classList.add("active"); }

  // ---------- 数据 ----------
  function recipeTable() {
    const R = Data().Recipes;
    if (isStudy()) return [];                 // 效率研究页不消费 Recipes 表，走 studyCards()
    if (isRigTab() || isDecodeTab()) return [];   // 改装件强化 / 芯片解码页不消费配方表，各走自己的面板
    if (cur.type === "smelt") return R.SMELT;
    if (cur.type === "invent") return R.INVENT;
    if (cur.type === "booster") return (window.BOOSTER_RECIPES || []);
    if (cur.type === "equip") {
      if (cur.tab === "dismantle") return [];
      if (equipCat() === "ammo") return R.AMMO || [];       // 2026-12-06：弹药迁入制造车间
      if (equipCat() === "fuel") return R.FUEL || [];
      const E = EData(); return E ? equipCraftPool(equipCat()) : [];
    }
    if (cur.type === "manufacture" && cur.tab === "component") return R.COMPONENT;
    return [];
  }

  // 增强剂分类：与 1 代 BOOSTER_CATEGORY_META 同源（采矿/考古/采气/冶炼/舰船工程/装备制造/
  // 增幅剂制造/战斗武器/战斗维修/技能训练），只保留本作真有配方的分类。
  // ⚠️ 个别配方的 category 是数组（如精密配给剂同时作用于 ship+equipment），双侧都要计入。
  const bInCat = (r, id) => [].concat(r.category || []).indexOf(id) >= 0;
  function boosterCatList() {
    const META = window.BOOSTER_CATEGORY_META || [];
    const R = window.BOOSTER_RECIPES || [];
    return META.map(m => ({ id: m.id, name: m.name, n: R.filter(r => bInCat(r, m.id)).length }))
      .filter(c => c.n > 0);
  }
  function boosterCat() {
    const list = boosterCatList();
    if (!list.length) return null;
    return list.some(c => c.id === cur.boosterCat) ? cur.boosterCat : list[0].id;
  }

  function headStats() {
    const st = state();
    const B = Base();
    const plan = Data().Ships.bodyLevelPlan(st.base.bodyLevel);
    const durMult = isShipTab() ? Prod().shipBuildMultiplier(st, cur.slotId) : B.queueDurationMultiplier(st, cur.type, cur.slotId);
    const {used,total} = Prod().unitStats(st,cur.type,cur.slotId);
    // 床位数标题取「该格已装舱段的显示名」：装了 2 级精炼环就写「研习精炼环」，
    // 不能退回 1 级族名（moduleSpec(cur.type)），否则玩家看不出这格已经升级过。
    const inst0 = (B.moduleAt && cur.slotId) ? B.moduleAt(st, cur.slotId) : null;
    const bedName = (inst0 && inst0.name) || (Data().Ships.moduleSpec(cur.type) || {}).name || cur.type;
    return { name: bedName, used: used, total: total, speedPct: Math.round((1 - durMult) * 100) };
  }

  function jobs() {
    const st = state();
    const ind = st.base.industry;
    if (cur.type === "smelt")
      return (ind.smeltQueue || []).map((j, i) => ({ qk: "smeltQueue", i: i, it: j, out: (j.outType === "componentRecovery" ? "拆解 · " : "") + outName(j.out) }));
    if (cur.type === "invent")
      return (ind.inventQueue || []).map((j, i) => ({
        qk: "inventQueue", i: i, it: j,
        // study 项的 out 是 ASCII 标记 "study"，显示名由数据表实时派生（不写进存档、不露裸 key）
        out: (j.outType === "study" && I()) ? I().labelFor(j.studyKey, j.studyDir) : outName(j.out),
      }));
    if (cur.type === "booster")
      return (ind.boosterQueue || []).map((j, i) => ({ qk: "boosterQueue", i: i, it: j, out: boosterName(j.out) }));
    if (cur.type === "equip")
      return (ind.equipQueue || []).map((j, i) => {
        // 弹药（2026-12-06 迁入本队列）：T1 的 outType 是 "res"、T2 是 "ammoStack"，
        // 单看 outType 分不出弹药 → 先按 recipeId 查 AMMO 表，避免显示成裸 key。
        const am = ammoRecipe(j.recipeId);
        return {
          qk: "equipQueue", i: i, it: j, ammo: am,
          out: (j.outType === "fuel") ? "燃料"
            : am ? ((am.name || "弹药") + " · " + (am.tier === "T2" ? "T2" : "T1"))
            : eqName(j.out),
        };
      });
    const list = [];
    (ind.manufactureQueue || []).forEach((j, i) => list.push({ qk: "manufactureQueue", i: i, it: j, out: outName(j.out) }));
    (ind.buildQueue || []).forEach((j, i) => {
      const s = Data().Ships.shipById(j.shipId);
      list.push({ qk: "buildQueue", i: i, it: j, out: s ? s.name : j.shipId });
    });
    (ind.moduleQueue || []).forEach((j, i) => {
      const d = Data().Ships.moduleSpec(j.moduleType);
      list.push({ qk: "moduleQueue", i: i, it: j, out: d ? d.name : j.moduleType });
    });
    (ind.enhanceQueue || []).forEach((j, i) => {
      const s = Data().Ships.shipById(j.shipId);
      const Fl = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Fleet : null;
      const inst = j.shipUid ? ((state() && state().ships) || []).find(x => x && x.id === j.shipUid) : null;
      const nm = (inst && inst.customName) ? inst.customName : (s ? s.name : "?");
      list.push({ qk: "enhanceQueue", i: i, it: j, out: nm + (Fl && j.shipUid ? " " + Fl.label(j.shipUid) : "") + " 强化 Lv" + j.fromLevel + "→" + j.toLevel });
    });
    (ind.equipEnhanceQueue || []).forEach((j, i) => {
      const m = (state() && state().members) ? state().members.find(x => x.id === j.memberId) : null;
      const EI = (window.NSK && window.NSK.Core) ? window.NSK.Core.EquipInstances : null;
      const def = EI ? EI.defOf(j.itemId) : null;
      list.push({ qk: "equipEnhanceQueue", i: i, it: j, out: (m ? m.name + " 的" : "仓库 · ") + (def ? def.name : Data().Resources.displayName(j.itemId, "待强化装备")) + " 强化 Lv" + j.fromLevel + "→" + j.toLevel });
    });
    return list;
  }

  function recipeOutName(recipeId) {
    if (isStudy()) {
      const M = I(), b = M && M.blueprintByKey(recipeId);
      return (cur.studyDir === "te" ? "时间效率" : "材料效率") + " · " + (b ? b.name : "未知蓝图");
    }
    if (cur.type === "manufacture" && cur.tab === "ship") {
      const s = Data().Ships.shipById(recipeId); return s ? s.name : Data().Resources.displayName(recipeId, "未知配方");
    }
    if (isModule()) {
      const d = Data().Ships.moduleSpec(recipeId); return d ? d.name : Data().Resources.displayName(recipeId, "未知配方");
    }
    if (cur.type === "equip") {
      const am = ammoRecipe(recipeId);       // 2026-12-06：弹药迁入制造车间
      if (am) return (am.name || "弹药") + " · " + (am.tier === "T2" ? "T2" : "T1") + " ×" + am.qty;
      const fr = fuelRecipe(recipeId);
      if (fr) return (fr.name || "燃料单元") + " · 燃料 +" + fr.qty;
      const pr = probeDef(recipeId);
      return eqName(recipeId) + (pr && pr.craft ? " ×" + (pr.craft.batch || 1) + " 支" : " ×1");
    }
    if (cur.type === "booster") {
      const it = BEngine() && BEngine().getItem(recipeId);
      const r = it || (recipeTable().find(x => x.id === recipeId)) || {};
      return (it ? it.name : (r.name || Data().Resources.displayName(recipeId, "增强剂"))) + " ×" + ((r.output && r.output.qty) || 1);
    }
    const r = recipeTable().find(x => x.id === recipeId);
    return r ? ((r.name || CTX.resName(r.out)) + (r.qty > 1 ? " ×" + r.qty : "")) : Data().Resources.displayName(recipeId, "未知配方");
  }

  // ---------- 渲染 ----------
  // ★ 2026-12-22 原料持有量统一出口：`art:` 前缀 = 考古文物（校准基体），真值在
  //   state.archaeology.artifacts，不镜像进 state.res（与 app.js archStock、Production.canAffordWithArt 同口径）。
  //   首帧明细 / 每秒实时刷新 / 可产批数 / 通用材料清单都走这里，避免再出现「持 0」误报。
  function stockOf(st, k) {
    if (typeof k === "string" && k.startsWith("gear:")) return (st.equipment || {})[k.slice(5)] || 0;
    if (typeof k === "string" && k.indexOf("art:") === 0) {
      return (((st && st.archaeology) || {}).artifacts || {})[k.slice(4)] || 0;
    }
    return ((st && st.res) || {})[k] || 0;
  }

  // 通用「材料清单」渲染：每种原料附带当前库存持有量（用户需求：配方卡显示有多少原料）。
  // 数据键与入队/结算同口径，数值取自 state()。
  // showStock=false 时仅显示需求（拆解回收的「预计回收」行是产出语义，不显示持有量，避免误读成需求）。
  function inStr(obj, showStock) {
    const st = state();
    const show = showStock !== false;   // 默认显示库存
    return Object.entries(obj).map(([k, v]) => {
      const have = stockOf(st, k);
      const short = show && have < v;
      const stock = show
        ? '<i class="wb-stock">持 ' + CTX.fmt(Math.floor(have)) + '</i>'
        : '';
      return '<span class="wb-io' + (short ? " short" : "") + (show ? '" data-sk="' + k + '" data-need="' + v + '"' : '"') + '>'
        + '<span class="wb-ic">' + CTX.resIcon(k) + '</span>' + CTX.resName(k) + ' <b>×' + CTX.fmt(v) + '</b>' + stock + '</span>';
    }).join(" ");
  }

  // 当前选中配方的「单批成本」，六类队列统一入口（必须与入队/结算同口径，否则可产批数会骗人）：
  //  · 精炼 / 发明 / 部件 → Recipes[].in
  //  · 造船               → Ships[].cost
  //  · 增强剂             → Booster.craftCost（planetary:/gas:/special: 已重映射到本作资源键）
  //  · 装备               → Booster.discountedCost(..., "equip")：buildEquipment 就是按折扣后扣料的
  function unitCost(recipeId) {
    if (!recipeId) return null;
    if (isStudy()) {
      const M = I(), b = M && M.blueprintByKey(recipeId);
      return b ? studyCostOf(b) : null;   // 每循环（2000×tier − 减免扩容）星币 + tier 个解析矩阵
    }
    const st = state();
    if (cur.type === "booster") {
      const q = Prod().boosterCostPlan(st, recipeId,cur.slotId);
      return q ? q.first : null;
    }
    if (cur.type === "equip") {
      // 弹药（2026-12-06）：与 Production.enqueueAmmo 同报价链（配给剂折扣 → 蓝图 ME），
      // 否则「最多制造 N 批」会按未折扣价算，与真实扣料不符。
      const am = ammoRecipe(recipeId);
      if (am) { const q = Prod().ammoCostPlan(st, recipeId,cur.slotId); return q ? q.first : (am.in || {}); }
      const fr = fuelRecipe(recipeId);
      if (fr) { const q = Prod().fuelCostPlan(st, recipeId,cur.slotId); return q ? q.first : (fr.in || {}); }
      if (probeDef(recipeId)) { const q = Prod().probeCostPlan(st, recipeId,cur.slotId); return q ? q.first : Prod().probeCostOf(recipeId); }
      const E = EData();
      const eq = E && E.byId ? E.byId(recipeId) : null;
      if (!eq) return null;
      const B = BEngine();
      return Prod().equipmentPlan(st,eq,cur.slotId).first;
    }
    if (cur.type === "manufacture" && cur.tab === "ship") {
      const S = Data().Ships;
      const s = S.shipById(recipeId);
      // ★ A4：与 Production.buildShip 同口径，含 materialCost（加密数据/深层数据）
      return s ? Prod().shipBuildQuote(st,recipeId,s,cur.slotId) : null;
    }
    if (cur.type === "manufacture" && cur.tab === "component") {
      const q = Prod().componentCostPlan(st, recipeId,cur.slotId);
      return q ? q.first : null;
    }
    if (isModule()) {
      const d = Data().Ships;
      const cost = d.moduleBuildCost(recipeId);
      if (!cost) return null;
      const B = BEngine();
      return (B && B.discountedCost) ? B.discountedCost(state(), cost, "ship") : cost;
    }
    const r = recipeTable().find(function (x) { return x.id === recipeId; });
    return r ? (cur.type==="smelt"?Prod().operatorPlan(st,r.in||{},"smelt",cur.slotId).first:r.in||{}) : null;
  }

  function costPlan(recipeId) {
    const st = state(), P = Prod();
    if (cur.type === "booster") return P.boosterCostPlan(st, recipeId,cur.slotId);
    if (cur.type === "equip") {
      if (ammoRecipe(recipeId)) return P.ammoCostPlan(st, recipeId,cur.slotId);
      if (fuelRecipe(recipeId)) return P.fuelCostPlan(st, recipeId,cur.slotId);
      if (probeDef(recipeId)) return P.probeCostPlan(st, recipeId,cur.slotId);
      const eq=EData()?.byId(recipeId); if(eq) return P.equipmentPlan(st,eq,cur.slotId);
    }
    if (cur.type === "manufacture" && cur.tab === "component") return P.componentCostPlan(st, recipeId,cur.slotId);
    if(cur.type==="smelt"){ const r=recipeTable().find(x=>x.id===recipeId); if(r) return P.operatorPlan(st,r.in||{},"smelt",cur.slotId); }
    const cost = unitCost(recipeId);
    return cost ? { base: cost, rate: 0, first: cost } : null;
  }

  // 按现有库存算「还能排几批」：floor(min(库存 / 单批成本))。
  // 等价于原批量制造弹窗的 batchMaxCount（该弹窗已于 2026-11-03 并入本工作台后删除）。
  function inputLimit(eq, st) {
    const input = eq && eq.inputEquipment;
    return input ? Math.floor(((st.equipment || {})[input.itemId] || 0) / input.quantity) : Infinity;
  }
  function maxBatches(cost, plan) {
    if (!cost) return 0;
    const st = state();
    const limit = cur.type === "equip" ? inputLimit(EData().byId(cur.recipeId), st) : Infinity;
    if (plan && Prod().maxBatchesForCost) return Math.min(limit, Prod().maxBatchesForCost(st, plan.base, plan.rate, plan.mrate));
    let m = Infinity;
    for (const k in cost) {
      const need = cost[k];
      if (!need) continue;
      const have = stockOf(st, k);
      m = Math.min(m, Math.floor(have / need));
    }
    return m === Infinity ? 0 : Math.min(m, limit);
  }

  // 步进器下方的可产批数提示。**只提示、不 clamp**：
  // 「连续」的语义是「一直排到材料耗尽」（引擎 processQueue 逐批 canAfford + spend，料不够自动停队），
  // 若把 count 钳到可产批数，连续就退化成「一次性 ×N」，玩家补料后还得再点一次。
  function capText() {
    const noun = isStudy() ? "次研究" : "批";
    if (!cur.recipeId) return "选择" + (isStudy() ? "蓝图" : "配方") + "后显示可产" + noun;
    const plan = costPlan(cur.recipeId);
    const mx = plan ? maxBatches(plan.first, plan) : 0;
    return mx > 0 ? "按当前材料 · 最多 <b>" + mx + "</b> " + noun : "材料不足，无法排产";
  }

  // 是否走「左明细栏 + 配方网格 + 右明细面板」三段式（标准配方类：精炼/发明/部件/造船/增强剂/装备制造）。
  // 研究、拆解回收、强化舰船各自有独立布局，不走此分支。
  function isRecipeDetailType() {
    const isDismantle = (cur.type === "equip" && cur.tab === "dismantle");
    const isEnhance = (cur.type === "manufacture" && cur.tab === "enhance");
    return !isStudy() && !isDismantle && !isEnhance;
  }

  // 蓝图来源直接反查商店、考古地点和货柜掉落表，展示结果与实际发放配置同源。
  function blueprintTarget() {
    const id = cur.recipeId;
    if (!id) return null;
    if (cur.type === "manufacture" && cur.tab === "ship") {
      const Ship = Data().Ships;
      return Ship && Ship.shipNeedsBlueprint && Ship.shipNeedsBlueprint(id) ? { kind: "ship", id: id } : null;
    }
    if (isModule() && Data().Ships && Data().Ships.isTier2Key && Data().Ships.isTier2Key(id)) return { kind: "modulebp", id: id };
    if (cur.type === "equip" && cur.tab !== "dismantle" && !ammoRecipe(id) && !fuelRecipe(id) && !probeDef(id)) {
      const Eq = EData(), eq = Eq && Eq.byId ? Eq.byId(id) : null;
      if (eq && eq.requiresBlueprint) return { kind: "equip", id: id };
    }
    if (cur.type === "booster") {
      const B = BEngine(), r = B && B.getRecipe(id);
      if (r && r.requiresBlueprint) return { kind: "booster", id: id };
    }
    return null;
  }
  function blueprintSourceHtml() {
    const target = blueprintTarget();
    if (!target) return "";
    const N = window.NSK || {}, D = Data(), st = state();
    const sources = [];
    const FSE = N.Engine && N.Engine.FactionShop;
    const facData = D && D.Factions;
    const shopItems = FSE && FSE.items ? FSE.items() : [];
    shopItems.forEach(function (item) {
      if (item.kind !== target.kind || item.id !== target.id) return;
      const fac = facData && facData.factionById ? facData.factionById(item.factionId) : null;
      const curMeta = FSE.curMeta ? FSE.curMeta(item.currency) : null;
      const price = FSE.priceOf ? FSE.priceOf(st, item) : item.price;
      const currency = (curMeta && curMeta.name) || (item.currency === "credits" ? "星币" : item.currency === "lp" ? "功勋" : (item.currency || "货币"));
      const details = ["当前售价 " + CTX.fmt(price) + " " + currency];
      if (item.relMin > 0) details.push("声望 ≥ " + (FSE.relText ? FSE.relText(item.relMin) : CTX.fmt(item.relMin)));
      if (item.kind === "ship" || item.kind === "modulebp" || item.bodyLevel > 0) details.push("舰基核心 Lv." + (item.bodyLevel + 1));
      if (item.reqMat && item.reqMat.qty > 0) details.push(CTX.resName(item.reqMat.key) + " ×" + CTX.fmt(item.reqMat.qty));
      sources.push({ type: "shop", label: (fac ? fac.name : item.factionId) + " · 势力商店", detail: details.join(" · "), factionId: item.factionId, category: item.kind });
    });

    const AC = D && D.ArchaeologyContent;
    if (AC && Array.isArray(AC.LOCATIONS)) AC.LOCATIONS.forEach(function (loc) {
      let found = false;
      if (target.kind === "equip") found = (loc.equipmentBlueprints || []).includes(target.id);
      if (target.kind === "booster") found = (loc.boosterBlueprints || []).includes(target.id);
      if (found) {
        const band = Object.keys(AC.TIER_BY_BAND).find(k => AC.TIER_BY_BAND[k] === loc.tier);
        const names = D.Archaeology?.SITE_NAMES?.[band] || [];
        sources.push({
          type: "archaeology",
          label: D.Archaeology?.TIER_LABEL?.[band] || "遗址 " + loc.tier,
          detail: "遗址等级 " + loc.level + (names.length ? " · " + names.join("、") : "")
        });
      }
    });

    const Cargo = N.Engine && N.Engine.Cargo;
    const cargoNames = { S: "小型货柜", M: "中型货柜", L: "大型货柜", XL: "超大型货柜" };
    if (Cargo && Cargo.infoOf) ["S", "M", "L", "XL"].forEach(function (size) {
      const info = Cargo.infoOf(size, st);
      const pool = (info && info.blueprints) || [];
      const found = pool.some(function (bp) {
        return target.kind === "equip" ? bp.id === "blueprint:" + target.id
          : target.kind === "booster" ? (bp.id === target.id || bp.id === "booster:" + target.id) : false;
      });
      if (found) sources.push({ type: "cargo", label: "战斗掉落 · " + cargoNames[size] + "（" + size + "）", detail: "开启货柜" });
    });

    let owned = false;
    if (target.kind === "equip") owned = !!(EData() && EData().hasBlueprint && EData().hasBlueprint(st, target.id));
    else if (target.kind === "ship") owned = (st.ownedBlueprints || []).includes(target.id);
    else if (target.kind === "modulebp") owned = !!(D.Ships.hasTier2Blueprint && D.Ships.hasTier2Blueprint(st, target.id));
    else if (target.kind === "booster") owned = (st.ownedBlueprints || []).includes("booster:" + target.id);
    let h = '<div class="wb-sec">蓝图来源</div><div class="wb-blueprint-sources">'
      + '<div class="wb-blueprint-state ' + (owned ? "owned" : "locked") + '">' + (owned ? "✓ 已拥有蓝图" : "🔒 尚未解锁蓝图") + '</div>';
    if (!sources.length) h += '<div class="wb-blueprint-source">当前资料未登记具体获取位置。</div>';
    sources.forEach(function (src) {
      h += '<div class="wb-blueprint-source"><b>' + CTX.esc(src.label) + '</b>'
        + (src.detail ? '<span>' + CTX.esc(src.detail) + '</span>' : '') + '</div>';
    });
    const shopSources = sources.filter(function (src) { return src.type === "shop"; });
    shopSources.forEach(function (shop) {
      h += '<button type="button" class="sm wb-blueprint-go" data-act="blueprintSource:shop:' + CTX.esc(shop.factionId) + ':' + CTX.esc(shop.category) + '">前往' + CTX.esc(shop.label) + ' ›</button>';
    });
    if (sources.some(function (src) { return src.type === "archaeology"; })) h += '<button type="button" class="sm wb-blueprint-go" data-act="blueprintSource:archaeology">前往考古 ›</button>';
    if (sources.some(function (src) { return src.type === "cargo"; })) h += '<button type="button" class="sm wb-blueprint-go" data-act="tab:warehouse">前往仓库 ›</button>';
    return h + '</div>';
  }

  // 单张配方卡的「门禁 + 可负担」状态，渲染与每秒刷新共用，避免两处各算一遍漂移。
  // 同一次绘制/刷新只扫描一次库存。加入队列时仍按所选 UID 重新核验。
  function hasEquipmentInput(eq, st) {
    if (inputLimit(eq, st) > 0) return true;
    if (eq.inputEquipment.quantity !== 1) return false;
    cur.availableGearIds ??= new Set(Prod().availableInstances(st).map(e => e.itemId));
    return cur.availableGearIds.has(eq.inputEquipment.itemId);
  }
  function cardState(id) {
    const st = state();
    let can = false, gateOk = true, gateText = "";
    if (isStudy()) {
      const M = I(), bp = M && M.blueprintByKey(id);
      gateOk = !!(bp && M.isUnlocked(st, bp));
      gateText = gateOk ? "" : "科研 Lv" + (bp ? bp.gate : "?") + " 解锁";
      can = gateOk && Prod().canAfford(st.res, studyCostOf(bp));
    } else if (cur.type === "manufacture" && cur.tab === "ship") {
      const s = Data().Ships.shipById(id);
      // 蓝图门禁（2026-11-28 势力商店）：与 Production.buildShip 同口径，表外舰船放行。
      const Sd = Data().Ships;
      const bpOk = !Sd.shipNeedsBlueprint || !Sd.shipNeedsBlueprint(id)
        || (st.ownedBlueprints || []).includes(id);
      const lvOk = !!(s && Sd.canBuildAt(s.id, st.base.bodyLevel));
      gateOk = lvOk && bpOk;
      gateText = !lvOk ? "需核心 Lv" + (s ? s.bodyLevelReq + 1 : "?") : (!bpOk ? "需蓝图（势力商店）" : "");
      // ★ A4：与 Production.buildShip 同口径，含 materialCost
      const fullCost = s ? Prod().shipBuildQuote(st,id,s,cur.slotId) : {};
      can = gateOk && Prod().canAfford(st.res, fullCost);
    } else if (isModule()) {
      const S = Data().Ships;
      const def = S.moduleSpec(id);
      const cost = unitCost(id);
      // 2026-12-15：28 型 2 级全部需先买断蓝图（19 势力型 + 9 拓殖议会 II 型），且舰基星堡
      const isT2 = !!(def && def.tier === 2);
      const bpOk = !isT2 || (S.hasTier2Blueprint ? S.hasTier2Blueprint(st, id) : false);
      const lvOk = !isT2 || (st.base.bodyLevel || 0) >= (S.TIER2_BODY_LEVEL_REQ || 0);
      gateOk = !!(def && cost && bpOk && lvOk);
      gateText = !bpOk ? "需 2 级蓝图（势力商店）"
        : !lvOk ? "需母舰核心 Lv.2"
          : gateOk ? "" : "配方不可用";
      can = gateOk && Prod().canAfford(st.res, cost);
    } else if (cur.type === "equip") {
      const am = ammoRecipe(id);              // 2026-12-06：弹药迁入制造车间
      const fr = fuelRecipe(id);
      const pr = probeDef(id);
      if (am) {
        // 与 Production.enqueueAmmo 完全同口径：等级 → 配给剂折扣 → 蓝图 ME，再判可负担
        const gate = Prod().equipGateLevel(am.level || 1);
        const lvOk = st.base.bodyLevel >= gate;
        gateOk = lvOk;
        gateText = lvOk ? "" : "需核心 Lv" + (gate + 1);
        const quote = Prod().ammoCostPlan(st, id,cur.slotId);
        can = gateOk && quote && Prod().canAfford(st.res, quote.first);
      } else if (fr) {
        // 等级门禁（1 代 fuel_t1/t2/t3 level 1/20/55 → 核心 Lv1/1/3），与 enqueueFuel 同口径。
        const gate = Prod().equipGateLevel(fr.level || 1);
        const lvOk = st.base.bodyLevel >= gate;
        gateOk = lvOk;
        gateText = lvOk ? "" : "需核心 Lv" + (gate + 1);
        const quote = Prod().fuelCostPlan(st, id,cur.slotId);
        can = gateOk && quote && Prod().canAfford(st.res, quote.first);
      } else if (pr && pr.craft) {
        const gate = Prod().equipGateLevel(pr.level);
        const lvOk = st.base.bodyLevel >= gate;
        gateOk = lvOk;
        gateText = lvOk ? "" : "需核心 Lv" + (gate + 1);
        const quote = Prod().probeCostPlan(st, id,cur.slotId);
        can = gateOk && quote && Prod().canAfford(st.res, quote.first);
      } else {
        const E = EData(); const eq = E && E.byId ? E.byId(id) : null;
        if (!eq) { gateOk = false; gateText = "—"; can = false; }
        else {
          const gate = Prod().equipGateLevel(eq.level);
          const lvOk = st.base.bodyLevel >= gate;
          const bpOk = !eq.requiresBlueprint || (E.hasBlueprint && E.hasBlueprint(st, id));
          const repLocked = Prod().equipmentReputation(st, eq).length > 0;
          gateOk = lvOk && bpOk && !repLocked;
          gateText = !lvOk ? "需核心 Lv" + (gate + 1) : (!bpOk ? "需蓝图" : repLocked ? "声望不足" : "");
          // 改装件吃校准基体（`art:` 前缀键）：必须用含文物的判定，否则这些装备恒显示「材料不足」
          can = gateOk && hasEquipmentInput(eq, st) && (Prod().canAffordWithArt ? Prod().canAffordWithArt(st, eq.cost || {}) : Prod().canAfford(st.res, eq.cost || {}));
        }
      }
    } else if (cur.type === "manufacture" && cur.tab === "component") {
      const r = recipeTable().find(function (x) { return x.id === id; });
      gateOk = !!(r && (r.bodyLevelReq == null || st.base.bodyLevel >= r.bodyLevelReq));
      gateText = gateOk ? "" : "需舰基 Lv" + (r ? r.bodyLevelReq + 1 : "?");
      const quote = Prod().componentCostPlan(st, id,cur.slotId);
      can = gateOk && quote && Prod().canAfford(st.res, quote.first);
    } else if (cur.type === "booster") {
      const B = BEngine(); const r = B && B.getRecipe(id);
      const quote = Prod().boosterCostPlan(st, id,cur.slotId);
      gateOk = !!(r && (!r.requiresBlueprint || (st.ownedBlueprints || []).includes("booster:" + id)));
      gateText = gateOk ? "" : "需蓝图";
      can = gateOk && quote && Prod().canAfford(st.res, quote.first);
    } else {
      const r = recipeTable().find(function (x) { return x.id === id; });
      gateOk = !!(r && (r.bodyLevelReq == null || st.base.bodyLevel >= r.bodyLevelReq));
      gateText = gateOk ? "" : "需舰基 Lv" + (r ? r.bodyLevelReq + 1 : "?");
      can = gateOk && r && Prod().canAfford(st.res, r.in);
    }
    return { can: can, gateOk: gateOk, gateText: gateText };
  }

  // 已拥有该产物数量（1 代卡片「库存 N」口径）：资源走 st.res[out]，舰船/装备/增强剂走各自库存。
  function ownedOf(id) {
    const st = state();
    if (cur.type === "manufacture" && cur.tab === "ship") {
      return (st.ships || []).filter(function (s) { return s.shipId === id; }).length;
    }
    if (isModule()) {
      // 按配方键计数：2 级舱段的 type 仍是 1 级类型，按 type 数会把整族算进「库存」
      return (st.base.modules.owned || []).filter(function (m) { return Data().Ships.moduleKeyOf(m) === id; }).length;
    }
    if (cur.type === "equip") {
      // 资源计数包含两档弹药，使用仓库的分档口径。
      const am = ammoRecipe(id);
      if (am) return CTX.ammoStockOf(st, am.out + (am.tier === "T2" ? "@t2" : ""));
      if (fuelRecipe(id)) return (st.base && typeof st.base.fuel === "number") ? st.base.fuel : ((st.res && st.res.fuel) || 0);
      if (probeDef(id)) return ((st.archaeology && st.archaeology.probes && st.archaeology.probes[id]) || 0);
      return (st.equipment && st.equipment[id]) || 0;
    }
    if (cur.type === "booster") {
      const r = (window.BOOSTER_RECIPES || []).find(function (x) { return x.id === id; });
      const itemId = r && r.itemId;
      return itemId ? BEngine().inventoryCount(st, itemId) : 0;
    }
    const r = recipeTable().find(function (x) { return x.id === id; });
    const key = r && r.out;
    return key ? ((st.res && st.res[key]) || 0) : 0;
  }

  // 紧凑产品卡（1 代式）：产出图标 + 名称×qty + 状态徽章(可制造/缺料/锁定) + 耗时/库存(已拥有产物)。
  // durTxt 已含单位（如「20s / 批」「20s / 艘」），不再在此拼接。
  function recipeCardHTML(id, name, qty, icon, durTxt, effect) {
    const s = cardState(id);
    const badgeCls = s.gateOk ? (s.can ? "can" : "short") : "lock";
    const badgeTxt = s.gateOk ? (s.can ? "可制造" : "缺料") : (s.gateText || "锁定");
    const badge = '<span class="wb-badge ' + badgeCls + '">' + badgeTxt + '</span>';
    const status = effect
      ? '<div class="wb-dose-status">' + badge + '<span class="wb-dose-effect">'
        + CTX.esc(effect).replace(/([+×−-]?\d+(?:\.\d+)?%?)$/, '<strong>$1</strong>') + '</span></div>'
      : badge;
    const owned = ownedOf(id);
    const sel = cur.recipeId === id ? " sel" : "";
    // 2026-12-06：可制造卡加 can 亮态类（底色转亮青），缺料走 dis（压暗 + 去饱和）。
    //   之前两者共用同一个暗底、只差整体透明度，深色页面上「可制造」看着跟缺料一样暗。
    const stateCls = s.can ? " can" : (s.gateOk ? " dis" : " dis locked");
    return '<button class="wb-recipe' + (effect ? " wb-dose" : "") + sel + stateCls + '" data-act="workbench:sel:' + id + '" data-own-id="' + id + '">'
      + '<div class="wb-ric">' + (icon || "") + CTX.esc(name) + (qty > 1 ? ' <span class="wb-qty">×' + qty + '</span>' : '') + '</div>'
      + status
      + '<div class="wb-r2">' + durTxt + ' · 库存 <span class="wb-own">' + CTX.fmt(Math.floor(owned)) + '</span></div>'
      + '</button>';
  }

  // 每次绘制/刷新共用同一批耗时倍率。部件、增强剂和泰坦有配方专属乘区。
  function previewSeconds(id, seconds) {
    const st = state(), P = Prod(), B = Base();
    const type = isShipTab() ? "build" : isModule() ? "module" : cur.type;
    const variant = type === "manufacture" || type === "booster" ? id
      : type === "build" && id === "titan" ? "titan" : isStudy() ? "study" : "";
    const key = type + ":" + variant;
    const cache = cur.durationCache ||= new Map();
    if (!cache.has(key)) {
      const dur = type === "build" ? P.shipBuildMultiplier(st, cur.slotId)
        : B.queueDurationMultiplier(st, cur.type, cur.slotId);
      const item = { dur, recipeId:id, shipId:type === "build" ? id : undefined,
        outType:isStudy() ? "study" : "res" };
      // 断油通过推迟队首起点结算，liveDurOf 本身不含这层减速。
      const speed = B.maintenance(st).speed || 1;
      cache.set(key, P.liveDurOf(st, type, item, undefined, cur.slotId) / speed);
    }
    return seconds * cache.get(key);
  }
  function timeText(id, seconds) {
    const value = previewSeconds(id, seconds);
    if (isModule()) return durFmt(value);
    if (isStudy()) return value.toFixed(1);
    return (Math.round(value * 10) / 10) + "s";
  }
  function timeLabel(id, seconds) {
    return '<span data-wb-time="' + Number(seconds) + '" data-time-id="' + attrEsc(id) + '">'
      + timeText(id, seconds) + '</span>';
  }
  function syncTimes(panel) {
    for (const el of panel.querySelectorAll("[data-wb-time]")) {
      const id = el.dataset.timeId;
      const text = timeText(id, Number(el.dataset.wbTime));
      if (text === el.textContent) continue;
      el.textContent = text;
      const card = el.closest(".iv-bp");
      if (card) {
        const info = studyInfo(I().blueprintByKey(id));
        card.title = info;
        card.querySelector(".hover-info-btn").dataset.info = info;
      }
    }
  }
  function recipeDurText(id) {
    if (isShipTab()) return timeLabel(id, Data().Ships.shipById(id).buildTime) + " / 艘";
    if (isModule()) return timeLabel(id, Data().Ships.moduleBuildTime(id)) + " / 个";
    let seconds;
    if (cur.type === "equip") {
      seconds = ammoRecipe(id)?.dur ?? fuelRecipe(id)?.dur ?? probeDef(id)?.craft?.time ?? EData().byId(id)?.time;
    } else if (cur.type === "booster") seconds = BEngine().getRecipe(id)?.time;
    else seconds = recipeTable().find(r => r.id === id)?.dur;
    return seconds == null ? "—" : timeLabel(id, seconds) + " / 批";
  }

  // 「连续生产数量」步进器 + 可产批数提示 + 加入队列按钮。
  // 标准配方类放在右侧明细面板内；研究类放在右栏底部；拆解/强化各自维护自己的按钮。
  function reputationHint() {
    if (cur.type !== "equip" || !cur.recipeId) return "";
    const missing = Prod().equipmentReputation(state(), EData().byId(cur.recipeId));
    return missing.map(r => '<div><b>' + CTX.esc(r.name) + ' · 声望不足</b>'
      + '<div>当前' + CTX.esc(r.current) + '，需要' + CTX.esc(r.required) + '</div>'
      + '<div>声望 ' + r.cur.toLocaleString("zh-CN") + ' / ' + r.need.toLocaleString("zh-CN")
      + '　还差 ' + (r.need-r.cur).toLocaleString("zh-CN") + '</div></div>').join("");
  }
  function batchControlsHtml() {
    const st = state();
    const hs = headStats();
    const full = hs.used >= hs.total;
    const hint = reputationHint();
    let canAdd = !!cur.recipeId && !full && !hint;
    if (isStudy() && cur.recipeId) {
      const M = I(), b = M && M.blueprintByKey(cur.recipeId);
      if (!b || !M.isUnlocked(st, b)) canAdd = false;
    }
    const selName = cur.recipeId ? recipeOutName(cur.recipeId) : "未选择";
    return '<div class="wb-sec">' + (cur.type === "smelt" ? "连续冶炼数量" : isStudy() ? "连续研究次数" : "连续生产数量") + '</div>'
      + '<div class="wb-stepper">'
      + '<button class="wb-step" data-act="workbench:count:-1">−</button>'
      + countInput()
      + '<button class="wb-step" data-act="workbench:count:1">+</button>'
      + '<span class="wb-chips">'
      + '<span class="wb-chip" data-act="workbench:chip:1">×1</span>'
      + '<span class="wb-chip" data-act="workbench:chip:10">×10</span>'
      + '<span class="wb-chip" data-act="workbench:chip:100">×100</span>'
      + '<span class="wb-chip cont" data-act="workbench:chip:cont">连续</span>'
      + '</span></div>'
      + '<div class="wb-cap">' + capText() + '</div>'
      + (cur.type === "equip" ? '<div class="wb-rep" role="status">' + hint + '</div>' : '')
      + '<button class="wb-add' + (canAdd ? "" : " off") + '" data-act="workbench:add"' + (canAdd ? "" : " disabled") + '>'
      + (isStudy() ? "加入研究队列" : "加入队列") + ' · ' + CTX.esc(selName) + '</button>';
  }

  // 销毁详情弹窗里的 ShipFx 实例（重渲染 / 关闭弹窗 / 主台关闭都走这里）。
  function destroyShipFx() {
    if (!shipFx) return;
    try { shipFx.destroy(); } catch (e) { /* ignore */ }
    shipFx = null;
  }

  // 详情弹窗 innerHTML 重写后调用：有素材映射的船按需挂载 1 个 ShipFx（漂浮态）。
  // 缺模块 / 挂载失败时回退原「3D 预览 · 待接入」占位，不留下空框。
  function mountShipFx(scope) {
    destroyShipFx();
    if (!scope) return;
    const host = scope.querySelector("[data-ship-fx]");
    if (!host) return;
    const shipId = host.getAttribute("data-ship-fx");
    const assets = shipFxAssets(shipId);
    const stage = host.querySelector(".wb-3d-stage");
    const UI = window.NSK && window.NSK.UI;
    // 按素材风格选渲染模块：laser=ShipFx / missile=ShipFxMissile / cannon=ShipFxCannon
    const SF = !assets ? (UI && UI.ShipFx)
      : (assets.style === "missile" ? (UI && UI.ShipFxMissile)
      : (assets.style === "cannon" ? (UI && UI.ShipFxCannon) : (UI && UI.ShipFx)));
    if (!assets || !stage || !SF) {
      host.className = "wb-3d-ph";
      host.removeAttribute("data-ship-fx");
      host.innerHTML = "3D 预览 · 待接入";
      return;
    }
    try {
      const hud = host.querySelector(".wb-3d-hud");
      if (assets.style === "industrial" && hud) hud.textContent = "加载舰体…";
      shipFx = SF.mount(stage, Object.assign({}, assets.fxOptions, {
        onCommandMode(title) {
          if (hud) hud.textContent = title + (assets.style === "carrier" ? " · 点击受击" : " · 点击切换");
        },
        onIndustrialMode(mode) {
          if (hud) hud.textContent = mode === "cruise" ? "点击预览" + assets.label : "点击返回巡航";
        },
        onFallback() { if (assets.style === "industrial" && hud) hud.textContent = "静态舰体"; },
        mode: "float",
        pointerTilt: true,
        tapShieldHit: true,
        maxDpr: 2,
        mobileMaxDpr: 1.5
      }));
    } catch (e) {
      host.className = "wb-3d-ph";
      host.removeAttribute("data-ship-fx");
      host.innerHTML = "3D 预览 · 待接入";
    }
  }

  // 右侧「配方明细面板」：产出 + 制造材料表(含库存持有量，缺料标红) + 耗时/最多制造批数 + 批量控制。
  // 未选中时给占位；这一段是 1 代式「原料库存只在选中后显示」的核心。
  function recipeDetailHtml() {
    if (!cur.recipeId) return '<div class="wb-detail-empty">选择配方后显示明细</div>';
    const st = state();
    const plan = costPlan(cur.recipeId);
    const cost = (plan && plan.first) || unitCost(cur.recipeId) || {};
    const outName = recipeOutName(cur.recipeId);
    const dur = recipeDurText(cur.recipeId);
    const mx = maxBatches(cost, plan);
    let mats = Object.keys(cost).length
      ? Object.entries(cost).map(function (kv) {
          const k = kv[0], v = kv[1];
          const have = stockOf(st, k);
          const short = have < v;
          // 材料名可点（2026-12-06）：跳到该素材的统一物品卡（出产位置 + 可制造用途），
          // 解决「只知道要 46 个标准钛材，不知道怎么搞到」的断路。走 data-act 全局委托，
          // key 自带冒号（art:xxx）→ handle 里 join 回去。
          return '<div class="wb-mat' + (short ? " short" : "") + '">'
            + '<button type="button" class="wb-mat-name" data-act="workbench:mat:' + CTX.esc(k) + '"'
            + ' title="查看「' + CTX.esc(CTX.resName(k)) + '」的出产位置与用途">'
            + '<span class="wb-ic">' + CTX.resIcon(k) + '</span>' + CTX.resName(k)
            + ' <b>×' + CTX.fmt(v) + '</b><span class="wb-mat-more">ⓘ</span></button>'
            + '<span class="wb-mat-have" data-sk="' + k + '" data-need="' + v + '">持 ' + CTX.fmt(Math.floor(have)) + '</span>'
            + '</div>';
        }).join("")
      : '<div class="wb-detail-empty">该配方无需材料</div>';
    const gear = cur.type === "equip" && EData().byId(cur.recipeId);
    if (gear && gear.inputEquipment) {
      const input = gear.inputEquipment;
      const have = (st.equipment || {})[input.itemId] || 0;
      const site = gear.sourceDeathspaceId && Data().DeathSpace.byId(gear.sourceDeathspaceId);
      mats = '<div class="wb-mat' + (have < input.quantity ? ' short' : '') + '"><span>消耗库存散件 · '
        + CTX.esc(EData().byId(input.itemId).name) + ' ×' + input.quantity + '</span>'
        + '<span class="wb-mat-have" data-sk="gear:' + input.itemId + '" data-need="' + input.quantity + '">持 ' + CTX.fmt(Math.floor(have)) + '</span></div>'
        + (site ? '<div class="wb-mat">特殊材料来源 · ' + CTX.esc(site.name) + '</div>' : '') + mats;
    }
    // ★ 舰船预览（2026-12-07）：属性面板照 1 代 renderShipAttributes 的口径（ship-attr-display），
    //   加成文案走 Data.Ships.shipBonusLinesOf（1 代 manufacturing-render.js:214-225 逐值移植）。
    //   3D 区暂留占位：1 代真 3D 依赖 ES module + importmap + three.js，实测 file:// 无
    //   --allow-file-access-from-files 时会被 CORS 拦掉，与本作「双击 index.html 可玩」冲突，
    //   待 1 代 3D 更新定稿后再接（路线已定：真 3D）。
    let shipPreviewHtml = "";
    if (isShipTab() && cur.recipeId) {
      const Sd = Data().Ships;
      const sd = Sd.shipById(cur.recipeId);
      if (sd) {
        const hp = sd.hp || {};
        const displayStats = Sd.shipDisplayStatsOf ? Sd.shipDisplayStatsOf(sd.id) : null;
        const rows = [
          ["舰级", Sd.shipClassName(sd.id)], ["定位", Sd.shipRoleOf(sd.id)],
          ["护盾", hp.shield || 0], ["装甲", hp.armor || 0],
          ["结构", hp.structure || 0], ["总血量", (hp.shield || 0) + (hp.armor || 0) + (hp.structure || 0)],
          ["闪避", sd.dodge || 0], ["通信链路带宽", sd.linkMbps+" Mbit/s"],
          ["燃料效率", Math.round((sd.fuelEfficiency || 1) * 100) + "%"]
        ];
        if (displayStats) rows.push(["速度", displayStats.speed], ["锁定", displayStats.targeting], ["电容容量", displayStats.capacitor]);
        const slotLayout = Sd.slotLayout ? Sd.slotLayout(sd.id, state()) : null;
        const slotsHtml = slotLayout
          ? '<div class="wb-ship-slots">' + [["高槽",slotLayout.high],["中槽",slotLayout.mid],["低槽",slotLayout.low],["改装槽",slotLayout.rig]]
            .map(function (slot) { return '<span class="wb-ship-slot">' + slot[0] + ' <b>' + slot[1] + '</b></span>'; }).join("") + '</div>'
          : '<div class="wb-ship-slots"><span class="wb-ship-slot">总槽位 <b>' + (sd.slots || 0) + '</b></span></div>';
        const bonus = Sd.shipBonusLinesOf ? Sd.shipBonusLinesOf(sd.id) : [];
        shipPreviewHtml = '<div class="wb-sec">舰船属性</div>'
          + '<div class="wb-ship-attrs">' + rows.map(function (r) {
              return '<div class="wb-ship-attr"><span>' + CTX.esc(r[0]) + '</span><b>' + CTX.esc(r[1]) + '</b></div>';
            }).join("") + '</div>'
          + slotsHtml
          + '<div class="wb-ship-bonus">加成：' + CTX.esc(bonus.join(" · ") || "—") + '</div>'
          + '<div class="wb-sec">3D 预览</div>'
          + (shipFxAssets(sd.id)
            ? '<div class="wb-3d-ph wb-3d-live" data-ship-fx="' + CTX.esc(sd.id) + '" aria-label="' + CTX.esc(sd.name) + ' 3D 预览">'
              + '<span class="wb-3d-hud">漂浮动效 · 点击护盾受击</span>'
              + '<div class="wb-3d-stage" data-fx-stage></div></div>'
            : '<div class="wb-3d-ph">3D 预览 · 待接入</div>');
      }
    }
    // ★ 舰体固有特性（2026-11-30）：造船页签选中船时显示。
    //   1 代 ui/manufacturing-render.js:226 同位置同文案；不做这块，属性面板就等于在撒谎
    //   （战斗里真吃偏导护盾/应激装甲/结构过载，界面上却一个字不提）。
    let traitHtml = "";
    if (cur.type === "manufacture" && cur.tab === "ship") {
      const sd = Data().Ships.shipById(cur.recipeId);
      const tr = sd && sd.capitalTrait;
      if (tr) {
        traitHtml = '<div class="wb-sec">固有特性</div>'
          + '<div class="wb-trait"><b>' + CTX.esc(tr.name) + '</b>'
          + '<span>' + CTX.esc(tr.description || '') + '</span></div>';
      }
    }
    // ★ 装备属性（2026-12-07）：制造装备页选中成品时显示「造出来的是什么」。
    //   与仓库物品卡共用 Data.Equipment.statLinesOf，口径只有数据层一份。
    //   弹药/燃料/探针走独立配方表，recipeId 不是装备 id，必须排除。
    let attrHtml = "";
    if (cur.type === "equip" && cur.tab !== "dismantle" && cur.recipeId
        && !ammoRecipe(cur.recipeId) && !fuelRecipe(cur.recipeId) && !probeDef(cur.recipeId)) {
      const EqD = Data().Equipment;
      const eq = EqD && EqD.byId ? EqD.byId(cur.recipeId) : null;
      const lines = eq && EqD.statLinesOf ? EqD.statLinesOf(eq) : [];
      if (lines.length) {
        attrHtml = '<div class="wb-sec">装备属性</div><div class="wb-attrs">'
          + lines.map(function (l) {
              return '<div class="wb-attr-row"><span>' + CTX.esc(l.label) + '</span><b>' + CTX.esc(l.value) + '</b></div>';
            }).join("") + '</div>';
      }
    }
    const probe = cur.type === "equip" && probeDef(cur.recipeId);
    return '<div class="wb-detail-title">' + CTX.esc(outName) + '</div>'
      + (probe ? '<div class="wb-booster-stock">' + CTX.esc(probeEffect(probe)) + '</div>' : '')
      + (cur.type === "booster" ? '<div class="wb-booster-stock" data-own-id="' + CTX.esc(cur.recipeId) + '">成品库存 <b class="wb-own">' + CTX.fmt(Math.floor(ownedOf(cur.recipeId))) + '</b> 瓶</div>' : '')
      + shipPreviewHtml
      + traitHtml
      + attrHtml
      + blueprintSourceHtml()
      + '<div class="wb-sec">制造材料</div>'
      + '<div class="wb-mats">' + mats + '</div>'
      + (gear?.inputEquipment ? instanceButton(st, gear.inputEquipment.itemId) : "")
      + '<div class="wb-detail-foot">' + dur + (gear?.inputEquipment ? ' · 普通散件最多制造 <b>' : ' · 最多制造 <b>') + mx + '</b> 批</div>'
      + batchControlsHtml();
  }

  // ---------- 二级「配方详情」弹窗（2026-11-15）----------
  // 背景：PC 宽屏主台右栏把配方网格 + 详情 + 批量控制塞在同一列，详情区被限到
  // max-height:46%，材料多的配方「加入队列」被顶出可视区，必须滚动才够得着。
  // 方案：点配方卡 → 弹出独立详情窗（z 高于主台），材料表/步进器/加按钮独占整窗；
  // 主台右栏回归纯列表 + 队列。加入队列后**保持打开**（可连续调批量），toast 反馈。
  // 关闭：× / ESC / 点遮罩；详情窗随主台 close() 一并收走。

  // 当前可见配方的 id 序列（用于「上一个/下一个」），直接读主台已渲染的卡片，
  // 与各分类/页签筛选口径天然一致，无需另算一份。
  function rdRecipeIds() {
    if (!cur || !cur.overlay) return [];
    return [].map.call(cur.overlay.querySelectorAll(".wb-recipe[data-act^='workbench:sel:'], .wsc-card[data-act^='workbench:sel:']"), function (n) {
      return n.hidden || n.closest("details:not([open])") ? null : (n.getAttribute("data-act") || "").slice("workbench:sel:".length);
    }).filter(Boolean);
  }

  function ensureRdOverlay() {
    if (rdOverlay && rdOverlay.parentNode) return;
    rdOverlay = document.createElement("div");
    rdOverlay.className = "wb-rd-overlay";
    rdOverlay.setAttribute("data-wb-rd", "1");
    // 骨架必须有 .wb-rd-panel 容器：renderRecipeDetail() 往它 innerHTML 写内容，缺了就永远空白。
    const panel = document.createElement("div");
    panel.className = "wb-rd-panel";
    panel.setAttribute("role", "dialog");
    rdOverlay.appendChild(panel);
    rdOverlay.addEventListener("click", function (e) { if (e.target === rdOverlay) closeRecipeDetail(); });
    bindCountInput(rdOverlay);
    document.body.appendChild(rdOverlay);
  }

  function renderRecipeDetail() {
    if (cur) cur.durationCache = null;
    // ⚠️ 首次打开时 active 类尚未加上，不能用 rdPanel()（它检查 active），
    //    直接取 overlay 内 panel；否则首次渲染被跳过，弹窗空白。
    const rp = rdOverlay ? rdOverlay.querySelector(".wb-rd-panel") : null;
    if (!rp || !cur || !cur.recipeId) return;
    const ids = rdRecipeIds();
    const idx = ids.indexOf(cur.recipeId);
    const hasPrev = idx > 0, hasNext = idx >= 0 && idx < ids.length - 1;
    const nav = '<div class="wb-rd-nav">'
      + '<button class="wb-rd-navbtn" data-act="workbench:rdprev"' + (hasPrev ? "" : " disabled") + '>‹ 上一个</button>'
      + '<span class="wb-rd-pos">' + (idx >= 0 ? (idx + 1) + ' / ' + ids.length : '—') + '</span>'
      + '<button class="wb-rd-navbtn" data-act="workbench:rdnext"' + (hasNext ? "" : " disabled") + '>下一个 ›</button>'
      + '</div>';
    rp.innerHTML =
      '<div class="wb-rd-head"><div><span class="eyebrow">RECIPE DETAIL · 配方明细</span>'
      + '<b>' + CTX.esc(recipeOutName(cur.recipeId)) + '</b></div>'
      + '<span class="wb-rd-close" data-act="workbench:rdclose" aria-label="关闭" title="关闭（Esc）">×</span></div>'
      + nav
      + '<div class="wb-rd-body">' + recipeDetailHtml() + '</div>';
    syncTutorialHighlight();
    mountShipFx(rp);   // 重写 innerHTML 后按需挂载（换配方时先销毁旧实例）
  }

  function openRecipeDetail() {
    if (!cur || !cur.recipeId || !isRecipeDetailType()) return;
    ensureRdOverlay();
    renderRecipeDetail();
    rdOverlay.classList.add("active");
    rdOverlay.scrollTop = 0;
    rdPanel().scrollTop = 0;
    // 首次打开时挂载发生在 overlay 还是 display:none（容器尺寸 0），显式补一次 resize 再起 rAF 尺寸。
    if (shipFx && shipFx.resize) shipFx.resize();
  }

  function closeRecipeDetail() {
    if (!rdOverlay) return;
    destroyShipFx();   // 关闭即销毁 WebGL 实例（上下文 / rAF / 监听全释放）
    rdOverlay.classList.remove("active");
    // 关闭即清空内容：避免隐藏的详情弹窗残留旧配方按钮（data-act）污染全局 DOM 查询/事件命中。
    const panel = rdOverlay.querySelector(".wb-rd-panel");
    if (panel) panel.innerHTML = "";
  }

  // 详情窗内切换配方：更新 cur.recipeId + 卡片选中态 + 详情主体，不做整面板重建。
  function rdNav(dir) {
    const ids = rdRecipeIds();
    const i = ids.indexOf(cur.recipeId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    cur.recipeId = ids[j];
    const panel = cur.overlay && cur.overlay.querySelector(".wb-panel");
    if (panel) {
      const prefix = "workbench:sel:";
      panel.querySelectorAll(".wb-recipe[data-act^='workbench:sel:'], .wsc-card[data-act^='workbench:sel:']").forEach(function (node) {
        node.classList.toggle("sel", (node.getAttribute("data-act") || "").slice(prefix.length) === cur.recipeId);
      });
    }
    renderRecipeDetail();
    rdOverlay.scrollTop = 0;
    rdPanel().scrollTop = 0;
  }

  // ---------- 科研舱 · 改装件强化（1 代 invention.js:470-899 原式）----------
  function RE() { return (window.NSK.Engine && window.NSK.Engine.RigEnhance) ? window.NSK.Engine.RigEnhance : null; }
  function isRigTab() { return !!cur && cur.type === "invent" && cur.tab === "rig"; }
  function isDecodeTab() { return !!cur && cur.type === "invent" && cur.tab === "decode"; }

  // ---- 芯片解码页（1 代 systems/invention.js:1238-1310 + UI：解码 / 使用）----
  function CH() { const E = Engine(); return (E && E.Chips) ? E.Chips : null; }
  function skillCn(k) { return (CTX && CTX.skillCn) ? CTX.skillCn(k) : k; }
  function fmtLeft(sec) {
    const s2 = Math.max(0, Math.ceil(sec));
    return Math.floor(s2 / 60) + ":" + ("0" + (s2 % 60)).slice(-2);
  }
  function chipDecodePanel() {
    const C = CH(), st = state();
    if (!C) return '<div class="wb-empty">芯片系统未就绪。</div>';
    C.ensure(st);
    const have = C.resOf(st, C.SOURCE);
    const cap = C.bulkCap(st);
    const autoUnlocked = C.isAutoUnlocked(st);
    const autoOn = C.isAutoEnabled(st);
    const now = Engine().GameTime?.now ? Engine().GameTime.now(state()) : Date.now();

    // 生效中的 buff
    const live = [];
    for (const k of C.skillKeys()) {
      const lv = C.buffLevelsOf(st, k, now);
      if (lv > 0) live.push(skillCn(k) + " +" + lv + "（剩 " + fmtLeft(C.buffRemainingSec(st, k, now)) + "）");
    }
    if (C.statBuffActive(st, "planet", now)) live.push("行星采集 ×1.10");
    if (C.statBuffActive(st, "targeting", now)) live.push("全武器命中 +10");

    // 技能芯片行
    const rows = C.skillKeys().map(k => {
      const n = C.resOf(st, C.SKILL_PREFIX + k);
      const on = C.buffLevelsOf(st, k, now) > 0;
      return '<div class="cd-row"><span class="cd-name">' + CTX.esc(skillCn(k)) + '</span>'
        + '<span class="cd-n">×' + n + '</span>'
        + '<button class="wb-add' + (n > 0 ? "" : " off") + '" data-act="workbench:decode:use:' + k + '"'
        + (n > 0 ? "" : " disabled") + '>使用' + (on ? "（刷新）" : "") + '</button></div>';
    }).join("");

    const misc = [
      { id: C.BUFF_PLANET, kind: "planet", name: "行星工业（采集 ×1.10 / 10min）" },
      { id: C.BUFF_TARGET, kind: "targeting", name: "索敌（命中 +10 / 10min）" },
    ].map(x => {
      const n = C.resOf(st, x.id);
      return '<div class="cd-row"><span class="cd-name">' + CTX.esc(x.name) + '</span>'
        + '<span class="cd-n">×' + n + '</span>'
        + '<button class="wb-add' + (n > 0 ? "" : " off") + '" data-act="workbench:decode:statuse:' + x.kind + '"'
        + (n > 0 ? "" : " disabled") + '>使用</button></div>';
    }).join("");

    return '<div class="iv-decode">'
      + '<div class="wb-sec">芯片解码<span class="iv-catcount">已解码 ' + st.chips.decodes + ' 次</span></div>'
      + '<div class="cd-top"><span>未知的潜能芯片 <b>' + have + '</b></span>'
      + '<button class="wb-add' + (have > 0 ? "" : " off") + '" data-act="workbench:decode:go"' + (have > 0 ? "" : " disabled") + '>解码 1 片</button>'
      + '<button class="wb-add' + (have > 0 && cap > 1 ? "" : " off") + '" data-act="workbench:decode:all"'
      + (have > 0 && cap > 1 ? "" : " disabled") + '>全部解码（上限 ' + cap + '）</button></div>'
      + (autoUnlocked
        ? '<div class="cd-auto">自动解码协议：<b>' + (autoOn ? "已开启" : "已关闭") + '</b><em>只处理新掉落；开关在科技 → 研究协议</em></div>'
        : '<div class="cd-auto off"><em>自动解码协议需研究「发明树 → 自动解码协议」；开关在科技 → 研究协议</em></div>')
      + '<div class="wb-sec">生效中</div>'
      + (live.length ? '<div class="cd-live">' + live.map(CTX.esc).join(" · ") + '</div>'
                     : '<div class="cd-live dim">无</div>')
      + '<div class="wb-sec">技能模块（全团 +5 级 / 10 分钟）</div>'
      + '<div class="cd-list">' + rows + '</div>'
      + '<div class="wb-sec">其余芯片</div>'
      + '<div class="cd-list">' + misc + '</div>'
      + '<div class="wb-sec">改装件强化用芯片</div>'
      + '<div class="cd-list">'
      + '<div class="cd-row"><span class="cd-name">强化催化芯片（成功率 +10%，成功才消耗）</span>'
      + '<span class="cd-n">×' + C.resOf(st, C.CATALYST) + '</span></div>'
      + '<div class="cd-row"><span class="cd-name">高级词条芯片（必中 + 指定系列 + 卓越）</span>'
      + '<span class="cd-n">×' + C.affixTotal(st) + '</span></div>'
      + '</div></div>';
  }
  function pctText(v) { return (Math.round((Number(v) || 0) * 1000) / 10) + "%"; }

  // 库存里的改装件（state.equipment 是 id→数量计数表）+ **游离实例**（强化产物 / 卸下后保留的件）。
  // 2026-12-22：此前只列计数池，导致强化过（带词条）的改装件在面板里凭空消失、无法二次强化 ——
  //   引擎 findTarget 一直支持 { uid }，只是 UI 没传。key 统一成选择键：库存件 = itemId，实例 = "uid:<uid>"。
  function rigInventory() {
    const st = state();
    if (!st) return [];
    const E = EData();
    const R = RE();
    const out = [];
    for (const id in (st.equipment || {})) {
      const n = Number(st.equipment[id]) || 0;
      if (n <= 0) continue;
      const def = (E && E.byId) ? E.byId(id) : null;
      if (!def || def.slot !== "rig") continue;
      out.push({ key: id, id: id, n: n, def: def, tier: R ? R.rigTierOf(id) : 0, uid: null, affixes: [], level: 0 });
    }
    const EI = (window.NSK && window.NSK.Core) ? window.NSK.Core.EquipInstances : null;
    if (EI && EI.looseInstances) {
      for (const it of EI.looseInstances(st)) {
        const def = EI.defOf ? EI.defOf(it.itemId) : null;
        if (!def || def.slot !== "rig") continue;
        out.push({
          key: "uid:" + it.uid, id: it.itemId, n: 1, def: def, tier: R ? R.rigTierOf(it.itemId) : 0,
          uid: it.uid, affixes: it.affixes || [], level: it.level || 0,
        });
      }
    }
    out.sort(function (a, b) {
      return (b.tier - a.tier) || String(a.def.name).localeCompare(String(b.def.name));
    });
    return out;
  }

  // 校准基体文物显示名（本作校准基体是考古文物，不是普通资源）
  function calibNameOf(artId) {
    const w = window.NSK;
    const AC = w && w.Data && w.Data.ArchaeologyContent;
    const a = (AC && AC.artifactById) ? AC.artifactById(artId) : null;
    return (a && a.name) || artId;
  }

  // 准入失败原因 → 面板文案（1 代 reason 常量原样映射）
  function rigReasonCn(c) {
    const M = {
      PENDING_EXISTS: "先处置待定词条",
      NOT_RIG: "不是改装件",
      NOT_OWNED: "库存里没有这件",
      INSTANCE_INSTALLED: "该实例已装配",
      LEVEL_GATE: "制造等级不足（需 Lv" + (c.haveLevel != null ? "，" + c.gate : (c.gate || "")) + "）",
      NO_ISK: "星币不足",
      NO_MATRIX: "解析矩阵不足",
      NO_CALIBRATION: "校准基体不足",
      NO_TARGET: "未选择目标",
    };
    return M[c.reason] || c.reason || "";
  }

  function rigEnhancePanel() {
    const R = RE(), st = state();
    if (!R || !st) return '<div class="wb-note">改装件强化模块未加载。</div>';
    const stt = R.stats(st);
    const pend = R.pendingOf(st);

    let h = '<div class="rg-stats">'
      + '<span>尝试 <b>' + stt.attempts + '</b></span>'
      + '<span>成功 <b>' + stt.success + '</b></span>'
      + '<span>成功率 <b>' + (stt.attempts ? pctText(stt.success / stt.attempts) : "—") + '</b></span>'
      + '<span class="dim">校准基体 ＝ 考古「校准基体」文物</span>'
      + '</div>';

    // 两段式 pending：必须先处置，才能开下一次尝试
    if (pend) {
      const a = pend.affix || {};
      // 实例才有既有词条可覆盖；按实例**实际**词条数给按钮（原来写死 2，0 词条时点「覆盖」会被引擎拒）
      let affixes = 0;
      if (pend.targetKind === "instance") {
        const EIm = (window.NSK && window.NSK.Core) ? window.NSK.Core.EquipInstances : null;
        const rr = EIm && EIm.resolve ? EIm.resolve(st, pend.uid) : null;
        affixes = (rr && rr.affixes) ? rr.affixes.length : 0;
      }
      const EIm2 = (window.NSK && window.NSK.Core) ? window.NSK.Core.EquipInstances : null;
      const pdef = EIm2 && EIm2.defOf ? EIm2.defOf(pend.itemId) : null;
      h += '<div class="rg-pending">'
        + '<div class="rg-pending-top"><b>强化成功 · 待定词条</b>'
        + '<span class="dim">' + CTX.esc(pdef ? pdef.name : String(pend.itemId)) + ' · T' + (pend.tier || 1)
        + (pend.targetKind === "instance" ? " · 实例（已有词条 " + affixes + "）" : " · 库存件") + '</span></div>'
        + '<div class="rg-affix-line"><b>' + CTX.esc(a.label || a.series || "") + '</b>'
        + '<span class="rg-q">' + CTX.esc(a.quality || "") + '</span>'
        + '<span class="rg-v">+' + pctText(a.value) + '</span></div>'
        + '<div class="dim">' + (pend.targetKind === "instance"
          ? "落地会直接写进这件实例的词条；放弃不损件，但已扣资源不退。"
          : "落地会扣 1 件库存并生成带词条的实例；放弃不损件，但已扣资源不退。") + '</div>'
        + '<div class="rg-btns">'
        + '<button class="wb-add" data-act="workbench:rig:place:append">放入空槽</button>'
        + (affixes >= 1 ? '<button class="wb-add" data-act="workbench:rig:place:0">覆盖词条 1</button>' : "")
        + (affixes >= 2 ? '<button class="wb-add" data-act="workbench:rig:place:1">覆盖词条 2</button>' : "")
        + '<button class="wb-add off" data-act="workbench:rig:place:discard">放弃</button>'
        + '</div></div>';
      return h;
    }

    const inv = rigInventory();
    h += '<div class="wb-sec">选择改装件'
      + (inv.length ? '<span class="wb-catcount">共 ' + inv.length + ' 种</span>' : '') + '</div>';
    if (!inv.length) {
      h += '<div class="wb-note">库存里没有改装件。到「制造车间 · 装备制造」造一件，或从货柜开箱获得。</div>';
      return h;
    }
    h += '<div class="rg-list">' + inv.map(function (it) {
      const cls = (it.key === cur.rigTarget) ? " sel" : "";
      const tag = it.uid
        ? '<span class="rg-tier">实例</span>'
          + (it.level > 0 ? '<span class="dim">Lv' + it.level + "</span>" : "")
          + '<span class="dim">词条 ' + (it.affixes.length) + "</span>"
        : '<span class="rg-tier">T' + it.tier + '</span><span class="dim">×' + it.n + "</span>";
      return '<div class="rg-item' + cls + '" data-act="workbench:rig:sel:' + it.key + '">'
        + '<b>' + CTX.esc(it.def.name) + "</b>"
        + tag
        + '</div>';
    }).join("") + '</div>';

    const sel = cur.rigTarget ? inv.find(function (x) { return x.key === cur.rigTarget; }) : null;
    if (!sel) {
      h += '<div class="wb-rd-hint">点上方一件改装件 → 显示成功率、成本与焦点选项</div>';
      return h;
    }

    const cost = R.costOf(sel.tier);
    const chance = R.successChance(st, sel.tier);
    const fchance = R.focusChance(st);
    const qw = R.qualityWeights(st);
    const A = (st.archaeology && st.archaeology.artifacts) || {};
    const calibHave = Number(A[cost.calibId] || 0);
    const isk = Number(st.res.credits || 0);
    const bp = Number(st.res.bp || 0);
    const chk = R.check(st, sel.uid ? { uid: sel.uid } : { itemId: sel.id });

    h += '<div class="wb-sec">本次强化</div>'
      + '<div class="rg-quote">'
      + '<span>成功率 <b>' + pctText(chance) + '</b></span>'
      + '<span>焦点命中 <b>' + pctText(fchance) + '</b></span>'
      + '<span>品质 普/优/卓 <b>' + pctText(qw.common) + ' / ' + pctText(qw.fine) + ' / ' + pctText(qw.superb) + '</b></span>'
      + '</div>'
      + '<div class="rg-cost">'
      + '<span class="' + (isk >= cost.isk ? "" : "lack") + '">星币 ' + CTX.fmt(cost.isk) + '</span>'
      + '<span class="' + (bp >= cost.matrix ? "" : "lack") + '">解析矩阵 ×' + cost.matrix + '</span>'
      + '<span class="' + (calibHave >= cost.calibQty ? "" : "lack") + '">' + CTX.esc(calibNameOf(cost.calibId)) + ' ' + calibHave + '/' + cost.calibQty + '</span>'
      + '</div>';

    const series = R.rigAffixSeries();
    h += '<div class="wb-sec">焦点系列（可选 · 只提高指定系列命中率，不影响成功率）</div>'
      + '<div class="rg-focus">'
      + '<span class="wb-chip' + (!cur.rigFocus ? ' sel' : '') + '" data-act="workbench:rig:focus:">不指定</span>'
      + series.map(function (s) {
        return '<span class="wb-chip' + (cur.rigFocus === s.series ? ' sel' : '') + '" data-act="workbench:rig:focus:' + s.series + '">'
          + CTX.esc(s.label) + '</span>';
      }).join("")
      + '</div>'
      + '<button class="wb-add' + (chk.ok ? "" : " off") + '" data-act="workbench:rig:go"' + (chk.ok ? "" : " disabled") + '>'
      + '强化 · ' + CTX.esc(sel.def.name) + (chk.ok ? "" : "（" + CTX.esc(rigReasonCn(chk)) + "）")
      + '</button>'
      + '<div class="wb-note">成功后词条进入「待定」，由你决定放入或覆盖；失败不损件，但星币 / 图纸 / 校准基体照扣（1 代原式）。'
      + '研究「强化工艺论」「焦点锁定」「品质精炼」「催化增效」可提高对应数值。</div>';
    return h;
  }

  // ---------- 科研舱 · 效率研究（66 张蓝图，由真实配方派生） ----------
  // 桌面用原生 title hover；手机端按跨项目方案 C 用 ⓘ 提供点按等价物。
  // ⚠️ esc() 不转义双引号，属性内文本一律走 attrEsc（并把换行编成 &#10;，供 #nsk-pop 的 pre-line 渲染）。
  function attrEsc(s) { return CTX.esc(s).replace(/"/g, "&quot;").replace(/\n/g, "&#10;"); }
  function studyList() { const M = I(); return M ? M.list() : []; }
  function studyVisible() {
    const q = (cur.studyQuery || "").toLowerCase();
    return studyList().filter(b => {
      if (cur.studyTier && b.tier !== cur.studyTier) return false;
      if (q && b.name.toLowerCase().indexOf(q) < 0 && b.key.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  // 发明树·蓝图效率（支柱③）的运行时读数：UI 与入队/结算必须同口径，否则「可产批数 / 每循环费用」会骗人。
  // 免耗（矩阵循环）是逐批掷骰，展示与可产批数一律按「必耗」算 —— 宁保守不虚高。
  function studyCostOf(b) {
    const M = I(), st = state();
    if (!b) return null;
    return (M && M.cycleCostFor) ? M.cycleCostFor(st, b, false) : b.costCycle;
  }
  function studySecOf(b) {
    const M = I();
    if (!b) return 0;
    return previewSeconds(b.key, M.cycleSecondsOf(b));
  }
  function studyXpOf(b) {
    const M = I(), st = state();
    if (!b) return 0;
    return (M && M.xpForBlueprintIn) ? M.xpForBlueprintIn(st, b) : b.xp;
  }
  function studyTierList() {
    const all = studyList(), d = {};
    for (const b of all) d[b.tier] = (d[b.tier] || 0) + 1;
    return [{ id: 0, name: "全部", n: all.length }].concat(
      [1, 2, 3, 4, 5].map(t => ({ id: t, name: "T" + t, n: d[t] || 0 })));
  }
  function pct(n, next) { return next == null ? 100 : Math.min(100, Math.round(n / next * 100)); }
  function studyInfo(b) {
    const M = I(), st = state();
    const me = M.countOf(st, b.key, "me"), te = M.countOf(st, b.key, "te");
    const cost = studyCostOf(b);
    return [
      b.name + " · T" + b.tier,
      "制造需求等级 E " + b.E + " · 科研 Lv" + b.gate + " 解锁",
      "每循环 " + studySecOf(b).toFixed(1) + "s · 星币 " + cost.credits + " + 解析矩阵 " + cost.bp,
      "ME " + me + "/" + (M.nextMilestone(me) || "满档") + " → " + Math.round(M.meReduction(st, b.key) * 100) + "%",
      "TE " + te + "/" + (M.nextMilestone(te) || "满档") + " → " + Math.round(M.teReduction(st, b.key) * 100) + "%",
      "研究经验 " + studyXpOf(b) + " / 循环",
    ].join("\n");
  }
  function studyCards() {
    const M = I(), st = state();
    if (!M) return '<div class="wb-empty">蓝图研究系统未就绪。</div>';
    const rows = studyVisible();
    if (!rows.length) return '<div class="wb-empty">没有匹配的蓝图。</div>';
    return rows.map(b => {
      const me = M.countOf(st, b.key, "me"), te = M.countOf(st, b.key, "te");
      const meN = M.nextMilestone(me), teN = M.nextMilestone(te);
      const locked = !M.isUnlocked(st, b);
      const sel = cur.recipeId === b.key ? " sel" : "";
      const info = attrEsc(studyInfo(b));
      return '<button class="wb-recipe iv-bp' + sel + (locked ? " dis locked" : "") + '"'
        + ' data-act="workbench:sel:' + b.key + '" title="' + info + '">'
        + '<span class="hover-info-btn" data-info="' + info + '">ⓘ</span>'
        + '<div class="iv-bp-top"><span class="iv-bp-name">' + CTX.esc(b.name) + '</span>'
        + '<span class="iv-tier t' + b.tier + '">T' + b.tier + '</span></div>'
        + '<div class="iv-bp-sub">E ' + b.E + ' · ' + timeLabel(b.key, M.cycleSecondsOf(b)) + 's / 循环</div>'
        + '<div class="iv-bars">'
        + '<div class="iv-bar-row"><span>ME ' + me + (meN ? "/" + meN : " 满档") + '</span>'
        + '<div class="iv-bar"><i style="width:' + pct(me, meN) + '%"></i></div></div>'
        + '<div class="iv-bar-row"><span>TE ' + te + (teN ? "/" + teN : " 满档") + '</span>'
        + '<div class="iv-bar te"><i style="width:' + pct(te, teN) + '%"></i></div></div>'
        + '</div>'
        + (locked ? '<span class="iv-lockline">科研 Lv' + b.gate + ' 解锁</span>' : '')
        + '</button>';
    }).join("");
  }
  function studyFiltersHtml() {
    return '<div class="iv-filters">' + studyTierList().map(c =>
      '<span class="iv-filter' + (c.id === cur.studyTier ? " sel" : "") + '"'
      + ' data-act="workbench:stier:' + c.id + '">' + CTX.esc(c.name) + '<small>' + c.n + '</small></span>').join("") + '</div>';
  }
  function studyDetailHtml() {
    const M = I(), st = state();
    const b = M && M.blueprintByKey(cur.recipeId);
    if (!b) return '<div class="wb-empty">选择一张蓝图查看研究详情。</div>';
    const me = M.countOf(st, b.key, "me"), te = M.countOf(st, b.key, "te");
    const meN = M.nextMilestone(me), teN = M.nextMilestone(te);
    const cost = studyCostOf(b);
    const labLv = M.labSpeedMult ? M.labSpeedMult(Base().unitEffects(st,cur.slotId)) : 1;
    const freeP = M.matrixFreeChance ? M.matrixFreeChance(st) : 0;
    return '<div class="iv-detail"><h3>' + CTX.esc(b.name) + '</h3>'
      + '<div class="iv-sub">T' + b.tier + ' · E ' + b.E + ' · 科研 Lv' + M.researchLevel(st)
      + ' / 需 Lv' + b.gate + '</div>'
      + '<div class="iv-grid">'
      + '<div class="iv-cell"><em>研究周期</em><b>' + timeLabel(b.key, M.cycleSecondsOf(b)) + ' s</b>'
      + (labLv > 1 ? '<em>研究加速 ×' + labLv.toFixed(2) + '</em>' : '') + '</div>'
      + '<div class="iv-cell"><em>研究经验</em><b>' + studyXpOf(b) + ' xp</b></div>'
      + '<div class="iv-cell"><em>星币 / 循环</em><b>' + CTX.fmt(cost.credits) + '</b>'
      + (M.creditCutPerCycle && M.creditCutPerCycle(st) > 0 ? '<em>减免 −' + CTX.fmt(M.creditCutPerCycle(st)) + '</em>' : '') + '</div>'
      + '<div class="iv-cell"><em>解析矩阵 / 循环</em><b>' + cost.bp + '</b>'
      + (freeP > 0 ? '<em>' + Math.round(freeP * 100) + '% 几率免耗</em>' : '') + '</div>'
      + '<div class="iv-cell"><em>ME 减免</em><b>' + Math.round(M.meReduction(st, b.key) * 100) + '%</b>'
      + '<em>累计 ' + me + ' 次' + (meN ? ' · 距下一档 ' + (meN - me) + ' 次' : ' · 已满档') + '</em></div>'
      + '<div class="iv-cell"><em>TE 减免</em><b>' + Math.round(M.teReduction(st, b.key) * 100) + '%</b>'
      + '<em>累计 ' + te + ' 次' + (teN ? ' · 距下一档 ' + (teN - te) + ' 次' : ' · 已满档') + '</em></div>'
      + '</div>'
      + '<div class="iv-note">ME 降低该蓝图对应配方的材料消耗；TE 缩短其制造耗时（/(1−减免)），研究自身耗时不受影响。'
      + '累计 10 / 50 / 250 / 1250 / 5000 次依次解锁 5% / 10% / 15% / 20% / 25%，两条线各自独立累计。</div>'
      + '<div class="iv-dir">'
      + '<span class="' + (cur.studyDir === "me" ? "on" : "") + '" data-act="workbench:sdir:me">材料效率 ME</span>'
      + '<span class="' + (cur.studyDir === "te" ? "on" : "") + '" data-act="workbench:sdir:te">时间效率 TE</span>'
      + '</div></div>';
  }

  function recipeCards() {
    if (isStudy()) return studyCards();
    if (cur.type === "booster") return boosterCards();
    if (cur.type === "equip") return equipCards();
    if (cur.type === "manufacture" && cur.tab === "ship") return shipCards();
    if (isModule()) return moduleCards();
    const all = recipeTable();
    if (!all.length) return '<div class="wb-empty">该舱段暂无可生产配方。</div>';
    // 部件页按舰级筛选（1 代 componentClassTabs）；其余页签保持全量。
    const cls = isComponentTab() ? compClassId() : "all";
    const R = cls === "all" ? all : all.filter(function (r) { return Data().Recipes.componentClassOf(r) === cls; });
    if (!R.length) return '<div class="wsc-empty">该舰级暂无部件配方。</div>';
    return R.map(function (r) {
      const durTxt = timeLabel(r.id, r.dur) + " / 批";
      return recipeCardHTML(r.id, r.name || CTX.resName(r.out), r.qty, '<span class="wb-ic">' + CTX.resIcon(r.out) + '</span> ', durTxt);
    }).join("");
  }

  // ---- 强化页签内「装备」段：列选中成员已装装备实例 + 游离实例 ----
  function equipEnhanceDetail(st, m) {
    const EI = (window.NSK && window.NSK.Core) ? window.NSK.Core.EquipInstances : null;
    const EE = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.EquipmentEnhance : null;
    if (!EI || !EE) return '<div class="wb-note">装备强化模块未加载。</div>';
    const refs = m
      ? [...new Set(EI.SLOTS.flatMap(slot => m.fitted?.[slot] || []).filter(ref => EI.looksLikeUid(ref)))]
      : [...Object.keys(st.equipment || {}).filter(id => st.equipment[id] > 0),
         ...Prod().availableInstances(st).map(e => e.uid)];
    let h = '<div class="wb-sec">' + (m ? '已装配装备' : '仓库装备') + '</div><div class="wb-enh-members">';
    let chosen = null, hasGear = false;
    for (const ref of refs) {
      const stock = !EI.looksLikeUid(ref);
      const id = stock ? ref : st.equipInstances?.[ref]?.itemId;
      const def = id && EI.defOf(id);
      if (!def || def.drone) continue;
      hasGear = true;
      const lv = stock ? 0 : EI.levelOf(st, ref);
      if (ref === cur.enhRef) chosen = { id, lv, stock };
      h += '<button class="wb-recipe' + (cur.enhRef === ref ? ' sel' : '') + '" data-act="workbench:enhref:' + CTX.esc(ref) + '">'
        + '<div class="wb-r1">' + CTX.esc(def.name) + ' <span class="dim">Lv' + lv + ' · ×' + EE.effectMultiplier(lv).toFixed(3) + '</span></div>'
        + '<div class="wb-r2">' + (stock ? '库存 ' + st.equipment[id] + ' 件 · 取 1 件强化' : m ? '已装配' : '仓库单件') + '</div></button>';
    }
    h += '</div>';
    if (!chosen) return h + '<div class="wb-note">' + (hasGear ? '选择一件装备查看强化成本与成功率。' : '暂无可强化装备。') + '</div>';
    const curL = chosen.lv;
    const Base = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Base : null;
    const station = Base && Base.stationWorker ? Base.stationWorker(st, "build", cur.slotId) : null;
    const prev = EE.preview(st, station ? station.member : null, chosen.id, curL, cur.slotId);
    if (!prev) return h + '<div class="wb-note">该装备不存在定义。</div>';
    const cost = prev.cost || {};
    h += '<div class="wb-enh-detail">';
    h += '<div class="wb-sec">强化 ' + CTX.esc(prev.name) + '：Lv' + curL + ' → Lv' + (curL + 1) + '</div>';
    const costHtml = Object.keys(cost.res || {}).map(k => CTX.resIcon(k) + CTX.resName(k) + ' ×' + cost.res[k]).join(' ')
      + (cost.donor ? ' · 同型号 +0 装备 ×1' : '');
    h += '<div class="wb-r2">成功率 <b>' + (prev.chance * 100).toFixed(1) + '%</b>（总装船坞驻舱'
      + (prev.workerName ? '「' + CTX.esc(prev.workerName) + '」' : '无人，按基础 Lv1')
      + ' · 制造 Lv' + prev.eng + '，需求 ' + prev.req + '）</div>';
    h += '<div class="wb-r2">单次成本：' + (costHtml || '无') + '</div>';
    h += '<div class="wb-r2">效果倍率 ×' + prev.multiplier.toFixed(3) + ' → ×' + prev.previewMultiplier.toFixed(3) + '</div>';
    h += '<div class="wb-note">失败照扣（精炼矿与里程碑同型号件），等级不变；成功给 manufacture 经验。强化过的装备卸下后保留等级，转为游离实例。</div>';
    h += '<div class="wb-sec">连续强化次数（每次独立掷骰）</div>';
    h += '<div class="wb-stepper">'
      + '<button class="wb-step" data-act="workbench:count:-1">−</button>'
      + countInput()
      + '<button class="wb-step" data-act="workbench:count:1">+</button>'
      + '<span class="wb-chips">'
      + '<span class="wb-chip" data-act="workbench:chip:1">×1</span>'
      + '<span class="wb-chip" data-act="workbench:chip:5">×5</span>'
      + '<span class="wb-chip" data-act="workbench:chip:20">×20</span>'
      + '</span></div>';
    const donorOk = !cost.donor || ((st.equipment[cost.donor] || 0) >= (chosen.stock && cost.donor === chosen.id ? 2 : 1));
    const canAdd = Prod().canAfford(st.res, cost.res || {}) && donorOk;
    h += '<button class="wb-add' + (canAdd ? '' : ' off') + '" data-act="workbench:add"' + (canAdd ? '' : ' disabled') + '>'
      + '强化 ' + CTX.fmt(cur.count) + ' 次 · ' + CTX.esc(prev.name) + '</button>';
    h += '</div>';
    return h;
  }

  // ---- 强化子页签：强化舰船（目标=舰船实例）/ 强化装备（仓库或成员已装配装备） ----
  // 2026-12-16：强化等级挂在船实例上（state.ships[i].enhancementLevel），所以「强化舰船」段的
  //   列表直接列**舰船**（含库存舰，带 S-XXXX 编号与驾驶员），不再列成员；按钮文案也写舰名。
  //   驻舱成员只是「执行强化的技师」（成功率按总装船坞驻舱者的制造等级算），不是强化对象。
  function equipQueueKey(st) {
    return (st.base.industry.equipEnhanceQueue || []).map(it => it.uid + ":" + it.level).join("|");
  }
  function enhanceCards() {
    const st = state();
    const members = st.members || [];
    const eqMode = cur.enhMode === "equip";
    let h = '<div class="wb-tabs wb-enh-mode">'
      + '<span class="wb-tab' + (eqMode ? '' : ' on') + '" data-act="workbench:enhmode:ship">强化舰船</span>'
      + '<span class="wb-tab' + (eqMode ? ' on' : '') + '" data-act="workbench:enhmode:equip">强化装备</span>'
      + '</div>';

    if (eqMode) {
      cur.enhQueueKey = equipQueueKey(st);
      h += '<div class="wb-sec">选择装备来源</div>';
      h += '<div class="wb-enh-members">';
      h += '<button class="wb-recipe' + (!cur.enhMember ? ' sel' : '') + '" data-act="workbench:enhsel:"><div class="wb-r1">仓库</div><div class="wb-r2">无需装船，直接强化</div></button>';
      for (const m of members) {
        const ship = Data().Ships.shipById(m.shipId);
        const sel = cur.enhMember === m.id ? ' sel' : '';
        const busy = (m.status === 'dispatched' || m.status === 'traveling' || m.status === 'repairing' || m.shipRepairing);
        const dis = busy ? ' dis' : '';
        h += '<button class="wb-recipe' + sel + dis + '" data-act="workbench:enhsel:' + m.id + '">'
          + '<div class="wb-r1">' + CTX.esc(m.name) + ' · ' + (ship ? CTX.esc(ship.name) : '?') + '</div>'
          + '<div class="wb-r2">' + (busy ? '出勤/维修中，不可强化' : '点击选择') + '</div>'
          + '</button>';
      }
      h += '</div>';
      const m = members.find(x => x.id === cur.enhMember);
      if (m || !cur.enhMember) h += equipEnhanceDetail(st, m);
      else h += '<div class="wb-note">选择一个成员查看装备强化成本与成功率。</div>';
      return h;
    }

    // ---- 强化舰船：列在港舰船（lost 除外）；驾驶员出勤/维修中则该船不在港 ----
    const Fl = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Fleet : null;
    const ships = (st.ships || []).filter(s => s && s.status !== "lost");
    h += '<div class="wb-sec">选择目标舰船（在港舰船；成功率按总装船坞驻舱成员的制造等级计算）</div>';
    if (!ships.length) return h + '<div class="wb-empty">船坞里没有可强化的舰船。</div>';
    h += '<div class="wb-enh-members">';
    for (const s of ships) {
      const ship = Data().Ships.shipById(s.shipId);
      const owner = s.memberId ? members.find(x => x.id === s.memberId) : null;
      const busy = !!(owner && (owner.status === 'dispatched' || owner.status === 'traveling' || owner.status === 'repairing' || owner.shipRepairing));
      const sel = cur.enhShip === s.id ? ' sel' : '';
      const lv = Math.max(0, Math.floor(Number(s.enhancementLevel) || 0));
      const sub = !owner ? '库存舰（无人驾驶） · 点击选择'
        : (busy ? '驾驶员 ' + CTX.esc(owner.name) + ' · 出勤/维修中，不可强化' : '驾驶员 ' + CTX.esc(owner.name) + ' · 点击选择');
      h += '<button class="wb-recipe' + sel + (busy ? ' dis' : '') + '" data-act="workbench:enhship:' + CTX.esc(s.id) + '">'
        + '<div class="wb-r1">' + CTX.esc(s.customName || (ship ? ship.name : '?')) + (Fl ? ' ' + Fl.label(s.id) : '')
        + ' <span class="dim">强化 Lv' + lv + '</span></div>'
        + '<div class="wb-r2">' + sub + '</div>'
        + '</button>';
    }
    h += '</div>';
    const shipInst = cur.enhShip ? ships.find(x => x.id === cur.enhShip) : null;
    if (!shipInst) return h + '<div class="wb-note">选择一艘舰船查看强化成本与成功率。</div>';
    const owner = shipInst.memberId ? members.find(x => x.id === shipInst.memberId) : null;
    const shipId = shipInst.shipId;
    const ship = Data().Ships.shipById(shipId);
    const curL = Math.max(0, Math.floor(Number(shipInst.enhancementLevel) || 0));
    const ES = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.ShipEnhancement : null;
    const prev = ES ? ES.getPreview(st, owner, shipId, curL, cur.slotId) : null;
    h += '<div class="wb-enh-detail">';
    h += '<div class="wb-sec">强化「' + CTX.esc(shipInst.customName || (ship ? ship.name : '')) + '」'
      + (shipInst.customName && ship ? '（' + CTX.esc(ship.name) + '）' : '')
      + (Fl ? ' ' + Fl.label(shipInst.id) : '')
      + '：Lv' + curL + ' → Lv' + (curL + 1) + '</div>';
    if (prev) {
      const cost = prev.cost || {};
      const costHtml = Object.keys(cost).map(k => CTX.resIcon(k) + CTX.resName(k) + ' ×' + cost[k]).join(' ');
      h += '<div class="wb-r2">成功率 <b>' + (prev.chance * 100).toFixed(1) + '%</b>（总装船坞驻舱'
        + (prev.workerName ? '「' + CTX.esc(prev.workerName) + '」' : '无人，按基础 Lv1')
        + ' · 制造 Lv' + prev.eng + '，舰船制造需求 Lv' + prev.req + '）</div>';
      h += '<div class="wb-r2">单次成本：' + costHtml + '</div>';
      h += '<div class="wb-note">失败照扣（每次尝试都扣料/星币/泰坦料）。材料随等级指数递增 N(L)=2^floor(L/5)。'
        + '强化成功提升 HP 上限与武器伤害（每 5 级一档）。</div>';
    }
    h += '<div class="wb-sec">连续强化次数（每次独立掷骰）</div>';
    h += '<div class="wb-stepper">'
      + '<button class="wb-step" data-act="workbench:count:-1">−</button>'
      + countInput()
      + '<button class="wb-step" data-act="workbench:count:1">+</button>'
      + '<span class="wb-chips">'
      + '<span class="wb-chip" data-act="workbench:chip:1">×1</span>'
      + '<span class="wb-chip" data-act="workbench:chip:5">×5</span>'
      + '<span class="wb-chip" data-act="workbench:chip:20">×20</span>'
      + '</span></div>';
    const canAdd = prev ? Prod().canAfford(st.res, prev.cost) : false;
    h += '<button class="wb-add' + (canAdd ? '' : ' off') + '" data-act="workbench:add"' + (canAdd ? '' : ' disabled') + '>'
      + '强化 ' + CTX.fmt(cur.count) + ' 次 · ' + CTX.esc(shipInst.customName || (ship ? ship.name : "未知舰船")) + (Fl ? ' ' + Fl.label(shipInst.id) : '') + '</button>';
    h += '</div>';
    return h;
  }

  function isShipTab() { return !!cur && cur.type === "manufacture" && cur.tab === "ship"; }
  // 当前线：null = 1 代默认护盾激光系（selectors.js:1486 shipAsmLine 默认 shield_laser）。
  function shipLineId() {
    const S = Data().Ships;
    return (cur && cur.shipLine) || (S && S.SHIP_LINES && S.SHIP_LINES[0].id) || "all";
  }
  // 六线标签条（照 1 代 shipeng-asm-line-tabs）：计数与归线全走 Data.Ships，UI 不另写舰名表。
  function shipLineBar() {
    const S = Data().Ships;
    if (!isShipTab() || !S.SHIP_LINES) return "";
    const ships = Object.values(S.SHIPS);
    const sel = shipLineId();
    let h = '<div class="wsc-tabs"><span class="wsc-tab' + (sel === "all" ? " on" : "")
      + '" data-act="workbench:shipline:all">全部<small>' + ships.length + '</small></span>';
    S.SHIP_LINES.forEach(function (l) {
      const n = ships.filter(function (s) { return S.shipLineOf(s.id) === l.id; }).length;
      if (!n) return;
      h += '<span class="wsc-tab' + (sel === l.id ? " on" : "") + '" data-act="workbench:shipline:' + l.id + '">'
        + CTX.esc(l.name) + '<small>' + n + '</small></span>';
    });
    return h + '</div>';
  }
  // 造船卡：照 1 代 renderShipAsmGrid 的三层结构（role → 舰名 → 等级/耗时 + 状态）+ 锁定角标 + 选中高亮。
  // 状态四档照 1 代：可建造 / 材料不足 / 需蓝图 / 核心 Lv 未达；门禁判定复用 cardState() 唯一出口。
  function shipCards() {
    const st = state();
    const S = Data().Ships;
    const line = shipLineId();
    const ships = Object.values(S.SHIPS).filter(function (s) {
      return line === "all" || S.shipLineOf(s.id) === line;
    }).sort(function (a, b) { return S.shipClassOf(a.id) - S.shipClassOf(b.id) || a.bodyLevelReq - b.bodyLevelReq; });
    if (!ships.length) return '<div class="wsc-empty">该系列暂无舰船</div>';
    return ships.map(function (s) {
      const c = cardState(s.id);
      let status, statusCls, locked;
      if (!c.gateOk) {
        locked = true;
        const isBp = /蓝图/.test(c.gateText || "");
        status = c.gateText || "锁定";
        statusCls = isBp ? "lock" : "lvl";
      } else if (!c.can) { status = "材料不足"; statusCls = "short"; locked = false; }
      else { status = "可建造"; statusCls = "can"; locked = false; }
      const roleCls = line === "archaeology" ? "arch" : line === "industrial" ? "ind" : line === "special" ? "sp" : "";
      const IM = (Data() && Data().IconMap) ? Data().IconMap : null;
      const ico = iconOf(IM ? IM.forShip(s.name, S.shipClassOf(s.id)) : null);
      const adjDur = timeLabel(s.id, s.buildTime);
      return '<button class="wsc-card' + (cur.recipeId === s.id ? " on" : "") + (locked ? " locked" : "") + '"'
        + ' data-act="workbench:sel:' + s.id + '" data-own-id="' + s.id + '" data-status="' + statusCls + '" data-locked="' + (locked ? 1 : 0) + '">'
        + (locked ? '<span class="wsc-icon-lock">🔒</span>' : "")
        + '<div class="wsc-top"><span>' + CTX.esc(S.shipClassName(s.id)) + '</span>'
        + '<span class="wsc-role ' + roleCls + '">' + CTX.esc(S.shipRoleOf(s.id)) + '</span></div>'
        + '<div class="wsc-name">' + ico + '<strong>' + CTX.esc(s.name) + '</strong></div>'
        + '<div class="wsc-bottom"><span>' + adjDur + ' / 艘</span>'
        + '<span class="wsc-status ' + statusCls + '">' + CTX.esc(status) + '</span></div>'
        + '</button>';
    }).join("");
  }

  // 部件子页签（2026-12-07）：照 1 代 SHIP_COMPONENT_CLASSES 按舰级分组。
  // 归线唯一出口 = Data.Recipes.componentClassOf，UI 不写配方 id 前缀清单。
  function isComponentTab() { return !!cur && cur.type === "manufacture" && cur.tab === "component"; }
  function compClassId() {
    const R = Data().Recipes;
    return (cur && cur.compClass) || (R && R.SHIP_COMPONENT_CLASSES && R.SHIP_COMPONENT_CLASSES[0].id) || "all";
  }
  function compClassBar() {
    const R = Data().Recipes;
    if (!isComponentTab() || !R || !R.SHIP_COMPONENT_CLASSES) return "";
    const list = R.COMPONENT || [];
    const sel = compClassId();
    let h = '<div class="wsc-tabs"><span class="wsc-tab' + (sel === "all" ? " on" : "")
      + '" data-act="workbench:compclass:all">全部<small>' + list.length + '</small></span>';
    R.SHIP_COMPONENT_CLASSES.forEach(function (c) {
      const n = list.filter(function (r) { return R.componentClassOf(r) === c.id; }).length;
      if (!n) return;
      h += '<span class="wsc-tab' + (sel === c.id ? " on" : "") + '" data-act="workbench:compclass:' + c.id + '">'
        + CTX.esc(c.name) + '<small>' + n + '</small></span>';
    });
    return h + '</div>';
  }

  // 舱段子页签（2026-11-25：建造从右栏挪入总装船坞，走 buildQueue 同款队列）。
  // ★ 2026-12-15：28 型 2 级全是蓝图 —— 买断后在本页出现，回船坞排队制造。
  //   未买蓝图的 2 级不显示（不再出现「缺 2 级蓝图」字样）；1 级照旧全列。
  function moduleCard(key) {
    const st = state();
    const S = Data().Ships;
    const def = S.moduleSpec(key);
    if (!def) return "";
    const cost = unitCost(key) || {};
    // 计数 / 入队必须与 production.enqueueModule 同一口径（按配方键，不按 type）
    const have = (st.base.modules.owned || []).filter(m => S.moduleKeyOf(m) === key).length;
    const queued = ((st.base.industry && st.base.industry.moduleQueue) || [])
      .reduce((n, it) => n + (it.moduleType === key ? Math.max(0, (it.repeat || 1) - (it.done || 0)) : 0), 0);
    const dur = timeLabel(key, S.moduleBuildTime(key));
    // ★ 2026-12-22：门禁 + 材料可负担统一走 cardState()（与实时刷新、其它配方卡同口径）。
    //   旧实现只判 lvLocked / full，漏了 Prod().canAfford → 没材料也一律挂「可制造」。
    const cs = cardState(key);
    const badge = cs.gateOk ? (cs.can ? '可制造' : '缺料') : (cs.gateText || '锁定');
    const badgeCls = !cs.gateOk ? 'lock' : (cs.can ? 'can' : 'short');
    const costTxt = Object.keys(cost).map(k => CTX.resName(k) + ' ' + cost[k]).join(' · ');
    return '<button class="wb-recipe' + (cur.recipeId === key ? ' sel' : '') + (cs.can ? '' : ' dis') + '" data-act="workbench:sel:' + key + '">'
      + '<div class="wb-ric"><span class="wb-ic" style="color:' + CTX.esc(def.color || '') + '">' + CTX.esc(def.icon || '▣') + '</span> '
      + CTX.esc(def.name) + ' <span class="wb-qty">已有 ' + have + (queued ? ' · 排队 ' + queued : '') + '</span></div>'
      + '<span class="wb-badge ' + badgeCls + '">' + badge + '</span>'
      + (def.effect ? '<div class="wb-r2 wb-r2-eff">' + CTX.esc(def.effect) + '</div>' : '')
      + '<div class="wb-r2">' + dur + ' / 个 · ' + CTX.esc(costTxt) + '</div>'
      + '</button>';
  }
  function moduleCards() {
    const S = Data().Ships;
    const t1 = Object.keys(S.BASE_MODULES);
    const head = (title, sub) => '<div class="wb-mgroup"><b>' + title + '</b><span>' + sub + '</span></div>';
    let h = head("1 级舱段", t1.length + " 种 · 基础产能");
    h += t1.map(moduleCard).join("");
    // 2026-12-15：买断蓝图后，19 型势力 2 级 + 9 型 II 型都在这里排队制造。
    const st = state();
    const t2 = Object.keys(S.MODULE_TIER2 || {}).filter(k => !S.hasTier2Blueprint || S.hasTier2Blueprint(st, k));
    if (t2.length) {
      h += head("2 级舱段 · 已解锁蓝图", t2.length + " 种 · 需母舰核心 Lv.2 · 势力商店买断蓝图 · 可重复制造");
      h += t2.map(moduleCard).join("");
    }
    return h;
  }

  // 反应实验室（增强剂）配方卡：成本经 Booster.craftCost 重映射（与引擎 enqueue 同口径），
  // 显示名取 BOOSTER_ITEMS.name；需蓝图者锁死。按当前分类标签过滤。
  function boosterCards() {
    const st = state();
    const B = BEngine();
    const cat = boosterCat();
    const R = (window.BOOSTER_RECIPES || []).filter(r => bInCat(r, cat));
    if (!R.length) return '<div class="wb-empty">该分类暂无可生产配方。</div>';
    const hasBp = (id) => (st.ownedBlueprints || []).includes("booster:" + id);
    return R.map(function (r) {
      const durTxt = timeLabel(r.id, r.time) + " / 批";
      const item = (B && B.getItem(r.itemId)) || { name: r.name };
      const IM = (Data() && Data().IconMap) ? Data().IconMap : null;
      return recipeCardHTML(r.id, item.name, (r.output && r.output.qty) || 1,
        iconOf(IM ? IM.lookup(item.name) : null), durTxt, CTX.boosterFxLabel(item));
    }).join("");
  }

  // 制造车间（装备）分类：槽位分组 + 探针 + 燃料，对齐 1 代装备工程页
  // （1 代 EQUIPMENT_ENGINEERING_CATEGORIES 里 fuel / probes 就是同级分类）。
  // 改装件（rig）本作无装备数据 → 该组恒空，自动从标签条里消失。
  const EQ_SLOT_META = [{ id: "high", name: "高槽" }, { id: "mid", name: "中槽" }, { id: "low", name: "低槽" }, { id: "rig", name: "改装件" }, { id:"drone", name:"无人机" }, {id:"drone_gear",name:"无人机装备"}];
  // 可制造池 = 槽位内剔除 droppableOnly（10/10 签名装标准型只掉不造）。
  // ★ 一级标签数字 / 二级子标签数字 / 卡片列表必须同池：旧实现标签数取 bySlot().length 未剔，
  //   于是「高槽 52」点进去只有 49 张（高槽多算 3 / 中槽 1 / 低槽 2），数字对不上。
  function equipCraftPool(slot) {
    const E = EData();
    if (!E) return [];
    if(slot==="drone_gear")return E.byCategory(slot);
    return (E.bySlot(slot) || []).filter(function (eq) { return !eq.droppableOnly; });
  }
  // 二级子标签（2026-12-06 实装）：槽位是一级，功能类别是二级。
  // 1 代装备工程的一级本来就是功能分类（采矿装备 / 采气装备 / 武器系统 / 防御维修 / 考古装备…），
  // 本作把一级改成按槽位分组后，功能这个维度就得下沉成子标签 —— 否则高槽 52 张里
  // 武器 / 采矿 / 采气 / 考古全糊在一排，等于把 1 代的三层结构压平了。
  // 改装件例外：1 代「改装件」二级是「按 9 个系列单选」，本作同构，走 RIG_SERIES 的
  // stackGroup（14 系列 ≈ 70 件），标签名直接取 label，UI 不另写一份中文。
  // 弹药 / 燃料 / 考古探针是单一品类，不出二级。
  // 同一个 cat 键在不同槽位含义不同（mid|mining = 无人机控制单元，low|mining = 采矿提升器），
  // 所以标签必须按槽位分开写，不能共用一张表。
  const EQ_SUB_LABEL = { drone:{drone:"轻型",drone_medium:"中型",drone_heavy:"重型"},
    high: {drone_gear:"无人机装备", combat: "武器", mining: "采矿", gas: "采气", archaeology: "考古" },
    mid:  {drone_gear:"无人机装备", mining: "工业无人机", shield: "护盾", repair: "维修", industry: "冶炼", archaeology: "考古" },
    low:  {drone_gear:"无人机装备", mining: "采矿", gas: "采气", salvage: "打捞", repair: "维修", archaeology: "考古" },
  };
  const EQ_SUB_ORDER = { drone:["drone","drone_medium","drone_heavy"],
    high: ["drone_gear","combat", "mining", "gas", "archaeology"],
    mid:  ["drone_gear","mining", "shield", "repair", "industry", "archaeology"],
    low:  ["drone_gear","mining", "gas", "salvage", "repair", "archaeology"],
  };
  // 三级子标签（2026-12-06，用户选 A：完全复刻 1 代三层结构）。
  // 判定口径直接照 1 代 getEquipEngSubtabId（js/data/equipment.js:774-802）：
  //   weapons → combat.weaponType（laser / missile / cannon）
  //   defense → combat.kind === "damageControl" 归损伤控制；combat.kind === "repair" 走 combat.target
  //             （shield / armor / structure）；纯护盾容量件（1 代 shield_ext_small）单独归护盾
  // 本作一级是槽位，1 代的「防御维修」被拆到 mid|shield / mid|repair / low|repair 三个二级里，
  // 所以每个二级内只保留它自己那两个子项，不为三级去重建一个跨槽位的二级（那会跟一级槽位打架）。
  // 只有这三处有三层：高槽武器 21（7/7/7）、中槽护盾 7、低槽维修 14。
  // ⚠️ 键必须是「槽位|二级」复合，否则 mid|mining（无人机）与 low|mining（采矿）会串。
  const EQ_TIER3 = {
    "high|combat": {
      order: ["laser", "missile", "cannon"],
      list: [{ id: "laser", name: "激光炮" }, { id: "missile", name: "导弹发射器" }, { id: "cannon", name: "射弹炮" }],
      of: function (eq) { return (eq.combat && eq.combat.weaponType) || "other"; },
    },
    "mid|shield": {
      order: ["shield", "damageControl"],
      list: [{ id: "shield", name: "护盾扩展" }, { id: "damageControl", name: "损伤控制" }],
      of: function (eq) {
        if (eq.combat && eq.combat.kind === "damageControl") return "damageControl";
        if (eq.bonuses && typeof eq.bonuses.shieldCapacity === "number") return "shield";
        return "other";
      },
    },
    "low|repair": {
      order: ["armor", "structure"],
      list: [{ id: "armor", name: "装甲维修" }, { id: "structure", name: "结构修理" }],
      of: function (eq) { return (eq.combat && eq.combat.target) || "other"; },
    },
  };
  // 三级只在「已选定一个具体二级」时出现：停在「全部」上不显示第三排（避免出现无意义的空维度）
  function equipTier3Def() {
    if (cur.type !== "equip" || cur.tab === "dismantle") return null;
    const cat = equipCat();
    if (!cat || cat === "ammo" || cat === "fuel" || cat === "probe") return null;
    const sub = equipSub();
    if (!sub || sub === "all") return null;
    return EQ_TIER3[cat + "|" + sub] || null;
  }
  function equipSub2List() {
    const def = equipTier3Def();
    if (!def) return [];
    const cat = equipCat(), sub = equipSub();
    const pool = equipCraftPool(cat).filter(function (eq) { return (eq.cat || "other") === sub; });
    const seen = {};
    pool.forEach(function (eq) { const k = def.of(eq); seen[k] = (seen[k] || 0) + 1; });
    const keys = def.order.filter(function (k) { return seen[k]; })
      .concat(Object.keys(seen).filter(function (k) { return def.order.indexOf(k) < 0; }).sort());
    const out = keys.map(function (k) {
      const hit = def.list.filter(function (x) { return x.id === k; })[0];
      return { id: k, name: hit ? hit.name : k, n: seen[k] };
    });
    if (out.length < 2) return [];
    return [{ id: "all", name: "全部", n: pool.length }].concat(out);
  }
  function equipSub2() {
    const list = equipSub2List();
    if (!list.length) return "";
    return list.some(function (c) { return c.id === cur.equipSub2; }) ? cur.equipSub2 : list[0].id;
  }
  function equipSubList() {
    const cat = equipCat();
    const pool = equipCraftPool(cat);
    if (!pool.length) return [];
    if(cat==="drone_gear")return [{id:"all",name:"全部",n:pool.length},...["high","mid","low","rig"].map((id,i)=>({id,name:["高槽","中槽","低槽","改装件"][i],n:pool.filter(eq=>eq.slot===id).length}))];
    if (cat === "rig") {
      const RS = (EData() && EData().RIG_SERIES) || [];
      const out = [];
      RS.forEach(function (s) {
        const n = pool.filter(function (eq) { return eq.stackGroup === s.stackGroup; }).length;
        if (n) out.push({ id: s.stackGroup, name: s.label, n: n });
      });
      if (out.length < 2) return [];
      return [{ id: "all", name: "全部", n: pool.length }].concat(out);
    }
    const order = EQ_SUB_ORDER[cat] || [];
    const labels = EQ_SUB_LABEL[cat] || {};
    const seen = {};
    pool.forEach(function (eq) { const c = eq.cat || "other"; seen[c] = (seen[c] || 0) + 1; });
    // 先走固定顺序，再把表里没列到的键（以后新增 cat）按字母序兜底追加，避免新数据静默消失
    const keys = order.filter(function (k) { return seen[k]; })
      .concat(Object.keys(seen).filter(function (k) { return order.indexOf(k) < 0; }).sort());
    const out = keys.map(function (k) { return { id: k, name: labels[k] || k, n: seen[k] }; });
    if (out.length < 2) return [];            // 只有一类就不摆一排仅含「全部」的假标签
    return [{ id: "all", name: "全部", n: pool.length }].concat(out);
  }
  function equipSub() {
    const list = equipSubList();
    if (!list.length) return "";
    return list.some(function (c) { return c.id === cur.equipSub; }) ? cur.equipSub : list[0].id;
  }
  function equipCatList() {
    const E = EData();
    const list = E ? EQ_SLOT_META.map(m => ({ id: m.id, name: m.name, n: equipCraftPool(m.id).length })).filter(c => c.n > 0) : [];
    // 弹药（2026-12-06）：1 代弹药属装备工程产线（ammunition.js category:"ammunition"，
    // 技能映 equipmentEngineering），与装备 / 燃料 / 探针同面板 → 本作制造车间，排在燃料前。
    const AM = (Data().Recipes && Data().Recipes.AMMO) || [];
    if (AM.length) list.push({ id: "ammo", name: "弹药", n: AM.length });
    const FR = (Data().Recipes && Data().Recipes.FUEL) || [];
    if (FR.length) list.push({ id: "fuel", name: "燃料", n: FR.length });
    list.push({ id: "probe", name: "考古探针", n: probeCraftable().length });
    return list;
  }
  function equipCat() {
    const list = equipCatList();
    if (!list.length) return "high";
    return list.some(c => c.id === cur.equipCat) ? cur.equipCat : list[0].id;
  }
  function gearToolbar() {
    if (cur.type !== "equip" || cur.tab === "dismantle" || ["ammo","fuel","probe"].includes(equipCat())) return "";
    return '<div class="gs-tools"><input type="search" aria-label="搜索当前分类装备" placeholder="搜索装备或档位" value="'+CTX.esc(cur.gearQuery || "")+'">'
      + '<label><input type="checkbox" '+(cur.onlyReady?"checked":"")+'>仅显示可制造</label></div>';
  }
  function filterGear(root) {
    const box = root.querySelector(".wb-recipes");
    if (!box || !box.querySelector(".gs")) return;
    const q = (cur.gearQuery || "").trim().toLowerCase();
    let total = 0;
    for (const group of box.querySelectorAll(".gs")) {
      const label = group.querySelector("summary span").textContent.toLowerCase();
      let count = 0, ready = 0;
      for (const node of group.querySelectorAll(".wb-recipe")) {
        const can = node.classList.contains("can");
        const match = !q || label.includes(q) || EData().byId(node.dataset.ownId).name.toLowerCase().includes(q);
        node.hidden = !match || (!!cur.onlyReady && !can);
        if (!node.hidden) { count++; if (can) ready++; }
      }
      group.hidden = !count;
      total += count;
      const text = ready+"/"+count+" 可制造";
      const counter=group.querySelector("small");
      if (counter.textContent!==text) counter.textContent=text;
      const search = q || cur.onlyReady;
      if (search && !group.dataset.filtering) {
        group.dataset.filtering = group.open ? "open" : "closed";
        group.open=true;
      } else if (!search && group.dataset.filtering) {
        group.open=group.dataset.filtering==="open";
        delete group.dataset.filtering;
      }
    }
    box.querySelector(".gs-empty").hidden = total>0;
  }
  function equipCards() {
    if (cur.type === "equip" && cur.tab === "dismantle") return dismantleCards();
    if (equipCat() === "ammo") return ammoCards();
    if (equipCat() === "fuel") return fuelCards();
    if (equipCat() === "probe") return probeCards();
    const st = state();
    const E = EData();
    if (!E) return '<div class="wb-empty">装备数据未就绪。</div>';
    // 二级子标签过滤（2026-12-06）：与标签数字同池同口径，切换槽位时 handle 会把 equipSub 清空。
    const cat = equipCat();
    const sub = equipSub();
    const pool = equipCraftPool(cat);
    // 1 代 droppableOnly（10/10 签名装标准型）只掉不造，从制造卡池剔除（已由 equipCraftPool 处理）；
    // 改良型带 inputEquipment，照常可造。
    const R = (sub && sub !== "all")
      ? pool.filter(function (eq) { return cat==="drone_gear"?eq.slot===sub:cat === "rig" ? eq.stackGroup === sub : (eq.cat || "other") === sub; })
      : pool;
    // 三级子标签过滤（2026-12-06，A 方案）：只在二级已选定且该二级有三级定义时叠加
    const sub2 = equipSub2();
    let R2 = R;
    if (sub2 && sub2 !== "all") {
      const def3 = equipTier3Def();
      if (def3) R2 = R.filter(function (eq) { return def3.of(eq) === sub2; });
    }
    if (!R2.length) return '<div class="wb-empty">该分类暂无可制造装备。</div>';
    return window.NSK.UI.GearSections.sections(R2, eq=>eq, function (eq) {
      const tier = Math.min(5, Math.floor((eq.level - 1) / 20) + 1);
      const adjDur = timeLabel(eq.id, eq.time);
      const IM = (Data() && Data().IconMap) ? Data().IconMap : null;
      const improved=eq.deathspaceVariant==="supervisor";
      const mark=eq.deathspaceTier===8 ? "X" : eq.signature && improved ? "Θ" : "";
      const name=mark==="X" ? eq.name.replace("X型","") : mark==="Θ" ? eq.name.replace(/·Θ$/, "") : eq.name;
      const badge=mark ? '<span class="gs-theta" title="'+mark+' 型" aria-label="'+mark+' 型">'+mark+'</span>' : "";
      if (eq.droneGear) return recipeCardHTML(eq.id,name,1,iconOf(eq.img),adjDur,eq.description);
      if (eq.drone) return recipeCardHTML(eq.id,name,1,iconOf(eq.img),adjDur+" · "+eq.drone.mbps+" Mbit/s",eq.description);
      return recipeCardHTML(eq.id, name + (eq.deathspaceTier || eq.signature ? "" : " T"+tier), 1, badge+iconOf(IM ? IM.forEquipment(eq) : null), adjDur+" / 批");
    }, "make") + '<div class="gs-empty" hidden>当前分类没有符合条件的装备</div>';
  }
  // 弹药卡（制造车间 · 弹药，对齐 1 代装备工程 ammunition 分类）：一次入队产出 qty 发。
  //   T1 入 state.res 计数（资源键 ammo_laser / ammo_missile / ammo_cannon），
  //   T2 入实例栈 state.ammo（与战斗侧 AmmoStacks 同真值源）。
  //   库存由 ownedOf(id) 按档位分别取，与卡片右下「库存 N」一致。
  function ammoCards() {
    const AM = (Data().Recipes && Data().Recipes.AMMO) || [];
    if (!AM.length) return '<div class="wb-empty">弹药配方未就绪。</div>';
    return AM.map(function (r) {
      const adj = timeLabel(r.id, r.dur);
      const t2 = r.tier === "T2";
      const IM = (Data() && Data().IconMap) ? Data().IconMap : null;
      return recipeCardHTML(r.id, (r.name || "弹药") + " · " + (t2 ? "T2" : "T1"), r.qty,
        iconOf(IM ? IM.forAmmo(r.id) : null) || (t2 ? "🔸 " : "🔫 "), adj + " / 批");
    }).join("");
  }
  // 燃料卡（制造车间 · 燃料，对齐 1 代装备工程 fuel 分类）：一次入队产出 qty，
  // 成品进唯一燃料池（Base.setFuel），不入 state.res。与装备 / 探针共用制造车间槽位。
  function fuelCards() {
    const FR = (Data().Recipes && Data().Recipes.FUEL) || [];
    if (!FR.length) return '<div class="wb-empty">燃料配方未就绪。</div>';
    return FR.map(function (r) {
      const adj = timeLabel(r.id, r.dur);
      // 2026-12-06：燃料图在 1 代 consumables（标准/强化/超纯燃料单元），按显示名查
      const IM = (Data() && Data().IconMap) ? Data().IconMap : null;
      return recipeCardHTML(r.id, r.name || "燃料单元", r.qty,
        iconOf(IM ? IM.lookup(r.name) : null) || "⛽ ", adj + " / 批");
    }).join("");
  }
  // 探针卡：一次入队产出 craft.batch 支，卡片显示「×N 支」与考古池库存。
  function probeEffect(p) {
    const scan = p.scanBonus ? "扫描强度 +" + p.scanBonus : "基础扫描强度";
    const cycle = p.cycleReduction ? "考古周期 −" + Math.round(p.cycleReduction * 100) + "%" : "标准周期";
    return scan + " · " + cycle;
  }
  function probeCards() {
    const P = probeCraftable();
    if (!P.length) return '<div class="wb-empty">探针数据未就绪。</div>';
    return P.map(p => {
      const adj = timeLabel(p.id, p.craft.time);
      const IM = (Data() && Data().IconMap) ? Data().IconMap : null;
      return recipeCardHTML(p.id, p.name + " ×" + (p.craft.batch || 1) + " 支", 1,
        iconOf(IM ? IM.lookup(p.name) : null) || "🔬 ", adj + " / 批", probeEffect(p));
    }).join("");
  }
  function instanceButton(st, itemId) {
    const n = Prod().availableInstances(st, itemId).length;
    if (!n) return "";
    return '<button class="wb-step wb-instance-action" data-act="workbench:instance">'
      + (itemId ? "选择强化或词条装备制造 1 件" : "选择强化或词条装备拆解") + "（" + n + "）</button>";
  }

  function chooseInstance() {
    const owner = cur, st = state(), dismantle = cur.tab === "dismantle";
    const recipe = cur.recipeId, gear = !dismantle && EData().byId(recipe);
    if (!dismantle && !gear?.inputEquipment) return;
    const choices = Prod().availableInstances(st, dismantle ? null : gear.inputEquipment.itemId);
    const dialog = document.createElement("dialog");
    dialog.className = "wb-cancel-preview wb-instance-dialog";
    dialog.innerHTML = '<h3>' + (dismantle ? "单件拆解" : "制造「" + CTX.esc(gear.name) + "」×1") + '</h3>'
      + '<select aria-label="选择要消耗的装备"><option value="">请选择库存中的独立装备</option></select>'
      + '<div class="wb-instance-info"></div><p>将消耗选中的装备，强化等级和词条不会保留。</p>'
      + '<footer><button autofocus>返回</button><button disabled>' + (dismantle ? "确认拆解" : "确认制造") + '</button></footer>';
    const select = dialog.querySelector("select"), info = dialog.querySelector(".wb-instance-info");
    const [back, confirm] = dialog.querySelectorAll("button");
    for (const e of choices) {
      const eq = EData().byId(e.itemId);
      if (eq) select.add(new Option(eq.name + " +" + e.level + " · " + e.affixes.length + " 词条 #" + e.uid.slice(3), e.uid));
    }
    select.onchange = () => {
      const e = choices.find(x => x.uid === select.value);
      confirm.disabled = !e;
      info.textContent = "";
      if (!e) return;
      const traits = e.affixes.map(a => (a.label || a.series || "词条") + " " + (a.quality || "") + " +" + Math.round(a.value * 1000) / 10 + "%");
      info.textContent = traits.join("、") || "无词条";
      if (dismantle) {
        const materials = Prod().dismantlePreview(st, e.itemId, 1).back;
        const line = document.createElement("div");
        line.textContent = "预计回收：" + (Object.entries(materials).map(([k,n]) => CTX.resName(k) + " ×" + n).join("、") || "无回收");
        info.appendChild(line);
      }
    };
    dialog.onclose = () => dialog.remove();
    back.onclick = () => dialog.close();
    confirm.onclick = () => {
      const e = choices.find(x => x.uid === select.value);
      if (!e || confirm.disabled) return;
      confirm.disabled = true;
      dialog.close();
      if (cur !== owner || state() !== st || cur.recipeId !== recipe || (cur.tab === "dismantle") !== dismantle) return;
      const r = dismantle ? Prod().dismantleEquipment(st, e.itemId, 1, e.uid)
        : Prod().buildEquipment(st, recipe, 1, owner.slotId, e.uid);
      CTX.toast(r.ok ? (dismantle ? "已拆解「" + r.name + "」" : "已加入队列 · " + gear.name + " ×1") : r.err);
      CTX.renderView();
      if (cur === owner) { render(); if (rdIsOpen()) renderRecipeDetail(); }
    };
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  function dismantleCards() {
    const st = state();
    const E = EData();
    if (!E) return '<div class="wb-empty">装备数据未就绪。</div>';
    const inv = st.equipment || {};
    const ids = Object.keys(inv).filter(function (id) { return (inv[id] || 0) > 0; });
    const special = instanceButton(st, null);
    if (!ids.length) return special || '<div class="wb-empty">暂无可拆解的库存装备。先到「制造」页造一些吧。</div>';
    return special + ids.map(function (id) {
      const eq = E.byId ? E.byId(id) : null;
      if (!eq) return "";
      const have = inv[id];
      const cnt = Math.max(1, Math.min(have, (cur.dcnt && cur.dcnt[id]) || 1));
      const prev = Prod().dismantlePreview(st, id, cnt);
      const backTxt = Object.keys(prev.back).length ? inStr(prev.back, false) : "无回收";
      return '<div class="wb-dcard">'
        + '<div class="wb-r1">' + CTX.esc(eq.name) + ' · 库存 ' + have + '</div>'
        + '<div class="wb-r2">回收率 ' + Math.round(prev.rate * 100) + '% · 预计回收：' + backTxt + '</div>'
        + '<div class="wb-stepper">'
        + '<button class="wb-step" data-act="workbench:dcount:' + id + ':-1">−</button>'
        + '<div class="wb-count">' + cnt + '</div>'
        + '<button class="wb-step" data-act="workbench:dcount:' + id + ':1">+</button>'
        + '<button class="wb-add" data-act="workbench:dismantle:' + id + '">拆解 ' + cnt + ' 件</button>'
        + '</div></div>';
    }).join("");
  }

  // 减速原因文案（2026-12-18）：key 来自 Production.slowdownsOf，mult = 耗时放大倍数。
  const SLOW_TXT = {
    fuel: function (m) { return "断油（没燃料）：耗时 ×" + fmtMult(m); },
    unmanned: function (m) { return "无人驻舱：耗时 ×" + fmtMult(m); },
    overdue: function (m) { return "欠薪：耗时 ×" + fmtMult(m); },
    grid: function (m) { return "电网供电不足：耗时 ×" + fmtMult(m); },
  };
  function fmtMult(m) {
    const n = Math.round((Number(m) || 1) * 100) / 100;
    return String(n);
  }

  function researchUnlockHint(stats) {
    return cur.type === "invent" && stats.total === 0 && !state().base.bodyLevel
      ? "母舰核心达到 Lv.2 解锁研究队列" : "";
  }
  function queueHeading(hs) {
    if (researchUnlockHint(hs)) return "研究队列 · 未解锁";
    return "队列 · " + hs.used + " / " + hs.total + (hs.used >= hs.total ? ' <span class="wb-full">已满</span>' : "");
  }
  function queueRows() {
    const now = Engine().GameTime?.now ? Engine().GameTime.now(state()) : Date.now();
    const st = state();
    const unit = Prod().unitStats(st, cur.type, cur.slotId);
    const list = jobs().filter(job=>job.it.unitId===unit.id);
    const counts = {};
    if (!list.length) return '<div class="wb-empty">' + (researchUnlockHint(unit) || "队列为空。选择配方后点「加入队列」。") + '</div>';
    return list.map((job, li) => {
      const it = job.it;
      const position = counts[job.qk] || 0;
      counts[job.qk] = position + 1;
      const queued = position > 0;
      // 进度与剩余时间按「当前真实单批耗时」算（2026-12-18）：过去直接用静态 it.dur，
      // 被运行时减速（断油/欠薪/无人驻舱等）拖慢时进度条 20s 走满并定格在「剩余 ≈ 20s」，看着像卡死。
      // liveDurOf 与结算 effDur 同源；断油把起表点 startedAt 后移，这里读它已自动生效。
      const qt = String(job.qk || "").replace(/Queue$/, "");
      let liveDur = it.dur;
      if (!queued && Prod().liveDurOf) {
        try { liveDur = Prod().liveDurOf(st, qt, it, now, unit.slotId) || it.dur; } catch (e) { liveDur = it.dur; }
      }
      if (!(liveDur > 0)) liveDur = it.dur || 1;
      // 减速原因直示（断油 / 无人驻舱 / 欠薪 / 电网）：只报真生效的，且只挂在活跃队首行
      let slows = [];
      if (!queued && Prod().slowdownsOf) {
        try { slows = Prod().slowdownsOf(st, qt, unit.slotId) || []; } catch (e) { slows = []; }
      }
      // 断油不在 liveDur 里（它靠 processWithFuel 后移 startedAt 减速）：进度 p 读 startedAt 已正确，
      // 但「剩余」是等效工时，换算回真实墙钟还要乘 1/drySpeed；其余减速已含在 liveDur 内，不重复乘。
      const fuelSlow = slows.find(function (s) { return s.key === "fuel"; });
      const wallMult = fuelSlow ? fuelSlow.mult : 1;
      // 精炼停摆期间进度与剩余时间自动冻结：停摆秒数已剪进 it.startedAt（Production.applyStallOf）
      const p = queued ? 0 : Math.max(0, Math.min(1, ((it.pausedAt ?? now) - it.startedAt) / 1000 / liveDur));
      const remain = queued ? 0 : Math.max(0, (it.repeat - it.done - p) * liveDur * wallMult);
      const remainTxt = queued ? (job.qk === "smeltQueue" ? '等待精炼环空闲' : '等待前 ' + position + ' 项完成') : durFmt(remain);
      const slowHtml = slows.length ? '<div class="wb-job-slow">⚠ ' + slows.map(function (s) {
        const f = SLOW_TXT[s.key];
        return f ? f(s.mult) : (s.key + "：耗时 ×" + fmtMult(s.mult));
      }).join(" · ") + '</div>' : "";
      // 进度中的状态词按队列区分，避免增强剂显示成「冶炼中」
      const QK_LABEL = { buildQueue: '建造中', moduleQueue: '建造中', boosterQueue: '合成中', inventQueue: '研发中', manufactureQueue: '制造中', equipQueue: '制造中', smeltQueue: '冶炼中', enhanceQueue: '强化中', equipEnhanceQueue: '装备强化中' };
      const status = it.done >= it.repeat ? '完成'
        : queued ? '排队中'
        : it.outType === "componentRecovery" ? '拆解中' : it.outType === "study" ? '研究中' : (QK_LABEL[job.qk] || '生产中');
      let batch = '批 ' + it.done + '/' + it.repeat;
      let progressText = status + (queued ? ' · ' + remainTxt : ' · 剩余 ≈ ' + remainTxt);
      if (!queued && it.outType === "componentRecovery" && it.pausedAt != null)
        progressText = "拆解暂停 · 等待符合冶炼等级的驻舱人员";
      let output = "";
      if (job.ammo) {
        const qty = it.qty || job.ammo.qty;
        const count = it.ammoProduced ?? it.done * qty;
        const estimate = it.ammoProducedPartial || (it.ammoProduced == null && it.done > 0);
        batch = queued ? '已完成 ' + it.done + '/' + it.repeat + ' 批'
          : '第 ' + Math.min(it.done + 1, it.repeat) + '/' + it.repeat + ' 批';
        output = '<div class="wb-job-sub wb-ammo-output">已入库' + (estimate ? '至少 ' : ' ')
          + count.toLocaleString("zh-CN") + ' 发 · 每批基础 ' + qty + ' 发</div>';
        if (!queued) {
          const seconds = Math.ceil((1 - p) * liveDur * wallMult);
          progressText = '本批剩余 ' + durFmt(seconds) + ' · 整单约剩 ' + durFmt(Math.ceil(remain));
        }
      }
      // ★ 2026-12-24 调序：↑/↓ 在同一槽位局部队列内交换相邻项（含正在生产的队首），不跨槽位
      const moves = (li > 0 ? '<span class="wb-move" data-act="workbench:move:' + job.qk + ':' + job.i + ':-1" title="上移">↑</span>' : '')
        + (li < list.length - 1 ? '<span class="wb-move" data-act="workbench:move:' + job.qk + ':' + job.i + ':1" title="下移">↓</span>' : '');
      return '<div class="wb-job' + (queued ? ' queued' : '') + '">'
        + '<div class="wb-job-top"><span>' + CTX.esc(job.out) + ' · ' + batch + '</span>'
        + '<span class="wb-moves">' + moves + '</span>'
        + '<span class="wb-x" data-act="workbench:cancel:' + job.qk + ':' + job.i + '">×</span></div>'
        + '<div class="wb-bar"><i style="width:' + (Math.round(p * 1000) / 10) + '%"></i></div>'
        + output + '<div class="wb-job-sub">' + progressText + '</div>'
        + slowHtml
        + '</div>';
    }).join("");
  }

  // 面板拆成三段各自成函数（2026-12-12）：切页签 / 换分类只影响右栏，
  // 头部（标题 / 槽位统计 / 增强剂条）与左栏（舱段明细 / 驻舱 / 队列）内容完全不变，
  // 让 render("right") 能把它们原样留着，不必整块 innerHTML 重造。
  // 三段各自调 headStats()：纯读、无副作用，重复算一次远比重建 DOM 便宜。
  function workbenchSummary(hs) {
    const pct = hs.speedPct;
    const gear = cur.type === "smelt" ? Prod().smeltEquipmentSpeed(state()) : 0;
    return "槽位 " + hs.used + "/" + hs.total + (pct ? " · 耗时 " + (pct > 0 ? "−" : "+") + Math.abs(pct) + "%" : "")
      + (gear > 0 ? " · 装备冶炼速度 +" + Number((gear * 100).toFixed(2)) + "%" + (gear >= 0.5 ? "（已达上限）" : "") : "");
  }
  function headHtml() {
    const hs = headStats();
    return '<div class="wb-head"><div><b>' + CTX.esc(hs.name) + '</b><span class="wb-sub">' + workbenchSummary(hs) + '</span></div>'
      + '<span class="wb-close" data-act="workbench:close">×</span></div>'
      // 本舱段对应的增强剂组（2026-12-12）：冶炼 / 舰船工程 / 装备制造 / 增幅剂制造
      // 各在自家工作台顶部装卸，瓶子本来就只在这条产线烧（Booster.activeCategories 常驻）。
      + (CTX.boosterStripHtml ? CTX.boosterStripHtml(cur.type) : "");
  }

  // 左栏（PC 宽屏）：舱段明细 + 队列。与页签 / 分类无关，切页签不重建。
  function leftHtml() {
    const hs = headStats();
    let detail = "";
    if (cur.detailBuilder) {
      let dh = "";
      try { dh = cur.detailBuilder() || ""; } catch (e) { dh = ""; }
      if (dh) detail = '<div class="wb-detail base-focus-panel">' + dh + '</div>';
    }
    return detail
      + '<div class="wb-queue-dock"><div class="wb-sec wb-queue-sec">' + queueHeading(hs) + '</div>'
      + '<div class="wb-queue">' + queueRows() + '</div></div>';
  }

  // 右栏：页签 + 分类条 + 配方卡 + 提示 + 主按钮。切页签 / 换分类 / 换研究档位时只重建这一段。
  function recoveryPanel() {
    const R = Data().Recipes, st = state();
    const list = R.COMPONENT.filter(r => R.componentClassOf(r) !== "titan" && !r.out.startsWith("titan_"));
    const selected = list.find(r => r.out === cur.recoveryId) || list.find(r => st.res[r.out] >= 1) || list[0];
    cur.recoveryId = selected.out;
    const cls = R.componentClassOf(selected);
    const tabs = R.SHIP_COMPONENT_CLASSES.filter(c => list.some(r => R.componentClassOf(r) === c.id)).map(c =>
      '<button class="rc-filter" aria-pressed="' + (cls === c.id) + '" data-act="workbench:recoverClass:' + c.id + '">' + CTX.esc(c.name.replace("部件","")) + '</button>').join("");
    const cards = list.filter(r => R.componentClassOf(r) === cls).map(r =>
      '<button class="rc-item" aria-pressed="' + (r === selected) + '" data-act="workbench:recoverPick:' + r.out + '">'
      + '<span>' + CTX.resIcon(r.out) + '</span><strong>' + CTX.esc(r.name) + '</strong><small data-rc-stock="' + r.out + '">库存 ×' + Math.floor(st.res[r.out] || 0) + '</small></button>').join("");
    return '<div class="wb-rig-wrap rc-panel"><div class="rc-filters">' + tabs + '</div><div class="rc-items">' + cards
      + '</div><div class="rc-controls"><b>拆解数量</b><button data-act="workbench:recoverMinus" aria-label="减少数量">−</button>'
      + '<input aria-label="拆解数量" class="wb-recovery-count" type="number" min="1" max="9999" value="1">'
      + '<button data-act="workbench:recoverPlus" aria-label="增加数量">＋</button><button data-act="workbench:recoverMax">全部</button></div>'
      + '<div class="wb-recovery-info">' + recoveryDetails(selected.out,1) + '</div></div>';
  }

  function recoveryDetails(id,count) {
    const st = state(), P = Prod(), p = P.componentRecovery(st,cur.slotId,id);
    if (!p) return "";
    const unit = P.unitStats(st,"smelt",cur.slotId);
    const seconds = P.liveDurOf(st,"smelt",{unitId:unit.id,dur:p.dur,outType:"componentRecovery",out:id},undefined,cur.slotId);
    const valid = Number.isInteger(count) && count > 0 && count <= 9999;
    const n = valid ? count : 0;
    const err = p.err || (!valid ? "请输入 1 至 9999 的整数" : n > p.stock ? "组件库存不足" : unit.used >= unit.total ? "队列已满" : "");
    const rate = +(p.rate*100).toFixed(2);
    const mats = Object.entries(p.worker ? p.back : Data().Recipes.COMPONENT.find(r => r.out === id).in)
      .map(([k,v]) => '<div>' + CTX.resIcon(k) + '<span>' + CTX.esc(CTX.resName(k)) + '</span><b>' + (p.worker && valid ? '×' + (v*n).toLocaleString("zh-CN") : '—') + '</b></div>').join("");
    return '<div class="rc-operator"><div><strong>' + (p.worker ? CTX.esc(p.worker.name) : '精炼环尚未驻人') + '</strong><br>'
      + (p.worker ? '冶炼 Lv.' + p.refine + '　制造 Lv.' + p.manufacture + '　平均 Lv.' + (p.refine+p.manufacture)/2 : '指派后可查看实际回收率与返还数量')
      + '</div>' + (p.worker ? '<b>回收率 ' + rate + '%</b>' : '<button data-act="workbench:recoverStaff">去指派</button>') + '</div>'
      + '<div class="rc-meter"><i style="width:' + rate + '%"></i></div>'
      + '<div class="rc-note">与拆船相同 · 双技能平均等级越高，每级提升越小 · 含科研与母舰加成</div>'
      + '<div class="rc-title"><b>预计返还 · ' + n + ' 件</b><span>需冶炼 Lv.' + p.required + '</span></div><div class="rc-mats">' + mats + '</div>'
      + '<div class="rc-stats"><div>预计用时<b>' + (n ? durFmt(n*seconds) : "—") + '</b></div><div>冶炼基础经验<b>+' + n*p.refineXp + '</b></div><div>制造基础经验<b>+' + n*p.makeXp + '</b></div></div>'
      + '<button class="wb-add" data-act="workbench:recover"' + (err ? ' disabled' : '') + '>' + (err || '加入拆解队列 ×' + n) + '</button>'
      + '<div class="rc-note">每件 ' + seconds.toFixed(1) + ' 秒，完成时扣除。库存不足时停止，撤岗或冶炼等级不足时暂停，符合条件后继续。</div>';
  }
  function updateRecovery(panel) {
    const info = panel.querySelector(".wb-recovery-info");
    if (!info) return;
    panel.querySelectorAll("[data-rc-stock]").forEach(el => {
      el.textContent = "库存 ×" + Math.floor(state().res[el.dataset.rcStock] || 0);
    });
    const html = recoveryDetails(cur.recoveryId,Number(panel.querySelector(".wb-recovery-count").value));
    if (info.dataset.quote !== html) { info.innerHTML = html; info.dataset.quote = html; }
  }

  function rightHtml() {
    const isDismantle = (cur.type === "equip" && cur.tab === "dismantle");
    const isEnhance = (cur.type === "manufacture" && cur.tab === "enhance");
    const hs = headStats();
    const st = state();
    const full = hs.used >= hs.total;
    let tabs = "";
    if (cur.type === "smelt") {
      const active = cur.tab === "recovery";
      tabs = '<div class="wb-tabs"><span class="wb-tab' + (active ? '' : ' on') + '" data-act="workbench:tab:smelt">冶炼</span>'
        + '<span class="wb-tab' + (active ? ' on' : '') + '" data-act="workbench:tab:recovery">自动拆解</span></div>';
      if (active) return tabs + recoveryPanel();
    }
    if (cur.type === "manufacture") {
      tabs = '<div class="wb-tabs">'
        + '<span class="wb-tab' + (cur.tab === "component" ? " on" : "") + '" data-act="workbench:tab:component">部件</span>'
        + '<span class="wb-tab' + (cur.tab === "ship" ? " on" : "") + '" data-act="workbench:tab:ship">造船</span>'
        + '<span class="wb-tab' + (cur.tab === "module" ? " on" : "") + '" data-act="workbench:tab:module">舱段</span>'
        + '<span class="wb-tab' + (cur.tab === "enhance" ? " on" : "") + '" data-act="workbench:tab:enhance">强化舰船</span>'
        + '<span class="wb-tab" data-act="workbench:scrap">拆船</span>'
        + '</div>';
    } else if (cur.type === "invent") {
      // 三个页签：效率研究（蓝图 ME/TE）/ 图纸合成（inv_bp）/ 改装件强化（1 代「发明改装件强化词条」）
      tabs = '<div class="wb-tabs">'
        + '<span class="wb-tab' + (cur.tab === "study" ? " on" : "") + '" data-act="workbench:tab:study">效率研究</span>'
        + '<span class="wb-tab' + (cur.tab === "synth" ? " on" : "") + '" data-act="workbench:tab:synth">图纸合成</span>'
        + '<span class="wb-tab' + (cur.tab === "rig" ? " on" : "") + '" data-act="workbench:tab:rig">改装件强化</span>'
        + '<span class="wb-tab' + (cur.tab === "decode" ? " on" : "") + '" data-act="workbench:tab:decode">芯片解码</span>'
        + '</div>';
    } else if (cur.type === "equip") {
      tabs = '<div class="wb-tabs">'
        + '<span class="wb-tab' + (cur.tab !== "dismantle" ? " on" : "") + '" data-act="workbench:tab:make">制造</span>'
        + '<span class="wb-tab' + (cur.tab === "dismantle" ? " on" : "") + '" data-act="workbench:tab:dismantle">拆解回收</span>'
        + '</div>';
    }
    // 反应实验室：1 代式分类标签（采矿 / 考古 / 采气 / 冶炼 / 舰船工程 / 装备制造 /
    // 增幅剂制造 / 战斗武器 / 战斗维修 / 技能训练），标签上带该类配方条数。
    let catBar = "", subBar = "", sub2Bar = "", catName = "", catN = 0;
    const hasCats = (cur.type === "booster") || (cur.type === "equip" && cur.tab !== "dismantle");
    if (hasCats) {
      const list = cur.type === "booster" ? boosterCatList() : equipCatList();
      const selCat = cur.type === "booster" ? boosterCat() : equipCat();
      const hit = list.find(c => c.id === selCat) || {};
      catN = hit.n || 0; catName = hit.name || "";
      if (list.length > 1) {
        catBar = '<div class="wb-cats">' + list.map(c =>
          '<span class="wb-cat' + (c.id === selCat ? " sel" : "") + '" data-act="workbench:cat:' + c.id + '">'
          + CTX.esc(c.name) + '<small>' + c.n + '</small></span>').join("") + '</div>';
      }
      // 制造车间二级子标签（弹药 / 燃料 / 探针品类为空，不渲染）
      if (cur.type === "equip") {
        const subs = equipSubList();
        if (subs.length) {
          const sel = equipSub();
          const hs = subs.find(c => c.id === sel) || {};
          // 选了具体子类就把计数换成该类：标题「武器 · 24 件」而不是「高槽 · 52 件」
          if (sel && sel !== "all" && hs.name) { catName = hs.name; catN = hs.n || 0; }
          subBar = '<div class="wb-cats sub">' + subs.map(c =>
            '<span class="wb-cat' + (c.id === sel ? " sel" : "") + '" data-act="workbench:eqsub:' + c.id + '">'
            + CTX.esc(c.name) + '<small>' + c.n + '</small></span>').join("") + '</div>';
          // 三级子标签（A 方案，完全复刻 1 代三层）：仅高槽武器 / 中槽护盾 / 低槽维修三处有
          const subs3 = equipSub2List();
          if (subs3.length) {
            const sel3 = equipSub2();
            const h3 = subs3.find(c => c.id === sel3) || {};
            if (sel3 && sel3 !== "all" && h3.name) { catName = h3.name; catN = h3.n || 0; }
            sub2Bar = '<div class="wb-cats sub2">' + subs3.map(c =>
              '<span class="wb-cat' + (c.id === sel3 ? " sel" : "") + '" data-act="workbench:eqsub2:' + c.id + '">'
              + CTX.esc(c.name) + '<small>' + c.n + '</small></span>').join("") + '</div>';
          }
        }
      }
    }
    const selName = cur.recipeId ? recipeOutName(cur.recipeId) : "未选择";
    let canAdd = !!cur.recipeId && !full;
    if (isStudy() && cur.recipeId) {
      const M = I(), b = M && M.blueprintByKey(cur.recipeId);
      if (!b || !M.isUnlocked(st, b)) canAdd = false;   // 门槛未达：卡片灰显且不可入队
    }
    // 研究详情单独包一层：选蓝图时 patch() 只重写这个容器，
    // 搜索框 #ivq 与筛选条的节点身份保持不变（否则输入到一半点蓝图会失焦、光标归零）。
    const studyHead = isStudy()
      ? '<div class="iv-search"><input id="ivq" type="text" placeholder="搜索蓝图名称 / key" value="'
        + attrEsc(cur.studyQuery) + '"></div>'
        + studyFiltersHtml() + '<div class="wb-study-detail">' + studyDetailHtml() + '</div>'
      : "";
    const hint = isStudy()
      ? '<div class="wb-note">研究消耗星币与解析矩阵（发明合成，考古亦有掉落）。ME 减免在制造报价生效，'
        + 'TE 缩短该配方制造耗时；研究本身不产资源、不吃 TE。T4 / T5 保留 1 代门槛科研 Lv60 / Lv80，定位长线。</div>'
      : (cur.type === "manufacture" && cur.tab === "module")
      ? '<div class="wb-note">舱段与造船共用总装船坞槽位，按队列耗时制造；完成后入「舱段库」，拖到甲板空位即可装配。同型号可重复制造和装配。</div>'
      : (cur.type === "manufacture" && cur.tab === "component")
      ? '<div class="wb-note">装备制造（改装件）仍在舰基页下方「装备制造」块。总装槽位由部件 / 造船 / 舱段共用。</div>'
      : (cur.type === "booster")
      ? '<div class="wb-note">瓶身入库后，到舰基页下方「增强剂」面板装入 16 个全局槽位，效果整军团共享、自动续瓶。</div>'
      : (cur.type === "equip" && equipCat() === "ammo")
      ? '<div class="wb-note">弹药 <b>T1</b> 入仓库「弹药」计数、<b>T2</b> 入独立实例栈（战斗侧按档位分开装载）；两者共用制造车间槽位，1 代与装备 / 燃料 / 探针同属「装备工程」产能。</div>'
      : (cur.type === "equip" && equipCat() === "fuel")
      ? '<div class="wb-note">母舰维护、跃迁、战斗和考古共用燃料。断油时工业速度为 30%，仍可制造燃料。当前 <b>' + ((st.base && typeof st.base.fuel === "number") ? Math.floor(st.base.fuel) : 0) + '</b>；成品直接入舰基燃料池，无容量上限。与装备 / 探针共用制造车间槽位（1 代同属「装备工程」）。</div>'
      : (cur.type === "equip" && equipCat() === "probe")
      ? '<div class="wb-note">一次入队产出整批探针，成品直接进考古探针池（仓库「消耗品」可见），考古页选中后消耗。与装备共用制造车间槽位；复原/深层探针只从考古稀有池掉落。</div>'
      : (cur.type === "equip")
      ? '<div class="wb-note">成品直接入仓库（仓库页 → 装备 段），到「舰队」页点「装配」按成员装上舰；制造车间为独立产线，不再占用总装船坞槽位。</div>'
      : "";
    // PC 宽屏（≥900px）左右分栏：左栏 = 舱段明细 + 队列（状态类），右栏 = 页签 / 配方 / 操作区。
    // 窄屏靠 CSS 把两个 wrapper 设成 display:contents 摊平，再用 order 还原原本的上下顺序，
    // 因此只维护一份 DOM，render()/patch()/refresh() 的后代选择器无需分叉。
    return tabs + (isRigTab()
      ? '<div class="wb-rig-wrap">' + rigEnhancePanel() + '</div>'
      : isDecodeTab()
      ? '<div class="wb-rig-wrap">' + chipDecodePanel() + '</div>'
      : (catBar
      + subBar
      + sub2Bar
      + studyHead
      + '<div class="wb-sec">' + (isStudy() ? "选择蓝图" : "选择配方")
      + (isStudy() ? '<span class="iv-catcount">共 ' + studyList().length + ' 张 · 当前 ' + studyVisible().length + ' 张</span>'
          : (hasCats && catName ? '<span class="wb-catcount">' + CTX.esc(catName) + ' · ' + catN + (cur.type === "equip" ? ' 件' : ' 个配方') + '</span>' : ''))
      + '</div>'
      + gearToolbar()
      + (isShipTab() ? shipLineBar() + '<div style="height:10px"></div>' : "")
      + (isComponentTab() ? compClassBar() + '<div style="height:10px"></div>' : "")
      + (isEnhance
        ? '<div class="wb-enh-wrap">' + enhanceCards() + '</div>'
        : '<div class="' + (isShipTab() ? "wsc-grid" : "wb-recipes" + (isStudy() ? " iv-list" : "")) + '">' + recipeCards() + '</div>')
      + (isRecipeDetailType()
        ? '<div class="wb-rd-hint">' + (cur.recipeId
            ? '已选「' + CTX.esc(selName) + '」· 材料与批量见详情弹窗，可继续调数量或加入队列'
            : '点上方配方卡 → 弹出材料明细与批量面板') + '</div>'
        : "")
      + (isStudy()
        ? ('<div class="wb-sec">' + (isStudy() ? "连续研究次数" : "连续生产数量") + '</div>'
      + '<div class="wb-stepper">'
      + '<button class="wb-step" data-act="workbench:count:-1">−</button>'
      + countInput()
      + '<button class="wb-step" data-act="workbench:count:1">+</button>'
      + '<span class="wb-chips">'
      + '<span class="wb-chip" data-act="workbench:chip:1">×1</span>'
      + '<span class="wb-chip" data-act="workbench:chip:10">×10</span>'
      + '<span class="wb-chip" data-act="workbench:chip:100">×100</span>'
      + '<span class="wb-chip cont" data-act="workbench:chip:cont">连续</span>'
      + '</span></div>'
      + '<div class="wb-cap">' + capText() + '</div>'
      + '<button class="wb-add' + (canAdd ? "" : " off") + '" data-act="workbench:add"' + (canAdd ? "" : " disabled") + '>'
      + (researchUnlockHint(hs) || "加入研究队列 · " + CTX.esc(selName)) + '</button>')
        : "")
      + (isDismantle ? '<div class="wb-note">按精炼工艺科技的回收率无损返还装备制造成本材料（合金 / 气体 / 行星料）。回收率 = 科技树·精炼工艺，默认 100%，点了相关科技按倍率返还。</div>' : hint)));
  }

  function buildBody() {
    return '<div class="wb-panel">'
      + headHtml()
      + '<div class="wb-col-left">' + leftHtml() + '</div>'
      + '<div class="wb-col-right">' + rightHtml() + '</div>'
      + '</div>';
  }

  // 滚动位置的「快照 / 还原」：窄屏只有 .wb-panel 滚；PC 宽屏 panel 定高不滚，
  // 改由左栏、右侧配方区、研究详情三个容器各自滚。按选择器统一收一份，布局切换无需分支判断。
  const SCROLL_SLOTS = [null, ".wb-col-left", ".wb-col-right > .wb-recipes, .wb-col-right > .wsc-grid", ".wb-study-detail", ".wb-col-right > .wb-rig-wrap, .wb-col-right > .wb-enh-wrap"];
  function captureScroll(panel) {
    return SCROLL_SLOTS.map(function (sel) {
      const el = sel ? panel.querySelector(sel) : panel;
      return el ? el.scrollTop : null;
    });
  }
  function restoreScroll(panel, snap) {
    if (!snap) return;
    SCROLL_SLOTS.forEach(function (sel, i) {
      const v = snap[i];
      if (!v) return;
      const el = sel ? panel.querySelector(sel) : panel;
      if (el) el.scrollTop = v;   // 浏览器自动 clamp 到新的可滚上限
    });
  }

  // partial 可选：
  //   render()        整块重建（换舱段 / 首次打开）
  //   render("right") 只换右栏（切页签 / 换分类 / 换研究档位 / 换船线）——
  //                   头部与左栏节点身份、hover、滚动位置全部保住，不再整块闪一下。
  function render(partial) {
    if (cur) { cur.availableGearIds = null; cur.durationCache = null; }
    if (!cur || !cur.overlay) return;
    // 结构性变化（切页签/分类/研究档位）会清空 recipeId，此时详情弹窗失去主体，一并收走避免悬空。
    if (!cur.recipeId && rdIsOpen()) closeRecipeDetail();
    // 整块重建会替换 .wb-panel 及内部所有滚动容器，滚动位置随之归零。
    // 结构性动作仍需重建整块；这里统一记住位置再还原。
    // 轻量动作改走 patch()，根本不进这里。
    const oldPanel = cur.overlay.querySelector(".wb-panel");
    if (partial === "right" && oldPanel) {
      const col = oldPanel.querySelector(":scope > .wb-col-right");
      if (col) {
        const snapR = captureScroll(oldPanel);
        col.innerHTML = rightHtml();
        restoreScroll(oldPanel, snapR);   // 右栏内的配方区滚动按 SCROLL_SLOTS 选择器还原
        syncTutorialHighlight();
        return;
      }
    }
    const snap = oldPanel ? captureScroll(oldPanel) : null;
    cur.overlay.innerHTML = buildBody();
    const newPanel = cur.overlay.querySelector(".wb-panel");
    if (newPanel) restoreScroll(newPanel, snap);
    syncTutorialHighlight();
  }

  // 配方明细面板「制造材料」行的实时库存（持 N）+ 缺料标红，以及卡片「库存 N」（已拥有产物），
  // 随库存每秒变化（结算/派遣/其它队列都在动）实时刷新；只改文本与 .short 态，
  // 不重建节点、不丢 hover/滚动。由 refresh() 每秒调用。
  function syncStock(panel) {
    const st = state();
    if (!st) return;
    // 右侧明细面板：每行「原料 ×N  持 M」，M 走 stockOf()（含 art: 文物口径，与入队/结算同口径）
    panel.querySelectorAll(".wb-mat-have[data-sk]").forEach(function (node) {
      const k = node.getAttribute("data-sk");
      const need = parseFloat(node.getAttribute("data-need")) || 0;
      const have = stockOf(st, k);
      const t = "持 " + CTX.fmt(Math.floor(have));
      if (node.textContent !== t) node.textContent = t;
      const short = have < need;
      const mat = node.closest(".wb-mat");
      if (mat && mat.classList.contains("short") !== short) mat.classList.toggle("short", short);
    });
    // 卡片「库存 N」（已拥有该产物数）：build 时写了 data-own-id，这里按 state 重算，资源/舰/装/剂全覆盖
    panel.querySelectorAll(".wb-recipe[data-own-id], .wb-booster-stock[data-own-id]").forEach(function (node) {
      const id = node.getAttribute("data-own-id");
      const tgt = node.querySelector(".wb-own");
      if (!tgt || !id) return;
      const t = CTX.fmt(Math.floor(ownedOf(id)));
      if (tgt.textContent !== t) tgt.textContent = t;
    });
  }

  // 「可产批数」提示：只在文本真变了才写 DOM，与 refresh()/patch() 共用一份逻辑。
  function syncCap(panel) {
    const cap = panel.querySelector(".wb-cap");
    if (!cap) return;
    const capHtml = capText();
    if (cap.innerHTML !== capHtml) cap.innerHTML = capHtml;
  }

  // 「加入队列」按钮的文案 / 可用态：随 recipeId、槽位占用、科研门槛变化。
  // 拆解回收页每张卡片自带 .wb-add（不是底部主按钮）、强化页文案带次数，两者由各自页面维护，跳过。
  function syncAdd(panel) {
    if (isDecodeTab()) {
      const top = panel.querySelector(".cd-top");
      const chips = CH();
      if (!top || !chips) return;
      const have = chips.resOf(state(), chips.SOURCE), cap = chips.bulkCap(state());
      const stock = top.querySelector("span b");
      if (stock.textContent !== String(have)) stock.textContent = String(have);
      for (const btn of top.querySelectorAll("button")) {
        const bulk = btn.dataset.act === "workbench:decode:all";
        const disabled = have <= 0 || (bulk && cap <= 1);
        btn.disabled = disabled;
        btn.classList.toggle("off", disabled);
        const label = bulk ? "全部解码（上限 " + cap + "）" : "解码 1 片";
        if (btn.textContent !== label) btn.textContent = label;
      }
      return;
    }
    if (cur.type === "smelt" && cur.tab === "recovery") return;
    if (cur.type === "equip" && cur.tab === "dismantle") return;
    if (cur.type === "manufacture" && cur.tab === "enhance") return;
    // 改装件强化等操作也使用 .wb-add 样式，队列刷新只处理入队动作。
    const add = panel.querySelector('[data-act="workbench:add"]');
    if (!add) return;
    const hs = headStats();
    const hint = reputationHint(), box = panel.querySelector(".wb-rep");
    if (box && box.innerHTML !== hint) box.innerHTML = hint;
    let canAdd = !!cur.recipeId && hs.used < hs.total && !hint;
    if (isStudy() && cur.recipeId) {
      const M = I(), b = M && M.blueprintByKey(cur.recipeId);
      if (!b || !M.isUnlocked(state(), b)) canAdd = false;   // 门槛未达：按钮置灰
    }
    if (add.classList.contains("off") !== !canAdd) add.classList.toggle("off", !canAdd);
    if (canAdd) { if (add.hasAttribute("disabled")) add.removeAttribute("disabled"); }
    else { if (!add.hasAttribute("disabled")) add.setAttribute("disabled", ""); }
    const addTxt = (isStudy() && researchUnlockHint(hs)) || (isStudy() ? "加入研究队列 · " : "加入队列 · ")
      + (cur.recipeId ? recipeOutName(cur.recipeId) : "未选择");
    if (add.textContent !== addTxt) add.textContent = addTxt;
  }

  // 强化子页签的 .wb-add 文案含连续次数（其余页面由 syncAdd 管）。
  function syncEnhanceAdd(panel) {
    if (!(cur.type === "manufacture" && cur.tab === "enhance")) return;
    const add = panel.querySelector(".wb-add");
    if (!add) return;
    const st = state();
    let tail = "";
    if (cur.enhMode === "equip") {
      tail = eqName(st.equipInstances?.[cur.enhRef]?.itemId || cur.enhRef);
    } else {
      const si = (st.ships || []).find(x => x && x.id === cur.enhShip);
      const sh = si ? Data().Ships.shipById(si.shipId) : null;
      const Fl = (window.NSK && window.NSK.Engine) ? window.NSK.Engine.Fleet : null;
      tail = si ? ((si.customName || (sh ? sh.name : "未知舰船")) + (Fl ? " " + Fl.label(si.id) : "")) : "";
    }
    const txt = "强化 " + CTX.fmt(cur.count) + " 次 · " + tail;
    if (add.textContent !== txt) add.textContent = txt;
  }

  // 轻量交互（选配方 / 改数量 / 切 ME·TE）只更新受影响的那一小块，不整块重建面板：
  // 保住滚动位置、hover、焦点和卡片节点身份。结构性变化仍走 render()（内部已恢复 scrollTop）。
  function patch(kind) {
    if (!cur || !cur.overlay || !cur.overlay.classList.contains("active")) { render(); return; }
    const panel = cur.overlay.querySelector(".wb-panel");
    if (!panel) { render(); return; }
    const rp = rdPanel();   // 详情弹窗（标准配方且已开）也跟着就地同步，避免两处状态漂移
    try {
      if (kind === "sel") {
        const prefix = "workbench:sel:";
        panel.querySelectorAll(".wb-recipe[data-act^='workbench:sel:'], .wsc-card[data-act^='workbench:sel:']").forEach(function (node) {
          const id = (node.getAttribute("data-act") || "").slice(prefix.length);
          node.classList.toggle("sel", !!cur.recipeId && id === cur.recipeId);
        });
        const slot = panel.querySelector(".wb-study-detail");
        if (slot) {   // 效率研究页：换详情，但搜索框 / 筛选条节点不动
          const dh = studyDetailHtml();
          if (slot.innerHTML !== dh) slot.innerHTML = dh;
        }
        if (isRecipeDetailType()) {   // 主台右栏详情已移到弹窗，这里只更新提示条
          const hint = panel.querySelector(".wb-rd-hint");
          if (hint) {
            const selName = cur.recipeId ? recipeOutName(cur.recipeId) : "未选择";
            const hh = cur.recipeId
              ? '已选「' + CTX.esc(selName) + '」· 材料与批量见详情弹窗，可继续调数量或加入队列'
              : '点上方配方卡 → 弹出材料明细与批量面板';
            if (hint.innerHTML !== hh) hint.innerHTML = hh;
          }
        }
      }
      if (kind === "sdir") {
        // .iv-dir 的高亮由 studyDetailHtml() 按 cur.studyDir 生成，重写详情容器即可，不必再单独 toggle。
        const slot = panel.querySelector(".wb-study-detail");
        if (slot) {
          const dh = studyDetailHtml();
          if (slot.innerHTML !== dh) slot.innerHTML = dh;
        }
      }
      if (kind === "count") {
        const txt = String(cur.count);
        const panels = rp ? [panel, rp] : [panel];
        panels.forEach(function (pl) {
          pl.querySelectorAll("input.wb-count").forEach(function (el) {
            if (el !== document.activeElement && el.value !== txt) el.value = txt;
          });
        });
        syncEnhanceAdd(panel);
      }
      syncCap(panel); syncAdd(panel);
      if (rp) { syncCap(rp); syncAdd(rp); syncStock(rp); }
    } catch (e) {
      render();   // 就地更新万一失败就退回整块重建：宁可闪一下，也不能显示错状态
    }
  }

  // 每秒由 renderView 调用：仅就地更新「动态部分」（队列进度 / 头部槽位 / 加按钮可用态 / 配方可负担），
  // 绝不重建配方网格、页签、步进器——否则每秒整面板 innerHTML 重建会丢 hover/焦点、肉眼闪烁。
  // 进一步：每个动态片段只在「内容确实变了」时才写 DOM，无变化时零写入，弹窗静置期完全静止。
  function refresh() {
    if (cur) { cur.availableGearIds = null; cur.durationCache = null; }
    if (!cur || !cur.overlay || !cur.overlay.classList.contains("active")) return;
    const panel = cur.overlay.querySelector(".wb-panel");
    if (!panel) return;
    if (cur.tab === "enhance" && cur.enhMode === "equip" && cur.enhQueueKey !== equipQueueKey(state())) render("right");
    const snap = captureScroll(panel);   // 1Hz 刷新里队列块会改高度，宽屏左栏滚动位置也要保住
    const hs = headStats();
    const sub = panel.querySelector(".wb-sub");
    const subTxt = workbenchSummary(hs);
    if (sub && sub.textContent !== subTxt) sub.textContent = subTxt;

    const qsec = panel.querySelector(".wb-queue-sec");
    const qsecHtml = queueHeading(hs);
    if (qsec && qsec.innerHTML !== qsecHtml) qsec.innerHTML = qsecHtml;

    const q = panel.querySelector(".wb-queue");
    const qHtml = queueRows();
    if (q && q.innerHTML !== qHtml) q.innerHTML = qHtml;

    // 可产批数随库存每秒变化（结算/派遣/其它队列都在动），加按钮可用态随槽位变化。
    // 与 patch() 共用同一份同步逻辑，避免两处各写一遍导致文案/门禁漂移。
    syncCap(panel);
    syncAdd(panel);
    updateRecipeAffordability(panel);
    syncStock(panel);   // 配方卡「持有量」实时刷新（不动节点，保 hover/滚动）

    // 详情弹窗与主台共用同一份同步：加入队列后弹窗保持打开，材料「持 N」与可产批数必须跟着结算走。
    const rp = rdPanel();
    if (rp) { syncCap(rp); syncAdd(rp); syncStock(rp); }

    syncTimes(panel);
    if (rp) syncTimes(rp);
    restoreScroll(panel, snap);
    syncTutorialHighlight();
    updateRecovery(panel);
  }

  // 仅刷新顶部「舱段明细」块（驻舱撤下/安装模块等会改变明细内容）。容器已是 .base-focus-panel 复用样式。
  function refreshDetail() {
    if (!cur || !cur.overlay || !cur.overlay.classList.contains("active")) return;
    const panel = cur.overlay.querySelector(".wb-panel");
    if (!panel) return;
    const el = panel.querySelector(".wb-detail");
    if (!el || !cur.detailBuilder) return;
    let dh = "";
    try { dh = cur.detailBuilder() || ""; } catch (e) { dh = ""; }
    if (el.innerHTML !== dh) el.innerHTML = dh;
  }

  // 仅微调配方卡片的「可负担」态（资源每秒结算会变化），不重建节点，保留 hover/选中高亮。
  function updateRecipeAffordability(panel) {
    // 强化子页签用自定义成员卡片（enhsel），不走配方可负担逻辑，跳过避免误标 dis
    if (cur.type === "manufacture" && cur.tab === "enhance") return;
    const st = state();
    panel.querySelectorAll(".wb-recipe, .wsc-card").forEach(function (node) {
      const act = node.getAttribute("data-act") || "";
      // ⚠️ 蓝图 key 自带冒号（"booster:xxx" / "ammo:xxx"），必须 join 回去，
      //    否则 split(":")[2] 只拿到 "booster"，查表必然落空、卡片被误标成不可负担。
      const id = act.split(":").slice(2).join(":");
      if (!id) return;
      let can = false;
      if (isStudy()) {
        const M = I(), bp = M && M.blueprintByKey(id);
        can = !!(bp && M.isUnlocked(st, bp) && Prod().canAfford(st.res, studyCostOf(bp)));
      } else if (cur.type === "manufacture" && cur.tab === "ship") {
        const s = Data().Ships.shipById(id);
        const Sd = Data().Ships;
        const bpOk = !Sd.shipNeedsBlueprint || !Sd.shipNeedsBlueprint(id)
          || (st.ownedBlueprints || []).includes(id);
        can = !!(s && bpOk && Sd.canBuildAt(s.id, st.base.bodyLevel) && Prod().canAfford(st.res, s.cost));
      } else if (isModule()) {
        can = !!cardState(id).can;
      } else if (cur.type === "equip") {
        // ★ 2026-12-06：弹药也走制造车间，必须与 cardState / enqueueAmmo 同口径。
        //   旧实现只认 probeDef / EData().byId(id)，弹药 id（mk_ammo_*）两者都取不到
        //   → 每次结算都把可制造的弹药卡强行加回 dis（绿色徽章 + 全暗卡片的元凶）。
        const am = ammoRecipe(id);
        const fr = fuelRecipe(id);
        const pr = probeDef(id);
        if (am) {
          const gate = Prod().equipGateLevel(am.level || 1);
          const lvOk = st.base.bodyLevel >= gate;
          const quote = Prod().ammoCostPlan(st, id,cur.slotId);
          can = !!(lvOk && quote && Prod().canAfford(st.res, quote.first));
        } else if (fr) {
          const gate = Prod().equipGateLevel(fr.level || 1);
          const lvOk = st.base.bodyLevel >= gate;
          const quote = Prod().fuelCostPlan(st, id,cur.slotId);
          can = !!(lvOk && quote && Prod().canAfford(st.res, quote.first));
        } else if (pr && pr.craft) {
          const gate = Prod().equipGateLevel(pr.level);
          const quote = Prod().probeCostPlan(st, id,cur.slotId);
          can = !!(st.base.bodyLevel >= gate && quote && Prod().canAfford(st.res, quote.first));
        } else {
          can = !!cardState(id).can;
        }
      } else if (cur.type === "manufacture" && cur.tab === "component") {
        const r = recipeTable().find(function (x) { return x.id === id; });
        const gateOk = r && (r.bodyLevelReq == null || st.base.bodyLevel >= r.bodyLevelReq);
        const quote = Prod().componentCostPlan(st, id,cur.slotId);
        can = !!(gateOk && quote && Prod().canAfford(st.res, quote.first));
      } else if (cur.type === "booster") {
        const B = BEngine();
        const quote = Prod().boosterCostPlan(st, id,cur.slotId);
        const r = B && B.getRecipe(id);
        const gateOk = r && (!r.requiresBlueprint || (st.ownedBlueprints || []).includes("booster:" + id));
        can = !!(gateOk && quote && Prod().canAfford(st.res, quote.first));
      } else {
        const r = recipeTable().find(function (x) { return x.id === id; });
        const gateOk = r && (r.bodyLevelReq == null || st.base.bodyLevel >= r.bodyLevelReq);
        can = !!(gateOk && r && Prod().canAfford(st.res, r.in));
      }
      // 两个状态类必须一起同步：只加 dis 不加 can，会让「刚变可制造」的卡继续发暗。
      node.classList.toggle("can", !!can);
      node.classList.toggle("dis", !can);
      // ★ 2026-12-22 舱段 / 通用配方卡徽章同步 cardState()（与首屏同一出口）：
      //   此前只切明暗类、不更新 .wb-badge 文字 → 材料攒够或被扣掉时，「可制造 / 缺料」会滞后。
      if (node.classList.contains("wb-recipe")) {
        const b = node.querySelector(".wb-badge");
        if (b) {
          const c = cardState(id);
          const txt = c.gateOk ? (c.can ? "可制造" : "缺料") : (c.gateText || "锁定");
          const cls = !c.gateOk ? "lock" : (c.can ? "can" : "short");
          if (b.textContent !== txt) b.textContent = txt;
          if (b.className !== "wb-badge " + cls) b.className = "wb-badge " + cls;
        }
      }
      // 造船卡四档状态徽章随库存/门禁实时刷新，口径复用 cardState()（与首屏渲染同一出口）。
      if (node.classList.contains("wsc-card")) {
        const c = cardState(id);
        let txt, cls, lk;
        if (!c.gateOk) { lk = true; txt = c.gateText || "锁定"; cls = /蓝图/.test(txt) ? "lock" : "lvl"; }
        else if (!c.can) { lk = false; txt = "材料不足"; cls = "short"; }
        else { lk = false; txt = "可建造"; cls = "can"; }
        node.classList.toggle("locked", !!lk);
        node.setAttribute("data-status", cls);
        node.setAttribute("data-locked", lk ? "1" : "0");
        const badge = node.querySelector(".wsc-status");
        if (badge && (badge.className !== "wsc-status " + cls || badge.textContent !== txt)) {
          badge.className = "wsc-status " + cls; badge.textContent = txt;
        }
        const corner = node.querySelector(".wsc-icon-lock");
        if (lk && !corner) node.insertAdjacentHTML("afterbegin", '<span class="wsc-icon-lock">🔒</span>');
        if (!lk && corner) corner.remove();
      }
    });
  }

  // ---------- 动作 ----------
  function doAdd() {
    const isEnh = cur && cur.type === "manufacture" && cur.tab === "enhance";
    if (!cur || (!cur.recipeId && !isEnh)) { CTX.toast("请先选择配方"); return; }
    const st = state();
    let r;
    if (cur.type === "smelt") r = Prod().enqueue(st, "smelt", cur.recipeId, cur.count, cur.slotId);
    else if (isStudy()) r = Prod().enqueueStudy(st, cur.recipeId, cur.studyDir, cur.count, cur.slotId);
    else if (cur.type === "invent") r = Prod().enqueue(st, "invent", cur.recipeId, cur.count, cur.slotId);
    else if (cur.type === "booster") r = Prod().enqueue(st, "booster", cur.recipeId, cur.count, cur.slotId);
    else if (cur.type === "equip" && cur.tab !== "dismantle") {
      r = ammoRecipe(cur.recipeId)
        ? Prod().enqueueAmmo(st, cur.recipeId, cur.count, cur.slotId)
        : fuelRecipe(cur.recipeId)
        ? Prod().enqueueFuel(st, cur.recipeId, cur.count, cur.slotId)
        : (probeDef(cur.recipeId) && probeDef(cur.recipeId).craft)
          ? Prod().buildProbe(st, cur.recipeId, cur.count, cur.slotId)
          : Prod().buildEquipment(st, cur.recipeId, cur.count, cur.slotId);
    }
    else if (cur.type === "manufacture" && cur.tab === "component") r = Prod().enqueue(st, "manufacture", cur.recipeId, cur.count, cur.slotId);
    else if (cur.type === "manufacture" && cur.tab === "ship") r = Prod().buildShip(st, cur.recipeId, cur.count, cur.slotId);
    else if (isModule()) r = Prod().enqueueModule(st, cur.recipeId, cur.count, cur.slotId);
    else if (cur.type === "manufacture" && cur.tab === "enhance") {
      if (cur.enhMode === "equip") {

        if (!cur.enhRef) { CTX.toast("请先选择装备"); return; }
        r = Prod().enhanceEquipment(st, cur.enhMember, cur.enhRef, cur.count, cur.slotId);
      } else {
        const si = (st.ships || []).find(x => x && x.id === cur.enhShip);
        if (!si) { CTX.toast("请先选择舰船"); return; }
        r = Prod().enhanceShip(st, si.memberId || null, cur.count, cur.slotId, si.id);
      }
    }
    if (r?.ok && isEnh && cur.enhMode === "equip") { cur.enhRef = null; render("right"); }
    if (r && r.ok) CTX.toast(isEnh
      ? ("已加入强化队列 · " + CTX.fmt(cur.count) + " 次")
      : ("已加入队列 · " + recipeOutName(cur.recipeId) + " ×" + cur.count));
    else CTX.toast((r && r.err) || "无法加入队列");
    CTX.renderView();
  }

  function previewCancel(qk,index) {
    const st=state(), owner=cur, key=qk.slice(0,-5);
    const job=jobs().find(j=>j.qk===qk && j.i===index);
    const quote=Prod().cancelQuote(st,key,index,owner.slotId);
    if (!job || !quote || owner.cancelDialog) return;
    const entries=Object.entries(quote.refund).map(([k,n])=>
      (k.startsWith("art:") ? calibNameOf(k.slice(4)) : CTX.resName(k))+" × "+n.toLocaleString("zh-CN"));
    if (quote.input) entries.push(eqName(quote.input.itemId)+(quote.input.instance ? " +"+quote.input.instance.level+"（原件）" : " × "+quote.input.quantity));
    const text=quote.missing ? "旧订单缺少扣款记录，取消后无法返还。可保留订单继续生产。" :
      job.it.outType==="componentRecovery" ? "组件在拆解完成时扣除，未完成的组件不会扣除。" :
      quote.started ? "当前批次已经开工，取消后不返还本批投入。已完成的产物保留。" :
      entries.length ? "尚未开工，将退回以下预付材料。" : "这笔订单没有预扣材料。";
    const dialog=document.createElement("dialog");
    dialog.className="wb-cancel-preview";
    dialog.setAttribute("aria-labelledby","wb-cancel-title");
    dialog.innerHTML='<h3 id="wb-cancel-title">取消「'+CTX.esc(job.out)+'」？</h3><p>'+text+'</p>'+
      entries.map(x=>'<div>'+CTX.esc(x)+'</div>').join("")+
      '<footer><button type="button" autofocus>保留订单</button><button type="button">确认取消</button></footer>';
    owner.cancelDialog=dialog;
    function dismiss(){
      owner.cancelDialog=null;
      dialog.remove();
    }
    dialog.oncancel=dismiss;
    const [back,confirm]=dialog.querySelectorAll("button");
    back.onclick=dismiss;
    const batch=job.it.done, signature=JSON.stringify(quote);
    confirm.onclick=()=>{
      dismiss();
      // 冶炼可在确认期间完成若干批。仍须是同一订单且退款条件未变。
      if(cur!==owner || state()!==st || st.base.industry[qk]?.[index]!==job.it ||
        (key!=="smelt" && job.it.done!==batch) ||
        JSON.stringify(Prod().cancelQuote(st,key,index,owner.slotId))!==signature){
        CTX.toast("队列已变化，请重新确认"); refresh(); return;
      }
      if(!Prod().cancelJob(st,key,index,Engine().GameTime?.now?.(st) ?? Date.now(),owner.slotId))return;
      CTX.renderView();
      if (cur===owner) { render(); if(rdIsOpen())renderRecipeDetail(); }
      CTX.toast(entries.length ? "已取消，预付材料已退回" : "已取消订单");
    };
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  function handle(act) {
    if (!cur) return;
    const p = act.split(":");
    const sub = p[1];
    let light = null;   // 非 null = 只就地更新受影响的那一小块，不整块重建面板
    // 结构性变化的作用范围（2026-12-12）：页签 / 分类 / 研究档位 / 船线 / 部件舰级
    // 只改右栏内容，头部（标题 / 槽位 / 增强剂条）与左栏（明细 / 驻舱 / 队列）一模一样，
    // 因此只重画右栏，避免整块 innerHTML 重造带来的闪一下与滚动回位。
    let structuralScope = "full";
    // ⚠️ 蓝图 key 自带冒号（"booster:xxx"），sel 的参数要 join 回去。
    // 标准配方类：点卡 → 选中并弹出详情窗（材料/批量独立承载）；研究页仍就地 patch 保留搜索框上下文。
    if (sub === "sel") {
      cur.recipeId = p.slice(2).join(":");
      if (isRecipeDetailType()) {
        light = "sel";        // 主台卡片高亮 + 提示条就地更新
        openRecipeDetail();   // 打开/刷新详情弹窗
      } else light = "sel";
    }
    // 材料行点击（2026-12-06）：弹该素材的统一物品卡（构造器 itemOf 唯一出口，
    // 卡里带「出产位置 + 跳转页签」与「可制造 / 可用途」两段）。
    // ⚠️ 资源键可能自带冒号（art:xxx）→ 必须 join 回去，与 sel 同规矩。
    // 用 return 提前收尾：不重建面板，弹窗保持原样，物品卡在更上层（.wi-mask z=10050）。
    else if (sub === "mat") {
      const mk = p.slice(2).join(":");
      if (!mk) return;
      if (CTX.openItemDetail) CTX.openItemDetail(mk);
      else CTX.toast("物品详情未加载");
      return;
    }
    else if (sub === "recoverStaff") {
      const picker = cur.overlay.querySelector("details.slot-pick");
      if (picker) picker.open = true;
      const target = picker?.querySelector(".base-station-mem");
      if (target) { target.scrollIntoView({block:"center"}); target.focus(); }
      else CTX.toast("请先安排一名空闲成员驻舱");
      return;
    }
    else if (sub === "recoverClass" || sub === "recoverPick") {
      const R = Data().Recipes;
      const list = R.COMPONENT.filter(r => R.componentClassOf(r) === p[2]);
      cur.recoveryId = sub === "recoverPick" ? p[2] : (list.find(r => state().res[r.out] >= 1) || list[0]).out;
      render("right"); return;
    }
    else if (["recoverMax","recoverMinus","recoverPlus","recover"].includes(sub)) {
      const input = cur.overlay.querySelector(".wb-recovery-count");
      if (!input) return;
      if (sub !== "recover") {
        const max = Math.max(1,Math.min(9999, Math.floor(state().res[cur.recoveryId] || 0)));
        input.value = sub === "recoverMax" ? max : Math.max(1,Math.min(max,Math.floor(Number(input.value)) + (sub === "recoverPlus" ? 1 : -1)));
        updateRecovery(cur.overlay); return;
      }
      const result = Prod().enqueueRecovery(state(), cur.slotId, cur.recoveryId, Number(input.value));
      CTX.toast(result.err || "已加入精炼环拆解队列");
      if (result.ok) render();
      return;
    }
    else if (sub === "scrap") { CTX.openShipScrap(null, cur.slotId, () => render()); return; }
    else if (sub === "rdprev") { rdNav(-1); return; }
    else if (sub === "rdnext") { rdNav(1); return; }
    else if (sub === "rdclose") { closeRecipeDetail(); return; }
    else if (sub === "stier") {
      cur.studyTier = Math.max(0, Math.min(5, parseInt(p[2], 10) || 0));
      cur.recipeId = null;
      structuralScope = "right";
    }
    else if (sub === "shipline") {
      // 造船六线切换：结构性变化（换标签要重画网格），同时清空已选配方，避免「加入队列」指向看不见的船。
      cur.shipLine = p[2] || "all";
      cur.recipeId = null;
      closeRecipeDetail();
      structuralScope = "right";
    }
    else if (sub === "compclass") {
      // 部件舰级切换：同造船线，换标签即清已选配方，避免详情/队列指向被筛掉的部件。
      cur.compClass = p[2] || "all";
      cur.recipeId = null;
      closeRecipeDetail();
      structuralScope = "right";
    }
    else if (sub === "sdir") { cur.studyDir = p[2] === "te" ? "te" : "me"; light = "sdir"; }
    else if (sub === "count") { cur.count = clampN(cur.count + (parseInt(p[2], 10) || 0)); light = "count"; }
    // #81（2027-01-01）：「连续」chip = 按当前材料填入最多可产批数；材料不足（mx≤0）时退回 MAX_CONTINUOUS，
    // 保持「排到料尽、引擎逐批 canAfford+spend 自动停队」的原语义。maxBatches 与 capText 同源，数字不会打架。
    else if (sub === "chip" && p[2] === "cont") {
      const plan = costPlan(cur.recipeId);
      const mx = (cur.recipeId && plan) ? maxBatches(plan.first, plan) : 0;
      cur.count = mx > 0 ? clampN(mx) : MAX_CONTINUOUS;
      light = "count";
    }
    else if (sub === "chip") { cur.count = clampN(parseInt(p[2], 10) || 1); light = "count"; }
    else if (sub === "tab") { cur.tab = p[2]; cur.recipeId = null; cur.studyQuery = ""; cur.studyTier = 0; structuralScope = "right"; }
    // 芯片解码页：解码 / 全部解码 / 使用技能芯片 / 使用行星·索敌芯片
    else if (sub === "decode") {
      const C = CH(), st = state();
      if (!C || !st) return;
      const cmd = p[2];
      const prizeCn = (z) => (z && z.prizeId) ? ((Data().Resources.meta(z.prizeId) || {}).name || z.prizeId) : "?";
      if (cmd === "go") {
        const r = C.decodeOne(st);
        if (!r.ok) { CTX.toast("没有可解码的未知芯片"); return; }
        CTX.toast("解码：" + prizeCn(r.prize) + (r.second ? " ＋ " + prizeCn(r.second) : ""));
      } else if (cmd === "all") {
        const r = C.decodeAll(st);
        if (!r.ok) { CTX.toast("没有可解码的未知芯片"); return; }
        CTX.toast("批量解码 " + r.times + " 次（消耗 " + r.chips + " 片）");
      } else if (cmd === "use") {
        const k = p[3];
        const r = C.useSkillChip(st, k);
        if (!r.ok) { CTX.toast("没有该技能芯片"); return; }
        CTX.toast(skillCn(k) + " 全团 +" + r.levels + " 级，持续 10 分钟" + (r.refreshed ? "（已刷新）" : ""));
      } else if (cmd === "statuse") {
        const kind = p[3];
        const r = C.useStatChip(st, kind);
        if (!r.ok) { CTX.toast("没有该芯片"); return; }
        CTX.toast(kind === "planet" ? "行星采集装置产出 ×1.10，持续 10 分钟" : "全武器命中 +10，持续 10 分钟");
      }
      render("right");
      return;
    }
    // 改装件强化：选件 / 选焦点 / 执行 / 待定落地（1 代「改装件强化」面板动作）
    else if (sub === "rig") {
      const R = RE(), st = state();
      const cmd = p[2];
      if (cmd === "sel") {
        cur.rigTarget = p.slice(3).join(":");
        render("right");
        return;
      }
      if (cmd === "focus") {
        cur.rigFocus = p.slice(3).join(":") || null;
        render("right");
        return;
      }
      if (cmd === "go") {
        if (!R || !st) return;
        if (!cur.rigTarget) { CTX.toast("请先选择一件改装件"); return; }
        // 目标既可能是库存计数件（itemId），也可能是游离实例（"uid:<uid>"）
        const opt = cur.rigTarget.indexOf("uid:") === 0
          ? { uid: cur.rigTarget.slice(4) }
          : { itemId: cur.rigTarget };
        const r = R.enhance(st, Object.assign({ focus: cur.rigFocus || null }, opt));
        if (!r.ok) { CTX.toast("无法强化：" + rigReasonCn(r)); return; }
        if (r.success) {
          CTX.toast("强化成功 · " + (r.affix ? (r.affix.label + " " + r.affix.quality) : "") + "，请选择落地方式");
        } else {
          CTX.toast("强化失败 —— 资源已扣，装备本身无损");
        }
        CTX.renderView();
        render();
        return;
      }
      if (cmd === "place") {
        if (!R || !st) return;
        const raw = p[3];
        const slot = (raw === "append" || raw === "discard") ? raw : parseInt(raw, 10);
        const r = R.place(st, slot);
        if (!r.ok) { CTX.toast("无法落地：" + rigReasonCn(r)); return; }
        if (r.discarded) CTX.toast("已放弃待定词条（装备无损）");
        else CTX.toast("词条已写入实例，到「舰队 · 装配」装上即可生效");
        CTX.renderView();
        render();
        return;
      }
      return;
    }
    else if (sub === "enhsel") { cur.enhMember = p.slice(2).join(":") || null; cur.enhRef = null; render("right"); return; }
    else if (sub === "enhship") {
      cur.enhShip = p.slice(2).join(":");
      const si = (state().ships || []).find(x => x && x.id === cur.enhShip);
      cur.enhMember = (si && si.memberId) || null;   // 切到「强化装备」段时沿用该舰驾驶员
      cur.enhRef = null; render("right"); return;
    }
    else if (sub === "enhmode") {
      cur.enhMode = p[2] === "equip" ? "equip" : "ship";
      if (cur.enhMode === "ship" && !cur.enhShip && cur.enhMember) {
        const mem = (state().members || []).find(x => x.id === cur.enhMember);
        const si = (mem && Data().Ships.shipInstanceOf) ? Data().Ships.shipInstanceOf(state(), mem) : null;
        if (si) cur.enhShip = si.id;
      }
      cur.enhRef = null; render("right"); return;
    }
    else if (sub === "enhref") { cur.enhRef = p.slice(2).join(":"); render("right"); return; }
    // 切分类（反应实验室 / 制造车间共用）：清空已选配方，避免「加入队列」仍指向看不见的另一分类配方
    else if (sub === "cat") {
      if (cur.type === "equip") { cur.gearQuery = ""; cur.equipCat = p[2]; cur.equipSub = null; cur.equipSub2 = null; } else cur.boosterCat = p[2];
      cur.recipeId = null;
      structuralScope = "right";
    }
    // 制造车间二级子标签（2026-12-06）：同 cat 的规矩 —— 换子类也要清空已选配方
    else if (sub === "eqsub") {
      if (cur.type === "equip") { cur.equipSub = p[2] || "all"; cur.equipSub2 = null; cur.recipeId = null; }
      structuralScope = "right";
    }
    // 制造车间三级子标签（2026-12-06，A 方案）：同上，换层即清空已选配方
    else if (sub === "eqsub2") {
      if (cur.type === "equip") { cur.equipSub2 = p[2] || "all"; cur.recipeId = null; }
      structuralScope = "right";
    }
    else if (sub === "cancel") {
      previewCancel(p[2],Number(p[3])); return;
    }
    else if (sub === "move") {
      // 同一槽位局部队列内交换相邻项；idx 是全局下标，需换算到该槽位的局部相邻项
      const qk = p[2], idx = parseInt(p[3], 10), dir = parseInt(p[4], 10);
      const q = state().base.industry[qk];
      const it = q && q[idx];
      if (it) {
        const local = [];
        for (let i = 0; i < q.length; i++) if (q[i].unitId === it.unitId) local.push(i);
        const pos = local.indexOf(idx), next = pos + dir;
        if (pos >= 0 && next >= 0 && next < local.length) {
          Prod().moveJob(state(), qk.slice(0, -5), idx, local[next], Engine().GameTime?.now ? Engine().GameTime.now(state()) : Date.now(), cur.slotId);
          CTX.renderView(); return;
        }
      }
    }
    else if (sub === "add") { doAdd(); return; }
    else if (sub === "dcount") {
      const id = p[2];
      cur.dcnt = cur.dcnt || {};
      const max = ((state().equipment && state().equipment[id]) || 0);
      cur.dcnt[id] = Math.max(1, Math.min(max, (cur.dcnt[id] || 1) + (parseInt(p[3], 10) || 0)));
      render("right"); return;
    }
    else if (sub === "instance") { chooseInstance(); return; }
    else if (sub === "dismantle") {
      const id = p[2];
      const cnt = (cur.dcnt && cur.dcnt[id]) || 1;
      const r = Prod().dismantleEquipment(state(), id, cnt);
      CTX.toast(r && r.ok ? ("拆解 " + cnt + " 件「" + r.name + "」，回收 " + Object.keys(r.back).length + " 种材料") : ((r && r.err) || "拆解失败"));
      render(); return;
    }
    else if (sub === "close") { close(); return; }
    if (light) { patch(light); return; }
    // 结构性变化：能只换右栏就只换右栏（保住头部与左栏的节点身份 / hover / 滚动位置）；
    // 其余（换舱段等）仍整块重建，render() 内部会恢复滚动位置。
    render(structuralScope === "right" ? "right" : undefined);
  }

  return { init: init, open: open, openEnhance: openEnhance, close: close, refresh: refresh, refreshDetail: refreshDetail, isOpen: isOpen, slotIfIndustrial: slotIfIndustrial, handle: handle, rdIsOpen: rdIsOpen };
});
