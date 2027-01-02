// ================================================================
// 深空星疆 —— UI.App：主界面框架（PC+手机双端）
// 4Hz 渲染循环（HUD）+ 1Hz 视图刷新；事件委托；手机 ⓘ 浮层（方案 C）。
// 所有渲染走纯函数 view(state) -> HTML，避免 DOM 状态碎片。
// ================================================================
(function () {
  "use strict";
  const NSK = window.NSK;
  const Core = NSK.Core, Data = NSK.Data, Engine = NSK.Engine;
  const Planet = (NSK.UI && NSK.UI.Planet) || null;   // 行星球面渲染（纯 SVG），见 js/ui/planet-svg.js
  const Persistence = (NSK.Core && NSK.Core.Persistence) || (typeof window !== "undefined" && window.Persistence) || null;

  const towerEnabled = true;
  const TABS = [
    { id: "starmap", name: "星图" },
    { id: "system", name: "星系" },
    { id: "base", name: "舰基" },
    { id: "fleet", name: "舰队" },
    { id: "tower", name: towerEnabled ? "战域" : "战域·未开放" },
    { id: "warehouse", name: "仓库" },
    { id: "archaeology", name: "考古" },
    { id: "members", name: "成员" },
    { id: "factions", name: "势力" },
    { id: "tech", name: "科技" },
    { id: "quest", name: "任务" },
    { id: "report", name: "日报" },
    { id: "achievements", name: "成就" },
    { id: "leaderboard", name: "排行" },
  ];
  const PAGE_HELP = {
    starmap: "点选星系，查看资源、安全等级和航线。相邻星系可立即跃迁。点选已探索的远方星系可自动导航，每 5 秒一跳，离线继续，顶栏可取消。要派团员作业，请打开「星系」。",
    system: "点选小行星带、气云或残骸场，派团员采矿、采气或考古。点据点可派舰队作战，点行星可部署采集基地。",
    base: "点舱段安排精炼、制造或造船，也可以派团员驻舱。升级母舰核心后，才能继续提升舱段阶级。",
    tower: "选择 1～3 艘同级舰逐层挑战，按出战数量分榜。点层数查看敌情，演练不写入战域榜。",
    fleet: "把舰船交付给团员，再为座舰装配装备、补充弹药或强化舰体。没有座舰的团员无法出航。",
    warehouse: "按分类查找物资，点物品查看来源和用途。还可以开启货柜、使用消耗品，或回收战利品。",
    archaeology: "查看已取得的文物和凭证，兑换星币与功勋，管理考古协议。要开始考古，请到「星系」选择残骸场。",
    members: "招募团员，查看技能、特质和人生志向。点开个人档案可以改名。新团员入职后，记得去「舰队」交付座舰。",
    factions: "完成势力委托可提升声望。声望越高，势力商店开放的商品越多，包括专属装备和舰船蓝图。",
    tech: "点选科技节点，查看研究效果和前置条件，再安排研究。已有的科研工时会在开研时自动抵扣。",
    quest: "跟随新手引导熟悉军团运作，完成拓荒许可任务，解锁低安和 0.0 星域。已解锁的剧情可在这里回看。",
    report: "在这里处理待决的突发事件，回看团员行动、战斗结果和生产记录。",
    achievements: "达成成就可获得科研工时。切换到「军团精通」，可分配精通点数，强化军团的专长。",
    leaderboard: "切换技能榜，查看指挥官的等级、经验和排名。未连接 TapTap 时，页面仅显示本地预览。"
  };
  function attachPageHelp(page) {
    const heading = $view.querySelector("h2");
    const title = TABS.find(t => t.id === page)?.name;
    if (!heading || !title || !PAGE_HELP[page]) return;
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "page-help-btn";
    trigger.setAttribute("aria-label", title + "功能说明");
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.textContent = "?";
    trigger.onclick = e => {
      e.stopPropagation();
      const dialog = document.createElement("dialog");
      dialog.className = "page-help";
      dialog.setAttribute("aria-labelledby","page-help-title");
      dialog.setAttribute("aria-describedby","page-help-copy");
      dialog.innerHTML = '<header><h2 id="page-help-title"></h2><button type="button" aria-label="关闭说明" autofocus>✕</button></header><p id="page-help-copy"></p>';
      dialog.querySelector("h2").textContent = title + " · 功能说明";
      dialog.querySelector("p").textContent = PAGE_HELP[page];
      if (page === "base") {
        const m = Engine.Base.maintenance(state);
        const info = document.createElement("p");
        info.textContent = "每小时维护消耗 " + m.hourly + " 燃料（核心 " + m.core + "，能源舱 " + m.generators + "）。仅计维护可用 " + fmtSpan(Math.ceil(m.hours * 3600)) + "。断油后工业速度降至 30%，可在制造车间生产燃料。";
        dialog.append(info);
      }
      dialog.querySelector("button").onclick = () => dialog.close();
      dialog.onclick = event => {
        event.stopPropagation();
        if (event.target === dialog) dialog.close();
      };
      dialog.onclose = () => {
        dialog.remove();
        if (tab === page) $view.querySelector(".page-help-btn")?.focus({preventScroll:true});
      };
      document.body.append(dialog);
      dialog.showModal();
    };
    heading.append(trigger);
  }
  const TAB_GROUPS = [
    { name: "航行", tabs: ["starmap", "system"] },
    { name: "运营", tabs: ["base", "fleet", "tower", "warehouse", "archaeology"] },
    { name: "组织", tabs: ["members", "factions", "tech"] },
    { name: "档案", tabs: ["quest", "report", "achievements", "leaderboard"] },
  ];

  // 13 项技能，含无人机操控；顺序即名册里的显示顺序。
  const SKILL_CN = { mining: "采矿", gas: "采气", archaeology: "考古", combatLaser: "激光", combatTurret: "炮台", missile: "导弹", droneControl: "无人机操控", defense: "防御", refine: "冶炼", manufacture: "制造", research: "科研", capacitor: "电容管理", piloting: "驾驶" };
  const SKILL_KEYS = Object.keys(SKILL_CN);

  // （增强剂旧「逐舱段激活」经济参数已废弃；新系统见 engine/booster.js，瓶身由反应实验室制造。）

  let state = null;
  function gameNow() {
    const GT = Engine && Engine.GameTime;
    return GT && GT.now ? GT.now(state) : Date.now();
  }
  let questSub = "guide";        // 任务页二级切换：guide=新手引导 / permit=拓荒许可 / story=剧情回放
  let lastTutorialDone = 0;      // 新手任务完成数（只在「刚完成」时播报一次）

  // ── 存档体检（2026-12-04 技术债 #59）─────────────────────────────
  //   以前存档写失败是全静默的：Store.save 返回 false、Persistence.save 还返回 true，
  //   调用点又全都不看返回值 ⇒ 本地存储满了玩家也毫无察觉，直到重开游戏发现白玩。
  //   现在 5 秒自动存档后读一次 saveStats()：失败就喊一次（不刷屏），
  //   体积越过 256KB 软阈值也提示一次（那是「存档里混进大块异常数据」的信号）。
  let saveFailWarned = false;      // 失败播报只在「从好变坏」时报一次，恢复后自动复位
  let saveSizeWarned = false;      // 体积提示每局一次
  function saveHealthCheck() {
    const St = (Core && typeof Core.saveStats === "function") ? Core.saveStats() : null;
    if (!St) return;
    if (St.ok === false) {
      if (!saveFailWarned) {
        saveFailWarned = true;
        toast("⚠ 存档写入失败：本地存储可能已满。请先到「设置 · 导出存档」备份，再清理浏览器空间");
      }
      return;
    }
    saveFailWarned = false;
    if (St.nearLimit && !saveSizeWarned) {
      saveSizeWarned = true;
      toast("存档已涨到 " + St.kb + " KB（正常约 35KB），可能混入了异常数据；建议到「设置·导出存档」留个底");
    }
  }
  let tab = "starmap";
  let factionSubtab = "factions";
  let membersSubtab = "roster";
  let curSystem = null;      // 星系视图当前选中系统（独立 Tab）
  let baseFocus = "core";   // 舰基可视化当前选中的舱段
  let pendingHullId = null;  // 待装载母舰：在预览船体上点核心舱段才选中、需显式「装载母舰核心」确认
  let baseViewHullId = null; // 预览视图：仅切换「看哪条船」，不改动基地状态、不卸舱段；null=看当前母舰
  function viewHull() { return baseViewHullId ? (Data.Ships.baseHullById(baseViewHullId) || Engine.Base.hullOf(state)) : Engine.Base.hullOf(state); }
  function isViewingOther() { return !!baseViewHullId && baseViewHullId !== state.base.hullId; }
  // 舱段拖拽换位（2026-10-29）：active=true 期间 renderView 必须跳过重绘，
  // 否则 1Hz 定时器会把正在跟随手指的卡片连同 innerHTML 一起销毁。
  let baseDragState = null;
  let baseDragEndedAt = 0;
  // 研究队列拖拽（2026-12-05，照 1 代 installQueueDrag + 本作 baseDrag 闸门）：
  // 非空期间 renderView 冻结，否则 1Hz 重绘会把跟随手指的克隆与占位一起销毁。
  let techQueueDrag = null;
  // 科技树原生横向滚动条拖动中也冻结整页重绘，避免每秒刷新时替换掉滚动区。
  let rtTreePointerId = null;
  // 横向滚动条鼠标拖拽（2026-12-16）：.seg-tabs / 库存条 / 势力页签 / 商店分类等 overflow-x:auto
  // 容器滚动条被隐藏，桌面端拖不动。非空期间 renderView 冻结，松手清空。
  let hScrollDrag = null;
  let hScrollSuppressAt = 0;
  // 舱段库触屏通道（2026-11-03）：先点库卡片选中，再点/拖到舱位放下。
  // 存的是 moduleId；null = 未选。渲染在 viewBase，点击在 baseinfo 分发前拦截。
  let baseStockPick = null;
  // 2026-12-25（编号 35）：手机端舱段库「显示全部」展开态（UI 临时状态，不进存档）
  let baseStockExpanded = false;
  // 折叠面板（电网 / 精通）开合状态（2026-12-12）：<details> 的 open 只活在 DOM 里，
  // 1Hz 重绘重设 innerHTML 会把玩家刚展开的面板关回去（与星图 scrollLeft 同一类坑）。
  // 用 data-fold 作键：重绘前 captureFolds() 抄状态，重绘后 restoreFolds() 复原。
  const foldOpen = Object.create(null);
  let warehouseFilter = "all"; // 仓库页顶层分段筛选（id 取 WH_CATS）
  let warehouseSub = "";       // 仓库页三级小类筛选（subLabel；空=不筛选）
  let whShowEmpty = false;     // 仓库页是否显示空仓条目（默认只看有货的）
  // 星图平移/缩放状态（跨 1Hz 重渲染保持，避免每次重建丢视角）
  // 默认聚焦星图中部，避免整张图被缩成一团；仍可拖拽查看外围星域。
  let mapView = { x: 0, y: 0, scale: 2.3 };
  // 首次渲染时把视野对到「当前所在节点」（径向布局的起点在外圈，居中会把人甩出视野）。
  // _mapSizeKey 变化 = 星图尺寸变了（布局改版 / 换档），需要重置一次视角；手动拖拽后不再干预。
  let _mapSizeKey = "";
  let _mapFocusNode = null;
  let _mapBox = { w: 0, h: 0 };
  // 以缩放分层显示标签：概览只突出当前/可达节点，放大后再显示全部已探明节点与星座。
  const NODE_LABEL_SHOW_SCALE = 2.7;
  const CONST_SHOW_SCALE = 3.0;
  // 2026-12-12：手机端默认 2.3× 仍看不清；上限 3.2→6，滚轮/双指共用同一常量。
  const MAP_SCALE_MIN = 0.5;
  const MAP_SCALE_MAX = 6;
  let mapDrag = null;
  let suppressClickUntil = 0;
  // 星系视图缩放/平移（2026-12-12）：手机端天体名 9px 根本看不清，需要能放大。
  // 与星图同一套路 —— 改 SVG viewBox（矢量重绘、文字始终清晰），不用 CSS transform（会位图化发虚）。
  // 状态跨 1Hz 重绘保持（渲染时直接写进 viewBox）；换星系（node.id 变）自动复位到 1×。
  let sysView = { node: null, scale: 1, cx: 200, cy: 200 };
  let sysBase = { x: 0, y: 0, w: 400, h: 400 };   // 当前星系的原始 viewBox（未缩放，含外扩 vbPad）
  const SYS_SCALE_MIN = 1;
  const SYS_SCALE_MAX = 5;
  let _starSig = "";        // 星图视图指纹（避免 207 节点每 1Hz 全量重建 SVG）
  let _starCache = "";
  let starFuelMin = 0, starFuelMax = Infinity;
  let _nodeTips = {};       // 节点悬停信息（nodeId -> HTML），随星图重建一起刷新
  let _tipNodeId = null;
  let _lastViewHtml = "";   // 上一帧视图 HTML，内容未变则跳过 innerHTML 重设
  // ★ 2026-12-22 原生下拉保护窗口。
  //   安卓 Chrome 的 <select> 弹层锚在 DOM 节点上，节点一旦被 innerHTML 替换，弹层当场关闭
  //   （玩家反馈「点一次两次都一闪而过」「要点好几次才出来」「不是每次都这样」）。
  //   指针按下 <select> 时武装一段时间，期间 renderView 跳过整页重建；选择生效或点到别处即解除。
  let _selGuardUntil = 0;
  const $view = document.getElementById("nsk-view");
  const $hud = document.getElementById("nsk-hud");
  const $tabs = document.getElementById("nsk-tabs");
  const $pop = document.getElementById("nsk-pop");
  const $nodePop = document.getElementById("nsk-nodepop");   // 星图节点操作浮层（查看 / 跃迁）
  const $nodeTip = document.getElementById("nsk-nodetip");   // 星图节点悬停信息（独立浮层，不进 SVG）
  const $actDrawer = document.getElementById("nsk-activity"); // 右上角「成员动态」侧边抽屉

  let $hudParts = null;     // HUD 骨架引用（2026-12-12：按钮只建一次，避免 4Hz 重建吞点击）
  let $actSig = "";         // 成员动态抽屉结构指纹（2026-12-12：结构不变只更新进度，避免 1Hz 重建吞召回点击）

  // ---------- 工具 ----------
  function fmt(n) { return Core.fmtNum(Math.floor(n * 100) / 100); }
  function esc(s) { return String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])); }
  function isCompatPopoverOpen(pop) { return !!(pop && pop.classList.contains("nsk-popover-open")); }
  function showCompatPopover(pop) {
    if (!pop) return;
    pop.classList.remove("nsk-popover-fallback");
    pop.classList.add("nsk-popover-open");
    if (typeof pop.showPopover === "function") {
      try { pop.showPopover(); return; } catch (_) { /* use the CSS fallback below */ }
    }
    pop.classList.add("nsk-popover-fallback");
  }
  function hideCompatPopover(pop) {
    if (!pop) return;
    if (typeof pop.hidePopover === "function") {
      try { pop.hidePopover(); } catch (_) { /* fallback popup may not be a native popover */ }
    }
    pop.classList.remove("nsk-popover-open");
  }
  // 该档海盗编队的等级区间（直接读 1 代 ENEMY_DATABASE 的每艘敌舰 level）
  // ⚠️ 2026-11-01：此前这里显示的是自创的「推荐战斗等级 requiredCL」（1/15/35/55/80），
  //    与 1 代敌舰真实等级（1/20/40/60/80）不符，且从未影响任何结算。现改为显示真实编队等级。
  function fleetLevelTag(band, faction) {
    const P = Data.Pirates;
    const f = (P && P.fleetFor) ? P.fleetFor(band, faction) : null;
    if (!f || !f.ships || !f.ships.length) return "";
    let lo = Infinity, hi = -Infinity;
    for (const s of f.ships) { const lv = s.level || 0; if (lv < lo) lo = lv; if (lv > hi) hi = lv; }
    if (!isFinite(lo) || !isFinite(hi)) return "";
    return '<span class="tag">编队等级 ' + (lo === hi ? lo : lo + "–" + hi) + "</span>";
  }

  // 弹药 T1/T2 仓库分档（2026-12-18）：三型弹药各出两张卡——
  //   T1 = res − ΣT2栈（与 Faction.questStockOf/deliverable 同口径，势力委托只收这一档）；
  //   T2 = ΣT2栈（实例栈明细）。虚拟键 ammo_<type>@t2 只在 UI 层存在，不写进 state.res / Resources.ALL。
  const AMMO_T2_IMG = {
    ammo_laser:   "assets/icons/ammunition/聚焦相位激光弹-focused-phase-laser-ammo.webp",
    ammo_missile: "assets/icons/ammunition/高爆制导导弹-high-explosive-guided-missile.webp",
    ammo_cannon:  "assets/icons/ammunition/重型轨道弹药-heavy-orbital-ammunition.webp",
  };
  const AMMO_T2_ORDER = { ammo_laser: 0, ammo_missile: 1, ammo_cannon: 2 };
  function rosterCap() { return (Engine.Recruit && Engine.Recruit.ROSTER_CAP) || 25; }
  function ammoBaseOf(key) {
    const m = /^(ammo_(?:laser|missile|cannon))(?:@t2)?$/.exec(key || "");
    return m ? m[1] : null;
  }
  function ammoT2Total(st, base) {
    const AS = NSK.Core && NSK.Core.AmmoStacks;
    if (!AS || !AS.getAmmoStacks) return 0;
    let n = 0;
    for (const s of AS.getAmmoStacks(st || state, base.slice(5))) {
      if (s && s.tier === "T2") n += Math.max(0, Number(s.qty) || 0);
    }
    return n;
  }
  function ammoStockOf(st, key) {
    const base = ammoBaseOf(key);
    if (!base) return null;
    if (String(key).indexOf("@t2") > 0) return ammoT2Total(st, base);
    return Math.max(0, (Number(((st || state).res || {})[base]) || 0) - ammoT2Total(st, base));
  }
  function ammoMetaOf(key) {
    const base = ammoBaseOf(key);
    if (!base) return null;
    const bm = Data.Resources.meta(base) || {};
    const t2 = String(key || "").indexOf("@t2") > 0;
    const AS = NSK.Core && NSK.Core.AmmoStacks;
    return {
      base: base, cat: "ammo", tier: t2 ? 2 : 1,
      // T2 名走实例栈唯一真源 ammoDisplayName(type,"T2")，与制造车间/弹药栈一致
      name: t2 ? ((AS && AS.ammoDisplayName) ? AS.ammoDisplayName(base.slice(5), "T2") : "T2 弹药") : bm.name,
      img: t2 ? AMMO_T2_IMG[base] : bm.img,
      icon: bm.icon || "💥",
      desc: (bm.desc || "") + (t2 ? " T2 为高级分档，有独立伤害与命中乘区；势力委托只收 T1。" : " 势力委托交付的是 T1 档。"),
    };
  }
  function resName(id) { return Data.Resources.displayName(id); }
  // 富文本图标：注册了 WebP 图标的资源（矿石/矿材）用 <img>，其余回退 emoji
  function resIcon(id) {
    const m = ammoMetaOf(id) || Data.Resources.meta(id); if (!m) return "•";
    return m.img ? '<img class="res-img" src="' + m.img + '" alt="' + esc(m.name) + '" draggable="false">' : m.icon;
  }
  // 纯文本图标（<option> 内只能放文字，用 emoji）
  function resIconTxt(id) { const m = ammoMetaOf(id) || Data.Resources.meta(id); return m ? m.icon : "•"; }
  // 追加一条日报（标题 + 行），封顶 30 条，新的在前
  function pushReport(title, lines) {
    if (!state.reports) state.reports = [];
    state.reports.unshift({ ts: Date.now(), title: title, lines: Array.isArray(lines) ? lines : [lines] });
    if (state.reports.length > 30) state.reports.length = 30;
  }

  // 燃料唯一读入口（2026-11-26）：HUD / 仓库 / 星图一律读 base.fuel，
  // res.fuel 只是兼容镜像，不再作为显示值（旧档两本账开局都是 100，曾导致仓库数字永远不动）。
  function fuelOf(st) { return (st && st.base && typeof st.base.fuel === "number") ? st.base.fuel : ((st && st.res && st.res.fuel) || 0); }

  // 资源 chips（HUD）—— 顶部常驻星币 / 燃料 / 功勋，其余物资收进仓库页
  //   功勋（lp）2026-12-01 恢复为独立货币（买蓝图用），与「势力声望」不是一回事，必须常驻可见。
  function renderHUD() {
    const order = ["credits", "fuel", "lp"];
    // 在勤成员数（有派遣任务）= 实时红点提示，点开抽屉看每个人在干什么
    const busy = state.members.filter(m => !m.destroyed && m.assignment).length;
    // 脑突触加速（2026-11-30 广告系统）：顶栏常驻状态条（照 1 代 ad-buff-widget 入口）。
    // 12-22 修死循环：TapTap 真机（realAdAvailable）下入口常驻，否则新档没库存 ⇒ chip 不显示
    // ⇒ 进不去弹窗 ⇒ 领不到第一次广告 ⇒ 永远没库存。与 1 代「TapTap 环境入口常驻可见」同口径。
    // 非 TapTap 仍只在「生效中 / 已暂停 / 有提取剂库存」时出现，避免网页端挂无意义按钮。
    let adTxt = null, adOn = false;
    const AdB = (window.NSK && window.NSK.Engine && window.NSK.Engine.AdBuff) ? window.NSK.Engine.AdBuff : null;
    const AdUI = (window.NSK && window.NSK.UI && window.NSK.UI.AdBuff) ? window.NSK.UI.AdBuff : null;
    const adReady = !!(AdUI && AdUI.realAdAvailable && AdUI.realAdAvailable());
    if (AdB) {
      const s = AdB.status(state);
      const hasEx = (s.extractors.large + s.extractors.small) > 0;
      if (s.active || s.paused || hasEx || adReady) {
        const sec = Math.floor(s.remainingMs / 1000);
        const mm = Math.floor(sec / 60), ss = sec % 60;
        adTxt = s.active
          ? (mm >= 60 ? (Math.floor(mm / 60) + "h" + (mm % 60) + "m") : (mm + ":" + (ss < 10 ? "0" : "") + ss))
          : (s.paused ? "已暂停" : (hasEx ? "待注入" : "看广播"));
        adOn = !!s.active;
      }
    }
    if (!$hudParts) {
      // ★ 2026-12-12：骨架只建一次。此前每 250ms 整块 innerHTML 重写，
      //   按钮节点在 mousedown→mouseup 之间被换掉时 click 落到祖先，动作被吞（要点好几次）。
      let hudHtml = '<div class="hud-scroll"><span class="brand">🌌 深空星疆</span>';
      for (const k of order) {
        const meta = Data.Resources.meta(k);
        hudHtml += '<span class="res" title="' + esc(meta.name) + '" data-res="' + k + '">' + resIcon(k) + " <b></b></span>";
      }
      hudHtml += '</div>'
        + '<button class="ad-chip" data-act="adbuff" title="脑突触加速：点击注入 / 获取" style="display:none">🧠 <span></span></button>'
        + '<button class="hud-act-btn ci-launch" data-act="checkIn" title="星疆补给 · 签到" aria-label="签到"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 2v6m10-6v6M3 10h18M8 15l3 3 5-5"/></svg></button>'
        + '<button class="hud-act-btn" data-act="openSettings" title="设置 · 存档" aria-label="设置">⚙</button>'
        + '<button class="hud-act-btn" data-act="toggleActivity" title="军团动态 · 成员、行星基地与实时产出" aria-label="军团动态">👥'
        + '<span class="hud-badge" style="display:none"></span></button>';
      $hud.innerHTML = hudHtml + '<div class="nav-progress" hidden><span></span><button class="sm" data-act="navStop">取消导航</button></div>';
      $hudParts = { res: {}, ad: $hud.querySelector(".ad-chip"), adTxt: $hud.querySelector(".ad-chip span"),
        badge: $hud.querySelector('[data-act="toggleActivity"] .hud-badge') };
      $hud.querySelectorAll(".hud-scroll .res").forEach(el => { $hudParts.res[el.getAttribute("data-res")] = el.querySelector("b"); });
    }
    // 只更新会变的数字 / 显隐，按钮节点保持不变
    for (const k of order) {
      $hudParts.res[k].textContent = fmt(Math.floor(k === "fuel" ? fuelOf(state) : (state.res[k] || 0)));
      if (k === "fuel") {
        const m = Engine.Base.maintenance(state);
        $hudParts.res[k].title = "母舰维护 " + m.hourly + " 燃料/小时 · " + (m.speed < 1 ? "燃料耗尽，工业速度 30%" : "仅计维护可用 " + fmtSpan(Math.ceil(m.hours * 3600)));
        $hudParts.res[k].classList.toggle("warn", m.speed < 1);
      }
    }
    const progress = $hud.querySelector(".nav-progress");
    const trip = state.base.navigation;
    progress.hidden = !trip;
    if (trip?.steps?.length) {
      const dest = Data.StarMap.nodeById(state.starMap, trip.steps[trip.steps.length - 1].to);
      const seconds = Math.max(0, Math.ceil((trip.nextAt - Date.now()) / 1000));
      const label = "前往 " + (dest?.name || "") + " · " + trip.index + "/" + trip.steps.length + " 跳 · " + seconds + " 秒后跃迁";
      if (progress.firstChild.textContent !== label) progress.firstChild.textContent = label;
    }
    if (state.base.navNotice) {
      toast(state.base.navNotice);
      delete state.base.navNotice;
    }
    $hudParts.ad.style.display = adTxt === null ? "none" : "";
    $hudParts.ad.classList.toggle("on", adOn);
    if (adTxt !== null) $hudParts.adTxt.textContent = adTxt;
    $hudParts.badge.style.display = busy ? "" : "none";
    if (busy) $hudParts.badge.textContent = busy;
  }

  // 成员当前活动（用于「成员动态」抽屉与 HUD 红点）
  function memberActivity(m) {
    if (m.destroyed) return { label: "阵亡", detail: "", cls: "bad" };
    const a = m.assignment;
    if (!a) return { label: "空闲", detail: "舰基待命 · 无作业", cls: "" };
    const node = a.nodeId ? Data.StarMap.nodeById(state.starMap, a.nodeId) : null;
    const loc = node ? "于 " + node.name : "";
    // 采矿派遣按目标矿种自动分流矿/气（与 settle 同一判据 Resources.GAS），抽屉标签照实区分。
    const mineOre = (a.type === "mine") ? (a.oreId || m.lastMineOre) : null;
    const mineGas = !!(mineOre && Data.Resources.GAS && Data.Resources.GAS[mineOre]);
    const mineMeta = mineOre ? Data.Resources.meta(mineOre) : null;
    const mineDetail = [loc, mineMeta && mineMeta.name].filter(Boolean).join(" · ");
    const map = {
      mine:    { label: mineGas ? "采气中" : "采矿中", detail: mineDetail, cls: "good" },
      explore: { label: "考古中", detail: loc, cls: "good" },
      combat:  { label: "作战中", detail: loc, cls: "warn" },
      train:   { label: "演训中", detail: "舰基演训", cls: "good" },
      station: { label: "驻舱中", detail: (function () {
        const d = Data.Ships.baseModuleByType(a.slotType);
        return d ? d.name : "舰基舱段";
      })(), cls: "good" },
    };
    return map[a.type] || { label: jobName(a.type, a), detail: loc, cls: "good" };
  }

  // 成员动态抽屉的作业条（2026-12-08）：制造 / 采矿 / 采气 / 考古都显示，战斗不显示。
  //   · 制造：队列不按成员分配，按 slotType 精确映射到对应队列，复用舰基卡同一出口
  //     baseQueueState() 的 label / progress / detail，避免两处算法漂移。
  //   · 采矿 / 采气：本作连续产出，进度取 a.mineCycleProgress（settle 维护的 15s / 22.5s 名义节拍；
  //     纯展示，不参与产出与 RNG）；矿种与每秒产量来自 m.lastMineOre / m.lastMineRate（结算现成值）。
  //   · 考古：进度取 a.exploreProgress（残骸场解析周期，天体浮层同一口径）；
  //     周期秒数直接调 Settle.archaeologyPeriod()，不在 UI 复制第二份公式。
  //   · 空闲：生产舱队列空 / 驻舱无排产 / 泊位值班，都明确标出来，不再留一片空白。
  const ACT_PRODUCTION_SLOTS = {
    smelt:       () => ["smelt", Data.Recipes.SMELT],
    manufacture: () => ["manufacture", Data.Recipes.COMPONENT],
    invent:      () => ["invent", Data.Recipes.INVENT],
    equip:       () => ["equip", null],
  };
  const ACT_IDLE_SLOT_NAME = { smelt: "精炼舱", manufacture: "总装舱", invent: "研发舱", equip: "制造车间" };
  function archWaitReason(m) {
    if (!m) return "已离岗";
    if (m.destroyed) return "舰船损毁";
    const progress = m.assignment?.exploreProgress || 0;
    if (progress < 0) return "解析受干扰，恢复中";
    if (progress < 1) return "";
    if (state.base.fuel < Engine.Settle.archaeologyFuelCost(state, m)) return "燃料不足，请补充燃料";
    const arch = Engine.Archaeology;
    return arch.probeCostState(state).charged >= 0.5 && !arch.selectedProbeOf(state)
      ? "探针耗尽，请补充探针" : "";
  }

  function memberActivityProgress(m) {
    if (!m || m.destroyed) return null;
    const a = m.assignment;
    if (!a) return null;                                   // 空闲成员：标签已写「空闲」，不再挂空条
    if (a.type === "combat" || a.type === "train" || a.type === "logistics") return null;

    const clamp01 = v => Core.clamp(Number(v) || 0, 0, 1);
    if (a.type === "mine") {
      const ore = a.oreId || m.lastMineOre || null;
      const meta = ore ? Data.Resources.meta(ore) : null;
      const isGas = !!(ore && Data.Resources.GAS && Data.Resources.GAS[ore]);
      const rate = Math.max(0, Number(m.lastMineRate) || 0);
      const rateTxt = rate >= 1 ? Math.round(rate).toLocaleString("zh-CN")
        : rate >= 0.01 ? rate.toFixed(2) : (rate > 0 ? "<0.01" : "0");
      return {
        label: (isGas ? "采气 · " : "采矿 · ") + (meta ? meta.name : "—"),
        progress: clamp01(a.mineCycleProgress),
        detail: (rate > 0 ? "产出 " + rateTxt + "/秒 · " : "") + "作业节拍 " + (isGas ? "22.5" : "15") + "s",
        cls: isGas ? "gas" : "mine",
      };
    }
    if (a.type === "explore") {
      const body = Engine.Dispatch.bodyById ? Engine.Dispatch.bodyById(state.starMap, a.nodeId, a.bodyId) : null;
      const S = Engine.Settle;
      const period = S && S.archaeologyPeriod ? S.archaeologyPeriod(state, m, a.nodeId, body && body.band) : 0;
      const pf = a.focus && Data.Archaeology ? Data.Archaeology.profileById(a.focus) : null;
      const wait = archWaitReason(m);
      return {
        label: "解析 · " + ((body && body.name) || "遗址"),
        blocked: !!wait && a.exploreProgress >= 1,
        progress: clamp01(a.exploreProgress),
        detail: wait || ((period > 0 ? "周期 " + period.toFixed(1) + "s · " : "") + (pf ? pf.name : "解析中")),
        cls: "arch",
      };
    }
    if (a.type === "station") {
      const pick = ACT_PRODUCTION_SLOTS[a.slotType];
      if (pick) {
        const args = pick();
        const q = baseQueueState(args[0], args[1], a.slotId);
        if (q.count > 0) return q;
        const nm = ACT_IDLE_SLOT_NAME[a.slotType] || "舱段";
        return { label: nm + "空闲", progress: 0, detail: "队列已空 · 可去基地排产", idle: true };
      }
      if (a.slotType === "dock") {
        const duty = (a.duty === "logistics") ? "星际物流" : "维修整备";
        return { label: duty + "值班中", progress: 0, detail: "泊位在岗 · 常驻生效", idle: true };
      }
      const dm = Data.Ships.baseModuleByType(a.slotType);
      return { label: (dm ? dm.name : "舱段") + "值守中", progress: 0, detail: "常驻效果生效 · 无排产", idle: true };
    }
    return null;
  }

  let activityMiningBonusExpanded = new Set();
  function activityPct(value) {
    const pct = Math.round((Number(value) || 0) * 1000) / 10;
    return (pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(1)) + "%";
  }
  function activityMiningBonusInfo(m) {
    if (!m || !m.assignment || m.assignment.type !== "mine") return null;
    const ore = m.assignment.oreId || m.lastMineOre || null;
    const isGas = !!(ore && Data.Resources.GAS && Data.Resources.GAS[ore]);
    const keyA = isGas ? "gasEfficiency" : "miningEfficiency";
    const keyB = isGas ? "gasLaserEfficiency" : "miningLaserEfficiency";
    const ship = Data.Ships.shipById(m.shipId);
    const hullBonus = Data.Ships.hullBonus(state, isGas ? "gas" : "mine");
    const shipBonus = ship && ship.bonuses ? (Number(ship.bonuses[keyB]) || 0) : 0;
    const techMult = Engine.Tech && Engine.Tech.industrialShipEfficiencyMult && ship
      ? Engine.Tech.industrialShipEfficiencyMult(state, ship.industrialClass, isGas ? "gas" : "mining") : 1;
    const shipMult = (1 + shipBonus) * (Number(techMult) || 1);
    let equipmentBonus = 0;
    const EI = Core.EquipInstances;
    for (const slot of ["high", "mid", "low"]) {
      for (const ref of ((m.fitted && m.fitted[slot]) || [])) {
        const b = EI && EI.bonusesOf ? EI.bonusesOf(state, ref) : {};
        equipmentBonus += (Number(b[keyA]) || 0) + (Number(b[keyB]) || 0);
      }
    }
    const rigMods = Engine.RigResonance && Engine.RigResonance.modifiersOf
      ? Engine.RigResonance.modifiersOf(state, m) : {};
    const rigBonus = (Number(rigMods[keyA]) || 0) + (Number(rigMods[keyB]) || 0);
    const fitMult = 1 + equipmentBonus + rigBonus;
    return {
      isGas: isGas,
      hullBonus: hullBonus,
      shipBonus: shipMult - 1,
      equipmentBonus: equipmentBonus,
      rigBonus: rigBonus,
      combined: (1 + hullBonus) * shipMult * fitMult,
    };
  }
  function actProgressHtml(ap, m) {
    if (!ap) return "";
    const hasMiningJob = !!(m && m.assignment && m.assignment.type === "mine");
    const bonusOpen = !!(m && activityMiningBonusExpanded.has(String(m.id)));
    const bonus = hasMiningJob && bonusOpen ? activityMiningBonusInfo(m) : null;
    const bonusHtml = hasMiningJob ? '<button type="button" class="act-fit-toggle" data-act="actFit:' + esc(m.id) + '" aria-expanded="' + bonusOpen + '">' + (bonusOpen ? "收起加成" : "查看加成明细") + '</button>'
      + (bonus ? '<div class="act-fit-breakdown">'
        + '<div><span>母舰舰体</span><b>+' + activityPct(bonus.hullBonus) + '</b></div>'
        + '<div><span>当前采集舰（含专精）</span><b>+' + activityPct(bonus.shipBonus) + '</b></div>'
        + '<div><span>高 / 中 / 低槽装备</span><b>+' + activityPct(bonus.equipmentBonus) + '</b></div>'
        + '<div><span>改装件（谐振后）</span><b>+' + activityPct(bonus.rigBonus) + '</b></div>'
        + '<div class="act-fit-total"><span>舰船与装配乘区</span><b>×' + (Math.round(bonus.combined * 1000) / 1000).toFixed(3) + '</b></div>'
        + '<small>技能、矿带丰度、增效剂等其他产出因素另计。</small></div>' : "") : "";
    return '<div class="act-prog' + (ap.idle ? " idle" : "") + (ap.cls ? " " + ap.cls : "") + '">'
      + '<div class="act-prog-top"><span>' + esc(ap.label) + '</span><b>' + (ap.blocked ? "已暂停" : ap.idle ? "空闲" : Math.round(ap.progress * 100) + "%") + '</b></div>'
      + (ap.idle ? "" : '<div class="act-prog-track"><i style="width:' + (ap.progress * 100).toFixed(1) + '%"></i></div>')
      + '<div class="act-prog-sub">' + (ap.blocked ? '<span class="bad">' + esc(ap.detail) + '</span>' : esc(ap.detail)) + '</div>' + bonusHtml + '</div>';
  }

  // 成员动态抽屉：右上角按钮点开后从右侧滑入，列出每个人在干什么
  let activityTab = "members";
  const activityOutput = NSK.UI.ActivityOutput;
  function activityHeader(busy,idle) {
    return '<div class="act-head"><b>军团动态</b><span class="act-sum dim">在勤 ' + busy + " · 空闲 " + idle + "</span>"
      + '<button class="act-close" data-act="toggleActivity" aria-label="关闭">✕</button></div>'
      + '<nav class="ao-tabs">' + [["members","成员动态"],["sites","行星基地"],["output","实时产出"]].map(([key,title]) =>
        '<button aria-pressed="' + (key===activityTab) + '" data-act="activityTab:' + key + '">' + title + '</button>').join("") + '</nav>';
  }
  function renderActivityDrawer() {
    if (!$actDrawer) return;
    const ms = state.members;
    const busy = ms.filter(m => !m.destroyed && m.assignment).length;
    const idle = ms.filter(m => !m.destroyed && !m.assignment).length;
    if (activityTab !== "members") {
      let root = $actDrawer.querySelector(".ao-content." + activityTab);
      if (!root) {
        $actDrawer.innerHTML = activityHeader(busy,idle) + '<div class="ao-content ' + activityTab + '"></div>';
        root = $actDrawer.querySelector(".ao-content");
      }
      $actDrawer.querySelector(".act-sum").textContent = "在勤 " + busy + " · 空闲 " + idle;
      activityOutput.render(root,state,activityTab,{esc,resIcon,fmtLong,ammoMetaOf});
      return;
    }
    // ★ 2026-12-12：只有「成员/岗位结构」变化才重建 DOM；否则就地更新进度，
    //   避免 1Hz 整块重写把召回按钮在 mousedown→mouseup 之间换掉（同 HUD 那个坑）。
    const sig = ms.map(m => [m.id, m.name, m.destroyed ? "x" : "", m.personalityId || "", m.shipId || "",
      m.assignment ? [m.assignment.type, m.assignment.nodeId || "", m.assignment.bodyId || "",
        m.assignment.slotType || "", m.assignment.duty || ""].join(":") : ""].join("|")).join("~");
    const sigAll = sig;
    if (sigAll === $actSig && $actDrawer.querySelector(".act-list")) {
      const sum = $actDrawer.querySelector(".act-sum");
      if (sum) sum.textContent = "在勤 " + busy + " · 空闲 " + idle;
      const rows = $actDrawer.querySelectorAll(".act-row");
      for (let i = 0; i < ms.length; i++) {
        const row = rows[i]; if (!row) break;
        const m = ms[i], act = memberActivity(m), ap = memberActivityProgress(m);
        const pers = Data.Names.personalityById(m.personalityId);
        const ship = Data.Ships.shipById(m.shipId);
        const tag = row.querySelector(".tag");
        if (tag) { tag.className = "tag" + (act.cls ? " " + act.cls : ""); tag.textContent = act.label; }
        const sub = row.querySelector(".act-row-sub");
        if (sub) sub.textContent = (pers ? pers.name : "") + " · " + (ship ? memberShipDispName(m) : "—") + (act.detail ? " · " + act.detail : "");
        const slot = row.querySelector(".act-prog-slot");
        if (slot) slot.innerHTML = actProgressHtml(ap, m);
      }
      return;
    }
    let html = activityHeader(busy,idle) + '<div class="act-list">';
    if (!ms.length) html += '<div class="dim act-empty">尚无成员。去「成员」页招募。</div>';
    for (const m of ms) {
      const pers = Data.Names.personalityById(m.personalityId);
      const ship = Data.Ships.shipById(m.shipId);
      const act = memberActivity(m);
      const ap = memberActivityProgress(m);
      // 2026-12-12：抽屉里就地召回，不必再跳成员页/天体面板
      const recallBtn = (!m.destroyed && m.assignment)
        ? '<button class="act-recall" data-act="recall:' + m.id + '" title="召回 ' + esc(m.name) + '">召回</button>' : "";
      html += '<div class="act-row click" data-act="npc:' + m.id + '" title="查看 ' + esc(m.name) + ' 详情">'
        + '<img class="ao-face" alt="" src="' + esc(npcPortraitUrl(m)) + '">'
        + '<div class="act-row-top"><span class="act-name">' + esc(m.name) + '</span>'
        + '<span class="act-row-actions">' + recallBtn
        + '<span class="tag ' + act.cls + '">' + act.label + "</span></span></div>"
        + '<div class="act-row-sub dim">' + (pers ? esc(pers.name) : "") + " · " + (ship ? esc(memberShipDispName(m)) : "—")
        + (act.detail ? " · " + esc(act.detail) : "") + "</div>"
        + '<div class="act-prog-slot">' + actProgressHtml(ap, m) + "</div>"
        + "</div>";
    }
    html += "</div>";
    const prev = $actDrawer.scrollTop;
    $actDrawer.innerHTML = html;
    $actDrawer.scrollTop = prev;
    $actSig = sigAll;
  }
  function openActivityDrawer() { renderActivityDrawer(); $actDrawer.classList.add("show"); }
  function hideActivityDrawer() { $actDrawer.classList.remove("show"); }
  function toggleActivityDrawer() { if ($actDrawer.classList.contains("show")) hideActivityDrawer(); else openActivityDrawer(); }

  // 星图节点悬停信息：行星种类（金色，不写行星名）+ 已部署基地 + 在岗成员。
  // ★ 不再画进 SVG —— 207 个节点上画标签必然压到邻近节点（截图实测）。
  //   改成独立 HTML 浮层，鼠标停在节点上才出现，位置跟着鼠标走，绝不占星图坐标。
  //   手机点节点浮窗里有同样信息（在岗成员 / 天体清单）。
  // 数据只读现成口径：行星种类走 planetTypeName，基地走 state.sites，在岗走 assignment.nodeId。
  function nodeWorkers(n) {
    return state.members.filter(m => {
      if (m.destroyed || !m.assignment) return false;
      const a = m.assignment;
      if (a.type === "station" || a.type === "logistics") return false; // 驻舱/母舰物流不算星系作业
      return a.nodeId === n.id;
    });
  }
  function nodeTipHtml(n) {
    if (!n.discovered || n.trialOpen === false) return "";
    const bodies = n.bodies || [];
    const planets = bodies.filter(b => b.kind === "planet");
    const hasBase = planets.some(b => state.sites && state.sites[b.id]);
    const workers = nodeWorkers(n);
    if (!planets.length && !hasBase && !workers.length) return "";

    const types = [];
    for (const b of planets) {
      const nm = planetTypeName(b.planetType) + "型";
      if (types.indexOf(nm) < 0) types.push(nm);
    }
    let html = '<div class="nt-head">' + esc(n.name) + "</div>";
    if (types.length || hasBase) {
      html += '<div class="nt-pills">'
        + types.map(t => '<span class="nt-pill planet">' + esc(t) + "</span>").join("")
        + (hasBase ? '<span class="nt-pill base">⌂基地</span>' : "")
        + "</div>";
    }
    if (workers.length) {
      html += '<div class="nt-workers">'
        + workers.map(m => '<div class="nt-worker ' + m.assignment.type + '">'
          + workIcon(m.assignment.type) + esc(m.name) + "</div>").join("")
        + "</div>";
    }
    return html;
  }

  // ---------- 各视图 ----------
  function nodeSecurity(n, regionById) {
    return n.raid?.secLevel || regionById[n.region]?.secLevel || "1.0-0.8";
  }
  function viewStarMap() {
    if (Engine.FrontierPermit && Engine.FrontierPermit.sync) Engine.FrontierPermit.sync(state);
    const map = state.starMap;
    const tutorialObjective = activeTutorialObjective();
    const tutorialSig = tutorialObjective
      ? [tutorialObjective.chapter.id, tutorialObjective.step.key, tutorialObjective.tracked ? "tracked" : "untracked"].join(":")
      : "";
    // 视图指纹只跟「当前节点 / 已探明数」走。燃料有 HUD 实时显示，不放进指纹，
    // 否则战斗/考古扣燃料会让 207 节点 SVG 每秒整图重建（视觉刷新/脉冲重播）。
    // ★ 2026-12-05：节点悬停标签（行星种类 / 基地 / 在岗成员）在渲染时预生成，
    //   派遣/部署后也必须重建，否则悬停看到的是旧内容。只取低频字段（成员 id+type+nodeId、
    //   已部署天体 id），不把燃料等每秒变化的值放进来（否则 207 节点每秒整图重建）。
    const workSig = state.members.filter(m => !m.destroyed && m.assignment && m.assignment.type !== "station")
      .map(m => m.id + "@" + m.assignment.type + "@" + (m.assignment.nodeId || "")).sort().join("|");
    const siteSig = (state.sites ? Object.keys(state.sites).sort().join(",") : "");
    // 泊位驻员/等级会改变跃迁油耗折减，必须进指纹（workSig 排除 station，否则显示会陈旧）。
    const dockSig = ["logistics", "maintain"].map(function (d) {
      const w = (Engine.Base && Engine.Base.dockDutyOf) ? Engine.Base.dockDutyOf(state, d) : null;
      if (!w) return "-";
      const sk = (d === "logistics") ? "piloting" : "manufacture";
      return w.id + ":" + Engine.Settle.levelOf((w.skills || {})[sk] || 0);
    }).join("|");
    const permitSig = (state.frontierPermit && state.frontierPermit.unlocked ? "permit" : "sealed")
      + (state.deepSpacePermit && state.deepSpacePermit.unlocked ? "/deep" : "");
    const sig = state.base.nodeId + "#" + (state.base.navigation?.nextAt || 0) + "#" + map.discovered.length + "#" + workSig + "#" + siteSig + "#" + dockSig + "#" + permitSig + "#" + tutorialSig;
    if (sig === _starSig && state.base.fuel >= starFuelMin && state.base.fuel < starFuelMax) return _starCache;
    _starSig = sig;
    _nodeTips = {};   // 悬停内容与 SVG 同批重建，派遣/部署后立即生效
    const cur = state.base.nodeId;
    const curNode = Data.StarMap.nodeById(map, cur);
    const adj = Data.StarMap.adjacency(map);
    const fuelSave = (Engine.Repair && Engine.Repair.fuelSaveOf) ? Engine.Repair.fuelSaveOf(state) : 0;
    // ★ 2026-12-07：跃迁基础油耗 ×200（Settle.WARP_FUEL_MULT，唯一出口），与 moveBase 扣费同一口径。
    //   ⚠️ 科技 fuelEff 乘区必须一并接上（moveBase 里 fuelMult 已生效）：原 UI 漏接，×200 会把误差放大 200 倍。
    const warpMult = (Engine.Settle && Engine.Settle.WARP_FUEL_MULT) ? Engine.Settle.WARP_FUEL_MULT : 200;
    const warpTech = (Engine.Tech && Engine.Tech.fuelMult) ? Engine.Tech.fuelMult(state) : 1;
    const neighbours = (adj[cur] || []).map(e => ({ node: Data.StarMap.nodeById(map, e.to), fuelCost: e.fuelCost * warpMult * warpTech * (1 - fuelSave) * (1-Data.Ships.hullBonus(state,"warp")), rawFuel: e.fuelCost * warpMult }));
    // 只在燃料跨过相邻航线的门槛时刷新按钮和高亮。
    starFuelMin = 0; starFuelMax = Infinity;
    for (const {fuelCost} of neighbours) {
      if (state.base.fuel >= fuelCost) starFuelMin = Math.max(starFuelMin, fuelCost);
      else starFuelMax = Math.min(starFuelMax, fuelCost);
    }
    const reachIds = new Set(neighbours.filter(nb => nb.node && state.base.fuel >= nb.fuelCost).map(nb => nb.node.id));
    const adjacentIds = new Set(neighbours.filter(nb => nb.node).map(nb => nb.node.id));
    // 星图展示坐标：**直接用数据层坐标**。
    // 2026-11-28 布局改版：星图改「径向分层 + 先驱遗迹居中」，旧的 4×3 等距锚点重映射已删除
    // —— 那一层会把数据层怎么调都盖回表格状（12 域排成 4 列 × 3 行），是「太规则」的根源。
    const displayRegions = (map.regions || []).map(r => ({ ...r }));
    const displayNodes = map.nodes.map(n => ({ ...n }));
    const displayNodeById = {};
    for (const n of displayNodes) displayNodeById[n.id] = n;
    const displayConstellations = (map.constellations || []).map(c => ({ ...c }));
    const regionById = {}; for (const r of displayRegions) regionById[r.id] = r;
    const lockLabel = n => Number((regionById[n.region] || {}).stage) === 2 ? "拓荒许可" : "0.0 开拓许可";
    const boundsPoints = displayNodes.concat(displayRegions, displayConstellations).map(p => ({
      x: typeof p.x === "number" ? p.x : p.cx,
      y: typeof p.y === "number" ? p.y : p.cy,
    }));
    const pad = 180;
    const minX = boundsPoints.length ? Math.min(...boundsPoints.map(p => p.x)) - pad : 0;
    const minY = boundsPoints.length ? Math.min(...boundsPoints.map(p => p.y)) - pad : 0;
    const W = boundsPoints.length ? Math.max(...boundsPoints.map(p => p.x)) - minX + pad : (map.width || 1600);
    const H = boundsPoints.length ? Math.max(...boundsPoints.map(p => p.y)) - minY + pad : (map.height || 1100);
    const dx = -minX, dy = -minY;
    for (const r of displayRegions) { r.cx += dx; r.cy += dy; }
    for (const c of displayConstellations) { c.cx += dx; c.cy += dy; }
    for (const n of displayNodes) { n.x += dx; n.y += dy; }
    // 星图配色按「安等」而非「一域一色」（2026-11-28 用户确认）：
    // 四档色让玩家一眼读出危险度；12 个域的辨识交给名字与位置。
    // 地图节点、域标签、下方图例色块三处必须同源，否则图例与地图对不上。
    const MAP_SEC_COLOR = { "1.0-0.8": "#57d2ac", "0.7-0.5": "#b9cd5f", "0.4-0.3": "#e0994a", "0.2-0.1": "#e2605c", "0.0": "#e2605c" };
    const regColor = id => {
      const r = regionById[id];
      if (!r) return "#5ad1a0";
      return MAP_SEC_COLOR[r.secLevel] || r.color;
    };
    // 安等真值：节点据点自带 secLevel（raids.attach），老档回退所属星域。
    const secOfNode = n => nodeSecurity(n, regionById);
    const secColorOfNode = n => MAP_SEC_COLOR[secOfNode(n)] || "#9fb6bd";
    // 安等数字（2026-12-12）：数据只有四档区间键（如 "1.0-0.8"），没有逐星系数值。
    // 按节点 id 做确定性哈希，在区间内取一位小数（EVE 式 0.0~1.0），同一节点恒定；
    // 纯显示层计算，不写存档、不消耗星图生成 PRNG。颜色仍按档位走 secColorOfNode。
    const _secHash01 = s => {
      let h = 2166136261 >>> 0;
      for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
      return h / 4294967296;
    };
    const secNumOfNode = n => {
      // 12-21 高档节点（band5）按用户定案显示 -0.2～-0.1，普通节点仍按星域哈希取一位小数。
      if ((n.raid && n.raid.band) === 5) return "-0.2～-0.1";
      const parts = String(secOfNode(n)).split("-");
      const hi = parseFloat(parts[0]), lo = parseFloat(parts[1]);
      if (!isFinite(hi) || !isFinite(lo)) return "1.0";
      return (lo + (hi - lo) * _secHash01("sec:" + n.id)).toFixed(1);
    };

    let html = "<h2>星图 · 当前舰基位于「" + esc(curNode.name) + "」</h2>";
    html += '<div class="panel map-hint"><span class="dim">燃料 <b>' + fmt(fuelOf(state)) +
      '</b></span><span class="dim">拖拽平移 · 滚轮/双指缩放 · 六边形为高安星门，抵达后点选通行</span></div>';
    const starNodeGuide = tutorialObjective && tutorialObjective.tracked
      && tutorialObjective.step.target && tutorialObjective.step.target.kind === "starNode";
    if (starNodeGuide) html += '<div class="map-task-guide" role="status"><b>当前任务 · ' + esc(tutorialObjective.chapter.title) + '</b><span>选择发光的相邻星系跃迁。没有亮点时，检查燃料、通行许可和相邻星系的安全等级。</span></div>';

    // 空间星图（SVG viewBox 自适应；pan/zoom 由 UI 层 transform 控制）
    html += '<div class="starmap-wrap" id="nsk-map"><div class="starmap-canvas" id="nsk-map-canvas"><svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet">';
    // 连边：按区域色淡描；区域间长途星门略亮（不画领地圆盘，边界靠密度+色融合）
    for (const e of map.edges) {
      const a = displayNodeById[e.from], b = displayNodeById[e.to];
      const act = (e.from === cur || e.to === cur) ? " edge act" : "";
      const kc = e.kind === "choke" ? " choke" : (e.kind === "bridge" ? " bridge" : "");
      const stroke = e.kind === "choke" ? "#dfe8f5" : regColor(a.region);
      html += '<line class="edge' + act + kc + '" x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" stroke="' + stroke + '" />';
    }
    const trip = state.base.navigation;
    if (trip) for (const step of trip.steps.slice(trip.index)) {
      const a = displayNodeById[step.from], b = displayNodeById[step.to];
      if (a && b) html += '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y
        + '" stroke="#ffda78" stroke-width="5" pointer-events="none"' + (step.gate ? ' stroke-dasharray="14 8"' : '') + '/>';
    }
    // 区域漂浮文字标签（EVE 式：以文字标识区域，无边界圈）
    for (const r of displayRegions) {
      html += '<text class="region-label" x="' + r.cx + '" y="' + r.cy + '" fill="' + regColor(r.id) + '">' + esc(r.name) + '</text>';
    }
    // 星座文字标签（缩放可见：地图放大到一定倍率才显形，避免与星域名挤在一起）
    for (const con of displayConstellations) {
      const col = regColor(con.regionId);
      html += '<text class="constellation-label" x="' + con.cx + '" y="' + con.cy + '" fill="' + col + '">' + esc(con.name) + '</text>';
    }
    const gates = displayNodes.filter(Engine.Settle.isGate);
    if (gates.length === 3) html += '<polygon points="' + gates.map(n => n.x + ',' + n.y).join(' ')
      + '" fill="none" stroke="#7eeaff" stroke-width="3" stroke-opacity=".52" stroke-dasharray="14 12" pointer-events="none"/>';
    // 节点：已探明按星域着色；未探明雾灰；低安由拓荒许可解锁，0.0 保留后续门禁。
    for (const n of displayNodes) {
      const isCur = n.id === cur;
      const isReach = reachIds.has(n.id);
      const isAdjacent = adjacentIds.has(n.id);
      const locked = n.trialOpen === false;
      const taskTarget = tutorialTargetForStarNode(tutorialObjective, n.id, isAdjacent, locked);
      const questTarget = !!(taskTarget && taskTarget.tracked && neighbours.some(nb => nb.node?.id === n.id && state.base.fuel >= nb.fuelCost));
      const cls = "node" + (isCur ? " cur" : "") + (n.discovered ? "" : " hid") + (isReach && !locked ? " reach" : "") + (isAdjacent && !locked ? " adjacent" : "") + (locked ? " locked" : "") + (questTarget ? " quest-target" : "");
      const r = isCur ? 19 : 13;
      const fill = !n.discovered ? "#23344a" : (locked ? "#39404e" : regColor(n.region));
      // 已探明节点可查看；相邻未知节点可打开探索菜单。试玩锁定节点不可点。
      const actAttr = (!locked && (n.discovered || isAdjacent)) ? ' data-act="nodeinfo:' + n.id + '"' : "";
      html += '<g class="' + cls + '"' + actAttr + ' transform="translate(' + n.x + "," + n.y + ')">';
      // 海盗据点自 2026-11-01 起「每星系都有」，星图上**不再画光环与 ⚔ 角标** ——
      // 207 个环会让整张图变成满墙噪点，而且「哪能打」这个信息已经消失（处处能打）。
      // 据点名仍保留，只在 hover / 当前节点 / 可达节点时淡入，作为悬停信息使用。
      html += '<circle r="' + r + '" fill="' + fill + '" />';
      if (questTarget) html += '<circle class="quest-pulse" r="' + (r + 11) + '" fill="none" stroke="#7eeaff" stroke-width="2.5" pointer-events="none" />';
      if (isCur) html += '<circle class="pulse" r="' + r + '" />';
      if (Engine.Settle.isGate(n)) {
        html += '<path d="M0 -29 L25 -14 V14 L0 29 L-25 14 V-14 Z" fill="none" stroke="#85f4ff" stroke-width="4"/>'
          + '<text y="-36" text-anchor="middle" fill="#adf8ff" stroke="#081727" stroke-width="5" paint-order="stroke" font-size="18" pointer-events="none">星门</text>';
      }
      // 未探明只留雾点（不写文字，避免「?」铺屏）；已探明才标注名称
      if (n.discovered) {
        // 行距必须按字号算：.nlabel 18px（当前节点 20px），新增 .nsec 11px 安等行，.nraid 12px。
        // 基线：名称 labelY → 安等 +16 → 据点名再 +18（当前节点 +20），避免叠加糊字。
        const labelY = r + 22;
        const raidY = labelY + 16 + (isCur ? 20 : 18);
        html += '<text class="nlabel" y="' + labelY + '">' + esc(n.name)
          + '<tspan class="nsec" x="0" dy="16" fill="' + secColorOfNode(n) + '">' + esc(secNumOfNode(n)) + '</tspan></text>';
        // 据点名：每星系都有据点，所以不常显（207 个名字会糊屏），只在 hover / 当前 / 可达时淡入
        if (n.raid) html += '<text class="nraid" y="' + raidY + '">' + esc(n.raid.name) + "</text>";
        // ★ 2026-12-05：行星种类 / 基地 / 在岗改走独立 HTML 浮层，不再画进 SVG（会压到邻节点）
        const tip = nodeTipHtml(n);
        if (tip) _nodeTips[n.id] = tip;
        if (locked) html += '<text class="nlock" y="' + ((n.raid ? raidY : labelY) + 18) + '">' + lockLabel(n) + '</text>';
      } else if (locked) {
        html += '<text class="nlabel nlock" y="' + (r + 22) + '">🔒 ' + lockLabel(n) + '</text>';
      }
      html += "</g>";
    }
    html += "</svg></div></div>";

    // 星域图例（仅已探明星域：领地一览 + 进度档 / EVE 式安全等级分档 / 剿匪倍率 / 主导海盗）
    if (map.regions && map.regions.length) {
      const discRegions = map.regions.filter(r => map.nodes.some(n => n.region === r.id && n.discovered));
      html += "<h3>已探明星域（" + discRegions.length + "/" + map.regions.length + "）</h3><div class='grid region-legend'>";
      for (const r of discRegions) {
        const cnt = map.nodes.filter(n => n.region === r.id).length;
        const disc = map.nodes.filter(n => n.region === r.id && n.discovered).length;
        const home = r.id === (Data.StarMap.nodeById(map, map.startId) || {}).region ? ' <span class="tag good">起</span>' : "";
        const pf = (Data.Factions && Data.Factions.factionById) ? Data.Factions.factionById(r.pirate) : null;
        const sl = r.secLevel || "1.0-0.8";
        const slp = (Data.StarMap.SECLEVEL_TABLE && Data.StarMap.SECLEVEL_TABLE[sl]) || { name: "高安", iskMult: 1 };
        const stageTag = r.stage === 3 ? "后期" : r.stage === 2 ? "中期" : "初期";
        const secCls = (sl === "1.0-0.8" || sl === "0.7-0.5") ? "good" : (sl === "0.4-0.3") ? "warn" : "bad";
        html += '<div class="region-chip">'
          + '<div class="rc-top"><span class="sw" style="background:' + regColor(r.id) + '"></span><b>' + esc(r.name) + "</b>" + home
          + '<span class="rc-prog">' + disc + "/" + cnt + "</span></div>"
          + '<div class="rc-tags">'
          + '<span class="tag">' + stageTag + "</span>"
          + '<span class="tag ' + secCls + '">安 ' + sl + " · " + slp.name + "</span>"
          + '<span class="tag">剿匪×' + slp.iskMult + "</span>"
          + (pf ? '<span class="tag" style="color:' + pf.color + '">海盗·' + esc(pf.name) + "</span>" : "")
          + (r.trialOpen === false ? '<span class="tag bad">🔒 ' + (Number(r.stage) === 2 ? "拓荒许可" : "0.0 开拓许可") + '</span>' : "")
          + "</div></div>";
      }
      html += "</div>";
    }

    // 可直达节点（可操作，手机端友好）
    html += "<h3>可直达节点（点击跃迁）</h3><div class='panel'>";
    for (const nb of neighbours) {
      const n = nb.node; if (!n) continue;
      const locked = n.trialOpen === false;
      const can = !locked && state.base.fuel >= nb.fuelCost;
      const taskTarget = tutorialTargetForStarNode(tutorialObjective, n.id, true, locked);
      const questTarget = !!(taskTarget && taskTarget.tracked && can);
      const choke = nb.rawFuel / warpMult >= 8 ? ' <span class="tag warn">咽喉</span>' : "";
      const lockTag = locked ? ' <span class="tag bad">🔒 ' + lockLabel(n) + '</span>' : "";
      html += '<div class="row"><span>' + esc(n.name) +
        (n.discovered ? "" : '<span class="tag warn">未探明</span>') + choke + lockTag + "</span>" +
        '<button class="sm' + (questTarget && can ? " quest-step-target" : "") + '" data-act="move:' + n.id + '"' + (can ? "" : " disabled") + ">跃迁 ⛽" + nb.fuelCost.toFixed(1) + "</button></div>";
    }
    html += "</div>";
    // 供 applyMapTransform 首次对焦：把视野落到当前节点上（见 applyMapTransform 注释）
    _mapSizeKey = W + "x" + H;
    _mapBox = { w: W, h: H };
    _mapFocusNode = displayNodeById[cur] || null;
    _starCache = html;
    return html;
  }

  // ---------- 星系视图（独立 Tab）：SVG 显示当前星系的天体，点天体派遣 ----------
  function kindCN(k) { return { star: "主星", belt: "小行星带", gas: "气云", moon: "月岩区", planet: "行星", derelict: "残骸场", station: "空间站" }[k] || k; }
  function kindColor(k) { return { star: "#ffd27a", belt: "#caa46a", gas: "#9be8ff", moon: "#cfd9e8", planet: "#5fb8ff", derelict: "#e879a8", station: "#5ad1a0" }[k] || "#889"; }
  // 月岩区富集度 → 每小时产量。2026-12-17 起与矿/气同一算法：hourly = (1 / COLLECT_SEC[ore]) × 丰度 × 3600。
  // ⚠️ 基准秒数从 Engine.Settle.collectSecOf 取，不在 UI 写第二份表。
  function moonHourly(ore, abv) {
    const S = Engine && Engine.Settle;
    const sec = S && S.collectSecOf ? S.collectSecOf(ore) : 90;
    return (Number(abv) || 0) * 3600 / sec;
  }
  function moonAbTxt(ore, abv) {
    const h = moonHourly(ore, abv);
    // 2026-12-25（编号 13 ②）：原 toFixed(1) 把 <0.05/时 显示成 0.0/时，
    // 玩家误以为不产出（同位晶簇等贫瘠月矿）；<1 用 2 位小数，非零但 <0.01 显示 <0.01。
    const txt = h >= 100 ? String(Math.round(h))
      : h >= 10 ? h.toFixed(0)
      : h >= 1 ? h.toFixed(1)
      : h >= 0.01 ? h.toFixed(2) : (h > 0 ? "<0.01" : "0");
    return txt + "/时";
  }
  // 科技加成只提高普通矿石的丰度；气云、月矿维持各自的采集数值口径。
  function oreAbundanceOf(ore, abundance) {
    const base = Number(abundance) || 0;
    const R = Data.Resources || {};
    const T = Engine && Engine.Tech;
    return R.ORE && R.ORE[ore] && T && T.miningAbundanceBonus
      ? base + T.miningAbundanceBonus(state)
      : base;
  }
  function oreAbundanceTxt(ore, abundance) {
    const isOre = !!(Data.Resources && Data.Resources.ORE && Data.Resources.ORE[ore]);
    return "×" + oreAbundanceOf(ore, abundance).toFixed(isOre ? 2 : 1);
  }
  // 安等档 → 富集度文案（band 1 高安 … 5 是 0.0）
  function moonBandTxt(band) { return ["富集极低", "富集很低", "富集偏低", "富集中等", "富集很高"][Math.min(5, Math.max(1, band || 1)) - 1]; }
  // 行星类型 → 中文（与 resources.js PLANET.planetType 对应）
  function planetTypeName(t) { return { lava: "熔岩", gas: "气态", ice: "冰", plasma: "等离子", temperate: "温带", storm: "风暴" }[t] || t; }
  // 行星类型 → 产物资源键（2026-12-22：原 "planet_"+t 拼接在 temperate/storm 查不到，
  // 实际键是 planet_bio / planet_mag ⇒ 必须以 planetType 字段反查，不能拼字符串）。
  function planetProductKey(t) {
    const P = (Data && Data.Resources && Data.Resources.PLANET) || null;
    if (!P || !t) return null;
    for (const k in P) if (P[k] && P[k].planetType === t) return k;
    return null;
  }
  function planetProductName(t) { const k = planetProductKey(t); const m = k ? Data.Resources.meta(k) : null; return m ? m.name : null; }
  // 行星产物丰度文案（2026-12-15）：星图行星 body.abundance（按节点 band 定档，产率直接吃这个值）
  //   · 未研究「行星丰度探测」（planet_scan）只显示档位：<1 贫瘠 / 1–1.5 普通 / 1.5–2 丰富 / ≥2 非常丰富
  //   · 研究后显示精确倍率 ×x.xx
  function planetAbBand(v) {
    if (!(v > 0)) return "";
    if (v < 1) return "贫瘠";
    if (v < 1.5) return "普通";
    if (v < 2) return "丰富";
    return "非常丰富";
  }
  function planetAbTxt(ab) {
    const v = Number(ab);
    if (!(v > 0)) return "";
    const known = !!(Engine.Tech && Engine.Tech.planetAbundanceUnlocked && Engine.Tech.planetAbundanceUnlocked(state));
    return known ? "×" + v.toFixed(2) : planetAbBand(v);
  }
  function topSkill(m) { let best = SKILL_KEYS[0]; for (const k of SKILL_KEYS) if (Engine.Settle.levelOf(m.skills[k]) > Engine.Settle.levelOf(m.skills[best])) best = k; return best; }
  // 天体派遣下拉：显示「与当前天体对应的技能」，不是「该成员最高技能」。
  // 否则采气浮层里会出现「制造 L4」、残骸场里出现「考古/制造混杂」，看不出谁适合干这活。
  // 口径与结算同源：残骸场 explore 用 archaeology；气云 gas、矿带/月矿 mining（settle.js:864 mineKey）。
  function gatheringHullHint(member, job) {
    return member?.pendingHull ? member.name + "未绑定舰船，无法" + job + "。请先到「舰队」绑定舰船。" : "";
  }
  function bodySkillKey(body) {
    return body && body.kind === "derelict" ? "archaeology"
      : body && body.kind === "gas" ? "gas"
      : "mining";   // belt / moon 都走采矿
  }
  // 专精星标：与成员卡 sk-cell 同一口径（major 专精 ×1.5 / minor 擅长 ×1.0 / 无偏好不显）。
  function passionStar(m, key) {
    const pf = m && m.passion && m.passion[key];
    return pf === "major" ? "★★" : pf === "minor" ? "★" : "";
  }
  function bodyActs(k) {
    // 行星「勘探」暂未开放（2026-10-31）：产出走采集装置（Engine.Sites），成员不再驻留；
    // 扫图发现节点的玩法暂定为不好玩，先下线。残骸场「考古」保留。
    return k === "belt" ? [{ type: "mine", label: "采矿" }]
      : k === "gas" ? [{ type: "mine", label: "采集气云" }]
      : k === "moon" ? [{ type: "mine", label: "开采月矿" }]
      : k === "planet" ? []
      : k === "derelict" ? [{ type: "explore", label: "考古" }]
      : [];   // station 为工业/势力锚点，后续接入冶炼制造
  }

  // 当前引导步骤可选声明一个目标天体，地图高光与采集目标选择共用这份元数据。
  function activeTutorialObjective() {
    const T = Engine.Tutorial;
    if (!T || !T.current || !T.stepOf) return null;
    const chapter = T.current(state);
    const step = chapter && T.stepOf(chapter, state);
    if (!step || !step.target) return null;
    return { chapter: chapter, step: step, tracked: !!(state.tutorial && state.tutorial.track) };
  }

  function tutorialTargetForBody(objective, nodeId, body) {
    const target = objective && objective.step && objective.step.target;
    if (!target || target.kind !== "body" || !body) return null;
    const site = state.sites?.[body.id];
    if (target.action === "site_deploy" && (site || nodeId !== state.base.nodeId)) return null;
    if (target.action === "site_collect" && (!site || nodeId !== state.base.nodeId)) return null;
    if (target.action === "site_remote" && (!site || nodeId === state.base.nodeId)) return null;
    if (target.bodyKind && target.bodyKind !== body.kind) return null;
    if (target.bodyBand != null && Number(target.bodyBand) !== Number(body.band)) return null;
    if (target.bodyId && target.bodyId !== body.id) return null;
    if (target.node === "home" && nodeId !== state.base.nodeId) return null;
    if (target.nodeId && target.nodeId !== nodeId) return null;
    if (target.resourceId && !(Number(body.abundance && body.abundance[target.resourceId]) > 0)) return null;
    return { chapter: objective.chapter, step: objective.step, tracked: objective.tracked, target: target,
      resourceId: target.resourceId || "" };
  }

  function tutorialActionClass(taskTarget, action) {
    return taskTarget && taskTarget.tracked && taskTarget.target.action === action ? " quest-step-target" : "";
  }

  // 星图任务目标：只标出可点开的相邻星系；是否有燃料由节点浮窗继续提示。
  function tutorialTargetForStarNode(objective, nodeId, isAdjacent, locked) {
    const target = objective && objective.step && objective.step.target;
    if (!target || target.kind !== "starNode" || target.relation !== "adjacent") return null;
    if (!isAdjacent || locked) return null;
    if (target.security) {
      const node = Data.StarMap.nodeById(state.starMap, nodeId);
      if (objective.chapter.id === "survey" && (node?.discovered || state.starMap.discovered?.includes(nodeId))) return null;
      const regionById = Object.fromEntries((state.starMap.regions || []).map(r => [r.id, r]));
      const sec = node ? nodeSecurity(node, regionById) : "";
      const wanted = target.security === "high" ? "1.0-0.8" : target.security === "border" ? "0.7-0.5" : target.security;
      if (sec !== wanted) return null;
    }
    return { chapter: objective.chapter, step: objective.step, tracked: objective.tracked, target: target, nodeId: nodeId };
  }

  function tutorialTargetForBaseModule(objective, moduleType, slotId) {
    const target = objective && objective.step && objective.step.target;
    if (!target || target.kind !== "baseModule" || target.moduleType !== moduleType) return null;
    if (target.slotId && target.slotId !== slotId) return null;
    return { chapter: objective.chapter, step: objective.step, tracked: objective.tracked, target: target, slotId: slotId };
  }

  // 某天体的在岗成员：按 assignment.nodeId + bodyId 精确匹配（bodyId=null = 本星系未指定天体）。
  // 物流岗在母舰作业，不落到天体上，排除。
  // 工作类型 → 小图标（星图节点标签 / 节点浮窗天体清单同源）
  function workIcon(t) {
    return { mine: "⛏", explore: "⚒", combat: "⚔", train: "🎓", logistics: "🚚", transport: "🚚", station: "💠" }[t] || "•";
  }
  function bodyWorkerLine(workers, body, node) {
    if (!workers.length) return "";
    const ab = body.abundance || node.abundance || {};
    const labels = workers.map(m => {
      const a = m.assignment;
      let label = jobName(a.type, a);
      if (a.type === "mine") {
        // 与采集结算一致，自动派遣或原目标无产出时使用丰度最高的资源。
        const id = ab[a.oreId] > 0 ? a.oreId
          : Object.keys(ab).sort((x, y) => ab[y] - ab[x])[0];
        const gas = id ? Data.Resources.GAS?.[id] : body.kind === "gas";
        label = gas ? "采气中" : "采矿中";
        if (id && Data.Resources.meta(id)) label += " · " + resName(id);
      }
      return esc(m.name) + "（" + esc(label) + "）";
    });
    return '<div class="dim wk-line">⛏ 在岗：' + labels.join("、") + '</div>';
  }

  function bodyWorkers(nodeId, bodyId) {
    const out = [];
    const want = bodyId || null;
    for (const m of state.members) {
      if (m.destroyed || !m.assignment) continue;
      const a = m.assignment;
      if (a.nodeId !== nodeId) continue;
      if ((a.bodyId || null) !== want) continue;
      if (a.type === "logistics") continue;
      out.push(m);
    }
    return out;
  }

  // ---------- 星系视图缩放（2026-12-12）----------
  // 缩放 = 用户坐标系里的窗口：底图 sysBase 固定，可见区 = sysBase.w/scale × sysBase.h/scale，
  // 中心 (sysView.cx, sysView.cy) 必须落在底图内 → 放大后视野不会被拖到星图外面去。
  function sysBoxStr() {
    const s = Math.max(SYS_SCALE_MIN, Math.min(SYS_SCALE_MAX, sysView.scale || 1));
    let w = sysBase.w / s, h = sysBase.h / s;
    if (w > sysBase.w) w = sysBase.w;
    if (h > sysBase.h) h = sysBase.h;
    let cx = Math.min(sysBase.x + sysBase.w - w / 2, Math.max(sysBase.x + w / 2, sysView.cx));
    let cy = Math.min(sysBase.y + sysBase.h - h / 2, Math.max(sysBase.y + h / 2, sysView.cy));
    sysView.cx = cx; sysView.cy = cy;    // 回写：越界后不再累积，缩回时不会突然跳位
    return (cx - w / 2).toFixed(2) + " " + (cy - h / 2).toFixed(2) + " " + w.toFixed(2) + " " + h.toFixed(2);
  }
  // 屏幕坐标 → 用户坐标的换算系数（preserveAspectRatio="xMidYMid meet"：等比缩放 + 居中留边）
  function sysScreenK(svg) {
    const r = svg.getBoundingClientRect();
    const w = sysBase.w / Math.max(SYS_SCALE_MIN, sysView.scale || 1);
    const h = sysBase.h / Math.max(SYS_SCALE_MIN, sysView.scale || 1);
    const k = Math.min(r.width / w, r.height / h) || 1;
    return { r: r, k: k, w: w, h: h, offX: (r.width - w * k) / 2, offY: (r.height - h * k) / 2 };
  }
  // 以某个屏幕点为不动点缩放（双指：两指中点；滚轮：鼠标位置；按钮：图中心）
  function sysZoomTo(next, clientX, clientY) {
    const svg = $view.querySelector(".sys-svg");
    if (!svg) return;
    const s0 = Math.max(SYS_SCALE_MIN, Math.min(SYS_SCALE_MAX, sysView.scale || 1));
    const s1 = Math.max(SYS_SCALE_MIN, Math.min(SYS_SCALE_MAX, next));
    if (Math.abs(s1 - s0) < 1e-3) { applySysTransform(); return; }
    const m = sysScreenK(svg);
    if (!m.r.width || !m.r.height) { sysView.scale = s1; applySysTransform(); return; }
    const x0 = sysView.cx - m.w / 2, y0 = sysView.cy - m.h / 2;
    const px = (clientX == null) ? m.r.left + m.r.width / 2 : clientX;
    const py = (clientY == null) ? m.r.top + m.r.height / 2 : clientY;
    const ux = x0 + (px - m.r.left - m.offX) / m.k;      // 不动点（用户坐标）
    const uy = y0 + (py - m.r.top - m.offY) / m.k;
    const kx = m.w > 0 ? (ux - x0) / m.w : 0.5;          // 不动点在视窗内的相对位置，缩放前后保持不变
    const ky = m.h > 0 ? (uy - y0) / m.h : 0.5;
    const w1 = sysBase.w / s1, h1 = sysBase.h / s1;
    sysView.scale = s1;
    sysView.cx = (ux - kx * w1) + w1 / 2;
    sysView.cy = (uy - ky * h1) + h1 / 2;
    applySysTransform();
  }
  // 按屏幕位移平移（放大后单指拖动）
  function sysPanBy(dxScreen, dyScreen) {
    if (!dxScreen && !dyScreen) return;
    const svg = $view.querySelector(".sys-svg");
    if (!svg) return;
    const m = sysScreenK(svg);
    sysView.cx -= dxScreen / m.k;
    sysView.cy -= dyScreen / m.k;
    applySysTransform();
  }
  // 就地更新（不整页重绘）：viewBox + .zoomed 类 + 按钮可用性
  function applySysTransform() {
    const svg = $view.querySelector(".sys-svg");
    if (!svg) return;
    svg.setAttribute("viewBox", sysBoxStr());
    svg.classList.toggle("zoomed", sysView.scale > 1.001);
    const zin = $view.querySelector('.sys-zoom [data-act="sysZoom:in"]');
    const zout = $view.querySelector('.sys-zoom [data-act="sysZoom:out"]');
    const zrst = $view.querySelector('.sys-zoom [data-act="sysZoom:reset"]');
    if (zin) zin.disabled = sysView.scale >= SYS_SCALE_MAX - 1e-3;
    if (zout) zout.disabled = sysView.scale <= SYS_SCALE_MIN + 1e-3;
    if (zrst) zrst.disabled = sysView.scale <= SYS_SCALE_MIN + 1e-3;
    const zlv = $view.querySelector(".sys-zoom-lv");
    if (zlv) zlv.textContent = (Math.round(sysView.scale * 100) / 100) + "×";
  }

  function viewSystem() {
    // 由 body id 派生的确定性伪随机（保证碎石带每次渲染一致、可复现）
    function beltRng(id) {
      let h = 2166136261;
      for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
      return function () { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }
    // 将方形概念图裁成柔边天体贴图，亮部融入深空底色，避免出现硬矩形边框。
    function sceneImageSvg(id, cx, cy, size, src, cls) {
      const safeId = "nsk-scene-" + String(id).replace(/[^a-zA-Z0-9_-]/g, "_");
      const x = +(cx - size / 2).toFixed(1), y = +(cy - size / 2).toFixed(1);
      const s = +size.toFixed(1);
      return '<defs><radialGradient id="' + safeId + '-fade"><stop offset="0" stop-color="#fff"/><stop offset=".78" stop-color="#fff" stop-opacity=".96"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
        + '<mask id="' + safeId + '-mask" maskUnits="userSpaceOnUse" x="' + x + '" y="' + y + '" width="' + s + '" height="' + s + '"><rect x="' + x + '" y="' + y + '" width="' + s + '" height="' + s + '" fill="url(#' + safeId + '-fade)"/></mask></defs>'
        + '<image class="' + cls + '" x="' + x + '" y="' + y + '" width="' + s + '" height="' + s + '" href="' + src + '" preserveAspectRatio="xMidYMid slice" mask="url(#' + safeId + '-mask)"/>';
    }
    // 标签点击热区：`.sys-label` 是 pointer-events:none 的（避免文字挡住天体），
    // 真实点击会穿透到 SVG 画布 → 「点小行星带的名字」完全没反应。
    // 方案：在文字下方垫一块透明 rect，命中后冒泡到父级 <g data-act>，文字仍不拦截别的天体。
    // ⚠️ 2026-12-12：标签不再恒居中（见 layoutSysLabels），热区必须跟着 anchor 走。
    function labelHitRect(name, cx, baselineY, anchor, fontSize) {
      const fs = fontSize || 9;
      const txt = String(name || "");
      const w = Math.max(fs * 2.6, txt.length * fs * 1.02 + fs * 1.4);
      const h = fs * 1.9;
      const x0 = anchor === "middle" ? cx - w / 2 : anchor === "end" ? cx - w : cx;
      return '<rect class="hit-rect" x="' + x0.toFixed(1) + '" y="' + (baselineY - h * 0.78).toFixed(1) +
        '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" fill="transparent"/>';
    }
    // 星系图标签避让（2026-12-12 实装）
    // 原实现：名字用固定偏移硬贴 —— 行星正下方 +13、气云 +18、月岩区 +(size+14)、星带写死在环顶 x=200。
    // 谁都不看谁，相邻天体挤到同侧时名字就叠成一坨；实测全图 207 个星系里 51 个有互压（60 对），
    // 且长名字还会被画布裁掉（vbPad 只按轨道+半径算，不知道名字有多宽）。
    // 现在：把名字当 9px 文字盒，先占位（天体圆盘 + 在岗徽章 + 主星名），
    //      再按「径向朝外 → 偏 ±15° → ±30° … → 反向 180°」×「近 4 / 中 12 / 远 20」找不撞的方位；
    //      实在没位可用时按「压字面积 × 3 + 出界像素 × 60」打分取最轻的一档。
    // 结果：51/207 → 0/207，0 处出界、0 处压到别的天体。纯几何、不消耗随机数、同星系每次渲染一致。
    const SYS_LABEL_FS = 9;
    const SYS_KIND_ORDER = { planet: 0, moon: 1, gas: 2, station: 3, derelict: 4, belt: 5, star: 9 };
    const SYS_OFFS = [0, 15, -15, 30, -30, 45, -45, 60, -60, 80, -80, 100, -100, 125, -125, 155, -155, 180];
    const SYS_GAPS = [4, 12, 20];
    // 文字量宽：CJK 按全宽，数字/拉丁按 0.56 宽，间隔点/空格按 0.5
    function sysLabelAdv(name) {
      let w = 0;
      for (const ch of String(name || "")) {
        w += /[\u2E80-\u9FFF\uFF00-\uFFEF]/.test(ch) ? SYS_LABEL_FS
          : (ch === "·" || ch === " " ? SYS_LABEL_FS * 0.5 : SYS_LABEL_FS * 0.56);
      }
      return w;
    }
    function sysLabelBox(anchor, px, py, w) {
      const x0 = anchor === "middle" ? px - w / 2 : anchor === "end" ? px - w : px;
      return { x0: x0, x1: x0 + w, y0: py - SYS_LABEL_FS * 0.78, y1: py + SYS_LABEL_FS * 0.22 };
    }
    function sysAnchorOf(c) { return c > 0.34 ? "start" : c < -0.34 ? "end" : "middle"; }
    function sysBoxHit(a, b) {
      return (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.5) && (Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.5);
    }
    function sysBoxArea(a, b) {
      const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      return (ox > 0 && oy > 0) ? ox * oy : 0;
    }
    // 天体几何：位置 + 视觉半径（与下面各分支的绘制尺寸严格一致）
    function sysGeom(b) {
      const a = (b.ang || 0) * Math.PI / 180;
      const x = b.kind === "star" ? 200 : 200 + (b.orbit || 0) * Math.cos(a);
      const y = b.kind === "star" ? 200 : 200 + (b.orbit || 0) * Math.sin(a);
      const r = b.kind === "gas" ? Math.min(60, b.size * 2.65) / 2
        : b.kind === "derelict" ? 18
        : b.kind === "moon" ? (b.size || 6) + 5
        : b.size;
      return { x: x, y: y, r: r };
    }
    // 在岗徽章占位（26×13，方位与 workerBadge() 的实参一一对应；没人时不存在就不占位）
    function sysBadgeBox(nodeId, b) {
      if (!bodyWorkers(nodeId, b.id).length) return null;
      const g = sysGeom(b);
      let bx, by;
      if (b.kind === "belt") { bx = 200; by = 200 - b.orbit - Math.max(8, (b.size || 0) * 0.6) - 17; }
      else if (b.kind === "gas") { bx = g.x; by = g.y + b.size + 35; }
      else if (b.kind === "derelict") { bx = g.x; by = g.y - 21; }
      else if (b.kind === "moon") { bx = g.x; by = g.y - (b.size || 6) - 4; }
      else { bx = g.x; by = g.y - b.size - 3; }
      return { x0: bx - 13, x1: bx + 13, y0: by - 13, y1: by };
    }
    // 求解：返回 body.id -> { px, py, anchor, w }（px/py 为 SVG 绝对坐标，基线对齐 <text> 的 y）
    function layoutSysLabels(node, list, pad) {
      const nodeId = node.id;
      const vx0 = -pad + 2, vy0 = -pad + 2, vx1 = 400 + pad - 2, vy1 = 400 + pad - 2;
      const blocked = [];
      const res = Object.create(null);
      const star = list.find(b => b.kind === "star");
      for (const b of list) {
        if (b.kind !== "belt") {
          const g = sysGeom(b);
          blocked.push({ x0: g.x - g.r - 2, x1: g.x + g.r + 2, y0: g.y - g.r - 2, y1: g.y + g.r + 2 });
        }
        const bd = sysBadgeBox(nodeId, b);
        if (bd) blocked.push(bd);
      }
      // 海盗据点锚点也先占位：它在四角择最空，位置只由 bodies 决定，
      // 若不提前挡住，标签挪进那个角就会踩「锚点不压任何天体标签」的断言。
      const rg = raidAnchorGeom(node, list);
      if (rg) blocked.push({ x0: rg.cx - rg.w / 2 - 3, x1: Math.max(rg.cx + rg.w / 2, rg.textEnd) + 3, y0: rg.cy - rg.h / 2 - 3, y1: rg.cy + rg.h / 2 + 3 });
      // 主星名固定正下方，先占位（它是最稳的视觉锚点，不参与挪位）
      if (star) {
        const w = sysLabelAdv(star.name) + 2, py = 200 + star.size + 13;
        blocked.push(sysLabelBox("middle", 200, py, w));
        res[star.id] = { px: 200, py: py, anchor: "middle", w: w };
      }
      const order = list.filter(b => b.kind !== "star")
        .sort((a, b) => (SYS_KIND_ORDER[a.kind] || 5) - (SYS_KIND_ORDER[b.kind] || 5) || String(a.id).localeCompare(String(b.id)));
      for (const b of order) {
        const w = sysLabelAdv(b.name) + 2;
        const a0 = (b.ang || 0) * Math.PI / 180;
        const g0 = sysGeom(b);
        let best = null, bestScore = Infinity;
        const tryCand = function (px, py, anchor) {
          const box = sysLabelBox(anchor, px, py, w);
          // 判定时各边多留 1px：SYSLABEL 量宽是估算（真实字形略宽），贴边会「看起来压住」。
          const t = { x0: box.x0 - 1, x1: box.x1 + 1, y0: box.y0 - 1, y1: box.y1 + 1 };
          const ov = Math.max(0, vx0 - t.x0, t.x1 - vx1, vy0 - t.y0, t.y1 - vy1);
          let area = 0;
          for (const r of blocked) if (sysBoxHit(t, r)) area += sysBoxArea(t, r);
          const score = area * 3 + ov * 60;
          if (score < bestScore) { bestScore = score; best = { px: px, py: py, anchor: anchor, w: w }; }
          return score === 0;
        };
        if (b.kind === "belt") {
          const halfW = Math.max(8, (b.size || 0) * 0.6);
          const d = b.orbit + halfW + 8;
          const ring = [-90, -110, -70, -130, -50, -150, -30, 180, 0, 30, 150, 50, 90, 110, 70];
          for (const deg of ring) {
            const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
            const anchor = sysAnchorOf(c);
            if (tryCand(200 + c * d, 200 + s * d + (anchor === "middle" && s > 0 ? 3 : 0), anchor)) break;
          }
        } else {
          let done = false;
          for (const da of SYS_OFFS) {
            for (const gap of SYS_GAPS) {
              const a = a0 + da * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
              const dist = g0.r + gap + 4.5;
              if (tryCand(g0.x + c * dist, g0.y + s * dist + 3, sysAnchorOf(c))) { done = true; break; }
            }
            if (done) break;
          }
        }
        blocked.push(sysLabelBox(best.anchor, best.px, best.py, w));
        res[b.id] = best;
      }
      return res;
    }

    // 天体在岗徽章：形如「⛏2」，hover 出名单（手机端看下面的卡片名单）。
    function workerBadge(cx, y, workers) {
      if (!workers || !workers.length) return "";
      const txt = "⛏" + workers.length;
      const w = 26, h = 13;
      const tip = workers.map(m => m.name + "（" + jobName(m.assignment.type, m.assignment) + "）").join("、");
      return '<g class="sys-worker"><title>' + esc(tip) + "</title>"
        + '<rect x="' + (cx - w / 2) + '" y="' + (y - h) + '" width="' + w + '" height="' + h + '" rx="6.5" fill="rgba(90,209,160,.20)" stroke="rgba(90,209,160,.7)" stroke-width="1"/>'
        + '<text class="sys-worker-t" x="' + cx + '" y="' + (y - 3.5) + '" text-anchor="middle">' + txt + "</text></g>";
    }
    if (!curSystem) curSystem = state.base.nodeId;
    const node = Data.StarMap.nodeById(state.starMap, curSystem) || Data.StarMap.nodeById(state.starMap, state.base.nodeId);
    const bodies = node.bodies || [];
    const tutorialObjective = activeTutorialObjective();
    const regions = Object.fromEntries(state.starMap.regions.map(r => [r.id, r]));
    const targets = new Map();
    for (const f of state.factions || []) {
      for (const q of f.quests || []) {
        if (q.mode !== "kill" || !(Number(q.progress || 0) < q.qty)) continue;
        const key = q.band + ":" + (q.targetFaction || "");
        targets.set(key, (targets.get(key) || 0) + 1);
      }
    }
    const factions = { angel:"劫团", blood:"赤誓", sansha:"静默" };
    const classes = ["", "护卫", "驱逐", "巡洋", "战列", "旗舰", "超旗", "泰坦"];
    const systems = state.starMap.nodes.filter(n => n.discovered).map(n => {
      const raid = n.raid;
      const sec = String(nodeSecurity(n, regions)).split("-")[0];
      const site = raid && Data.DeathSpace.siteFor(raid.band, raid.faction);
      const matches = raid ? (targets.get(raid.band + ":") || 0)
        + (targets.get(raid.band + ":" + raid.faction) || 0) : 0;
      const tags = raid ? [factions[raid.faction], classes[raid.band],
        site?.band ? site.dedTier + "/10" : ""].filter(Boolean) : [];
      const label = (matches ? "★ " : "") + (tags.length ? "[" + tags.join("·") + "] " : "")
        + n.name + "（" + sec + "）";
      return {id:n.id, label, matches};
    });
    if (targets.size) systems.sort((a,b) => b.matches - a.matches);
    const opts = systems.map(item => '<option value="' + esc(item.id) + '"'
      + (item.id === node.id ? " selected" : "") + ">" + esc(item.label) + "</option>").join("");
    let html = "<h2>星系视图 · " + esc(node.name) + "</h2>";
    // 母舰所在星系标识 + 一键跳回（data-act=sysHome，不把 nodeId 塞进属性，避免三段拆分踩坑）。
    // 当前正在看的不是母舰星系时才高亮成可点按钮，避免与「已探明」状态标签挤在一起。
    const homeNode = Data.StarMap.nodeById(state.starMap, state.base.nodeId);
    const homeName = homeNode ? homeNode.name : "当前星系";
    const atHome = node.id === state.base.nodeId;
    // 两态都用 <span>，避免可点版吃全局 button 样式（font-weight:600/min-height:36px）
    // 导致和 here 版的 <span> 视觉大小不一致；点击靠 document 的 [data-act] 委托，span 一样命中。
    const homeTag = atHome
      ? '<span class="sys-home here">母舰所在 · ' + esc(homeName) + "</span>"
      : '<span class="sys-home" data-act="sysHome" title="跳回母舰所在星系">母舰所在 · ' + esc(homeName) + " ›</span>";
    // 缩放按钮（2026-12-12 从画布浮层搬到这里）：做过三版浮层——右上角压到海盗据点底板、
    // 右侧垂直居中压到右侧天体的名字、右下角在桌面端被贴底栏吃掉半截。
    // 画布上任何固定位置都会盖住东西；放进右栏面板行则永远零遮挡，也顺手露出当前倍率。
    const systemSelectPanel = '<div class="panel map-hint"><span class="dim">选择星系 · 阵营 / 舰级 / 死亡空间' +
      (systems[0]?.matches ? ' · ★ 赏金目标' : '') + '</span>' +
      '<select class="sys-sel" aria-label="选择星系">' + opts + "</select>" +
      homeTag +
      '<span class="dim">' + (node.discovered ? "已探明" : "未探明") + "</span>" +
      '<span class="sys-zoom"><span class="dim">缩放</span>' +
      '<button class="sz" data-act="sysZoom:in" title="放大"' + (sysView.scale >= SYS_SCALE_MAX - 1e-3 ? " disabled" : "") + '>＋</button>' +
      '<button class="sz" data-act="sysZoom:out" title="缩小"' + (sysView.scale <= SYS_SCALE_MIN + 1e-3 ? " disabled" : "") + '>－</button>' +
      '<button class="sz sz-reset" data-act="sysZoom:reset" title="复位"' + (sysView.scale <= SYS_SCALE_MIN + 1e-3 ? " disabled" : "") + '>复位</button>' +
      '<span class="tag sys-zoom-lv">' + (Math.round((sysView.scale || 1) * 100) / 100) + "×</span></span></div>";
    let systemRegionPanel = "";
    // 当前星域威胁（EVE 式安全等级分档 + 主导海盗）——星带/死亡空间风险总览
    const _reg = (state.starMap.regions || []).find(r => r.id === node.region) || null;
    if (_reg) {
      const _pf = (Data.Factions && Data.Factions.factionById) ? Data.Factions.factionById(_reg.pirate) : null;
      const _sl = _reg.secLevel || "1.0-0.8";
      const _slp = (Data.StarMap.SECLEVEL_TABLE && Data.StarMap.SECLEVEL_TABLE[_sl]) || { name: "高安", iskMult: 1, repMult: 1 };
      const _stageTag = _reg.stage === 3 ? "后期星域" : _reg.stage === 2 ? "中期星域" : "初期星域";
      const _secCls = (_sl === "1.0-0.8" || _sl === "0.7-0.5") ? "good" : (_sl === "0.4-0.3") ? "warn" : "bad";
      systemRegionPanel = '<div class="panel map-hint"><span class="dim">所属</span><b>' + esc(_reg.name) + "</b>" +
        '<span class="tag">' + _stageTag + "</span>" +
        '<span class="tag ' + _secCls + '>安全 ' + _sl + " · " + _slp.name + "</span>" +
        fleetLevelTag(_slp.band, _reg.pirate) +
        (_pf ? '<span class="tag" style="color:' + _pf.color + '">海盗·' + esc(_pf.name) + "</span>" : "") +
        '<span class="dim">安全越低，海盗越强、剿匪赏金越丰</span></div>';
    }

    // 画布外扩（2026-12-04 修「星图最外圈 orbit 出界」）：
    //   行星轨道 = 72 + (i+1)*40 + rand()*10，第 3 颗最大 202，加半径 18 = 220，
    //   而画布是 0..400（中心 200）—— 最外圈天体被裁掉一截，它下沿的名字（+size+13）
    //   更是整块落在画布外看不见。月岩区上限 196 同理。
    //   ⚠️ 不改 data/starmap.js 的生成公式：orbit 会写进 state.starMap.bodies，
    //      改系数会让新档与旧档天体位置不一致（且可能改动 RNG 序列）。
    //   这里只按真实外接半径把 viewBox 外扩，坐标一律不动，pad=0 时与改前逐像素相同。
    //   外接半径 = 轨道 + 天体半径 + 名字/在岗徽章的余量（名字在下方 ~21、徽章在上方 ~16）。
    let vbPad = 0;
    for (const b of bodies) {
      const r = b.orbit || 0;
      if (!r) continue;
      const halfW = (b.kind === "belt") ? Math.max(8, (b.size || 0) * 0.6) : 0;
      const need = (b.kind === "belt") ? r + halfW + 22 : r + (b.size || 0) + 24;
      if (need - 200 > vbPad) vbPad = need - 200;
    }
    vbPad = Math.ceil(vbPad);
    const vb = (-vbPad) + " " + (-vbPad) + " " + (400 + vbPad * 2) + " " + (400 + vbPad * 2);
    // 名字避让求一次解，下面所有分支都从这张表取坐标（不再各写各的固定偏移）
    const sysLabels = layoutSysLabels(node, bodies, vbPad);

    // 缩放态：换星系复位（各星系轨道不同，沿用上个星系的中心没意义）
    if (sysView.node !== node.id) { sysView.node = node.id; sysView.scale = 1; sysView.cx = 200; sysView.cy = 200; }
    sysBase = { x: -vbPad, y: -vbPad, w: 400 + vbPad * 2, h: 400 + vbPad * 2 };
    const sysVB = sysBoxStr();

    // 主区：放大的星系图；右栏集中显示在岗成员与战斗据点情报。
    // .sys-canvas 是画布定位盒（宽度规则与原来的 .sys-svg 完全等价；缩放按钮已搬到右栏，这里只留盒子）。
    html += '<div class="system-layout"><div class="system-main"><div class="system-wrap"><div class="sys-canvas">'
      + '<svg class="sys-svg' + (sysView.scale > 1.001 ? " zoomed" : "") + '" viewBox="' + sysVB + '" preserveAspectRatio="xMidYMid meet">';
    for (const b of bodies) if (b.orbit > 0) html += '<circle cx="200" cy="200" r="' + b.orbit + '" class="orbit"/>';
    for (const b of bodies) {
      const col = kindColor(b.kind);
      if (b.kind === "belt") {
        // 小行星带 = 有厚度、有疏密变化的碎岩环。所有形状都由 body id 播种，切页重绘不跳位。
        const br0 = beltRng(b.id);
        const N = 38, halfW = Math.max(8, b.size * 0.6);
        const act0 = ' data-act="body:' + node.id + ":" + b.id + '"';
        let peb = "";
        for (let i = 0; i < N; i++) {
          const a = (i / N) * 360 + (br0() - 0.5) * 15;
          const rad = b.orbit + (br0() - 0.5) * 2 * halfW;
          const px = 200 + rad * Math.cos(a * Math.PI / 180);
          const py = 200 + rad * Math.sin(a * Math.PI / 180);
          const sz = 1.25 + br0() * (i % 5 === 0 ? 2.5 : 1.35);
          const rot = br0() * 360;
          const sides = 4 + Math.floor(br0() * 3);
          const palette = ["#d4b27a", "#a88b61", "#e2c28d", "#747b80", "#b69b72"];
          let pts = "";
          for (let k = 0; k < sides; k++) {
            const aa = (rot + k * 360 / sides) * Math.PI / 180;
            const rr = sz * (0.62 + br0() * 0.58);
            pts += (k ? " " : "") + (px + Math.cos(aa) * rr).toFixed(1) + "," + (py + Math.sin(aa) * rr * 0.72).toFixed(1);
          }
          peb += '<polygon class="belt-rock" points="' + pts + '" fill="' + palette[i % palette.length] + '" opacity="' + (0.56 + br0() * 0.38).toFixed(2) + '"/>';
          if (i % 2 === 0) {
            const dx = px + (br0() - 0.5) * 5, dy = py + (br0() - 0.5) * 5;
            peb += '<circle class="belt-dust" cx="' + dx.toFixed(1) + '" cy="' + dy.toFixed(1) + '" r="' + (0.35 + br0() * 0.55).toFixed(1) + '"/>';
          }
        }
        const bl = sysLabels[b.id] || { px: 200, py: 200 - b.orbit - halfW - 4, anchor: "middle" };
        const target = tutorialTargetForBody(tutorialObjective, node.id, b);
        html += '<g class="sys-body belt click' + (target && target.tracked ? " quest-target" : "") + '"' + act0 + '>'
          + '<circle class="belt-hit" cx="200" cy="200" r="' + b.orbit + '" fill="none" stroke="transparent" stroke-width="' + (halfW * 2 + 26) + '"/>'
          + '<circle class="belt-mass" cx="200" cy="200" r="' + b.orbit + '" fill="none" stroke="' + col + '" stroke-width="' + (halfW * 1.55).toFixed(1) + '"/>'
          + '<circle class="belt-lane" cx="200" cy="200" r="' + b.orbit + '" fill="none" stroke="' + col + '" stroke-width="1"/>'
          + peb
          + labelHitRect(b.name, bl.px, bl.py, bl.anchor)
          + workerBadge(200, 200 - b.orbit - halfW - 17, bodyWorkers(node.id, b.id))
          + '<text class="sys-label" x="' + bl.px.toFixed(1) + '" y="' + bl.py.toFixed(1) + '" text-anchor="' + bl.anchor + '">' + esc(b.name) + "</text></g>";
        continue;
      }
      if (b.kind === "gas") {
        // 气云直接使用概念图做柔边贴图；透明边缘让深空背景自然透出。
        const gx = 200 + b.orbit * Math.cos(b.ang * Math.PI / 180);
        const gy = 200 + b.orbit * Math.sin(b.ang * Math.PI / 180);
        const act0 = ' data-act="body:' + node.id + ":" + b.id + '"';
        const gl = sysLabels[b.id] || { px: gx, py: gy + b.size + 18, anchor: "middle" };
        html += '<g class="sys-body gas click"' + act0 + '>'
          + '<circle class="gas-hit" cx="' + gx.toFixed(1) + '" cy="' + gy.toFixed(1) + '" r="' + (b.size + 10) + '" fill="transparent"/>'
          + sceneImageSvg(b.id, gx, gy, Math.min(60, b.size * 2.65), "assets/system-concepts/gas-cloud-concept.webp", "gas-image")
          + labelHitRect(b.name, gl.px, gl.py, gl.anchor)
          + workerBadge(gx, gy + b.size + 35, bodyWorkers(node.id, b.id))
          + '<text class="sys-label" x="' + gl.px.toFixed(1) + '" y="' + gl.py.toFixed(1) + '" text-anchor="' + gl.anchor + '">' + esc(b.name) + "</text></g>";
        continue;
      }
      const x = (200 + b.orbit * Math.cos(b.ang * Math.PI / 180)).toFixed(1);
      const y = (200 + b.orbit * Math.sin(b.ang * Math.PI / 180)).toFixed(1);
      if (b.kind === "derelict") {
        // 残骸场使用生成的舰骸图像，保留原有扫描环和较大的点击热区。
        const act0 = ' data-act="body:' + node.id + ":" + b.id + '"';
        const drImageId = "derelict-" + b.id;
        const dl = sysLabels[b.id] || { px: +x, py: +y + 29, anchor: "middle" };
        const dlx = +(dl.px - x).toFixed(1), dly = +(dl.py - y).toFixed(1);
        html += '<g class="sys-body derelict click"' + act0 + ' transform="translate(' + x + "," + y + ')">'
          + '<circle class="derelict-hit" r="18" fill="transparent"/>'
          + sceneImageSvg(drImageId, 0, 0, 36, "assets/system-concepts/derelict-field-concept.webp", "derelict-image")
          + '<circle class="derelict-scan" r="16.5" fill="none"/>'
          + '<path class="derelict-orbit" d="M-17 -2 A17 17 0 0 1 -5 -16 M5 16 A17 17 0 0 1 17 2" fill="none"/>'
          + labelHitRect(b.name, dlx, dly, dl.anchor)
          + workerBadge(0, -21, bodyWorkers(node.id, b.id))
          + '<text class="sys-label" x="' + dlx + '" y="' + dly + '" text-anchor="' + dl.anchor + '">' + esc(b.name) + "</text></g>";
        continue;
      }
      if (b.kind === "moon") {
        // 月岩区 = 行星边上的一块采集区（不是实心天体）：小月牙 + 虚线圈表示「区域」而非「星球」。
        // 月牙用一枚背景色圆偏移压出缺角，比贴图便宜且不依赖资产。
        const act0 = ' data-act="body:' + node.id + ":" + b.id + '"';
        const sz = b.size || 6;
        const ml = sysLabels[b.id] || { px: +x, py: +y + sz + 14, anchor: "middle" };
        const mlx = +(ml.px - x).toFixed(1), mly = +(ml.py - y).toFixed(1);
        html += '<g class="sys-body moon click"' + act0 + ' transform="translate(' + x + "," + y + ')">'
          + '<circle class="moon-hit" r="13" fill="transparent"/>'
          + '<circle class="moon-zone" r="' + (sz + 5) + '" fill="none" stroke="#9fb4d0" stroke-width=".7" stroke-dasharray="2 3" opacity=".5"/>'
          + '<circle class="moon-disc" r="' + sz + '" fill="#cfd9e8"/>'
          + '<circle class="moon-shade" r="' + sz + '" fill="#080d1a" opacity=".66" transform="translate(' + (sz * 0.5).toFixed(1) + ',' + (-sz * 0.28).toFixed(1) + ')"/>'
          + labelHitRect(b.name, mlx, mly, ml.anchor)
          + workerBadge(0, -sz - 4, bodyWorkers(node.id, b.id))
          + '<text class="sys-label" x="' + mlx + '" y="' + mly + '" text-anchor="' + ml.anchor + '">' + esc(b.name) + "</text></g>";
        continue;
      }
      const clickable = (b.kind === "planet" || b.kind === "derelict");
      const act = clickable ? ' data-act="body:' + node.id + ":" + b.id + '"' : "";
      html += '<g class="sys-body ' + b.kind + (clickable ? " click" : "") + '"' + act + ' transform="translate(' + x + "," + y + ')">';
      if (b.kind === "planet" && Planet) {
        // 行星 = SVG 球面（贴图自转 + 轴倾角 + 独立光源），比纯色圆更像星球；
        // 结构/几何约束见 js/ui/planet-svg.js 首部注释。
        html += Planet.bodyHtml(b);
        // 透明热区垫在最上层：球体内部是 <use>/渐变，命中测试在部分内核下不可靠，
        // 且半径严格等于 size，不会像 hit-rect 那样吞掉邻居天体。
        html += '<circle class="nsk-hit" r="' + b.size + '" fill="transparent"/>';
      } else {
        html += '<circle r="' + b.size + '" fill="' + col + '" />';
      }
      if (b.kind === "star") html += '<circle class="star-glow" r="' + b.size + '" fill="' + col + '" />';
      const pl = sysLabels[b.id] || { px: +x, py: +y + b.size + 13, anchor: "middle" };
      const plx = +(pl.px - x).toFixed(1), ply = +(pl.py - y).toFixed(1);
      if (clickable) html += labelHitRect(b.name, plx, ply, pl.anchor);   // 名字也可点（行星/残骸）
      html += '<text class="sys-label" x="' + plx + '" y="' + ply + '" text-anchor="' + pl.anchor + '">' + esc(b.name) + "</text>";
      html += workerBadge(0, -b.size - 3, bodyWorkers(node.id, b.id));   // 天体上方在岗徽章
      html += "</g>";
    }
    // 海盗据点（战斗节点）在星系图里的锚点。据点按 data/raids.js 的设计挂在星图节点上、
    // 不是天体，所以这里**不参与轨道布点、不消耗任何随机数**——只按「四角哪边最空」挑个落点。
    // 星图标记保留直接入口；据点战况与派遣信息统一放在右侧栏，点标记即可打开编队弹窗。
    html += raidAnchorSvg(node, bodies);
    html += '</svg>'
      + "</div></div></div><aside class='system-aside'>";
    html += systemSelectPanel + systemRegionPanel;

    // 本星系在岗汇总（含未指定天体的派遣，例如成员页直接点「采矿」）
    const sysWorkers = state.members.filter(m => !m.destroyed && m.assignment && m.assignment.nodeId === node.id && m.assignment.type !== "logistics");
    if (sysWorkers.length) {
      html += '<div class="panel sys-workers"><div class="row"><b>本星系在岗 ' + sysWorkers.length + ' 人</b>'
        + '<span class="tag good">⛏ 地图上的徽章 = 该天体在岗人数</span></div>'
        + '<div class="dim">' + sysWorkers.map(m => esc(m.name) + "（" + jobName(m.assignment.type, m.assignment)
          + (m.assignment.bodyId ? "" : " · 未指定天体") + "）").join("、") + "</div></div>";
    }
    // 采矿与采气光环分开显示；数值与结算共用同一出口。
    const sysMiningAura = (Data.Ships && Data.Ships.starMiningAuraOf) ? Data.Ships.starMiningAuraOf(state, node.id, "mining") : null;
    const sysGasAura = (Data.Ships && Data.Ships.starMiningAuraOf) ? Data.Ships.starMiningAuraOf(state, node.id, "gas") : null;
    if ((sysMiningAura && sysMiningAura.bonus > 0) || (sysGasAura && sysGasAura.bonus > 0)) {
      const auraTag = (label, aura) => aura && aura.bonus > 0
        ? '<span class="tag good">' + label + ' · ' + esc(aura.ship.name) + ' +' + (Math.round(aura.bonus * 1000) / 10) + '%</span>' : '';
      html += '<div class="panel sys-aura"><div class="row"><b>⚡ 工业指挥光环</b>'
        + auraTag("采矿", sysMiningAura) + auraTag("采气", sysGasAura) + '</div>'
        + '<div class="dim">光环只增强对应作业；同星系同类型取最高一艘，随指挥舰派遣移动。</div></div>';
    }

    html += viewRaid(node);
    html += "</aside></div>";

    // 天体卡（手机/精确操作）
    html += "<h3>天体（点击派遣）</h3><div class='grid body-grid'>";
    for (const b of bodies) {
      const acts = bodyActs(b.kind);
      const taskTarget = tutorialTargetForBody(tutorialObjective, node.id, b);
      const showTaskTarget = !!(taskTarget && taskTarget.tracked);
      const actHtml = acts.length
        ? acts.map(a => '<button class="sm" type="button" data-act="body:' + node.id + ":" + b.id + '" aria-label="打开' + esc(a.label) + '配置">配置' + a.label + "</button>").join(" ")
        : '<span class="dim">工业/势力锚点（后续接入）</span>';
      let sub = "";
      if (b.kind === "belt" || b.kind === "gas") sub = Object.entries(b.abundance || {}).filter(([, v]) => v > 0).map(([o, v]) => {
        const shown = oreAbundanceOf(o, v);
        return '<span class="tag ' + (shown > 1 ? "good" : "") + '">' + resIcon(o) + resName(o) + " " + oreAbundanceTxt(o, v) + "</span>";
      }).join("");
      // 月岩区：丰度已按倍率口径（2026-12-17），与矿/气同算法 → 直接换算成「每小时产量」
      else if (b.kind === "moon") sub = '<span class="tag warn">' + moonBandTxt(b.band) + "</span>" + Object.entries(b.abundance || {}).map(([o, v]) =>
        '<span class="tag">' + resIcon(o) + resName(o) + " " + moonAbTxt(o, v) + "</span>").join("");
      else if (b.kind === "station") sub = "冶炼 / 制造锚点";
      else if (b.kind === "derelict") sub = '<span class="tag">' + ((Data.Archaeology && Data.Archaeology.tierLabel(b.band)) || "遗址") + '</span> ' + esc(b.name) + " · 自选考古焦点";
      else if (b.kind === "planet") {
        const pk = planetProductKey(b.planetType);
        sub = "行星 · " + planetTypeName(b.planetType) + "型" + (pk ? " → " + resIcon(pk) + " " + esc(resName(pk)) : "") + (planetAbTxt(b.abundance) ? ' <span class="tag">丰度 ' + planetAbTxt(b.abundance) + "</span>" : "");
      }
      html += '<div class="node-card click' + (showTaskTarget ? " quest-target" : "") + '" data-act="body:' + node.id + ":" + b.id + '"' + (showTaskTarget ? ' data-quest-target="' + esc(taskTarget.resourceId || taskTarget.chapter.id) + '"' : "") + '><div class="row"><b>' + esc(b.name) + '</b><span class="tag" style="color:' + colOf2(b.kind) + '">' + kindCN(b.kind) + "</span></div>" +
        '<div class="dim">' + sub + "</div>" +
        (showTaskTarget ? '<div class="task-target-tag">任务目标 · ' + esc(taskTarget.resourceId ? resName(taskTarget.resourceId) : taskTarget.step.label) + '</div>' : "") +
        (function () {
          const wk = bodyWorkers(node.id, b.id);
          const S = Engine.Sites;
          const site = (S && b.kind === "planet") ? S.byBody(state, b.id) : null;
          const workerLine = bodyWorkerLine(wk, b, node);
          if (!site) return workerLine;
          // ★ 2026-11-27 S6：装置卡补维护费状态（1 代到期停产、手动续期）
          const act = S.isActive ? S.isActive(state, b.id) : true;
          const cost = S.renewCostOf ? S.renewCostOf(state, b.id) : 0;
          const arOn = !!(site.autoRenew && site.autoRenew.enabled);
          const siteResKey = S.resKeyOf ? S.resKeyOf(state, b.id) : null;
          // ★ 2026-12-22 秒级字段占位：缓冲量与维护剩余每秒都在变，写进 HTML 会让
          //   renderView 的整页比对每秒都不相等 → $view.innerHTML 整块重建 →
          //   「选择星系」的原生 <select> 节点被销毁 → 安卓 Chrome 的下拉弹层当场关闭（用户反馈「一闪而过」）。
          //   改为静态占位，数值由 refreshSystemLive() 走 4Hz 局部回填。
          let line = '<div class="dim">💠 采集装置 Lv' + site.level
            + (siteResKey ? " · " + resIcon(siteResKey) + " " + esc(resName(siteResKey)) : "")
            + ' · <span data-live="sitebuf:' + esc(b.id) + '"></span>'
            + (act ? ' · <span data-live="siterem:' + esc(b.id) + '"></span>' : ' · <b class="bad">⚠ 已停产</b>')
            + "</div>";
          if (!act) {
            line += '<div class="row"><button class="sm" data-act="site_renew:' + b.id + '">续费 · '
              + fmt(cost) + "⛁</button></div>";
          }
          line += '<div class="dim">自动续费：' + (arOn ? "已开启" : "已关闭")
            + ' · 开关与储备金在科技 → 研究协议</div>';
          if (site.lastRenewFail) line += '<div class="dim bad">上次自动续费失败：' + esc(site.lastRenewFail) + "</div>";
          return line + workerLine;
        })() +
        "<div class='row'>" + actHtml + "</div></div>";
    }
    html += "</div>";
    return html;
  }
  function colOf2(k) { return kindColor(k); }

  // 敌情锚点：星系图内、但刻意不上轨。
  // 不上轨的理由不是偷懒——往 makeBodies 里插天体要改动其内部 rand() 消耗序列，
  // 少/多一次消耗就会让其后的行星与空间站整体错位、整张固定星图重排
  // （见 data/starmap.js 里 makeDerelict 的 void rand() 注释）。
  // 所以这里只做「四角择最空」，纯读 bodies，不写、不随机，反复渲染结果恒定。
  // ⚠️ 2026-12-12：选角逻辑抽成 raidAnchorGeom() 单出口——标签避让要提前把这块占位，
  //    否则名字可能被挪进锚点所在的角，踩「锚点不压任何天体标签」那条断言。
  function raidAnchorGeom(node, bodies) {
    const raid = (Data.Raids && Data.Raids.raidAt) ? Data.Raids.raidAt(state.starMap, node.id) : null;
    if (!raid) return null;
    const engaged = state.members.some(m => !m.destroyed && m.assignment && m.assignment.type === "combat" && m.assignment.nodeId === node.id);
    let nameW = 0;
    for (const ch of raid.name) nameW += (ch.charCodeAt(0) > 0x2000 ? 10.5 : 7);
    const w = Math.round(Math.max(110, nameW + 54)), h = 34, pad = 10;
    // 每个天体的占用框：本体 + 下方名字 + 上方在岗徽章，垂直方向各留一行。
    // 把它当外接矩形（而不是圆）是保守估计——宁可离远点，也别压在标签上。
    const boxes = [];
    for (const b of bodies) {
      if (!(b.orbit > 0)) continue;
      const rad = b.ang * Math.PI / 180;
      boxes.push({
        x: 200 + b.orbit * Math.cos(rad),
        y: 200 + b.orbit * Math.sin(rad),
        w: Math.max(b.size * 2, 80),               // 名字最长按 8 字估
        h: b.size * 2 + 26,
      });
    }
    const cands = [];
    for (const cx of [w / 2 + pad, 400 - w / 2 - pad]) {
      for (const cy of [h / 2 + pad, 400 - h / 2 - pad]) cands.push({ cx: cx, cy: cy });
    }
    let best = null;
    for (const c of cands) {
      let gap = 1e9;
      for (const bx of boxes) {
        const dx = Math.max(0, Math.abs(c.cx - bx.x) - (bx.w + w) / 2);
        const dy = Math.max(0, Math.abs(c.cy - bx.y) - (bx.h + h) / 2);
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < gap) gap = d;
      }
      if (!best || gap > best.gap) best = { cx: c.cx, cy: c.cy, gap: gap };
    }
    // textEnd：据点名可能比底板长（名字按估算量宽），标签避让要按「实际画到哪」占位
    return { raid: raid, engaged: engaged, w: w, h: h, cx: best.cx, cy: best.cy, textEnd: best.cx - w / 2 + 38 + nameW };
  }
  function raidAnchorSvg(node, bodies) {
    const g = raidAnchorGeom(node, bodies);
    if (!g) return "";
    const raid = g.raid, w = g.w, h = g.h;
    const cx = g.cx.toFixed(1), cy = g.cy.toFixed(1);
    const markerState = g.engaged ? " engaged" : "";
    const iconX = -w / 2 + 18;
    const textX = -w / 2 + 38;
    let s = '<g class="sys-raid click' + markerState + '" data-faction="' + esc(raid.faction) + '" data-act="raidOpen:' + node.id + '" transform="translate(' + cx + "," + cy + ')">';
    s += '<rect class="sys-raid-frame" x="' + (-w / 2) + '" y="' + (-h / 2) + '" width="' + w + '" height="' + h + '" rx="4"/>';
    s += raidSiteIconSvg(raid, iconX - 14, -14, 28);
    s += '<text class="sys-raid-label" x="' + textX + '" y="4">' + esc(raid.name) + '</text>';
    s += "</g>";
    return s;
  }

  // 精灵图每系 3×4 格，NAME_POOL 顺序与生成图集单元格一一对应。
  function raidSiteSpriteInfo(raid) {
    const faction = (raid && (raid.faction === "angel" || raid.faction === "blood" || raid.faction === "sansha")) ? raid.faction : "sansha";
    const pool = Data.Raids && Data.Raids.NAME_POOL && Data.Raids.NAME_POOL[faction];
    let index = pool ? pool.indexOf(raid && raid.word) : 0;
    if (index < 0) index = 0;
    const col = index % 3, row = Math.floor(index / 3);
    return {
      faction: faction,
      src: "assets/raid-icons/raid-sites-" + faction + ".png",
      position: (col * 50) + "% " + (row * (100 / 3)).toFixed(3) + "%",
      viewBox: (col * 362) + " " + (row * 362) + " 362 362",
    };
  }

  function raidSiteIconHtml(raid, extraClass) {
    const sprite = raidSiteSpriteInfo(raid);
    return '<span class="raid-site-icon' + (extraClass ? " " + extraClass : "") + '" data-faction="' + sprite.faction
      + '" style="background-position:' + sprite.position + '" aria-hidden="true"></span>';
  }

  function raidSiteIconSvg(raid, x, y, size) {
    const sprite = raidSiteSpriteInfo(raid);
    // 2026-12-12：原来是嵌套 <svg viewBox="单元格"><image 1086×1448></svg>。
    // 视觉没问题（内层 viewport 会裁），但**包围盒会按未裁的整张雪碧图算**：
    // 一枚 28×28 的图标把 .sys-raid 组的 bbox 撑成 110×115，
    // 于是「据点锚点不压标签/天体」那类按 bbox 判定的断言会对着一大片看不见的区域误报，
    // 标签避让也没法正确避开它。改成 pattern 铺满一块 rect：像素一致，bbox 精确等于图标。
    const parts = String(sprite.viewBox).split(" ");
    const ox = -parseFloat(parts[0] || 0), oy = -parseFloat(parts[1] || 0);
    const pid = "raid-art-" + sprite.faction + "-" + Math.round(ox) + "-" + Math.round(oy);
    return '<defs><pattern id="' + pid + '" x="' + x + '" y="' + y + '" width="' + size + '" height="' + size +
      '" patternUnits="userSpaceOnUse" viewBox="0 0 362 362" preserveAspectRatio="xMidYMid slice">' +
      '<image href="' + sprite.src + '" x="' + ox + '" y="' + oy + '" width="1086" height="1448" preserveAspectRatio="none"/></pattern></defs>'
      + '<rect class="sys-raid-art" x="' + x + '" y="' + y + '" width="' + size + '" height="' + size + '" fill="url(#' + pid + ')"/>';
  }

  // ============================================================================
  // 战斗观测重构（2026-12-06）：默认只渲染一行入口按钮，点开才生成 1 代式战场 DOM。
  // 关闭 = 销毁 DOM；日志弹窗的技能经验直接读 settle 写入的 state.battles[node].skillXp。
  // ============================================================================
  const BO_SKILL_ICON = { combatLaser: "🔫", combatTurret: "🔫", missile: "🚀", droneControl: "🛸", defense: "🛡", capacitor: "⚡", piloting: "🧭" };
  let boNodeId = null;          // 当前打开的战场节点（null = 未打开）
  let boLogOpen = false;

  function boContainer(id, cls) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement("div");
      el.id = id; el.className = cls;
      document.body.appendChild(el);
      el.addEventListener("click", function (e) { if (e.target === el) { if (id === "bo-logbd") closeBattleLog(); else closeBattleObserve(); } });
    }
    return el;
  }

  // 收起态入口：没有实时战报也没有上一场快照 → 整块不渲染（与旧面板同样安静）。
  function battleObserveEntry(node) {
    const fighters = state.members.filter(function (m) {
      return !m.destroyed && m.assignment && m.assignment.type === "combat" && m.assignment.nodeId === node.id;
    });
    const live = (state.battles && state.battles[node.id]) || null;
    const past = (state.lastBattles && state.lastBattles[node.id]) || null;
    const active = fighters.length > 0 || !!live;
    if (!active && !past) return "";
    return '<div class="bo-wrap"><button class="bo-entry" data-act="battle:open:' + esc(node.id) + '">'
      + '<span class="bo-ico">⚔</span><span class="bo-name">战斗观测 · ' + esc(node.name) + '</span>'
      + '<span class="bo-live' + (active ? '' : ' ended') + '">' + (active ? '战斗中' : '已结束') + '</span>'
      + '<span class="bo-caret">▸</span></button>'
      + '<div class="bo-note">点开查看战场与战斗日志。战场默认不绘制，关闭即销毁。</div></div>';
  }

  // 战场/日志共用的一份数据快照（读真实 state，不造字段）
  function boData(nodeId) {
    const node = state.starMap.nodes.filter(function (n) { return n.id === nodeId; })[0] || null;
    // ★ 2026-12-25：死亡空间观测适配。引擎把逐敌数组写在 "ds@"+nodeId，
    //   编队走 Pirates.fleetForSite(site, run.wave)，层次走 dsRuns[nodeId].wave；
    //   此前全按普通据点读，导致进本后画面恒为满血静止帧、层次恒为 1（玩家反馈「实际在打但不动」）。
    const run = (state.dsRuns && state.dsRuns[nodeId]) || null;
    const dsSite = (run && Data.DeathSpace && Data.DeathSpace.byId)
      ? Data.DeathSpace.byId(run.siteId) : null;
    const live = (state.battles && state.battles[nodeId]) || null;
    const past = (state.lastBattles && state.lastBattles[nodeId]) || null;
    const bt = live || (!run && past) || {};
    const ended = !run && !live && !!past;
    const fighters = state.members.filter(function (m) {
      return !m.destroyed && m.assignment && m.assignment.type === "combat" && m.assignment.nodeId === nodeId
        && (!run || m.assignment.mode === "deathspace");
    });
    const raidR = (Data.Raids && Data.Raids.raidAt) ? Data.Raids.raidAt(state.starMap, nodeId) : null;
    const raid = Data.StarMap.pirateRaid(state.starMap, nodeId);
    const band = (dsSite && dsSite.band) || (raidR && raidR.band) || (raid && raid.band) || 1;
    const faction = (dsSite && dsSite.faction) || (raidR && raidR.faction) || (raid && raid.faction);
    const curComp = (state.combatWavePlan && state.combatWavePlan[nodeId] && state.combatWavePlan[nodeId].compId)
      || (ended && past.compId) || null;
    const fleet = (run && dsSite && Data.Pirates && Data.Pirates.fleetForSite)
      ? Data.Pirates.fleetForSite(dsSite, run.wave)
      : ((Data.Pirates && faction) ? Data.Pirates.fleetFor(band, faction, curComp) : null);
    const enKey = run ? ("ds@" + nodeId) : nodeId;
    const enArr = (state.combatEnemies && state.combatEnemies[enKey])
      || (!run && ended && Array.isArray(past.enemies) ? past.enemies : null) || null;
    const enOk = Array.isArray(enArr) && fleet && enArr.length === fleet.ships.length;
    const tUnlocked = (Engine.Combat && Engine.Combat.targetUnlockedFor)
      ? Engine.Combat.targetUnlockedFor(state, nodeId) : false;
    const curMode = (Engine.Combat && Engine.Combat.targetModeOf)
      ? Engine.Combat.targetModeOf(state, nodeId, tUnlocked) : "formation";
    const curFormation = (Engine.Combat && Engine.Combat.formationModeOf)
      ? Engine.Combat.formationModeOf(state, nodeId) : "standard";
    const snap = (fleet && Engine.Combat && Engine.Combat.fleetSnapshot)
      ? Engine.Combat.fleetSnapshot(fleet, enOk ? enArr : (bt.progress || 0), curMode) : null;
    const MAXW = (run && dsSite && Array.isArray(dsSite.waves) && dsSite.waves.length)
      ? dsSite.waves.length : ((Engine.Combat && Engine.Combat.MAX_WAVE) || 20);
    const wave = run
      ? Math.max(1, Math.min(MAXW, Math.round(run.wave || 1)))
      : Math.max(1, Math.min(MAXW, Math.round((state.combatWave && state.combatWave[nodeId]) || (ended && past.wave) || 1)));
    const stalled = (state.dsStalled && state.dsStalled.nodeId === nodeId) ? state.dsStalled : null;
    const paints={};
    for(const m of fighters)paints[m.id]=NSK.UI.TowerPaint.current(state,state.ships.find(x=>x.id===m.shipUid));
    return { node: node, bt: bt, ended: ended, fighters: fighters, paints, snap: snap, wave: wave, MAXW: MAXW,
      // ★ 12-06：撤离原因（旧快照没有该字段 ⇒ null ⇒ 面板回落到通用文案）
      endReason: (ended && past && past.endReason) || null,
      isDs: !!run, dsSite: dsSite, stalled: stalled,
      dsClears: run?.clears || 0,
      dsLayers: (run?.clears || 0) * MAXW + wave - 1,
      band: band, curComp: curComp, tUnlocked: tUnlocked, curMode: curMode,
      curFormation: curFormation, faction: faction };
  }

  function boPct(c, m) { const mm = Number(m) || 0; return mm > 0 ? Math.max(0, Math.min(100, Math.round((Number(c) || 0) / mm * 100))) : 0; }

  // ★ 2026-12-06：撤离原因文案唯一出口。settle 在撤离瞬间把原因写进上一场快照的 endReason，
  //   这里只负责翻译：hull = 结构被打穿 / ammo = 弹药耗尽 / recall = 指挥官召回 / 其它 = 旧快照。
  //   ⚠️ 原因不自己推断（例如用「结构是否为 0」猜）—— 分不清「打穿」和「召回」，且旧档成员已被清空。
  function boEndReasonText(why) {
    if (why === "hull") return "舰体结构被打穿，已撤离返港，等待船坞修复。以下是最后一战快照。";
    if (why === "ammo") return "弹药耗尽，已撤离返港（战利品保留）。以下是最后一战快照。";
    if (why === "recall") return "由指挥官召回返港。以下是最后一战快照。";
    return "本场舰船已撤离返港，以下是最后一战快照。";
  }
  function boMiniBars(e) {
    // fleetSnapshot 给的是对象 {shield,armor,structure}；兼容旧数组形状
    const hp = Array.isArray(e.hp) ? e.hp : [e.hp.shield, e.hp.armor, e.hp.structure];
    const mx0 = e.maxHp || e.max || {};
    const mx = Array.isArray(mx0) ? mx0 : [mx0.shield, mx0.armor, mx0.structure];
    return [["盾","shield"],["甲","armor"],["构","hull"]].map(function (x, i) {
      const p = boPct(hp[i], mx[i]);
      return '<div class="bo-mini" title="' + Math.round(hp[i]) + ' / ' + Math.round(mx[i]) + '"><span>' + x[0] + '</span><div class="tr"><div class="fl ' + x[1]
        + '" style="width:' + p + '%"></div></div><span class="pv">' + p + '%</span></div>';
    }).join("");
  }
  let boExpandedFitMembers = new Set();
  function boCombatPreview(d, nodeId) {
    const C = Engine.Combat;
    if (!C || !C.prepareNode) return null;
    if (d.isDs && d.dsSite && Data.Pirates && Data.Pirates.fleetForSite) {
      const fleet = Data.Pirates.fleetForSite(d.dsSite, d.wave);
      if (!fleet) return null;
      return C.prepareNode(state, nodeId, "ds_wave_" + d.wave, {
        fleet: fleet, band: d.band, faction: d.faction, noLoot: true, stateKey: "ds@" + nodeId
      });
    }
    return C.prepareNode(state, nodeId, d.curComp);
  }
  function boFitPct(value) {
    const pct = Math.round((Number(value) || 0) * 1000) / 10;
    return (pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(1)) + "%";
  }
  function boActualFitHtml(member, unit, preview) {
    if (!unit) return '<div class="bo-fit-unavailable">结构归零，当前未计入作战属性</div>';
    const dps = unit.dpsByType || {};
    const repairSuppr = Math.max(0, Math.min(1, Number(preview && preview.repairSuppr) || 0));
    const repairFactor = 1 - repairSuppr;
    const fuelMult = Math.max(0, Number(preview && preview.elite && preview.elite.fuel) || 1);
    const rawRepair = unit.repBy || {};
    const repair = {
      shield: (Number(rawRepair.shield) || 0) * repairFactor,
      armor: (Number(rawRepair.armor) || 0) * repairFactor,
      structure: (Number(rawRepair.structure) || 0) * repairFactor,
    };
    const repairFuel = unit.repFuelBy || {};
    const typeRows = [["激光", Number(dps.laser) || 0], ["导弹", Number(dps.missile) || 0], ["炮台", Number(dps.cannon) || 0], ["无人机", Number(dps.drone) || 0]]
      .filter(function (row) { return row[1] > 0; });
    const repairRows = [["护盾", Number(repair.shield) || 0], ["装甲", Number(repair.armor) || 0], ["结构", Number(repair.structure) || 0]]
      .filter(function (row) { return row[1] > 0; });
    const repairFuelRows = [["护盾维修", Number(repairFuel.shield) || 0], ["装甲维修", Number(repairFuel.armor) || 0], ["结构维修", Number(repairFuel.structure) || 0]]
      .filter(function (row) { return row[1] > 0; });
    const dpsTotal = typeRows.reduce(function (sum, row) { return sum + row[1]; }, 0);
    const repairTotal = repairRows.reduce(function (sum, row) { return sum + row[1]; }, 0);
    const fixedFuel = (Number(unit.fuelPerVolley) || 0) * fuelMult;
    const open = boExpandedFitMembers.has(String(member.id)) ? " open" : "";
    const rowsHtml = function (rows, suffix) {
      return rows.map(function (row) { return '<div class="bo-fit-row"><span>' + row[0] + '</span><b>' + fmt(row[1]) + suffix + '</b></div>'; }).join("");
    };
    return '<details class="bo-fit-stats" data-bo-fit-member="' + esc(member.id) + '"' + open + '>'
      + '<summary><b>装配后实战属性</b><span class="bo-fit-summary">输出 ' + fmt(dpsTotal) + '/秒 · 维修 ' + fmt(repairTotal) + '/秒 · 减伤 ' + boFitPct(unit.red) + ' · 燃料 ' + fmt(fixedFuel) + '/轮</span></summary>'
      + '<div class="bo-fit-grid">'
      + '<section class="bo-fit-group"><b>预计输出 · DPS</b>' + (typeRows.length ? rowsHtml(typeRows, "/秒") : '<div class="bo-fit-empty">未装备战斗武器</div>') + '</section>'
      + '<section class="bo-fit-group"><b>装配维修 · 每秒</b>' + (repairRows.length ? rowsHtml(repairRows, "/秒") : '<div class="bo-fit-empty">未装备维修模块</div>') + '</section>'
      + '<section class="bo-fit-group"><b>承伤减免</b><div class="bo-fit-row"><span>损伤控制</span><b>' + boFitPct(unit.red) + '</b></div>'
      + (unit.emergencyRepair > 0 ? '<div class="bo-fit-row"><span>结构应急维修</span><b>+' + boFitPct(unit.emergencyRepair) + '</b></div>' : '') + '</section>'
      + '<section class="bo-fit-group"><b>燃料消耗</b><div class="bo-fit-row"><span>武器 / 控制固定消耗</span><b>' + fmt(fixedFuel) + '/轮</b></div>'
      + (repairFuelRows.length ? rowsHtml(repairFuelRows.map(function (row) { return [row[0], row[1] * fuelMult]; }), "/秒·维修时") : '<div class="bo-fit-empty">无维修耗油</div>') + '</section>'
      + '</div><div class="bo-fit-note">按当前装配与战斗增益估算；输出未计入敌舰属性克制和随机浮动。维修能力会受敌方抑制、剩余血量与燃料影响。</div>'
      + '</details>';
  }
  function bindBoFitDetails(scope) {
    if (!scope) return;
    scope.querySelectorAll("details[data-bo-fit-member]").forEach(function (details) {
      if (details.__boFitBound) return;
      details.__boFitBound = true;
      details.addEventListener("toggle", function () {
        const id = String(details.getAttribute("data-bo-fit-member") || "");
        if (!id) return;
        if (details.open) boExpandedFitMembers.add(id);
        else boExpandedFitMembers.delete(id);
      });
    });
  }
  const BO_PATCH_KEYS = ["wave", "tele", "ctrl", "pFleet", "pAmmo", "eCards", "foot"];
  let boArt = null;
  // 2026-12-25：结算健康度（结算异常时留痕并提示，避免「战斗/采矿同时冻结却无提示」）
  const settleHealth = { fails: 0, lastErrAt: 0 };
  function destroyBattleArt() {
    boArt?.destroy();
    boArt = null;
  }
  function mountBattleArt(bd, d) {
    boArt = NSK.UI.BattleStage.mount(bd.querySelector("[data-bo-art]"), d);
  }

  function formationEffect(stats) {
    const pct = n => Math.round(n * 1000) / 10 + "%";
    if (stats.mode === "assault") return "全队武器伤害 +" + pct(stats.damageMult - 1);
    if (stats.mode === "bastion") return "全队受到伤害 −" + pct(stats.dmgRed);
    if (stats.mode === "volley") return "全队命中 +" + pct(stats.hitMult - 1) + " · 主动维修 +" + pct(stats.repairMult - 1);
    return "无额外加成";
  }

  function showFormationHelp(nodeId) {
    const C = Engine.Combat, active = C.formationModeOf(state, nodeId);
    const dlg = document.createElement("dialog");
    dlg.className = "bo-formation-help";
    dlg.setAttribute("aria-label", "阵型说明");
    dlg.innerHTML = '<header><b>阵型说明</b><button autofocus aria-label="关闭阵型说明">×</button></header>'
      + '<p>在科技页研究「战斗编制 II」和「阵型基础」，再研究对应阵型。每个据点只能启用一种，效果不叠加。</p>'
      + C.FORMATION_MODES.map(f => {
        const tech = f.tech && Data.Tech.byId(f.tech);
        const lv = tech ? Engine.Tech.levelOf(state, f.tech) : 0;
        const label = tech ? (lv ? " Lv." + lv : " · 未研究") : "";
        const title = '<b>' + esc(f.name + label) + (active === f.id ? " · 当前" : "") + '</b>';
        if (!tech) return '<section>' + title + '<div>默认可用，无额外加成</div></section>';
        const need = tech.requires.filter(t => t.id !== "combat_formation")
          .map(t => Data.Tech.byId(t.id).name + " Lv." + t.level).join("、");
        return '<section>' + title + '<div>每级：' + formationEffect(C.formationStatsAt(f.id, 1))
          + '</div><div>满级 Lv.' + tech.maxLevel + '：' + formationEffect(C.formationStatsAt(f.id, tech.maxLevel))
          + '</div><small>额外前置：' + esc(need) + '</small></section>';
      }).join("");
    dlg.querySelector("button").onclick = () => dlg.close();
    dlg.onclose = () => dlg.remove();
    document.body.appendChild(dlg);
    dlg.showModal();
  }

  function battleObserveParts(nodeId) {
    const d = boData(nodeId);
    const bt = d.bt, snap = d.snap, fighters = d.fighters;
    const lead = fighters[0] || null;
    const AS = window.NSK && window.NSK.Core ? window.NSK.Core.AmmoStacks : null;
    const TMODES = (Engine.Combat && Engine.Combat.TARGET_MODES) || [];
    const FMODES = (Engine.Combat && Engine.Combat.FORMATION_MODES) || [];
    const SC = (state.stats && state.stats.combat) || {};


    const wave = '<span class="bo-tag good">第 ' + d.wave + ' / ' + d.MAXW + (d.isDs ? ' 层' : ' 波') + (d.curComp === "boss" ? ' · BOSS' : '') + '</span>';
    // ★ 2026-12-24：燃料耗尽停火时明示原因（与死亡空间停火提示同口径），避免误判画面卡死
    const fuelWarn = bt.fuelStarved
      ? '<span class="bo-warn">⚠ 燃料不足，战斗已停火 · 补足燃料后自动继续</span>' : '';
    // ★ 2026-12-25：死亡空间停火（燃料 / 预计打不过）也须在观测浮层明示，不只写在据点面板
    const dsWarn = d.stalled
      ? '<span class="bo-warn">⚠ ' + (d.stalled.reason === "combat"
        ? '当前配装预计无法通关，副本暂停 · 强化后可继续或撤离'
        : '燃料不足，副本已停火 · 补足燃料后自动继续') + '</span>' : '';
    // ★ 2026-12-25：结算异常/停摆时明示，避免被误判为「双方不开火」
    const settleWarn = (settleHealth.fails > 0 || Date.now() - settleHealth.lastErrAt < 30000)
      ? '<span class="bo-warn">⚠ 近期结算异常，请留意重试提示</span>' : '';
    const tele = dsWarn + fuelWarn + settleWarn + '我方 <b>' + fmt(Math.round(bt.squadDps || 0)) + '/s</b> · 敌方 <b>'
      + (Math.round((bt.incomingDps || 0) * 10) / 10) + '/s</b> · 命中 ' + fmt(bt.hits || 0) + ' / 未中 ' + fmt(bt.misses || 0);

    // 战斗控件：索敌、阵型、打捞臂与弹药余量。
    let ctrl = '<span>索敌</span>';
    if (!d.tUnlocked) ctrl += '<span class="bo-tag">顺序索敌 · 索敌理论 I 解锁更多策略</span>';
    else for (const tm of TMODES) {
      const canTarget = Engine.Combat.targetModeUnlockedFor(state, nodeId, tm.id);
      const need = tm.level > 0 ? '索敌理论 Lv' + tm.level + ' 解锁' : (tm.desc || '');
      ctrl += '<button class="bo-tag btn"' + (canTarget ? '' : ' disabled') + ' data-act="tgt:' + esc(nodeId) + ':' + tm.id + '" title="' + esc(need) + '">'
        + (tm.id === d.curMode ? '● ' : '') + esc(tm.name) + (canTarget ? '' : ' · 锁定') + '</button>';
    }
    const formationBase = Engine.Tech && Engine.Tech.levelOf ? Engine.Tech.levelOf(state, 'combat_formation') >= 1 : false;
    ctrl += '<div class="bo-formation"><b>阵型</b><button class="bo-tag btn bo-formation-info" aria-label="阵型说明" data-act="formationHelp:' + esc(nodeId) + '">?</button>';
    if (!formationBase) ctrl += '<span class="bo-tag">标准阵型 · 研究「阵型基础」后可切换</span>';
    else for (const fm of FMODES) {
      const canUse = fm.id === 'standard' || (Engine.Tech && Engine.Tech.levelOf && Engine.Tech.levelOf(state, fm.tech) > 0);
      const tip = canUse ? (fm.desc || '') : ('研究「' + fm.name + '」后解锁');
      ctrl += '<button class="bo-tag btn"' + (canUse ? '' : ' disabled') + ' data-act="formation:' + esc(nodeId) + ':' + fm.id + '" title="' + esc(tip) + '">'
        + (fm.id === d.curFormation ? '● ' : '') + esc(fm.name) + (canUse ? '' : ' · 锁定') + '</button>';
    }
    const stats = Engine.Combat.formationStatsOf(state, nodeId);
    const selected = FMODES.find(f => f.id === stats.mode);
    ctrl += '<div class="bo-formation-effect"><b>' + esc(selected.name) + (stats.level ? ' Lv.' + stats.level : '')
      + '</b><span>' + formationEffect(stats) + '</span></div></div>';
    const SV = (Engine.Salvage && Engine.Salvage.infoOf) ? Engine.Salvage.infoOf(state, nodeId) : null;
    if (SV && SV.arm) {
      ctrl += '<span class="bo-tag">打捞臂 +' + Math.round(SV.efficiency * 100) + '%</span>'
        + '<button class="bo-tag btn" data-act="salvage:toggle">' + (SV.active ? '主动打捞 开' : '主动打捞 关') + '</button>';
    }
    const combatPreview = boCombatPreview(d, nodeId);
    const combatUnitsById = Object.create(null);
    for (const unit of ((combatPreview && combatPreview.units) || [])) combatUnitsById[String(unit.id)] = unit;
    const ammoTxt = prepAmmoText(nodeId, combatPreview);
    let pFleet = '';
    for (const m of fighters) {
      const mx = Data.Ships.maxHpOf(m, state);
      const sh = Data.Ships.shipById(m.shipId);
      const combatUnit = combatUnitsById[String(m.id)] || null;
      const pref = AS ? AS.prefOf(state, m.id) : true;
      const isLead = !!lead && m.id === lead.id;
      pFleet += '<div class="bo-fleetrow' + (isLead ? ' lead' : '') + '">'
        + '<div class="bo-fleethead">'
        + (isLead ? '<span class="bo-leadtag">领舰</span>' : '')
        + '<span class="bo-fleetname">' + esc((sh && sh.name) || m.shipId) + ' · ' + esc(m.name) + '</span>'
        + '<span class="wh-toggle' + (pref ? ' on' : '') + '" data-act="ammoPref:' + esc(m.id) + '">高级弹</span>'
        + '</div>' + boMiniBars({hp:m.hp, maxHp:mx}) + boActualFitHtml(m, combatUnit, combatPreview) + '</div>';
    }
    if (!fighters.length) pFleet += '<div class="bo-empty">' + esc(d.ended ? boEndReasonText(d.endReason) : "本场舰船已撤离返港，以下是最后一战快照。") + '</div>';

    // 2026-12-06 修：弹药行原来误用 .bo-stats（与战斗日志的 grid 同名），改独立类 .bo-ammoline；
    // 「导弹」原读不存在的 res.missile 恒为 0，改为三型合计。
    const pAmmo = '高级弹 <b>'
      + (AS ? (AS.getSelectedHasT2 && Object.keys(Engine.Combat.AMMO_TYPES).some(function (t) { return AS.getSelectedHasT2(state, Engine.Combat.AMMO_TYPES[t]); }) ? 'T2 优先' : '仅 T1') : 'T2 优先')
      + '</b> · 弹药 <b>' + fmt(ammoTotalOf(state)) + '</b>' + (ammoTxt ? ' · ' + esc(ammoTxt) : '');

    const hullName = NSK.UI.BattleStage.enemyModel(d).name;
    let eCards = '';
    if (snap) snap.ships.forEach(function (s, i) {
      const kind = s.kind === "boss" ? "BOSS" : s.kind === "elite" ? "精英" : "普通";
      eCards += '<div class="bo-card ' + esc(s.kind || "normal") + (i === snap.targetIdx ? ' target' : '') + (s.cleared ? ' down' : '') + '">'
        + '<div class="bo-chead"><span class="bo-cname" title="' + esc(s.name) + '">' + (i + 1) + ' · ' + esc(hullName || s.name) + '</span><span class="bo-ckind">' + kind + '</span></div>'
        + (hullName ? '<div class="bo-role">' + esc(s.name.replace(/^(苍穹劫团|静默集群|赤誓教团)/,'')) + '</div>' : '')
        + boMiniBars(s) + '</div>';
    });
    else eCards += '<div class="bo-empty">正在扫描海盗信号…</div>';

    const foot = (d.isDs
      ? '<span>本场通关 <b>' + fmt(d.dsClears) + '</b> 次 · 累计清理 <b>' + fmt(d.dsLayers) + '</b> 层</span>'
        + '<span>本层击坠 ' + fmt(snap ? snap.cleared : 0) + ' 艘</span>'
      : '<span>本场累计 <b>' + fmt(bt.waves || 0) + '</b> 波'
      + (snap ? ' · 本轮清场 ' + snap.cleared + ' 艘' : '') + '</span>')
      + '<span>💠 <b>+' + fmt(Math.round(bt.credits || 0)) + '</b> · 🎖 <b>+' + fmt(Math.round(bt.rep || 0)) + '</b>'
      + (bt.cargo ? ' · 🎁 货柜 ×' + fmt(bt.cargo) : '') + (bt.parts ? ' · ⚙ 组件 ×' + fmt(bt.parts) : '') + '</span>'
      + (d.isDs ? '' : '<span>生涯 最深 ' + (SC.maxWave || 0) + '/' + d.MAXW + ' · 累计 ' + fmt(SC.waves || 0)
      + ' 波 · 精英 ' + fmt(SC.eliteKills || 0) + ' · 战败 ' + fmt(SC.defeats || 0) + '</span>');

    d.lead = lead;
    return { d: d, wave: wave, tele: tele, ctrl: ctrl, pFleet: pFleet,
      pAmmo: pAmmo, eCards: eCards, foot: foot };
  }

  function battleObserveHtml(nodeId, parts) {
    parts = parts || battleObserveParts(nodeId);
    const d = parts.d;
    return '<div class="bo-modal"><div class="bo-head"><div><span class="bo-title">⚔ 战斗观测</span>'
      + '<span class="bo-sub">' + esc(d.node ? d.node.name : nodeId) + ' · ' + esc(d.snap?.factionName || Data.Factions?.factionById?.(d.faction)?.name || d.faction || "") + '</span></div>'
      + '<button class="bo-close" data-act="battle:close" title="关闭">✕</button></div><div class="bo-body">'
      + '<div class="bo-wave"><span data-bo="wave">' + parts.wave + '</span>'
      + '<button class="bo-tag btn" data-act="battle:log">📜 战斗日志</button>'
      + '<span class="bo-tele" data-bo="tele">' + parts.tele + '</span></div>'
      + '<div class="bo-ctrl" data-bo="ctrl">' + parts.ctrl + '</div>'
      + '<div data-bo-art class="bs-space" aria-label="小队交战"></div>'
      + '<div class="bs-rosters"><section><div class="bs-team">我方小队 <span data-bo="pAmmo">' + parts.pAmmo + '</span></div>'
      + '<div class="bs-grid" data-bo="pFleet">' + parts.pFleet + '</div></section>'
      + '<section><div class="bs-team">敌方编队</div><div class="bs-grid" data-bo="eCards">' + parts.eCards + '</div></section></div>'
      + '<div class="bo-foot" data-bo="foot">' + parts.foot + '</div>'
      + '</div></div>';
  }

  // 弹药余量摘要（复用现有引擎数据，纯文本）
  // 三型合计（2026-12-06）：弹药真值恒在 state.res[Combat.AMMO_OF[type]]，战斗引擎与制造产出同源。
  // ★ 禁止再写 state.res.missile —— 本作没有这个资源键（只有 ammo_laser / ammo_missile / ammo_cannon），
  //   曾经照 1 代旧键名写成 res.missile，结果面板永远显示「导弹 0」与顶部库存自相矛盾。
  function ammoTotalOf(st) {
    const C = Engine.Combat;
    if (!C || !C.AMMO_TYPES || !C.AMMO_OF) return 0;
    let n = 0;
    for (const ty of C.AMMO_TYPES) n += Math.floor(((st && st.res) || {})[C.AMMO_OF[ty]] || 0);
    return n;
  }
  function prepAmmoText(nodeId, prepared) {
    const prep = prepared || ((Engine.Combat && Engine.Combat.prepareNode) ? Engine.Combat.prepareNode(state, nodeId, null) : null);
    if (!prep || !prep.weapons || !prep.weapons.length) return "";
    const parts = [];
    for (const t of Engine.Combat.AMMO_TYPES) {
      const rate = (prep.ammoRate && prep.ammoRate[t]) || 0;
      if (rate <= 0) continue;
      const cur = state.res[Engine.Combat.AMMO_OF[t]] || 0;
      parts.push(Engine.Combat.AMMO_CN[t] + ' ' + fmt(Math.floor(cur)));
    }
    return parts.length ? '弹药 ' + parts.join(' · ') : "";
  }

  // 战斗日志：技能经验段读 state.battles[node].skillXp（settle 在发经验处显式累加，
  // 与 1 代 runLog.skillXp 同口径；含激情/词条/增强剂/精英烈度乘区，与技能面板一致）。
  function battleLogHtml(nodeId) {
    const d = boData(nodeId), bt = d.bt, SC = (state.stats && state.stats.combat) || {};
    const stat = function (k, v, cls) { return '<div class="bo-stat ' + (cls || '') + '"><div class="k">' + k + '</div><div class="v">' + v + '</div></div>'; };
    const loot = function (ic, nm, qt) { return '<div class="bo-loot"><span class="ic">' + ic + '</span><span class="nm">' + nm + '</span><span class="qt">×' + qt + '</span></div>'; };

    let html = '<div class="bo-logmodal"><div class="bo-head"><div><span class="bo-title">📜 战斗日志</span>'
      + '<span class="bo-sub">' + esc(d.node ? d.node.name : nodeId) + ' · ' + (d.ended ? '已结束' : '进行中') + '</span></div>'
      + '<button class="bo-close" data-act="battle:logclose" title="关闭">✕</button></div>';
    html += '<div class="bo-logsec"><div class="bo-sectitle">战斗统计</div><div class="bo-stats">'
      + (d.isDs
        ? stat('当前层数', d.wave + ' / ' + d.MAXW)
          + stat('本场通关', fmt(d.dsClears) + ' 次', 'gold')
          + stat('累计清理', fmt(d.dsLayers) + ' 层')
        : stat('清剿波次', fmt(bt.waves || 0), 'gold')
          + stat('本轮清场', fmt(d.snap ? d.snap.cleared : 0)))
      + stat('击坠', fmt(bt.kills || 0))
      + stat('星币 / 功勋', fmt(Math.round(bt.credits || 0)) + ' / ' + fmt(Math.round(bt.rep || 0)), 'green')
      + stat('命中 / 未中', fmt(bt.hits || 0) + ' / ' + fmt(bt.misses || 0), 'blue')
      + stat('被击败', fmt(SC.defeats || 0), SC.defeats > 0 ? 'warn' : '')
      + '</div></div>';

    // ---- 战斗技能经验（真实记账）----
    const rows = [];
    const byMember = bt.skillXp || {};
    for (const mid of Object.keys(byMember)) {
      const m = state.members.filter(function (x) { return x.id === mid; })[0] || null;
      for (const key of Object.keys(byMember[mid])) {
        const e = byMember[mid][key] || {};
        const xp = Number(e.xp) || 0;
        if (xp <= 0) continue;
        const curXp = m && m.skills ? (Number(m.skills[key]) || 0) : 0;
        const lvlNow = Engine.Settle.levelOf(curXp);
        const startLv = Number(e.startLv) || lvlNow;
        const need = (Engine.Settle.xpForLevel && Engine.Settle.xpForLevel(lvlNow)) || 100;
        const progress = need > 0 ? Math.max(0, Math.min(100, Math.floor(curXp / need * 100))) : 0;
        rows.push({ name: (m ? m.name + ' · ' : '') + (SKILL_CN[key] || key), icon: BO_SKILL_ICON[key] || "✦",
          xp: xp, lvlNow: lvlNow, startLv: startLv, progress: progress });
      }
    }
    rows.sort(function (a, b) { return b.xp - a.xp; });
    html += '<div class="bo-logsec"><div class="bo-sectitle">战斗技能经验（战斗授予）</div>';
    if (!rows.length) html += '<div class="bo-empty">本场暂无技能经验记录（战斗开始后按齐射结算）</div>';
    else for (const r of rows) {
      html += '<div class="bo-xprow"><span class="bo-xpname">' + r.icon + ' ' + esc(r.name) + '</span>'
        + '<div class="bo-xpbar"><span style="width:' + r.progress + '%"></span></div>'
        + '<span class="bo-xpval">+' + fmt(Math.round(r.xp)) + '<small>'
        + (r.lvlNow > r.startLv ? '<span class="bo-up">Lv' + r.startLv + ' → Lv' + r.lvlNow + ' ↑升级</span>' : 'Lv' + r.lvlNow)
        + '</small></span></div>';
    }
    html += '</div>';

    html += '<div class="bo-logsec"><div class="bo-sectitle">获得产物</div><div class="bo-loots">'
      + (bt.cargo ? loot('🎁', '货柜', fmt(bt.cargo)) : '')
      + (bt.parts ? loot('⚙', '舰船组件', fmt(bt.parts)) : '')
      + (bt.rep ? loot('🎖', '功勋', fmt(Math.round(bt.rep))) : '')
      + Object.entries(bt.dsDrops || {}).map(([id, n]) => loot('🧩', esc(resName(id)), fmt(n))).join('')
      + Object.entries(bt.probeDrops || {}).map(([id, n]) => loot('📡', esc(Data.ArchaeologyContent?.probeById?.(id)?.name || id), fmt(n))).join('')
      + (bt.signatureDrops ? Object.keys(bt.signatureDrops).map(function (sid) { return loot('🔩', esc(sid), fmt(bt.signatureDrops[sid])); }).join('') : '')
      + (!bt.cargo && !bt.parts && !bt.rep && !bt.dsDrops && !bt.probeDrops && !bt.signatureDrops ? '<div class="bo-empty">本场暂无产物</div>' : '')
      + '</div></div></div>';
    return html;
  }

  function openBattleObserve(nodeId) {
    boNodeId = nodeId;
    boExpandedFitMembers.clear();
    destroyBattleArt();
    const bd = boContainer("bo-backdrop", "bo-backdrop");
    const parts = battleObserveParts(nodeId);
    bd.innerHTML = battleObserveHtml(nodeId, parts);
    bd.classList.add("show");
    bindBoFitDetails(bd);
    mountBattleArt(bd, parts.d);
  }
  function closeBattleObserve() {
    if (boLogOpen) closeBattleLog();
    boNodeId = null;
    boExpandedFitMembers.clear();
    destroyBattleArt();
    const bd = document.getElementById("bo-backdrop");
    if (bd) { bd.classList.remove("show"); bd.innerHTML = ""; }   // 销毁战场 DOM
  }
  function refreshBattleObserve() {
    if (!boNodeId) return;
    const bd = document.getElementById("bo-backdrop");
    if (!bd || !bd.classList.contains("show")) return;
    // 2026-12-17 重写：不再每秒整块重写 innerHTML（会把舞台 canvas 销毁重建、滚动回顶）；
    //   改为只 patch 内容变了的 [data-bo] 子块，[data-bo-art] 常驻承载 ShipFx。
    if (!bd.querySelector("[data-bo-art]")) {                     // 弹窗 DOM 被外部清掉：整窗重挂
      destroyBattleArt();
      const p0 = battleObserveParts(boNodeId);
      bd.innerHTML = battleObserveHtml(boNodeId, p0);
      bindBoFitDetails(bd);
      mountBattleArt(bd, p0.d);
    } else {
      const parts = battleObserveParts(boNodeId);
      for (let i = 0; i < BO_PATCH_KEYS.length; i++) {
        const el = bd.querySelector('[data-bo="' + BO_PATCH_KEYS[i] + '"]');
        if (!el) continue;
        const next = parts[BO_PATCH_KEYS[i]];
        if (el.__boSig === next) continue;                        // 内容没变不碰 DOM，保住 hover/焦点
        el.__boSig = next;
        el.innerHTML = next;
      }
      bindBoFitDetails(bd);
      boArt?.update(parts.d);
    }
    if (boLogOpen) refreshBattleLog();
  }
  function openBattleLog() {
    if (!boNodeId) return;
    boLogOpen = true;
    // 日志弹窗是不透明整屏层，盖住舞台期间停掉领舰动效 rAF（关掉日志再恢复）
    boArt?.setActive(false);
    const bd = boContainer("bo-logbd", "bo-logbd");
    const html = battleLogHtml(boNodeId);
    bd.innerHTML = html;
    bd.__boLogSig = html;
    bd.classList.add("show");
  }
  function closeBattleLog() {
    boLogOpen = false;
    const bd = document.getElementById("bo-logbd");
    if (bd) { bd.classList.remove("show"); bd.innerHTML = ""; bd.__boLogSig = ""; }
    boArt?.setActive(true);
  }
  // #89（2027-01-01）：日志弹窗每秒整块重写 innerHTML 会销毁 .bo-logmodal 滚动容器 → 拉到底瞬间弹回顶部。
  // 与主战场弹窗同一口径：先比内容签名，无变化不碰 DOM；确有更新时保留 scrollTop。
  function refreshBattleLog() {
    if (!boLogOpen || !boNodeId) return;
    const bd = document.getElementById("bo-logbd");
    if (!bd) return;
    const html = battleLogHtml(boNodeId);
    if (bd.__boLogSig === html) return;
    const sc = bd.querySelector(".bo-logmodal");
    const top = sc ? sc.scrollTop : 0;
    bd.__boLogSig = html;
    bd.innerHTML = html;
    const sc2 = bd.querySelector(".bo-logmodal");
    if (sc2 && top > 0) sc2.scrollTop = top;
  }
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (boLogOpen) closeBattleLog();
    else if (boNodeId) closeBattleObserve();
  });

  // 星系海盗据点面板（战斗节点）
  // 2026-11-01 重写：原「持久小队名册 + 部署」已退役（state.squad 删除）。
  // 现在参战者唯一真相 = member.assignment；派谁去打由派遣面板一次选定（openRaidDispatch）。
  function viewRaid(node) {
    const raid = Data.Raids ? Data.Raids.raidAt(state.starMap, node.id) : null;
    if (!raid) return "";
    const pf = (Data.Factions && Data.Factions.factionById) ? Data.Factions.factionById(raid.faction) : null;
    const cap = Engine.Combat.squadCapacity(state);
    const fighting = state.members.filter(function (m) {
      return !m.destroyed && m.assignment && m.assignment.type === "combat" && m.assignment.nodeId === node.id;
    });
    let html = "<div class='panel squad-panel'>";
    html += raidKeyArtHtml(node.id, raid, fighting.length > 0);
    html += raidOverviewHtml(raid, pf ? pf.name : raid.faction, fighting.length, cap);
    // 战斗观测入口（2026-12-06）：默认只渲染一行标题按钮，战场 DOM 点开才生成
    html += battleObserveEntry(node);
    // 参战名单（就地召回某人，不影响其他人）
    html += '<div class="squad-roster">';
    if (fighting.length) {
      for (const m of fighting) {
        // 与派遣名单同一口径：输出武装 / 辅助无人机 / 无输出。
        const cl = raidRoleLabel(m);
        html += '<div class="row"><span>' + esc(m.name) + ' <span class="dim">' + cl + "</span></span>" +
          '<button class="sm ghost" data-act="raidOut:' + m.id + '">召回</button></div>';
      }
    } else html += '<div class="raid-empty">暂无己方舰船驻留。选择派遣编队后，这里会显示双方战况。</div>';
    html += "</div>";
    // 派遣 / 全部召回 / 科技提示
    html += '<div class="raid-actions">';
    html += '<button class="sm primary" data-act="raidOpen:' + node.id + '">派遣 / 调整编制</button>';
    if (fighting.length) html += '<button class="sm ghost" data-act="raidRecall:' + node.id + '">全部召回</button>';
    html += "</div>";
    if (cap < 3) {
      html += '<div class="raid-dispatch-note">编制上限 ' + cap + ' 人；在「科技」页研究「战斗编制」可提升到 3 人。</div>';
    }
    html += "</div>";
    return html;
  }

  // 天体详情 popover（含选人派遣）
  function showBody(nodeId, bodyId) {
    // ★ 2026-12-23 原生下拉保护：$pop 里的 #body-mem / #body-ore / #body-probe
    //   在动作触发的原地刷新里会被 $pop.innerHTML 整块换掉（召回/部署/采集/拆除/续费共 8 处），
    //   正在开的原生弹层会当场关闭。保护窗内跳过本次重建，等窗口结束后由下一次动作补画。
    if (selGuardActive()) return;
    const node = Data.StarMap.nodeById(state.starMap, nodeId);
    if (!node) return;
    const body = (node.bodies || []).find(b => b.id === bodyId);
    if (!body) return;
    const taskTarget = tutorialTargetForBody(activeTutorialObjective(), nodeId, body);
    const acts = bodyActs(body.kind);
    const sceneArt = {
      belt: { src: "assets/system-concepts/asteroid-belt-concept.webp", alt: "恒星周围的碎岩与矿尘带", stamp: "MINERAL FIELD" },
      derelict: { src: "assets/system-concepts/derelict-field-concept.webp", alt: "解体舰船及周边漂浮的金属残骸", stamp: "ARCHAEOLOGY SITE" },
      gas: { src: "assets/system-concepts/gas-cloud-concept.webp", alt: "青蓝色电离气云与发光丝带", stamp: "GAS SIGNATURE" },
    }[body.kind];
    // ★ 2026-12-22 移动端弹窗溢出修复：关闭按钮不能只放在内容最底部。
    //   顶部常驻 ×（sticky）保证内容被增强剂 / 派遣表单撑高时仍能一键关掉。
    let html = '<div class="pop-body"><div class="pop-top"><button class="pop-x" data-act="closePop" aria-label="关闭" title="关闭">✕</button></div>'
      + '<h3>' + esc(body.name) + ' <span class="tag">' + kindCN(body.kind) + "</span></h3>";
    if (sceneArt) html += '<div class="sys-scene-art"><img src="' + sceneArt.src + '" alt="' + sceneArt.alt + '" loading="lazy" decoding="async"><div class="sys-scene-stamp"><span>目标影像</span><b>' + sceneArt.stamp + '</b></div></div>';
    html += '<div class="dim">所属星系：' + esc(node.name) + "</div>";
    if (body.kind === "belt") html += '<div>可采矿种：' + Object.entries(body.abundance || {}).filter(([, v]) => v > 0).map(([o, v]) => {
      const shown = oreAbundanceOf(o, v);
      return '<span class="tag ' + (shown > 1 ? "good" : "") + '">' + resIcon(o) + resName(o) + " " + oreAbundanceTxt(o, v) + "</span>";
    }).join("") + "</div>";
    else if (body.kind === "moon") {
      const ores = Object.entries(body.abundance || {}).sort((x, y) => y[1] - x[1]);
      html += '<div><b>' + moonBandTxt(body.band) + "</b> · 采集区内 6 种月矿同采（按稀有度递减）</div>";
      html += '<div>可采月矿：' + ores.map(([o, v]) =>
        '<span class="tag">' + resIcon(o) + resName(o) + " " + moonAbTxt(o, v) + "</span>").join("") + "</div>";
      html += '<div class="dim">派采矿成员在此持续产出，无需设施、无采掘周期。产量随星系安等提高 —— 高安极低，深空/0.0 最丰。月矿是 Lv55 以上装备的材料。</div>';
    }
    else if (body.kind === "station") html += '<div class="dim">势力 / 工业锚点：冶炼、制造将在此接入。</div>';
    else if (body.kind === "derelict") {
      const tl = (Data.Archaeology && Data.Archaeology.tierLabel(body.band)) || "遗址";
      html += '<div><b>' + tl + "</b> · " + esc(body.name) + "</div>";
      html += '<div class="dim">残骸场考古：自选焦点决定收益与风险，成员考古等级越高成功率越高。</div>';
    }
    else if (body.kind === "planet") {
      const pt = body.planetType;
      const pk = planetProductKey(pt);
      const prod = planetProductName(pt);
      const abTxt = planetAbTxt(body.abundance);
      html += '<div>行星类型：<b>' + planetTypeName(pt) + "型</b>" + (pk ? "　产物：" + resIcon(pk) + " " + esc(prod) : "") + (abTxt ? "　丰度 <b>" + abTxt + "</b>" : "") + "</div>";
      // EVE 式采集设施（Engine.Sites）：部署 → 产缓冲 → 回星系回收 / 物流岗自动回收
      const S = Engine.Sites || null;
      const site = S ? S.byBody(state, bodyId) : null;
      if (!S) {
        html += '<div class="dim">采集设施模块未加载。</div>';
      } else if (!site) {
        const chk = S.canDeploy(state, nodeId, bodyId);
        const deployCost = S.deployCostOf(state);
        const usedSlots = Object.keys(state.sites || {}).length;
        const totalSlots = S.slots(state);
        const slotsLeft = totalSlots - usedSlots;
        html += '<div class="dim">部署「采集装置」后持续产出 ' + (pk ? resIcon(pk) + " " + esc(prod) : "产物") + '，累积到行星缓冲（上限 = 产率 × ' + S.BUFFER_HOURS + "h，溢出浪费）；舰基在本星系可全额回收，不在则由舰队泊位「星际物流」岗远程提取（按物流效率折算）。</div>";
        html += '<div class="dim">装置槽 <b>已用 ' + usedSlots + " / " + totalSlots + '</b>（剩余 ' + slotsLeft + '，随舰基核心等级扩展）</div>';
        html += '<div class="row"><button class="sm' + tutorialActionClass(taskTarget, "site_deploy") + '" data-act="site_deploy:' + nodeId + ":" + bodyId + '"' + (chk.ok ? "" : " disabled") + ">部署采集装置 · " + fmt(deployCost.credits) + "⛁ +" + fmt(deployCost.fe_alloy) + " " + resName("fe_alloy") + "</button>" +
          (chk.ok ? "" : '<span class="dim">' + esc(chk.reason) + "</span>") + "</div>";
      } else {
        const resKey = S.resKeyOf(state, bodyId);
        const rate = S.rateOf(state, bodyId);
        const cap = S.capOfSite(state, bodyId);
        const buf = site.buffer || 0;
        const atNode = state.base.nodeId === site.nodeId;
        const up = S.upgradeCostOf(state, site.level);
        const logiWorker = (Engine.Base && Engine.Base.dockDutyOf) ? Engine.Base.dockDutyOf(state, "logistics") : null;
        const Lg = Engine.Logistics;
        const compNow = Lg ? Lg.compensationOf(state) : 0;
        const effNow = Lg ? Lg.jobEfficiency(state, site.nodeId) : 1;
        html += '<div>采集装置 <b>Lv' + site.level + "</b>" + (site.level >= S.MAX_LEVEL ? "（满级）" : "") + "　产率 <b>" + rate.toFixed(2) + "</b>/s　产物：" + (resKey ? resIcon(resKey) + resName(resKey) : "—") + "</div>";
        html += '<div class="dim">行星缓冲 <b>' + fmt(Math.floor(buf)) + " / " + fmt(Math.round(cap)) + "</b>（" + Math.round(buf / Math.max(1, cap) * 100) + '%，满则溢出浪费）</div>';
        html += '<div class="dim">远程提取：' + (logiWorker ? "已在舰队泊位派驻「星际物流」· " + esc(logiWorker.name) + " · 瞬时补偿 +" + compNow + "pp" : "需先在舰队泊位派驻「星际物流」岗") + "</div>";
        const upParts = up ? Object.keys(up).map(k => fmt(up[k]) + (k === "credits" ? "⛁" : " " + resName(k))) : [];
        const upAfford = up ? Object.keys(up).every(k => (state.res[k] || 0) >= up[k]) : false;
        html += '<div class="row"><button class="sm primary' + tutorialActionClass(taskTarget, "site_collect") + '" data-act="site_collect:' + nodeId + ":" + bodyId + '"' + (atNode && buf > 0 ? "" : " disabled") + ">回收 " + (resKey ? resIcon(resKey) + " " + esc(resName(resKey)) + " ×" : "") + fmt(Math.floor(buf)) + "</button>" +
          (up ? '<button class="sm" data-act="site_upgrade:' + nodeId + ":" + bodyId + '"' + (upAfford ? "" : " disabled") + ">升级 Lv" + (site.level + 1) + " · " + upParts.join(" +") + "</button>" : "")
          + '<button class="sm danger" data-act="site_demolish:' + nodeId + ":" + bodyId + '" title="拆除装置、释放槽位；不返还任何投入，未收缓冲一并销毁">✕ 拆除</button>' + "</div>";
        if (!atNode) {
          html += '<div class="row"><button class="sm' + tutorialActionClass(taskTarget, "site_remote") + '" data-act="site_remote:' + nodeId + ":" + bodyId + '"'
            + (buf > 0 && logiWorker ? "" : " disabled") + ">远程提取 " + (resKey ? resIcon(resKey) + " " + esc(resName(resKey)) + " ×" : "") + fmt(Math.floor(buf * effNow)) + "</button></div>";
          html += '<div class="dim">舰基不在此星系：亲自回收需跃迁（100% 全额）；远程提取按物流效率折算，点按钮会先显示算式。</div>';
        }
        // ★ 2026-11-27 S6 维护费：1 代每 24h 付费，到期停产（storage 保留），手动或自动续期
        const sAct = S.isActive(state, bodyId);
        const sCost = S.renewCostOf(state, bodyId);
        const sRem = S.remainingSecOf(state, bodyId);
        const sAr = site.autoRenew || { enabled: false, minIskReserve: 0 };
        html += '<div class="dim">维护费 <b>' + fmt(sCost) + " ⛁ / 24h</b>　"
          + (sAct ? "⏳ 剩余 " + fmtLong(sRem) : '<b class="bad">⚠ 已停产</b>（缓冲保留，续期即恢复）') + "</div>";
        if (!sAct) {
          html += '<div class="row"><button class="sm primary" data-act="site_renew:' + bodyId + '"'
            + ((state.res.credits || 0) >= sCost ? "" : " disabled") + ">续费 24h · " + fmt(sCost) + "⛁</button>"
            + (site.lastRenewFail ? '<span class="dim bad">上次自动续费失败：' + esc(site.lastRenewFail) + "</span>" : "")
            + "</div>";
        }
        html += '<div class="dim">自动续费：' + (sAr.enabled ? "已开启" : "已关闭")
          + ' · 最低储备 ' + fmt(sAr.minIskReserve || 0) + '⛁ · 在科技 → 研究协议中管理</div>';
      }
    }
    // 星系采集光环提示：按当前天体对应的采矿/采气作业读取，与结算同源。
    if (body.kind === "belt" || body.kind === "gas" || body.kind === "moon") {
      const operation = body.kind === "gas" ? "gas" : "mining";
      const operationName = operation === "gas" ? "采气" : "采矿";
      const au = (Data.Ships && Data.Ships.starMiningAuraOf) ? Data.Ships.starMiningAuraOf(state, nodeId, operation) : null;
      html += (au && au.bonus > 0)
        ? '<div class="dim aura-hint">⚡ 本星系' + operationName + '光环：' + esc(au.ship.name) + " +" + (Math.round(au.bonus * 1000) / 10) + "%　" + operationName + "产出 ×" + (1 + au.bonus).toFixed(3) + "</div>"
        : '<div class="dim aura-hint">⚡ 本星系暂无' + operationName + '光环 —— 在成员页将工业指挥舰的光环切换为' + operationName + '并派驻到本星系。</div>';
    }
    // 采矿 / 采气 / 考古增强剂（2026-12-12）：槽状态全宇宙共用一份，浮层只放本天体相关的 2 槽。
    // 瓶只在对应活动在岗时才消耗（Booster.tick 按 activeCategories 判定），所以入口贴在派工旁边最合适。
    if (body.kind === "belt" || body.kind === "moon") html += boosterGroupHtml("mining");
    else if (body.kind === "gas") html += boosterGroupHtml("gas");
    else if (body.kind === "derelict") html += boosterGroupHtml("archaeology");
    if (acts.length) {
      const idle = state.members.filter(m => m.status === "idle" && !m.destroyed);      if (!idle.length) html += '<div class="dim">无空闲成员可派遣（召回或等待）。</div>';
      else {
        // 采集目标选择：belt 全矿种 / moon 六种月矿 / gas 七种气体，默认自动选最丰富。
        // 引擎（settle.js 目标矿分支）与派遣（dispatch.js oreId）本来就支持气云，这里只是补上入口。
        let oreSel = "";
        if ((body.kind === "belt" || body.kind === "moon" || body.kind === "gas") && body.abundance) {
          const isMoon = body.kind === "moon";
          const valTxt = (ore, v) => isMoon ? moonAbTxt(ore, v) : oreAbundanceTxt(ore, v);
          const ores = Object.entries(body.abundance).filter(([, v]) => v > 0).sort((x, y) =>
            oreAbundanceOf(y[0], y[1]) - oreAbundanceOf(x[0], x[1]));
          if (ores.length) {
            // ★ 2026-12-24 新手采矿任务（序号 8）：「自动」优先锁定任务所需矿种。
            //   即使引导元数据未命中，只要新手「采集 10 个铁硅原矿」未完成，也把 fe_ore 视作任务矿种，
            //   避免玩家直接点「自动（最丰富）」采了别的矿却不涨任务进度。
            const T = Engine.Tutorial;
            const miningCh = T && T.byId ? T.byId("mining") : null;
            const miningOpen = !!(T && miningCh && !(T.chapterDone && T.chapterDone(state, miningCh)));
            const requiredOre = (taskTarget && taskTarget.resourceId) || (miningOpen ? "fe_ore" : "");
            const hasRequiredOre = !!(requiredOre && ores.some(([o]) => o === requiredOre));
            const richestOre = ores[0][0];
            const requiredName = requiredOre ? resName(requiredOre) : "";
            const richestName = resName(richestOre);
            const taskNote = hasRequiredOre
              ? "新手任务要求：" + requiredName + "。" + (richestOre !== requiredOre
                ? "「自动」已优先锁定任务矿种" + requiredName + "（高丰度矿种为" + richestName + "）；也可手动改选其它矿种。"
                : "「自动」与任务矿种一致，可直接派遣。")
              : requiredOre ? "当前天体没有任务要求的" + requiredName + "；请选择任务目标所在的小行星带。" : "";
            oreSel = '<div class="ore-picker' + (hasRequiredOre ? " task-ore-picker" : "") + '">'
              + '<label class="dim" for="body-ore">采集矿种</label>'
              + '<select id="body-ore" class="mbr-sel"' + (hasRequiredOre ? ' aria-describedby="body-task-ore-note"' : "") + '>'
              + '<option value=""' + (hasRequiredOre ? "" : " selected") + '>'
              + (hasRequiredOre
                ? "自动（优先任务矿种 " + resIconTxt(requiredOre) + requiredName + "）"
                : "自动（最丰富 " + resIconTxt(richestOre) + richestName + "）")
              + "</option>"
              + ores.map(([o, v]) => '<option value="' + o + '"' + (hasRequiredOre && o === requiredOre ? " selected" : "") + '>'
                + (hasRequiredOre && o === requiredOre ? "任务目标 · " : "") + resIconTxt(o) + resName(o) + " " + valTxt(o, v) + "</option>").join("")
              + "</select>"
              + (taskNote ? '<div id="body-task-ore-note" class="task-ore-note" role="status" aria-live="polite" data-required-ore="' + esc(requiredOre) + '" data-required-name="' + esc(requiredName) + '" data-recommended-name="' + esc(richestName) + '">' + esc(taskNote) + "</div>" : "")
              + "</div>";
          }
        }
        // 标签按天体显示对应技能 + 专精星数：残骸场全是考古等级，气云全是采气等级。
        const memSkill = bodySkillKey(body);
        html += '<div class="row"><select id="body-mem" class="mbr-sel">' + idle.map(m =>
          '<option value="' + m.id + '">' + esc(m.name) + " · " + SKILL_CN[memSkill] + " L"
          + Engine.Settle.levelOf(m.skills[memSkill]) + passionStar(m, memSkill)
          + " · " + (m.pendingHull ? "未绑船" : esc(memberShipDispName(m) || "未知舰船"))
          + "</option>").join("") + "</select></div>";
        if (["belt","moon","gas","derelict"].includes(body.kind)) {
          const job = body.kind === "derelict" ? "考古" : body.kind === "gas" ? "采气" : "采矿";
          html += '<div id="gather-hint" class="warn" role="status" data-job="' + job + '">' + esc(gatheringHullHint(idle[0],job)) + '</div>';
        }
        html += oreSel;
        // ★ 2026-12-25：采矿/采气/月矿派遣面板补「星际物流减成」提示，
        //   与 settle.js:1446 的 effLogi = Logistics.jobEfficiency(state, a.nodeId) 同口径。
        const LgNow = Engine.Logistics;
        if (LgNow && ["belt", "moon", "gas"].includes(body.kind)) {
          const effLogi = LgNow.jobEfficiency(state, nodeId);
          const hopsLogi = LgNow.hopsTo(state, nodeId);
          const penLogi = LgNow.hopPenaltyOf(state);
          const compLogi = LgNow.compensationOf(state);
          html += '<div class="dim logi-eff-note"' + (effLogi < 1 ? ' data-logi-penalty="1"' : '') + '>'
            + (effLogi < 1
              ? "⚠ 星际物流减成：距母舰 " + hopsLogi + " 跳（每跳 −" + Math.round(penLogi * 100) + "%）"
                + (compLogi > 0 ? "，物流岗补偿 +" + compLogi + "pp" : "")
                + "，采集产出 ×" + Math.round(effLogi * 100) + "%"
              : "星际物流效率 100% · 采集产出无远程减成")
            + "</div>";
        }
        if (body.kind === "derelict") {
          // 残骸场：玩家自选考古焦点（3 类），按钮上显示所选成员的成功率预览
          const firstM = idle[0];
          const Arch = (Engine && Engine.Archaeology) ? Engine.Archaeology : null;
          const order = (Data.Archaeology && Data.Archaeology.PROFILE_ORDER) || ["salvage"];
          html += '<div class="dim">选择考古焦点（收益 / 风险各异）：</div>';
          html += '<div class="row" style="flex-wrap:wrap;gap:4px">';
          for (const pid of order) {
            const pf = Data.Archaeology.profileById(pid);
            // ⚠️ 引擎导出的是 successChance(member, body, focusId)；旧代码写成 successRate(pf, member)，
            // 名字和参数顺序都不对 → 抛 TypeError → 整个 popover 组装中断、$pop 不 show，
            // 表现就是「点残骸没反应」（2026-11-01 修）。
            const rate = (Arch && firstM) ? Math.round(100 * Arch.successChance(firstM, body, pid, null, state)) : 0;
            const riskTag = pf.risk === 1 ? "低风险" : pf.risk === 2 ? "中风险" : "高风险";
            // 百分比单独包一层 .focus-rate：换成员时由 refreshBodyRates() 只改这一段文本，
            // 不重渲染整个浮层（重渲染会关掉下拉、丢失滚动位置）。
            html += '<button class="sm focus-btn" data-act="assignBody:' + nodeId + ":" + bodyId + ':explore" data-focus="' + pid + '" title="' + esc(pf.desc) + '">' + pf.name + (firstM ? ' <b class="focus-rate">· ' + rate + "%</b>" : "") + ' <span class="risk ' + (pf.risk === 3 ? "bad" : pf.risk === 2 ? "warn" : "good") + '">' + riskTag + "</span></button>";
          }
          html += "</div>";
          if (firstM) html += '<div class="dim" id="body-rate-note">成功率按「' + esc(firstM.name) + '」的考古等级估算，换成员会变。</div>';
        } else {
          html += '<div class="row">' + acts.map(a =>
            '<button class="sm' + (taskTarget && taskTarget.tracked ? " task-next-action quest-step-target" : "") + '" data-act="assignBody:' + nodeId + ":" + bodyId + ":" + a.type + '"' + (taskTarget && taskTarget.resourceId ? ' aria-describedby="body-task-ore-note"' : "") + '>' + a.label + "</button>").join(" ") + "</div>";
        }
      }
    }
    // ★ 探针手动选择 + 扫描读数：残骸场浮层常驻（即使无空闲成员可派遣也能查看/改探针）。
    //   9 种全列，缺货禁用；空选项 = 自动（引擎按扫描加成挑最强可用）。
    if (body.kind === "derelict") {
      const AC = Data.ArchaeologyContent;
      const archA = (Engine.Archaeology && Engine.Archaeology.ensureArch) ? Engine.Archaeology.ensureArch(state) : null;
      const curProbe = (archA && archA.selectedProbe) || "";
      const autoProbe = (Engine.Archaeology && Engine.Archaeology.selectedProbeOf) ? Engine.Archaeology.selectedProbeOf(state) : null;
      html += '<div class="row"><label class="dim" for="body-probe">探针：</label>'
        + '<select id="body-probe" class="mbr-sel" style="flex:1">'
        + '<option value=""' + (curProbe ? "" : " selected") + '>自动（当前：' + (autoProbe ? esc(autoProbe.name) : "无可用探针") + "）</option>";
      for (const p of (AC && AC.PROBES ? AC.PROBES : [])) {
        const qty = (archA && archA.probes && archA.probes[p.id]) || 0;
        html += '<option value="' + p.id + '"' + (curProbe === p.id ? " selected" : "") + (qty ? "" : " disabled")
          + ">" + esc(p.name) + (p.scanBonus ? " +" + p.scanBonus : "") + " ×" + Math.floor(qty) + "</option>";
      }
      html += "</select></div>";
      html += '<div class="dim arch-readout" id="body-arch-info"></div>';
    }
    // 在岗成员（采矿/开发/勘探都算）——直接可召回
    const wk = bodyWorkers(nodeId, bodyId);
    if (wk.length) {
      html += '<div class="dim wk-line">⛏ 在岗 ' + wk.length + " 人：" + wk.map(m => esc(m.name) + "（" + jobName(m.assignment.type, m.assignment) + "）").join("、") + "</div>";
      html += '<div class="row" style="flex-wrap:wrap;gap:4px">' + wk.map(m =>
        '<button class="sm ghost" data-act="recall:' + m.id + '">召回 ' + esc(m.name) + "</button>").join("") + "</div>";
      const archWk = wk.find(m => m.assignment && m.assignment.type === "explore"
        && m.assignment.nodeId === nodeId && m.assignment.bodyId === bodyId);
      if (archWk) html += '<div class="arch-progress-wrap"><div class="dim">解析进度 <span id="body-arch-progress">0%</span></div>'
        + '<div class="arch-progress-track"><i id="body-arch-progress-fill"></i></div></div>';
    } else {
      html += '<div class="dim">当前无人驻守此天体。</div>';
    }
    html += '<button class="sm ghost" data-act="closePop">关闭</button></div>';
    $pop.innerHTML = html;
    $pop.classList.toggle("body-detail-pop", !!sceneArt);
    // ★ 2026-12-22：高度上限 + 滚动不再只给「有场景图」的天体；月岩区 / 空间站同样需要。
    $pop.classList.add("pop-scrollable");
    $pop.dataset.nodeId = nodeId;   // 供召回后原地刷新面板
    $pop.dataset.bodyId = bodyId;
    const popWidth = sceneArt ? 440 : 280;
    $pop.style.left = Math.max(8, (window.innerWidth - popWidth) / 2) + "px";
    $pop.style.top = "72px";
    $pop.classList.add("show");
    if (body.kind === "derelict") { refreshBodyRates(); ensureArchPopTimer(); }
  }

  // 残骸场浮层的解析进度按 1s 局部刷新（只改文本/条宽，不重建浮层，避免丢下拉焦点）。
  let archPopTimer = null;
  function ensureArchPopTimer() {
    if (archPopTimer) return;
    archPopTimer = setInterval(function () {
      if (!$pop || !$pop.classList.contains("show") || !$pop.querySelector(".arch-readout")) return;
      refreshBodyRates();
    }, 1000);
  }

  // 换派遣成员 / 探针 → 就地重算焦点成功率与考古读数（不重渲染浮层，保留下拉焦点与滚动位置）。
  // 只对残骸场浮层生效：其它天体没有 .focus-btn。
  function refreshBodyRates() {
    if (!$pop || (!$pop.querySelector(".focus-btn") && !$pop.querySelector(".arch-readout"))) return;
    const sel = $pop.querySelector("#body-mem");
    const nodeId = $pop.dataset.nodeId, bodyId = $pop.dataset.bodyId;
    if (!nodeId || !bodyId) return;
    const node = Data.StarMap.nodeById(state.starMap, nodeId);
    const body = node && (node.bodies || []).find(b => b.id === bodyId);
    const Arch = Engine.Archaeology;
    if (!body || !Arch) return;
    const worker = (state.members || []).find(x => x.assignment && x.assignment.type === "explore"
      && x.assignment.nodeId === nodeId && x.assignment.bodyId === bodyId);
    const m = (sel && state.members.find(x => x.id === sel.value)) || worker;
    const probe = Arch.selectedProbeOf(state);
    const stock = Arch.ensureArch(state).probes;
    const picker = $pop.querySelector("#body-probe");
    if (picker) for (const opt of picker.options) {
      const p = opt.value && Data.ArchaeologyContent.probeById(opt.value);
      const label = p ? p.name + (p.scanBonus ? " +" + p.scanBonus : "") + " ×" + (stock[p.id] || 0)
        : "自动（当前：" + (probe ? probe.name + " ×" + Math.floor(stock[probe.id]) : "无可用探针") + "）";
      if (opt.textContent !== label) opt.textContent = label;
      opt.disabled = !!p && !stock[p.id];
    }
    if (!m) return;
    const fit = Arch.fittedBonuses(m, state);
    for (const btn of $pop.querySelectorAll(".focus-btn")) {
      btn.disabled = !!m.pendingHull;
      const pid = btn.getAttribute("data-focus");
      const rateEl = btn.querySelector(".focus-rate");
      if (rateEl) rateEl.hidden = btn.disabled;
      // ★ 第 5 参 state 必传：否则科技「信号解析」的成功率加成不进预览（旧代码漏传）
      if (rateEl && pid) rateEl.textContent = "· " + Math.round(100 * Arch.successChance(m, body, pid, fit, state)) + "%";
    }
    const note = $pop.querySelector("#body-rate-note");
    if (note) note.hidden = !!m.pendingHull;
    if (note) note.textContent = "成功率按「" + m.name + "」的考古等级估算（含科技加成），换成员会变。";
    const info = $pop.querySelector("#body-arch-info");
    if (info) {
      const S = Engine.Settle;
      const period = (S && S.archaeologyPeriod) ? S.archaeologyPeriod(state, m, nodeId, body.band) : 120;
      const fuel = (S && S.archaeologyFuelCost) ? S.archaeologyFuelCost(state, m, body.band, period) : 0;
      const pc = Arch.probeCostState(state);
      const probeTxt = pc.charged >= 0.5
        ? (probe ? esc(probe.name) + " ×1（剩余 " + Math.floor(stock[probe.id]) + "）" : '<span class="bad">缺货停摆</span>')
        : "本周期免扣";
      info.innerHTML = "扫描强度 <b>" + (Math.round(Arch.scanStrength(m, fit, state) * 10) / 10) + "</b>"
        + " · 周期 <b>" + (Math.round(period * 10) / 10) + "s</b>"
        + " · 探针 <b>" + probeTxt + "</b>"
        + " · 节省 <b>" + Math.round(pc.reduction * 100) + "%（累计 " + Math.round(pc.remainder * 100) + "%）</b>"
        + " · 燃料 <b>" + (Math.round(fuel * 100) / 100) + "/周期</b>";
    }
    const a = worker && worker.assignment;
    const pg = $pop.querySelector("#body-arch-progress");
    const pgFill = $pop.querySelector("#body-arch-progress-fill");
    if (pg && pgFill) {
      const pct = a ? Math.max(0, Math.min(100, Math.floor((a.exploreProgress || 0) * 100))) : 0;
      const pf = a && a.focus ? Data.Archaeology.profileById(a.focus) : null;
      const reason = archWaitReason(worker);
      pg.textContent = (worker ? worker.name + " · " : "") + pct + "%" + (pf ? " · " + pf.name : "")
        + (reason ? " · " + reason : "");
      pg.classList.toggle("bad", !!reason);
      pgFill.style.width = pct + "%";
    }
  }

  // 多座同类舱段各自独立排产（队列项按 unitId 归属舱段实例）：
  //   传 slotId 时只取该舱段自己那一线（unitStats 会顺手补齐旧档项的 unitId）；
  //   不传时保持旧行为，取整条队列队首（仅兼容旧调用）。
  function baseQueueState(type, recipes, slotId) {
    let q = state.base.industry[type + "Queue"] || [];
    if (slotId) {
      const P = Engine.Production;
      const u = P && P.unitStats ? P.unitStats(state, type, slotId) : null;
      q = (u && u.id) ? q.filter(it => it.unitId === u.id) : [];
    }
    const it = q[0];
    const recipe = it && recipes ? recipes.find(r => r.id === it.recipeId) : null;
    if (!it) return { count: 0, label: "待命", progress: 0, detail: "暂无排产" };
    // 精炼停摆期间进度条自动冻结：停摆秒数已由 Production.applyStallOf 剪进 it.startedAt，
    // 这里直接读 startedAt 就是「作业时钟」，不需要再额外扣。
    // 2026-12-18：分母改用「当前真实单批耗时」（Production.liveDurOf，与结算 effDur 同源），
    // 断油/欠薪/无人驻舱等运行时减速下进度条不再假满格；断油造成的时间后移已写进 startedAt。
    const P2 = Engine.Production;
    let liveDur = it.dur;
    if (P2 && P2.liveDurOf) {
      try { liveDur = P2.liveDurOf(state, type, it, gameNow(), slotId) || it.dur; } catch (e) { liveDur = it.dur; }
    }
    if (!(liveDur > 0)) liveDur = it.dur || 1;
    const p = Core.clamp((gameNow() - it.startedAt) / 1000 / liveDur, 0, 1);
    // 制造车间（equip）队列项存的是装备 id / 探针 id / 燃料配方 id，没有 Recipes 通用表，逐一查对应数据表
    let label;
    if (type === "equip") {
      const E = Data.Equipment, eq = E && E.byId ? E.byId(it.recipeId) : null;
      const AC = Data.ArchaeologyContent, pr = AC && AC.probeById ? AC.probeById(it.recipeId) : null;
      const FR = (Data.Recipes && Data.Recipes.FUEL) || [];
      const fr = FR.find(r => r.id === it.recipeId);
      // 弹药（2026-12-06 迁入制造车间）：T1 / T2 同名不同档，标签带上档位避免混淆
      const AM = (Data.Recipes && Data.Recipes.AMMO) || [];
      const am = AM.find(r => r.id === it.recipeId);
      label = am ? ((am.name || resName(am.out)) + (am.tier === "T2" ? " · T2" : " · T1"))
        : fr ? (fr.name || "燃料") : (eq ? eq.name : (pr ? pr.name : it.recipeId));
    } else if (it.outType === "study") {
      // 蓝图效率研究：队列项不存中文名（内部键全 ASCII），显示名由数据表实时派生，
      // 改名后旧档队列项自动跟随，且不会露出 "study:booster:xxx:me" 这种裸 key。
      const I = Engine.Invention;
      label = I ? I.labelFor(it.studyKey, it.studyDir) : "蓝图研究";
    } else if (it.outType === "componentRecovery") label = "拆解 · " + resName(it.out);
    else label = recipe ? resName(recipe.out) : it.recipeId;
    return { count: q.length, label: label, progress: p, detail: "批次 " + (it.done + 1) + "/" + it.repeat };
  }

  function baseInventoryStrip() {
    const ids = ["credits", "fuel", "fe_alloy", "ni_alloy", "integrated_hull", "power_core", "functional_system"];
    // 2026-12-22 闪动修复：资源读数每秒变化，写进 HTML 会让 renderView 的整页比对永不相等。
    // 改为静态占位 <b data-live="res:...">，数值由 refreshBaseLive() 走 4Hz 局部更新。
    return '<div class="base-inventory-strip">' + ids.map(k => '<span class="base-stock">' + resIcon(k) + '<b data-live="res:' + k + '"></b><em>' + esc(resName(k)) + '</em></span>').join("") + '</div>';
  }

  let editingDeck = false;
  function hullSpec(hull) {
    const deck = Data.Ships.hullCells(hull);
    return '<div class="panel hull-spec"><div class="row"><b>'+hull.tier+' · '+esc(hull.name)+'</b><span class="tag">'+(deck.length-1)+' 可用格 · 含 '+deck.filter(c=>c.special).length+' 特殊格</span>'
      + (!state.base.ownedHullBlueprints.includes(hull.id)?'<button class="sm" data-act="hullShop:'+hull.id+'">前往势力商店</button>':'')
      + '</div><div>'+esc(hull.tagline)+'</div><div class="row">'+[...new Set(deck.filter(c=>c.special).map(c=>c.special.id))].map(id=>{
        const cells=deck.filter(c=>c.special?.id===id),sp=cells[0].special;
        return '<span style="color:'+sp.color+'">✦ '+sp.name+' ×'+cells.length+' · '+sp.effect+'</span>';
      }).join("")+'</div></div>';
  }

  function openShipyard() {
    const dialog = document.createElement("dialog");
    dialog.className = "page-help shipyard-picker";
    dialog.setAttribute("aria-label", "切换母舰");
    dialog.innerHTML = '<header><h2>切换母舰</h2><button aria-label="关闭" autofocus>✕</button></header>'
      + baseHullSelector() + '<section class="shipyard-detail"></section>';
    const detail = dialog.querySelector(".shipyard-detail");
    function select(hull) {
      for (const card of dialog.querySelectorAll(".base-hull-card")) {
        const selected = card.dataset.act === "baseHullView:" + hull.id;
        card.classList.toggle("viewing", selected);
        card.setAttribute("aria-pressed", String(selected));
      }
      const cells = Data.Ships.hullCells(hull);
      const grid = cells.map(c => '<i style="grid-area:' + (c.y+1) + '/' + (c.x+1) + ';color:' + (c.special?.color || hull.accent) + '">' + (c.core ? '◆' : c.special ? '✦' : '') + '</i>').join("");
      const current = hull.id === state.base.hullId;
      const wait = Math.ceil((state.base.switchReadyAt-gameNow())/1000);
      detail.innerHTML = '<div class="shipyard-grid" style="grid-template-columns:repeat(' + hull.grid[0].length + ',1fr);grid-template-rows:repeat(' + hull.grid.length + ',1fr)" aria-label="船体格位预览">' + grid + '</div><div>'
        + hullSpec(hull) + (wait > 0 ? '<p>迁移冷却剩余 ' + fmtSpan(wait) + '</p>' : '')
        + '<button class="sm primary" data-act="baseHullView:' + hull.id + '">' + (current ? '返回当前母舰' : '查看完整布局') + '</button></div>';
    }
    select(viewHull());
    dialog.onclick = e => {
      e.stopPropagation();
      const btn = e.target.closest("button");
      if (!btn && e.target !== dialog) return;
      if (btn?.classList.contains("base-hull-card")) return select(Data.Ships.baseHullById(btn.dataset.act.split(":")[1]));
      dialog.close();
      if (btn?.dataset.act) onAction(btn.dataset.act, e);
    };
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector(".viewing")?.scrollIntoView({block:"nearest",inline:"nearest"});
  }

  function baseHullSelector() {
    let html = '<section class="base-hull-selector"><div class="base-hull-selector-head"><div><b>母舰船坞</b><small>选择船体后查看完整布局，点击核心迁移 · 冷却 30 分钟</small></div><span class="tag">已拥有 ' + state.base.ownedHullBlueprints.length + ' / ' + Data.Ships.BASE_HULLS.length + '</span></div><div class="base-hull-cards">';
    for (const hull of Data.Ships.BASE_HULLS) {
      const faction = Data.Factions.factionById(hull.factionId) || { name: "未知势力", color: "#7893aa" };
      const status = Engine.Base.hullStatus(state, hull);
      const current = state.base.hullId === hull.id;
      const isViewing = baseViewHullId === hull.id;
      // 已拥有的船体：点卡只是「查看布局」(baseHullView)，纯视角、不卸舱段、不改基地状态；
      // 真正「转移核心 / 换船」是在预览船体上的点核心舱段（baseHullPick），需二次确认。未拥有的仍走购买流程。
      const action = "baseHullView:" + hull.id;
      const cost = Object.entries(Engine.Base.hullPrice(state,hull)).map(([k, v]) => resIcon(k) + " " + fmt(v)).join(" ");

      const _relName = (v) => Data.Reputation ? Data.Reputation.tierName(v) : String(Math.round(v));
      const rel = hull.relationReq;
      html += '<button class="base-hull-card' + (current ? " current" : "") + (isViewing ? " viewing" : "") + '" style="--hull-accent:' + esc(hull.accent) + '" data-act="' + action + '">'
        + '<span class="base-hull-card-faction" style="color:' + esc(faction.color) + '">' + esc(faction.name) + '</span>'
        + '<b>' + esc(hull.name) + '</b><small>' + hull.tier + " · " + (Data.Ships.hullCells(hull).length-1) + " 格" + '</small>'
        + '<em>' + (current ? "核心已搭载" : status.owned ? (status.coreReady ? "已拥有" : status.label) : "未拥有") + '</em>'
        + (!status.owned ? '<small class="base-hull-cost">声望「' + esc(_relName(rel)) + '」' + (cost ? " · " + cost : " · 免费") + ' · 核心 Lv.' + (hull.bodyLevelReq + 1) + '</small>' : "")
        + '</button>';
    }
    return html + '</div></section>';
  }

  function baseConnectionsSvg(hull, allInactive) {
    const slots = hull ? Data.Ships.hullCells(hull) : Engine.Base.stateSlots(state);
    const lines = [];
    for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i], b = slots[j];
      if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) !== 1) continue;
      const active = !allInactive && (a.core || Engine.Base.moduleAt(state, a.id)) && (b.core || Engine.Base.moduleAt(state, b.id));
      const x1 = Math.round((a.x + 0.5) * 1000 / 7), y1 = Math.round((a.y + 0.5) * 1000 / 7);
      const x2 = Math.round((b.x + 0.5) * 1000 / 7), y2 = Math.round((b.y + 0.5) * 1000 / 7);
      lines.push('<line class="' + (active ? "active" : "") + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>');
    }
    // 成套组合连线：激活组合的三个格位用高亮色连接（开罗式「成套点亮」）。
    if (!allInactive) {
      for (const a of Engine.Base.activeCombos(state)) {
        const pts = a.cells.map(cid => {
          const cell = Engine.Base.slotById(state, cid);
          return cell ? [Math.round((cell.x + 0.5) * 1000 / 7), Math.round((cell.y + 0.5) * 1000 / 7)] : null;
        }).filter(Boolean);
        for (let p = 0; p < pts.length; p++) for (let q = p + 1; q < pts.length; q++) {
          lines.push('<line class="combo-line" x1="' + pts[p][0] + '" y1="' + pts[p][1] + '" x2="' + pts[q][0] + '" y2="' + pts[q][1] + '"/>');
        }
      }
    }
    return '<svg class="base-connections" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">' + lines.join("") + '</svg>';
  }

  // 舱段布局编辑提示条（2026-11-22 开罗化自由摆放）
  function baseDragHint() {
    const custom = Engine.Base.hasCustomLayout(state);
    return '<div class="base-drag-hint">'
      + '<span class="bdh-grip" aria-hidden="true">⠿</span><b>舱段可在空位自由摆放</b>'
      + '<span class="dim">拖到空格=移动，特化格（✦）匹配舱段后生效；「成套组合」按实时摆位点亮。</span>'
      + (custom ? '<button class="sm ghost" data-act="baseSlotReset">恢复初始摆位</button>' : '')
      + '</div>';
  }

  // 舱段库（2026-11-03 用户决策）：舰船图右侧常驻一列，列出**未装配**的舱段。
  //   ① 位置：图内右侧 196px（窄屏 ≤760 变底部横条，见 main.css）
  //   ② 内容：只放未装配的 —— 已装的在船上，重复列会让两边都变长
  //   ③ 拖到已占用舱位 = 直接交换（走 Base.replaceModule，不再要求先拆）
  //   ④ 舱位详情弹窗里的「模块库」列表退役，改一行指引（避免两套入口状态不同步）
  function baseStockModules() {
    const mods = (state.base.modules && state.base.modules.owned) || [];
    const used = new Set(((state.base.modules && state.base.modules.installed) || []).map(x => x.moduleId));
    return mods.filter(m => !used.has(m.id));
  }
  function baseStockPanel() {
    const list = baseStockModules();
    const body = list.length
      ? list.map(m => {
          const d = Data.Ships.moduleSpecOf(m) || {};
          const sel = baseStockPick === m.id ? " sel" : "";
          // 计数按配方键（2 级舱段的 type 仍是 1 级类型，按 type 数会把整族一起算进来）
          const cnt = (state.base.modules.owned || []).filter(x => Data.Ships.moduleKeyOf(x) === Data.Ships.moduleKeyOf(m)).length;
          return '<button class="bs-item' + sel + '" data-act="stockPick:' + esc(m.id) + '" data-module="' + esc(m.id) + '" data-type="' + esc(m.type) + '">'
            + '<span class="bs-ic" style="color:' + esc(d.color || "#79a9ff") + '">' + (d.icon || "▣") + '</span>'
            + '<span class="bs-tx"><b>' + esc(d.name || m.type) + '</b><small>⚡' + (d.energy || 0) + ' · 同类×' + cnt + '</small></span>'
            + '</button>';
        }).join("")
      : '<div class="bs-empty">所有舱段都已装配。<span class="bs-e2">拆下或建造新舱段会回到这里。</span></div>';
    return '<aside class="mod-stock' + (baseStockPick ? " picking" : "") + (list.length ? "" : " is-empty")
      + (baseStockExpanded && list.length ? " expanded" : "") + '" id="mod-stock">'
      + '<div class="bs-head"><b>舱段库</b><small>待装配 ' + list.length + '</small>'
      // 2026-12-12：手机横条塞不下「新建舱段请到 总装船坞 → 舱段」那两行字，
      // 改成一个小按钮直达（桌面仍用下方 bs-build-hint 文案，按钮在 &gt;760 隐藏）。
      + '<button class="bs-new" data-act="stockNew" title="到总装船坞新建舱段">＋新建</button>'
      // 2026-12-25（编号 35）：默认一排横滑，点此展开三列网格显示全部；仅手机端显示。
      + (list.length ? '<button class="bs-all" data-act="stockExpand" title="展开显示全部待装配舱段 / 收起为一排">'
        + (baseStockExpanded ? '收起 ▴' : '显示全部 ▾') + '</button>' : '')
      + '</div>'
      + '<div class="bs-list">' + body + '</div>'
      + '<div class="bs-foot">拖到甲板<b>空位</b>=装配<br>拖到已占格 = <em>替换</em><br>拖回此处 = 拆下</div>'
      + '<div class="bs-build-hint">新建 1 级与 2 级舱段请到 <b>总装船坞 → 舱段</b> 排队制造（与造船共用船坞槽位）；'
      + '<br>2 级舱段蓝图先在<b>势力商店</b>买断。</div>'
      + '</aside>';
  }

  // 把库里的模块落到某个舱位。空舱位 = 装配；已占用 = 直接交换（原舱段退回库）。
  // 门禁全在引擎里（类型 / 电网 / 唯一核心），这里只负责把 err 变成 toast。
  function applyStockToSlot(moduleId, slotId) {
    const slot = Engine.Base.slotById(state, slotId);
    if (!slot || slot.core) { toast("唯一核心不可改装"); return false; }
    const m = state.base.modules.owned.find(x => x.id === moduleId);
    if (!m) { toast("模块不在库存中"); return false; }
    const d = Data.Ships.moduleSpecOf(m) || {};
    const occupied = !!Engine.Base.moduleAt(state, slotId);
    const r = occupied
      ? Engine.Base.replaceModule(state, slotId, moduleId)
      : Engine.Base.installModule(state, slotId, moduleId);
    if (!r.ok) { toast(r.err || "装配失败"); return false; }
    baseFocus = slotId;
    if (occupied) {
      const oldName = (r.replaced && (Data.Ships.moduleSpecOf(r.replaced) || {}).name) || "原舱段";
      toast("已换上「" + (d.name || m.type) + "」·「" + oldName + "」退回舱段库");
    } else toast("已装配「" + (d.name || m.type) + "」");
    if (Persistence) Persistence.save(state); else Core.save(state);
    renderView();
    refreshOpenModuleModal();
    return true;
  }

  // 2026-12-22 闪动修复：舱段状态里的秒级字段（队列百分比 / 进度条宽度）单独算，
  // 供 baseModule（产出静态占位）与 refreshBaseLive（4Hz 局部填值）共用，避免两处算法漂移。
  function baseModuleLiveOf(slot, forceEmpty) {
    const inst = forceEmpty ? null : Engine.Base.moduleAt(state, slot.id);
    const t = inst ? inst.type : null;
    const stockShips = (state.ships || []).filter(s => !s.memberId && s.status !== "lost").length;
    const plan = Data.Ships.bodyLevelPlan(state.base.bodyLevel);
    let label = inst ? "在线" : "待装配";
    let progress = null;
    const idle = {smelt:"精炼待命", manufacture:"总装待命", invent:"研发待命", equip:"制造待命"};
    if (inst && idle[t]) {
      const recipes = {smelt:Data.Recipes.SMELT, manufacture:Data.Recipes.COMPONENT, invent:Data.Recipes.INVENT};
      const q = baseQueueState(t, recipes[t], slot.id);
      label = t === "invent" && plan.invent <= 0 ? "核心 Lv.2 解锁" : q.count ? q.label : idle[t];
      if (q.count) progress = q.progress;
    }
    let mobileProgress = progress;
    if (t === "booster" || t === "manufacture") {
      const unit = Engine.Production.unitStats(state, t, slot.id);
      const keys = t === "booster" ? [t] : [t, "build", "module", "enhance", "equipEnhance"];
      const jobs = keys.flatMap(key => (state.base.industry[key + "Queue"] || [])
        .filter(it => unit.id && it.unitId === unit.id).map(it => ({key, it})));
      const active = jobs.sort((a,b) => a.it.startedAt - b.it.startedAt)[0];
      if (active) {
        const now = gameNow();
        const dur = Engine.Production.liveDurOf(state, active.key, active.it, now, slot.id) || active.it.dur;
        if (dur > 0) mobileProgress = Core.clamp((now - active.it.startedAt) / 1000 / dur, 0, 1);
      }
    }
    if (inst && t === "dock") label = "待配属 " + stockShips + " 艘";
    if (inst && t === "command") label = "小队容量 " + Engine.Combat.squadCapacity(state);
    return { label: label, progress: progress, mobileProgress: mobileProgress };
  }

  function baseModule(slot, plan, forceEmpty, tutorialObjective) {
    const inst = forceEmpty ? null : Engine.Base.moduleAt(state, slot.id);   // 折中：功能跟随「已装舱段」类型，而非槽位原生类型
    const installed = !!inst;
    const t = inst ? inst.type : null;
    // 折中（通用槽）：空槽不再展示原生舱段类型的图标/配色，统一为「通用接口」外观，避免暗示槽位专属
    const def = inst || { name: "空舱位", color: "#5d7782", icon: "◯", energy: 0 };
    const selected = baseFocus === slot.id;
    const stockShips = (state.ships || []).filter(s => !s.memberId && s.status !== "lost").length;
    const shortDesc = { energy: "能源输出", smelt: "矿石 → 矿材", manufacture: "部件 / 舰船", equip: "装备 / 改装件", invent: "图纸研发", dock: stockShips + " 艘待配属", command: "小队管理", habitat: "技能演训", booster: "增强剂瓶身" };
    const live = baseModuleLiveOf(slot, forceEmpty);
    const label = live.label, progress = live.progress, mobileProgress = live.mobileProgress;
    const special = slot.special ? " special" : "";
    const comboOn = Engine.Base.activeCombos(state).some(a => a.cells.indexOf(slot.id) >= 0);
    const nativeCls = !installed && slot.nativeType ? (" base-" + slot.nativeType) : "";
    const taskTarget = forceEmpty ? null : tutorialTargetForBaseModule(tutorialObjective, t, slot.id);
    const questTarget = !!(taskTarget && taskTarget.tracked);
    // 2026-12-22：百分比与进度条改为静态占位，秒级值由 refreshBaseLive() 局部写，整页 HTML 不再随时间变化。
    // 节点形状由「是否有队列」决定（低频，切批才变），故仍据此决定是否生成占位 span。
    return '<button class="base-module ' + (installed ? "base-" + t : "base-empty" + nativeCls) + (selected ? " selected" : "") + special + (comboOn ? " combo-active" : "") + (!installed ? " empty" : "") + (questTarget ? " quest-target" : "") + '" style="--special-color:' + (slot.special?.color||"transparent") + ';grid-column:' + (slot.x+1) + ';grid-row:' + (slot.y+1) + ';--module-color:' + esc(def.color) + '" data-act="baseinfo:' + esc(slot.id) + '" data-slot="' + esc(slot.id) + '">'
      + (slot.special ? '<i class="base-special-mark" title="' + esc(slot.special.effect) + '">✦</i>' : "")
      + '<span class="base-module-icon">' + def.icon + '</span><b>' + (installed ? esc(def.name) : (slot.special ? slot.special.name.slice(0,2) : "空位")) + '</b>'
      + '<small>' + esc(installed ? (shortDesc[t] || "") : (slot.special ? esc(slot.special.name) : "拖动舱段至此")) + '</small>'
      + '<span class="base-module-status">' + esc(label) + '<span data-live-pct="' + esc(slot.id) + '"></span></span>'
      + (mobileProgress == null ? "" : '<span class="deck-progress" data-live-bar="' + esc(slot.id) + '"><span></span></span>') + '</button>';
  }

  function baseFocusPanel(plan, hull, vOther) {
    if (baseFocus === "core" || baseFocus === "") {



      let html = '<div class="base-core-inspector"><span class="eyebrow">UNIQUE COMMAND CORE</span><h3>唯一舰基核心</h3>';
      if (vOther) {
        // 预览的是「尚未装载核心」的船体：明确提示核心在另一条船上，转移核心才换船。
        const activeHull = Engine.Base.hullOf(state);
        html += '<div class="base-focus-title">' + esc(hull.name) + ' · 尚未装载核心</div>'
          + '<div class="dim">核心当前在「' + esc(activeHull.name) + '」身上。该母舰的核心舱位是固定位置（图中 ✦），把核心转移过来才会真正换船；转移前不会卸载任何已装舱段。</div>';
        // 选中转移（在预览图上点核心舱段才置 pendingHullId）后，这里出现二次确认。
        if (pendingHullId && pendingHullId === baseViewHullId) {
          if (!state.base.ownedHullBlueprints.includes(hull.id)) html += '<button class="sm" data-act="hullShop:'+hull.id+'">前往势力商店</button>';
          else if (state.base.bodyLevel < hull.bodyLevelReq) html += '<div class="warn">母舰核心需 Lv.' + (hull.bodyLevelReq + 1) + ' 才能转移。</div>';
          else if(state.base.switchReadyAt>gameNow()) html+='<div class="warn">迁移冷却剩余 '+fmtSpan(Math.ceil((state.base.switchReadyAt-gameNow())/1000))+'</div>';
          else html += '<div class="base-hull-confirm core">'
            + '<div class="warn">⚠ 把核心转移到「' + esc(hull.name) + '」会卸下「' + esc(activeHull.name) + '」当前全部已装舱段（退回模块库），驻舱成员一并撤下。自动恢复目标船上次布局，缺件或电力不足的舱段留在库存。再次迁移需等待 30 分钟。</div>'
            + '<div class="base-hull-confirm-btns">'
            + '<button class="sm" data-act="baseHullConfirm">装载母舰核心</button>'
            + '<button class="sm ghost" data-act="baseHullCancel">取消</button>'
            + '</div></div>';
        }
        return html + '</div>';
      }



      html += '<div class="base-focus-title">' + esc(hull.name) + ' · ' + esc(plan.name) + ' Lv.' + plan.lv + '</div>'
        + '<div class="dim">核心编号 ' + esc(state.base.coreId) + '。更换母舰只改变船体和可用格，核心等级、燃料、库存与工业队列继续归属本舰基。</div>'
        + '<div class="base-focus-effect">'+esc(hull.tagline)+'</div>';
      // 成套组合进度
      const comboHtml = Engine.Base.COMBOS.map(c => {
        const on = Engine.Base.activeCombos(state).some(a => a.combo.id === c.id);
        return '<div class="combo-chip' + (on ? " on" : "") + '"><b>' + (on ? "✓ " : "○ ") + esc(c.name) + '</b><span>' + esc(c.effect) + ' · ' + c.types.map(t => esc(Data.Ships.BASE_MODULES[t] ? Data.Ships.BASE_MODULES[t].name : t)).join("+") + '</span></div>';
      }).join("");
      html += '<div class="base-combo-legend"><div class="dim" style="margin-bottom:6px">成套组合（指定舱段聚拢 ≤2 格自动点亮）</div>' + comboHtml + '</div>';
      return html + '</div>';
    }
    const slot = vOther ? Data.Ships.hullCells(hull).find(c=>c.id===baseFocus) : Engine.Base.slotById(state, baseFocus);
    if (!slot) return '<h3>舰基核心</h3><div class="dim">选择舱位查看模块与连接状态。</div>';
    if (vOther) {
      // 预览船体的格位：都是空的（核心还没转移过来），只展示布局信息，不能装配 / 驻舱。
      return '<span class="eyebrow">CELL / ' + esc(slot.x + "·" + slot.y) + '</span><h3>空位</h3>'
        + '<div class="base-focus-title">预览 · ' + esc(hull.name) + '</div>'
        + '<div class="dim">该母舰尚未装载核心，所有格位为空。把核心转移过来（图中 ✦ 舱位）后，可在空位装配任意舱段、派驻成员。</div>'
        + (slot.special ? '<div class="base-special-card"><b>✦ 特化格 · ' + esc(slot.special.name) + '</b><span>' + esc(slot.special.effect) + ' · 匹配舱段后生效</span></div>' : '');
    }
    const inst = Engine.Base.moduleAt(state, slot.id);
    const installed = !!inst;
    const t = inst ? inst.type : null;
    const def = inst || { name: "空位", color: "#3a4a52", icon: "＋", energy: 0, desc: "空格可装配任意舱段。" };
    const effects = Engine.Base.slotEffects(state, slot.id);
    const energyLine = !inst ? "未装配"
      : (t === "energy" ? '发电输出 +' + (function () {
        const out = (Data.Ships.energyOutputOf ? Data.Ships.energyOutputOf(inst) : Data.Ships.ENERGY_OUTPUT);
        const MEe = Engine.ModuleEvolution;
        const gm = (MEe && MEe.genericEnergyMult) ? MEe.genericEnergyMult(state) : 1;
        return Math.round(out * gm) + (gm > 1 ? '（2 级通用 ×1.2）' : '') + ' · 每小时消耗 ' + (out / 10) + ' 燃料';
      })()
        : '电力占用 ' + (def.energy || 0));
    if (installed) {
      const industrial = window.NSK.UI.Workbench?.slotIfIndustrial(state, slot.id);
      const power = Engine.Base.powerReport(state);
      const moduleId = state.base.modules.installed.find(x => x.slotId === slot.id)?.moduleId;
      const combo = Engine.Base.activeCombos(state).filter(x => x.cells.includes(slot.id)).map(x => x.combo.name);
      const boosters = Object.keys(state.boosters?.active || {}).length;
      let h = '<section class="slot-brief"><div class="slot-tools">'
        + (industrial ? '' : '<b>' + esc(def.name) + '</b>')
        + '<span class="slot-watts">⚡ ' + (t === "energy" ? energyLine : def.energy || 0) + '</span>'
        + '<details class="slot-help"><summary aria-label="舱段说明">?</summary><div>'
        + esc(def.desc || "") + '<p>将成套舱段放在相距不超过 2 格的位置即可激活组合。</p>'
        + (slot.special ? '<p>✦ ' + esc(slot.special.name) + ' · ' + esc(slot.special.effect) + (Engine.Base.specialMatch(slot,t) ? '（已激活）' : '（需匹配舱段）') + '</p>' : '')
        + (boosters ? '<p>全局增强剂生效中 · ' + boosters + ' 槽</p>' : '')
        + '</div></details>'
        + '<details class="slot-admin"><summary>管理</summary><div>'
        + '<p>母舰　' + esc(hull.name) + ' · 格位 ' + slot.x + '·' + slot.y + '</p>'
        + '<p>' + energyLine + ' · 电网 ' + power.consumed + ' / ' + power.produced + '</p>'
        + '<p>成套组合　' + (combo.length ? esc(combo.join("、")) : "未激活") + '</p>'
        + '<p>模块编号　<code>' + esc(moduleId || "—") + '</code></p>'
        + '<button class="sm ghost base-module-action" data-act="moduleRemove:' + slot.id + '">拆卸并收入模块库</button></div></details></div>';
      if (!power.ok) h += '<div class="warn">电网超载 · ' + power.consumed + ' / ' + power.produced + '</div>';
      if (effects.length) h += '<div class="good">' + effects.map(x => esc(x.text)).join(' · ') + '</div>';
      return h + stationPanel(state, slot) + '</section>';
    }
    let html = '<h3>空位 · ' + esc(hull.name) + '</h3>';
    if (slot.special) html += '<div class="base-special-card">✦ ' + esc(slot.special.name) + ' · ' + esc(slot.special.effect) + '</div>';
    {
      // 2026-11-03：原先这里是一列「模块库 · N 个兼容模块 / 安装到该舱位」按钮。
      // 右侧舱段库上线后两套入口会状态不同步，按用户决策 ④ 收成一行指引。
      const choices = Engine.Base.availableModules(state, slot.id);
      html += '<div class="base-module-library-title">装配方式</div>';
      html += '<div class="dim base-module-library-tip">从舰船图右侧的<b>舱段库</b>拖入任意舱段即可装配'
        + (choices.length ? '（库中有 ' + choices.length + ' 个可用舱段）' : '（舱段库暂无空闲舱段，先拆下其他位置的）')
        + '；拖到已占用的舱位会<b>直接交换</b>，原舱段自动退回舱段库。</div>';
    }
    return html;
  }

  // 供弹窗复用：用当前 baseFocus 重建右侧明细 HTML（工业舱段的工作台 / 非工业的 BaseInfo 共用）。
  function moduleDetailHtml() {
    const plan = Data.Ships.bodyLevelPlan(state.base.bodyLevel);
    const hull = viewHull();
    return baseFocusPanel(plan, hull, isViewingOther());
  }

  // 驻舱 / 拆装舱段后，刷新当前打开的舱段弹窗（工作台明细或 BaseInfo），避免明细与真实状态脱节。
  function refreshOpenModuleModal() {
    const Wb = window.NSK.UI && NSK.UI.Workbench;
    if (Wb && Wb.isOpen && Wb.isOpen() && Wb.refreshDetail) Wb.refreshDetail();
    const Bi = window.NSK.UI && NSK.UI.BaseInfo;
    if (Bi && Bi.isOpen && Bi.isOpen()) Bi.refresh();
  }

  // 舱段 ↔ 驻舱技能（2026-11-01 技能体系）。command 特殊（看三战斗技能均值）、habitat 特殊（玩家选）。
  // 工业舱段**直接取引擎的 QUEUE_SKILL（唯一源）**：booster→research、equip→manufacture 都在那里定。
  // UI 再抄一份必然漏（曾漏掉 booster / equip → 这两个舱段的驻舱面板既不显示「研究 Lv.x」，
  // 也不提示「无人 · 该队列耗时 +40%」，玩家以为驻舱没效果）。
  const QSKILL = (Engine.Base && Engine.Base.QUEUE_SKILL) || {};
  const STATION_SKILL = {
    smelt: QSKILL.smelt || "refine",
    manufacture: QSKILL.manufacture || "manufacture",
    invent: QSKILL.invent || "research",
    booster: QSKILL.booster || "research",
    equip: QSKILL.equip || "manufacture",
    energy: "capacitor", dock: "manufacture",
  };
  let habitatSkill = "combatLaser";   // 演训舱当前选中的技能（UI 态，不入存档）

  // 2026-12-12：原「势力进化」面板（三条路线的就地三级改造 + 回退按钮）已删除。
  // 三条加成（研习 +15% / 速炼 ×0.95 / 富矿 +8%）现为 Ships.MODULE_TIER2 的 28 种
  // 2 级舱段，来源是**势力商店买断蓝图 → 总装船坞制造**（2026-12-15 定稿），
  // 造好进舱段库、拖到格位即生效，因此舱段详情里没有任何专属面板。
  // ⚠️ 舱段库的「＋新建」通向总装船坞的舱段页（1 级 + 已买蓝图的 2 级）。

  // 舰队泊位双岗位面板（2026-12-07 用户定案）：星际物流 / 维修整备各一人，互不占位。
  // 两个岗位按各自技能涨经验（补偿与燃料折减都靠等级），其余舱段仍走 stationPanel 的一人一岗。
  function dockStationPanel(st, slot) {
    const B = Engine.Base, S = Engine.Settle;
    const L = Engine.Logistics, R = Engine.Repair;
    const taskTarget = tutorialTargetForBaseModule(activeTutorialObjective(), "dock", slot.id);
    const lvOf = (mm, key) => S.levelOf(((mm && mm.skills) || {})[key] || 0);
    let h = '<div class="base-station dock-duty-panel">';

    ["logistics", "maintain"].forEach(function (dutyId) {
      const def = B.DOCK_DUTIES[dutyId];
      const sk = def.skill;
      const skName = SKILL_CN[sk] || sk;
      const w = B.stationedAt(st, slot.id, dutyId);
      const assignGuide = !!(taskTarget && taskTarget.tracked && taskTarget.target.stage === "assign"
        && (!taskTarget.target.duty || taskTarget.target.duty === dutyId));
      h += '<div class="dock-duty-row"><div class="base-station-head"><b>' + esc(def.name) + '</b>'
        + '<span class="dim">' + esc(skName) + '</span></div>';
      if (w) {
        h += '<div class="base-station-who">' + esc(w.name) + ' · ' + esc(skName) + ' Lv.' + lvOf(w, sk) + passionStar(w, sk) + '</div>';
        h += '<button class="sm ghost" data-act="station:clear:' + slot.id + ':' + dutyId + '">撤下</button>';
      } else {
        h += '<div class="base-station-none">空缺</div>';
        const cands = (st.members || [])
          .filter(mm => !mm.destroyed && !mm.assignment)
          .map(mm => ({ mm: mm, lv: lvOf(mm, sk) }))
          .sort((x, y) => y.lv - x.lv);
        h += cands.length
          ? '<details class="slot-pick' + (assignGuide ? ' quest-station-pick' : '') + '"><summary' + (assignGuide ? ' class="quest-step-target"' : '') + '>安排驻舱</summary><div class="base-station-pick">' + cands.map(c =>
              '<button class="base-station-mem" data-act="station:put:' + slot.id + ':' + c.mm.id + ':' + dutyId + '">'
              + esc(c.mm.name) + '<small>' + esc(skName) + ' Lv.' + c.lv + passionStar(c.mm, sk) + '</small></button>').join('') + '</div></details>'
          : '<div class="dim base-station-tip">没有待命成员（都在外面干活）。</div>';
      }
      h += '</div>';
    });
    const comp = L ? L.compensationOf(st) : 0;
    const save = R ? R.fuelSaveOf(st) : 0;
    const capTxt = (L && L.compCapOf) ? L.compCapOf(st) : (L ? L.COMP_CAP : 40);
    h += '<details class="slot-pick"><summary>岗位加成</summary><div class="dim base-station-tip">星际物流：解锁远程提取 · 瞬时补偿 +' + comp + '%（每级驾驶 +'
      + (L ? L.COMP_PER_LEVEL : 1) + '%，软顶 ' + capTxt + '%），撤员即失效。'
      + '<br>维修整备：修船时长 ÷(1+制造Lv×0.02) · 跃迁油耗 −' + (save * 100).toFixed(1)
      + '%（制造 L100 封顶 −30%）。</div></details>';
    return h + '</div>';
  }

  // 驻舱面板：一人一岗。驻舱只提供技能倍率，**不产经验**（经验只在批次真产出时结算）。
  function stationPanel(st, slot) {
    const B = Engine.Base, S = Engine.Settle;
    if (B.moduleAt(st, slot.id) && B.moduleAt(st, slot.id).type === "dock") return dockStationPanel(st, slot);
    const st0 = B.moduleAt(st, slot.id);   // 折中：驻舱技能跟随已装舱段类型
    const t = st0 ? st0.type : null;
    const taskTarget = tutorialTargetForBaseModule(activeTutorialObjective(), t, slot.id);
    const assignGuide = !!(taskTarget && taskTarget.tracked && taskTarget.target.stage === "assign");
    const isTrain = t === "habitat";
    const isCmd = t === "command";
    const worker = B.stationedAt(st, slot.id);
    const fixedSkill = isTrain ? null : (STATION_SKILL[t] || null);
    const lvOf = (mm, key) => S.levelOf(((mm && mm.skills) || {})[key] || 0);
    let h = '<div class="base-station">';
    h += '<div class="base-station-head"><b>' + (isCmd?'指挥官':'驻舱') + '</b>';
    if (worker) {
      let extra = "";
      if (isTrain) {
        const sk = worker.assignment.trainSkill;
        extra = "（" + (SKILL_CN[sk] || "演训") + " Lv." + lvOf(worker, sk) + passionStar(worker, sk) + "）";
      } else if (isCmd) {
        const avg = Engine.State.Traits.commandStats(state).level;
        extra = "（指挥值 " + avg.toFixed(1) + "）";
      } else if (fixedSkill) {
        extra = "（" + (SKILL_CN[fixedSkill] || fixedSkill) + " Lv." + lvOf(worker, fixedSkill) + passionStar(worker, fixedSkill) + "）";
      }
      h += '<span class="base-station-who">' + esc(worker.name) + extra + '</span>';
      h += '<button class="sm ghost" data-act="station:clear:' + slot.id + '">撤下</button>';
    } else {
      const pen = STATION_SKILL[t] ? ' · 该队列耗时 +40%' : '';
      h += '<span class="base-station-none">无人' + pen + '</span>';
    }
    h += '</div>';
    if(isCmd) {
      const t=Engine.State.Traits,stats=t.commandStats(state);
      h+='<div class="dim base-station-tip">驻守母舰指挥塔的团员即为指挥官，全军团限 1 人，同时负责战斗指挥和势力外交。<br>指挥值为激光、炮台、导弹、防御、驾驶、电容管理六项技能等级的平均值。每 10 点指挥值提供全队伤害 +2%、命中 +2、三防上限 +1%。舰队作战时六项技能同步获得经验。'+
        (worker?'<br>全队伤害 +'+((stats.dmgMult-1)*100).toFixed(1)+'% · 命中 +'+stats.hitAdd.toFixed(1)+' · 三防 +'+(stats.hp*100).toFixed(1)+'%'+
        (stats.xp?' · 战斗经验 +'+(stats.xp*100)+'%':'')+(stats.ammo?' · 弹耗 -'+(stats.ammo*100)+'%':'')+
        (worker.profile?.diplomacy?'<br>'+t.defs[worker.profile.diplomacy].desc:''):'')+'</div>';
    }
    // ★ 12-13 空间站核心（宇宙奇珍）：该类型舱段吃到核心加成时明说。
    //   唯一出口 Engine.Cores.effTextOf（内部走 stationEffMult），UI 不另算系数；
    //   非四条产线 / 未持有时返回空串，自动不显示。
    if (Engine.Cores && Engine.Cores.effTextOf) {
      const coreLine = Engine.Cores.effTextOf(st, t);
      if (coreLine) h += '<div class="dim base-station-tip">✦ ' + esc(coreLine) + '</div>';
    }
    // ★ 12-13 B 组排队深度奇珍：该类舱段对应产线的排队位加成，同样只在持有时显示。
    //   ⚠️ 传的是**队列类型**（t 在这里已是队列类型：smelt/manufacture/equip/booster），
    //   与 A 组的舱段类型同值但语义不同，勿混。
    if (Engine.Cores && Engine.Cores.queueTextOf) {
      const qLine = Engine.Cores.queueTextOf(st, t);
      if (qLine) h += '<div class="dim base-station-tip">✦ ' + esc(qLine) + '</div>';
    }
    if (isTrain) {
      h += '<div class="dim base-station-tip">全游戏唯一「不产出也涨经验」的通道，代价是占一个人力。</div>';
      h += '<div class="base-station-skills">' + SKILL_KEYS.map(k =>
        '<button class="sm' + (k === habitatSkill ? '' : ' ghost') + '" data-act="station:skill:' + k + '">' + SKILL_CN[k] + '</button>').join('') + '</div>';
    }
    if (!worker) {
      const key = isTrain ? habitatSkill : fixedSkill;
      const cands = (st.members || [])
          .filter(mm => !mm.destroyed && !mm.assignment)
        .map(mm => ({ mm, lv: isCmd ? Engine.State.Traits.combatKeys.reduce((n,k)=>n+S.skillLvOf(st,mm,k),0)/6 : key ? lvOf(mm, key) : 0 }))
        .sort((x, y) => y.lv - x.lv);
      // 候选按钮写明「对应技能 Lv.x + 专精星」，与天体派遣下拉、已驻舱标签同一口径。
      h += cands.length
        ? '<details class="slot-pick' + (assignGuide ? ' quest-station-pick' : '') + '"><summary' + (assignGuide ? ' class="quest-step-target"' : '') + '>安排驻舱</summary><div class="base-station-pick">' + cands.map(c =>
            '<button class="base-station-mem" data-act="station:put:' + slot.id + ':' + c.mm.id + '">'
            + esc(c.mm.name) + (isCmd ? '<small>指挥值 '+c.lv.toFixed(1)+' · '+esc([...(c.mm.profile?.main||[]),c.mm.profile?.diplomacy].map(id=>Engine.State.Traits.defs[id]).filter(d=>d && ["command","diplomacy"].includes(d.group)).map(d=>d.name).join("、")||"无指挥特长")+'</small>' : key ? '<small>' + (SKILL_CN[key] || key) + ' Lv.' + c.lv + passionStar(c.mm, key) + '</small>' : '') + '</button>').join('') + '</div></details>'
        : '<div class="dim base-station-tip">没有待命成员（都在外面干活）。</div>';
    }
    h += '</div>';
    return h;
  }

  function viewBase() {
    const tutorialObjective = activeTutorialObjective();
    const plan = Data.Ships.bodyLevelPlan(state.base.bodyLevel);
    const vh = viewHull();                 // 预览视图：可能是一条非当前母舰（纯查看，不改状态）
    const vOther = isViewingOther();
    const activeHull = Engine.Base.hullOf(state);
    const hull = vh;
    const up = Data.Ships.upgradeCost(state.base.bodyLevel);
    // 甲板页脚的即时电网读数（2026-11-26）：与下方「能源电网」面板同源 powerReport，
    // 避免玩家在第一屏看不到负载/供能。只作用于当前核心舰基；预览别家船体不显示。
    const pw = Engine.Base.powerReport(state);
    const upkeep = Engine.Base.maintenance(state);
    const pwPct = pw.produced ? Math.round(pw.consumed / pw.produced * 100) : 0;
    const powerChip = '<span class="base-stage-power' + (pw.ok ? '' : ' over') + '">⚡ ' + pw.consumed + ' / ' + pw.produced + ' <b>' + pwPct + '%</b></span>';
    const deck = Data.Ships.hullCells(hull);
    let html = '<div class="deck-heading"><h2>舰基 · ' + esc(hull.name) + ' <small>' + esc(hull.tier) + '</small></h2>'
      + '<div><button class="sm" data-act="openShipyard">切换母舰</button>';
    if (vOther) html += '<button class="sm" data-act="baseHullView:' + esc(activeHull.id) + '">结束预览</button>';
    else if (up) html += '<button class="sm" data-act="upgrade">核心升级</button>';
    else html += '<span class="tag good">核心满级</span>';
    html += '</div></div>';
    if (vOther) html += '<div class="warn">预览中 · 核心在「' + esc(activeHull.name) + '」</div>' + hullSpec(hull);
    else html += '<div class="deck-summary">核心 Lv.' + plan.lv + ' · ' + (deck.length-1) + ' 格 · 维护 ' + upkeep.hourly + ' 燃料/小时'
      + (upkeep.speed < 1 ? ' <b class="warn">断油 · 工业速度 30%</b>' : '') + '</div>' + baseInventoryStrip()
      + '<div class="deck-toolbar"><b>舱段布局</b><button class="sm" data-act="editDeck">' + (editingDeck ? '完成编辑' : '编辑布局') + '</button></div>'
      + (editingDeck ? baseDragHint() : '');

    const slots = vOther ? Data.Ships.baseHullSlots(vh) : Engine.Base.stateSlots(state);
    const coreSlot = slots.find(s => s.core);
    const industryTypes = ["smelt","manufacture","equip","invent","booster"];
    const productionUnits = state.base.modules.installed.flatMap(e => {
      const type = Engine.Base.moduleAt(state,e.slotId)?.type;
      return industryTypes.includes(type) ? [{type,...Engine.Production.unitStats(state,type,e.slotId)}] : [];
    });
    const sumUnits = (items,key) => items.reduce((n,x)=>n+x[key],0);
    html += '<div class="base-layout-panel' + (editingDeck && !vOther ? ' editing' : '') + '"><div class="base-stage hull-' + esc(hull.shape) + (vOther ? ' preview' : ' has-stock') + '" style="--hull-accent:' + esc(hull.accent) + '"><div class="base-blueprint-title"><b>SHIPYARD / DECK PLAN</b><span>' + esc(hull.name) + '</span></div><div class="base-blueprint-meta"><b>TOP VIEW</b><span>GRID 07 × 07</span><span>FRAME 00—48</span></div><div class="base-hull hull-' + esc(hull.shape) + '"><img class="base-blueprint-art" src="assets/base-hull-blueprint.svg?v=2" alt="" aria-hidden="true"></div><div class="base-layout">' + baseConnectionsSvg(vOther ? vh : null, vOther);
    if (vOther) {
      // 预览船体：核心还在另一条船上 → 核心舱位（固定位置）显示为「转移核心至此」入口。
      html += '<button class="base-module base-core transfer' + (baseFocus === "core" ? " selected" : "") + '" style="grid-column:' + (coreSlot.x+1) + ';grid-row:' + (coreSlot.y+1) + '" data-act="baseHullPick:' + esc(vh.id) + '"><span class="base-module-icon">✦</span><b>转移核心</b><small>' + esc(hull.name) + '</small><span class="base-module-status">点此装载核心</span></button>';
      for (const slot of slots) if (!slot.core) html += baseModule(slot, plan, true, tutorialObjective);
      const installedCount = state.base.modules.installed.length;
      html += '</div><div class="base-stage-foot"><span><b>预览</b><em>该母舰尚未装载核心</em></span><span>当前核心船模块 ' + installedCount + ' / ' + state.base.modules.owned.length + '</span><span>成员 ' + state.members.length + ' / ' + rosterCap() + '</span></div></div>';
    } else {
      html += '<button class="base-module base-core' + (baseFocus === "core" ? " selected" : "") + '" style="grid-column:' + (coreSlot.x+1) + ';grid-row:' + (coreSlot.y+1) + '" data-act="baseinfo:core"><span class="base-module-icon">✦</span><b>唯一核心</b><small>' + esc(hull.name) + '</small><span class="base-module-status">核心 Lv.' + plan.lv + '</span></button>';
      for (const slot of slots) if (!slot.core) html += baseModule(slot, plan, false, tutorialObjective);
      const installedCount = state.base.modules.installed.length;
      html += '</div>' + baseStockPanel() + '<div class="base-stage-foot"><span class="base-stage-foot-left"><b>核心在线</b><em>模块 ' + installedCount + ' / ' + state.base.modules.owned.length + '</em>' + powerChip + '</span><span>工业槽位 ' + sumUnits(productionUnits,"used") + " / " + sumUnits(productionUnits,"total") + '</span><span>成员 ' + state.members.length + ' / ' + rosterCap() + '</span></div></div>';
    }
    html += '</div>';
    html += '<div class="base-queue-note"><span>排产总览</span>' + industryTypes.map(type => {
      const items = productionUnits.filter(x=>x.type===type);
      return items.length ? '<b>'+esc(Data.Ships.moduleSpec(type).name)+' '+sumUnits(items,"used")+'/'+sumUnits(items,"total")+'</b>' : '';
    }).join("") + '<small>各舱段独立排产，点击舱段查看订单和效率。</small></div>';
    // 工业三队列（精炼 / 制造 / 发明 / 造船）已迁入「舱段工作台」：点击舰基页对应舱段卡片打开。
    // 2026-12-12：原先这里还有一段「统一在舱段工作台操作」的说明条（109px）。它是一次性教学文案，
    // 入口本身就在甲板卡片上，常驻等于永久噪音 —— 按用户决策删除。
    // 维修读数单独更新，避免每秒替换整张甲板。
    html += '<div data-repair-dock hidden></div>';
    // 能源电网面板（2026-12-12 按用户决策删除）：电网读数仍在甲板页脚常驻（⚡ 负载 / 供能 / 百分比，
    // 超载时变红），舱段安装门禁与超载降速都在引擎侧生效，不依赖这块面板。
    // 唯一丢失的是「总供能怎么算出来的 + 各舱段电耗清单」这段说明文字（见 1 代 §1.5）。
    // 物流调度（2026-12-07 改）：补偿改为「舰队泊位·星际物流」驻员的瞬时值，不再按秒累积。
    // 2026-12-12：泊位空缺时整块隐藏（-169px）；有值班才出现，且只留实际读数。
    const logiWorker = (Engine.Base && Engine.Base.dockDutyOf) ? Engine.Base.dockDutyOf(state, "logistics") : null;
    const logiComp = Engine.Logistics ? Engine.Logistics.compensationOf(state) : 0;
    if (logiWorker) {
      html += '<div class="panel"><div class="row"><b>物流调度</b>' +
        '<span class="tag">瞬时补偿 +' + logiComp.toFixed(0) + '% / 软顶 ' + ((Engine.Logistics.compCapOf ? Engine.Logistics.compCapOf(state) : Engine.Logistics.COMP_CAP)) + '%</span>' +
        '<span class="tag good">值班 ' + esc(logiWorker.name) + '</span></div>' +
        '<div class="dim">远程提取 / 远程采矿效率 = clamp(100% − 20%×跳数 + 补偿, 0%, 100%)。' +
        '行星缓冲不再自动入仓：需舰基在该星系全额回收，或由值班物流岗远程提取（按效率折算）。</div></div>';
    }
    // 增强剂总览面板（2026-12-12 按用户决策删除）：槽位已按情境分散到
    // 「冶炼 / 舰船工程 / 装备制造 / 增幅剂制造」四个舱段工作台 + 天体派遣浮层（采矿/采气/考古）
    // + 据点派遣浮层（战斗），舰基页再留一份 16 槽总览属于重复展示。
    // 槽本体仍只有一份 state.boosters.active（全宇宙通用），入口一个不少。
    // 精通 · 军团全局强化面板（2026-12-12 按用户决策一起删除）：3 节点 × 3 级封顶，
    // 全满只需 1+2+3 点 × 3 节点 = **18 点**，当前档已用 18 → 三节点全 Lv.3「已满级」，
    // 面板里本就没有可点的按钮，删掉对当前档零功能损失。
    // ⚠️ 遗留债：`mastery:<id>` 的花费按钮原本只由这块面板生成（见下方 cmd==="mastery" handler，
    // 保留未删）。将来若加节点或提高 MAX_LEVEL，必须同步补回一个消耗入口，否则精通点无处可花。
    return html;
  }

  // 精通点面板（2026-12-12 已从舰基页整块移除；函数体一并删除，不留死代码）
  // 复现要点（若日后要放回）：<details class="panel panel-fold" data-fold="mastery"> 一行摘要
  // 「精通点 N · 累计 M · 已用 K」，展开后按 Engine.Mastery.summary(state).nodes 渲染 3 行，
  // 每行「图标 + 名称 Lv.x/max + 效果（当前 …）」+ 右侧 `data-act="mastery:<id>"` 按钮
  // （nextCost == null 时显示「已满级」）。CSS 需要 .ms-node（12-12 随面板删除，见 main.css）。

  // 里程碑徽章（成员卡紧凑条）
  function milestoneChips(m) {
    const Npc = (typeof window !== "undefined" && window.NSK.Engine.Npc) || null;
    if (!Npc || !Npc.milestoneList) return "";
    const list = Npc.milestoneList(m);
    if (!list.length) return "";
    return list.map(ms => '<span class="ms-chip" title="' + esc(ms.desc) + '">' + ms.icon + " " + esc(ms.title) + "</span>").join("");
  }

  // 秒 → 简洁时长（用于增强剂倒计时）
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec));
    if (sec < 60) return sec + "s";
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + "m" + (s ? " " + s + "s" : "");
  }
  // 长时长（装置维护费到期倒计时，量级到 24h）：h/m，与 fmtDur 分开是因为
  // fmtDur 在 86400s 上会吐「1440m」，对玩家没有可读性。
  function fmtLong(sec) {
    sec = Math.max(0, Math.round(sec));
    if (sec <= 0) return "0m";
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    if (h > 0) return h + "h" + (m ? " " + m + "m" : "");
    return m + "m";
  }
  // 已存装备面板（2026-12-12 按用户决策删除：「造出来直接进仓库就行了」）
  // 事实核对：制造完成本来就写进 state.equipment 计数池（production.js processQueue
  //   `state.equipment[it.out] += outQty`），仓库页「装备」段读的就是同一份，且卡片
  //   可点开详情（`whinfo:equip:<id>`）。舰基页这块是同一份数据的**只读镜像**（chips 不可点），
  //   属于纯重复展示 —— 删掉不改变任何流程，装备产出照旧进仓库。
  // 若日后要恢复「一眼看到有几件装备」：仓库页筛选「装备」已经是唯一入口，不需要回填这里。

  // ===== 增强剂面板（并入「舰基」页 · Task #52）=====
  const QUALITY_CN = { n: "普通", r: "精工", l: "传奇" };
  // 槽位显示名（2026-12-12 改）：同一组的两个槽**除序号外完全同名**。
  // 用户口径「两个位置不应该有任何区别」，原来的「采矿速度 / 采矿产出」「战斗武器 / 战斗维修」
  // 属于 1 代按 effectType 分槽的残留叫法，会让人误以为两槽分工不同。
  // 现在统一按装填组命名（值必须与 engine/booster.js 的 getDisplayState().groups[].label 一致）。
  const BOOSTER_SLOT_CN = {
    miningSpeed: "采矿", miningYield: "采矿",
    gasSpeed: "采气", gasYield: "采气",
    archaeologySpeed: "考古", archaeologyRare: "考古",
    smeltSpeed: "冶炼", smeltYield: "冶炼",
    shipSpeed: "舰船工程", shipYield: "舰船工程",
    equipmentSpeed: "装备制造", equipmentYield: "装备制造",
    boosterSpeed: "增幅剂制造", boosterYield: "增幅剂制造",
    combatWeapon: "战斗", combatRepair: "战斗",
  };

  function boosterFxLabel(item) {
    if (!item) return "";
    const v = item.effectValue;
    const pct = function (x) { return Math.round(x * 100) + "%"; };
    switch (item.effectType) {
      case "miningSpeed": return "采矿速度 +" + pct(v);
      case "doubleMineral": return "矿物翻倍概率 " + pct(v);
      case "archaeologySpeed": return "考古周期 " + pct(v);
      case "rareShift": return "稀有发现 ×" + v.toFixed(2);
      case "damageMultiplier": { const wt = { laser: "激光", missile: "导弹", cannon: "射弹" }[item.weaponType] || item.weaponType; return wt + "伤害 +" + pct(v); }
      case "repairAmount": { const tn = { shield: "护盾", armor: "装甲", structure: "结构" }[item.repairTarget] || "维修"; return tn + "维修量 +" + pct(v); }
      case "gasSpeed": return "采气速度 +" + pct(v);
      case "gasDouble": return "采气翻倍概率 " + pct(v);
      case "smeltSpeed": return "冶炼速度 +" + pct(v);
      case "smeltDouble": return "冶炼翻倍概率 " + pct(v);
      case "shipSpeed": return "舰船制造速度 +" + pct(v);
      case "equipmentSpeed": return "装备制造速度 +" + pct(v);
      case "shipMaterialDiscount": return "舰船/装备制造材料 −" + pct(v);
      case "boosterSpeed": return "增幅剂制造速度 +" + pct(v);
      case "boosterDouble": return "增幅剂翻倍概率 " + pct(v);
      case "skillXpMultiplier": return "对应技能经验 +" + pct(v);
      case "skillLevelBonus": return "技能等级 +" + Math.round(v);
      default: return item.effectType;
    }
  }

  // ============================================================
  // 增强剂槽块（2026-12-12 按情境分散）
  // ------------------------------------------------------------
  // 16 槽 = 8 组，按「瓶在那儿烧」分成两半，不再全堆在舰基页：
  //   · 常驻消耗（Booster.activeCategories 写死 refining / ship / equipment / booster）
  //     → 冶炼 / 舰船工程 / 装备制造 / 增幅剂制造，各进对应工业舱段工作台；
  //   · 按需消耗（有人在采矿 / 采气 / 考古、正在战斗才烧）
  //     → 采矿 / 采气 / 考古进天体派遣浮层，战斗进据点派遣浮层。
  // 槽本体仍只有一份 state.boosters.active（全宇宙通用），这里只是把同一份状态分组呈现。
  // boosterGroupHtml 是槽块**唯一渲染出口**：舰基总览 / 舱段工作台 / 天体浮层 / 据点浮层都调它。
  // ============================================================
  const WB_BST_GROUP = { smelt: "refining", manufacture: "ship", equip: "equipment", booster: "booster" };

  // 单槽卡：空态给「装载」，有瓶给 名称 / 品质 / 效果 / 剩余 / 库存 / 进度条 + 替换·卸下
  // 槽名 = 「组名 · 槽 N」：同组两槽除序号外一样，任何同组瓶都能进任意一槽（见 booster.js isCompatible）
  function boosterSlotCard(s) {
    const gname = s.groupLabel || BOOSTER_SLOT_CN[s.slot] || s.slot;
    const slotName = gname + (s.index ? " · 槽 " + s.index : "");
    if (s.empty) {
      return '<div class="booster-slot empty"><div class="bs-label">' + esc(slotName) + '</div>'
        + '<button class="sm ghost" data-act="booster:load:' + s.slot + '">装载</button></div>';
    }
    const it = Engine.Booster.getItem(s.itemId);
    const fx = boosterFxLabel(it || { effectType: s.effectType, effectValue: s.effectValue });
    const qcn = QUALITY_CN[s.quality] || s.quality;
    const sec = Math.max(0, Math.ceil(s.remainingMs / 1000));
    const totalSec = Engine.Booster.DURATION_MS / 1000;
    const pct = Math.round(sec / totalSec * 100);
    return '<div class="booster-slot">'
      + '<div class="bs-label">' + esc(slotName) + '</div>'
      + '<div class="bs-name">' + esc(s.name) + ' <span class="q q-' + s.quality + '">' + qcn + '</span></div>'
      + '<div class="bs-fx">' + esc(fx) + '</div>'
      + '<div class="bs-meta"><span>剩余 ' + s.remainingText + '</span><span>库存 ×' + s.inventory + '</span></div>'
      + '<div class="bs-bar"><i style="width:' + pct + '%"></i></div>'
      + '<div class="bs-acts"><button class="sm" data-act="booster:load:' + s.slot + '">替换</button>'
      + '<button class="sm ghost" data-act="booster:unequip:' + s.slot + '">卸下</button></div>'
      + '</div>';
  }

  // 单组槽块。gkey = mining | gas | archaeology | refining | ship | equipment | booster | combat
  // 最外层带 data-bslot-group，装载/卸下后由 refreshBoosterBlocks() 就地重画这一块。
  function boosterGroupHtml(gkey, opts) {
    const B = Engine.Booster;
    if (!B || !B.getDisplayState) return "";
    const o = opts || {};
    const ds = B.getDisplayState(state, gameNow());
    const g = (ds.groups || []).find(x => x.key === gkey);
    if (!g) return "";
    const nActive = g.slots.filter(s => !s.empty).length;
    let html = '<div class="bst" data-bslot-group="' + gkey + '">';
    if (!o.bare) {
      html += '<div class="bst-head"><b>' + esc(g.label) + '增强剂</b>'
        + '<span class="bst-n tag ' + (nActive ? "good" : "") + '">' + nActive + '/' + g.slots.length + '</span>'
        + '<span class="dim">全局生效 · 全宇宙共用</span></div>';
    }
    html += '<div class="bst-slots">' + g.slots.map(boosterSlotCard).join("") + '</div>';
    html += '</div>';
    return html;
  }

  // 工业舱段工作台用：舱段类型 → 对应增强剂组（科研舱无对应组，返回空串）
  function boosterStripHtml(instType) {
    const g = WB_BST_GROUP[instType];
    return g ? boosterGroupHtml(g) : "";
  }

  // 装载 / 卸下后就地重画所有槽块（舰基总览、工作台、天体浮层、据点浮层同时更新）。
  // 不整页重绘：浮层里有下拉与滚动位置，重绘会关掉下拉、丢滚动（与 refreshBodyRates 同理）。
  function refreshBoosterBlocks() {
    const B = Engine.Booster;
    if (!B || !B.getDisplayState) return;
    const nodes = document.querySelectorAll("[data-bslot-group]");
    if (!nodes.length) return;
    const ds = B.getDisplayState(state, gameNow());
    for (let i = 0; i < nodes.length; i++) {
      const k = nodes[i].getAttribute("data-bslot-group");
      const g = (ds.groups || []).find(x => x.key === k);
      if (!g) continue;
      const box = nodes[i].querySelector(".bst-slots");
      if (box) box.innerHTML = g.slots.map(boosterSlotCard).join("");
      const n = nodes[i].querySelector(".bst-n");
      if (n) {
        const nActive = g.slots.filter(s => !s.empty).length;
        n.textContent = nActive + "/" + g.slots.length;
        if (nActive > 0) n.classList.add("good"); else n.classList.remove("good");
      }
    }
  }

  // 增强剂装载选择器（body-level 弹窗，复用批量弹窗遮罩样式）
  // 同组内同款只能装一瓶，已占另一槽的同款不再隐身，改为灰行「同种已在用」，
  // 让玩家知道瓶去哪儿了（直接过滤掉会被误认为"瓶丢了"）。
  let boosterPickSlot = null;
  function boosterSlotLabel(slot) {
    const B = Engine.Booster;
    const ds = (B && B.getDisplayState) ? B.getDisplayState(state, gameNow()) : null;
    if (ds) for (const g of ds.groups) for (const s of g.slots) {
      if (s.slot === slot) return (s.groupLabel || BOOSTER_SLOT_CN[slot] || slot) + (s.index ? " · 槽 " + s.index : "");
    }
    return BOOSTER_SLOT_CN[slot] || slot;
  }
  function openBoosterPicker(slot) {
    const B = Engine.Booster;
    boosterPickSlot = slot;
    const items = B.items();
    const free = [], busy = [];
    for (const id in items) {
      const it = items[id];
      if (!B.isCompatible(it, slot)) continue;
      const inv = B.inventoryCount(state, it.itemId);
      if (inv <= 0) continue;                            // 没瓶不列
      const fx = boosterFxLabel(it);
      const qcn = QUALITY_CN[it.quality] || it.quality;
      const holder = B.slotHolding(state, it.itemId, slot);
      if (holder) {                                       // 已在同组的另一槽
        busy.push('<div class="bp-item off"><span class="bp-left">'
          + '<span class="bp-name">' + esc(it.name) + ' <span class="q q-' + it.quality + '">' + qcn + '</span></span>'
          + '<span class="bp-meta">' + esc(fx) + ' · 已装在「' + esc(boosterSlotLabel(holder)) + '」，请先卸下再换槽</span></span>'
          + '<span class="bp-q">已占用</span></div>');
        continue;
      }
      if (!B.canEquip(state, slot, id).ok) continue;       // 兼容性（同组任意槽，见 booster.js isCompatible）
      free.push('<button class="bp-item" data-act="booster:equip:' + slot + ':' + id + '">'
        + '<span class="bp-left"><span class="bp-name">' + esc(it.name) + ' <span class="q q-' + it.quality + '">' + qcn + '</span></span>'
        + '<span class="bp-meta">' + esc(fx) + ' · 库存 ×' + inv + '</span></span>'
        + '<span class="bp-q">装载 ▸</span></button>');
    }
    const list = (free.length || busy.length)
      ? free.join("") + busy.join("")
      : '<div class="bp-empty">没有可用的瓶身（先用「反应实验室」制造，或瓶身库存为 0）。</div>';
    const titleEl = document.getElementById("bp-title");
    if (titleEl) titleEl.textContent = boosterSlotLabel(slot) + " · 选择瓶身";
    const listEl = document.getElementById("bp-list"); if (listEl) listEl.innerHTML = list;
    const ov = document.getElementById("nsk-booster-picker"); if (ov) ov.classList.add("active");
  }
  function closeBoosterPicker() {
    boosterPickSlot = null;
    const ov = document.getElementById("nsk-booster-picker"); if (ov) ov.classList.remove("active");
  }
  function initBoosterPicker() {
    const ov = document.getElementById("nsk-booster-picker");
    if (!ov) return;
    const cancel = document.getElementById("bp-cancel"); if (cancel) cancel.addEventListener("click", closeBoosterPicker);
    ov.addEventListener("click", function (e) { if (e.target === ov) closeBoosterPicker(); });
  }

  // ============================================================
  // 舰队页（2026-11-01）：船只资产名册
  // ------------------------------------------------------------
  // 为什么要有这一页：在此之前「船」只能按成员看（成员卡上的「绑定舰船」），
  // state.ships 里造出来的船全工程只被取 .length，玩家造完船看不到、也用不上。
  // 本页把船当独立资产列出（在役 / 库存 / 战损），并提供换乘入口。
  // 数据全部来自 Engine.Fleet，本函数只做呈现，不写 state。
  // ============================================================
  let fleetFilter = "all";     // all | crewed | stock | damaged
  let fleetPickUid = null;     // 当前打开配属选择器的船 id
  let fleetPickEl = null;

  // 俯视舰影（纯装饰，无语义）：tier 越大体量越大
  function shipGlyph(tier) {
    const t = Math.max(1, Math.min(7, tier || 1));
    return '<svg class="fc-glyph t' + t + '" viewBox="0 0 68 28" aria-hidden="true">'
      + '<path class="fc-hull" d="M12 14 L28 6.5 L64 11.6 L64 16.4 L28 21.5 Z" />'
      + '<rect class="fc-thr" x="4" y="11.4" width="7" height="5.2" rx="1.8" />'
      + '<circle class="fc-dot" cx="46" cy="14" r="1.6" />'
      + '</svg>';
  }

  // 舰队卡片头部缩略图（2026-12-17 方案 B）：只显示静态海报 poster.webp（列表 0 个 WebGL 上下文），
  // 点击缩略图才打开 FleetFx 漂浮动效弹窗（按需 1 个实例，关闭即销毁）。
  // 素材地址统一走 NSK.UI.ShipFx.assetsFor(shipId)（暂无专属素材的船退回落位素材）；
  // ShipFx 未加载时退回旧的俯视舰影 SVG。
  function fleetThumbHtml(r, lost) {
    const SFX = window.NSK && NSK.UI && NSK.UI.ShipFx;
    const assets = (SFX && SFX.assetsFor) ? SFX.assetsFor(r.shipId) : null;
    if (!assets || !assets.poster) return shipGlyph(r.tier);
    const name = r.customName || (r.def ? r.def.name : r.name);
    const nameAttr = esc(name).replace(/"/g, "&quot;");   // 自定义名可含引号，塞进属性前转义
    const paint=NSK.UI.TowerPaint.current(state,state.ships.find(x=>x.id===r.id));
    const img = '<img class="fx-poster paint-'+paint+'" src="' + esc(assets.poster) + '" alt="" draggable="false" width="960" height="540">';
    if (lost) {
      return '<div class="fc-thumb is-lost" aria-hidden="true" title="战损舰船不可预览">' + img + '</div>';
    }
    return '<button type="button" class="fc-thumb" data-act="fleetFx:' + esc(r.id) + '" data-fleet-fx="' + esc(r.id) + '"'
      + ' aria-haspopup="dialog" aria-label="查看「' + nameAttr + '」漂浮动效" title="点击查看漂浮动效">'
      + img + '<span class="fc-thumb-play" aria-hidden="true">&#9654;</span></button>';
  }

  function fleetShipDamaged(r) {
    if (!r.owner || !r.hp || !r.max) return false;
    return r.hp.shield < r.max.shield || r.hp.armor < r.max.armor || r.hp.structure < r.max.structure;
  }

  // 成员当前在干什么（舰队页「状态」列）
  // 成员当前驾驶船的展示名（2026-12-16）：优先船实例自定义名，否则舰种名。
  function memberShipDispName(m) {
    if (!m) return "";
    const inst = (Data.Ships.shipInstanceOf) ? Data.Ships.shipInstanceOf(state, m) : null;
    if (inst && inst.customName) return inst.customName;
    const sh = Data.Ships.shipById(m.shipId);
    return sh ? sh.name : "";
  }

  function fleetDutyOf(m) {
    if (!m) return "—";
    if (m.destroyed) return "阵亡";
    if (m.assignment) {
      const nd = Data.StarMap.nodeById(state.starMap, m.assignment.nodeId);
      return jobName(m.assignment.type, m.assignment) + (nd ? " · " + nd.name : "");
    }
    if (m.status === "repairing" || m.shipRepairing) return "舰船维修中";
    return "舰基待命";
  }

  function openShipScrap(uid, slotId, refresh) {
    const prod = Engine.Production;
    const dock = prod.salvageDock(state, slotId);
    const dialog = document.createElement("dialog");
    dialog.className = "page-help ship-scrap";
    dialog.onclose = () => dialog.remove();
    const rows = Engine.Fleet.rows(state).filter(r => !r.owner && r.status !== "lost" && (!uid || r.id === uid));
    const message = !dock ? "总装船坞无人驻舱，请先在舰基为总装船坞指派制造人员。"
      : !rows.length ? "暂无库存舰船，请先在舰队解除配属。" : "";
    dialog.innerHTML = '<h2>拆解舰船</h2>' + (message ? '<div>' + message + '</div>' :
      '<div>总装船坞 ' + esc(dock.slotId) + ' · ' + esc(dock.worker)
      + '<br>冶炼 Lv.' + dock.refine + ' · 制造 Lv.' + dock.manufacture + ' · 平均 Lv.' + dock.level
      + '<br>回收率 <b>' + +(dock.rate * 100).toFixed(2) + '%</b>'
      + '<br><small>平均等级越高，每级提升越小。已计入科研和母舰加成。</small></div>'
      + '<select aria-label="待拆舰船">' + rows.map(r => '<option value="' + esc(r.id) + '">' + esc(r.displayName)
      + ' · ' + esc(r.label) + ' · 强化 +' + r.enhancementLevel + '</option>').join("") + '</select><section></section>')
      + '<footer><button class="sm ghost">取消</button><button class="sm" disabled>确认拆解</button></footer>';
    const [cancel, submit] = dialog.querySelectorAll("button");
    cancel.onclick = () => dialog.close();
    if (!message) {
      const select = dialog.querySelector("select");
      const preview = dialog.querySelector("section");
      let quote;
      select.onchange = () => {
        quote = prod.scrapQuote(state, select.value, dock.slotId);
        submit.disabled = !!quote.err;
        preview.innerHTML = quote.err ? esc(quote.err) : '预计返还' + Object.entries(quote.back).map(([k,n]) =>
          '<div>' + esc(resName(k)) + '<b>× ' + n.toLocaleString("zh-CN") + '</b></div>').join("")
          + '<small>拆解后舰船消失，星币和强化失败消耗不返还。此操作无法撤销。</small>';
      };
      select.onchange();
      submit.onclick = () => {
        const result = prod.scrapShip(state, quote);
        if (!result.ok) { preview.textContent = result.err; submit.disabled = true; return; }
        dialog.close();
        const saved = Persistence ? Persistence.save(state) : Core.save(state);
        renderHUD(); renderView(); refresh?.();
        toast(saved === false ? "拆解完成，存档失败，请手动保存" : "舰船已拆解，材料已入库");
      };
    }
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  function viewFleet() {
    const F = Engine.Fleet;
    if (!F) return '<div class="panel dim">舰队模块未加载（engine/fleet.js 未引入）。</div>';
    const all = F.rows(state);
    const sum = F.summary(state);
    const isLive = (r) => r.status !== "lost";
    const cnt = {
      all: all.length,
      crewed: all.filter(r => isLive(r) && r.owner).length,
      stock: all.filter(r => isLive(r) && !r.owner).length,
      damaged: all.filter(fleetShipDamaged).length,
    };
    const list = all.filter(r => {
      if (fleetFilter === "crewed") return isLive(r) && !!r.owner;
      if (fleetFilter === "stock") return isLive(r) && !r.owner;
      if (fleetFilter === "damaged") return fleetShipDamaged(r);
      return true;
    });

    let html = '<div class="fleet-head"><div class="fleet-title">'
      + '<span class="fleet-kicker">FLEET REGISTRY / 军团舰船名册</span>'
      + '<h2>舰队 <span class="fleet-count">' + sum.total + ' 艘在册</span></h2>'
      + '<small>按舰级排序 · 在役优先 · 点卡片可更换驾驶者</small></div>'
      + '<button class="sm ghost fc-preview-btn" data-act="fleetPreview" aria-label="预览驱逐舰 V5 深空漂浮效果">舰船漂浮预览</button>'
      + '<div class="fleet-tally">'
      + '<div class="ft"><b>' + sum.crewed + '</b><span>在役</span></div>'
      + '<div class="ft"><b>' + sum.stock + '</b><span>库存</span></div>'
      + '<div class="ft' + (sum.damaged ? " warn" : "") + '"><b>' + sum.damaged + '</b><span>受损</span></div>'
      + '<div class="ft' + (sum.lost ? " bad" : "") + '"><b>' + sum.lost + '</b><span>战损</span></div>'
      + '</div></div>';

    html += '<div class="seg-tabs">';
    [["all", "全部"], ["crewed", "在役"], ["stock", "库存"], ["damaged", "受损"]].forEach(function (it) {
      html += '<span class="seg-tab' + (fleetFilter === it[0] ? " on" : "") + '" data-act="fleetTab:' + it[0] + '">'
        + it[1] + "<i>" + cnt[it[0]] + "</i></span>";
    });
    html += "</div>";

    if (!list.length) {
      html += '<div class="panel dim">' + (all.length ? "该筛选下没有舰船。" : "还没有舰船。前往「舰基」页的总装船坞建造第一批舰船。") + "</div>";
      return html;
    }

    html += '<div class="fleet-grid">';
    for (const r of list) {
      const lost = r.status === "lost";
      const dmg = fleetShipDamaged(r);
      const tierCn = (Data.Ships.SHIP_CLASS_CN && Data.Ships.SHIP_CLASS_CN[r.tier]) || "舰船";
      let tag = lost ? '<span class="tag bad">已损失</span>'
        : r.owner ? '<span class="tag good">在役</span>' : '<span class="tag">库存</span>';
      if (!lost && r.owner && (r.owner.status === "repairing" || r.owner.shipRepairing)) tag += '<span class="tag warn">维修剩余 ' + fmtDur(Math.ceil(Engine.Repair.repairETA(r.owner, state))) + '</span>';
      else if (dmg && !lost && r.owner && Engine.Repair.needsRepair(r.owner, state)) tag += '<span class="tag warn">等待维修</span>';
      if (!lost && dmg) tag += '<span class="tag warn">受损</span>';

      html += '<article class="fleet-card t' + r.tier + (lost ? " lost" : "") + (dmg && !lost ? " dmg" : "") + '">'
        + '<div class="fc-head">' + fleetThumbHtml(r, lost)
        + '<div class="fc-id"><b>' + esc(r.customName || (r.def ? r.def.name : r.name)) + '</b>'
        + '<small>' + esc(r.label) + (r.customName && r.def ? ' · ' + esc(r.def.name) : '') + ' · ' + esc(tierCn)
        + (r.enhancementLevel > 0 ? ' · <b class="fc-enh">+' + r.enhancementLevel + '</b>' : '')
        + '</small></div>'
        + '<div class="fc-tags">' + tag + '</div></div>';

      // 三防：有主 → 真实值；库存/损失 → 满值灰显（让玩家看到这艘船的上限）
      if (r.hp && r.max) {
        html += '<div class="fc-hp">' + hpBar("shield", r.hp.shield, r.max.shield, "护盾")
          + hpBar("armor", r.hp.armor, r.max.armor, "装甲")
          + hpBar("struct", r.hp.structure, r.max.structure, "结构") + "</div>";
      }

      html += '<div class="fc-meta">'
        + '<div class="fc-owner"><span>驾驶者</span><b>' + (lost ? "—" : (r.owner ? esc(r.owner.name) : "未配属")) + '</b></div>'
        + '<div><span>槽位</span><b>' + r.fittedCount + " / " + r.slotTotal + '</b></div>'
        + '<div><span>状态</span><b>' + esc(lost ? "战损" : (r.owner ? fleetDutyOf(r.owner) : "停泊待用")) + '</b></div>'
        + '</div>';

      html += '<div class="fc-slots">'
        + '<span' + (r.used.high ? " class=\"on\"" : "") + '>H ' + r.used.high + "/" + (r.layout.high || 0) + "</span>"
        + '<span' + (r.used.mid ? " class=\"on\"" : "") + '>M ' + r.used.mid + "/" + (r.layout.mid || 0) + "</span>"
        + '<span' + (r.used.low ? " class=\"on\"" : "") + '>L ' + r.used.low + "/" + (r.layout.low || 0) + "</span>"
        + '<span' + (r.used.rig ? " class=\"on\"" : "") + '>R ' + r.used.rig + "/" + (r.layout.rig || 0) + "</span>"
        + "</div>";

      // #88（2027-01-01）：显示舰体自带加成（唯一出口 Data.Ships.shipBonusLinesOf，与总装船坞逐字一致）
      const shipBonusLines = (Data.Ships && Data.Ships.shipBonusLinesOf && r.def)
        ? Data.Ships.shipBonusLinesOf(r.def.id) : [];
      if (shipBonusLines.length) {
        html += '<div class="fc-bonus"><span>舰船加成</span><div class="fc-bonus-chips">'
          + shipBonusLines.map(function (line) { return '<span>' + esc(line) + "</span>"; }).join("")
          + "</div></div>";
      }

      // 底部只放操作。状态已在上面「状态」列说过一次，别重复占地方。
      html += '<div class="fc-foot">';
      if (lost) html += '<span class="fc-note">残骸已登记，不可再配属</span>';
      else if (r.owner) {
        const busy = !!(Engine.Fleet.isBusy && (Engine.Fleet.isBusy(r.owner) || r.owner.assignment));
        html += '<button class="sm ghost" data-act="fleetPick:' + r.id + '"' + (busy ? ' disabled title="成员作业或舰船维修中，不能调整驾驶者"' : '') + '>更换驾驶者</button>';
        html += '<button class="sm ghost" data-act="fleetUnassign:' + r.id + '"' + (busy ? ' disabled title="成员作业或舰船维修中，不能解除配属"' : '') + '>解除配属</button>';
        // 库存舰保留装配，配属驾驶员后可编辑。
        html += '<button class="sm fit' + (r.fittedCount < r.slotTotal ? " warn" : "") + '" data-act="fleetFit:' + r.id + '">'
          + '装配 ' + r.fittedCount + "/" + r.slotTotal + '</button>';
        html += '<button class="sm fit" data-act="droneBay:' + r.id + '">无人机舱</button>';
        html += '<button class="sm ghost" data-act="fleetRename:' + r.id + '" title="给这艘船改名">改名</button>';
      } else {
        html += '<button class="sm" data-act="fleetPick:' + r.id + '">配属给成员</button>';
        html += '<button class="sm fit' + (r.fittedCount < r.slotTotal ? " warn" : "") + '" data-act="fleetFit:' + r.id + '">'
          + '装配 ' + r.fittedCount + "/" + r.slotTotal + '</button>';
        html += '<button class="sm fit" data-act="droneBay:' + r.id + '">无人机舱</button>';
        html += '<button class="sm ghost" data-act="fleetRename:' + r.id + '" title="给这艘船改名">改名</button>';
        html += '<button class="sm ghost" data-act="fleetScrap:' + r.id + '">拆船</button>';
        html += '<span class="fc-hint">装备保存在船上</span>';
      }
      html += "</div></article>";
    }
    html += "</div>";
    return html;
  }

  // ---- 配属选择器（“这艘船交给谁”）----
  // 与 npc 档案同款 mask + panel：挂在 body 上，不受 1Hz 重绘影响。
  function closeFleetPicker() {
    if (fleetPickEl) { fleetPickEl.remove(); fleetPickEl = null; }
    fleetPickUid = null;
  }

  function openFleetPicker(shipUid) {
    closeFleetPicker();
    closeFleetRename();
    closeFleetFit();   // 两个弹窗互斥，避免叠在同一屏
    closeFleetFx();
    const F = Engine.Fleet;
    if (!F) return;
    const all = F.rows(state);
    const ship = all.find(r => r.id === shipUid);
    if (!ship) return;
    fleetPickUid = shipUid;
    const cands = F.assignableMembers(state);
    const el = document.createElement("div");
    el.className = "wh-detail-mask fleet-pick-mask";
    el.tabIndex = -1;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "舰船配属：" + ship.displayName);

    let rows = "";
    for (const m of cands) {
      const cur = ship.owner && ship.owner.id === m.id;
      const mine = state.ships.find(s => s.id === m.shipUid) || null;
      const mineName = mine ? (F.displayNameOf ? F.displayNameOf(mine) : ((Data.Ships.shipById(mine.shipId) || {}).name || mine.shipId)) : "无舰";
      rows += '<button class="fp-row' + (cur ? " cur" : "") + '" data-act="fleetAssign:' + ship.id + ":" + m.id + '">'
        + '<span class="fp-av">' + esc(String(m.name || "?").slice(0, 1)) + "</span>"
        + '<span class="fp-nm"><b>' + esc(m.name) + '</b><small>现任：' + esc(mineName) + " · " + esc(fleetDutyOf(m)) + "</small></span>"
        + (cur ? '<span class="tag good">当前驾驶</span>' : '<span class="tag">可配属</span>')
        + "</button>";
    }
    if (!rows) rows = '<div class="dim" style="padding:10px">没有可接收舰船的成员（全部在出勤或维修中，或已阵亡）。</div>';

    el.innerHTML = '<div class="wh-detail fleet-pick">'
      + '<button class="whd-x" data-whclose="1" title="关闭" aria-label="关闭">✕</button>'
      + '<div class="fp-head"><span class="fp-kicker">FLEET ASSIGNMENT / 舰船配属</span>'
      + '<h3>' + esc(ship.displayName) + ' <small>' + esc(ship.label) + " · " + esc((Data.Ships.SHIP_CLASS_CN && Data.Ships.SHIP_CLASS_CN[ship.tier]) || "舰船") + "</small></h3>"
      + (ship.customName ? '<p class="fp-alias">舰种：' + esc(ship.def ? ship.def.name : ship.name) + '</p>' : "")
      + '<p>选择接收这艘舰船的成员。若对方已在驾驶另一艘舰，两舰将对调，对方的旧舰回库存。</p></div>'
      + '<div class="fp-list">' + rows + "</div>"
      + '<div class="fp-foot">换乘后三防按<b>当前损伤比例</b>迁移到新舰上限（不会自动修满）；'
      + "装备保留在原舰上，换驾驶员或入库均不转移。</div>"
      + "</div>";
    el.addEventListener("click", function (ev) {
      if (ev.target.closest(".wh-detail") && !ev.target.closest("[data-whclose]")) return;
      closeFleetPicker();
    });
    el.addEventListener("keydown", function (ev) { if (ev.key === "Escape") closeFleetPicker(); });
    document.body.appendChild(el);
    fleetPickEl = el;
    el.focus();
  }

  // ---- 舰船改名弹窗（2026-12-16）----
  // 给舰队页每艘船起自定义名（存在 state.ships[i].customName），挂在 body 上不受 1Hz 重绘影响。
  let fleetRenameEl = null;
  function closeFleetRename() {
    if (fleetRenameEl) { fleetRenameEl.remove(); fleetRenameEl = null; }
  }

  function openFleetRename(shipUid) {
    closeFleetRename();
    closeFleetPicker();
    closeFleetFit();
    closeFleetFx();
    const F = Engine.Fleet;
    if (!F || !F.setCustomName) { toast("舰队模块未就绪"); return; }
    const ship = F.rows(state).find(r => r.id === shipUid);
    if (!ship) return;
    if (ship.status === "lost") { toast("该舰已战损，无法改名"); return; }
    const defName = ship.def ? ship.def.name : ship.name;
    const tierCn = (Data.Ships.SHIP_CLASS_CN && Data.Ships.SHIP_CLASS_CN[ship.tier]) || "舰船";
    const maxN = F.NAME_MAX || 12;
    const el = document.createElement("div");
    el.className = "wh-detail-mask fleet-rename-mask";
    el.tabIndex = -1;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "舰船改名：" + ship.displayName);
    el.innerHTML = '<div class="wh-detail fleet-rename">'
      + '<button class="whd-x" data-rnclose="1" title="关闭" aria-label="关闭">✕</button>'
      + '<div class="fp-head"><span class="fp-kicker">SHIP RENAME / 舰船改名</span>'
      + '<h3>' + esc(defName) + ' <small>' + esc(ship.label) + " · " + esc(tierCn) + '</small></h3>'
      + '<p>给这艘船起一个自定义名，会显示在舰队名册与舰船相关界面；留空或点「恢复默认名」则回到「' + esc(defName) + '」。最多 ' + maxN + ' 个字。</p></div>'
      + '<form class="rn-form" autocomplete="off">'
      + '<input class="rn-input" type="text" maxlength="24" spellcheck="false" placeholder="' + esc(defName) + '" aria-label="舰船名称">'
      + '<div class="rn-acts">'
      + '<button type="button" class="sm ghost" data-rnreset="1">恢复默认名</button>'
      + '<button type="button" class="sm" data-rnclose="1">取消</button>'
      + '<button type="submit" class="sm primary">保存</button>'
      + '</div></form></div>';
    function apply(raw) {
      const r = F.setCustomName(state, shipUid, raw);
      if (!r.ok) { toast(r.err || "改名失败"); return; }
      closeFleetRename();
      toast(r.reset ? ("已恢复默认名「" + r.displayName + "」") : ("已改名为「" + r.displayName + "」"));
      renderView();
    }
    const input = el.querySelector(".rn-input");
    if (input) input.value = ship.customName || "";
    el.addEventListener("click", function (ev) {
      if (ev.target.closest("[data-rnreset]")) { apply(""); return; }
      if (ev.target.closest("[data-rnclose]")) { closeFleetRename(); return; }
      if (!ev.target.closest(".wh-detail")) closeFleetRename();
    });
    el.addEventListener("submit", function (ev) { ev.preventDefault(); apply(input ? input.value : ""); });
    el.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") { ev.preventDefault(); closeFleetRename(); }
    });
    document.body.appendChild(el);
    fleetRenameEl = el;
    if (input) { input.focus(); if (input.value) input.select(); } else el.focus();
  }

  // ---- 舰船装配入口（2026-11-01）----
  // 面板本体已迁移为 1 代环带界面，实现在 js/ui/fit-orbit.js（NSK.UI.FitOrbit）。
  // 本处只负责「哪艘船 → 谁在开 → 交给环带面板」，不参与渲染。
  // 编号 37 第二步：装备真源在船实例 s.fitted，在役时 m.fitted 为只读别名；
  // 库存舰同样可打开环带查看/装/卸（FitOrbit 与 Production 均支持按船 uid 操作）。
  function fleetFitRow(shipUid) {
    if (!shipUid || !Engine.Fleet) return null;
    return Engine.Fleet.rows(state).find(r => r.id === shipUid) || null;
  }

  function openDroneBay(uid) {
    closeFleetPicker();
    closeFleetFx();
    closeFleetFit();
    const dialog = document.getElementById("droneBay");
    const api = Engine.Drones;
    const getShip = () => state.ships.find(s=>s.id===uid && s.status!=="lost");
    const ship = getShip();
    if (!ship) return;
    const find = sel => dialog.querySelector(sel);
    const list = find(".bay-list");
    const mixed=api.models(ship)>1;
    const hint = mixed ? "可混编 "+api.models(ship)+" 种型号，单独调节数量，共用带宽。" : "每舰限一种型号，换装自动回收原编队。仅显示本舰可用的规格。";
    find("#bayShip").textContent = Engine.Fleet.displayNameOf(ship);
    const pilot=state.members.find(m=>m.id===ship.memberId);
    const level=pilot?Engine.Settle.skillLvOf(state,pilot,"droneControl"):1;
    find("p").textContent = hint + (pilot ? " 无人机操控 Lv."+level+"：伤害、维修量 +"+(level-1)*2+"%，干扰与标记 +"+(level-1)+"%。" : "")+" 携带无人机参战或在演训舱训练可升级。";
    function draw() {
      const current = getShip();
      if (!current) { dialog.close(); return; }
      const ws=api.wings(current),wing=ws[0],cap=api.capacity(current,state),used=api.used(ws);
      find("p").textContent=used>cap?"带宽不足，编队停飞。请减少数量或装回控制单元。":hint;
      find("#bayWing").textContent = wing ? ws.map(w=>w.name+" × "+w.count).join("、") : "未部署";
      find("[data-recall]").disabled = !wing;
      find("#bayUsage").textContent = used+" / "+cap+" Mbit/s";
      find("progress").max = cap;
      find("progress").value = used;
      const scroll = list.scrollTop;
      list.innerHTML = Data.Equipment.bySlot("drone").filter(eq=>eq.drone.minClass<=Data.Ships.shipClassOf(current.shipId)).map(eq=>{
        const count=ws.find(w=>w.id===eq.id)?.count||0;
        const stock = state.equipment?.[eq.id] || 0;
        const max = Math.min(api.limit(current,eq,state),stock+count);
        const btn = (text,action,off)=>'<button class="sm ghost" data-bay-action="'+action+'" aria-label="'+esc(eq.name+" "+text)+'"'+(off?' disabled':'')+'>'+text+'</button>';
        return '<article data-bay-id="'+eq.id+'" class="'+(count?'deployed':'')+'">'+
          '<img width="54" height="54" alt="" src="'+eq.img+'"><div><b>'+esc(eq.name)+'</b> · '+eq.drone.size+' · 库存 '+stock+
          '<div>'+esc(eq.description)+'</div></div><div class="bay-controls"><span>'+eq.drone.mbps+' Mbit/s · 燃料 '+eq.drone.fuel+(eq.drone.loot?'/次':'/轮')+'</span>'+
          btn("−","minus",!count)+'<b>'+count+'</b>'+btn(!mixed&&wing&&!count?"换装":"＋","plus",count>=max)+btn("装满","fill",count>=max)+'</div></article>';
      }).join("");
      list.scrollTop = scroll;
    }
    dialog.onclick = ev=>{
      const b=ev.target.closest("button");
      if (!b || b.disabled) return;
      ev.stopPropagation();
      if (b.hasAttribute("data-bay-close")) { dialog.close(); return; }
      const current=getShip();
      if (!current) { dialog.close(); return; }
      const wing=api.wing(current);
      const id=b.closest("article")?.dataset.bayId || wing?.id;
      const eq=Data.Equipment.byId(id);
      if (!eq?.drone) return;
      const n=api.wings(current).find(w=>w.id===id)?.count||0;
      const action=b.dataset.bayAction;
      const qty=action==="fill" ? Math.min(api.limit(current,eq,state),n+(state.equipment?.[id]||0))
        : action==="plus" ? n+1 : action==="minus" ? n-1 : 0;
      const result=action?api.deploy(state,uid,id,qty):(api.recall(state,current),{ok:true});
      find("p").textContent=result.ok ? hint : result.err;
      if (result.ok) { state._dirty=true; renderView(); }
      draw();
      if(!result.ok)find("p").textContent=result.err;
      if (action) find('[data-bay-id="'+id+'"] [data-bay-action="'+action+'"]')?.focus({preventScroll:true});
    };
    draw();
    dialog.showModal();
    list.scrollTop=0;
  }

  function closeFleetFit() {
    document.getElementById("droneBay")?.close();
    const FO = NSK.UI && NSK.UI.FitOrbit;
    if (FO && FO.isOpen()) FO.close();
  }

  function openFleetFit(shipUid) {
    closeFleetPicker();   // 与配属弹窗互斥
    closeFleetFx();
    const row = fleetFitRow(shipUid);
    if (!row) return;
    const FO = NSK.UI && NSK.UI.FitOrbit;
    if (!FO) { toast("装配界面未加载（js/ui/fit-orbit.js 缺失）"); return; }
    FO.open(row.owner ? row.owner.id : shipUid, shipUid);
  }

  // ---- 舰船漂浮动效弹窗（2026-12-17 方案 B）----
  // 卡片列表只显示静态海报；点头部缩略图才按需挂载 1 个 ShipFx 实例（实现见 js/ui/fleet-fx.js），
  // 弹窗挂在 body 上，不受 1Hz renderView() 重写 #view 影响；关闭 / 切页签即 destroy() 回 0 上下文。
  function closeFleetFx() {
    const Ffx = window.NSK && NSK.UI && NSK.UI.FleetFx;
    if (Ffx && Ffx.isOpen && Ffx.isOpen()) Ffx.close();
  }

  function openFleetFx(shipUid) {
    const Ffx = window.NSK && NSK.UI && NSK.UI.FleetFx;
    if (!Ffx) { toast("舰船动效模块未加载"); return; }
    const row = fleetFitRow(shipUid);
    if (!row || row.status === "lost") return;
    closeFleetPicker();
    closeFleetRename();
    closeFleetFit();
    const tierCn = (Data.Ships.SHIP_CLASS_CN && Data.Ships.SHIP_CLASS_CN[row.tier]) || "舰船";
    const sub = [row.label, tierCn,
      row.enhancementLevel > 0 ? "强化 +" + row.enhancementLevel : "",
      row.owner ? "驾驶者 " + row.owner.name : "未配属"
    ].filter(Boolean).join(" · ");
    const hull=state.ships.find(x=>x.id===row.id);
    Ffx.open({
      paint:NSK.UI.TowerPaint.current(state,hull),
      unlocked:hull?NSK.UI.TowerPaint.unlocked(state,row.shipId):0,
      paints:NSK.UI.TowerPaint.available(state,row.shipId),
      setPaint(id){
        if(!hull||(id!==0&&!NSK.UI.TowerPaint.available(state,row.shipId).includes(id)))return;
        const prev=hull.factoryPaint,oldId=hull.paintId;
        hull.factoryPaint=id===0;
        hull.paintId=id;
        try{if(!(Persistence?Persistence.save(state):Core.save(state)))throw Error()}
        catch(e){hull.factoryPaint=prev;hull.paintId=oldId;toast("涂装保存失败");return}
        renderView();openFleetFx(shipUid);
      },
      uid: row.id,
      shipId: row.shipId,
      exploreProgress() {
        const m = row.owner && state.members.find(v => v.id === row.owner.id);
        if (!m || m.destroyed || m.shipId !== row.shipId || m.assignment?.type !== "explore") return null;
        return Core.clamp(Number(m.assignment.exploreProgress) || 0, 0, 1);
      },
      commandState() {
        const m = row.owner && state.members.find(v => v.id === row.owner.id);
        const a = m?.assignment;
        if (!a || m.destroyed || m.shipId !== row.shipId || a.nodeId == null) return null;
        const mode = m.industrialAuraMode === "gas" ? "gas" : "mining";
        const best = Data.Ships.starMiningAuraOf(state, a.nodeId, mode);
        const effective = best.ship?.id === row.shipId;
        let op = "cruise";
        if (row.shipId === "orca" && a.type === "mine") {
          const body = Data.StarMap.nodeById(state.starMap, a.nodeId)?.bodies?.find(b => b.id === a.bodyId);
          const gas = body ? body.kind === "gas" : Data.Resources.GAS?.[a.oreId || m.lastMineOre];
          op = gas ? "gas" : "mining";
        }
        return { op, boost: effective ? mode : null, bonus: best.bonus, suppressed: !effective };
      },
      working: function () {
        const driver = row.owner && state.members.find(m => m.id === row.owner.id);
        const a = driver?.assignment;
        if (!a || driver.destroyed || a.type !== "mine") return false;
        const node = Data.StarMap.nodeById(state.starMap, a.nodeId);
        const body = node?.bodies?.find(b => b.id === a.bodyId);
        const gas = body ? body.kind === "gas" : !!Data.Resources.GAS?.[a.oreId || driver.lastMineOre];
        return gas === row.shipId.startsWith("gas_");
      },
      name: row.customName || (row.def ? row.def.name : row.name),
      alias: row.customName && row.def ? row.def.name : "",
      sub: sub
    });
  }

  function traitPanel(m,candidate=false) {
    const p=m.profile,T=Engine.State.Traits;
    if(!p) return "";
    const idx=state.members.indexOf(m);
    const free=Engine.Wage?.isFreeAt(idx<0?state.members.length:idx, state);
    const pay=m.rented?"借用免薪":free?"免薪":"日薪 "+fmt(Engine.Wage.salary(m, state));
    // 2026-12-25（编号 13 ①）：词条原本只能点击弹详情，桌面悬停看不到加成。
    // 补原生 title 给桌面 hover（文案与点击弹窗同一真源 T.traitDisplay）；手机端维持点击弹窗。
    const tipCtx = candidate ? null : (m ? T.traitContext(state, m) : null);
    const names=[...p.main,...p.nature,p.diplomacy].filter(id=>T.defs[id]).map(id=>{
      const tip=T.traitDisplay(id,tipCtx).map(({label,text,status})=>
        label+"："+text+(status?"（"+status+"）":"")).join("\n");
      return '<button type="button" class="trait-name" data-trait="'+esc(id)+'" data-member-index="'+(candidate?-1:idx)+'" aria-haspopup="dialog" title="'+esc(tip)+'">'+esc(T.defs[id].name)+'</button>';
    });
    return '<section class="trait-panel rank-'+p.rank+'"><header><b>'+T.quality[p.rank]+'</b><span>'+T.careers[p.role][0]+'</span><small>'+pay+'</small></header>'+
      '<div class="trait-names">'+names.join("")+'</div></section>';
  }
  function showTraitDetail(btn) {
    const T=Engine.State.Traits,id=btn.dataset.trait,m=state.members[Number(btn.dataset.memberIndex)];
    const parts=T.traitDisplay(id,m?T.traitContext(state,m):null);
    let pop=document.getElementById("trait-detail");
    if(!pop){
      pop=document.createElement("div");
      pop.id="trait-detail";
      pop.setAttribute("popover","auto");
      pop.setAttribute("role","dialog");
      pop.setAttribute("aria-labelledby","trait-title");
      document.body.appendChild(pop);
      const dismiss=()=>hideCompatPopover(pop);
      pop.addEventListener("click",function(e){if(e.target.closest('[aria-label="关闭词条详情"]'))dismiss();});
      document.addEventListener("click",function(e){
        if(!isCompatPopoverOpen(pop)||pop.contains(e.target)||(e.target.closest&&e.target.closest(".trait-name")))return;
        dismiss();
      },true);
      window.addEventListener("resize",dismiss);
      document.addEventListener("scroll",e=>{if(!pop.contains(e.target))dismiss();},true);
      document.addEventListener("keydown",e=>{
        if(e.key==="Escape"&&isCompatPopoverOpen(pop)){
          e.stopPropagation(); dismiss();
        }
      },true);
    }
    pop.innerHTML='<header><b id="trait-title">'+esc(T.defs[id].name)+'</b><button type="button" aria-label="关闭词条详情" popovertarget="trait-detail" popovertargetaction="hide">×</button></header>'+
      parts.map(({label,text,status})=>'<div class="trait-effect"><span>'+esc(label)+'</span>'+
        (status?'<small class="'+(status==="已生效"?"trait-on":"")+'">'+status+'</small>':'')+
        '</div><div>'+esc(text)+'</div>').join("");
    const r=btn.getBoundingClientRect();
    showCompatPopover(pop);
    const h=pop.offsetHeight,top=r.bottom+6+h<=innerHeight-8?r.bottom+6:r.top-h-6;
    pop.style.left=Math.max(8,Math.min(innerWidth-pop.offsetWidth-8,r.left))+"px";
    pop.style.top=Math.max(8,Math.min(innerHeight-h-8,top))+"px";
  }
  function missionPay(f,q,m) {
    const r=Engine.Faction.previewReward(state,f.id,q,m);
    return '<div class="fac-rewards"><span>报酬</span><b>💠 '+fmt(r.credits)+'</b><b>⭐ +'+fmt(r.rep)+'</b>'+(r.lp?'<b>功勋 +'+r.lp+'</b>':'')+'</div>';
  }
  function viewMembers() {
    const tutorialObjective = activeTutorialObjective();
    const recruitTarget = !!(tutorialObjective && tutorialObjective.tracked && tutorialObjective.step.target
      && tutorialObjective.step.target.kind === "tab" && tutorialObjective.step.target.tab === "members"
      && tutorialObjective.step.target.action === "recruit");
    let html = '<div class="members-page-head"><div class="members-page-title">'
      + '<span class="members-kicker">CREW REGISTRY / 星疆人员档案</span>'
      + '<h2>成员档案 <span class="members-count">' + state.members.length + ' / ' + rosterCap() + ' 在册</span></h2>'
      + '<small>生物识别记录 · 服役状态 · 专业能力</small></div>'
      + '<button class="sm members-recruit' + (recruitTarget ? " quest-step-target" : "") + '" data-act="recruit_hub">＋ 招募成员</button></div>'
      + '<div class="seg-tabs" style="margin:10px 0"><button class="seg-tab' + (membersSubtab === "roster" ? " on" : "") + '" data-act="membersSub:roster">成员名册</button><button class="seg-tab' + (membersSubtab === "rental" ? " on" : "") + '" data-act="membersSub:rental">出租与借用</button></div>';
    if (membersSubtab === "rental") return html + rentalPanelHtml();
    // 工资状态栏（2026-12-07）：日薪 10 万/人、24h 周期、前 3 名免费名额、全团一起发薪。
    if (Engine.Wage && state.members.length) {
      const ws = Engine.Wage.snapshot(state);
      const nextH = Math.max(0, Math.ceil((ws.nextAt - Date.now()) / 3600000));
      const freeLabel = '免费名额 ' + ws.freeCount + '/' + ws.freeSlots;
      const mainText = ws.overdue
        ? '<b>欠薪中 · 产出与掉率减半，空舱除外 · 星币足够时自动补发</b>'
        : (ws.payingCount === 0
          ? '<b>薪资正常 · 免费名额内，暂无需发薪</b>'
          : '<b>薪资正常 · 应付薪 ' + ws.payingCount + ' 人</b>');
      html += '<div class="wage-bar' + (ws.overdue ? ' is-overdue' : '') + '">'
        + '<span class="wage-bar-led"></span>'
        + '<span class="wage-bar-main">' + mainText + '</span>'
        + '<span class="wage-bar-meta">基础日薪 ◆' + fmt(ws.wagePerMember) + '/人 · ' + freeLabel
        + (ws.due > 0 ? ' · 每期 ◆' + fmt(ws.due) : '')
        + ' · 下次结算 ' + nextH + 'h</span>'
        + (ws.overdue && ws.arrearsDue > 0 ? '<button class="sm wage-pay" data-act="wage_pay" title="只补发已欠薪成员；已付薪成员从下次结算计薪">补发欠薪（◆' + fmt(ws.arrearsDue) + '）</button>' : '')
        + '</div>';
    }
    if (!state.members.length) html += '<div class="members-empty"><b>暂无在册人员</b><span>点击右上方「招募成员」查看候选人员</span></div>';
    html += '<div class="member-grid">';
    for (const m of state.members) {
      const pers = Data.Names.personalityById(m.personalityId);
      const ship = Data.Ships.shipById(m.shipId);
      // 待配船（2026-12-07）：新档第 3 人无实体舰，卡上直说，不显示舰种免得误导。
      const shipName = m.pendingHull ? "未配舰船" : (ship ? memberShipDispName(m) || ship.name : "—");
      // 派遣落点里的天体名（小行星带/行星/残骸），让成员卡直接看出「在哪采矿」
      const ab = (function () {
        if (!m.assignment || !m.assignment.bodyId) return null;
        const nd = Data.StarMap.nodeById(state.starMap, m.assignment.nodeId);
        return nd && nd.bodies ? (nd.bodies.find(x => x.id === m.assignment.bodyId) || null) : null;
      })();
      const memberCode = String(m.id || "UNREGISTERED").replace(/^m_/, "").toUpperCase();
      const statusTxt = m.destroyed ? '<span class="mc-status bad"><i></i> 阵亡</span>'
        : m.assignment ? '<span class="mc-status good"><i></i> ' + esc(jobName(m.assignment.type, m.assignment) + (ab ? " · " + ab.name : "")) + "</span>"
        : '<span class="mc-status idle"><i></i> 待命</span>';
      const skCells = SKILL_KEYS.map(k => {
        const lv = Engine.Settle.levelOf(m.skills[k]);
        const pf = m.passion && m.passion[k];
        const pfMark = pf === "major" ? '<span class="pf major" title="专精（经验×1.5）">★★</span>'
          : pf === "minor" ? '<span class="pf minor" title="擅长（经验×1.0）">★</span>' : '';
        // 1 代等级三档配色（selectors.js:306 / base.css:308-310）：Lv1~19 灰、20~59 蓝、≥60 金。
        const lvCls = lv >= 60 ? "lv-high" : lv >= 20 ? "lv-mid" : "lv-low";
        return '<div class="sk-cell"><span class="sk-name-col"><span class="sk-n">' + (SKILL_CN[k] || k) + '</span>'
          + pfMark + '</span><span class="sk-r"><span class="sk-l ' + lvCls + '">L' + lv + '</span></span></div>';
      }).join("");
      const hpMax = Data.Ships.maxHpOf(m, state);
      const hpRow = hpBar("shield", m.hp.shield, hpMax.shield, "护盾")
        + hpBar("armor", m.hp.armor, hpMax.armor, "装甲")
        + hpBar("struct", m.hp.structure, hpMax.structure, "结构");
      const bs = m.backstory || {};
      const milestonesHtml = milestoneChips(m);
      html += '<div class="member-card click" data-act="npc:' + m.id + '">'
        + '<div class="mc-top"><aside class="mc-id-column"><div class="mc-photo-frame">'
        + '<img class="mc-portrait" src="' + esc(npcPortraitUrl(m)) + '" alt="' + esc(m.name) + ' 的登记影像" draggable="false" loading="lazy">'
        + '<span class="mc-photo-stamp">IDENTITY / VERIFIED</span><i class="mc-corner tl"></i><i class="mc-corner br"></i></div>'
        + '<div class="mc-id-code"><span>PERSONNEL ID</span><b>' + esc(memberCode) + '</b></div>'

        + '</aside><div class="mc-record"><div class="mc-filehead"><span>CREW PERSONNEL FILE</span><b>NO. ' + esc(memberCode.slice(-8)) + '</b></div>'
        + '<div class="mc-head"><span class="name">' + esc(m.name) + '</span><span class="mc-goals-toggle" title="打开完整档案与人生志向">档案 ↗</span></div>'
        + statusTxt
        + '<div class="mc-quote">' + lineSayHtml(m, "档案记录待补充。") + '</div>'
        + '<div class="mc-facts"><div><span>谈吐风格</span><b>' + esc(pers.name) + '</b></div>'
        + '<div><span>籍贯</span><b>' + esc(m.origin || "未登记") + '</b></div>'
        + '<div class="wide"><span>绑定舰船</span><b>' + esc(shipName) + '</b></div></div></div></div>'
        + traitPanel(m)
        + '<div class="mc-story">'
        + (bs.childhood ? '<span class="story-seg" title="' + esc(bs.childhood.desc) + '">出身·' + esc(bs.childhood.title) + '</span>' : '')
        + (bs.adulthood ? '<span class="story-seg" title="' + esc(bs.adulthood.desc) + '">经历·' + esc(bs.adulthood.title) + '</span>' : '')
        + '</div>'
        + '<div class="mc-section-head"><span>专业能力</span><small>SKILL PROFILE</small></div>'
        + '<div class="sk-grid">' + skCells + '</div>'
        + '<div class="mc-section-head mc-vitals-head"><span>舰船状态</span><small>HULL INTEGRITY</small></div>'
        + '<div class="hp-block">' + hpRow + '</div>'
        + '<div class="mc-goal-line">' + goalToggleHtml(m, "m:" + m.id) + '</div>'
        + (milestonesHtml ? '<div class="ms-strip">' + milestonesHtml + '</div>' : '');
      if (!m.destroyed) {
        html += '<div class="row" style="margin-top:6px;flex-wrap:wrap;gap:4px">';
        if (ship && ship.industrialClass && ship.industrialClass.indexOf("command_") === 0) {
          const auraMode = m.industrialAuraMode === "gas" ? "gas" : "mining";
          html += '<button class="sm ghost" data-act="industrialAura:' + m.id + '" title="切换这艘工业指挥舰的星系光环">'
            + '当前' + (auraMode === "gas" ? "采气" : "采矿") + '光环 · 切换为' + (auraMode === "gas" ? "采矿" : "采气") + '</button>';
        }
        html += m.assignment
          ? '<button class="sm ghost" data-act="recall:' + m.id + '">召回</button>'
          : '<button class="sm" data-act="dispatch:' + m.id + ':mine">采矿</button>'
            + '<button class="sm" data-act="dispatch:' + m.id + ':combat">战斗</button>'
            + '<button class="sm" data-act="station:train:' + m.id + '">演训</button>'
            + '<button class="sm" data-act="dockput:' + m.id + ':logistics">驻物流岗</button>';
        html += '</div>';
      }
      html += "</div>";
    }
    html += "</div>";
    return html;
  }

  function rentalPanelHtml() {
    const R = Engine.Rental; R.ensure(state); R.expire(state, Date.now()); const r = state.rental;
    const rented = state.rentedNpc && state.rentedNpc.expiresAt > Date.now() ? state.rentedNpc : null;
    let h = '<section class="panel" style="padding:16px"><h3>出租与借用</h3><p class="dim">角色码有效 24 小时，每个存档限用一次。支付 10,000 星币，从兑换起借用 1 小时。每天限借同一团员一次，北京时间零点重置。借入期间免薪，不占免薪名额。不可自借或转租。</p>'
      + '<p class="dim">每个角色码只能领取一次回执奖励，请在角色码到期后 24 小时内领完。每日前 3 次各得 0.5 精通点，之后每次得 10,000 星币。</p>';
    h += '<div class="row" style="gap:8px;flex-wrap:wrap"><b>今日回执 ' + r.claims + ' / 3</b><button class="sm" data-act="rental:borrow">输入角色码借用</button><button class="sm" data-act="rental:redeem">输入回执码领奖</button></div>';
    if (rented) h += '<div class="notice" style="margin-top:12px">当前借用：' + esc(state.members.find(m=>m.id===rented.id)?.name || rented.name || "借入团员") + ' · 剩余约 ' + Math.ceil((rented.expiresAt-Date.now())/60000) + ' 分钟</div>';
    h += '<hr><h4>我的角色码</h4><div class="member-grid">';
    for (const m of (state.members || [])) if (!m.destroyed && !m.rented) h += '<div class="row" style="justify-content:space-between;border-bottom:1px solid var(--line,#334);padding:8px 0"><span>' + esc(m.name) + ' · ' + esc((m.profile&&m.profile.role)||"成员") + '</span><button class="sm ghost" data-act="rental:issue:' + esc(m.id) + '">生成角色码</button></div>';
    return h + '</div></section>';
  }

  // ---------- 据点派遣弹窗（点星图/星系里的 ⚔ 据点 → 选人 → 派）----------
  // 取代旧的「持久小队名册 + 部署」：一次选定本次要去打的人和人数，直接写 assignment。
  let raidDlgEl = null;
  let raidSel = null;   // { nodeId, ids: [] }
  let raidDlgTab = "belt";  // ★ 死亡空间：'belt' 海盗星带 / 'ds' 死亡空间

  function raidFighting(nodeId) {
    return state.members.filter(m => !m.destroyed && m.assignment &&
      m.assignment.type === "combat" && m.assignment.nodeId === nodeId);
  }

  function raidKeyArtHtml(nodeId, raid, engaged) {
    const artState = engaged ? "engaged" : "ready";
    const artEyebrow = engaged ? "FRIENDLY FLEET ENGAGED" : "HOSTILE SIGNAL";
    return '<div class="raid-keyart ' + artState + '">'
      + '<img src="assets/system-concepts/raid-encounter-concept.webp" alt="">'
      + '<div class="raid-keyart-stamp">' + raidSiteIconHtml(raid, "in-keyart") + '<i></i><span>' + artEyebrow + '</span></div>'
      + '<span class="raid-keyart-code">CONTACT / ' + esc(nodeId) + '</span>'
      + '<div class="raid-keyart-title"><small>RAIDER ENCOUNTER · 安等 ' + esc((Data.StarMap && Data.StarMap.bandSecLabel ? Data.StarMap.bandSecLabel(raid.band) : ("band" + raid.band))) + '</small>'
      + '<b>' + esc(raid.name) + '</b></div>'
      + '</div>';
  }

  function raidOverviewHtml(raid, factionName, participants, cap) {
    const tier = ["", "I", "II", "III", "IV", "V"][raid.band] || String(raid.band);
    return '<div class="raid-site-meta"><b>' + raidSiteIconHtml(raid, "in-heading") + '<span>' + esc(factionName) + ' · 劫掠编队</span></b><div class="raid-site-tags">'
      + '<span class="tag">安全 ' + raid.secLevel + ' · ' + raid.secName + '</span>'
      + fleetLevelTag(raid.band, raid.faction)
      + '</div></div>'
      + '<div class="raid-summary-stats">'
      + '<div><span>敌方威胁</span><b>' + tier + '</b></div>'
      + '<div><span>悬赏倍率</span><b>⛁ ×' + raid.iskMult + '</b><small>肃清 🎖 ×' + raid.repMult + '</small></div>'
      + '<div><span>我方编制</span><b>' + participants + ' / ' + cap + '</b></div>'
      + '</div>';
  }

  // 与战斗结算共用装配快照和弹药总库存。混编队只要仍有武器可用就允许出战。
  function raidAmmoStatus(ids) {
    const C = Engine.Combat;
    const missing = new Set();
    let armed = false;
    for (const id of ids) {
      const m = state.members.find(x => x.id === id);
      if (!m || m.destroyed || m.pendingHull) continue;
      const fit = C.scanFit(m, 0, 1, null, state);
      for (const w of fit.weapons) {
        const key = C.AMMO_OF[w.type];
        if (!key || !w.ammoCost || state.res[key] > 0) armed = true;
        else missing.add(C.AMMO_CN[w.type]);
      }
    }
    const names = [...missing].join("、");
    return {
      blocked: missing.size > 0 && !armed,
      message: !names ? "" : names + (armed ? "已耗尽，部分武器无法开火。" : "已耗尽，编队无法开火。")
        + "请到「舰基 → 制造车间 → 弹药」补充。"
    };
  }
  function raidAmmoHint(ids) {
    const status = raidAmmoStatus(ids);
    return status.message ? '<div class="ds-warn" role="status">' + esc(status.message) + '</div>' : "";
  }
  function checkRaidAmmo(ids) {
    const status = raidAmmoStatus(ids);
    if (!status.blocked) return true;
    refreshRaidDlg();
    toast(status.message);
    return false;
  }

  function raidDispatchBody() {
    const nodeId = raidSel.nodeId;
    const raid = (Data.Raids && Data.Raids.raidAt) ? Data.Raids.raidAt(state.starMap, nodeId) : null;
    if (!raid) return "<div class='dim'>目标星系不存在。</div>";
    // ★ 死亡空间：顶部两个标签；切换只重建 body，不关浮层
    const dsTab = raidDlgTab === "ds";
    const tabsHtml = '<div class="raid-tabs">'
      + '<button class="raid-tab' + (dsTab ? "" : " on") + '" data-raidtab="belt">海盗星带</button>'
      + '<button class="raid-tab' + (dsTab ? " on" : "") + '" data-raidtab="ds">死亡空间</button>'
      + "</div>";
    // ★ 12-04 精英难度：本据点独立（nodeId），海盗星带/死亡空间两 tab 共用一档。
    //   选择即时写入 state.combatDifficulty[nodeId] 并重建该据点逐敌血量（满血值变了）。
    const diff = ((state.combatDifficulty || {})[nodeId] === 2) ? 2 : 0;
    const diffHtml = '<div class="raid-diff-row">'
      + '<span class="raid-diff-label">战斗难度</span>'
      + '<div class="raid-diff-btns">'
      + '<button class="raid-diff-btn' + (diff === 0 ? " on" : "") + '" data-raiddiff="0">普通</button>'
      + '<button class="raid-diff-btn' + (diff === 2 ? " on" : "") + '" data-raiddiff="2">精英</button>'
      + '<button class="raid-diff-btn" disabled title="敬请期待">地狱（暂未开放）</button>'
      + '</div>'
      + '<div class="raid-diff-preview">' + (diff === 2
        ? '精英：敌 HP <i>×1.5</i> · 伤害 <i>×1.5</i> · 闪避 <i>×1.3</i> · 燃料 <i>×1.5</i> · 掉率 <i>×1.2</i> · 经验 <i>×1.5</i>'
        : '标准敌人强度 · 无额外加成') + '</div>'
      + '</div>';
    // 战斗增强剂（2026-12-12）：战斗组 2 槽（武器伤害 / 维修量），只在有战斗在岗时消耗。
    // 槽状态全宇宙共用一份，浮层只做装卸，不按据点各存一套。
    const bstHtml = boosterGroupHtml("combat");
    if (dsTab) return tabsHtml + diffHtml + bstHtml + raidDeathspaceBody(nodeId, raid) + raidDropPreviewHtml(nodeId, true);
    return tabsHtml + diffHtml + bstHtml + raidBeltBody(nodeId, raid) + raidDropPreviewHtml(nodeId, false);
  }

  // ★ 2026-12-04 掉落预览（照 1 代 combat-drop-preview 折叠面板的形态）：
  //   数据全部来自 Engine.Combat.combatDropPreview，与真实结算同常量，UI 不自己算概率。
  //   折叠时不渲染（details 关闭即不写 innerHTML），避免每次 refreshRaidDlg 都重算一遍。
  function raidDropPreviewHtml(nodeId, dsTab) {
    const CP = (Engine.Combat && Engine.Combat.combatDropPreview) ? Engine.Combat.combatDropPreview : null;
    if (!CP) return "";
    const pv = CP(state, nodeId, dsTab ? "ds" : "belt");
    const head = '<summary><span class="rdp-title">掉落预览</span>'
      + '<span class="rdp-sub">' + (pv && pv.valid
        ? (pv.mode === "ds" ? "死亡空间 · 与实收同一张表" : "海盗星带 · 与实收同一张表")
        : "数据不可用") + '</span></summary>';
    let body = "";
    const pct = function (v) {
      if (v == null) return '<i class="rdp-na">—</i>';
      const n = Number(v) || 0;
      if (n <= 0) return '<i class="rdp-no">无</i>';
      const p = n * 100;
      const s = p >= 10 ? p.toFixed(0) : p >= 1 ? p.toFixed(1) : p.toFixed(2);
      return s + "%";
    };
    const num = function (v, d) {
      const n = Number(v) || 0;
      return (Math.round(n * Math.pow(10, d)) / Math.pow(10, d)).toString();
    };
    // 货柜尺寸（c.cargoMix 来自 Engine.Cargo.cargoMixOf，与结算同一张表）：
    //   单元格只放尺寸字母（窄屏不能塞完整比例），完整比例放表下说明行。
    const mixText = function (mix) {
      if (!mix || !mix.sizes || !mix.sizes.length) return "—";
      return mix.sizes.map(function (s) { return s.size + " " + Math.round((Number(s.weight) || 0) * 100) + "%"; }).join(" + ");
    };
    // ★ 12-12 掉落预览可点（照 1 代 combat-render.js:1263-1278 的 `.drop-row[data-drop-id]` → 物品卡）：
    //   预览的每一项都是真实物资，玩家必须能点开看「这是什么、拿去干什么、货柜里有什么」。
    //   点击走 document 级委托（见 handle 注册处），卡片走 openWhDetail —— 全仓唯一物品卡出口。
    const itemLink = function (inner, key) {
      if (!key) return inner;
      return '<b class="rdp-link" data-item="' + esc(key) + '">' + inner + '</b>';
    };
    // 概率格可点：概率为 0 / 无该通道时保持纯文本（不给「点了没反应」的假链接）。
    const pctLink = function (v, key) {
      const s = pct(v);
      if (v == null || !(Number(v) > 0)) return s;
      return itemLink(s, key);
    };
    if (!pv || !pv.valid) {
      body = '<div class="rdp-note warn">⚠ 本据点没有可预览的掉落表（' + esc(pv ? (pv.reason || "unknown") : "engine-missing") + '）。</div>';
      return '<details class="raid-drop-preview">' + head + body + '</details>';
    }

    if (pv.mode === "belt") {
      // ★ 12-04：星币/战术材料改回 1 代逐杀口径后，「每波」不再是有效单位。
      //   面板主口径改成「每轮 20 波期望」，下面再按舰种列出每艘敌舰的确定收益。
      body += '<div class="rdp-group-title">每轮期望（' + pv.perRound.waves + ' 波，逐杀结算）</div>'
        + '<table class="rdp-table"><thead><tr><th>项目</th><th>每轮 ' + pv.perRound.waves + ' 波</th></tr></thead><tbody>';
      if (pv.perRound.credits == null) {
        body += '<tr><td colspan="2"><i class="rdp-na">编队池数据缺失，无法折算</i></td></tr>';
      } else {
        const k = pv.perRound.kills;
        body += '<tr><td>星币</td><td><b>' + fmt(pv.perRound.credits) + '</b></td></tr>'
          + '<tr><td>' + itemLink(esc(resName(pv.tacticKey)), pv.tacticKey) + '</td><td><b>' + num(pv.perRound.tacticQty, 1) + '</b> 件</td></tr>'
          + '<tr><td class="rdp-sub-cell" colspan="2">按 ' + num(k.normal, 1) + ' 艘普通 · ' + num(k.elite, 1) +
          ' 艘精英 · 1 艘首领折算</td></tr>';
      }
      body += '</tbody></table>'
        + '<div class="rdp-dim">星币已含悬赏倍率 ×' + num(pv.iskMult, 2) + '、战利品协议 ×' + num(pv.bountyMult, 2)
        + (pv.elite ? '、精英难度 ×' + num(pv.dropMult, 2) : '') + ' 与当前在岗成员的信用加成。</div>';

      body += '<div class="rdp-group-title">每次击杀（星币为实数，战术材料为期望件数）</div>'
        + '<table class="rdp-table"><thead><tr><th>敌舰</th><th>星币</th><th>战术材料</th></tr></thead><tbody>';
      for (const c of pv.channels) {
        body += '<tr' + (c.kind === "boss" ? ' class="rdp-boss"' : '') + '><td>' + esc(c.label) + '</td>'
          + '<td>' + fmt(c.credits) + '</td>'
          + '<td>' + (Number(c.tactic) > 0 ? itemLink(num(c.tactic, 2) + ' 件', pv.tacticKey) : num(c.tactic, 2) + ' 件') + '</td></tr>';
      }
      body += '</tbody></table>';

      body += '<div class="rdp-group-title">逐杀稀有掉落（每次击杀该类型敌舰的期望）</div>'
        + '<table class="rdp-table"><thead><tr><th>敌舰</th><th>潜能芯片</th><th>加密数据</th><th>静默蓝图</th><th>货柜</th><th>副本密钥</th></tr></thead><tbody>';
      for (const c of pv.channels) {
        // 货柜：尺寸字母本身就是链接（每个尺寸一张卡，1 代按尺寸分行、各自可点）
        let cargoCell = pct(c.cargo);
        if (c.cargoMix && c.cargoMix.sizes && c.cargoMix.sizes.length) {
          cargoCell += '<span class="rdp-mix">' + c.cargoMix.sizes.map(function (s) {
            return itemLink(esc(s.size), "cargo_" + s.size);
          }).join("/") + '</span>';
        }
        body += '<tr' + (c.kind === "boss" ? ' class="rdp-boss"' : '') + '><td>' + esc(c.label) + '</td>'
          + '<td>' + pctLink(c.chip, "chip_unknown") + '</td>'
          + '<td>' + pctLink(c.enc, pv.enc && pv.enc.key) + '</td>'
          + '<td>' + pct(c.bp) + '</td>'
          + '<td>' + cargoCell + '</td>'
          + '<td>' + pctLink(c.ticket, pv.ticket && pv.ticket.key) + '</td></tr>';
      }
      body += '</tbody></table>';
      // ★ 12-12：货柜尺寸构成。掉率只看 kind，**尺寸看敌舰船级**（1 代 ENEMY_CARGO_CLASS 按模板 key 查），
      //   两者正交；只显示掉率会让玩家完全看不出「本档掉多大」，故在表下一行列出。
      const mixes = [];
      for (const c of pv.channels) {
        if (c.cargoMix) mixes.push(esc(c.label) + " " + mixText(c.cargoMix));
      }
      if (mixes.length) body += '<div class="rdp-dim">货柜尺寸：' + mixes.join(" · ") + '</div>';
      const meta = [];
      if (pv.enc && pv.enc.key) meta.push("加密数据：" + itemLink('<b>' + esc(resName(pv.enc.key)) + '</b>', pv.enc.key));
      // 静默蓝图是「一池多件随机」——总概率在表格里，池子在这里摊开（1 代 signatureDrop 同款）
      if (pv.bpPool && pv.bpPool.length) {
        body += '<div class="rdp-dim">静默蓝图池（' + pv.bpPool.length + ' 件 · 点名称看成品）：'
          + pv.bpPool.map(function (b) { return itemLink(esc(b.name), "blueprint:" + b.id); }).join(" / ")
          + '</div>';
      }
      if (pv.ticket && pv.ticket.name) meta.push("副本密钥：" + itemLink('<b>' + esc(pv.ticket.name) + '</b>', pv.ticket.key));
      if (meta.length) body += '<div class="rdp-dim">' + meta.join(" · ") + '</div>';
      // ★ 12-12：另两条「只吃精英/首领」的通道（1 代 gearDrops 生产许可、外环 specialDrops 暗质晶核），
      //   逐杀表那 6 列放不下，单列一组 —— 名字可点开物品卡（照 1 代 drop-row 交互）。
      const extra = [];
      if (pv.lic && pv.lic.key) extra.push({ key: pv.lic.key, name: resName(pv.lic.key), e: pv.lic.elite, b: pv.lic.boss });
      if (pv.morph && pv.morph.key) extra.push({ key: pv.morph.key, name: resName(pv.morph.key), e: pv.morph.elite, b: pv.morph.boss });
      // ★ 12-13 空间站核心（宇宙奇珍）：全游戏唯一 —— 已持有时不给概率，直接标「已持有」，
      //   否则玩家会以为还能再刷一枚（真掉落里 cosmicCoreDropOf 已锁死）。
      if (pv.cosmic && pv.cosmic.key) extra.push({ key: pv.cosmic.key, name: resName(pv.cosmic.key), e: pv.cosmic.elite, b: pv.cosmic.boss, owned: pv.cosmic.owned, cosmic: true });
      // ★ 12-13 B 组排队深度奇珍（band1-3，同 band 可能多枚）：唯一性锁定同 A 组。
      if (pv.qcore && pv.qcore.length) {
        for (const q of pv.qcore) {
          if (q && q.key) extra.push({ key: q.key, name: resName(q.key), e: q.elite, b: q.boss, owned: q.owned, cosmic: true });
        }
      }
      if (extra.length) {
        body += '<div class="rdp-group-title">其它掉落（每艘精英 / 首领各掷一次）</div>'
          + '<table class="rdp-table"><thead><tr><th>物品</th><th>精英</th><th>首领</th></tr></thead><tbody>';
        for (const x of extra) {
          body += '<tr><td>' + itemLink(esc(x.name), x.key) + (x.cosmic ? ' <i class="rdp-no">唯一</i>' : '') + '</td>'
            + (x.owned
              ? '<td colspan="2"><b>已持有</b> · 不再掉落</td>'
              : '<td>' + pct(x.e) + '</td><td>' + pct(x.b) + '</td>')
            + '</tr>';
        }
        body += '</tbody></table>';
      }
      body += '<div class="rdp-note">货柜基础掉率可被「打捞臂」放大，上限 50%。'
        + (pv.rareDropMult > 1 ? '免广权益：稀有战斗掉落率 ×' + num(pv.rareDropMult, 2) + '，表内已含。' : '')
        + (pv.elite ? '精英难度：<b>全部掉落通道 + 星币 + 战术材料均 ×' + num(pv.dropMult, 2) + '</b>（1 代 getEliteDropMult 同口径），表内数值已含该倍率。' : '')
        + '安等 ' + (Data.StarMap && Data.StarMap.bandSecLabel ? Data.StarMap.bandSecLabel(pv.band) : ("band" + pv.band)) + (pv.enc ? '' : '：本安等不掉加密数据') + '。</div>';
    } else {
      body += '<div class="rdp-group-title">' + esc(pv.site.name) + ' · ' + pv.site.dedTier + '/10 · ' + pv.site.maxWave + ' 层</div>'
        + '<table class="rdp-table"><thead><tr><th>项目</th><th>数值</th></tr></thead><tbody>'
        + '<tr><td>每层功勋</td><td>' + num(pv.lp.perWave, 0) + ' 🎖</td></tr>'
        + '<tr><td>全通奖励</td><td>' + num(pv.lp.clear, 0) + ' 🎖</td></tr>'
        + '<tr><td>每本合计</td><td><b>' + num(pv.lp.perBook, 0) + ' 🎖</b></td></tr>'
        + (pv.ticket ? '<tr><td>通行密钥</td><td>' + esc(pv.ticket.name || pv.ticket.key) + ' · 持有 ' + Math.floor(pv.ticket.have) + '</td></tr>' : '')
        + '</tbody></table>';

      body += '<div class="rdp-group-title">逐层掉落（每层击破 BOSS 时结算）</div>'
        + '<table class="rdp-table"><thead><tr><th>层</th><th>首领</th><th>' + esc(pv.cores.label || "校准核心") + '</th></tr></thead><tbody>';
      for (let i = 0; i < pv.waves.length; i++) {
        const w = pv.waves[i];
        body += '<tr><td>' + (i + 1) + '</td><td>' + esc(w.name) + '</td><td>' + pct(w.coreChance) + '</td></tr>';
      }
      body += '</tbody></table>';
      const notes = [];
      notes.push("每本期望核心 " + num(pv.cores.sum, 2) + " 件");
      notes.push("协议 " + pct(pv.protocol.chance) + "/层（每本期望 " + num(pv.protocol.expected, 2) + " 件）");
      if (pv.titan) {
        const parts = Object.keys(pv.titan).map(function (k) { return esc(resName(k)) + " ×" + pv.titan[k]; });
        notes.push("泰坦材料（每本清场固定）：" + parts.join(" · "));
      }
      for (const p of pv.probes) {
        notes.push(esc(resName(p.probe)) + "：首领 " + pct(p.bossChance) + " / 普通 " + pct(p.normalChance) + "（每次 ×" + p.qty + "）");
      }
      body += '<div class="rdp-dim">' + notes.join("<br>") + '</div>';
      body += '<div class="rdp-note">副本内不结算星币与货柜，产出集中在功勋、核心、协议' + (pv.titan ? '与泰坦材料' : '') + '。'
        + (pv.rareDropMult > 1 ? '免广权益：稀有战斗掉落率 ×' + num(pv.rareDropMult, 2) + '，表内已含。' : '')
        + (pv.elite ? '精英难度已开：敌舰更强，<b>核心/协议掉落率 ×' + num(pv.dropMult, 2) + '</b>（表内已含）。' : '') + '</div>';
    }
    return '<details class="raid-drop-preview">' + head + body + '</details>';
  }

  // 与战斗结算一致：输出武装 = 装配武器 或 已部署带伤害的攻击无人机。
  // 非攻击无人机（维修/干扰/打捞）不提供输出，但在小队作战中真实生效，允许随队出战。
  // 门禁在「全队至少一件输出武装」，不逐船拦截：combat.js:1167 的 hasWeapon 也是全队合计。
  function raidOffense(m) {
    if (!m || m.destroyed || m.pendingHull) return null;
    const ws = Engine.Combat.weaponSkillOf(m, state);
    if (ws) return (SKILL_CN[ws.key] || ws.key) + " L" + ws.level;
    const wing = Engine.Drones?.active?.(state, m);
    return wing?.parts?.some(p => p.damage > 0 && p.count > 0) ? "战斗无人机" : null;
  }
  function raidSupportLabel(m) {
    const wing = Engine.Drones?.active?.(state, m);
    const roles = [];
    for (const p of wing?.parts || []) {
      if (p.damage > 0) roles.push("攻击无人机");
      if (p.repair > 0) roles.push("维修无人机");
      if (p.jam > 0 || p.mark > 0) roles.push("干扰无人机");
      if (p.loot > 0) roles.push("打捞无人机");
    }
    return [...new Set(roles)].join(" / ") || null;
  }
  function raidRoleLabel(m) {
    return raidOffense(m) || raidSupportLabel(m) || "无输出";
  }
  function raidSelectable(m) {
    return !!(m && !m.destroyed && !m.pendingHull && !(m.assignment && m.assignment.mode));
  }
  // #83（2027-01-01）：据点/副本派遣选船列表排除非战斗船——工业 11 型（industrial_*，含拓岩/捕云两型护卫）
  // 与考古 5 型（archaeology_*）。舰种口径走 Data.Ships.shipTypeOf（与装备舰种门禁同一出口）。
  // 只筛船型不筛装配：战斗舰没装武器仍显示（带「无输出」），工业船装了武器也不出现在战斗派遣里。
  function raidCombatHull(m) {
    const inst = (Data.Ships.shipInstanceOf) ? Data.Ships.shipInstanceOf(state, m) : null;
    const shipId = (inst && inst.shipId) || m.shipId;
    const t = (Data.Ships.shipTypeOf) ? Data.Ships.shipTypeOf(shipId) : "";
    return t.indexOf("industrial_") !== 0 && t.indexOf("archaeology_") !== 0;
  }
  function showNoOffenseBox() {
    infoBox({
      kicker: "NO OFFENSE / 编队无输出",
      title: "编队没有输出武装，无法开火",
      lines: [
        "战斗伤害 100% 来自装配武器或已部署的攻击无人机；维修、干扰、打捞无人机只提供辅助，不会造成伤害。",
        "方式一：到「舰队」给至少一名成员装配武器（并确认弹药充足）。",
        "方式二：到「制造车间 → 无人机」制造攻击无人机（如黄蜂），再到「舰队 → 无人机舱」部署。"
      ],
      okText: "返回调整"
    });
  }
  function raidRosterHtml(sel, here, hereLabel) {
    // 行渲染抽成局部函数：主列表与底部「无输出折叠区」共用同一套行样式与选中态。
    const rowHtml = function (m, cl, picked) {
      // 当前状态标签：本据点/本副本 / 别处任务 / 待命
      let stTag = "";
      if (here.indexOf(m.id) >= 0) stTag = '<span class="tag good">' + (hereLabel || "本据点") + "</span>";
      else if (m.assignment) stTag = '<span class="tag warn">' + jobName(m.assignment.type, m.assignment) + "·" +
        esc((Data.StarMap.nodeById(state.starMap, m.assignment.nodeId) || {}).name || "") + "</span>";
      return '<div class="row raid-pick' + (picked ? " on" : "") + '" data-act="raidPick:' + m.id + '">' +
        '<span>' + (picked ? "◉ " : "○ ") + esc(m.name) + " · " + esc(memberShipDispName(m) || "未知舰船") + ' <span class="dim">' + cl + "</span>" + "</span>" +
        "<span>" + stTag + "</span></div>";
    };
    let html = '<div class="squad-roster">';
    let count = 0;
    const noOffense = [];
    for (const m of state.members) {
      if (!raidSelectable(m)) continue;
      if (!raidCombatHull(m)) continue;
      const cl = raidRoleLabel(m);
      // #84（2027-01-01）：主列表恢复 0.9.1 及以前的「有输出武装才显示」口径（670b3bf 改版选船列表时丢失）。
      // 无输出船（纯辅助航母 / 未装武器战斗舰）收进底部折叠区仍可选中随队——上阵能力（#66 修复）不回退，
      // 门禁只在「全队合计至少一件输出武装」（combat.js:1167 hasWeapon），无输出船随队合法。
      if (!raidOffense(m)) { noOffense.push(rowHtml(m, cl, sel.indexOf(m.id) >= 0)); continue; }
      count++;
      html += rowHtml(m, cl, sel.indexOf(m.id) >= 0);
    }
    if (noOffense.length) {
      html += '<details class="raid-drop-preview raid-support-row"><summary>无输出舰船 · ' + noOffense.length
        + '（默认收起，可随队：维修 / 干扰 / 打捞无人机照常生效）</summary>'
        + noOffense.join("") + '</details>';
    }
    if (!count && !noOffense.length) html += '<div class="dim">暂无可派遣成员（工业船与考古船不出现在战斗派遣列表）。请到「舰队」装配武器，或在「制造车间 → 无人机」制造无人机（黄蜂=攻击，萤火虫=维修，干扰蜂=干扰）后，到「舰队 → 无人机舱」部署。</div>';
    return html + "</div>";
  }

  function raidBeltBody(nodeId, raid) {
    const pf = (Data.Factions && Data.Factions.factionById) ? Data.Factions.factionById(raid.faction) : null;
    const cap = Engine.Combat.squadCapacity(state);
    const sel = raidSel.ids;
    const here = raidFighting(nodeId).map(m => m.id);

    let html = raidKeyArtHtml(nodeId, raid, here.length > 0);
    html += raidOverviewHtml(raid, pf ? pf.name : raid.faction, sel.length, cap);
    html += '<div class="raid-select-heading"><b>选择参战舰船</b><span>已选 ' + sel.length + ' / ' + cap +
      ' · 确认后本据点人员按此名单重设</span></div>';
    html += raidRosterHtml(sel, here, "本据点") + raidAmmoHint(sel);
    html += '<div class="raid-actions">' +
      '<button class="sm primary" data-act="raidCommit:' + nodeId + '"' + (sel.length ? "" : " disabled") + ">确认派遣</button>" +
      '<button class="sm ghost" data-raidclose="1">取消</button></div>';
    html += '<div class="raid-dispatch-note">确认派遣后，所选成员会先撤离原岗位。</div>';
    return html;
  }

  // ★ 死亡空间面板：本星系按 band+势力恰好 1 个副本（12 星域映射），有钥匙即可进入。
  function raidDeathspaceBody(nodeId, raid) {
    const DS = Engine.DeathSpace;
    if (!DS || !Data.DeathSpace) return "<div class='dim'>死亡空间引擎未就绪。</div>";
    DS.ensure(state);
    const site = DS.siteForNode(state, nodeId);
    const node = Data.StarMap.nodeById(state.starMap, nodeId);
    let html = '<div class="ds-head"><b>死亡空间 · 深渊信标</b><span>' + esc((node && node.name) || "") + '</span></div>';
    if (!site || site.band === 0) {
      html += '<div class="ds-empty">本星带无对应死亡空间（先驱 10/10 暂未开放）。</div>';
      return html;
    }
    const have = DS.ticketCount(state, site.ticket);
    const reserve = DS.reserveOf(state);
    const run = state.dsRuns && state.dsRuns[nodeId];
    const fullLp = (site.waveLp || 1) * site.waves.length + (site.clearLpBonus || 0);
    const rarities = [site.coreMaterial, site.protocolMaterial].filter(Boolean);
    // 泰坦原矿固定产出（2026-11-29，仅 8/10、10/10）：让玩家在进本前就看到能拿什么
    const toDrop = (DS.TITAN_ORE_DROP && site.dedTier) ? DS.TITAN_ORE_DROP[site.dedTier] : null;
    const toLine = toDrop
      ? Object.keys(toDrop).map(k => resName(k) + " ×" + toDrop[k]).join(" · ") + "（每本清场固定）"
      : null;

    html += '<div class="ds-card">'
      + '<div class="ds-card-title">' + esc(site.name) + '<span class="ds-tier">' + esc(site.dedTier ? site.dedTier + "/10" : "") + '</span></div>'
      + '<div class="ds-card-sub">' + site.maxWave + ' 层 · 每层 ' + (site.waveLp || 1) + ' 🎖 · 全通共 ' + fullLp + ' 🎖</div>'
      + '<div class="ds-card-sub">钥匙 <b>' + esc(site.ticketName || site.ticket) + '</b> ×' + have + '（保留 ' + reserve + '）</div>'
      + '<div class="ds-card-sub">稀有掉落：' + (rarities.length ? esc(rarities.map(k => resName(k)).join("、")) : "—") + '</div>'
      + (toLine ? '<div class="ds-card-sub">泰坦材料：' + esc(toLine) + '</div>' : '');
    if (run) {
      html += '<div class="ds-running">解析中 · 第 ' + run.wave + ' / ' + site.maxWave + ' 层'
        + '<span class="dim">（自动续本，每本回血）</span></div>'
        + '<div class="ds-card-sub">本场通关 ' + fmt(run.clears || 0) + ' 次 · 累计清理 ' + fmt((run.clears || 0) * site.waves.length + run.wave - 1) + ' 层</div>'
        + (state.dsStalled && state.dsStalled.nodeId === nodeId
          ? '<div class="ds-warn">⚠ ' + (state.dsStalled.reason === "combat"
            ? '当前配装预计无法通关，副本暂停；强化后可继续或撤离。'
            : '燃料不足，副本已停火；补足燃料后自动继续。') + '</div>' : '')
        + '<div class="raid-actions"><button class="sm ghost" data-dsleave="' + nodeId + '">撤离（不返还密钥）</button></div>';
    } else {
      const chk = DS.canEnter(state, nodeId);
      const cap = Engine.Combat.squadCapacity(state);
      const sel = raidSel.ids;
      const here = state.members.filter(m => m.assignment && m.assignment.nodeId === nodeId
        && m.assignment.mode === "deathspace").map(m => m.id);
      html += '<div class="raid-select-heading"><b>选择参战成员</b><span>已选 ' + sel.length + ' / ' + cap
        + ' · 进入后从原岗位撤离，出本回原岗位</span></div>';
      html += raidRosterHtml(sel, here, "本副本") + raidAmmoHint(sel);
      html += '<div class="raid-actions"><button class="sm primary" data-dsenter="' + nodeId + '"'
        + (chk.ok && sel.length ? "" : " disabled") + '>进入死亡空间 · 消耗 1 密钥</button></div>';
      if (!chk.ok) html += '<div class="ds-warn">' + esc(chk.reason || "") + '</div>';
      else if (!sel.length) html += '<div class="ds-warn">请先选择参战成员</div>';
    }
    html += '</div>';
    html += '<div class="ds-reserve"><label>密钥保留阈值 <input type="number" min="0" max="99" value="' + reserve
      + '" data-dsreserve="1" class="ds-reserve-input"></label>'
      + '<span class="dim">自动续本不会刷低于此值</span></div>';
    html += '<div class="raid-dispatch-note">与星带派遣各自独立选人；一人同一时刻只执行一份任务，进入后所选成员撤离原岗位，出本后回原岗位。战损修好后回普通星带，不自动重进副本、不返还密钥。密钥由据点精英 / BOSS 按 5% 掉落；死亡空间内部不产出密钥。</div>';
    return html;
  }

  function refreshRaidDlg() {
    const body = document.getElementById("raid_dlg_body");
    if (body) body.innerHTML = raidDispatchBody();
  }

  function openRaidDispatch(nodeId, preId) {
    closeRaidDispatch();
    const raid = (Data.Raids && Data.Raids.raidAt) ? Data.Raids.raidAt(state.starMap, nodeId) : null;
    if (!raid) { toast("目标星系不存在"); return; }
    // 默认选中本据点现有参战者；若从成员卡点进来，把那个人也预选上
    const ids = raidFighting(nodeId).filter(raidSelectable).map(m => m.id);
    if (preId && state.members.find(m => m.id === preId)?.pendingHull) {
      toast("未绑定舰船，无法参战。请先到「舰队」绑定舰船。");
      preId = null;
    }
    if (preId && !raidSelectable(state.members.find(m => m.id === preId))) {
      toast("该成员正在执行其它副本任务，无法加入当前编队"); preId = null;
    }
    if (preId && ids.indexOf(preId) < 0) {
      const cap = Engine.Combat.squadCapacity(state);
      if (ids.length < cap) ids.push(preId);
    }
    raidSel = { nodeId: nodeId, ids: ids };
    const el = document.createElement("div");
    el.className = "wh-detail-mask recruit-hub-mask";
    el.tabIndex = -1;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "据点派遣");
    el.innerHTML = '<div class="wh-detail recruit-hub raid-dispatch">'
      + '<div class="npc-terminal-bar"><span><i></i> 据点派遣 <b>/ RAID DISPATCH</b></span><span>编制上限 '
      + Engine.Combat.squadCapacity(state) + ' 人</span></div>'
      + '<button class="whd-x" data-raidclose="1" aria-label="关闭">✕</button>'
      + '<div id="raid_dlg_body">' + raidDispatchBody() + '</div>'
      + "</div>";
    document.body.appendChild(el);
    el.addEventListener("click", function (ev) {
      const tabBtn = ev.target.closest("[data-raidtab]");
      if (tabBtn) {
        raidDlgTab = tabBtn.getAttribute("data-raidtab");
        refreshRaidDlg();
        return;
      }
      const diffBtn = ev.target.closest("[data-raiddiff]");
      if (diffBtn && !diffBtn.disabled) {
        const dv = Number(diffBtn.getAttribute("data-raiddiff")) || 0;
        const nid = raidSel && raidSel.nodeId;
        if (nid) {
          state.combatDifficulty = state.combatDifficulty || {};
          if (dv === 2) state.combatDifficulty[nid] = 2;
          else delete state.combatDifficulty[nid];
          // 满血值变了 → 重建本据点逐敌状态（死亡空间独立键一并清，避免跨难度残留血量）
          if (state.combatEnemies) {
            delete state.combatEnemies[nid];
            delete state.combatEnemies["ds@" + nid];
          }
          toast(dv === 2 ? "本据点已切换为精英难度" : "本据点已切换为普通难度");
          refreshRaidDlg();
        }
        return;
      }
      const enterBtn = ev.target.closest("[data-dsenter]");
      if (enterBtn) {
        const dsNodeId = enterBtn.getAttribute("data-dsenter");
        const dsIds = raidSel?.ids || [];
        if (!dsIds.some(id => raidOffense(state.members.find(m => m.id === id)))) {
          showNoOffenseBox();
          return;
        }
        if (!checkRaidAmmo(dsIds)) return;
        const r = Engine.DeathSpace.enter(state, dsNodeId, raidSel ? raidSel.ids : []);
        toast(r.ok ? "已进入 " + r.site.name : (r.reason || "无法进入"));
        // 12-20 进副本后自动切到该星系页：combatFocus 才会指向该节点、走逐波真仿真并显示交火。
        // 否则停在星图页 → 闭式折叠不产生逐敌状态，面板只剩「解析中」且看起来不打架。
        if (r.ok) {
          curSystem = dsNodeId;
          tab = "system";
          renderTabs();
          renderView();
        }
        refreshRaidDlg();
        return;
      }
      const leaveBtn = ev.target.closest("[data-dsleave]");
      if (leaveBtn) {
        Engine.DeathSpace.leave(state, leaveBtn.getAttribute("data-dsleave"), "主动撤离");
        toast("已撤离死亡空间（密钥不返还）");
        refreshRaidDlg();
        return;
      }
      if (ev.target.closest("[data-raidclose]")) { closeRaidDispatch(); return; }
      if (!ev.target.closest(".wh-detail")) closeRaidDispatch();
    });
    el.addEventListener("change", function (ev) {
      if (ev.target && ev.target.hasAttribute("data-dsreserve")) {
        Engine.DeathSpace.setReserve(state, ev.target.value);
        if (Persistence) Persistence.save(state); else Core.save(state);
        refreshRaidDlg();
      }
    });
    raidDlgEl = el;
  }

  function closeRaidDispatch() {
    if (raidDlgEl) { raidDlgEl.remove(); raidDlgEl = null; }
    raidSel = null;
  }

  function hpBar(kind, cur, max, label) {
    const pct = Math.max(0, Math.min(100, max ? cur / max * 100 : 0));
    return '<div class="hp-row"><span class="hp-lab">' + label + '</span>'
      + '<span class="hp-track"><span class="hp-fill ' + kind + '" style="width:' + pct.toFixed(1) + '%"></span></span>'
      + '<span class="hp-num">' + Math.round(cur) + '</span></div>';
  }

  function jobName(t, a) {
    // 舰队泊位双岗位要在成员状态里区分（2026-12-07）：否则两个人都显示「驻舱中」。
    if (t === "station" && a && a.slotType === "dock")
      return (a.duty === "logistics") ? "星际物流" : "维修整备";
    return { mine: "采矿中", explore: "探索中", combat: "作战中", train: "演训中", logistics: "物流调度", station: "驻舱中" }[t] || t;
  }

  // ---------- 科技树（引擎 Engine.Tech，数据 Data.Tech）----------
  // 布局 / 连线 / 状态判定整套照搬 1 代研究树（EVE-IDLE js/ui/shell-render.js:3324 RT_LAYOUT、
  // 3339 buildResearchTreeModel、3615 renderResearchNodeHtml、3635 renderResearchTree）。
  // 只有两处不同：① 列 = 分类（1 代 = 时代 era）；② 研究队列独立显示在树下方，
  // 节点本身只标记当前研究项；研究完成后自动衔接队首。
  // ⚠️ 别把「方块里的三行」改成卡片：1 代的方块就是 name / 状态行 / 效果行 + 等级 pip 四层。
  const RT = { COL_X0: 20, COL_W: 252, BOX_W: 198, BOX_H: 80, TOP: 92, ROW_H: 112, PAD_B: 30,
               PACK_GAP: 34, PACK_HEAD_H: 34 };   // PACK_* = 分区（多棵科技树）之间的间距与区标题条高度
  const RT_EDGE_COLOR = { met: "#4fc4d3", unmet: "#2b4350" };
  let techDetailId = null;   // 详情弹窗当前打开的科技 id（null = 关闭）

  function fmtSpan(sec) {
    const s = Math.max(0, Math.round(sec));
    if (s < 60) return s + " 秒";
    const m = Math.floor(s / 60), h = Math.floor(m / 60);
    if (m < 60) return m + " 分" + (s % 60 ? " " + (s % 60) + " 秒" : "");
    return h + " 时" + (m % 60 ? " " + (m % 60) + " 分" : "");
  }
  function fmtClock(ts) {
    const d = new Date(ts), p = n => (n < 10 ? "0" + n : "" + n);
    return p(d.getHours()) + ":" + p(d.getMinutes());
  }

  // 只读模型：一条功能线（战斗内可再按三棵子树筛选）→ { line, nodes(带 x/y), edges, cols, width, height }，不写 state
  // 2026-12-04 用户拍板：科技页由「一张画布堆两棵树」改成「功能线标签页」。
  //   · 每条线内部**按前置深度分层**（列号 = tier），与 1 代按 era 分列同构：
  //     era0 在最左、前置从左流向右，1 代 shell-render.js 的列序也是这个流向。
  //   · 跨线前置（如 作战理论 ← 系统工程）不在本线画连线 —— 画了会从画布外飞进来；
  //     详情面板照旧逐条列出前置与当前等级。
  //   · 手机端不用这套坐标（见 rtFlowHtml），这里算出来只服务 PC。
  let techLineKey = "foundation";  // 初次进入先显示可研究的基础科技；切换后重绘保留
  let techTreeKey = "attack";      // 「战斗」分类内的三棵子树
  let rtNarrowBound = false;

  function rtIsNarrow() { return typeof window !== "undefined" && window.innerWidth <= 720; }

  function techLineModel(key, treeKey) {
    const T = Data.Tech;
    const line = (T && T.lineDef) ? T.lineDef(key) : null;
    const views = Engine.Tech.list(state, gameNow())
      .filter(v => ((T && T.lineOf) ? T.lineOf(v.node) : "combat") === key)
      .filter(v => key !== "combat" || !treeKey || !T || !T.combatTreeKeysOf || T.combatTreeKeysOf(v.node).indexOf(treeKey) >= 0);
    const memo = {};
    // 先算出每条节点的原始深度，再**压缩空层**：
    //   跨线前置会把某些节点顶到 tier 1，若本线没有 tier 0 的根，第一列就空了。
    //   空列在画布上是一整条「后续版本开放」的假象，手机端还会让「第 1 层」跳号。
    //   压缩后层号 = 用到的深度按升序重编号，语义仍是「前置先后」，位置连续。
    const rawTiers = [];
    for (const v of views) {
      v.rawTier = (T && T.tierOf) ? T.tierOf(v.node, memo) : 0;
      if (rawTiers.indexOf(v.rawTier) < 0) rawTiers.push(v.rawTier);
    }
    rawTiers.sort((a, b) => a - b);
    const tierMap = {};
    rawTiers.forEach((t, i) => { tierMap[t] = i; });
    let maxTier = 0;
    for (const v of views) {
      const explicitLayer = Number(v.node && v.node.treeLayer);
      const tv = Number.isInteger(explicitLayer) && explicitLayer > 0
        ? explicitLayer - 1
        : (tierMap[v.rawTier] || 0);
      v.tier = tv;
      if (tv > maxTier) maxTier = tv;
    }
    const cols = views.length ? maxTier + 1 : 1;
    const nodes = [];
    const byId = {};
    const rowCursor = {};
    const occupiedRows = {};
    const assignedRows = {};
    // 预占显式行号，再给其他节点分配首个空位，避免数据顺序覆盖手工避让的位置。
    for (const v of views) {
      const row = Number(v.node && v.node.treeRow);
      if (!Number.isInteger(row) || row < 0) continue;
      const ci = v.tier;
      occupiedRows[ci] = occupiedRows[ci] || {};
      occupiedRows[ci][row] = true;
      assignedRows[v.id] = row;
    }
    for (const v of views) {
      const ci = v.tier;
      let row = assignedRows[v.id];
      if (row == null) {
        const used = occupiedRows[ci] || (occupiedRows[ci] = {});
        row = 0;
        while (used[row]) row += 1;
        used[row] = true;
      }
      rowCursor[ci] = Math.max(rowCursor[ci] || 0, row + 1);
      v.col = ci;
      v.row = row;
      v.x = RT.COL_X0 + ci * RT.COL_W + (RT.COL_W - RT.BOX_W) / 2;
      v.y = RT.TOP + row * RT.ROW_H;
      nodes.push(v);
      byId[v.id] = v;
    }
    let maxRows = 0;
    for (const ci in rowCursor) if (rowCursor[ci] > maxRows) maxRows = rowCursor[ci];

    // 连线：跨列用 1 代贝塞尔（方块右中 → 左中）；同列用竖直短线（同列是竖排链）。
    const edges = [];
    for (const v of nodes) {
      for (const req of (v.node.requires || [])) {
        const from = byId[req.id];
        if (!from) continue;
        const need = req.level || 1;
        const edgeState = from.level >= need ? "met" : "unmet";
        if (from.col === v.col) {
          const cx = v.x + RT.BOX_W / 2;
          edges.push({
            from: req.id, to: v.id, requiredLevel: need, state: edgeState,
            path: "M " + cx + " " + (from.y + RT.BOX_H) + " L " + cx + " " + (v.y - 3),
          });
          continue;
        }
        const sx = from.x + RT.BOX_W + 2;
        const sy = from.y + RT.BOX_H / 2;
        const tx = v.x - 10;
        const ty = v.y + RT.BOX_H / 2;
        const dx = tx - sx;
        const c1x = dx > 24 ? sx + dx * 0.45 : sx + 56;
        const c2x = dx > 24 ? tx - dx * 0.45 : tx - 56;
        edges.push({
          from: req.id, to: v.id, requiredLevel: need, state: edgeState,
          path: "M " + sx + " " + sy + " C " + c1x + " " + sy + ", " + c2x + " " + ty + ", " + tx + " " + ty,
        });
      }
    }

    return {
      line: line,
      nodes: nodes,
      edges: edges,
      cols: cols,
      maxTier: maxTier,
      width: RT.COL_X0 * 2 + cols * RT.COL_W,
      height: RT.TOP + Math.max(1, maxRows) * RT.ROW_H + RT.PAD_B,
    };
  }

  // 标签页：一条线一个按钮，右侧带「满级节点 / 总节点数」。循环研究单独一格（∞）。
  function rtTabsHtml() {
    const T = Data.Tech;
    const lines = (T && T.LINES) ? T.LINES : [];
    const views = Engine.Tech.list(state, gameNow());
    const all = {};
    for (const v of views) {
      const k = (T && T.lineOf) ? T.lineOf(v.node) : "combat";
      all[k] = all[k] || { n: 0, done: 0 };
      all[k].n += 1;
      if (v.status === "completed") all[k].done += 1;
    }
    const cyc = Engine.Tech.cycleList(state, gameNow());
    const cycLv = cyc.reduce((s, c) => s + (c.level || 0), 0);
    let h = '<div class="rt-tabs" role="tablist">';
    for (const l of lines) {
      const st = all[l.key] || { n: 0, done: 0 };
      const on = l.key === techLineKey;
      const access = Engine.Tech.lineUnlockState ? Engine.Tech.lineUnlockState(state, l.key) : { unlocked: true, reason: "" };
      const locked = !access.unlocked;
      h += '<button class="rt-tab' + (on ? " on" : "") + (locked ? " rt-tab--locked" : "") + '" type="button" role="tab" aria-selected="' + (on ? "true" : "false") +
        '" data-act="techTab:' + esc(l.key) + '" style="--rt-tab-c:' + l.color + '"' + (locked ? ' title="' + esc(access.reason) + '"' : "") + '>' +
        esc(l.label) +
        '<span class="rt-tab-n" title="已满级节点 / 总节点数">' + (locked ? "锁定" : "满级 " + st.done + "/" + st.n) + "</span></button>";
    }
    const cycOn = techLineKey === "cycle";
    h += '<button class="rt-tab rt-tab--cycle' + (cycOn ? " on" : "") + '" type="button" role="tab" aria-selected="' + (cycOn ? "true" : "false") +
      '" data-act="techTab:cycle">循环<span class="rt-tab-n">∞ ' + cycLv + "</span></button>";
    h += "</div>";
    return h;
  }

  // 战斗分类只占一个顶栏入口，内部三个子树独立切换；收益与掉落作为攻击树中的侧支。
  function rtCombatTreesHtml() {
    const T = Data.Tech;
    const trees = (T && T.COMBAT_TREES) || [];
    if (!trees.length) return "";
    const counts = {};
    for (const tr of trees) counts[tr.key] = { n: 0, done: 0 };
    for (const v of Engine.Tech.list(state, gameNow())) {
      if (!T.combatTreeKeysOf || T.lineOf(v.node) !== "combat") continue;
      for (const k of T.combatTreeKeysOf(v.node)) {
        if (!counts[k]) continue;
        counts[k].n += 1;
        if (v.status === "completed") counts[k].done += 1;
      }
    }
    let h = '<div class="rt-tabs rt-subtabs" role="tablist" aria-label="战斗科技子树">';
    for (const tr of trees) {
      const st = counts[tr.key] || { n: 0, done: 0 };
      const on = tr.key === techTreeKey;
      h += '<button class="rt-tab' + (on ? " on" : "") + '" type="button" role="tab" aria-selected="' + (on ? "true" : "false") +
        '" data-act="techTreeTab:' + esc(tr.key) + '" style="--rt-tab-c:' + tr.color + '" title="' + esc(tr.desc) + '">' +
        esc(tr.label) + '<span class="rt-tab-n" title="已满级节点 / 总节点数">' + st.done + "/" + st.n + "</span></button>";
    }
    return h + "</div>";
  }

  // 手机 / 窄屏：单列纵排。不画贝塞尔（竖排画线会绕成一团），
  // 前置改成「第 N 层」分组 + 节点内一行前置摘要，信息量不减。
  function rtFlowHtml(m) {
    if (!m.nodes.length) return '<div class="rt-flow-empty">这条线还没有节点。</div>';
    let h = '<div class="rt-flow">';
    for (let tier = 0; tier <= m.maxTier; tier += 1) {
      const row = m.nodes.filter(v => v.tier === tier).sort((a, b) => a.row - b.row);
      if (!row.length) continue;
      h += '<div class="rt-flow-tier"><div class="rt-flow-tier-h">第 ' + (tier + 1) + ' 层<span>' + row.length + " 项</span></div>";
      for (const v of row) h += rtNodeHtml(v, true);
      h += "</div>";
    }
    h += "</div>";
    return h;
  }

  // 单个方块（照 1 代 renderResearchNodeHtml：徽章 / 状态旗 / 名称 / 状态行 / 效果行 / 等级 pip）
  //   flow=true 时用于手机竖排：去掉绝对定位与固定尺寸，改成整行卡片，并补一行前置摘要。
  function rtNodeHtml(v, flow) {
    let cls = "rt-node rt-node--" + v.status;
    if (v.isSingle) cls += " rt-node--single";
    if (v.maxLevel > 5) cls += " rt-node--many-levels";
    if (flow) cls += " rt-node--flow";
    const badge = v.isSingle ? '<span class="rt-badge rt-badge--single">单级</span>' : "";
    const flag = v.status === "active" ? '<span class="rt-flag rt-flag--active">研究中</span>' : "";
    const levelText = v.isSingle
      ? "单级 · " + v.level + "/" + v.maxLevel
      : "Lv." + v.level + "/" + v.maxLevel;
    // 取消研究留下的半截进度：挂在状态行后面（如「可研究 42%」），
    // 方块只有 198px 宽，所以不另起一行；研究中/已完成不显示（前者旗子已经说明，后者进度无意义）
    const keepPct = Math.round((v.savedProgress || 0) * 100);
    const statusText = v.statusLabel + ((keepPct > 0 && v.status !== "completed" && v.status !== "active") ? " " + keepPct + "%" : "");
    const pips = v.levelMarks.length
      ? '<div class="rt-node-pips">' + v.levelMarks.map(m => '<span class="rt-pip rt-pip--' + m + '"></span>').join("") + "</div>"
      : "";
    // 竖排模式的前置摘要：竖排没有连线，必须用文字补回来（跨线前置也在这里露出）
    let preLine = "";
    if (flow) {
      const reqs = v.node.requires || [];
      preLine = reqs.length
        ? '<div class="rt-node-pre">前置：' + reqs.map(r => {
            const pn = Data.Tech.byId(r.id);
            const own = Engine.Tech.levelOf(state, r.id);
            const need = r.level || 1;
            return esc((pn ? pn.name : "前置科技") + " Lv." + need) + (own >= need ? " ✔" : " ✖Lv." + own);
          }).join(" · ") + "</div>"
        : '<div class="rt-node-pre">前置：无（根节点）</div>';
    }
    const style = flow ? "" : ' style="left:' + v.x + "px;top:" + v.y + "px;width:" + RT.BOX_W + "px;height:" + RT.BOX_H + 'px;"';
    return '<div class="' + cls + '"' + style +
      ' data-act="techOpen:' + esc(v.id) + '"' +
      ' role="button" tabindex="0"' +
      ' title="' + esc(v.node.name + " · " + statusText) + '">' +
      badge + flag +
      '<div class="rt-node-name">' + esc(v.node.name) + "</div>" +
      '<div class="rt-node-sub">' + esc(levelText + " ｜ " + statusText) + "</div>" +
      '<div class="rt-node-eff">' + esc(v.shortEffect) + "</div>" +
      preLine +
      pips +
      "</div>";
  }

  // 详情弹窗（照 1 代：描述 → 全等级效果（已获得绿 / 下一级蓝）→ 下一等级 → 前置✔✖ → 按钮）
  function techDetailHtml() {
    if (!techDetailId) return "";
    const Tech = Engine.Tech;
    if (Tech.isCycleId && Tech.isCycleId(techDetailId)) return cycleDetailHtml(techDetailId);
    const v = Tech.nodeView(state, techDetailId, gameNow());
    if (!v) return "";
    const n = v.node;
    const effs = (n.effects && n.effects.length ? n.effects : [n.desc || "—"]).map((text, i) => {
      const lv = i + 1;
      let cls = "rt-d-eff-row", suffix = "";
      if (lv <= v.level) { cls += " rt-d-eff-row--owned"; suffix = "（已获得）"; }
      else if (lv === v.targetLevel && v.status !== "completed") {
        cls += " rt-d-eff-row--next";
        suffix = v.status === "active" ? "（研究中）" : "（下一等级）";
      }
      return '<div class="' + cls + '">' + esc((v.isSingle ? "效果" : "Lv" + lv) + " ｜ " + text + suffix) + "</div>";
    }).join("");
    const prereq = (n.requires || []).length
      ? n.requires.map(r => {
          const pn = Data.Tech.byId(r.id);
          const own = Tech.levelOf(state, r.id);
          const need = r.level || 1;
          const met = own >= need;
          return '<div class="rt-d-pre-row--' + (met ? "met" : "unmet") + '">' +
            esc((met ? "✔ " : "✖ ") + (pn ? pn.name : "前置科技") + " 需 Lv" + need + " ｜ 当前 Lv" + own + " ｜ " + (met ? "已满足" : "未满足")) +
            "</div>";
        }).join("")
      : '<div class="rt-d-row">无（根节点）</div>';

    // 取消研究留下的进度：影响「下一等级」的时长与按钮上行提示
    const keepPct = Math.round((v.savedProgress || 0) * 100);
    const hasKeep = keepPct > 0 && v.status !== "completed";
    const secText = hasKeep
      ? fmtSpan(v.needSec) + "（已保留 " + keepPct + "%，原本 " + fmtSpan(v.sec) + "）"
      : fmtSpan(v.sec);
    const layerTimeText = "第" + (n.researchLayer || 1) + "层 ×" + (n.researchTimeMultiplier || 1);

    let actions;
    if (v.status === "completed") {
      actions = '<div class="rt-d-row">该科技已全部完成</div>';
    } else if (v.status === "active") {
      const queueButton = techQueueButtonHtml(n.id, v.maxLevel);
      actions = '<div class="rt-d-row">研究中 · 剩余 ' + fmtSpan(v.remainSec) + "（" + fmtClock(state.tech.active.endsAt) + " 完成）</div>" +
        '<div class="rt-d-note">取消后<strong>不退还</strong>已花的 ' + v.cost + " 星币，但会保留当前 " +
        Math.round(v.progress * 100) + "% 的进度，下次接着研究。</div>" +
        '<div class="rt-d-actions"><button class="btn" type="button" data-act="techCancel:' + esc(n.id) + '">取消研究</button>' + queueButton + '</div>';
    } else {
      actions = (hasKeep
        ? '<div class="rt-d-note">已保留 ' + keepPct + "% 进度：这次只需再花 " + fmtSpan(v.needSec) +
          "，但重新开始仍要支付全额 " + v.cost + " 星币（取消不退）。</div>"
        : "") +
        '<div class="rt-d-actions"><button class="btn primary"' + (v.canStart ? "" : " disabled") +
        ' data-act="techStart:' + esc(n.id) + '">' + (v.canStart ? (hasKeep ? "继续研究" : "开始研究") : esc(v.reason)) + "</button>" +
        techQueueButtonHtml(n.id, v.maxLevel, "缺少前置时会自动补齐") + '</div>';
    }

    // 1 代同款提示：前置没好也能排队，点下去会把这一串前置一起补上。
    let cascadeHint = "";
    if (v.status === "locked") {
      const unmet = (n.requires || []).filter(r => Tech.levelOf(state, r.id) < (r.level || 1))
        .map(r => ((Data.Tech.byId(r.id) || {}).name) || r.id);
      cascadeHint = '<div class="rt-d-note">将自动补齐前置：' + esc(unmet.join("、") || "—") + "</div>";
    }

    return '<div class="rt-modal-backdrop" data-act="techClose"></div>' +
      '<div class="rt-modal-box">' +
        '<button class="rt-modal-close" type="button" data-act="techClose" aria-label="关闭">×</button>' +
        '<div class="rt-d-name">' + esc(n.name) + "</div>" +
        '<div class="rt-d-meta">' + esc("分类：" + (Data.Tech.CAT_CN[n.cat] || n.cat) + " ｜ 类型：" +
          (v.isSingle ? "基础科技 · 单级" : "数值科技 · " + v.maxLevel + " 级")) + "</div>" +
        '<div class="rt-d-tag">' + esc("状态：" + v.statusLabel + " ｜ 等级 " + v.level + "/" + v.maxLevel) + "</div>" +
        '<div class="rt-d-desc">' + esc(n.desc || "—") + "</div>" +
        '<div class="rt-d-lab">全等级效果</div>' + effs +
        '<div class="rt-d-lab">下一等级</div>' +
        '<div class="rt-d-row">' + esc(v.status === "completed"
          ? "—"
          : "Lv" + v.targetLevel + " ｜ 研究时间 " + secText + "（" + layerTimeText + "）｜ 花费 " + v.cost + " 星币") + "</div>" +
        '<div class="rt-d-lab">前置需求</div>' + prereq +
        actions + cascadeHint +
      "</div>";
  }

  // 循环研究详情（∞ 无上限：显示当前等级 / 下一级效果与代价 / 累计科研进度门）
  function cycleDetailHtml(id) {
    const Tech = Engine.Tech;
    const cid = Tech.cycleIdOf(id);
    const v = Tech.cycleView(state, cid, gameNow());
    if (!v) return "";
    const gate = Tech.cycleGate(state);
    const keepPct = Math.round((v.savedProgress || 0) * 100);
    const hasKeep = keepPct > 0 && v.status !== "active";
    const secText = hasKeep
      ? fmtSpan(v.needSec) + "（已保留 " + keepPct + "%，原本 " + fmtSpan(v.sec) + "）"
      : fmtSpan(v.sec);
    const perTxt = (v.per > 0 ? "+" : "−") + Math.abs(v.per * 100).toFixed(1) + "%/级";

    let actions;
    if (v.status === "active") {
      const queueButton = techQueueButtonHtml(id, v.maxLevel);
      actions = '<div class="rt-d-row">研究中 · 剩余 ' + fmtSpan(v.remainSec) + "（" + fmtClock(state.tech.active.endsAt) + " 完成）</div>" +
        '<div class="rt-d-note">取消后<strong>不退还</strong>已花的 ' + v.cost + " 星币，但会保留当前 " +
        Math.round(v.progress * 100) + "% 的进度，下次接着研究。</div>" +
        '<div class="rt-d-actions"><button class="btn" type="button" data-act="' + techActId("techCancel", id) + '">取消研究</button>' +
        queueButton + '</div>';
    } else {
      actions = (hasKeep
        ? '<div class="rt-d-note">已保留 ' + keepPct + "% 进度：这次只需再花 " + fmtSpan(v.needSec) +
          "，但重新开始仍要支付全额 " + v.cost + " 星币（取消不退）。</div>"
        : "") +
        '<div class="rt-d-actions"><button class="btn primary"' + (v.canStart ? "" : " disabled") +
        ' data-act="' + techActId("techStart", id) + '">' + (v.canStart ? (hasKeep ? "继续研究" : "开始研究") : esc(v.reason)) + "</button>" +
        techQueueButtonHtml(id, v.maxLevel) + '</div>';
    }

    return '<div class="rt-modal-backdrop" data-act="techClose"></div>' +
      '<div class="rt-modal-box rt-modal-box--cycle">' +
        '<button class="rt-modal-close" type="button" data-act="techClose" aria-label="关闭">×</button>' +
        '<div class="rt-d-name">∞ ' + esc(v.name) + "</div>" +
        '<div class="rt-d-meta">' + esc("分类：循环研究 ｜ 类型：无限成长（无等级上限）") + "</div>" +
        '<div class="rt-d-tag">' + esc("状态：" + v.statusLabel + " ｜ 当前 Lv." + v.level) + "</div>" +
        '<div class="rt-d-desc">每一级永久 ' + esc(perTxt) + '，与同组科技纯加法汇总（科研内部不复利）。</div>' +
        '<div class="rt-d-lab">当前效果</div>' +
        '<div class="rt-d-eff-row rt-d-eff-row--owned">' + esc(v.effect.replace("/ 级", "") + " × Lv." + v.level + " ⇒ 合计 " + (v.per * v.level * 100).toFixed(1) + "%") + "</div>" +
        '<div class="rt-d-lab">下一等级</div>' +
        '<div class="rt-d-row">' + esc("Lv." + v.targetLevel + " ｜ 研究时间 " + secText + " ｜ 花费 " + v.cost + " 星币") + "</div>" +
        '<div class="rt-d-lab">解锁条件</div>' +
        '<div class="rt-d-pre-row--' + (gate.unlocked ? "met" : "unmet") + '">' +
          esc((gate.unlocked ? "✔ " : "✖ ") + "累计科研时长 " + fmtSpan(gate.gotSec) + " / " + fmtSpan(gate.gateSec)) + "</div>" +
        '<div class="rt-d-note">循环研究与普通科技<strong>共用同一个研究槽位</strong>：开始循环研究时，普通科技必须停下来。</div>' +
        actions +
      "</div>";
  }

  // PC / 宽屏：功能线画布（列 = 前置深度，列内竖排，贝塞尔连线）
  function rtCanvasHtml(m) {
    const line = m.line || {};
    let bands = "";
    let heads = "";
    for (let i = 0; i < m.cols; i += 1) {
      const x = RT.COL_X0 + i * RT.COL_W;
      bands += '<div class="rt-era-band" style="left:' + x + "px;top:0;width:" + (RT.COL_W - 8) + "px;height:" + m.height + 'px;"></div>';
      const cnt = m.nodes.filter(n => n.col === i).length;
      heads += '<div class="rt-era-head" style="left:' + x + "px;top:" + RT.PACK_HEAD_H + "px;width:" + (RT.COL_W - 8) + "px;background:" + (line.color || "#1f3d4a") + ';">' +
        esc("第 " + (i + 1) + " 层") + '<span class="rt-era-code">' + esc(cnt + " 项") + "</span></div>";
    }
    const packHead = '<div class="rt-pack-head" style="left:' + RT.COL_X0 + "px;top:0;width:" + (m.width - RT.COL_X0 * 2) + "px;border-left-color:" + (line.color || "#4fc4d3") + ';">' +
      "<b>" + esc(line.label || "科技线") + "</b>" +
      '<span class="rt-pack-code">' + esc((line.code || "") + " · " + m.nodes.length + " 节点") + "</span>" +
      (line.desc ? '<span class="rt-pack-desc">' + esc(line.desc) + "</span>" : "") +
      "</div>";
    const defs = '<defs>' + ["met", "unmet"].map(s =>
      '<marker id="rt-arw-' + s + '" markerWidth="9" markerHeight="9" refX="6" refY="4.5" orient="auto">' +
        '<path d="M0,0 L9,4.5 L0,9 Z" fill="' + RT_EDGE_COLOR[s] + '"></path>' +
      "</marker>"
    ).join("") + "</defs>";
    const paths = m.edges.map(e =>
      '<path class="rt-edge rt-edge--' + e.state + '" d="' + e.path + '"' +
        ' data-from="' + esc(e.from) + '" data-to="' + esc(e.to) + '"' +
        ' data-required-level="' + e.requiredLevel + '"' +
        ' marker-end="url(#rt-arw-' + e.state + ')"></path>'
    ).join("");
    return '<div class="research-tree" id="nsk-rt"><div class="rt-stage" style="width:' + m.width + "px;height:" + m.height + 'px;">' +
      bands +
      '<svg class="rt-edges" width="' + m.width + '" height="' + m.height + '" viewBox="0 0 ' + m.width + " " + m.height + '" aria-hidden="true">' +
        defs + paths +
      "</svg>" +
      packHead + heads +
      m.nodes.map(v => rtNodeHtml(v, false)).join("") +
      "</div></div>";
  }

  // data-act 的 `cmd:a:b` 只拆三段（onAction 里 `const [cmd,a,b] = act.split(":")`），
  // 所以「循环研究 id 带 cycle: 前缀」不能直接塞进 a —— 会被截成 "cycle"。
  // 统一在这里换成语义化命令，把前缀留给处理函数补。
  function techActId(cmd, id) {
    const T = Engine.Tech;
    if (T && T.isCycleId && T.isCycleId(id)) return cmd + "Cycle:" + T.cycleIdOf(id);
    return cmd + ":" + id;
  }

  // 能否入队：目标等级必须在投影等级之后，且不能重复排同一级。
  // 队列容量和前置级联交给引擎处理；满队列时仍可点击，沿用 1 代部分入队反馈。
  function canQueueTech(id, targetLevel) {
    const T = Engine.Tech;
    if (!T || !T.queueView) return false;
    const lv = T.levelOfProjected ? T.levelOfProjected(state, id) : 0;
    const want = isFinite(targetLevel) ? targetLevel : lv + 1;
    if (want <= lv) return false;
    return state.tech.queue.indexOf(T.formatStepKey(id, want)) < 0;
  }

  // 续排目标 = 已完成 / 正在研究 / 已排队等级的最高值 + 1（1 代同口径）。
  // 同一科技可逐级连续加入队列，直到满级；跨科技前置由 enqueueCascade 自动补齐。
  function techQueueButtonHtml(id, maxLevel, title) {
    const T = Engine.Tech;
    if (!T || !T.levelOfProjected) return "";
    const targetLevel = (Number(T.levelOfProjected(state, id)) || 0) + 1;
    if (targetLevel > maxLevel) return "";
    const disabled = canQueueTech(id, targetLevel) ? "" : " disabled";
    const tip = title || "当前研究和已排等级完成后自动接续";
    return '<button class="btn"' + disabled + ' data-act="' + techActId("techQAdd", id) + ':' + targetLevel +
      '" title="' + esc(tip) + '">将 Lv' + targetLevel + ' 加入队列</button>';
  }

  // 研究队列列表（2026-12-05，照 1 代 pendingQueue + 生产队列拖拽）：
  // 桌面整行按住拖动，手机按左侧把手；另配 置顶 / 上移 / 下移 / 置底 / 移除 / 立即开始 按钮。
  // 队列项都在等待，不是「执行中」，所以整行可拖；点按钮时由点击委托先拦下，不触拖。
  function techQueueHtml() {
    const T = Engine.Tech;
    if (!T || !T.queueView) return "";
    const rows = T.queueView(state);
    const cap = T.QUEUE_LIMIT || 5;
    let html = '<div class="research-queue" id="nsk-tech-queue">' +
      '<div class="rq-head"><b>研究队列</b><span class="dim">' + rows.length + " / " + cap + " 项 · 点「立即开始」启动队首，之后自动接下一项</span></div>";
    if (!rows.length) {
      html += '<div class="rq-empty dim">队列为空 —— 在科技详情里点「加入队列」预排研究（自动补齐前置），再点「立即开始」。</div></div>';
      return html;
    }
    html += '<div class="rq-list" id="nsk-tech-qlist">';
    for (const v of rows) {
      const first = v.index === 0, last = v.index === rows.length - 1;
      html += '<div class="rq-item" data-qi="' + v.index + '" data-draggable="true" title="按住整行拖动排序（手机按左侧把手）">' +
        '<span class="rq-grip" data-qi-grip="1" aria-hidden="true">⋮⋮</span>' +
        '<span class="rq-idx">#' + (v.index + 1) + "</span>" +
        '<span class="rq-name">' + esc(v.name) + (v.isCycle ? " ∞" : "") +
        ' <span class="dim">Lv.' + v.targetLevel + "</span></span>" +
        '<span class="rq-meta dim">' + fmtSpan(v.needSec) + " · " + fmt(v.cost) + " 星币</span>" +
        '<span class="rq-acts">' +
        '<button class="sm primary" type="button" data-act="techQStart:' + v.index + '"' + (state.tech.active ? " disabled" : "") +
        ' title="队列不会自己开第一项：点这里启动队首，之后自动接下一项">▶ 立即开始</button>' +
        '<button class="sm ghost" type="button" data-act="techQTop:' + v.index + '"' + (first ? " disabled" : "") + ' title="一键置顶">⤒</button>' +
        '<button class="sm ghost" type="button" data-act="techQUp:' + v.index + '"' + (first ? " disabled" : "") + ' title="上移一位">↑</button>' +
        '<button class="sm ghost" type="button" data-act="techQDown:' + v.index + '"' + (last ? " disabled" : "") + ' title="下移一位">↓</button>' +
        '<button class="sm ghost" type="button" data-act="techQBottom:' + v.index + '"' + (last ? " disabled" : "") + ' title="置底">⤓</button>' +
        '<button class="sm ghost" type="button" data-act="techQDel:' + v.index + '" title="移除">×</button>' +
        "</span></div>";
    }
    html += "</div></div>";
    return html;
  }

  // 队列拖拽：桌面整行按住拖动、触屏只认左侧把手（行体让给原生滚动）。
  // 与 1 代 installQueueDrag 同构：占位 + 跟随克隆 + pointer capture + 失焦兜底收口。
  function installTechQueueDrag() {
    if (typeof window === "undefined" || window.__nskQueueDragBound) return;
    window.__nskQueueDragBound = true;

    function endDrag() {
      const d = techQueueDrag;
      techQueueDrag = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
      window.removeEventListener("blur", endDrag);
      document.removeEventListener("pointerup", endDrag, true);
      if (!d) { _lastViewHtml = ""; renderView(); return; }
      if (d.clone) { try { d.clone.remove(); } catch (_) { } }
      try { d.ph.remove(); } catch (_) { }
      if (d.lastTo !== d.from && d.lastTo >= 0) {
        const r = Engine.Tech.moveQueue(state, d.from, d.lastTo);
        if (r.ok) state._dirty = true;
      }
      suppressClickUntil = Date.now() + 320;
      _lastViewHtml = "";        // 顺序已变，强制重绘
      renderView();
    }
    function ensureClone() {
      const d = techQueueDrag;
      if (d.clone) return;
      const c = d.row.cloneNode(true);
      c.className = "rq-item drag-clone";
      c.style.width = d.rect.width + "px";
      c.style.top = d.rect.top + "px";
      c.style.left = d.rect.left + "px";
      document.body.appendChild(c);
      d.clone = c;
    }
    function onMove(e) {
      const d = techQueueDrag;
      if (!d || e.pointerId !== d.pid) return;
      if (e.pointerType !== "touch" && e.buttons === 0) { endDrag(); return; }  // 窗口外松手兜底
      ensureClone();
      const dy = e.clientY - d.startY;
      d.clone.style.top = (d.rect.top + dy) + "px";
      const rows = Array.prototype.slice.call(d.list.querySelectorAll(".rq-item:not(.dragging)"));
      let to = rows.length;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i].getBoundingClientRect();
        if (e.clientY < r.top + r.height / 2) { to = i; break; }
      }
      d.lastTo = to;
      d.list.insertBefore(d.ph, rows[to] || null);
    }
    document.addEventListener("pointerdown", function (e) {
      if (tab !== "tech" || techQueueDrag) return;
      if (!e.target.closest) return;
      if (e.target.closest("[data-act]")) return;          // 按钮交给 click 委托
      const row = e.target.closest(".rq-item[data-draggable='true']");
      if (!row) return;
      if (e.pointerType === "touch" && !e.target.closest("[data-qi-grip]")) return;  // 手机只认把手
      e.preventDefault();
      const list = row.parentNode;
      const rect = row.getBoundingClientRect();
      const ph = document.createElement("div");
      ph.className = "rq-placeholder";
      ph.style.height = rect.height + "px";
      list.insertBefore(ph, row);
      row.classList.add("dragging");
      techQueueDrag = {
        from: Number(row.dataset.qi), pid: e.pointerId, row: row, list: list, ph: ph,
        rect: rect, startY: e.clientY, lastTo: Number(row.dataset.qi), clone: null,
      };
      try { list.setPointerCapture(e.pointerId); } catch (_) { }
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", endDrag);
      window.addEventListener("pointercancel", endDrag);
      window.addEventListener("blur", endDrag);
      document.addEventListener("pointerup", endDrag, true);
    }, true);
  }

  // 循环研究卡片（照 1 代 ∞ 面板的信息密度：名称 / 等级 / 效果 / 下一级耗时）
  function rtCycleCardHtml(c) {
    const pips = [];
    const show = Math.max(5, Math.min(10, c.level + 1));
    for (let i = 1; i <= show; i += 1) {
      if (i <= c.level) pips.push("filled");
      else if (c.status === "active" && i === c.targetLevel) pips.push("active");
      else pips.push("empty");
    }
    const over = c.level > show - 1;
    const statusText = c.statusLabel + (c.level > 0 ? " ｜ 下一级 Lv." + c.targetLevel : "");
    return '<div class="rt-cycle-card rt-cycle-card--' + c.status + '" data-act="techOpenCycle:' + esc(c.cycleId) + '" role="button" tabindex="0">' +
      '<div class="rt-cycle-ico">' + esc(c.icon || "∞") + "</div>" +
      '<div class="rt-cycle-body">' +
        '<div class="rt-cycle-name">' + esc(c.name) +
          '<span class="rt-cycle-lv">Lv.' + c.level + (over ? "+" : "") + "</span></div>" +
        '<div class="rt-cycle-eff">' + esc(c.effect) + "</div>" +
        '<div class="rt-node-pips">' + pips.map(m => '<span class="rt-pip rt-pip--' + m + '"></span>').join("") + "</div>" +
        '<div class="rt-cycle-sub">' + esc(statusText) + " ｜ 下一级 " + fmtSpan(c.needSec) + " ｜ " + c.cost + " 星币</div>" +
      "</div></div>";
  }

  function cyclePanelHtml() {
    const Tech = Engine.Tech;
    const gate = Tech.cycleGate(state);
    const list = Tech.cycleList(state, gameNow());
    let h = '<div class="panel rt-cycle-panel">';
    h += '<div class="row"><b>循环研究 ∞</b>' +
      '<span class="tag' + (gate.unlocked ? " good" : "") + '">' + (gate.unlocked ? "已解锁" : "未解锁") + "</span>" +
      '<span class="dim">累计科研 ' + fmtSpan(gate.gotSec) + " / " + fmtSpan(gate.gateSec) +
      (gate.unlocked ? "" : "（还差 " + fmtSpan(gate.leftSec) + "）") + "</span></div>";
    h += '<div class="dim" style="margin-top:4px">照 1 代口径：五条无限分支，每级 +0.5%（后勤为 −0.5% 耗油），首级 ' +
      fmtSpan(Data.Tech.CYCLE_BASE_SEC) + "、之后每级 ×1.1，等级无上限；与普通研究**共用同一个研究槽位**。</div>";
    h += '<div class="rt-cycle-grid">' + list.map(rtCycleCardHtml).join("") + "</div>";
    h += "</div>";
    return h;
  }

  function viewTech() {
    const Tech = Engine.Tech;
    if (!Tech) return "<h2>科技</h2><div class='panel dim'>科技模块未加载。</div>";
    Tech.ensure(state);
    bindRtResize();
    const now = gameNow();
    const active = state.tech.active;

    let html = "<h2>科技树</h2>";

    html += '<div class="dim"><button type="button" class="rt-hour-help" data-act="techHourHelp" title="点击查看科研工时说明（来源 / 用法）">科研工时余额 ' + fmtSpan(Tech.hourBankOf(state)) + '</button> · 其中成就工时 ' + fmtSpan(Tech.reservedHoursSec(state)) + ' 需手动投入，其余开研时自动抵扣</div>';
    // 2026-12-05：移除原「剿匪编制 x 人 / 据点」摘要行 —— 编制上限属舰基/派遣口径，
    // 科技页只管研究；同一信息在舰基页已有面板且带「前往科技」入口，两处重复。
    html += '<div class="panel">';
    if (active) {
      // 进行中的可能是一条普通科技，也可能是循环研究（id 带 cycle: 前缀）
      const isCyc = Tech.isCycleId(active.id);
      const av = isCyc
        ? Tech.cycleView(state, Tech.cycleIdOf(active.id), now)
        : Tech.nodeView(state, active.id, now);
      const left = Math.max(0, Math.ceil((active.endsAt - now) / 1000));
      const pct = (Tech.progress(state, now) * 100).toFixed(1);
      const availableHours = Tech.hourAllowance(state, now);
      const keepNote = (av && av.savedProgress > 0)
        ? "　其中 " + Math.round(av.savedProgress * 100) + "% 是上次取消时保留的"
        : "";
      const nm = av ? (isCyc ? av.name : av.node.name) : active.id;
      const tgtTag = av && (isCyc || !av.isSingle)
        ? '<span class="tag">' + (isCyc ? "→ Lv." : "目标 Lv.") + av.targetLevel + "</span>" : "";
      html += '<div class="research-active">' +
        '<div class="research-active-top"><b>' + esc(nm) + "</b>" + tgtTag +
        '<span class="dim">剩余 ' + fmtSpan(left) + " · " + fmtClock(active.endsAt) + " 完成</span>" +
        '<button class="sm" type="button" data-act="' + techActId("techCancel", active.id) + '">取消研究</button></div>' +
        '<div class="research-progress-track"><div class="research-progress-fill" style="width:' + pct + '%"></div></div>' +
        '<div class="dim" style="margin-top:5px">总进度 ' + pct + "%" + keepNote +
        "　·　取消不退星币，保留实际研究进度，退还手动投入的工时</div>" +
        '<div class="dim">本级已手动投入 ' + fmtSpan(active.appliedSec || 0) + ' · 上限为基础时长的 50%　' +
        '<button class="sm" type="button" data-act="' + techActId("techHours", active.id) + '"' + (availableHours > 0 ? "" : " disabled") + '>投入 ' + fmtSpan(availableHours) + '</button></div>' +
        "</div>";
    } else {
      html += '<div class="research-active is-empty">当前没有进行中的研究 —— 点线上的方块，在详情里开始。</div>';
    }
    html += '<div class="dim" style="margin-top:6px">研究按真实时间推进，离线期间同样计入；一次只能研究一项。</div></div>';

    // 研究队列（2026-12-05）：1 代 pendingQueue 等价物，可拖拽/按钮调序
    html += techQueueHtml();

    // 功能线标签页（2026-12-04）：一条线一个 tab，循环研究单独一格
    html += rtTabsHtml();
    if (techLineKey === "combat" && (!Tech.lineUnlockState || Tech.lineUnlockState(state, "combat").unlocked))
      html += rtCombatTreesHtml();

    if (techLineKey === "cycle") {
      html += cyclePanelHtml();
    } else {
      const access = Tech.lineUnlockState ? Tech.lineUnlockState(state, techLineKey) : { unlocked: true, reason: "" };
      if (!access.unlocked) {
        const line = Data.Tech && Data.Tech.lineDef ? Data.Tech.lineDef(techLineKey) : null;
        html += '<div class="panel" role="status"><b>' + esc(line ? line.label : "科技线") + '尚未解锁</b>' +
          '<div class="dim" style="margin-top:4px">' + esc(access.reason) + '</div></div>';
      } else {
        const m = techLineModel(techLineKey, techLineKey === "combat" ? techTreeKey : "");
        if (!m.nodes.length) {
          html += '<div class="panel dim">这条线还没有节点。</div>';
        } else if (rtIsNarrow()) {
          // 手机 / 窄屏：单列纵排（不画连线，前置写在卡里）
          html += '<div class="rt-flow-wrap">' + rtFlowHtml(m) + "</div>";
          html += '<div class="rt-legend">' +
            '<span class="rt-lg rt-lg--available">可研究</span>' +
            '<span class="rt-lg rt-lg--active">研究中</span>' +
            '<span class="rt-lg rt-lg--completed">已完成</span>' +
            '<span class="rt-lg rt-lg--locked">前置未满足</span>' +
            "</div>";
        } else {
          html += rtCanvasHtml(m);
          html += '<div class="rt-legend">' +
            '<span class="rt-lg rt-lg--available">可研究</span>' +
            '<span class="rt-lg rt-lg--active">研究中</span>' +
            '<span class="rt-lg rt-lg--completed">已完成</span>' +
            '<span class="rt-lg rt-lg--locked">前置未满足</span>' +
            '<span class="rt-lg-dim">连线亮起 = 前置已满足；暗线 = 还没修到要求等级</span>' +
            "</div>";
        }
      }
    }

    html += '<div class="research-detail" id="nsk-tech-detail">' + techDetailHtml() + "</div>";
    html += protocolPanelHtml();
    html += implantPanelHtml();
    return html;
  }

  // 断点跨越时重绘一次：横排 ↔ 竖排是两套 DOM，CSS 换不了。
  //   只在 720px 边界翻转时触发，拖动窗口不会每帧重绘。
  //   ⚠️ renderView 是整页重建，会把 window.scrollY 与画布横向 scrollLeft 一起清掉。
  //   这两者在两套布局里含义不同但都该保住：窗口滚动位置是「玩家看到哪一行」，
  //   画布 scrollLeft 是「玩家横着浏到哪一列」。不恢复的话，拖一下窗口就跳回首屏。
  function bindRtResize() {
    if (rtNarrowBound || typeof window === "undefined") return;
    rtNarrowBound = true;
    let last = window.innerWidth <= 720;
    window.addEventListener("resize", function () {
      const nowNarrow = window.innerWidth <= 720;
      if (nowNarrow === last) return;
      last = nowNarrow;
      if (tab !== "tech") return;
      const sy = window.scrollY || window.pageYOffset || 0;
      const box = document.getElementById("nsk-rt");
      const sl = box ? box.scrollLeft : 0;
      renderView();
      // 竖排是单列流，scrollLeft 恒 0，写也没意义（照 1 代「隐藏窗格 scrollLeft 恒 0」的同一观察）
      const box2 = document.getElementById("nsk-rt");
      if (box2 && !nowNarrow && sl > 0) box2.scrollLeft = sl;
      if (sy > 0) window.scrollTo(0, sy);
    });
  }

  // 宇宙奇珍面板：账号级永久被动，收集即生效、不占装备槽。
  // 内部仍沿用 state.implants 与原始 ID，效果聚合由 Engine.Implants.bonuses 统一提供。
  function implantPanelHtml() {
    const IM = Engine.Implants, ID = Data.Implants;
    if (!IM || !ID) return "";
    IM.ensure(state);
    const owned = {...state.implants};
    const energy = Object.values(Data.Resources.COSMIC).filter(x=>x.medals);
    for(const x of energy) owned[x.id]=state.res[x.id]>0;
    const list = ID.all();
    const tokens = Engine.DailyContracts?.tokens(state) || [];
    for(const i of tokens) owned[i.id]=i.owned;
    const available = list.filter(i => i.source !== "wormholeShop").concat(energy,tokens);
    const have = available.filter(i => owned[i.id]);
    const bySkill = ID.skillKeys().map(k => ID.bySkill(k)).filter(Boolean);
    // 「如何获得」：技能共鸣 → 哪门技能 L100；其余显示来源名
    const SKILL_CN = { mining: "采矿", refine: "冶炼", gas: "采气", manufacture: "制造", missile: "导弹", defense: "防御" };
    function howTo(i) {
      if(i.legend&&owned[i.id])return state.towerRewards?.active?.includes(i.id)?"已启用":"未启用 · 前往战域商店";
      if (i.medals) return "战域商店 · "+i.medals+" 勋章";
      if (i.sourceSkill) return "任一成员【" + (SKILL_CN[i.sourceSkill] || i.sourceSkill) + "】达到 Lv.100 自动收集";
      if (i.source === "archaeology") return "考古成功时小概率获得";
      if (i.source === "mining") return "采矿过程中小概率获得";
      if (i.source === "gas") return "采气过程中小概率获得";
      if (i.source === "manufacture") return "制造（舰船 / 装备 / 增强剂）过程中小概率获得";
      if (i.source === "cargo") return "开启货柜（T3 / T4）获得";
      if (i.source === "deathspace") return "死亡空间 6/10 清场时小概率获得";
      if (i.source === "wormholeShop") return "虫洞印记商店（虫洞系统尚未开放）";
      return i.sourceName || "—";
    }
    function card(i) {
      const on = !!owned[i.id];
      return '<div class="imp-card' + (on ? " on" : "") + '">'
        + '<div class="imp-ico">' + (i.medals ? NSK.UI.Tower.energyIcon(i) : esc(i.icon || "💠")) + "</div>"
        + '<div class="imp-body"><div class="imp-name">' + esc(i.name) + "</div>"
        + '<div class="imp-desc">' + esc(i.desc) + "</div>"
        + '<div class="imp-get">' + esc(howTo(i)) + "</div></div>"
        + '<div class="imp-st">' + (on ? "已收集" : "未收集") + "</div></div>";
    }
    let h = '<div class="panel"><div class="row"><b>宇宙奇珍</b>'
      + '<span class="tag' + (have.length ? " good" : "") + '">' + have.length + " / " + available.length + " 已收集</span>"
      + '<span class="dim">普通奇珍收集后生效，传奇战争遗珍需在战域商店启用，最多两件</span></div>';
    h += '<div class="imp-sec">技能共鸣（' + bySkill.length + ' 件 · 任一成员技能达 Lv.100 自动收集）</div>';
    h += '<div class="imp-grid">' + bySkill.map(card).join("") + "</div>";
    h += '<div class="imp-sec">战域奇珍</div><div class="imp-grid">'+energy.map(card).join("")+'</div>';
    h += '<div class="imp-sec">势力信物</div><div class="imp-grid">'+tokens.map(card).join("")+'</div>';
    const rest = available.filter(i => !i.sourceSkill&&!i.medals&&!i.token);
    h += '<div class="imp-sec">探索与制造发现（' + rest.length + ' 件）</div>';
    h += '<div class="imp-grid">' + rest.map(card).join("") + "</div>";
    const dormant = list.filter(i => i.source === "wormholeShop").length;
    if (dormant) h += '<div class="imp-lock-note">虫洞系：' + dormant + ' 件尚未开放</div>';
    h += "</div>";
    return h;
  }

  // 研究协议面板：集中管理需要玩家启停的研究自动化，并保留一体化造船/自动强化的操作入口。
  function protocolPanelHtml() {
    const RP = Engine.ResearchProtocols;
    if (!RP) return "";
    const T = Engine.Tech;
    const P = state.protocols || {};
    const unlocked = (id) => !!(T && T.levelOf && T.levelOf(state, id) >= 1);
    function toggle(id, name, hint, enabled) {
      const ok = unlocked(id);
      return '<label class="rp-toggle-row' + (ok ? "" : " is-locked") + '">'
        + '<input type="checkbox" class="rp-toggle rp-switch-input" data-rp="' + id + '"'
        + (enabled ? " checked" : "") + (ok ? "" : " disabled") + ">"
        + '<span class="rp-switch-track" aria-hidden="true"></span>'
        + '<span class="rp-toggle-copy"><b>' + name + '</b><small>' + esc(hint) + '</small></span>'
        + '<span class="rp-toggle-state">' + (ok ? (enabled ? "已启用" : "已关闭") : "未解锁") + '</span></label>';
    }
    let h = '<section class="panel rp-panel"><div class="rp-panel-head">'
      + '<div><b>研究协议</b><span>集中管理研究解锁的自动化功能</span></div>'
      + '<span class="rp-panel-mark">6 类自动化</span></div>'
      + '<div class="rp-main-grid">'
      + '<section class="rp-section"><div class="rp-section-head"><b>舰船、制造与维修</b><span>3 项</span></div>'
      + '<div class="rp-toggle-list">';
    h += toggle("intship", "一体化造船", "自动补齐部件、制造并总装目标舰", !!P.intship);
    h += toggle("autoenh", "自动强化", "连续强化至材料不足或达到设定次数", !!P.autoenh);
    h += toggle("autorepair", "野外自动维修", "考古失败且舰船未毁时自动修复三防", !!P.autorepair);
    h += '</div></section>';

    const Arch = Engine.Archaeology;
    const archState = Arch && Arch.ensureArch ? Arch.ensureArch(state) : (state.archaeology || {});
    h += '<section class="rp-section"><div class="rp-section-head"><b>考古与发明</b><span>2 项</span></div>'
      + '<div class="rp-toggle-list">';
    h += toggle("autoconv", "文物自动兑换", "考古成功后自动回收文物并折算功勋", !!(archState.protocols && archState.protocols.autoconv));
    const Chips = Engine.Chips;
    const decodeOn = Chips && Chips.isAutoEnabled ? Chips.isAutoEnabled(state) : !!(state.chips && state.chips.auto);
    h += toggle("inv_dec_auto", "自动解码", "只处理新获得的未知芯片，不消耗存量", decodeOn);
    h += '</div></section>';

    h += '<section class="rp-section rp-section-sites"><div class="rp-section-head"><b>行星设施</b>';
    const S = Engine.Sites;
    const siteEntries = Object.entries(state.sites || {}).filter(([, site]) => site && site.nodeId);
    const canRenew = S && S.autoRenewUnlocked ? S.autoRenewUnlocked(state) : unlocked("planauto");
    h += '<span>' + siteEntries.length + ' 个装置</span></div>';
    if (!siteEntries.length) {
      h += '<div class="rp-empty">部署行星采集装置后，可在这里设置自动续费和最低储备金。</div>';
    } else {
      h += '<div class="rp-site-list">';
      for (const [bodyId, site] of siteEntries) {
        const body = S && S.findBody ? S.findBody(state, site.nodeId, bodyId) : null;
        const node = Data.StarMap && Data.StarMap.nodeById ? Data.StarMap.nodeById(state.starMap, site.nodeId) : null;
        const bodyName = body && body.name ? body.name : bodyId;
        const siteName = (node && node.name ? node.name + " · " : "") + bodyName;
        const ar = site.autoRenew || {};
        h += '<div class="rp-site-row' + (canRenew ? "" : " is-locked") + '">'
          + '<label class="rp-toggle-row rp-site-toggle-row' + (canRenew ? "" : " is-locked") + '">'
          + '<input type="checkbox" class="rp-site-toggle rp-switch-input" data-body="' + esc(bodyId) + '"'
          + (ar.enabled ? " checked" : "") + (canRenew || ar.enabled ? "" : " disabled") + ">"
          + '<span class="rp-switch-track" aria-hidden="true"></span>'
          + '<span class="rp-toggle-copy"><b>' + esc(siteName) + '</b><small>到期自动续费</small></span>'
          + '<span class="rp-toggle-state">' + (canRenew ? (ar.enabled ? "已启用" : "已关闭") : "未解锁") + '</span></label>'
          + '<label class="rp-reserve">最低储备 <span>⛁</span><input class="rp-site-reserve" data-body="' + esc(bodyId) + '" type="number" min="0" step="100" value="' + (Number(ar.minIskReserve) || 0) + '" aria-label="' + esc(siteName) + ' 自动续费最低储备星币"></label>'
          + '</div>';
      }
      h += '</div>';
      if (!canRenew) h += '<div class="rp-lock-note">研究「行星维护自动化」后可开启续费；已启用的旧设置仍可在此关闭。</div>';
    }
    h += '</section></div>';

    // 快捷操作与自动协议开关分开呈现，避免表单和开关挤在同一列。
    const canIntship = unlocked("intship");
    const canAutoenh = unlocked("autoenh");
    if (canIntship || canAutoenh) h += '<div class="rp-ops"><div class="rp-section-head"><b>快捷操作</b><span>按需手动启动</span></div><div class="rp-action-grid">';
    if (canIntship) {
      const job = P.intshipJob;
      const owned = (state.ships || []).filter(s => s && s.shipId && !s.destroyed);
      const shipOpts = (Data.Ships ? Data.Ships.all() : []).filter(s => s && s.cost)
        .map(s => '<option value="' + esc(s.id) + '">' + esc(s.name) + "</option>").join("");
      h += '<div class="rp-action-card"><b>一体化造船作业</b>';
      if (job && job.active) {
        const remain = Object.keys(job.componentPlan || {}).length;
        h += '<div class="dim">进行中：' + esc((Data.Ships.shipById(job.shipId) || {}).name || job.shipId)
          + " ×" + job.quantity + " · " + (job.phase === "assembly" ? "总装阶段" : "缺件 " + remain + " 种")
          + ' <button class="sm" type="button" data-act="intshipCancel">取消作业</button></div>';
      } else {
        h += '<div class="row" style="gap:6px;flex-wrap:wrap">'
          + '<select class="rp-ship">' + shipOpts + "</select>"
          + '<input class="rp-qty" type="number" min="1" max="' + RP.INTSHIP_MAX_QTY + '" value="1" style="width:64px">'
          + '<button class="sm" type="button" data-act="intshipStart">开始一体化造船</button></div>'
          + '<div class="dim">按部件缺口自动制造，齐全后总装；需总装船坞有空槽。</div>';
      }
      h += "</div>";
    }
    if (canAutoenh) {
      const members = (state.members || []).filter(m => !m.destroyed && m.shipId);
      const mOpts = members.map(m => '<option value="' + esc(m.id) + '">' + esc(m.name) + "</option>").join("");
      h += '<div class="rp-action-card"><b>一键自动强化</b>'
        + '<div class="row" style="gap:6px;flex-wrap:wrap">'
        + '<select class="rp-member">' + mOpts + "</select>"
        + '<input class="rp-attempts" type="number" min="0" value="0" style="width:80px" title="0 = 跑到材料不足">'
        + '<button class="sm" type="button" data-act="autoenhRun">连续强化</button></div>'
        + '<div class="dim">次数为 0 时持续到材料不足，受总装船坞槽位限制。</div></div>';
    }
    if (canIntship || canAutoenh) h += '</div></div>';
    h += '</section>';
    return h;
  }

  // 任务难度档徽章（D/C/B/A/S → 声望 10/18/30/45/65，见 data/reputation.js）
  const DIFF_LABEL = { D: "常规", C: "进阶", B: "高价值", A: "危险", S: "极危" };
  function diffBadge(q) {
    const d = (q && q.difficulty) || "D";
    return '<span class="fac-diff" data-diff="' + esc(d) + '">' + esc(d) + ' · ' + (DIFF_LABEL[d] || "常规") + '</span>';
  }

  // ---- 通用二次确认弹窗（2026-12-03）----
  //   用于「放弃委托 / 刷新委托」这类会作废进度或消耗额度的动作。
  //   视觉复用仓库详情弹层的 .wh-detail-mask / .wh-detail，不另起一套皮。
  let confirmEl = null;
  function closeConfirm() { if (confirmEl) { confirmEl.remove(); confirmEl = null; } }
  // 出租码 / 回执输入使用游戏内弹窗，避免 TapTap PC 环境屏蔽 window.prompt。
  let rentalCodeEl = null;
  function closeRentalCodeBox() {
    if (!rentalCodeEl) return;
    rentalCodeEl.remove();
    rentalCodeEl = null;
  }
  function copyRentalCodeQuiet(code) {
    try {
      const write = navigator.clipboard && navigator.clipboard.writeText(code);
      if (write && typeof write.catch === "function") write.catch(function () {});
    } catch (_) { /* the in-game code panel still offers manual copy */ }
  }
  function rentalCodeBox(opts) {
    closeRentalCodeBox();
    const o = opts || {}, output = !!o.readonly;
    const el = document.createElement("div");
    el.className = "wh-detail-mask rental-code-mask";
    el.innerHTML = '<div class="wh-detail cfm-box rental-code-box" role="dialog" aria-modal="true" aria-labelledby="rental-code-title">'
      + '<button class="whd-x" type="button" data-rental-close="1" title="关闭" aria-label="关闭">✕</button>'
      + '<div class="cfm-head"><span class="cfm-kicker">RENTAL / ' + (output ? '分享代码' : '代码验证') + '</span>'
      + '<h3 id="rental-code-title">' + esc(o.title || (output ? "代码已生成" : "输入代码")) + '</h3></div>'
      + (o.message ? '<p class="rental-code-message">' + esc(o.message) + '</p>' : '')
      + '<label class="rental-code-label" for="rental-code-value">' + (output ? '代码' : '粘贴完整代码') + '</label>'
      + '<textarea id="rental-code-value" class="rental-code-field" rows="4" maxlength="4096" spellcheck="false" autocomplete="off" autocapitalize="off"'
      + (output ? ' readonly aria-readonly="true"' : ' placeholder="粘贴 NSKR. 开头的完整代码"') + '>' + esc(o.value || '') + '</textarea>'
      + '<div class="rental-code-hint" data-rental-hint role="status">' + esc(o.hint || (output ? '代码已自动选中；也可以点「复制代码」。' : '粘贴后点确认，或在输入框中按 Enter。')) + '</div>'
      + '<div class="cfm-acts">'
      + '<button class="sm" type="button" data-rental-close="1">' + esc(output ? (o.closeText || '关闭') : '取消') + '</button>'
      + (output
        ? '<button class="sm primary" type="button" data-rental-copy="1">复制代码</button>'
        : '<button class="sm primary" type="button" data-rental-submit="1">' + esc(o.submitText || '确认') + '</button>')
      + '</div></div>';
    const field = el.querySelector("#rental-code-value");
    const hint = el.querySelector("[data-rental-hint]");
    function cancel() {
      closeRentalCodeBox();
      if (typeof o.onCancel === "function") o.onCancel();
    }
    function submit() {
      if (output || rentalCodeEl !== el) return;
      // Codes contain no whitespace; remove line breaks introduced by chat copy / wrapping.
      const code = String(field.value || "").replace(/\s+/g, "");
      if (!code) {
        hint.textContent = "请先粘贴完整代码。";
        field.focus();
        return;
      }
      closeRentalCodeBox();
      if (typeof o.onSubmit === "function") o.onSubmit(code);
    }
    async function copyCode() {
      field.focus();
      field.select();
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(field.value);
          toast("代码已复制");
          return;
        }
      } catch (_) { /* use the selected text fallback below */ }
      try {
        if (document.execCommand && document.execCommand("copy")) {
          toast("代码已复制");
          return;
        }
      } catch (_) { /* leave the code selected for manual copy */ }
      hint.textContent = "已选中代码，请按 Ctrl+C 复制。";
    }
    el.addEventListener("click", function (ev) {
      ev.stopPropagation();
      if (ev.target.closest("[data-rental-close]")) { cancel(); return; }
      if (ev.target.closest("[data-rental-submit]")) { submit(); return; }
      if (ev.target.closest("[data-rental-copy]")) { copyCode(); return; }
      if (ev.target === el) cancel();
    });
    el.addEventListener("keydown", function (ev) {
      ev.stopPropagation();
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); cancel(); return; }
      if (!output && ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) {
        ev.preventDefault(); submit(); return;
      }
      if (ev.key === "Tab") {
        const focusable = Array.from(el.querySelectorAll('textarea:not([disabled]), button:not([disabled])'));
        if (!focusable.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
      }
    });
    document.body.appendChild(el);
    rentalCodeEl = el;
    field.focus();
    if (output) field.select();
  }
  // 派系名标签：正文/标题里出现势力名时用该势力自己的颜色上色（颜色取自 data/factions.js 的 color）。
  //   只对已转义的势力名上色，标题其余文字仍走 esc，避免拼接注入。
  //   深底可读性兜底：极暗的派系色（如悬赏者同盟 #b02a1f）按比例向白混合到最低亮度，色相不变。
  function facColorReadable(hex) {
    const c = String(hex || "").replace("#", "");
    if (c.length !== 6) return hex;
    const r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16);
    if (!isFinite(r) || !isFinite(g) || !isFinite(b)) return hex;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const MIN_LUM = 0.45;
    if (lum >= MIN_LUM) return hex;
    const t = (MIN_LUM - lum) / (1 - lum);
    const mix = (v) => Math.round(v + (255 - v) * t);
    const hx = (v) => ("0" + v.toString(16)).slice(-2);
    return "#" + hx(mix(r)) + hx(mix(g)) + hx(mix(b));
  }
  function facNameTag(meta, id) {
    const name = esc((meta && meta.name) || id || "");
    const color = meta ? facColorReadable(meta.color) : "";
    return '<b class="fac-name"' + (color ? ' style="color:' + esc(color) + '"' : '')
      + '>' + name + '</b>';
  }

  function confirmBox(opts) {
    closeConfirm();
    const o = opts || {};
    const lines = Array.isArray(o.lines) ? o.lines : [];
    const el = document.createElement("div");
    el.className = "wh-detail-mask";
    el.innerHTML = '<div class="wh-detail cfm-box">'
      + '<button class="whd-x" data-cfmclose="1" title="关闭" aria-label="关闭">✕</button>'
      + '<div class="cfm-head"><span class="cfm-kicker">' + esc(o.kicker || "CONFIRM / 确认") + '</span>'
      + '<h3' + (o.danger ? ' class="danger"' : '') + '>'
      + (o.titleHtml ? o.titleHtml : esc(o.title || "确认执行？")) + '</h3></div>'
      + (lines.length ? '<ul class="cfm-lines">'
        + lines.map(t => '<li>' + ((t && typeof t === "object") ? (t.html || "") : esc(t)) + '</li>').join("")
        + '</ul>' : '')
      + '<div class="cfm-acts">'
      + '<button class="sm" data-cfmclose="1">取消</button>'
      + '<button class="sm primary" data-cfmok="1"' + (o.okDisabled ? ' disabled' : '') + '>' + esc(o.okText || "确认") + '</button>'
      + '</div></div>';
    el.addEventListener("click", function (ev) {
      if (ev.target.closest("[data-cfmok]")) {
        if (o.okDisabled) return;
        closeConfirm();
        if (typeof o.onOk === "function") o.onOk();
        return;
      }
      if (ev.target.closest("[data-cfmclose]")) { closeConfirm(); if (typeof o.onCancel === "function") o.onCancel(); return; }
      if (!ev.target.closest(".wh-detail")) { closeConfirm(); if (typeof o.onCancel === "function") o.onCancel(); }
    });
    el.addEventListener("keydown", function (ev) { if (ev.key === "Escape") { closeConfirm(); if (typeof o.onCancel === "function") o.onCancel(); } });
    document.body.appendChild(el);
    confirmEl = el;
    const okBtn = el.querySelector("[data-cfmok]");
    if (o.okDisabled) el.querySelector("[data-cfmclose]").focus();
    else if (okBtn) okBtn.focus();
  }

  // 纯说明弹窗（2026-12-22）：只有一个「知道了」按钮，复用 .wh-detail-mask / .wh-detail 外壳。
  function infoBox(opts) {
    const o = opts || {};
    const lines = Array.isArray(o.lines) ? o.lines : [];
    const el = document.createElement("div");
    el.className = "wh-detail-mask";
    el.innerHTML = '<div class="wh-detail cfm-box">'
      + '<button class="whd-x" data-infoclose="1" title="关闭" aria-label="关闭">✕</button>'
      + '<div class="cfm-head"><span class="cfm-kicker">' + esc(o.kicker || "INFO / 说明") + '</span>'
      + '<h3>' + esc(o.title || "说明") + '</h3></div>'
      + (lines.length ? '<ul class="cfm-lines">'
        + lines.map(t => '<li>' + ((t && typeof t === "object") ? (t.html || "") : esc(t)) + '</li>').join("")
        + '</ul>' : '')
      + '<div class="cfm-acts"><button class="sm primary" data-infoclose="1">' + esc(o.okText || "知道了") + '</button></div>'
      + '</div>';
    el.addEventListener("click", function (ev) {
      if (ev.target.closest("[data-infoclose]") || !ev.target.closest(".wh-detail")) el.remove();
    });
    document.body.appendChild(el);
    const okBtn = el.querySelector("[data-infoclose]");
    if (okBtn) okBtn.focus();
  }

  // 科研工时说明（2026-12-22）：点科技页「科研工时余额」虚线文字弹出的说明框。
  function openHourHelp() {
    infoBox({
      kicker: "RESEARCH HOURS / 科研工时",
      title: "科研工时是什么？",
      lines: [
        { html: '科研工时是一张「<b>时间券</b>」：能抵掉研究要等的真实时间，存着不会过期。' },
        { html: '<b>来源</b>——① 解锁成就自动入账；② 接入泛银河娱乐广播看广告 +1 小时；③ 新手与活动奖励。' },
        { html: '<b>广告 / 活动工时</b>：在点「开始研究」时自动抵扣，够多少就少等多久。' },
        { html: '<b>成就工时</b>：需研究中点「投入」手动使用，单次最多把本级研究缩短一半（取消研究时会退还）。' },
      ],
    });
  }

  // 「放弃」按钮（三类委托共用）：已完成待领取的悬赏不允许放弃，避免误点丢奖励。
  function abandonButton(f, q) {
    const done = q.mode === "kill" && Engine.Faction.killQuestReady(q);
    return '<button class="sm fac-abandon" data-act="abandon:' + esc(f.id) + ':' + esc(q.id) + '"'
      + (done ? " disabled" : "")
      + ' title="' + (done ? "悬赏已完成，请先领取奖励" : "放弃这张委托；该势力进入 30 分钟补单冷却") + '">放弃</button>';
  }

  function factionMissionCard(f, q) {
    // ⚠️ 2026-12-01：30 分钟 CD 已改成「补单节奏」，**不再锁交付**。
    //   冷却只是一条「下一单还有多久」的提示，按钮永远可用（有材料/有人就能交）。
    const F = Engine.Faction;
    // 紧急派遣卡按玩家选中的成员算报酬/成功率；选中值存在 q.selectedMemberId，避免 1Hz 整页重建把选择弹回第一人
    const dispatchMember = q.mode === "dispatch"
      ? (state.members.find(m => !m.destroyed && m.id === q.selectedMemberId) || state.members.find(m => !m.destroyed))
      : null;
    const reward = missionPay(f, q, dispatchMember);
    if (q.mode === "kill") {
      // 击杀任务：按 band 累计击坠进度，进度满可领取；不扣库存、不受冷却（不显示 30 分钟提示）。
      const P = Data.Pirates;
      const cls = (P && P.CLASS_CN && P.CLASS_CN[q.band]) ? P.CLASS_CN[q.band] : ("舰级 " + q.band);
      // 12-04 联邦海军指定势力单：标题/code 显式标出目标敌方阵营，避免只看 desc 才知情。
      const tgtName = q.targetFaction && P && P.FACTION_NAME ? (P.FACTION_NAME[q.targetFaction] || q.targetFaction) : "";
      const done = Math.min(q.qty, Math.max(0, Number(q.progress) || 0));
      const ready = F.killQuestReady(q);
      const pct = q.qty > 0 ? Math.min(100, Math.round(done / q.qty * 100)) : 0;
      return '<article class="fac-mission-card fac-mission-kill">'
        + '<div class="fac-mission-top"><span class="fac-mission-type urgent">击杀悬赏</span>' + diffBadge(q) + '<span class="fac-mission-code">BOUNTY / ' + esc(cls) + '</span></div>'
        + '<h4>' + (tgtName ? '歼灭 ' + esc(tgtName) + ' · ' : '击沉 ') + esc(cls) + ' × ' + fmt(q.qty) + '</h4>'
        + '<p>' + esc(q.desc || "在据点战斗中累计击坠指定舰级的敌舰。") + '</p>'
        + '<div class="fac-stock"><div><span>击坠进度</span><b>' + fmt(done) + ' / ' + fmt(q.qty) + ' 艘</b></div><i><b style="width:' + pct + '%"></b></i></div>'
        + '<div class="fac-mission-bottom">' + reward + '<button class="sm primary" data-act="deliver:' + esc(f.id) + ':' + esc(q.id) + '"' + (ready ? "" : " disabled") + '>领取悬赏</button>' + abandonButton(f, q) + '</div>'
        + '</article>';
    }
    if (q.mode === "dispatch") {
      // 派遣类突发任务：选团员 + 预测成功率 + 派遣
      const available = state.members.filter(m => !m.destroyed);
      const chosen = available.find(m => m.id === q.selectedMemberId) || available[0];
      const opts = available.map(m =>
        '<option value="' + esc(m.id) + '"' + (chosen && m.id === chosen.id ? ' selected' : '') + '>'
        + esc(m.name) + "（" + (SKILL_CN[q.skill] || q.skill) + " Lv." + Engine.Settle.levelOf(m.skills[q.skill] || 0) + "）</option>").join("");
      const hint = chosen ? Math.round(Engine.Faction.missionSuccessChance(chosen, q,state) * 100) : 0;
      const targetLv = Engine.Faction.missionSkillTarget(q.difficulty);
      return '<article class="fac-mission-card fac-mission-dispatch">'
        + '<div class="fac-mission-top"><span class="fac-mission-type urgent">紧急派遣</span>' + diffBadge(q) + '<span class="fac-mission-code">OPS / ' + esc(q.skill || "FIELD") + '</span></div>'
        + '<h4>' + esc(q.title || "突发委托") + '</h4>'
        + '<p>' + esc(q.desc || "派遣一名成员执行势力委托。") + '</p>'
        + '<div class="fac-mission-tools"><label>执行成员<select class="mbr-sel fac-mission-select" data-qid="' + esc(q.id) + '" data-fid="' + esc(f.id) + '">' + (opts || '<option value="">无可用成员</option>') + '</select></label>'
        + '<div class="fac-chance"><span title="技能达到目标等级时基础成功率为100%；舰级和势力亲和可提前提高成功率">预估成功率</span><b id="chance_' + esc(q.id) + '">' + hint + '%</b><small>目标技能 Lv.' + targetLv + '</small></div>'
        + '<button class="sm primary" data-act="attempt:' + esc(f.id) + ':' + esc(q.id) + '"' + (chosen ? "" : " disabled") + '>派遣执行</button></div>'
        + '<div class="fac-mission-bottom">' + reward + abandonButton(f, q) + '</div></article>';
    }
    const have = Engine.Faction.questStockOf ? Engine.Faction.questStockOf(state, q) : (state.res[q.item] || 0);
    const can = have >= q.qty;
    const progress = q.qty > 0 ? Math.min(100, Math.round(have / q.qty * 100)) : 0;
    const asset = q.source === "equipment" || q.source === "ship";
    let itemName = resName(q.item);
    if (q.source === "ship" && Data.Ships && Data.Ships.shipById) {
      const d = Data.Ships.shipById(q.item); if (d && d.name) itemName = d.name;
    } else if (q.source === "equipment" && Data.Equipment && Data.Equipment.byId) {
      const d = Data.Equipment.byId(q.item); if (d && d.name) itemName = d.name;
    }
    const typeLabel = q.source === "ship" ? "舰船交付" : q.source === "equipment" ? "装备交付" : q.source === "booster" ? "增强剂交付" : "物资交付";
    // 资产类任务（船/装备）的库存口径是「可交付实例数」，不是资源数量，文案与单位随之区分
    const actLabel = q.source === "ship" ? "交付舰船" : q.source === "equipment" ? "交付装备" : q.source === "booster" ? "交付增强剂" : "交付物资";
    const unit = q.source === "ship" ? " 艘" : q.source === "equipment" ? " 件" : q.source === "booster" ? " 瓶" : "";
    return '<article class="fac-mission-card fac-mission-delivery">'
      + '<div class="fac-mission-top"><span class="fac-mission-type">' + typeLabel + '</span>' + diffBadge(q) + '<span class="fac-mission-code">SUPPLY / ' + esc(q.item || "CARGO") + '</span></div>'
      + '<h4>交付 ' + esc(itemName) + (q.enhance ? ' <span class="fac-enh-tag">+' + q.enhance + '</span>' : '') + '</h4>'
      + '<p>' + esc(q.desc || "提交指定物资以换取势力报酬。") + '</p>'
      + '<div class="fac-stock"><div><span>' + (asset ? "可交付" : "库存进度") + '</span><b>' + fmt(Math.floor(have)) + ' / ' + fmt(q.qty) + unit + '</b></div><i><b style="width:' + progress + '%"></b></i></div>'
      + '<div class="fac-mission-bottom">' + reward + '<button class="sm primary" data-act="deliver:' + esc(f.id) + ':' + esc(q.id) + '"' + (can ? "" : " disabled") + '>' + actLabel + '</button>' + abandonButton(f, q) + '</div>'
      + '</article>';
  }

  function viewFactionDirectory(factions) {
    const Rep = Data.Reputation;
    // 「关系稳固」= 尊敬及以上（sign >= 2）
    const trusted = factions.filter(f => Rep && Rep.signOf(f.rep) >= 2).length;
    let html = '<div class="fac-grid">';
    for (const f of factions) {
      const meta = Data.Factions.factionById(f.id);
      if (!meta) continue;
      const c = meta.contact || {};
      const rep = Number(f.rep) || 0;
      const tier = Rep ? Rep.tierOf(rep) : null;
      const prog = Rep ? Rep.progressOf(rep) : null;
      const pct = prog ? Math.round(prog.ratio * 100) : 100;
      // 静默集群：不设声望、不显示声望（野怪势力，只作为战斗目标存在）
      const noRep = meta.questGiver === false;
      const scale = noRep ? "静默集群" : (meta.tier === "major" ? "核心势力" : (meta.scale || "地方势力"));
      const portrait = c.img
        ? '<img src="' + esc(c.img) + '" alt="" loading="lazy">'
        : '<span>◈</span>';
      const repRow = noRep
        ? '<div class="fac-relation no-rep"><div><span>声望</span><b>不适用<small> · 无外交关系</small></b></div><i><b style="width:0%"></b></i></div>'
        : '<div class="fac-relation"><div><span>' + esc(tier ? tier.name : "中立") + '</span><b>' + fmt(rep) + (prog ? '<small> / ' + fmt(prog.next) + '</small>' : '<small> · 已满</small>') + '</b></div><i><b style="width:' + pct + '%;background:' + esc(tier ? tier.color : "#8894a6") + '"></b></i></div>';
      html += '<article class="fac-card' + (noRep ? ' hostile' : '') + '" style="--fac-color:' + esc(meta.color || "#4fc4d3") + '">'
        + '<div class="fac-card-signal"><span><i></i> NETWORK NODE</span><b>' + (meta.tier === "major" ? "CORE" : "LOCAL") + '</b></div>'
        + '<div class="fac-card-identity"><div class="fac-portrait">' + portrait + '</div><div class="fac-card-name"><small>' + esc(scale) + '</small><h3>' + esc(meta.name) + '</h3>'
        + (c.name ? '<span>' + esc(c.name) + (c.title ? ' / ' + esc(c.title) : '') + '</span>' : '<span>未登记联络人</span>') + '</div></div>'
        + '<p class="fac-card-blurb">' + esc(meta.blurb || "暂无势力档案。") + '</p>'
        + repRow
        + '<div class="fac-card-foot"><span>' + (noRep ? '无委托协议' : '委托协议已接入') + '</span><span class="fac-node-id">ID · ' + esc(meta.id.toUpperCase()) + '</span></div>'
        + '</article>';
    }
    html += '</div>';
    return '<div class="fac-overview"><div><small>登记节点</small><b>' + factions.length + '</b></div><div><small>关系稳固</small><b>' + trusted + '</b></div><div><small>协议状态</small><b>ONLINE</b></div></div>' + html;
  }

  // 委托终端（2026-12-05）：一家势力一个标签页，每页固定三个任务位。
  //   第 1~cap 位：有单显示任务卡，没单显示补单倒计时；cap 之后：显示「去科技研究」，
  //   指向 questslot_1 / questslot_2（后勤线全局科技，一次研究所有势力都 +1 位）。
  //   未开放位不发包、不占补单冷却；切换势力只改内存选中项，不写存档。
  function viewFactionMissions(board, taskCount) {
    const F = Engine.Faction;
    const cap = (F && F.boardCap) ? F.boardCap(state) : 1;
    const refillInterval = (F && F.missionCdMs) ? F.missionCdMs(state) : 1800000;
    const refillIntervalText = (F && F.cooldownText) ? F.cooldownText(refillInterval) : "30 分钟";
    const refreshLeft = (F && F.questRefreshRemaining) ? F.questRefreshRemaining(state, Date.now()) : 3;
    let html = '<div class="fac-mission-intro"><div><span class="fac-kicker">CONTRACT UPLINK / ' + String(taskCount).padStart(2, "0") + ' ACTIVE</span><h3>外部委托终端</h3><p>一家势力一个标签页，每页最多三个任务位。提交物资或派遣成员完成行动，可获取星币与声望；每个势力共享补单节拍，有空位时每轮最多补 1 单。「委托席位」科技增加存单容量，不加快补单。刷新只重掷尚未备齐物资的单，已备齐的物资单与已开打的悬赏不受影响；放弃委托或派遣失败会重置该势力的补单节拍。</p></div><span class="fac-refresh">每势力 <b>' + esc(refillIntervalText) + '</b> 补 1 单 · 板上限 <b>' + cap + '</b> 单 · 今日刷新 <b>' + refreshLeft + '/3</b></span></div>';
    // 第五轮：委托页内二级分段「常规委托｜专项委托」，常规默认选中。
    const MGVS = window.NSK && NSK.UI && NSK.UI.MiningGuildContractView;
    const SCVS = window.NSK && NSK.UI && NSK.UI.StrategicContractView;
    const specialOn = !!(MGVS && MGVS.getSection && MGVS.getSection() === "special");
    const strategicOn = !!(MGVS && MGVS.getSection && MGVS.getSection() === "strategic");
    const regularOn = !specialOn && !strategicOn;
    html += '<div class="mgc-seg" role="tablist" aria-label="委托类型">'
      + '<button type="button" role="tab" aria-selected="' + regularOn + '" class="mgc-seg-btn' + (regularOn ? ' on' : '') + '" data-act="mgcSection:regular">常规委托</button>'
      + '<button type="button" role="tab" aria-selected="' + specialOn + '" class="mgc-seg-btn' + (specialOn ? ' on' : '') + '" data-act="mgcSection:special">专项委托</button>'
      + '<button type="button" role="tab" aria-selected="' + strategicOn + '" class="mgc-seg-btn' + (strategicOn ? ' on' : '') + '" data-act="mgcSection:strategic">战略合约</button></div>';
    if (strategicOn) return html + (SCVS && SCVS.renderSection ? SCVS.renderSection() : '<div class="fac-empty">战略合约模块未加载。</div>');
    if (specialOn) return html + (MGVS && MGVS.renderSection ? MGVS.renderSection() : '<div class="fac-empty">专项委托模块未加载。</div>');
    if (!board.length) return html + '<div class="fac-empty">当前没有可发布委托的势力。</div>';

    let cur = null;
    for (const f of board) if (f.id === missionFaction) { cur = f; break; }
    if (!cur) { cur = board[0]; missionFaction = cur.id; }

    html += '<div class="fac-mission-tabs" role="tablist" aria-label="势力委托页">';
    for (const f of board) {
      const m = Data.Factions.factionById(f.id);
      if (!m) continue;
      const on = f.id === missionFaction;
      // 可交互 = 有单能立刻点按钮：交付单库存够、击杀单进度满、派遣单有可用成员。
      // 判据与任务卡按钮的 disabled 同源，不另造一套「可完成」口径。
      let readyN = 0;
      for (const q of (f.quests || [])) {
        let ok = false;
        if (q.mode === "kill") ok = !!(F && F.killQuestReady && F.killQuestReady(q));
        else if (q.mode === "dispatch") ok = state.members.some(mm => !mm.destroyed);
        else {
          const have = (F && F.questStockOf) ? F.questStockOf(state, q) : (state.res[q.item] || 0);
          ok = have >= (q.qty || 0);
        }
        if (ok) readyN++;
      }
      html += '<button type="button" role="tab" aria-selected="' + on + '" class="fac-mission-tab' + (on ? ' on' : '') + (readyN ? ' has-ready' : '')
        + '" style="--fac-color:' + esc(m.color || "#4fc4d3") + '" data-act="missionFaction:' + esc(f.id) + '">'
        + '<b>' + esc(m.name) + '</b><small>' + cap + ' / 3 任务位</small>'
        + (readyN ? '<i class="fac-tab-ready" title="有 ' + readyN + ' 单可立即交付 / 领取 / 派遣">' + readyN + '</i>' : '')
        + '</button>';
    }
    html += '</div>';

    const meta = Data.Factions.factionById(cur.id) || {};
    const quests = cur.quests || [];
    const left = (F && F.cooldownLeft) ? F.cooldownLeft(state, cur, gameNow()) : 0;
    const nextTag = quests.length >= cap ? '板已满'
      : (left > 0 ? '下一单 ' + (F.cooldownText ? F.cooldownText(left) : '') : '待补单');
    const rep = Number(cur.rep) || 0;
    const tier = Data.Reputation ? Data.Reputation.tierOf(rep) : null;
    html += '<section class="fac-contract-panel fac-mission-board" style="--fac-color:' + esc(meta.color || "#4fc4d3") + '">'
      + '<header><div class="fac-contract-led"></div><div><small>CONTRACT SOURCE</small><b>' + esc(meta.name || "势力委托") + '</b></div>'
      + '<span class="fac-mission-rep">' + esc((tier ? tier.name : '中立') + ' ' + fmt(rep)) + '</span>'
      + '<span>' + quests.length + ' / ' + cap + ' · ' + esc(nextTag) + '</span>'
      + '<button class="fac-reroll sm" data-act="questRefresh:' + esc(cur.id) + '"' + (refreshLeft > 0 ? "" : " disabled") + ' title="重掷这家势力尚未备齐物资的委托；每日 3 次全局共享，UTC+8 零点重置。点击后会先弹出确认框。">刷新 · 剩 ' + refreshLeft + '</button></header>'
      + '<div class="fac-mission-hint">每个势力共享补单节拍，当前间隔 ' + esc(refillIntervalText) + '；「委托席位」只增加存单容量。当前 ' + cap + ' 位，研究后最多 3 位。</div>'
      + '<div class="fac-mission-slots">';
    for (let i = 0; i < 3; i++) {
      if (quests[i]) { html += factionMissionCard(cur, quests[i]); continue; }
      if (i >= cap) {
        const tid = i === 1 ? 'questslot_1' : 'questslot_2';
        const tname = i === 1 ? '委托席位 I' : '委托席位 II';
        html += '<article class="fac-mission-card fac-mission-lock"><div class="fac-lock-mark">◇</div>'
          + '<b>第 ' + (i + 1) + ' 个委托席位未开放</b>'
          + '<p>研究「' + tname + '」后解锁。这是全局科技，一次研究所有势力都 +1 个任务位。</p>'
          + '<button class="sm" type="button" data-act="questTech:' + tid + '">去科技研究 · ' + tname + '</button></article>';
      } else {
        const slotLeft = left;
        html += '<article class="fac-mission-card fac-mission-wait"><b>第 ' + (i + 1) + ' 单 · 待补单</b>'
          + '<p>该势力每轮最多补 1 单' + (slotLeft > 0 ? '<br>下一单剩余 ' + esc(F && F.cooldownText ? F.cooldownText(slotLeft) : '') : '，下一轮可补单') + '</p></article>';
      }
    }
    html += '</div></section>';
    return html;
  }

  // ============================================================
  // 势力商店（2026-11-28 实装）
  //   设计正本：深空星疆·势力商店_设计稿.md（41 张蓝图 = 装备 27 + 舰船 14）
  //   ★ 2026-12-01：26 张增强剂蓝图移出（1 代即不可购买，走考古 + 货柜）
  //   目录/校验/扣款全在 Engine.FactionShop（引擎单一入口），本层只负责渲染与转发点击。
  //   sansha 静默集群 14 张挂起（战斗掉落，另开一轮）：商店页只显示「已挂起」说明，不列商品。
  // ============================================================
  let shopFaction = "federation";   // 商店内当前选中的势力页
  let missionFaction = null;        // 委托终端当前选中的势力页（null = 取第一家；只存内存，不进存档）

  function shopCard(it) {
    const FS = Engine.FactionShop;
    const r = FS.check(state, it);
    const owned = r.tone === "owned";
    const cur = FS.curMeta(it.currency);
    // 外交线「市场准入」：显示折后价，原价留一行划线（判定与扣款都走 FS.priceOf）
    const paid = FS.priceOf ? FS.priceOf(state, it) : it.price;
    const cut = paid < it.price;
    const tip = it.name + "\n" + it.tag + "\n" + it.desc + "\n价格：" + paid + " " + cur.name
      + (cut ? "（原价 " + it.price + "，外交折扣 " + Math.round((1 - paid / it.price) * 100) + "%）" : "")
      + (it.relMin ? "\n声望门槛：" + (FS.relText ? FS.relText(it.relMin) : it.relMin) : "")
      + (it.reqMat ? "\n另付：" + (FS.matNameOf ? FS.matNameOf(it.reqMat.key) : it.reqMat.key) + " ×" + it.reqMat.qty : "")
      + "\n编号：" + (it.key || it.id);
    return '<article class="shop-card' + (owned ? " owned" : "") + (r.tone === "lock" ? " locked" : "") + '">'
      + '<div class="shop-card-head"><b>' + esc(it.name) + '</b><span class="shop-tag">' + esc(it.tag) + '</span></div>'
      + '<p class="shop-card-desc" title="' + esc(tip) + '">' + esc(it.desc) + '</p>'
      + '<div class="shop-card-foot"><span class="shop-price">' + esc(cur.icon || "") + " " + fmt(paid)
      + (cut ? ' <s class="shop-price-old">' + fmt(it.price) + "</s>" : "")
      + ' <small>' + esc(cur.name) + '</small></span>'
      // ★ 12-12：1 代这 6 张蓝图另收加密数据，价格旁边直接写出来（只写进 title 玩家看不到要攒什么）
      + (it.reqMat ? '<span class="shop-reqmat">+' + esc(FS.matNameOf ? FS.matNameOf(it.reqMat.key) : it.reqMat.key)
        + ' ×' + it.reqMat.qty + '</span>' : '')
      + (owned
        ? '<span class="shop-state ok">已拥有</span>'
        : (r.ok
          ? '<button class="sm primary" data-act="shopBuy:' + it.kind + ":" + it.id + '">购买</button>'
          : '<span class="shop-state lock" title="' + esc(r.why) + '">' + esc(r.why) + '</span>'))
      + '</div></article>';
  }

  function viewFactionShop() {
    const FSV = window.NSK && NSK.UI && NSK.UI.FactionShopView;
    if (FSV && FSV.render) return FSV.render();
    return '<div class="fac-empty">势力商店界面未加载（js/ui/faction-shop.js 缺失）。</div>';
  }

  function viewFactions() {
    const factions = state.factions.map(f => ({ ...f, rep: Number(f.rep) || 0 }));
    // questGiver:false 的野怪势力显示在档案中，但不发布委托。
    const board = factions.filter(f => {
      const meta = Data.Factions.factionById(f.id);
      return meta && meta.questGiver !== false;
    });
    const taskCount = board.reduce((sum, f) => sum + ((f.quests || []).length), 0);
    const missionTab = factionSubtab === "missions";
    const shopTab = factionSubtab === "shop";
    const shopTotal = (Engine.FactionShop && Engine.FactionShop.catalog) ? Engine.FactionShop.catalog().total : 0;
    let html = '<section class="faction-page"><header class="fac-page-head"><div><div class="fac-kicker"><i></i> FACTION NETWORK / BORDER SECTOR</div>'
      + '<h2>势力关系网</h2><p>边疆势力情报、关系指数与外部契约接入点。</p></div><div class="fac-head-readout"><small>OPEN CONTRACTS</small><b>' + String(taskCount).padStart(2, "0") + '</b><span>任务协议在线</span></div></header>'
      + '<div class="fac-subtabs" role="tablist" aria-label="势力与任务子页面">'
      + '<button type="button" role="tab" aria-selected="' + (!missionTab && !shopTab) + '" class="fac-subtab' + (!missionTab && !shopTab ? ' on' : '') + '" data-act="factionView:factions"><span class="fac-subtab-index">01</span><span><b>势力档案</b><small>' + factions.length + ' 个关系节点</small></span><i>↗</i></button>'
      + '<button type="button" role="tab" aria-selected="' + missionTab + '" class="fac-subtab' + (missionTab ? ' on' : '') + '" data-act="factionView:missions"><span class="fac-subtab-index">02</span><span><b>任务终端</b><small>' + taskCount + ' 项可用委托</small></span><i>↗</i></button>'
      + '<button type="button" role="tab" aria-selected="' + shopTab + '" class="fac-subtab' + (shopTab ? ' on' : '') + '" data-act="factionView:shop"><span class="fac-subtab-index">03</span><span><b>势力商店</b><small>' + shopTotal + ' 张蓝图在售</small></span><i>↗</i></button></div>'
      + (shopTab ? viewFactionShop() : (missionTab ? viewFactionMissions(board, taskCount) : viewFactionDirectory(factions)))
      + '</section>';
    return html;
  }

  // 获得物品名上色（12-02）：资源名按长度降序一次性替换，长的优先（如「驱逐舰综合舰体组件」
  // 先于「组件」命中），只收 ≥2 字避免短词误伤。缓存随资源表 fingerprint 失效。
  let _lootRx = null, _lootFp = "";
  function lootPattern() {
    const A = Data && Data.Resources && Data.Resources.ALL;
    if (!A) return null;
    const fp = Object.keys(A).length + ":" + Object.keys(A).join(",");
    if (_lootRx && _lootFp === fp) return _lootRx;
    const names = [];
    for (const k in A) {
      const n = A[k] && A[k].name;
      if (typeof n === "string" && n.length >= 2 && names.indexOf(n) < 0) names.push(n);
    }
    names.sort((a, b) => b.length - a.length);
    _lootRx = names.length ? new RegExp(names.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g") : null;
    _lootFp = fp;
    return _lootRx;
  }

  // 事件文案上色（12-01）：人名固定青绿，派系名用 FACTIONS.color。返回已 esc 的 HTML 片段，
  // 待决卡片与日报日志共用同一套，避免卡片有色、日志黑字。ctx 可为 pending 记录或 report 记录。
  // 12-02 加：资源/物品名单独上色（pe-loot），让人名、派系、物品三类信息一眼可分。
  function styledEventText(text, ctx, m) {
    let s = esc(typeof text === "string" ? text : (text == null ? "" : String(text)));
    if (m && m.name) s = s.split(esc(m.name)).join('<span class="pe-actor">' + esc(m.name) + '</span>');
    const D = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
    const F = (ctx && ctx.factionId && D && D.Factions && D.Factions.factionById) ? D.Factions.factionById(ctx.factionId) : null;
    if (F && ctx.factionName && F.color && /^#[0-9a-fA-F]{3,8}$/.test(F.color))
      s = s.split(esc(ctx.factionName)).join('<span style="color:' + F.color + '">' + esc(ctx.factionName) + '</span>');
    // 物品名最后替换：已插入的 <span class="pe-actor"> 等标签是 ASCII，中文物品名不会命中。
    const rx = lootPattern();
    if (rx) { rx.lastIndex = 0; s = s.replace(rx, w => '<span class="pe-loot">' + w + '</span>'); }
    return s;
  }

  // 待决事件面板：有 options / chain 的事件不自动结算，等玩家在这里选择
  function pendingEventsBlock() {
    const list = state.pendingEvents || [];
    if (!list.length) return "";
    const N = (typeof window !== "undefined" && window.NSK.Narrative) || null;
    if (!N || !N.findById) return "";
    let html = '<div class="panel pending-events"><div class="row"><b>待决事件（' + list.length + '）</b>'
      + '<span class="tag warn">需要你的决策</span></div>';
    for (const p of list) {
      const ev = N.findById(p.eventId);
      if (!ev) continue;
      const m = p.memberId ? state.members.find(x => x.id === p.memberId) : null;
      const ip = (x) => styledEventText(N.interpolate ? N.interpolate(x, state, m, p) : x, p, m);
      const rarityClass = ev.scope === "global" ? " pe-global pe-rarity-" + esc(ev.rarity || "normal") : "";
      html += '<div class="pe-card' + rarityClass + '"><div class="pe-head"><b>' + esc(ev.title) + '</b>'
        + (m ? '<span class="tag ghost pe-actor">' + esc(m.name) + '</span>' : "")
        + (ev.scope === "global" ? '<span class="tag pe-global-tag">全局事件</span>' : "")
        + (ev.kind === "chain" ? '<span class="tag good">任务链</span>' : "") + "</div>";
      html += (ev.lines || []).map(l => '<div class="dim">' + ip(l) + "</div>").join("");
      html += '<div class="pe-opts">';
      (ev.options || []).forEach((o, i) => {
        const rq = N.checkRequire(state, m, o.require);
        const chance = (N.chanceOf ? N.chanceOf(o, state, m) : 0.6);
        const chanceTxt = o.success ? ' <span class="pe-chance">' + Math.round(chance * 100) + "%</span>" : "";
        html += '<button class="sm' + (rq.ok ? "" : " disabled") + '"'
          + (rq.ok ? ' data-act="evopt:' + p.uid + ":" + i + '"' : ' disabled title="' + esc(rq.err) + '"') + ">"
          + ip(o.label) + chanceTxt + "</button>";
        if (!rq.ok) html += '<span class="pe-lock">' + esc(rq.err) + "</span>";
      });
      html += "</div></div>";
    }
    html += "</div>";
    return html;
  }

  // ============================================================
  // 右上角设置弹窗的存储状态与手动保存
  // 存储后端由 Core.Storage 决定：浏览器 localStorage / TapTap 沙盒 tap.setStorage / 内存兜底。
  // ============================================================

  let lastManualSaveAt = 0;
  const DISPLAY_SCALE_KEY = "nsk_display_scale_v1";
  const SHOP_CONFIRM_KEY = "nsk_shop_confirm_v1";
  let shopConfirm = true;
  let savingShopConfirm = false;
  const DISPLAY_SCALE_OPTIONS = [80, 90, 100, 110, 120];

  function currentDisplayScale() {
    const S = Core && Core.Storage;
    let value = 100;
    try { value = Number(S && S.getItem ? S.getItem(DISPLAY_SCALE_KEY) : 100); } catch (_) {}
    return DISPLAY_SCALE_OPTIONS.includes(value) ? value : 100;
  }
  function applyDisplayScale(value) {
    const scale = DISPLAY_SCALE_OPTIONS.includes(Number(value)) ? Number(value) : 100;
    if (document.documentElement) document.documentElement.style.zoom = String(scale / 100);
    return scale;
  }

  function settingsSummary() {
    const S = (typeof window !== "undefined" && window.NSK.Core) ? window.NSK.Core.Storage : null;
    const Audio = (typeof window !== "undefined" && window.NSK.Core) ? window.NSK.Core.Audio : null;
    const audio = Audio && Audio.getSettings ? Audio.getSettings() : { bgmEnabled: true, bgmVolume: 60, sfxEnabled: true, sfxVolume: 55 };
    const displayScale = currentDisplayScale();
    const st = S ? S.status() : { backend: "localStorage", label: "浏览器 localStorage", lastError: null };
    const storeKey = (Core && Core.SAVE_KEY) || "nsk_save_v7";
    let bytes = 0;
    try { bytes = String((S ? S.getItem(storeKey) : localStorage.getItem(storeKey)) || "").length; } catch (e) { bytes = 0; }
    const kb = bytes ? (bytes / 1024).toFixed(1) + " KB" : "—";
    const err = st.lastError ? String(st.lastError.errMsg || st.lastError.message || st.lastError) : "";
    const adFreeStatus = Engine.AdFree && Engine.AdFree.status
      ? Engine.AdFree.status(state, Persistence && Persistence.deviceId)
      : { active: false, tier: "none", expiresAt: 0, expired: false };
    const adFreeUsage = Engine.AdFree && Engine.AdFree.usageOf ? Engine.AdFree.usageOf(state) : { used: 0, remaining: 100, limit: 100 };
    const adFreeLabel = adFreeStatus.active
      ? (adFreeStatus.source === "apk" ? "免广 APK · 永久" : adFreeStatus.tier === "monthly" ? "月卡 · 已生效" : "永久 · 已生效")
      : (adFreeStatus.expired ? "月卡已到期" : "未开通");
    const adFreeExpiry = adFreeStatus.active && adFreeStatus.expiresAt
      ? " · 到期 " + new Date(adFreeStatus.expiresAt).toLocaleString("zh-CN", { hour12: false }) : "";
    const adFreeUsageText = adFreeStatus.active
      ? " · 今日免广 " + adFreeUsage.used + "/" + adFreeUsage.limit + "，剩 " + adFreeUsage.remaining + " 次" : "";

    let html = "";

    // —— 音频 ——
    html += '<div class="panel nsk-audio-panel"><div class="row"><b>音频</b><span class="tag">一代循环 BGM</span></div>'
      + '<div class="nsk-audio-line"><div><strong>背景音乐</strong><button class="sm ghost nsk-audio-toggle" data-audio-toggle="bgm">' + (audio.bgmEnabled ? "已开启 · 点击关闭" : "已关闭 · 点击开启") + '</button></div>'
      + '<label><span class="sr-only">背景音乐音量</span><input type="range" min="0" max="100" step="1" value="' + audio.bgmVolume + '" data-audio-volume="bgm" aria-label="背景音乐音量"><output data-audio-value="bgm">' + audio.bgmVolume + '%</output></label></div>'
      + '<div class="nsk-audio-line"><div><strong>战斗音效</strong><button class="sm ghost nsk-audio-toggle" data-audio-toggle="sfx">' + (audio.sfxEnabled ? "已开启 · 点击关闭" : "已关闭 · 点击开启") + '</button></div>'
      + '<label><span class="sr-only">战斗音效音量</span><input type="range" min="0" max="100" step="1" value="' + audio.sfxVolume + '" data-audio-volume="sfx" aria-label="战斗音效音量"><output data-audio-value="sfx">' + audio.sfxVolume + '%</output></label></div>'
      + '<div class="dim">浏览器会在首次操作后开始播放；按键有轻提示音，战斗音效随开火、命中和击毁触发。</div></div>';

    html += '<div class="panel nsk-display-panel"><div class="row"><b>势力商店</b></div>'
      + '<label class="nsk-display-line" for="nsk-shop-confirm"><span><strong>购买二次确认</strong>'
      + '<small>关闭后，购买每日补给和母舰蓝图将直接扣款。补给价格仍会随购买次数上涨。</small></span>'
      + '<select id="nsk-shop-confirm" class="nsk-display-select"' + (savingShopConfirm ? ' disabled' : '') + '>'
      + '<option value="1"' + (shopConfirm ? ' selected' : '') + '>开启</option>'
      + '<option value="0"' + (!shopConfirm ? ' selected' : '') + '>关闭</option></select></label></div>';

    // —— 桌面显示比例 ——
    html += '<div class="panel nsk-display-panel"><div class="row"><b>显示</b><span class="tag">桌面适配</span></div>'
      + '<label class="nsk-display-line" for="nsk-display-scale"><span><strong>界面比例</strong><small>调整游戏内容在当前窗口中的大小</small></span>'
      + '<select id="nsk-display-scale" class="nsk-display-select" aria-label="界面比例">'
      + DISPLAY_SCALE_OPTIONS.map(function (scale) {
        return '<option value="' + scale + '"' + (displayScale === scale ? ' selected' : '') + '>'
          + (scale === 100 ? '标准 · 100%' : scale + '%') + '</option>';
      }).join("")
      + '</select></label><div class="dim">缩小可在窗口内看到更多内容，放大便于阅读；不会更改系统显示器分辨率。</div></div>';

    // —— 存储后端 ——
    html += '<div class="panel"><div class="row"><b>存储</b>'
      + '<span class="tag ' + (st.backend === "memory" ? "warn" : "good") + '">' + esc(st.label) + "</span>"
      + '<span class="tag">存档 ' + kb + '</span></div>'
      + '<div class="dim">存档键 <code>' + esc(storeKey) + "</code> · 格式 v8"
      + (st.backend === "tap" ? " · TapTap 沙盒单键上限 1MB / 总量 10MB，已自动写入 tap.setStorage" : "")
      + (st.backend === "tapfile" ? " · 已写入 TapTap 本地文件（tapfile://usr），不占用浏览器存储" : "")
      + (st.backend === "memory" ? " · ⚠ 当前环境不支持持久化，进度只保留在本次会话" : "")
      + (err ? " · ⚠ 最近异常：" + esc(err) : "")
      + "</div>"
      // 写入失败的显式告警（#59）：以前只有 console 里能看到，玩家全无感知。
      + (function () {
        const Sx = (Core && typeof Core.saveStats === "function") ? Core.saveStats() : null;
        if (!Sx) return "";
        if (Persistence && Persistence.tempReadOnly) return '<div class="dim" style="color:#e2695b">⚠ 临时只读模式：本地存储写入失败，当前进度不会保存，也不会覆盖云档。请先「导出存档」留底，重启后再试。</div>';
        if (Sx.ok === false) return '<div class="dim" style="color:#e2695b">⚠ 最近一次写入失败（本地存储已满或不可写）。请先「导出存档」留底，再清理浏览器空间。</div>';
        if (Sx.nearLimit) return '<div class="dim" style="color:#e9b57f">⚠ 存档已越过 ' + Math.round(Sx.softLimit / 1024) + " KB 异常告警线（当前 " + Sx.kb + " KB，正常约 35KB）；建议先导出备份，再检查是否混入了大块静态数据。</div>";
        return "";
      })()
      + "</div>";

    // —— 免广权益 ——
    html += '<div class="panel nsk-adfree-panel"><div class="row"><b>免广权益</b>'
      + '<span class="tag ' + (adFreeStatus.active ? "good" : adFreeStatus.expired ? "warn" : "") + '">' + adFreeLabel + '</span></div>'
      + '<div class="dim">有效期间：广告奖励免看广告领取 · 每日最多 100 次免广 · 考古与战斗稀有掉落率 ×2 · 团员技能经验 ×2' + adFreeExpiry + adFreeUsageText + '</div></div>';

    // —— 礼包码兑换 ——
    html += '<div class="panel nsk-adfree-panel"><div class="row"><b>礼包码</b></div>'
      + '<div class="dim">每份礼包限当前存档领取一次。</div>'
      + '<form id="nsk-adfree-form" class="nsk-adfree-form">'
      + '<label class="sr-only" for="nsk-adfree-code">礼包码</label>'
      + '<input id="nsk-adfree-code" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="输入礼包码">'
      + '<button id="nsk-adfree-redeem" class="sm primary" type="submit">兑换</button>'
      + '</form><div id="nsk-settings-hint" class="save-status" role="status" aria-live="polite"></div></div>';

    // —— 手动存档 ——
    html += '<div class="panel"><div class="row"><b>手动存档</b>'
      + (lastManualSaveAt
        ? '<span class="tag good">上次手动 ' + new Date(lastManualSaveAt).toLocaleString("zh-CN", { hour12: false }) + "</span>"
        : '<span class="tag">本次会话未手动保存</span>')
      + "</div>"
      + '<div class="dim">游戏每 5 秒自动保存；切设备、关页面前建议点一次立即保存。</div>'
      + '<button class="sm" id="nsk-save-now">立即保存</button><button class="sm" id="nsk-save-scan">存档诊断</button></div>';
    return html;
  }

  let achGroup = 0, achStatus = 0;
  let bronzeSecretTapCount = 0, bronzeSecretTapStartedAt = 0, bronzeSecretTapLastAt = 0;
  // 排行（2026-12-22，参考 1 代标准服技能排行榜）：页面/交互在 js/ui/leaderboard.js
  function viewLeaderboard() {
    const LBv = window.NSK && NSK.UI && NSK.UI.Leaderboard;
    if (LBv && LBv.html) return LBv.html(state);
    return '<div class="panel"><div class="dim">排行榜界面未加载（js/ui/leaderboard.js 缺失）。</div></div>';
  }

  function viewAchievements() {
    const MVv = (window.NSK && NSK.UI && NSK.UI.MasteryView) || null;
    const achTabsHtml = MVv ? ('<div class="seg-tabs mv-tabs" role="tablist" aria-label="成就与军团精通">'
      + '<button class="sm' + (MVv.active() ? " ghost" : "") + '" data-act="achTab:ach" aria-pressed="' + (!MVv.active()) + '">成就</button>'
      + '<button class="sm' + (MVv.active() ? "" : " ghost") + '" data-act="achTab:mastery" aria-pressed="' + MVv.active() + '">军团精通</button>'
      + '</div>') : '';
    if (MVv && MVv.active()) return achTabsHtml + MVv.html(state);
    const legacyBar = (state.mastery && state.mastery.legacyMigrated && !state.mastery.noticeSeen)
      ? '<div class="mv-legacy panel"><strong>旧版军团精通已替换</strong><div>旧点数与旧节点仅保留为迁移摘要，不兑换新点；当前点数已按成就/核心/许可/势力崇拜/觉醒重新核定，并额外发放 1 张旧档免费重置权益（仅一次）。<button class="sm" data-act="achTab:mastery">查看军团精通与迁移说明 ›</button></div></div>'
      : '';
    const rows = Data.Achievements, progress = Engine.Achievements.sync(state);
    const done = rows.filter(r => progress[r.id].done);
    const groups = ["全部分类", ...new Set(rows.map(r => r.group))];
    const filter = r => !achGroup || r.group === groups[achGroup];
    const tiers = ["铜","银","金","传奇"];
    const medal = tier => {
      const n = tiers.indexOf(tier);
      return '<svg class="ach-medal" aria-hidden="true" viewBox="0 0 48 52" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 4h24l-4 14H16z" fill="currentColor" fill-opacity=".16"/><path d="M19 4l2 11m8-11-2 11"/><path d="M24 13l15 8v17l-15 9-15-9V21z" fill="currentColor" fill-opacity=".13"/>' +
        (n > 0 ? '<path d="M24 17l11 6v13l-11 7-11-7V23z"/>' : '') +
        (n > 1 ? '<path d="M6 22v15l5 6m31-21v15l-5 6"/>' : '') +
        '<path fill="currentColor" stroke="none" d="M24 20l2.7 7.3L34 30l-7.3 2.7L24 40l-2.7-7.3L14 30l7.3-2.7z"/>' +
        (n === 3 ? '<path d="M2 25v10m44-10v10M17 47l7 4 7-4"/>' : '') + '</svg>';
    };
    const tally = (all,test) => all.filter(test).length;
    const buttons = (items,cmd,selected) => items.map((name,i) => {
      const num = cmd === "achGroup" ? tally(rows,r=>!i || r.group===name) :
        tally(rows,r=>filter(r) && (!i || progress[r.id].done === (i===2)));
      return '<button class="sm" aria-pressed="' + (i===selected) + '" data-act="' + cmd + ':' + i + '">' + esc(name) + '<small>' + num + '</small></button>';
    }).join("");
    const list = rows.filter(r => filter(r) && (!achStatus || progress[r.id].done === (achStatus === 2)));
    const bar = (v,max) => '<span class="ach-track"><i style="width:'+100*v/max+'%"></i></span>';
    const hours = done.reduce((n,r)=>n+r.hours,0);
    return achTabsHtml + legacyBar + `<div class="ach-head"><h2>成就</h2><span>累计获得 <strong>${hours}</strong> 小时科研工时</span><button class="sm" data-act="tab:tech">前往科技 ›</button></div>
      <section class="ach-summary"><div class="ach-total"><div>总进度 <b>${done.length} / ${rows.length}</b></div>${bar(done.length,rows.length)}</div>
      ${tiers.map(t=>`<div class="ach-grade" data-tier="${t}">${medal(t)}<div>${t}级<b>${tally(done,r=>r.tier===t)} / ${tally(rows,r=>r.tier===t)}</b></div></div>`).join("")}</section>
      <div class="ach ach-groups">${buttons(groups,"achGroup",achGroup)}</div>
      <div class="ach ach-status">${buttons(["全部","未解锁","已解锁"],"achStatus",achStatus)}<span>解锁后科研工时自动入账</span></div>
      <div class="ach-list">${list.map(r=>{
        const p=progress[r.id];
        return `<article class="ach-item${p.done?" earned":""}" data-tier="${r.tier}">
          <header><span>${r.id}</span><b>${r.tier}级</b>${esc(r.group)}<em>${p.done?"✓ 已解锁":"未解锁"}</em></header>
          <div class="ach-body">${medal(r.tier)}<div><strong>${esc(r.name)}</strong><div>${esc(r.goal)}</div></div></div>
          <footer><span>+${r.hours} 小时</span>${bar(p.value,p.target)}<span>${p.done?"已入账":p.value.toLocaleString()+" / "+p.target.toLocaleString()}</span></footer>
        </article>`;
      }).join("") || '<div class="panel dim">当前筛选下没有成就。</div>'}</div>`;
  }

  function showAdFreeRequestCode() {
    const AdFree = Engine.AdFree;
    if (AdFree && AdFree.isSupported && !AdFree.isSupported()) {
      toast("当前运行环境暂不支持离线授权码验证"); return;
    }
    const request = AdFree && AdFree.requestCode ? AdFree.requestCode(state) : "";
    if (!request) { toast("当前军团申请码暂不可用，请稍后重试"); return; }
    const d = document.createElement("dialog");
    d.className = "save-picker";
    d.setAttribute("aria-labelledby", "adfree-request-title");
    d.innerHTML = '<header><h2 id="adfree-request-title">免广授权申请码</h2></header>'
      + '<section><p>把申请码发给开发者，并注明要开通月卡还是永久授权。收到对应兑换码后，在设置的「礼包码」中输入；月卡从签发时起有效 30 天。</p>'
      + '<textarea id="adfree-request-code" readonly spellcheck="false" aria-label="免广授权申请码"></textarea>'
      + '<div class="save-status" id="adfree-request-status" role="status" aria-live="polite"></div>'
      + '<div class="save-menu"><button class="sm primary" id="adfree-request-copy" type="button">复制申请码</button>'
      + '<button class="sm" id="adfree-request-close" type="button">关闭</button></div></section>';
    document.body.appendChild(d);
    d.querySelector("#adfree-request-code").value = request;
    d.onclose = () => d.remove();
    d.querySelector("#adfree-request-close").onclick = () => { d.close?.(); d.remove(); };
    d.querySelector("#adfree-request-copy").onclick = async function () {
      const field = d.querySelector("#adfree-request-code");
      const status = d.querySelector("#adfree-request-status");
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(request);
          status.textContent = "申请码已复制";
          return;
        }
      } catch (_) { /* TapTap / file 环境可能禁用剪贴板，下面提供手动复制 */ }
      field.focus(); field.select();
      status.textContent = "已选中申请码，请复制后发送给开发者";
    };
    if (d.showModal) d.showModal(); else d.setAttribute("open", "");
  }

  // 任务页签（2026-12-08）：二级切换「新手引导 / 剧情回放」。
  // 新手引导、拓荒许可、剧情回放并列；三页共用任务档案入口。
  // ============================================================
  function viewQuest() {
    const Tu = (window.NSK && window.NSK.UI && window.NSK.UI.Tutorial) || null;
    const Pu = (window.NSK && window.NSK.UI && window.NSK.UI.FrontierPermit) || null;
    const Pv = (Engine.FrontierPermit && Engine.FrontierPermit.view) ? Engine.FrontierPermit.view(state) : null;
    const Dp = window.NSK && window.NSK.UI && window.NSK.UI.DeepSpacePermit;
    const Dv = Engine.DeepSpacePermit && Engine.DeepSpacePermit.view ? Engine.DeepSpacePermit.view(state) : null;
    const S = storyRuntime();
    const storyActive = !!(S && S.hasActive(state));
    const Tm = Engine.Tutorial;
    const guideDot = (Tm && Tm.hasBadge(state)) ? '<i class="tab-dot"></i>' : "";
    const permitDot = ((Pv && Pv.friendly && !Pv.unlocked)
      || (Dv && Dv.lowsecOpen && Dv.rep >= Dv.target && !Dv.unlocked)) ? '<i class="tab-dot"></i>' : "";
    let h = '<h2 style="margin:0 0 8px">任务</h2>';
    h += '<div class="seg-tabs" role="tablist" aria-label="任务页二级切换">'
      + '<button class="sm' + (questSub === "guide" ? "" : " ghost") + '" data-act="questSub:guide">新手引导' + guideDot + '</button>'
      + '<button class="sm' + (questSub === "permit" ? "" : " ghost") + '" data-act="questSub:permit">拓荒许可' + permitDot + '</button>'
      + '<button class="sm' + (questSub === "story" ? "" : " ghost") + '" data-act="questSub:story">剧情回放' + (storyActive ? '<i class="tab-dot"></i>' : "") + '</button>'
      + "</div>";
    if (questSub === "story") h += storyHtml();
    else if (questSub === "permit") {
      h += Pu ? Pu.html(state) : '<div class="panel"><div class="dim">拓荒许可 UI 未加载。</div></div>';
      if (Dp) h += Dp.html(state);
    }
    else if (Tu) {
      h += Tu.html(state);
      requestAnimationFrame(() => Tu.renderFloat(state));
    } else h += '<div class="panel"><div class="dim">任务 UI 未加载（js/ui/tutorial.js）。</div></div>';
    return h;
  }

  // ============================================================
  // 剧情回放（原独立页签）：对话播放器 + 章节列表
  // 数据来自 js/narrative/story.js（由 story-editor.html 生成），
  // 状态存 state.story = { seen[], cur{sceneId,i}|null, flags{} }，随存档走。
  // 有正在播放的剧情时：头像 + 名字 + 正文 +（选项 或 下一句/结束）。
  // 没有时：章节卡列表（已看/未看/开局自动）。
  // ============================================================
  function storyRuntime() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Narrative && window.NSK.Narrative.Story) || null;
  }

  // 选项效果的可见文案（+300 星币 · +20 燃料），让玩家选之前知道代价/收益
  function storyEffText(ef) {
    if (!ef) return "";
    const parts = [];
    if (ef.delta) {
      for (const k in ef.delta) {
        const v = Number(ef.delta[k]) || 0;
        if (!v) continue;
        parts.push((v > 0 ? "+" : "") + v + " " + resName(k));
      }
    }
    if (ef.flag) parts.push("记录关键选择");
    return parts.join(" · ");
  }

  // 剧情回放内容（原独立「剧情」页签，2026-12-08 并入「任务」页签）
  function storyHtml() {
    const S = storyRuntime();
    let html = "";
    if (!S) {
      return html + '<div class="panel"><div class="dim">剧情运行时未加载（js/narrative/story-runtime.js）。</div></div>';
    }
    if (!S.scenes().length) {
      return html + '<div class="panel"><div class="dim">还没有剧情数据。用 story-editor.html 录入后导出 js/narrative/story.js。</div></div>';
    }

    const c = S.current(state);
    if (c) {
      const line = c.line || {};
      const sp = S.speakerOf(line.who);
      const isNarr = !line.who || line.who === "narrator" || (!sp.name && !line.avatar);
      const av = S.avatarOf(line);
      const initial = (sp.name || "旁").trim().charAt(0) || "旁";
      const holo = (line.fx === "holo") || (!line.fx && sp.fx === "holo");
      const choices = Array.isArray(line.choices) ? line.choices : [];

      html += '<div class="story-play"><div class="dlg' + (holo ? " fx-holo" : "") + '">';
      html += '<div class="dlg-head">';
      if (av) {
        // 缺图兜底：onerror 给容器加 .miss → 隐藏 img、露出首字母牌（不出现碎图）
        html += '<div class="dlg-av"><img src="' + esc(av) + '" alt="' + esc(sp.name || "旁白") + '"'
          + ' draggable="false" onerror="this.parentNode.classList.add(\'miss\')">'
          + '<span class="av-ph">' + esc(initial) + "</span></div>";
      }
      html += '<div class="dlg-body">';
      if (!isNarr && sp.name) {
        html += '<div class="dlg-name"' + (sp.color ? ' style="color:' + esc(sp.color) + '"' : "") + ">"
          + esc(sp.name) + "</div>";
      }
      html += '<div class="dlg-text' + (isNarr ? " narr" : "") + '">' + esc(line.text || "") + "</div>";

      if (choices.length) {
        html += '<div class="dlg-choices">';
        choices.forEach((o, i) => {
          const gain = storyEffText(o.effect);
          html += '<button class="dlg-choice" data-act="story:choice:' + i + '">'
            + esc(o.label || ("选项 " + (i + 1)))
            + (gain ? '<span class="ch-gain">' + esc(gain) + "</span>" : "") + "</button>";
        });
        html += "</div>";
      } else {
        const last = (c.index + 1) >= c.total;
        html += '<div class="dlg-bar">'
          + '<button class="sm" data-act="story:next">' + (last ? "结束 ›" : "下一句 ›") + "</button>"
          + (!last && /^prologue_/.test(c.scene.id) ? '<button class="sm ghost" data-act="story:skip">跳到关键选择</button>' : '')
          + '<span class="dlg-prog">' + (c.index + 1) + " / " + c.total + "</span>"
          + '<span class="dim">' + esc(c.scene.title || "剧情记录") + "</span>"
          + "</div>";
      }
      html += "</div></div></div></div>";
      return html;
    }

    const list = S.list(state);
    html += '<div class="panel"><div class="row"><b>章节</b>'
      + '<span class="dim">选项会影响拿到的资源，重看可换选择。</span></div></div>';
    html += '<div class="story-list">';
    for (const sc of list) {
      html += '<div class="story-card">'
        + '<div class="sc-title">' + esc(sc.title) + "</div>"
        + (sc.note ? '<div class="sc-note">' + esc(sc.note) + "</div>" : "")
        + '<div class="sc-foot">'
        + '<button class="sm' + (sc.seen ? " ghost" : "") + '" data-act="story:start:' + esc(sc.id) + '">'
        + (sc.seen ? "重看" : "播放") + "</button>"
        + (sc.seen ? '<span class="sc-badge">已看</span>' : "")
        + (sc.auto ? '<span class="sc-badge auto">开局自动</span>' : "")
        + '<span class="sc-meta">' + sc.total + " 句</span>"
        + "</div></div>";
    }
    html += "</div>";
    return html;
  }

  function viewReport() {
    let html = "<h2>行动日报</h2>";
    html += pendingEventsBlock();
    if (!state.reports.length) html += '<div class="dim">暂无记录。派遣成员或排产后会在此汇总。</div>';
    for (const r of state.reports) {
      const rm = r.memberId ? state.members.find(x => x.id === r.memberId) : null;
      html += '<div class="panel"><div class="row"><b>' + styledEventText(r.title, r, rm) + "</b>" +
        '<span class="dim">' + new Date(r.ts).toLocaleString("zh-CN", { hour12: false }) + "</span></div>" +
        r.lines.map(l => '<div class="dim">· ' + styledEventText(l, r, rm) + "</div>").join("") + "</div>";
    }
    return html;
  }

  // 仓库：物资库存总览。视觉语言对齐一代 cargo（分类色卡片 / 分段标签 / 顶层资源三卡）。
  // ⚠️ WH_CATS 是仓库顶层分段的**唯一登记处**；未登记的原始 cat 由 whCatOf 兜底进「其他」，
  // 不会像 planet 那样整段消失（2026-11-06 踩过）。
  // 2026-12-16（方案 C）：分类与排序全面对齐 1 代 computeCargoSortMeta 口径：
  //   · 顶层顺序：矿石→矿物→行星产物→气体→月矿→特殊物资→消耗品→舰船装备→舰船组件→[2 代新增：宇宙奇珍/泰坦材料/图纸]→交易品；
  //   · 弹药/增强剂/货柜/潜能芯片挂「消耗品」子类，战术材料挂「特殊物资」子类，暗质晶核归「特殊物资」；
  //   · 战利品与考古文物合并为 1 代「交易品」单标签，统一一键回收；
  //   · 组内排序：资源按档位（=采集等级）升序、装备按功能分组且组内等级降序、组件按 Lv1/15/35/55/80/90 分组；
  //   · 二级小分类标题 + 三级筛选条（仅选中非「全部」页签时出现）。
  const WH_CATS = [
    { id: "all", name: "全部" },
    { id: "ore", name: "矿石" },
    { id: "mineral", name: "矿物" },
    { id: "planet", name: "行星产物" },
    { id: "gas", name: "气体" },
    { id: "moon_ore", name: "月矿" },
    { id: "special", name: "特殊物资" },
    { id: "consumable", name: "消耗品" },
    { id: "equip", name: "舰船装备" },
    { id: "component", name: "舰船组件" },
    { id: "cosmic", name: "宇宙奇珍" },
    { id: "titan", name: "泰坦材料" },
    { id: "blueprint", name: "图纸" },
    { id: "trade", name: "交易品" },
    { id: "other", name: "其他" },
  ];
  // 顶层资源在页首三卡展示，不重复进网格
  const WH_TOP = ["credits", "fuel", "lp"];
  // 分段顺序从 WH_CATS 派生
  const WH_ORDER = WH_CATS.map(c => c.id).filter(id => id !== "all");
  // 分类标签查表（含 other 兜底）
  const WH_CAT_NAME = WH_CATS.reduce((a, c) => { a[c.id] = c.name; return a; }, {});
  const WH_CAT_IDS = WH_CATS.reduce((a, c) => { a[c.id] = 1; return a; }, {});
  // 详情卡徽标用原始 cat 名：1 代并入大标签后仍需显示子类自己的名字（弹药/战术材料/增强剂/货柜）
  const WH_RAW_NAME = Object.assign({}, WH_CAT_NAME, {
    ammo: "弹药", tactic: "战术材料", booster: "增强剂", cargo: "货柜",
  });

  // 原始 cat → 顶层分段：1 代把弹药/增强剂/货柜收进「消耗品」，战术材料收进「特殊物资」。
  function whCatOf(key, meta) {
    const raw = meta && meta.cat ? meta.cat : "other";
    if (raw === "top" || raw === "equip") return null;          // 顶层走页首三卡；装备走 state.equipment
    if (raw === "ammo" || raw === "booster" || raw === "cargo") return "consumable";
    if (raw === "tactic") return "special";
    if (key && key.indexOf("chip_") === 0) return "consumable";  // 1 代：潜能芯片族挂「消耗品 › 潜能芯片」
    if (key === "morph_alloy") return "special";                 // 1 代：暗质晶核（莫尔石）归特殊物资
    return WH_CAT_IDS[raw] ? raw : "other";
  }

  // 装备功能分组（1 代 getEquipmentFunctionGroup 同口径；2 代 bonus 键名补 *Percent/shieldRepair 变体）
  const WH_EQUIP_GROUPS = ["武器", "无人机", "维修", "采矿", "采气", "打捞", "考古", "改装件", "其他"];
  const WH_EQUIP_RANK = WH_EQUIP_GROUPS.reduce((a, g, i) => { a[g] = i; return a; }, {});
  function whEquipGroup(eq) {
    if (!eq) return "其他";
    if (eq.drone || eq.droneGear) return "无人机";
    if (eq.slot === "rig") return "改装件";
    const c = eq.combat || {};
    if (c.kind === "weapon") return "武器";
    if (c.kind === "repair") return "维修";
    const b = eq.bonuses || {};
    if ("salvageEfficiency" in b) return "打捞";
    if (eq.archaeology === true || "archaeologyScan" in b || "archaeologyStabilizer" in b
      || "archaeologyDecoder" in b || "archaeologyCycleReduction" in b
      || "archaeologyScanPercent" in b || "archaeologyCycleReductionPercent" in b
      || "archaeologyInterferenceReduction" in b || "archaeologyNonFatalAvoid" in b
      || "archaeologyCopyChance" in b) return "考古";
    if ("miningEfficiency" in b || "miningLaserEfficiency" in b) return "采矿";
    if ("gasEfficiency" in b || "gasLaserEfficiency" in b) return "采气";
    if ("shieldCapacity" in b || "armorCapacity" in b || "structureCapacity" in b || "hullCapacity" in b
      || "shieldCapacityPercent" in b || "armorCapacityPercent" in b || "structureCapacityPercent" in b
      || "shieldRepair" in b || "armorRepair" in b) return "维修";
    return "其他";
  }

  // 舰船组件等级档位（1 代 SHIP_COMPONENT_RECIPES.level：1/15/35/55/80/90，按舰级）
  const WH_COMPONENT_LEVEL = { frigate: 1, destroyer: 15, cruiser: 35, battleship: 55, capital: 80, supercapital: 90 };
  const WH_COMPONENT_CLASS = (function () {
    const map = {};
    const R = Data.Recipes;
    if (R && R.COMPONENT && R.componentClassOf) {
      R.COMPONENT.forEach(function (r) { if (r && r.out) map[r.out] = r.titan ? "titan" : R.componentClassOf(r); });
    }
    return map;
  })();
  // 资源注册序（同档位内稳定排序：1 代按采集等级唯一排序，2 代同 tier 用注册序保持 1 代同样的稳定顺序）
  const WH_RES_INDEX = (function () {
    const map = {};
    const all = (Data.Resources && Data.Resources.ALL) || null;
    if (all) Object.keys(all).forEach(function (k, i) { map[k] = i; });
    return map;
  })();
  const WH_ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5 };
  function whRomanOf(s) { return WH_ROMAN[String(s || "").toUpperCase()] || 0; }

  // 单个仓库条目的分层排序元数据（对应 1 代 computeCargoSortMeta 返回的 subRank/subLabel/primary/secondary）
  function whSortMeta(it) {
    const m = { subRank: 0, subLabel: null, primary: 0, secondary: "" };
    const top = it.topCat, nm = it.name || "", key = it.key || "";
    if (top === "ore" || top === "mineral" || top === "planet" || top === "gas" || top === "moon_ore") {
      const tier = Number(it.tier) || 99;
      m.primary = tier * 1000 + ((WH_RES_INDEX[key] || 0) % 1000);
      return m;
    }
    if (top === "component") {
      const cls = WH_COMPONENT_CLASS[key] || "frigate";
      const lvl = WH_COMPONENT_LEVEL[cls] || 1;
      m.subRank = lvl; m.subLabel = "Lv" + lvl + " 组件"; m.primary = lvl;
      return m;
    }
    if (top === "equip") {
      const grp = whEquipGroup(it.equip);
      m.subRank = WH_EQUIP_RANK[grp] != null ? WH_EQUIP_RANK[grp] : 7;
      m.subLabel = grp;
      m.primary = -(it.equip && it.equip.level ? it.equip.level : 0);   // 组内等级降序（高等级在前）
      return m;
    }
    if (top === "special") {
      const AC = Data.ArchaeologyContent;
      const art = (key.indexOf("art:") === 0 && AC && AC.artifactById) ? AC.artifactById(key.slice(4)) : null;
      if (art && art.category === "calibration") {
        m.subRank = 0; m.subLabel = "校准基体"; m.primary = whRomanOf(art.tier); m.secondary = nm;
      } else if (/通行密钥|准入密钥/.test(nm)) {
        m.subRank = 1; m.subLabel = "通行密钥"; m.secondary = nm;
      } else if (key.indexOf("enc_") === 0 || /加密数据/.test(nm)) {
        m.subRank = 2; m.subLabel = "势力密钥";
        m.primary = /低/.test(nm) ? 0 : (/中/.test(nm) ? 1 : (/高/.test(nm) ? 2 : 0));
        m.secondary = nm;
      } else if (/协议/.test(nm)) {
        m.subRank = 3; m.subLabel = "协议材料"; m.secondary = nm;
      } else if (it.rawCat === "tactic" || key.indexOf("tactic:") === 0) {
        m.subRank = 4; m.subLabel = "战术材料";
        const tk = key.match(/tactic:t(\d+)/);
        m.primary = tk ? Number(tk[1]) : 0; m.secondary = nm;
      } else if (/核心/.test(nm)) {
        m.subRank = 5; m.subLabel = "核心素材"; m.secondary = nm;
      } else if (/生产许可/.test(nm)) {
        m.subRank = 6; m.subLabel = "装备生产许可"; m.secondary = nm;
      } else if (/神经植入体/.test(nm)) {
        m.subRank = 7; m.subLabel = "神经植入体"; m.secondary = nm;
      } else if (/数据/.test(nm)) {
        m.subRank = 8; m.subLabel = "舰船数据"; m.secondary = nm;
      } else {
        m.subRank = 9; m.subLabel = "其他掉落"; m.secondary = nm;
      }
      return m;
    }
    if (top === "consumable") {
      const raw = it.rawCat || "";
      if (raw === "ammo" || key.indexOf("ammo_") === 0) {
        m.subRank = 0; m.subLabel = "弹药"; m.secondary = nm;
        // 三型各 T1→T2 相邻：弹种序（laser/missile/cannon）×10 + 档位
        const ab = ammoBaseOf(key);
        m.primary = (AMMO_T2_ORDER[ab] != null ? AMMO_T2_ORDER[ab] : 9) * 10 + (key.indexOf("@t2") > 0 ? 1 : 0);
      } else if (/维修膏/.test(nm)) {
        m.subRank = 11; m.subLabel = "维修耗材"; m.secondary = nm;
      } else if (raw === "cargo" || key.indexOf("cargo_") === 0) {
        const size = (nm.match(/(XL|S|M|L)\s*$/) || [, "M"])[1];
        const order = { S: 0, M: 1, L: 2, XL: 3 };
        m.subRank = 12; m.subLabel = "容器"; m.primary = order[size] != null ? order[size] : 1;
      } else if (raw === "booster" || key.indexOf("booster:") === 0) {
        m.subRank = 13; m.subLabel = "增强剂"; m.secondary = nm;
      } else if (key.indexOf("probe:") === 0) {
        m.subRank = 14; m.subLabel = "考古探针"; m.secondary = nm;
      } else if (key.indexOf("chip_") === 0) {
        m.subRank = 15; m.subLabel = "潜能芯片"; m.secondary = nm;
      } else {
        m.subRank = 99; m.subLabel = "其它"; m.secondary = nm;
      }
      return m;
    }
    return m;
  }

  function whSortCompare(a, b) {
    const x = a._sort || (a._sort = whSortMeta(a));
    const y = b._sort || (b._sort = whSortMeta(b));
    if (x.subRank !== y.subRank) return x.subRank - y.subRank;
    if (x.primary !== y.primary) return x.primary - y.primary;
    if (x.secondary !== y.secondary) return x.secondary < y.secondary ? -1 : 1;
    if (b.stock !== a.stock) return b.stock - a.stock;
    return (a.name || "") < (b.name || "") ? -1 : 1;
  }

  function whCardHtml(e, cat) {
    if (e.kind === "equipInst") {
      const eq = e.equip;
      const nm = eq ? eq.name : (e.itemId || e.key);
      const slotCN = eq ? ({ high: "高槽", mid: "中槽", low: "低槽", rig: "改装件", drone:"无人机" }[eq.slot] || eq.slot) : "";
      const bonuses = eq ? Object.keys(eq.bonuses || {}).map(function (bk) { return Data.Equipment.BONUS_LABELS[bk] || bk; }).join("·") : "";
      const lv = e.level > 0 ? "Lv" + e.level + " · ×" + Number(e.mult).toFixed(3) : "";
      const af = (e.affixes || []).map(function (a) {
        return (a.label || a.series || "") + " " + (a.quality || "") + " +" + (Math.round((Number(a.value) || 0) * 1000) / 10) + "%";
      }).join(" · ");
      const tip = nm + " · 强化实例 ×1" + (lv ? " · " + lv : "") + (af ? " · " + af : "");
      return '<div class="wh-item click is-inst" data-act="whinfo:equipuid:' + esc(e.uid) + '" data-cat="' + cat + '" title="' + esc(tip) + '">'
        + '<div class="wh-top"><span class="wh-ic">' + ((eq?.drone||eq?.droneGear) ? '<img src="'+eq.img+'" alt="" width="30" height="30">' : '🔧') + '</span>'
        + '<span class="wh-nm">' + esc(nm) + "</span>"
        + (lv ? '<span class="wh-inst-lv">' + esc(lv) + "</span>" : "") + "</div>"
        + '<div class="wh-q">×1 <small>' + esc(slotCN + (bonuses ? " · " + bonuses : "")) + "</small></div>"
        + (af ? '<div class="wh-inst-af">' + esc(af) + "</div>" : "") + "</div>";
    }
    if (e.kind === "equip") {
      const eq = e.equip;
      const nm = eq ? eq.name : e.key;
      const slotCN = eq ? ({ high: "高槽", mid: "中槽", low: "低槽", rig: "改装件", drone:"无人机" }[eq.slot] || eq.slot) : "";
      const bonuses = eq ? Object.keys(eq.bonuses || {}).map(function (bk) { return Data.Equipment.BONUS_LABELS[bk] || bk; }).join("·") : "";
      return '<div class="wh-item click" data-act="whinfo:equip:' + e.key + '" data-cat="' + cat + '" title="' + esc(nm + " · 持有 ×" + e.stock) + '">'
        + '<div class="wh-top"><span class="wh-ic">' + ((eq?.drone||eq?.droneGear) ? '<img src="'+eq.img+'" alt="" width="30" height="30">' : '🔧') + '</span>'
        + '<span class="wh-nm">' + esc(nm) + '</span></div>'
        + '<div class="wh-q">×' + e.stock + ' <small>' + slotCN + (bonuses ? " · " + bonuses : "") + '</small></div></div>';
    }
    const m = e.meta;
    const val = Math.floor(e.stock);
    const empty = val <= 0;
    const tier = m.tier ? '<span class="wh-tier t' + m.tier + '">T' + m.tier + "</span>" : "";
    const tip = m.name + (m.tier ? " · T" + m.tier : "") + " · 持有 " + fmt(val);
    return '<div class="wh-item click' + (empty ? " empty" : "") + '" data-act="whinfo:' + e.key + '" data-cat="' + cat + '" title="' + esc(tip) + '">'
      + '<div class="wh-top"><span class="wh-ic">' + resIcon(e.key) + "</span>"
      + '<span class="wh-nm">' + esc(m.name) + "</span>" + tier + "</div>"
      + '<div class="wh-q">' + fmt(val) + "</div></div>";
  }

  // 排序后的条目 → 按 subLabel 分组输出（二级小分类标题 + 各自网格）；subLabel 为 null 时直接一个网格
  function whGroupedHtml(list, cat, showEmpty) {
    const visible = list.filter(function (e) { return e.stock > 0 || showEmpty || e.showWithSibling; });
    if (cat === "equip") {
      const groups = new Map();
      for (const e of visible) {
        const label=(e._sort || whSortMeta(e)).subLabel || "其他";
        if (!groups.has(label)) groups.set(label, []);
        groups.get(label).push(e);
      }
      return [...groups].map(([label, rows]) =>
        '<div class="wh-subhd"><span>'+esc(label)+'</span><i>'+rows.length+'</i></div>'
        + NSK.UI.GearSections.sections(rows, e=>e.equip, e=>whCardHtml(e,cat), "wh-"+esc(label), "wh-grid")
      ).join("");
    }
    let html = "", curSub, gridOpen = false;
    const closeGrid = function () { if (gridOpen) { html += "</div>"; gridOpen = false; } };
    for (const e of visible) {
      const sm = e._sort || (e._sort = whSortMeta(e));
      const sub = sm.subLabel || null;
      if (sub !== curSub) {
        closeGrid();
        curSub = sub;
        if (sub) {
          const cnt = visible.filter(function (x) { return (x._sort || whSortMeta(x)).subLabel === sub; }).length;
          html += '<div class="wh-subhd"><span>' + esc(sub) + "</span><i>" + cnt + "</i></div>";
        }
        html += '<div class="wh-grid">';
        gridOpen = true;
      }
      html += whCardHtml(e, cat);
    }
    closeGrid();
    return html;
  }

  // 考古池持有量（2026-11-27 S6）：文物/探针/凭证真值在 state.archaeology，
  // 不镜像进 state.res（避免双真值）；仓库用命名空间前缀键读取。
  function archStock(st, key) {
    const A = (st && st.archaeology) || {};
    if (typeof key !== "string") return 0;
    if (key.startsWith("art:")) return (A.artifacts && A.artifacts[key.slice(4)]) || 0;
    if (key.startsWith("probe:")) return (A.probes && A.probes[key.slice(6)]) || 0;
    if (key.startsWith("voucher:")) return (A.vouchers && A.vouchers[key.slice(8)]) || 0;
    return 0;
  }

  // 手动「一键回收」的可回收件数：星币类文物 + 功勋信标，校准基体是 S7 材料不参与。
  function archRecyclable() {
    const AC = Data.ArchaeologyContent;
    const A = (state.archaeology && state.archaeology.artifacts) || {};
    let n = 0;
    if (AC && AC.ARTIFACTS) for (const a of AC.ARTIFACTS) {
      if (a.category === "calibration") continue;
      n += A[a.id] || 0;
    }
    return n;
  }
  function archRecycleBtn(cls) {
    const n = archRecyclable();
    return '<button class="' + (cls || "sm ghost") + '" data-act="archRecycle"'
      + (n ? "" : " disabled") + ' title="星币类文物 + 功勋信标一次回收；校准基体保留">♻ 一键回收文物'
      + (n ? " (" + n + ")" : "") + "</button>";
  }

  function viewWarehouse() {
    const res = state.res || {};
    const stockOf = function (k) { return archStock(state, k) || (res[k] || 0); };
    const catEntries = {};
    let totalKinds = 0, ownedKinds = 0;
    for (const k of Object.keys(res)) {
      const m = Data.Resources.meta(k);
      if (!m) continue;                       // 未注册键不进仓库，避免露出裸 id
      const cat = whCatOf(k, m);
      if (!cat) continue;                     // 顶层走页首三卡；装备走 state.equipment
      // 弹药三型（2026-12-18）：T1/T2 分两张卡。T1 用可交付口径（res−ΣT2栈），
      // 让仓库数字与势力委托进度同源；T2 用实例栈合计，避免两档混成一张卡。
      if (ammoBaseOf(k)) {
        const t1 = ammoStockOf(state, k);
        const t2 = ammoStockOf(state, k + "@t2");
        const t1m = ammoMetaOf(k), t2m = ammoMetaOf(k + "@t2");
        (catEntries[cat] = catEntries[cat] || []).push({
          kind: "res", key: k, name: t1m.name, rawCat: "ammo",
          tier: 1, stock: t1, meta: t1m, topCat: cat,
          // #86：仅造了 T2 时 T1 为 0，此时也保留 T1 卡显示 0，与 T2 卡并列——
          // 避免「造了导弹弹药但仓库看不到导弹弹药数量」的误判
          showWithSibling: t2 > 0,
        });
        totalKinds++;
        if (t1 > 0) ownedKinds++;
        (catEntries[cat] = catEntries[cat] || []).push({
          kind: "res", key: k + "@t2", name: t2m.name, rawCat: "ammo",
          tier: 2, stock: t2, meta: t2m, topCat: cat,
        });
        totalKinds++;
        if (t2 > 0) ownedKinds++;
        continue;
      }
      const stock = stockOf(k);
      (catEntries[cat] = catEntries[cat] || []).push({
        kind: "res", key: k, name: m.name, rawCat: m.cat || "other",
        tier: m.tier || 0, stock: stock, meta: m, topCat: cat,
      });
      totalKinds++;
      if (stock > 0) ownedKinds++;
    }
    // 增强剂瓶身（booster:<id>）：不在 Resources.ALL 静态白名单里，新档 state.res 没有这些键；
    // 这里按 BOOSTER_ITEMS 全量补登记（库存 0 也登记），与其他资源一致：
    // 点开「消耗品」能看到「增强剂」二级分组及全部瓶身，开「显示空仓」也可见；已有库存的键不重复加。
    if (typeof window !== "undefined" && window.BOOSTER_ITEMS) {
      for (const bid of Object.keys(window.BOOSTER_ITEMS)) {
        const bk = "booster:" + bid;
        if (Object.prototype.hasOwnProperty.call(res, bk)) continue;
        const bm = Data.Resources.meta(bk);
        if (!bm) continue;
        const bcat = whCatOf(bk, bm);
        if (!bcat) continue;
        (catEntries[bcat] = catEntries[bcat] || []).push({
          kind: "res", key: bk, name: bm.name, rawCat: bm.cat || "other",
          tier: bm.tier || 0, stock: 0, meta: bm, topCat: bcat,
        });
        totalKinds++;
      }
    }
    // 考古池（S6）：文物/探针/凭证按 1 代口径并入仓库分段，数量读 state.archaeology。
    // 用命名空间前缀键避免与资源键冲突；meta() 动态返回显示名与分类。
    const AC = Data.ArchaeologyContent;
    if (AC) {
      const addArch = function (key) {
        const m = Data.Resources.meta(key);
        if (!m) return;
        const cat = whCatOf(key, m);
        if (!cat) return;
        (catEntries[cat] = catEntries[cat] || []).push({
          kind: "res", key: key, name: m.name, rawCat: m.cat || "other",
          tier: m.tier || 0, stock: stockOf(key), meta: m, topCat: cat,
        });
      };
      (AC.ARTIFACTS || []).forEach(function (a) { addArch("art:" + a.id); });
      (AC.PROBES || []).forEach(function (p) { addArch("probe:" + p.id); });
      Object.keys(AC.VOUCHERS || {}).forEach(function (id) { addArch("voucher:" + id); });
    }
    // 装备库存（state.equipment 计数池）→ 独立分段「舰船装备」
    const eqInv = Object.entries(state.equipment || {}).filter(function (kv) { return (kv[1] || 0) > 0; });
    if (eqInv.length) {
      catEntries.equip = eqInv.map(function (kv) {
        const eq = Data.Equipment ? Data.Equipment.byId(kv[0]) : null;
        return { kind: "equip", key: kv[0], name: eq ? eq.name : kv[0], rawCat: "equip", stock: kv[1], equip: eq, topCat: "equip" };
      });
    }
    // 游离装备实例（2026-12-22 修）：强化过 / 带词条的件卸下后**不回计数池**，
    //   而是留在 state.equipInstances 里当游离实例（unfitEquipment 的 keep 分支）。
    //   仓库此前只遍历计数池，玩家卸装后在仓库「找不到」这件装备 —— 这里单独并入。
    const EImod = (window.NSK && window.NSK.Core) ? window.NSK.Core.EquipInstances : null;
    const eqInst = (EImod && EImod.looseInstances) ? EImod.looseInstances(state) : [];
    if (eqInst.length) {
      catEntries.equip = (catEntries.equip || []).concat(eqInst.map(function (it) {
        const eq = (EImod.defOf && EImod.defOf(it.itemId)) || (Data.Equipment ? Data.Equipment.byId(it.itemId) : null);
        return {
          kind: "equipInst", key: it.uid, uid: it.uid, itemId: it.itemId,
          name: eq ? eq.name : it.itemId, rawCat: "equip", stock: 1, equip: eq, topCat: "equip",
          level: Math.max(0, Math.floor(Number(it.level) || 0)),
          mult: EImod.effectMultiplier ? EImod.effectMultiplier(it.level) : 1,
          affixes: it.affixes || [],
        };
      }));
    }
    const eqTotal = (catEntries.equip || []).length;
    // 战利品（state.cargoLoot）：与考古文物合并进「交易品」分段（1 代 getTradeGoodsDisplayState）
    const Cg = Engine.Cargo;
    const lootItems = [];
    if (Array.isArray(state.cargoLoot)) {
      for (const it of state.cargoLoot) {
        if (!it || !(Number(it.value) > 0)) continue;
        if (it.kind !== "isk" && it.kind !== "lp") continue;
        lootItems.push(it);
      }
    }
    const lootCount = lootItems.length;
    // 类内排序：先按 whSortCompare 排好，并把 _sort 挂上供分组/子筛选复用
    for (const cat of Object.keys(catEntries)) catEntries[cat].sort(whSortCompare);

    // 交易品报价（1 代 renderTradeTab：预计回收 = 星币 + 功勋；报价与实际回收同口径）
    const Arch = Engine.Archaeology;
    const archArts = (state.archaeology && state.archaeology.artifacts) || {};
    const vMult = function (effect) { return (Arch && Arch.voucherMult) ? Arch.voucherMult(state, effect) : 1; };
    const tradeQuote = { credits: 0, lp: 0, stacks: lootCount, pieces: lootCount };
    if (Cg && Cg.lootQuote) {
      const q = Cg.lootQuote(state);
      tradeQuote.credits += q.credits || 0; tradeQuote.lp += q.lp || 0;
    }
    if (AC) {
      for (const a of (AC.ARTIFACTS || [])) {
        if (a.category === "calibration") continue;
        const n = archArts[a.id] || 0;
        if (!(n > 0)) continue;
        if (a.category === "lp") {
          tradeQuote.lp += Math.round((a.lpValue || 0) * n * vMult("rep"));
          tradeQuote.stacks++; tradeQuote.pieces += n;
        } else if (a.category === "common_isk" || a.category === "unique") {
          tradeQuote.credits += Math.round((a.iskValue || 0) * n * vMult("credits"));
          tradeQuote.stacks++; tradeQuote.pieces += n;
        }
      }
    }

    let html = '<div class="wh-head"><div><h2>仓库 · 物资库存</h2>'
      + '<div class="wh-desc">军团持有的全部物资；交付势力、排产、派遣产出实时同步。</div></div>'
      + '<div class="wh-head-r">'
      + '<span class="wh-toggle' + (whShowEmpty ? " on" : "") + '" data-act="wh:toggle">显示空仓</span>'
      + '<div class="wh-tally"><b>' + ownedKinds + '</b><span>/ ' + totalKinds + ' 类在库</span></div>'
      + "</div></div>";

    // 顶层资源三卡
    html += '<div class="wh-hero">';
    for (const k of WH_TOP) {
      const m = Data.Resources.meta(k); if (!m) continue;
      html += '<div class="wh-stat click" data-act="whinfo:' + k + '" data-res="' + k + '">'
        + '<span class="st-ic">' + resIcon(k) + '</span>'
        + '<span class="st-l">' + esc(m.name) + '</span>'
        + '<span class="st-v">' + fmt(Math.floor(k === "fuel" ? fuelOf(state) : (res[k] || 0))) + '</span></div>';
    }
    html += "</div>";

    if (lootCount > 0) {
      html += '<div class="wh-loot-shortcut"><span>📦 仓库中有 <b>' + lootCount + '</b> 件货柜具名战利品，位于「交易品」分类。</span>'
        + '<button class="sm primary" data-act="wh:trade">查看并回收 ›</button></div>';
    }

    // 分段标签（带各类条目数）
    const catCount = function (id) {
      if (id === "all") return totalKinds + eqTotal + lootCount;
      if (id === "equip") return eqTotal;
      if (id === "trade") return ((catEntries.trade || []).length) + lootCount;
      return (catEntries[id] || []).length;
    };
    html += '<div class="seg-tabs">';
    for (const c of WH_CATS) {
      const n = catCount(c.id);
      if (c.id === "other" && n === 0) continue;   // 兜底段无内容时不占位
      html += '<span class="seg-tab' + (warehouseFilter === c.id ? " on" : "") + '" data-act="wh:' + c.id + '">'
        + c.name + "<i>" + n + "</i></span>";
    }
    html += "</div>";

    // 三级小类筛选条（1 代 renderCargoSubtabs）：仅选中具体页签且存在小类时显示
    const forceShow = warehouseFilter !== "all";
    let subFilters = [];
    if (forceShow && warehouseFilter !== "trade") {
      const list = (catEntries[warehouseFilter] || []).slice().sort(whSortCompare);
      const map = new Map();
      for (const e of list) {
        // 已点开具体分类（forceShow）时正文会列出全部条目，小类筛选条也必须同步列出（含 0 库存子类）
        if (!(e.stock > 0) && !whShowEmpty && !forceShow && !e.showWithSibling) continue;
        const sm = e._sort || (e._sort = whSortMeta(e));
        if (!sm.subLabel) continue;
        const cur = map.get(sm.subLabel);
        if (cur) cur.count++;
        else map.set(sm.subLabel, { label: sm.subLabel, rank: sm.subRank, count: 1 });
      }
      subFilters = [...map.values()].sort(function (x, y) { return x.rank - y.rank; });
    }
    const activeSub = (warehouseSub && subFilters.some(function (s) { return s.label === warehouseSub; })) ? warehouseSub : "";
    if (subFilters.length) {
      html += '<div class="wh-subtabs">';
      html += '<span class="wh-subtab' + (activeSub ? "" : " on") + '" data-act="whsub:">全部</span>';
      for (const s of subFilters) {
        html += '<span class="wh-subtab' + (activeSub === s.label ? " on" : "") + '" data-act="whsub:' + encodeURIComponent(s.label) + '">'
          + esc(s.label) + "<i>" + s.count + "</i></span>";
      }
      html += "</div>";
    }

    let shown = 0;
    for (const cat of WH_ORDER) {
      if (warehouseFilter !== "all" && warehouseFilter !== cat) continue;
      // ---- 交易品：1 代合并口径（货柜具名战利品 + 考古文物，统一一键回收）----
      if (cat === "trade") {
        const artEntries = catEntries.trade || [];
        const artOwned = artEntries.filter(function (e) { return e.stock > 0; }).length;
        if (!lootCount && !artEntries.length) {
          if (warehouseFilter !== "trade") continue;
        } else if (!forceShow && !whShowEmpty && !lootCount && !artOwned) {
          continue;
        }
        shown++;
        html += '<div class="wh-sec" data-cat="trade"><span class="nm">具名战利品与考古文物</span>'
          + '<span class="cnt">' + tradeQuote.pieces + ' 件在库</span><span class="ln"></span></div>';
        html += '<div class="trade-toolbar">'
          + '<button class="sm primary" data-act="tradeRecycleAll"' + (tradeQuote.stacks ? '' : ' disabled') + '>♻ 一键回收全部（' + tradeQuote.stacks + ' 件）</button>'
          + '<div class="trade-quote">预计回收：💰 ' + fmt(tradeQuote.credits) + ' 星币 · 🎖 ' + fmt(tradeQuote.lp) + ' 功勋</div>'
          + "</div>";
        const visArt = artEntries.filter(function (e) { return e.stock > 0 || whShowEmpty || forceShow; });
        if (visArt.length || lootCount) {
          html += '<div class="wh-grid">';
          for (const e of visArt) html += whCardHtml(e, "trade");
          if (lootCount) html += '<div class="wh-subhd" style="grid-column:1/-1"><span>货柜具名战利品</span><i>' + lootCount + ' 件 · 单件显示回收价值</i></div>';
          for (const it of lootItems) {
            const isLp = it.kind === "lp";
            const val = Math.max(0, Number(it.value) || 0);
            const rate = isLp ? ("单件折算 " + fmt(val) + " 功勋")
              : ("单件回收 " + fmt(val) + " 星币");
            html += '<div class="wh-item" data-cat="trade">'
              + '<div class="wh-top"><span class="wh-ic">' + (isLp ? "🎖" : "💰") + "</span>"
              + '<span class="wh-nm">' + esc(it.name || (isLp ? "功勋战利品" : "星币战利品")) + "</span></div>"
              + '<div class="wh-q">持有 ×1 <small>' + rate + "</small></div></div>";
          }
          html += "</div>";
        } else if (warehouseFilter === "trade") {
          html += '<div class="wh-note">暂无交易品。货柜开出的具名战利品、考古出产的星币/功勋文物会汇集于此，可一键回收。</div>';
        }
        continue;
      }
      const entries = catEntries[cat] || [];
      // ---- 舰船装备：功能分组 + 组内等级降序 ----
      if (cat === "equip") {
        if (!forceShow && !whShowEmpty && !entries.length) continue;
        let list = entries;
        if (activeSub) list = list.filter(function (e) { return (e._sort || (e._sort = whSortMeta(e))).subLabel === activeSub; });
        shown++;
        const ownedEq = entries.filter(function (e) { return e.stock > 0; }).length;
        const instN = entries.filter(function (e) { return e.kind === "equipInst"; }).length;
        html += '<div class="wh-sec" data-cat="equip"><span class="nm">舰船装备</span>'
          + '<span class="cnt">' + ownedEq + " 项在库" + (instN ? " · 含 " + instN + " 件强化实例" : "") + '</span><span class="ln"></span></div>';
        if (!list.length) html += '<div class="wh-note">暂无装备。前往「舰基」制造车间制造。</div>';
        else html += whGroupedHtml(list, "equip", whShowEmpty || forceShow);
        continue;
      }
      if (!entries.length) continue;
      const owned = entries.filter(function (e) { return e.stock > 0; }).length;
      if (!forceShow && !whShowEmpty && !owned) continue;
      let list = entries;
      if (activeSub) list = list.filter(function (e) { return (e._sort || (e._sort = whSortMeta(e))).subLabel === activeSub; });
      shown++;
      const label = WH_CAT_NAME[cat] || cat;
      html += '<div class="wh-sec" data-cat="' + cat + '"><span class="nm">' + label + "</span>"
        + '<span class="cnt">' + owned + " / " + entries.length + ' 种在库</span><span class="ln"></span></div>';
      if (!list.length) { html += '<div class="wh-note">该分类下暂无物资。</div>'; continue; }
      html += whGroupedHtml(list, cat, whShowEmpty || forceShow);
    }
    if (!shown) html += '<div class="wh-note">该分类下暂无物资。</div>';
    html += '<div class="wh-note">宇宙奇珍收集后立即生效，不进入普通库存；收集进度见「科技 → 宇宙奇珍」。</div>';
    return html;
  }

  // ---------- 考古页（S6）：文物背包 + 一键回收 + 协议（真值在 state.archaeology） ----------
  function viewArchaeology() {
    const AC = Data.ArchaeologyContent;
    const Arch = Engine.Archaeology;
    const A = state.archaeology || {};
    const arts = A.artifacts || {};
    const owned = (AC && AC.ARTIFACTS ? AC.ARTIFACTS : []).filter(a => (arts[a.id] || 0) > 0);
    const vouchers = A.vouchers || {};
    let html = '<div class="wh-head"><div><h2>考古 · 文物与协议</h2>'
      + '<div class="wh-desc">文物背包与仓库共用同一份数据：这里回收后仓库同步减少；校准基体留给改造件强化，不参与回收。</div></div>'
      + '<div class="wh-head-r">' + archRecycleBtn("sm primary") + "</div></div>";

    html += '<div class="wh-sec" data-cat="trade"><span class="nm">文物背包</span>'
      + '<span class="cnt">' + owned.length + " 种在库</span><span class=\"ln\"></span></div>";
    html += '<div class="wh-grid">';
    if (!owned.length) html += '<div class="wh-note">背包暂无文物。派遣成员在残骸场做遗址解析可获得文物（含货柜与稀有掉落）。</div>';
    for (const a of owned) {
      const n = arts[a.id] || 0;
      const isLp = a.category === "lp";
      const calib = a.category === "calibration";
      const priceMult = calib || !Arch || !Arch.voucherMult ? 1 : Arch.voucherMult(state, isLp ? "rep" : "credits");
      const displayedPrice = Math.round((isLp ? (a.lpValue || 0) : (a.iskValue || 0)) * priceMult);
      const rate = calib ? "材料 · 不回收" : (isLp ? ("折算 " + fmt(displayedPrice) + " 🎖/件") : ("回收 " + fmt(displayedPrice) + "⛁/件"));
      html += '<div class="wh-item" data-cat="' + (calib ? "special" : "trade") + '">'
        + '<div class="wh-top"><span class="wh-ic">' + (calib ? "🧬" : isLp ? "📡" : "🏺") + "</span>"
        + '<span class="wh-nm">' + esc(a.name) + '</span><span class="wh-tier">' + esc(a.tier) + "</span></div>"
        + '<div class="wh-q">×' + fmt(Math.floor(n)) + " <small>" + rate + "</small></div>"
        + (calib ? "" : '<button class="sm" data-act="archSell:' + a.id + '">' + (isLp ? "兑换 1 件" : "回收 1 件") + "</button>")
        + "</div>";
    }
    html += "</div>";

    html += '<div class="wh-sec" data-cat="special"><span class="nm">自动协议</span>'
      + '<span class="cnt">开关统一在科技 → 研究协议</span><span class="ln"></span></div>';
    const protos = A.protocols || {};
    html += '<div class="wh-note" style="margin-top:0">';
    html += '<div>文物自动兑换：' + (protos.autoconv ? "已开启" : "已关闭")
      + ' · 开关在科技 → 研究协议中管理</div>';
    const vNames = Object.keys(vouchers).map(id => {
      const v = AC && AC.VOUCHERS ? AC.VOUCHERS[id] : null;
      return v ? v.name : "未知凭证";
    });
    html += '<div style="margin-top:8px">凭证加成：' + (vNames.length ? esc(vNames.join("、")) + " 已入库（对应回收 +10%）" : "暂无凭证（稀有池掉落）") + "</div></div>";

    html += '<div class="wh-sec" data-cat="consumable"><span class="nm">考古探针</span>'
      + '<span class="cnt">消耗品 · 缺货停摆</span><span class="ln"></span></div>';
    html += '<div class="wh-grid">';
    const probes = (AC && AC.PROBES ? AC.PROBES : []).filter(p => (A.probes && A.probes[p.id] || 0) > 0);
    if (!probes.length) html += '<div class="wh-note">探针库存为零，遗址解析会停摆。到「舰基 → 制造车间 → 考古探针」制造。</div>';
    for (const p of probes) {
      html += '<div class="wh-item" data-cat="consumable"><div class="wh-top"><span class="wh-ic">🔎</span>'
        + '<span class="wh-nm">' + esc(p.name) + '</span></div>'
        + '<div class="wh-q">×' + fmt(Math.floor(A.probes[p.id])) + '</div></div>';
    }
    html += "</div>";
    html += '<div class="wh-note">探针制造在「舰基 → 制造车间 → 考古探针」；文物同步显示在「仓库 → 交易品/特殊物资」。</div>';
    return html;
  }

  // ---------- 货柜出率明细（1 代 shell-render.js:2003 cargoDropRateSectionHTML 的数据部分） ----------
  // 数据源唯一：Engine.Cargo.infoOf → lib/eveidle/data/cargo.js getCargoDropInfo
  //   （该文件与 1 代 js/data/cargo.js 逐字节一致，diff 0 行）。
  // ⚠️ 禁止在这里另写一句「能出什么」的自创文案：1 代本来就是结构化展开（奖池权重 + 蓝图清单
  //    + T1~T4 每项具体名称与数量区间），一句话 desc 表达不了，也会与真实开箱对不上。
  const CARGO_KIND_ICON = { resource: "📦", ammo: "🔫", loot: "💰", implant: "💠", blueprint: "📜" };
  const CARGO_TIER_LABEL = { T1: "T1 保底", T2: "T2 矿物/弹药", T3: "T3 战利品", T4: "T4 宇宙奇珍", BP: "蓝图" };
  // 出率面板的条目缓存（对应 1 代 shell-render.js 的 currentCargoContentItems / currentCargoBlueprintItems）：
  // 面板 HTML 里只写索引，点击时回这张表取原始条目（id 是 1 代命名空间，如 mineral:三钛合金）。
  let cargoItemsCache = [];
  let cargoBpsCache = [];
  function cargoRateHtml(resKey) {
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) || null;
    const C = E && E.Cargo;
    if (!C || !C.infoOf) return "";
    const size = String(resKey).replace(/^cargo_/, "");
    let info = null;
    try { info = C.infoOf(size, state); } catch (e) { info = null; }
    if (!info) return "";
    cargoItemsCache = [];
    cargoBpsCache = [];
    const W = info.tierWeights || {};
    let total = 0;
    for (const t in W) total += Number(W[t]) || 0;
    if (!(total > 0)) total = 1;
    // 权重：T4=0 时直接标「不出」，不加任何口语注解（1 代原样式）
    const chips = ["T1", "T2", "T3", "T4", "BP"].map(function (t) {
      const w = Number(W[t]) || 0;
      const pct = w <= 0 ? "不出" : ((w / total) * 100).toFixed(w >= 0.1 ? 1 : 2) + "%";
      return '<span class="whd-cg-chip' + (w <= 0 ? " zero" : "") + '">'
        + esc(CARGO_TIER_LABEL[t] || t) + " " + pct + "</span>";
    }).join("");
    const bps = (info.blueprints || []).map(function (b) {
      const bi = cargoBpsCache.push({ id: b.id, name: b.name }) - 1;
      return '<span class="whd-cg-item bp" data-cgbp="' + bi + '">📜 ' + esc(b.name) + "</span>";
    }).join("");
    const blocks = ["T1", "T2", "T3", "T4"].map(function (t) {
      const arr = (info.content && info.content[t]) || [];
      if (!arr.length) return "";
      const items = arr.map(function (it) {
        const ci = cargoItemsCache.push({ id: it.id, name: it.name, kind: it.kind, qtyText: it.qtyText, sizeLabel: info.sizeLabel, tier: t }) - 1;
        return '<span class="whd-cg-item" data-cgitem="' + ci + '">' + (CARGO_KIND_ICON[it.kind] || "📦") + " " + esc(it.name)
          + (it.qtyText ? ' <i class="whd-cg-qty">' + esc(it.qtyText) + "</i>" : "") + "</span>";
      }).join("");
      return '<div class="whd-cg-tier"><div class="whd-cg-tlabel">' + esc(CARGO_TIER_LABEL[t] || t)
        + '</div><div class="whd-cg-items">' + items + "</div></div>";
    }).join("");
    return '<div class="whd-cargo">'
      + '<div class="whd-cg-sec"><div class="whd-cg-title">货柜出率（' + esc(info.sizeLabel || size) + '）· 奖池权重</div>'
      + '<div class="whd-cg-chips">' + chips + "</div></div>"
      + (bps ? '<div class="whd-cg-sec"><div class="whd-cg-title">可能掉落的蓝图</div><div class="whd-cg-items">' + bps + "</div></div>" : "")
      + blocks
      + "</div>";
  }

  // ---------- 仓库卡片点击详情 ----------
  // 1 代点任何物品都弹同一个 openItemDetailModal；本作收口到 wi-card + 同一构造器 itemOf。
  // 旧 .wh-detail 物品卡已删除；.wh-detail 外壳仍是 NPC / 招募 / 确认 / 配属等弹窗的共享皮，保留。
  function openWhDetail(key) {
    const d = itemOf(key);
    if (d) openCargoItemCard(d);
  }
  // 兼容旧调用点（切页 / 一键回收 / 卡内跳转）
  function closeWhDetail() { closeItemCard(); }

  // ---------- 货柜条目 → 物品卡（照 1 代 shell-render.js:1825 cargoContentDescriptor + :2072 openItemDetailModal） ----------
  // 1 代点出率面板里任一 entry / 蓝图会弹通用物品卡：**物品介绍 / 出产位置（可跳转）/ 可制造·可用途**。
  // 本作此前把出率面板做成纯静态文字，点了没反应 —— 玩家看不到「这东西拿去干什么」。
  // 数据一律取本作真值，禁自创文案：
  //   · 条目 id 是 1 代命名空间（mineral:三钛合金 / planetary:重金属 / special:战术残液 …），
  //     经 Engine.Cargo.ID_MAP 换成本作资源键后读 Data.Resources.meta（desc 现成可复用）；
  //   · 脑插走 Data.Implants.byId；装备蓝图走 Data.Equipment.byId，直接展示「造出来的成品」；
  //   · 出产位置见 WI_SOURCE（本作页签口径：采集在「星系」、精炼/制造/增强剂在「舰基」、战斗掉落看「星图」）；
  //   · 「可制造 / 可用途」由配方表反查（1 代 js/systems/combat-drop-craft.js getMaterialCraftables 同构），
  //     扫 SMELT / COMPONENT / FUEL / EQUIPMENT.cost / SHIPS.cost —— 改表即自动跟着变，不另写一份文案。
  const WI_TAB_NAME = { starmap: "星图", system: "星系", base: "舰基", warehouse: "仓库", archaeology: "考古", factions: "势力", tech: "科技" };
  const WI_SOURCE = {
    ore:        { tab: "system",      label: "星系 · 小行星带",   hint: "在星系页点小行星带，派遣成员采矿" },
    gas:        { tab: "system",      label: "星系 · 气云",       hint: "在星系页点气云，派遣成员采气" },
    moon_ore:   { tab: "system",      label: "星系 · 月岩区",     hint: "在星系页点月岩区，派遣成员开采月矿" },
    planet:     { tab: "system",      label: "星系 · 行星",       hint: "在星系页部署行星采集装置" },
    mineral:    { tab: "base",        label: "舰基 · 精炼环",     hint: "点舰基页的精炼环，把矿石炼成矿材" },
    component:  { tab: "base",        label: "舰基 · 总装船坞",   hint: "点舰基页的总装船坞制造部件" },
    ammo:       { tab: "base",        label: "舰基 · 制造车间",   hint: "点舰基页的制造车间，切到「弹药」分类制造" },
    tactic:     { tab: "base",        label: "舰基 · 反应实验室", hint: "战术材料由反应实验室与高阶配方消耗" },
    booster:    { tab: "base",        label: "舰基 · 反应实验室", hint: "点舰基页的反应实验室制造瓶身" },
    consumable: { tab: "base",        label: "舰基 · 制造车间",   hint: "燃料与探针由制造车间产出" },
    special:    { tab: "starmap",     label: "星图 · 战斗与考古", hint: "清剿据点、死亡空间与考古掉落" },
    trade:      { tab: "archaeology", label: "考古 · 遗址回收",   hint: "考古遗址与文物回收产出" },
    cargo:      { tab: "starmap",     label: "星图 · 战斗",       hint: "击坠海盗按敌人档位掉落" },
  };
  const WI_SLOT_CN = { drone:"无人机", high: "高槽", mid: "中槽", low: "低槽", rig: "改装件" };
  // 按资源键的出处覆盖（类别默认值会骗人时用）：
  //   暗质晶核 cat=mineral，但 2026-12-12 已按 1 代删掉「极星矿精炼」，唯一来源是外环侵袭区战斗
  //   —— 不覆盖的话物品卡会写「点舰基页的精炼环」，玩家照做也炼不出来。
  // 与死亡空间结算共用材料键。副本表里的旧材料名与仓库名称不同。
  function deathSpaceMaterialSource(key) {
    const R = Data.Resources;
    if (!R.DS_MAT?.[key]) return null;
    const site = Data.DeathSpace?.SITES.find(s =>
      R.dsMatKey(s.faction, s.dedTier, "core") === key ||
      R.dsMatKey(s.faction, s.dedTier, "proto") === key);
    if (!site) return null;
    const names = [];
    for (const n of state.starMap.nodes) {
      if (!n.discovered || n.trialOpen === false) continue;
      if (Engine.DeathSpace.siteForNode(state, n.id)?.id === site.id) names.push(n.name);
      if (names.length === 3) break;
    }
    return { tab: "starmap", label: "死亡空间 · " + site.name,
      hint: names.length ? "已探明星系 · " + names.join("、") : "尚未探明对应的可通行星系" };
  }

  const WI_SOURCE_OVERRIDE = {
    morph_alloy: { tab: "starmap", label: "星图 · 外环侵袭区", hint: "清剿 -0.2～-0.1 高档节点据点：精英 5%、首领 100% 掉落" },
  };

  // 该资源能造什么：扫四张真值表反查（本作版 getMaterialCraftables）
  function craftUsageOf(key) {
    const out = [];
    const seen = Object.create(null);
    const add = function (name, type, qty, gate, id, reqBp) {
      const k = type + "|" + name;
      if (seen[k]) return;
      seen[k] = 1;
      out.push({ name: name, type: type, qty: qty, gate: gate || "", id: id || null, reqBp: !!reqBp });
    };
    const R = Data.Recipes || {};
    (R.SMELT || []).forEach(function (r) {
      const q = (r.in && r.in[key]) || 0;
      if (!(q > 0)) return;
      add(resName(r.out), "精炼", q);
    });
    (R.COMPONENT || []).forEach(function (r) {
      const q = (r.in && r.in[key]) || 0;
      if (!(q > 0)) return;
      add(r.name || resName(r.out), "部件", q);
    });
    // 弹药 2026-12-06 从 COMPONENT 拆出独立成表（挂点迁到制造车间）；T1/T2 分档标注
    (R.AMMO || []).forEach(function (r) {
      const q = (r.in && r.in[key]) || 0;
      if (!(q > 0)) return;
      add(r.name || resName(r.out), "弹药", q, r.tier === "T2" ? "T2" : "T1");
    });
    // 燃料制造走独立的 Recipes.FUEL（production.enqueueFuel），此前漏扫导致富勒烯卡看不到燃料用途
    (R.FUEL || []).forEach(function (r) {
      const q = (r.in && r.in[key]) || 0;
      if (!(q > 0)) return;
      add(r.name || resName(r.out), "燃料", q, r.level ? "Lv" + r.level : "");
    });
    const Eq = Data.Equipment;
    (Eq && Eq.all ? Eq.all() : []).forEach(function (e) {
      const q = (e.cost && e.cost[key]) || 0;
      if (!(q > 0)) return;
      add(e.name, "装备", q, e.level ? "Lv" + e.level : "", e.id, !!e.requiresBlueprint);
    });
    const ships = (Data.Ships && Data.Ships.SHIPS) || {};
    Object.keys(ships).forEach(function (id) {
      const sp = ships[id];
      const q = (sp.cost && sp.cost[key]) || 0;
      if (!(q > 0)) return;
      add(sp.name, "舰船", q);
    });
    return out;
  }

  // ---------- 统一物品构造器（1 代 openItemDetailModal 的唯一 item 出口） ----------
  // 所有入口（仓库卡 / 货柜出率条目 / 蓝图 / 开箱结果）都走这里，杜绝第二套真值。
  // ref 形式：
  //   string                      本作资源键（fe_alloy / cargo_S / art:xxx / booster:xxx / blueprint:xxx）
  //   {id, kind, name, qtyText}   货柜池条目（id 是 1 代命名空间，经 ID_MAP 换成本作键）
  //   {equipId}                   库存装备 / 组件（state.equipment 计数池）
  function qtyOf(key) {
    if (key === "fuel") return fuelOf(state);
    const aq = ammoStockOf(state, key);
    if (aq != null) return aq;
    return archStock(state, key) || ((state.res && state.res[key]) || 0);
  }
  function itemOf(ref) {
    if (!ref) return null;
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) || null;
    const ID_MAP = (E && E.Cargo && E.Cargo.ID_MAP) || {};
    const isStr = typeof ref === "string";
    const rawId = isStr ? ref : String(ref.id || "");
    const d = {
      name: rawId, icon: "📦", catName: "物资", cat: null, desc: "",
      src: WI_SOURCE.special, usage: null, qty: "", quantity: 0, product: null,
      key: null, equipId: null, cargoSize: null, artId: null, result: null,
    };

    // A2. 游离装备实例（强化过 / 带词条）：不在计数池里，数值按实例等级与词条实时算
    if (!isStr && ref.equipUid) {
      const EIm = (window.NSK && window.NSK.Core) ? window.NSK.Core.EquipInstances : null;
      const inst = (EIm && state.equipInstances) ? state.equipInstances[ref.equipUid] : null;
      if (!EIm || !inst) return null;
      const eq = EIm.defOf ? EIm.defOf(inst.itemId) : null;
      if (!eq) return null;
      const lv = EIm.levelOf(state, ref.equipUid);
      const mult = EIm.effectMultiplier(lv);
      d.name = eq.name;
      d.icon = (eq.drone||eq.droneGear) ? '<img src="'+eq.img+'" width="44" height="44" alt="">' : "🔧";
      d.catName = "装备实例";
      d.cat = "equip";
      d.equipUid = ref.equipUid;
      // #65（2026-12-31）：把底子 itemId 带出来，统一物品卡底部的「拆解」区对实例同样生效
      //（引擎 production.js:1711 dismantleEquipment 的 uid 通路早已支持，只缺 UI）。
      d.equipId = inst.itemId;
      d.desc = "强化过或带词条的独立实例：卸下后不会退回普通库存，等级与词条原样保留。"
        + "可在「舰队 · 装配」重新装上，或在「舰基 · 强化」里继续强化；不再需要时可在本卡按冶炼回收率拆解（只返还底子制造材料，强化消耗与词条不返还）。";
      d.src = WI_SOURCE.component;
      d.qty = "×1";
      d.quantity = 1;
      const lines = [];
      lines.push(["槽位", WI_SLOT_CN[eq.slot] || eq.slot || "—"]);
      if (eq.level) lines.push(["制造门禁", "Lv" + eq.level]);
      lines.push(["强化等级", lv > 0 ? ("Lv" + lv + "（效果倍率 ×" + mult.toFixed(3) + "）") : "未强化"]);
      const eff = EIm.bonusesOf ? EIm.bonusesOf(state, ref.equipUid) : (eq.bonuses || {});
      const bl = Object.keys(eff || {}).map(function (k) {
        const t = (Data.Equipment && Data.Equipment.bonusLineOf) ? Data.Equipment.bonusLineOf(k, eff[k]) : { label: k, value: String(eff[k]) };
        return t.label + " " + t.value;
      });
      if (bl.length) lines.push(["装备加成", bl.join("　")]);
      if (eq.combat && eq.combat.kind === "weapon") {
        lines.push(["基础伤害", String(Math.round((Number(eq.combat.baseDamage) || 0) * mult * 100) / 100)]);
      } else if (eq.combat && eq.combat.kind === "repair") {
        lines.push(["恢复量", String(Math.round((Number(eq.combat.amount) || 0) * mult * 100) / 100) + " / 轮"]);
      }
      const afs = (inst.affixes || []).map(function (a) {
        return (a.label || a.series || "") + " " + (a.quality || "") + " +" + (Math.round((Number(a.value) || 0) * 1000) / 10) + "%";
      });
      lines.push(["词条", afs.length ? afs.join("　") : "无"]);
      d.product = lines;
      d.productTitle = "实例属性（含强化等级与词条）";
      return d;
    }

    // A. 装备 / 组件：本作制造成品走 state.equipment 计数池，1 代「组件拆解」亦归此池
    if (!isStr && ref.equipId) {
      const eq = (Data.Equipment && Data.Equipment.byId) ? Data.Equipment.byId(ref.equipId) : null;
      if (!eq) return null;
      const n = ((state.equipment && state.equipment[ref.equipId]) || 0);
      d.name = eq.name;
      d.icon = (eq.drone||eq.droneGear) ? '<img src="'+eq.img+'" width="44" height="44" alt="">' : "🔧";
      d.catName = "装备 / 组件";
      d.cat = "equip";
      d.equipId = ref.equipId;
      d.desc = eq.droneGear ? eq.description : eq.drone ? "在制造车间制造，前往舰队 → 无人机舱部署。普通舰限一种型号，母舰可混编。" : "舰基总装船坞制造的成品，可装配到舰船；不再需要时可按冶炼回收率拆解返还材料。";
      d.src = WI_SOURCE.component;
      d.qty = "×" + fmt(Math.floor(n));
      d.quantity = n;
      return d;
    }

    // B. 蓝图 / 增强剂蓝图 → 「造出来的成品」卡（1 代 openBlueprintProductModal 同构）
    if (rawId.indexOf("blueprint:") === 0 || rawId.indexOf("booster:") === 0) {
      const lines = [];
      if (rawId.indexOf("blueprint:") === 0) {
        const eqId = rawId.slice("blueprint:".length);
        const eq = (Data.Equipment && Data.Equipment.byId) ? Data.Equipment.byId(eqId) : null;
        if (eq) {
          lines.push(["槽位", WI_SLOT_CN[eq.slot] || eq.slot || "—"]);
          if (eq.level) lines.push(["制造门禁", "Lv" + eq.level]);
          if (eq.cost) lines.push(["制造材料", Object.keys(eq.cost).map(function (k) { return resName(k) + " ×" + eq.cost[k]; }).join("　")]);
          if (eq.bonuses) {
            // 只列加成名（数值口径在 fit-orbit.js 的 ABS_BONUS_KEYS 里，UI 再写一份会分裂）
            const names = Object.keys(eq.bonuses).map(function (k) { return Data.Equipment.BONUS_LABELS[k] || k; });
            if (names.length) lines.push(["装备加成", names.join("　")]);
          }
        }
        d.name = eq ? eq.name : String((ref && ref.name) || "").replace(/蓝图$/u, "");
        d.icon = "📜";
        d.catName = "装备蓝图";
        d.desc = "货柜掉落的装备生产许可蓝图。持有后解锁该装备的制造许可，到舰基页的制造车间即可造出成品。";
        d.src = { tab: "factions", label: "势力 · 蓝图商店", hint: "蓝图主要用功勋在势力商店买断，货柜与考古也会直接掉" };
      } else {
        const bid = rawId.replace(/^booster:/, "");
        const rec = (typeof window !== "undefined" && window.BOOSTER_ITEMS) ? (window.BOOSTER_ITEMS[bid] || null) : null;
        if (rec) lines.push(["瓶身效果", rec.description || "—"]);
        d.name = rec ? rec.name : String((ref && ref.name) || "").replace(/蓝图$/u, "");
        d.icon = "🧪";
        d.catName = "增强剂蓝图";
        d.desc = "货柜掉落的增强剂生产许可蓝图。持有后可在舰基页的反应实验室制造对应瓶身。";
        d.src = { tab: "base", label: "舰基 · 反应实验室", hint: "点舰基页的反应实验室制造瓶身" };
      }
      d.product = lines;
      return d;
    }

    // C. 本作资源键（仓库卡直接传字符串；货柜条目先经 ID_MAP 换键）
    //     弹药 T2 虚拟键 ammo_<type>@t2 也走这里：meta 由 ammoMetaOf 合成，数量由 qtyOf 读栈。
    const key = isStr ? rawId : (ID_MAP[rawId] || null);
    const meta = key ? (ammoMetaOf(key) || Data.Resources.meta(key)) : null;
    const kind = (!isStr && ref.kind) || "resource";
    if (key && meta) {
      d.key = key;
      d.name = (!isStr && ref.name) ? ref.name : meta.name;
      d.icon = isStr ? resIcon(key) : (CARGO_KIND_ICON[kind] || resIcon(key));
      d.catName = WH_RAW_NAME[meta.cat] || WH_CAT_NAME[meta.cat] || "物资";
      d.cat = meta.cat;
      d.desc = meta.desc || "";
      d.src = WI_SOURCE_OVERRIDE[key] || deathSpaceMaterialSource(key) || WI_SOURCE[meta.cat] || WI_SOURCE.special;
      d.usage = craftUsageOf(key);
      d.qty = (!isStr && ref.qtyText) ? ref.qtyText : ("×" + fmt(Math.floor(qtyOf(key))));
      d.quantity = qtyOf(key);
      if (meta.cat === "cargo") d.cargoSize = key.replace(/^cargo_/, "");
      if (key.indexOf("art:") === 0) d.artId = key.slice(4);
      return d;
    }

    // D. 货柜池里没映射到本作资源的条目：按 kind 兜底（弹药 / 战利品 / 脑插）
    d.icon = CARGO_KIND_ICON[kind] || "📦";
    d.name = (!isStr && ref.name) ? ref.name : rawId;
    d.qty = (!isStr && ref.qtyText) ? ref.qtyText : "";
    if (kind === "ammo") {
      d.catName = "弹药";
      d.desc = "弹药。由舰基页的制造车间制造（分类「弹药」），装配到武器后供战斗消耗；同型号按 T1 / T2 分档，T2 有独立伤害与命中乘区。";
      d.src = WI_SOURCE.ammo;
    } else if (kind === "loot" || kind === "isk" || kind === "lp") {
      d.icon = "💰";
      d.catName = "战利品";
      d.desc = "具名战利品。开箱后进入战利品栏，可在仓库一键兑换为星币或功勋，不占制造材料位。";
      d.src = WI_SOURCE.special;
    } else if (kind === "implant") {
      const imp = (Data.Implants && Data.Implants.byId) ? Data.Implants.byId(rawId) : null;
      d.icon = (imp && imp.icon) || "💠";
      d.name = (imp && imp.name) || d.name;
      d.catName = "宇宙奇珍";
      // 1 代 IMPLANT_DB.desc 是不带句号的短语，按有无句末标点补分隔，避免粘连
      const base = (imp && imp.desc) ? String(imp.desc).trim() : "宇宙奇珍";
      const sep = /[。！？.!?]$/.test(base) ? "　" : "。";
      d.desc = base + sep + "收集后永久生效、不占装备槽；重复获得会折算为小型脑突触加速提取剂。";
      d.src = WI_SOURCE.special;
    }
    return d;
  }

  let itemCardEl = null;
  function closeItemCard() { if (itemCardEl) { itemCardEl.remove(); itemCardEl = null; } }

  // 开箱结果分类小标签：照 1 代 shell-render.js:2298 CARGO_TIER_LABELS 原值
  const CARGO_TIER_LABELS = { T1: "T1 保底", T2: "T2 矿物", T3: "T3 战利品", T4: "T4 宇宙奇珍", BP: "蓝图" };

  // 开箱统一入口：仓库页按钮 / 卡内开箱都走这里（聚合日志 + 结果卡复用 wi-card）
  function doCargoOpen(size, count) {
    const Cg = Engine.Cargo;
    if (!Cg || !Cg.openMany) { toast("货柜模块未加载"); return; }
    const cnt = Math.max(1, Math.floor(Number(count) || 1));
    const rr = Cg.openMany(state, size, cnt, Math.random);
    if (!rr || !rr.opened) { toast("没有可开的 " + size + " 货柜"); return; }
    // 照 1 代 aggregateRewardRolls：按 canonical ref 聚合、数量降序。
    // tier → 分类小标签（1 代 CARGO_TIER_LABELS），图标走本作 itemOf 的仓库口径。
    const agg = {}; const order = []; let bpCount = 0;
    for (const g of (rr.rolls || [])) {
      if (!g) continue;
      if (g.blueprint) bpCount++;
      const info = itemOf(g.id ? g : (g.resKey || ""));
      // 照 1 代 normalizeRewardItem：自带 name 优先，再走 ID_MAP → meta 显示名；
      // 旧写法直接取 g.id，会把 1 代命名空间 id（planetary:重金属）漏到结果卡上。
      const label = (typeof g.name === "string" && g.name) ? g.name : (info.name || Data.Resources.displayName(g.id));
      const key = (g.resKey || g.id || "?") + "|" + label;
      if (!(key in agg)) {
        agg[key] = {
          name: label, qty: 0, note: g.note || "", bp: !!g.blueprint,
          icon: info.icon || "📦",
          cat: CARGO_TIER_LABELS[g.tier] || (g.loot ? "战利品" : g.implant ? "宇宙奇珍"
            : g.blueprint ? "蓝图" : (g.ammo || g.weaponType) ? "弹药" : "物资"),
        };
        order.push(key);
      }
      agg[key].qty += (Number(g.qty) || 1);
    }
    // 1 代排序：数量降序，同数按 ref 的 zh-CN 序
    order.sort(function (a, b) { return (agg[b].qty - agg[a].qty) || a.localeCompare(b, "zh-CN"); });
    const lines = []; const cards = [];
    for (const key of order) {
      const it = agg[key];
      lines.push((it.bp ? "📘 " : "") + it.name + " ×" + fmt(it.qty) + (it.note ? "（" + it.note + "）" : ""));
      cards.push({ name: it.name, qty: it.qty, icon: it.icon, cat: it.cat, note: it.note, bp: it.bp });
    }
    if (!lines.length) lines.push("箱内只有残渣，没有可入库的东西。");
    pushReport("货柜 · 开启 " + rr.opened + " 个 " + size + " 型", lines);
    toast("开了 " + rr.opened + " 个货柜，得 " + order.length + " 种物品" + (bpCount ? "（含 " + bpCount + " 张蓝图）" : ""));
    const d = itemOf("cargo_" + size);
    if (d) {
      d.name = size + " 型货柜 · 开启结果";
      d.catName = "开箱结果";
      d.desc = "本次开启 " + rr.opened + " 个 " + size + " 型货柜，获得 " + order.length + " 种物品。";
      d.usage = null;
      d.cargoSize = null;   // 结果卡不再嵌出率面板，避免递归点开
      d.qty = "开 " + rr.opened + " 个";
      d.result = cards;   // 卡片结构（含 tier 小标签 / 图标 / 数量），lines 只进日报
      openCargoItemCard(d);
    }
    renderView();
  }

  function openCargoItemCard(d) {
    if (!d) return;
    closeItemCard();
    let usageHtml = "";
    if (d.usage) {
      if (d.usage.length) {
        // 照银河奶牛：按用途类型分组，条目紧凑单行全列，靠卡片自身滚动；不再 top10 + 「另有 N 项」
        const ug = Object.create(null);
        const ugOrder = [];
        for (const u of d.usage) {
          if (!ug[u.type]) { ug[u.type] = []; ugOrder.push(u.type); }
          ug[u.type].push(u);
        }
        const rows = ugOrder.map(function (type) {
          const items = ug[type].map(function (u) {
            let bp = "⚪", bpCls = "free", bpTitle = "无需蓝图";
            if (u.reqBp) {
              const ok = (Data.Equipment && Data.Equipment.hasBlueprint)
                ? Data.Equipment.hasBlueprint(state, u.id) : true;
              bp = ok ? "✅" : "🔒";
              bpCls = ok ? "unlocked" : "locked";
              bpTitle = ok ? "已解锁" : "未解锁";
            }
            const title = u.name + (u.gate ? " · " + u.gate : "") + " · " + bpTitle;
            return '<div class="wi-use-row" title="' + esc(title) + '">'
              + '<span class="wi-use-nm">' + esc(u.name) + "</span>"
              + '<span class="wi-use-qt">×' + fmt(u.qty) + "</span>"
              + (u.gate ? '<span class="wi-use-gt">' + esc(u.gate) + "</span>" : "")
              + '<span class="wi-use-bp ' + bpCls + '">' + bp + "</span></div>";
          }).join("");
          return '<div class="wi-use-grp">' + esc(type) + " · " + ug[type].length + "</div>" + items;
        }).join("");
        usageHtml = '<div class="wi-sec"><div class="wi-sec-t">可制造 / 可用途 · ' + d.usage.length
          + ' 项</div><div class="wi-use">' + rows + "</div></div>";
      } else {
        usageHtml = '<div class="wi-sec"><div class="wi-sec-t">可制造 / 可用途</div><div class="wi-empty">当前版本没有配方消耗它。</div></div>';
      }
    }
    let productHtml = "";
    if (d.product && d.product.length) {
      productHtml = '<div class="wi-sec"><div class="wi-sec-t">' + esc(d.productTitle || "造出来的成品") + '</div><div class="wi-prod">'
        + d.product.map(function (p) {
          return '<div class="wi-prod-row"><span>' + esc(p[0]) + "</span><b>" + esc(p[1]) + "</b></div>";
        }).join("") + "</div></div>";
    }
    // 出产位置是「如何获得」的唯一真值（hint + 跳转），卡片只保留这一块，放在用途上方
    const srcHtml = '<div class="wi-sec"><div class="wi-sec-t">出产位置</div>' +
      '<div class="wi-src"><b>' + esc(d.src.label) + "</b><span>" + esc(d.src.hint) + "</span>" +
      '<button class="wi-jump" data-wijump="' + esc(d.src.tab) + '">跳转至「' + esc(WI_TAB_NAME[d.src.tab] || d.src.tab) + "」页面</button>" +
      "</div></div>";
    let resultHtml = "";
    if (d.result && d.result.length) {
      // 照 1 代 openRewardResultModal：📥 获得（N）+ 奖励卡片网格，卡片左上角挂 tier 小标签。
      // 图标是 itemOf 产出的 emoji / <img> 片段，不 esc；名字与标签必须 esc。
      resultHtml = '<div class="wi-sec rr-gained">'
        + '<div class="rr-section-title">📥 获得（' + d.result.length + '）</div>'
        + '<div class="wi-result-grid">'
        + d.result.map(function (it) {
            return '<div class="wi-result-card"><span class="wrc-cat">' + esc(it.cat) + '</span>'
              + '<div class="wrc-top"><span class="wrc-icon">' + it.icon + '</span>'
              + '<span class="wrc-name">' + esc(it.name) + '</span></div>'
              + '<div class="wrc-qty">×' + fmt(it.qty) + '</div></div>';
          }).join("")
        + "</div></div>";
    }
    // 组件拆解：引擎接口齐全（recoverRate / dismantlePreview / dismantleEquipment），只缺 UI。
    // #65（2026-12-31）：装备实例（强化/词条）同样进这里——d.equipId 已由 A2 分支带出，
    // 带 uid 走 production.js dismantleEquipment 的实例通路；只返底子材料，强化/词条消耗不返还。
    let dismantleHtml = "";
    if (d.equipId && d.quantity > 0 && Engine.Production && Engine.Production.dismantlePreview) {
      const pv = Engine.Production.dismantlePreview(state, d.equipId, 1);
      const back = Object.keys(pv.back || {}).map(function (k) { return resName(k) + " ×" + fmt(pv.back[k]); }).join("、") || "无返还";
      const isInst = !!d.equipUid;
      dismantleHtml = '<div class="wi-sec"><div class="wi-sec-t">拆解</div>'
        + '<div class="wi-desc">按冶炼回收率（' + (pv.rate * 100).toFixed(1) + '%）归还制造该组件所消耗的材料'
        + (isInst ? "（按底子装备计算，强化消耗与词条不返还；已装配的实例需先在舰队装配页卸下）" : "")
        + '。拆解后组件消失，不可恢复。</div>'
        + '<div class="wi-back">可回收：' + esc(back) + "</div>"
        + '<button class="wi-act danger" data-widismantle="' + esc(d.equipId) + '"'
        + (isInst ? ' data-widismantleuid="' + esc(d.equipUid) + '"' : "")
        + '>🗑 拆解' + (isInst ? "此实例" : "此组件") + ' ×1</button></div>';
    }
    // 货柜卡内开箱：数量输入 + 揭晓 / 全部打开，与仓库页开箱按钮共用 doCargoOpen
    let openHtml = "";
    if (d.cargoSize && d.quantity > 0) {
      openHtml = '<div class="wi-sec"><div class="wi-sec-t">开箱</div>'
        + '<div class="wi-open-row"><span class="wi-qty-label">开箱数量</span>'
        + '<button class="wi-qbtn" data-wiqty="-1" type="button" aria-label="减少">−</button>'
        + '<input class="wi-qinput" type="number" min="1" max="' + d.quantity + '" value="1" data-wiinput="' + esc(d.cargoSize) + '">'
        + '<button class="wi-qbtn" data-wiqty="1" type="button" aria-label="增加">＋</button>'
        + '<span class="wi-have">/ 持有 ' + fmt(d.quantity) + " 个</span></div>"
        + '<div class="wi-open-acts"><button class="wi-act primary" data-wiopen="' + esc(d.cargoSize) + '">📦 开箱揭晓内容</button>'
        // 照 1 代 shell-render.js:2173：数量单列 data-open-count，别拿 data-wiopenall（那是货柜档位）当数量
        + '<button class="wi-act" data-wiopenall="' + esc(d.cargoSize) + '" data-open-count="' + d.quantity + '">全部打开（' + fmt(d.quantity) + '）</button></div></div>';
    }
    const rateHtml = d.cargoSize ? cargoRateHtml("cargo_" + d.cargoSize) : "";
    // 装备属性（2026-12-07）：介绍之后展示「这件装备具体强在哪」。
    // 与配方明细共用 Data.Equipment.statLinesOf（含 archFuelCost），不另写一份字段清单。
    let attrHtml = "";
    // 实例卡已用 productHtml 展示「实例属性（含强化等级与词条）」，再叠底子属性会重复 → 跳过
    if (d.equipId && !d.equipUid) {
      const EqD = Data.Equipment;
      const eq = EqD && EqD.byId ? EqD.byId(d.equipId) : null;
      const lines = eq && EqD.statLinesOf ? EqD.statLinesOf(eq) : [];
      if (lines.length) {
        attrHtml = '<div class="wi-sec"><div class="wi-sec-t">装备属性</div><div class="wi-prod">'
          + lines.map(function (l) {
              return '<div class="wi-prod-row"><span>' + esc(l.label) + '</span><b>' + esc(l.value) + '</b></div>';
            }).join("") + '</div></div>';
      }
    }
    // 贸易品单件回收：复用 archSell 的 Engine.Archaeology.recycleArtifact，校准基体不回收
    let recycleHtml = "";
    if (d.artId) {
      const AC = Data.ArchaeologyContent;
      const art = AC && AC.artifactById ? AC.artifactById(d.artId) : null;
      if (art && art.category !== "calibration") {
        recycleHtml = '<div class="wi-sec"><button class="wi-act primary" data-wirecycle="' + esc(d.artId) + '">♻ 回收此物品（换'
          + (art.category === "lp" ? "功勋" : "星币") + "）</button></div>";
      }
    }
    const el = document.createElement("div");
    el.className = "wi-mask";
    el.innerHTML =
      '<div class="wi-card">' +
        '<button class="wi-x" data-wiclose="1" title="关闭">✕</button>' +
        '<div class="wi-head"><div class="wi-ic">' + d.icon + "</div>" +
          '<div class="wi-tt"><div class="wi-nm">' + esc(d.name) + "</div>" +
            '<div class="wi-cat">' + esc(d.catName) + (d.qty ? " · " + esc(d.qty) : "") + "</div></div></div>" +
        '<div class="wi-sec"><div class="wi-sec-t">物品介绍</div><div class="wi-desc">' + esc(d.desc || "货柜开启可能获得的物品。") + "</div></div>" +
        attrHtml +
        // 顺序：介绍 → 装备属性 → 出产位置 → 用途（主体，银河奶牛式，配方再多也不用先拉过来源区）
        srcHtml + usageHtml + resultHtml + productHtml +
        dismantleHtml + openHtml + rateHtml + recycleHtml +
      "</div>";
    el.addEventListener("click", function (ev) {
      if (ev.target.closest("[data-wiclose]")) { closeItemCard(); return; }
      const j = ev.target.closest("[data-wijump]");
      if (j) {
        const t = j.getAttribute("data-wijump");
        closeItemCard();
        if (t) {
          const Wb = (window.NSK && window.NSK.UI) ? NSK.UI.Workbench : null;
          if (Wb && Wb.close) Wb.close();
          tab = t; renderTabs(); renderView();
        }
        return;
      }
      const q = ev.target.closest("[data-wiqty]");
      if (q) {
        const input = el.querySelector("[data-wiinput]");
        if (input) {
          const max = Math.max(1, Number(input.max) || 1);
          input.value = String(Math.min(max, Math.max(1, (Number(input.value) || 1) + Number(q.getAttribute("data-wiqty")))));
        }
        return;
      }
      const dis = ev.target.closest("[data-widismantle]");
      if (dis) {
        const P = Engine.Production;
        if (!P || !P.dismantleEquipment) { toast("生产模块未加载"); return; }
        // #65：实例卡带 data-widismantleuid → 走 dismantleEquipment 第 4 参 uid 通路（count 必须为 1）
        const disUid = dis.getAttribute("data-widismantleuid");
        const r = P.dismantleEquipment(state, dis.getAttribute("data-widismantle"), 1, disUid || undefined);
        if (!r.ok) { toast(r.err || "拆解失败"); return; }
        const back = Object.keys(r.back || {}).map(function (k) { return resName(k) + " ×" + fmt(r.back[k]); }).join("、") || "无返还";
        closeItemCard();
        pushReport("仓库 · 拆解 " + r.name, ["回收率 " + (r.rate * 100).toFixed(1) + "%", "返还：" + back]);
        toast("拆解完成 · " + back);
        renderView(); return;
      }
      const op = ev.target.closest("[data-wiopen]");
      const opall = ev.target.closest("[data-wiopenall]");
      if (op || opall) {
        const input = el.querySelector("[data-wiinput]");
        const tgt = op || opall;
        const n = opall
          ? Math.max(1, Number(opall.getAttribute("data-open-count")) || 1)
          : Math.max(1, Number(input && input.value) || 1);
        doCargoOpen(tgt.getAttribute(op ? "data-wiopen" : "data-wiopenall"), n);
        return;
      }
      const rc = ev.target.closest("[data-wirecycle]");
      if (rc) {
        const A = Engine.Archaeology;
        if (!A || !A.recycleArtifact) { toast("考古模块未加载"); return; }
        const id = rc.getAttribute("data-wirecycle");
        const r = A.recycleArtifact(state, id, 1);
        if (!r) { toast("背包里没有这件文物"); return; }
        const art = Data.ArchaeologyContent && Data.ArchaeologyContent.artifactById ? Data.ArchaeologyContent.artifactById(id) : null;
        closeItemCard();
        toast("回收「" + (art ? art.name : "未知文物") + "」→ " + fmt(r.qty) + (r.kind === "lp" ? "🎖 功勋" : "⛁"));
        renderView(); return;
      }
      // 卡内货柜出率条目 / 蓝图 → 再开一张物品卡（1 代同款）
      const ci = ev.target.closest("[data-cgitem]");
      if (ci) {
        const x = cargoItemsCache[Number(ci.getAttribute("data-cgitem"))];
        if (x) openCargoItemCard(itemOf(x));
        return;
      }
      const bi = ev.target.closest("[data-cgbp]");
      if (bi) {
        const x = cargoBpsCache[Number(bi.getAttribute("data-cgbp"))];
        if (x) openCargoItemCard(itemOf(x.id));
        return;
      }
      if (!ev.target.closest(".wi-card")) closeItemCard();
    });
    document.body.appendChild(el);
    itemCardEl = el;
  }

  // ---------- NPC 人生志向系统（2026-12-15 重做）：卡片一行按钮 + 共用详情浮层 ----------
  // 三处台词统一走成员级读取（Data.Names.lineOf 读 m.lineId；缺字段/非法 ID 回退谈吐首句）。
  function lineText(m) {
    const N = Data.Names;
    if (!N) return "";
    if (N.lineOf) return N.lineOf(m) || "";
    const p = N.personalityById && N.personalityById(m && m.personalityId);
    return (p && p.line) || "";
  }
  // 三处引号统一：说话加「“”」，纯动作（整句括在括号内，如缄默的「（轻敲两下耳机）」）不加说话引号。
  function lineSayHtml(m, fallback) {
    const s = lineText(m) || fallback || "";
    const t = esc(s);
    return /^(?:……)?[（(].*[）)]$/.test(s) ? t : '“' + t + '”';
  }
  function goalDoneCount(m) {
    let n = 0;
    for (const g of (m && m.goals) || []) if (g && g.done) n++;
    return n;
  }
  function goalDots(n) {
    let s = "";
    for (let i = 0; i < 3; i++) s += i < n ? "●" : "○";
    return s;
  }
  function goalXpMult(n) { return n <= 0 ? 1 : (n >= 3 ? 1.3 : (n === 1 ? 1.1 : 1.2)); }
  // 卡片 / 档案 / 招募卡共用的一行按钮：「人生志向 N/3　●○○」
  function goalToggleHtml(m, ref, cls) {
    const n = goalDoneCount(m);
    return '<button type="button" class="goal-toggle' + (cls ? ' ' + cls : '') + '" data-goal-open="' + esc(ref) + '"'
      + ' aria-haspopup="dialog" aria-label="人生志向 ' + n + '/3，点击查看详情">'
      + '<span class="gt-label">人生志向 ' + n + '/3</span>'
      + '<span class="gt-dots" aria-hidden="true">' + goalDots(n) + '</span></button>';
  }
  function goalMemberByRef(ref) {
    ref = String(ref || "");
    if (ref.indexOf("m:") === 0) return { m: state.members.find(x => x.id === ref.slice(2)) || null, candidate: false, ref: ref };
    if (ref.indexOf("c:") === 0) {
      const R = Engine.Recruit;
      const rs = R && R.getState ? R.getState(state) : null;
      const i = parseInt(ref.slice(2), 10);
      return { m: (rs && rs.candidates && rs.candidates[i]) || null, candidate: true, ref: ref };
    }
    return { m: null, candidate: false, ref: ref };
  }
  function goalJobNow(m) {
    if (!m) return "未登记";
    if (m.destroyed) return "生命信号中断";
    if (!m.assignment) return "舰基待命";
    return jobName(m.assignment.type, m.assignment);
  }
  function goalPlaceNow(m) {
    if (!m || !m.assignment || !m.assignment.nodeId) return "舰基待命";
    const nd = Data.StarMap.nodeById(state.starMap, m.assignment.nodeId);
    if (!nd) return "未知星系";
    let out = nd.name || "未知星系";
    if (m.assignment.bodyId && nd.bodies) {
      const b = nd.bodies.find(x => x.id === m.assignment.bodyId);
      if (b) out += " · " + b.name;
    }
    return out;
  }
  // 当前星图是否存在已开放（trialOpen !== false）且 band ≥ need 的星域（区域许可提示用）
  function openRegionBandAtLeast(need) {
    const map = state && state.starMap;
    const T = Data.StarMap && Data.StarMap.SECLEVEL_TABLE;
    if (!need || !map || !map.regions || !T) return true;
    for (const r of map.regions) {
      if (!r || r.trialOpen === false) continue;
      const t = T[r.secLevel];
      if (t && t.band >= need) return true;
    }
    return false;
  }
  // 有效行为 / 岗位 / 地点要求（按 npc.js 目标定义的 behavior 键对齐；键覆盖全部 47 项）
  const GOAL_BEHAVIOR_META = {
    gift_credits: { post: "任意（舰基或岗位均可）", place: "任意星系", act: "经赠礼确认，向本人赠予 20,000 星币；确认时重查库存并一次性扣除" },
    gift_artifact: { post: "任意（舰基或岗位均可）", place: "任意星系", act: "经赠礼确认，赠予 1 件指定普通考古产物（高安可再获取白名单，排除奇珍 / 蓝图 / 任务物品）" },
    wage_streak: { post: "任意在册状态", place: "任意星系", act: "每个 24 小时薪资周期按时支付或处于免费名额记 1 次；任一期欠薪即清零重计" },
    visit_distinct: { post: "任意外派岗位", place: "不同星系（需实际抵达，派遣下单不算）", act: "随实际结算抵达未到访过的星系时记入，同一星系只计 1 个" },
    visit_regions: { post: "任意外派岗位", place: "不同星域（需实际抵达，派遣下单不算）", act: "随实际结算抵达未到访过的星域时记入，同一星域只计 1 个" },
    skills_lv10: { post: "任意岗位", place: "任意星系", act: "按技能真实成长等级统计（不含临时加成），累计达到 10 级的技能项数" },
    skills_four30: { post: "任意岗位", place: "任意星系", act: "按技能真实成长等级统计（不含临时加成），累计达到 30 级的技能项数" },
    skills_six50: { post: "任意岗位", place: "任意星系", act: "按技能真实成长等级统计（不含临时加成），累计达到 50 级的技能项数" },
    skill_max20: { post: "任意岗位", place: "任意星系", act: "本人最高一项技能的真实成长等级（不含临时加成）" },
    sortie_destroyer: { post: "外派岗位（采矿 / 考古 / 战斗 / 演训 / 物流）", place: "任意星系（需实际出航）", act: "本人实际驾驶驱逐舰（舰级 ≥2）及以上离港出航；驻舱与派遣下单不算" },
    arch_success: { post: "考古岗（外派探索）", place: "任意星系", act: "本人考古成功并结算的次数；失败与取消不计" },
    arch_band3_success: { post: "考古岗（外派探索）", place: "低安（0.4～0.3）及以上星域", regionBand: 3, act: "本人在低安（0.4～0.3）及以上星域考古成功并结算的次数" },
    work_hours: { post: "任意在岗岗位", place: "任意星系", act: "本人在岗实际结算的有效工作秒数（同一时段只计一次，派遣下单不算）" },
    work_00_hours: { post: "任意在岗岗位", place: "00 / 深空星系（band 4）", regionBand: 4, act: "本人在 band 4 星系在岗实际结算的有效工作秒数" },
    skill_mining: { post: "任意岗位", place: "任意星系", act: "技能「采矿」的真实成长等级（不含临时加成）" },
    skill_gas: { post: "任意岗位", place: "任意星系", act: "技能「采气」的真实成长等级（不含临时加成）" },
    skills_mining_gas30: { post: "任意岗位", place: "任意星系", act: "采矿与采气两项技能的真实成长等级均需达到 30 级（按较低一项计）" },
    mine_lowsec_hours: { post: "采集岗（采矿 / 采气）", place: "低安星系（band 3）", regionBand: 3, act: "本人在低安星系采集岗实际结算的在岗时长" },
    mine_00_hours: { post: "采集岗（采矿 / 采气）", place: "00 / 深空星系（band 4）", regionBand: 4, act: "本人在 band 4 星系采集岗实际结算的在岗时长" },
    skill_manufacture: { post: "任意岗位", place: "任意星系", act: "技能「制造」的真实成长等级（不含临时加成）" },
    skill_refine: { post: "任意岗位", place: "任意星系", act: "技能「精炼」的真实成长等级（不含临时加成）" },
    ships_built: { post: "船坞（制造 / 总装完成入库）", place: "舰基船坞", act: "本人参与并实际完成入库的造舰艘数；取消、失败与未完工不计" },
    industry_hours: { post: "工业舱（精炼 / 制造 / 装备 / 增强剂生产工位）", place: "舰基工业舱", act: "本人驻守工业舱生产工位实际结算的工作时长" },
    skill_archaeology: { post: "任意岗位", place: "任意星系", act: "技能「考古」的真实成长等级（不含临时加成）" },
    skill_research: { post: "任意岗位", place: "任意星系", act: "技能「科研」的真实成长等级（不含临时加成）" },
    combat_two40: { post: "任意岗位", place: "任意星系", act: "七项战斗技能中真实成长等级达到 40 级的项数（不含临时加成）" },
    kills_total: { post: "战斗岗（参战）或指挥塔（指挥官单列）", place: "任意作战星系", act: "本人参与（或作为指挥官指挥）实际结算击毁的海盗舰船艘数" },
    ds_clear_band2: { post: "战斗岗（死亡空间小队）", place: "边境（0.7～0.5）及以上星域", regionBand: 2, act: "本人参与通关边境（0.7～0.5）及以上死亡空间的次数；失败 / 撤退不计" },
    ds_clear_band4: { post: "战斗岗（死亡空间小队）", place: "0.0 及以上星域", regionBand: 4, act: "本人参与通关 0.0 及以上死亡空间的次数；失败 / 撤退不计" },
    battleship_combat: { post: "战斗岗（参战）", place: "任意作战星系", act: "本人驾驶战列舰（舰级 ≥4）及以上参与实际战斗结算" },
    supercapital_combat: { post: "战斗岗（参战）", place: "任意作战星系", act: "本人驾驶超级旗舰（舰级 ≥6）及以上参与实际战斗结算" },
    combat_avg_level: { post: "任意岗位", place: "任意星系", act: "七项战斗技能真实成长等级的平均值（不含临时加成）" },
    cmd_kills: { post: "指挥塔（驻守指挥岗）", place: "任意作战星系", act: "本人驻守指挥塔期间舰队实际结算击毁的海盗艘数（仅指挥官计入，不混入参战者）" },
    cmd_quests: { post: "指挥塔（驻守指挥岗）", place: "任意星系", act: "本人驻守指挥塔期间势力委托实际结算完成的次数" },
    cmd_combat_hours: { post: "指挥塔（驻守指挥岗）", place: "任意星系（舰队作战中）", act: "本人驻守指挥塔且舰队在作战时的实际结算时长" },
    logistics_hours: { post: "泊位物流岗（星际物流）", place: "舰基泊位", act: "本人在星际物流岗实际结算的工作时长" },
    repairs_done: { post: "泊位维修整备岗", place: "舰基泊位", act: "本人整次完成舰船维修并结算的次数；取消与未修满不计" },
    train_hours: { post: "演训岗 / 居住舱演训", place: "任意星系", act: "本人演训实际结算的时长" },
    career_skill80: { post: "任意岗位", place: "任意星系", act: "与本职业相关的技能中，真实成长等级最高的一项达到 80 级（不含临时加成）" },
  };
  function goalMetaHtml(m, pr) {
    if (!pr.def) {
      return '<div class="gd-meta"><span class="wide"><i>说明</i>旧档已完成目标，原名保留为已完成记录并占据一个完成槽</span></div>';
    }
    const meta = GOAL_BEHAVIOR_META[pr.def.behavior] || { post: "任意岗位", place: "任意星系", act: "按实际结算记录累计" };
    const P = Data.Names.personalityById(m.personalityId) || {};
    const Tr = Engine.State.Traits;
    const career = (m.profile && m.profile.role && Tr && Tr.careers && Tr.careers[m.profile.role]) ? Tr.careers[m.profile.role][0] : "";
    return '<div class="gd-meta">'
      + '<span class="wide"><i>本人</i>' + esc(m.name) + (career ? ' · ' + esc(career) : '') + (P.name ? ' · 谈吐 ' + esc(P.name) : '') + '</span>'
      + '<span><i>岗位</i>' + esc(meta.post) + '</span>'
      + '<span><i>地点</i>' + esc(meta.place) + '</span>'
      + '<span class="wide"><i>有效行为</i>' + esc(meta.act) + '</span>'
      + '</div>';
  }
  function goalBlockHtml(m, g, isCand) {
    const Npc = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Npc) || null;
    if (!Npc) return "";
    const pr = Npc.progressOf(m, g);
    const done = !!(g && g.done);
    let h = '<div class="gd-goal' + (done ? ' done' : '') + '">'
      + '<div class="gd-goal-head"><span class="gd-mark">' + (done ? '✓' : '○') + '</span>'
      + '<span class="gd-cat">' + esc(Npc.catName(pr.cat || (pr.def && pr.def.cat) || '')) + '</span>'
      + '<b class="gd-title">' + esc(Npc.goalTitle(g)) + '</b></div>';
    if (pr.parts && pr.parts.length) {
      h += '<div class="gd-progs">' + pr.parts.map((p, i) => {
        const pd = p.cur >= p.target;
        return '<div class="gd-prog' + (pd ? ' ok' : '') + '">' + esc(p.text || p.label || '') + (pd ? ' ✓' : '') + '</div>'
          + (i < pr.parts.length - 1 ? '<div class="gd-or">或</div>' : '');
      }).join("") + '</div>';
    } else {
      h += '<div class="gd-prog' + (done ? ' ok' : '') + '">' + esc(pr.text || '') + '</div>';
    }
    h += goalMetaHtml(m, pr);
    if (pr.def && pr.def.desc) h += '<div class="gd-desc">' + esc(pr.def.desc) + '</div>';
    const meta = pr.def ? (GOAL_BEHAVIOR_META[pr.def.behavior] || null) : null;
    if (meta && meta.regionBand && !openRegionBandAtLeast(meta.regionBand)) {
      const nm = meta.regionBand >= 4 ? '00 / 深空星系（band 4）' : (meta.regionBand === 3 ? '低安星系（band 3）' : 'Band ' + meta.regionBand + ' 及以上星域');
      h += '<div class="gd-lock">🔒 许可提示：当前未开放「' + esc(nm) + '」区域，需先在星图解锁对应区域 / 拓荒许可后才能推进。</div>';
    }
    if (pr.def && pr.def.gift && !done) {
      const gi = Npc.giftInfo(state, m, g);
      const qtyTxt = gi.kind === 'credits' ? '◆ ' + fmt(gi.qty || 0) : esc(gi.name || '') + ' ×' + (gi.qty || 0);
      const invTxt = gi.kind === 'credits' ? '◆ ' + fmt(gi.inventory || 0) : '×' + (gi.inventory || 0);
      h += '<div class="gd-gift"><div class="gd-gift-info"><span>赠礼 ' + qtyTxt + ' · 库存 ' + invTxt + '</span>'
        + (gi.ok ? '' : '<em>' + esc(gi.reason || '库存不足') + '</em>') + '</div>';
      if (isCand) h += '<span class="gd-note">候选预览 · 签约后可赠予</span>';
      else if (gi.ok) h += '<button type="button" class="sm primary gd-give" data-gift-goal="' + esc(g.id) + '">赠予</button>';
      else h += '<button type="button" class="sm gd-give" disabled>赠予</button>';
      h += '</div>';
    }
    h += '</div>';
    return h;
  }
  function goalPopHtml(m, isCand) {
    const Npc = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Npc) || null;
    if (!Npc) return "";
    const goals = (m && m.goals) || [];
    const doneN = goalDoneCount(m);
    const xp = goalXpMult(doneN);
    const P = Data.Names.personalityById(m.personalityId) || {};
    let h = '<header><b id="goal-title">人生志向 ' + doneN + '/3</b>'
      + '<span class="gd-xp">自身技能经验 ×' + xp.toFixed(2) + '</span>'
      + '<button type="button" class="gd-close" aria-label="关闭志向详情">×</button></header>'
      + '<div class="gd-sub"><span>' + esc(m.name) + (P.name ? ' · 谈吐 ' + esc(P.name) : '') + '</span>'
      + '<small>当前岗位：' + esc(goalJobNow(m)) + ' · 当前地点：' + esc(goalPlaceNow(m)) + '</small>'
      + (isCand ? '<small class="gd-preview">候选预览 · 不扣费 / 不发奖 / 不推进</small>' : '') + '</div>'
      + '<div class="gd-goals">' + goals.map(g => goalBlockHtml(m, g, isCand)).join("") + '</div>';
    const pdef = Npc.potentialDef ? Npc.potentialDef(m) : null;
    if (pdef) {
      const unlocked = !!(m.potential && m.potential.unlocked);
      const active = unlocked && Npc.potentialActive ? Npc.potentialActive(m, state) : false;
      h += '<div class="gd-pot' + (unlocked ? ' awake' : ' locked') + '">'
        + '<div class="gd-pot-head"><span class="gd-pot-ic">' + (unlocked ? '✦' : '🔒') + '</span><b>' + esc(pdef.name) + '</b>'
        + (unlocked
          ? '<span class="tag good">已觉醒</span>' + (isCand ? '' : '<span class="tag ' + (active ? 'good' : '') + '">' + (active ? '已生效' : '未生效') + '</span>')
          : '<span class="tag">全部完成后觉醒</span>')
        + '</div>'
        + '<div class="gd-pot-desc">' + esc(pdef.desc) + (unlocked ? '' : '（全部完成后永久觉醒，不占普通词条槽）') + '</div>'
        + (unlocked && !isCand && !active ? '<div class="gd-pot-note">按当前岗位判定为未生效；换到对应岗位后自动生效</div>' : '')
        + '</div>';
    }
    return h;
  }
  let goalPopRef = null, goalPopAnchor = null, goalPopPosRaf = 0;
  function hideGoalDetail() {
    const pop = document.getElementById("goal-detail");
    hideCompatPopover(pop);
  }
  function positionGoalPop(pop, anchor) {
    pop.style.left = "8px";
    pop.style.top = "8px";
    if (!anchor || !anchor.isConnected || !anchor.getBoundingClientRect) return;
    const r = anchor.getBoundingClientRect();
    const w = pop.offsetWidth, h = pop.offsetHeight;
    const vw = (window.visualViewport && window.visualViewport.width) ? window.visualViewport.width : innerWidth;
    const vh = (window.visualViewport && window.visualViewport.height) ? window.visualViewport.height : innerHeight;
    let top = r.bottom + 6;
    if (top + h > vh - 8) top = r.top - h - 6;
    top = Math.max(8, Math.min(vh - h - 8, top));
    const left = Math.max(8, Math.min(vw - w - 8, r.left));
    pop.style.left = left + "px";
    pop.style.top = top + "px";
  }
  // 手机端地址栏收缩 / 软键盘 / 惯性滚动会频繁触发 resize & scroll：
  //   旧实现直接 hideGoalDetail()，导致浮窗被浏览器自身的视口抖动误关（2026-12-15 修）。
  //   现改为仅跟随锚点重定位；关闭只认 × / Esc / 点外部 / 锚点按钮切换。
  function scheduleGoalPopPosition() {
    if (goalPopPosRaf) return;
    const raf = (typeof requestAnimationFrame === "function")
      ? requestAnimationFrame
      : function (fn) { return setTimeout(fn, 16); };
    goalPopPosRaf = raf(function () {
      goalPopPosRaf = 0;
      const p = document.getElementById("goal-detail");
      if (isCompatPopoverOpen(p)) positionGoalPop(p, goalPopAnchor);
    });
  }
  function showGoalDetail(ref, anchor) {
    const Npc = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Npc) || null;
    if (!Npc) return;
    const got = goalMemberByRef(ref);
    if (!got.m) return;
    goalPopRef = got.ref;
    if (anchor) goalPopAnchor = anchor;
    let pop = document.getElementById("goal-detail");
    if (!pop) {
      pop = document.createElement("div");
      pop.id = "goal-detail";
      pop.setAttribute("popover", "manual");
      pop.setAttribute("role", "dialog");
      pop.setAttribute("aria-labelledby", "goal-title");
      document.body.appendChild(pop);
      // 内层点击：关闭键 / 赠礼按钮（阻止冒泡到外层弹层，避免误触外层动作）
      pop.addEventListener("click", function (ev) {
        ev.stopPropagation();
        if (ev.target.closest(".gd-close")) { hideGoalDetail(); return; }
        const gb = ev.target.closest("[data-gift-goal]");
        if (gb) startGiftFlow(gb.getAttribute("data-gift-goal"));
      });
      // Esc 先关内层，不连带关闭外层档案 / 招募弹层
      document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape" && isCompatPopoverOpen(pop)) {
          ev.preventDefault(); ev.stopPropagation(); hideGoalDetail();
        }
      }, true);
      // 点外部：只关内层并吞掉这次点击，不连带关闭外层弹层或丢列表滚动位置
      document.addEventListener("click", function (ev) {
        if (!isCompatPopoverOpen(pop)) return;
        if (pop.contains(ev.target)) return;
        if (ev.target && ev.target.closest && ev.target.closest(".goal-toggle")) return;
        ev.preventDefault(); ev.stopPropagation();
        hideGoalDetail();
      }, true);
      window.addEventListener("resize", function () { if (isCompatPopoverOpen(pop)) scheduleGoalPopPosition(); }, { passive: true });
      if (window.visualViewport && window.visualViewport.addEventListener) {
        window.visualViewport.addEventListener("resize", function () { if (isCompatPopoverOpen(pop)) scheduleGoalPopPosition(); }, { passive: true });
      }
      document.addEventListener("scroll", function (ev) {
        if (!isCompatPopoverOpen(pop)) return;
        if (ev.target && ev.target.nodeType && pop.contains(ev.target)) return;
        scheduleGoalPopPosition();               // scroll 不再关闭浮窗（仅重定位），避免手机误关
      }, true);
    }
    pop.innerHTML = goalPopHtml(got.m, got.candidate);
    if (!isCompatPopoverOpen(pop)) showCompatPopover(pop);
    positionGoalPop(pop, anchor || goalPopAnchor);
  }
  function goalArchiveInner(m) {
    const n = goalDoneCount(m);
    const xp = (m && m.mods && typeof m.mods.goalXp === "number") ? m.mods.goalXp : goalXpMult(n);
    return '<div class="npc-section-head"><span>人生志向</span><small>PERSONAL DIRECTIVES 已达成 ' + n + '/3 · <b>技能经验 ×' + Number(xp).toFixed(2) + '</b></small></div>'
      + '<div class="gd-archive-row">' + goalToggleHtml(m, "m:" + m.id, "lg") + '</div>';
  }
  function syncGoalViews(m) {
    if (!m) return;
    if (npcDetailEl) {
      const sec = npcDetailEl.querySelector(".npc-goals-section");
      if (sec) {
        sec.innerHTML = goalArchiveInner(m);
        const btn = sec.querySelector(".goal-toggle");
        if (btn && goalPopRef === "m:" + m.id) goalPopAnchor = btn;
      }
    }
  }
  function startGiftFlow(goalId) {
    const Npc = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Npc) || null;
    if (!Npc || !goalPopRef) return;
    const got = goalMemberByRef(goalPopRef);
    const m = got.m;
    if (!m || got.candidate) return;
    const g = (m.goals || []).find(x => x && x.id === goalId);
    if (!g) return;
    if (g.done) { toast("该志向已达成"); showGoalDetail(goalPopRef, goalPopAnchor); return; }
    const gi = Npc.giftInfo(state, m, g);
    if (!gi.ok) { toast(gi.reason || "库存不足"); showGoalDetail(goalPopRef, goalPopAnchor); return; }
    const qtyTxt = gi.kind === "credits" ? "◆ " + fmt(gi.qty || 0) : gi.name + " ×" + (gi.qty || 0);
    const invTxt = gi.kind === "credits" ? "◆ " + fmt(gi.inventory || 0) : gi.name + " ×" + (gi.inventory || 0);
    // 确认框是普通遮罩（z-index 9999），原生 popover 位于 top layer 会盖住它 ⇒ 先收起内层，关闭后恢复。
    hideGoalDetail();
    const refNow = goalPopRef, anchorNow = goalPopAnchor;
    confirmBox({
      kicker: "CONFIRM GIFT / 赠礼确认",
      title: "向 " + m.name + " 赠予「" + gi.name + "」？",
      lines: [
        "志向目标：" + Npc.goalTitle(g) + "（" + Npc.catName(g.cat || "") + "）",
        "赠予内容：" + qtyTxt,
        "当前库存：" + invTxt,
        "确认时重查库存并一次性扣除；取消、重复点击或库存不足均不会扣除。",
      ],
      okText: "确认赠予",
      onOk: function () {
        const r = Npc.completeGift(state, m, goalId);
        if (!r.ok) { toast(r.err || "赠予失败"); }
        else {
          toast("已赠予 " + gi.name + " · 人生志向达成");
          try { if (Persistence) Persistence.save(state); else Core.save(state); } catch (e) { /* 落档失败不影响已完成的赠礼 */ }
          syncGoalViews(m);
        }
        showGoalDetail(refNow, goalPopAnchor);
      },
      onCancel: function () { showGoalDetail(refNow, anchorNow); },
    });
  }
  let npcDetailEl = null;
  let pendingFireId = null;   // 解雇二次确认：待确认解雇的成员 id（null=无）
  function npcPortraitUrl(m) {
    if (m.portraitUrl) return m.portraitUrl;
    // 出身 → 立绘原型：每个出身各有独立原型（2026-10-25 起，新出身不再复用老原型）。
    const portraitByOrigin = {
      orphan_void: "orphan_void", fleet_brat: "fleet_brat", belt_nomad: "belt_nomad",
      station_rat: "station_rat", relic_kid: "relic_kid", corp_heir: "corp_heir",
      defector: "defector", signal_orphan: "signal_orphan", smelter_apprentice: "smelter_apprentice",
      salvage_waif: "salvage_waif", gas_drifter: "gas_drifter", abyss_acolyte: "abyss_acolyte",
      bounty_foundling: "bounty_foundling", settler_scion: "settler_scion", turret_child: "turret_child",
    };
    const sourceId = m.backstory && m.backstory.childhood && m.backstory.childhood.id;
    const portraitId = portraitByOrigin[sourceId] || "pilot";
    let seed = 2166136261 >>> 0;
    for (const c of String(m.id || m.name || "npc")) { seed ^= c.charCodeAt(0); seed = Math.imul(seed, 16777619); }
    const rng = function () {
      seed = (seed + 0x6D2B79F5) >>> 0;
      let t = seed;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const P = NSK.UI && NSK.UI.Portraits;
    m.portraitUrl = pickPortrait(P, portraitId, rng, m.gender);
    return m.portraitUrl;
  }
  // 选立绘（2026-12-01 按性别筛）：V1/reveal=年轻女性（reveal 是 V1 清凉版），V2=年长男性，V4=年轻男性。
  // 本原型无对应性别图时：先借 pilot 原型 → 再借任意原型的同性别图 → 最后才退回本原型任意图，
  // 保证「男/女成员不会拿到异性脸」优先于「头像必须同出身原型」。
  // 义体图（_eye/_limb）留作「已改造成员」专用，不进通用池。清单未就绪时走原兜底路径。
  // rng 由成员自身种子派生并缓存到 m.portraitUrl，保证同一 NPC 稳定不闪脸。
  function pickPortrait(P, archId, rng, gender) {
    if (P) {
      const M = P.getManifest && P.getManifest();
      if (M) {
        const wantFemale = gender === "female";
        const comboOk = (combo) => {
          if (/_eye|_limb/.test(combo)) return false;
          return wantFemale ? /^(v1|reveal)(_|$)/.test(combo) : /^(v2|v4)(_|$)/.test(combo);
        };
        const keysOf = (prefix) => Object.keys(M).filter(k =>
          k.indexOf(prefix) === 0 && comboOk(k.slice(prefix.length)) && M[k] && M[k].length);
        const prefix = archId + "/";
        let keys = keysOf(prefix);
        if (!keys.length) keys = keysOf("pilot/");
        if (!keys.length) keys = Object.keys(M).filter(k =>
          comboOk(k.slice(k.indexOf("/") + 1)) && M[k] && M[k].length);
        if (!keys.length) keys = Object.keys(M).filter(k => {
          if (k.indexOf(prefix) !== 0) return false;
          const combo = k.slice(prefix.length);
          return !/_eye|_limb/.test(combo) && M[k] && M[k].length;
        });
        if (keys.length) {
          const k = keys[Math.floor(rng() * keys.length)];
          return P.DIR + "/" + P.pickFromList(M[k], rng);
        }
        // 兜底：该原型只有义体图时再退而求其次
        const any = Object.keys(M).find(k => k.indexOf(prefix) === 0 && M[k] && M[k].length);
        if (any) return P.DIR + "/" + P.pickFromList(M[any], rng);
      }
      return P.pick(archId, 0, {}, rng);
    }
    return "assets/portraits/npc/" + archId + "/" + archId + (gender === "female" ? "_v1" : "_v2") + ".webp";
  }
  function npcSkillCells(m) {
    return SKILL_KEYS.map(k => {
      const xp = Math.max(0, Number(m.skills && m.skills[k]) || 0);
      const lv = Engine.Settle.levelOf(xp);
      const atLevel = Math.ceil(1000 * (Math.pow(1.1, lv - 1) - 1));
      const nextLevel = Math.ceil(1000 * (Math.pow(1.1, lv) - 1));
      const need = Math.max(1, nextLevel - atLevel);
      const progress = Math.max(0, Math.min(100, (xp - atLevel) / need * 100));
      const pf = m.passion && m.passion[k];
      const pfText = pf === "major" ? "专精 · ×1.5" : pf === "minor" ? "擅长 · ×1.0" : "无偏好 · ×0.35";
      const pfClass = pf === "major" ? "major" : pf === "minor" ? "minor" : "none";
      return '<div class="npc-skill">'
        + '<div class="npc-skill-top"><span>' + esc(SKILL_CN[k] || k) + '</span><b>LV ' + lv + '</b></div>'
        + '<div class="npc-skill-track"><i style="width:' + progress.toFixed(1) + '%"></i></div>'
        + '<div class="npc-skill-foot"><span class="' + pfClass + '">' + pfText + '</span><span>' + Math.floor(xp - atLevel) + ' / ' + need + ' XP</span></div>'
        + '</div>';
    }).join("");
  }
  function npcVitalRows(m, hpMax) {
    return [["shield", "护盾", m.hp.shield], ["armor", "装甲", m.hp.armor], ["struct", "结构", m.hp.structure]].map(([kind, label, cur]) => {
      const max = (hpMax && hpMax[kind === "struct" ? "structure" : kind]) || 0;
      const pct = Math.max(0, Math.min(100, max ? cur / max * 100 : 0));
      return '<div class="npc-vital"><div class="npc-vital-label"><span>' + label + '</span><b>' + Math.round(cur) + '<i> / ' + Math.round(max) + '</i></b></div>'
        + '<div class="hp-track"><span class="hp-fill ' + kind + '" style="width:' + pct.toFixed(1) + '%"></span></div></div>';
    }).join("");
  }

  // ---------- 1-E：成员舰船状态（三防 + 修复状态） ----------
  function memberRepairStatusLine(m) {
    const R = Engine.Repair;
    if (!R) return "";
    if (m.destroyed) return '<div class="npc-repair bad">阵亡 · 不可修复</div>';
    if (R.isRepairing(m)) return '<div class="npc-repair warn">舰船维修中 · 预计 ' + fmtDur(R.repairETA(m, state)) + ' 回满</div>';
    if (R.needsRepair(m, state)) {
      const info = R.repairInfo(state);
      const me = info.waiting.find(w => w.id === m.id);
      return '<div class="npc-repair">排队中 · 约 ' + fmtDur(me ? me.startEta : 0) + ' 后开始</div>';
    }
    return '<div class="npc-repair good">完好 · 待命</div>';
  }

  // ---------- 1-E：舰基船坞自动修复面板（泊位占用 + 在修/排队列表，模型 C） ----------
  function refreshRepairDock() {
    const dock = $view.querySelector("[data-repair-dock]");
    if (!dock || !Engine.Repair) return;
    const info = Engine.Repair.repairInfo(state);
    const rows = info.repairing.concat(info.waiting);
    if (!rows.length) {
      if (!dock.hidden) {
        dock.hidden = true;
        dock.replaceChildren();
        delete dock.dataset.roster;
      }
      return;
    }
    const roster = JSON.stringify([info.used, info.bays, rows.map(e => e.id)]);
    const layers = [["shield", "护盾"], ["armor", "装甲"], ["structure", "结构"]];
    if (dock.dataset.roster !== roster) {
      const bars = layers.map(([,label]) => '<div class="mini-hp"><span>' + label + '</span><i></i></div>').join("");
      dock.className = "panel";
      dock.innerHTML = '<h3>船坞 · 自动修复 ' + info.used + "/" + info.bays + '</h3>'
        + '<div class="dim">受损舰船回港待命即自动入坞修复（护盾→装甲→结构）；泊位有限，越残越优先。修复不消耗资源。</div>'
        + rows.map((e, i) => {
          const badge = i < info.used ? '<span class="tag warn">修复中</span>' : '<span class="tag">排队中</span>';
          return '<div class="repair-row"><div class="repair-row-head"><b></b>' + badge
            + '<small></small></div>' + bars + '</div>';
        }).join("");
      dock.dataset.roster = roster;
      dock.hidden = false;
    }
    const nodes = dock.querySelectorAll(".repair-row");
    rows.forEach((e, i) => {
      const m = state.members.find(x => x.id === e.id);
      if (!m) return;
      const eta = i < info.used ? "预计 " + fmtDur(e.eta) + " 回满" : "约 " + fmtDur(e.startEta || 0) + " 后开始";
      const name = nodes[i].querySelector("b");
      const detail = nodes[i].querySelector("small");
      const text = memberShipDispName(m) + " · " + eta;
      if (name.textContent !== e.name) name.textContent = e.name;
      if (detail.textContent !== text) detail.textContent = text;
      const max = Data.Ships.maxHpOf(m, state);
      const bars = nodes[i].querySelectorAll(".mini-hp i");
      layers.forEach(([key], j) => {
        const pct = max[key] ? Core.clamp((m.hp?.[key] || 0) / max[key] * 100, 0, 100) : 0;
        const width = Number(pct.toFixed(1)) + "%";
        if (bars[j].style.width !== width) bars[j].style.width = width;
      });
    });
  }

  function openNpcDetail(memberId) {
    closeNpcDetail();
    const m = state.members.find(x => x.id === memberId);
    if (!m) return;
    const pers = Data.Names.personalityById(m.personalityId);
    const ship = Data.Ships.shipById(m.shipId);
    const shipName = m.pendingHull ? "未配舰船（待交付）" : (ship ? (memberShipDispName(m) || ship.name) : "—");
    const shipClass = (m.pendingHull || !ship) ? "" : Data.Ships.shipClassName(m.shipId);
    const statusLabel = m.destroyed ? "阵亡" : m.assignment ? jobName(m.assignment.type, m.assignment) : "待命";
    const statusClass = m.destroyed ? "bad" : m.assignment ? "good" : "idle";
    const hpMax = Data.Ships.maxHpOf(m, state);
    const bs = m.backstory || {};
    // 里程碑（称号/勋章）：已得 + 未达成一览
    const NpcMod = (typeof window !== "undefined" && window.NSK.Engine.Npc) || null;
    const allMs = (NpcMod && NpcMod.MILESTONES) || [];
    const earnedIds = Array.isArray(m.milestones) ? m.milestones : [];
    const msRows = allMs.map(ms => {
      const got = earnedIds.indexOf(ms.id) >= 0;
      return '<div class="ms-row' + (got ? " got" : "") + '"><span class="ms-ic">' + ms.icon + '</span>'
        + '<div class="ms-body"><div class="ms-name">' + esc(ms.title) + '</div><div class="dim">' + esc(ms.desc) + '</div></div>'
        + '<span class="' + (got ? "tag good" : "tag") + '">' + (got ? "已获得" : "未达成") + '</span></div>';
    }).join("");
    const assignmentNode = m.assignment && m.assignment.nodeId ? Data.StarMap.nodeById(state.starMap, m.assignment.nodeId) : null;
    const assignmentBody = (m.assignment && m.assignment.bodyId && assignmentNode && assignmentNode.bodies)
      ? (assignmentNode.bodies.find(b => b.id === m.assignment.bodyId) || null) : null;
    const assignmentLabel = m.destroyed ? "生命信号中断" : m.assignment
      ? jobName(m.assignment.type, m.assignment) + (assignmentNode ? " · " + assignmentNode.name : "") + (assignmentBody ? " · " + assignmentBody.name : "")
      : "舰基待命 · 可接受派遣";
    const affinityFaction = m.factionAffinity && Data.Factions.factionById(m.factionAffinity);
    const affinity = m.affinity || {};
    const affinityText = affinityFaction
      ? esc(affinityFaction.name) + ' · 声望 ×' + Number(affinity.repMult || 1).toFixed(2) + ' · 收入 ×' + Number(affinity.creditMult || 1).toFixed(2) + ' · 突发成功率 +' + Math.round((affinity.urgentSuccess || 0) * 100) + '%'
      : "未登记势力亲和";
    const portraitUrl = npcPortraitUrl(m);
    // 薪资状态（2026-12-07）：前 3 名免费名额 > 欠薪 > 已付薪，三档口径只在 Engine.Wage 一处。
    const WageE = Engine.Wage;
    const isFreeSlot = !!(WageE && WageE.isFreeAt && WageE.isFreeAt(state.members.indexOf(m), state));
    const wageCls = isFreeSlot ? "wage-free" : (WageE && WageE.isOverdue(m) ? "wage-overdue" : "wage-paid");
    const wageText = m.rented ? "借用免薪 · 不占名额" : isFreeSlot ? "免薪 · 军团前 " + WageE.freeSlotsOf(state) + " 名" : (WageE && WageE.isOverdue(m) ? "欠薪 · 产出减半" : "已付薪");
    const memberCode = String(m.id || "UNREGISTERED").replace(/^m_/, "").toUpperCase();
    const el = document.createElement("div");
    el.className = "wh-detail-mask npc-detail-mask";
    el.tabIndex = -1;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "成员档案：" + m.name);
    el.innerHTML =
      '<div class="wh-detail npc-detail">'
      + '<div class="npc-terminal-bar"><span><i></i> 星疆人事数据库 <b>/ PERSONNEL ARCHIVE</b></span><span>访问级别 · 指挥部</span></div>'
      + '<button class="whd-x" data-whclose="1" title="关闭档案" aria-label="关闭档案">✕</button>'
      + '<div class="npc-profile">'
      + '<aside class="npc-id-column">'
      + '<div class="npc-portrait"><img src="' + esc(portraitUrl) + '" alt="' + esc(m.name) + ' 的登记影像" draggable="false"><span class="npc-portrait-stamp">身份影像 · 已归档</span><span class="npc-portrait-corner tl"></span><span class="npc-portrait-corner br"></span></div>'

      + '<div class="npc-id-code"><span>PERSONNEL ID</span><b>' + esc(memberCode) + '</b></div>'
      + '<div class="npc-signal"><i></i> 生物识别档案已同步</div>'
      + '</aside>'
      + '<section class="npc-record">'
      + '<div class="npc-record-kicker">军团成员 · 个人履历 <span>FILE NO. ' + esc(memberCode.slice(-8)) + '</span></div>'
      + '<div class="npc-name-line"><div><div class="npc-name-view"><h2>' + esc(m.name) + '</h2><button class="sm ghost npc-rename" type="button">改名</button></div><p>' + esc(bs.childhood ? bs.childhood.title : "身份来源未登记") + ' <span>/</span> ' + esc(shipName) + '</p></div><span class="npc-status ' + statusClass + '">' + esc(statusLabel) + '</span></div>'
      + '<form class="npc-rename-form" hidden><label>团员新名字<input autocomplete="off" placeholder="输入 1–16 个字符"></label><div class="dim" role="status"></div><div><button type="button" class="sm ghost">取消</button><button type="submit" class="sm primary">确认改名</button></div></form>'
      + '<blockquote class="npc-quote">' + lineSayHtml(m) + '</blockquote>'
      + traitPanel(m)
      + '<div class="npc-facts">'
      + '<div class="npc-fact"><span>谈吐风格</span><b>' + esc(pers.name) + '</b></div>'
      + '<div class="npc-fact"><span>招募来源</span><b>' + esc(m.origin || "未登记") + '</b></div>'
      + '<div class="npc-fact"><span>当前任务</span><b>' + esc(assignmentLabel) + '</b></div>'
      + '<div class="npc-fact"><span>绑定舰船</span><b>' + esc(shipName) + (shipClass ? ' · ' + esc(shipClass) : '') + '</b></div>'
      + '<div class="npc-fact"><span>薪资状态</span><b class="' + wageCls + '">' + wageText + '</b></div>'
      + '<div class="npc-fact wide"><span>势力倾向</span><b>' + affinityText + '</b></div>'
      + '</div>'
      + '<div class="npc-biography">'
      + '<div class="npc-biography-head">履历摘要 <span>BACKGROUND CHECK</span></div>'
      + '<p>' + esc(bs.childhood ? bs.childhood.desc : "暂无出身记录。") + '</p>'
      + (bs.adulthood ? '<p>' + esc(bs.adulthood.desc || bs.adulthood.title) + '</p>' : '')
      + '</div>'
      + '</section>'
      + '</div>'
      + '<div class="npc-lower-grid">'
      + '<section class="npc-panel-section"><div class="npc-section-head"><span>技能矩阵</span><small>SKILL MATRIX · 成长经验</small></div>'
      + '<div class="npc-skill-grid">' + npcSkillCells(m) + '</div></section>'
      + '<section class="npc-panel-section npc-vitals-section"><div class="npc-section-head"><span>舰体状态</span><small>HULL INTEGRITY</small></div>'
      + '<div class="npc-ship-label"><b>' + esc(shipName) + '</b><span>' + (shipClass ? esc(shipClass) : '舰船型号未知') + '</span></div>'
      + '<div class="npc-vitals">' + npcVitalRows(m, hpMax) + '</div>'
      + memberRepairStatusLine(m)
      + '</section>'
      + '</div>'
      + '<section class="npc-panel-section npc-goals-section">' + goalArchiveInner(m) + '</section>'
      + '<section class="npc-panel-section npc-ms-section"><div class="npc-section-head"><span>里程碑</span><small>MILESTONES <b>' + earnedIds.length + " / " + allMs.length + '</b></small></div>'
      + '<div class="ms-list">' + (msRows || '<div class="dim">暂无里程碑定义。</div>') + '</div></section>'
      + '<div class="npc-acts">'
      + (pendingFireId === m.id
          ? '<div class="fire-confirm">'
            + '<span class="fire-warn">' + (m.rented
              ? '⚠ 确认提前结束借用 ' + esc(m.name) + '？借用计时将立即解除。'
              : '⚠ 确认解雇 ' + esc(m.name) + '？解除雇佣不可撤销，将同时取消其派遣并移出战斗小队。') + '</span>'
            + '<button class="sm danger" data-act="fire_confirm:' + m.id + '">' + (m.rented ? '确认结束借用' : '确认解雇') + '</button>'
            + '<button class="sm ghost" data-act="fire_cancel:' + m.id + '">取消</button>'
            + '</div>'
          : (m.destroyed ? '' :
              m.assignment ? '<button class="sm ghost" data-act="recall:' + m.id + '">召回</button>'
              : '<button class="sm" data-act="dispatch:' + m.id + ':mine">采矿</button><button class="sm" data-act="dispatch:' + m.id + ':combat">战斗</button><button class="sm" data-act="station:train:' + m.id + '">演训</button><button class="sm" data-act="dockput:' + m.id + ':logistics">驻物流岗</button><button class="sm" data-act="enhance_open:' + m.id + '">强化舰船</button>')
            + '<button class="sm danger" data-act="fire:' + m.id + '">' + (m.rented ? '结束借用' : '解雇') + '</button>')
      + '<span class="npc-footer-note">深空星疆 · 人员档案系统</span></div>'
      + '</div>';
    el.addEventListener("click", function (ev) {
      if (ev.target.closest(".wh-detail") && !ev.target.closest("[data-whclose]")) return;
      closeNpcDetail();
    });
    const rename = el.querySelector(".npc-rename"), form = el.querySelector(".npc-rename-form");
    const input = form.querySelector("input"), hint = form.querySelector('[role="status"]');
    function cancelRename() { form.hidden = true; rename.disabled = false; rename.focus(); }
    rename.onclick = event => {
      event.stopPropagation();
      form.hidden = false;
      rename.disabled = true;
      input.value = m.name;
      hint.textContent = "1–16 个字符，改名免费";
      input.focus();
      input.select();
    };
    form.addEventListener("click", event => event.stopPropagation());
    form.querySelector('button[type="button"]').onclick = cancelRename;
    form.onsubmit = ev => {
      ev.preventDefault();
      const name = input.value.trim().normalize("NFC");
      if (name === m.name) return cancelRename();
      if (!name || Array.from(name).length > 16) {
        hint.textContent = "请输入 1–16 个字符"; return;
      }
      if (!/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ·・._-]*$/u.test(name)) {
        hint.textContent = "请以文字或数字开头，可用空格、间隔号、点、横线和下划线"; return;
      }
      if (!state.members.includes(m)) { closeNpcDetail(); return; }
      if (state.members.some(other => other !== m && other.name === name)) {
        hint.textContent = "军团中已有同名团员，请换个名字"; return;
      }
      const old = m.name;
      m.name = name;
      if (!(Persistence ? Persistence.save(state) : Core.save(state))) {
        m.name = old;
        hint.textContent = "当前无法保存，已保留原名"; return;
      }
      el.querySelector(".npc-name-view h2").textContent = name;
      el.querySelector(".npc-portrait img").alt = name + " 的登记影像";
      el.setAttribute("aria-label", "成员档案：" + name);
      cancelRename();
      renderView();
      if ($actDrawer.classList.contains("show")) renderActivityDrawer();
      Promise.resolve(Core.Storage?.flush(Core.SAVE_KEY) ?? true).then(ok => {
        if (m.name === name) toast(ok ? "已改名为「" + name + "」" : "名字已更改，但本机保存失败，请重试保存");
      });
    };
    el.addEventListener("keydown", function (ev) {
      if (ev.key !== "Escape" || ev.isComposing) return;
      if (!form.hidden) { ev.stopPropagation(); cancelRename(); }
      else closeNpcDetail();
    });
    document.body.appendChild(el);
    npcDetailEl = el;
    el.focus();
  }
  function closeNpcDetail() { if (npcDetailEl) { npcDetailEl.remove(); npcDetailEl = null; } }

  // ============================================================
  // 招募中心（候选市场）弹窗 —— 对齐 EVE-IDLE：3 候选 / 4h 自然刷新 / 换批星币翻倍 / 广告位
  // ============================================================
  let recruitHubEl = null;
  let recruitCountdownTimer = null;

  function fmtCountdown(ms) {
    const s = Math.max(0, Math.floor((ms || 0) / 1000));
    const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
    const p = n => String(n).padStart(2, "0");
    return p(hh) + ":" + p(mm) + ":" + p(ss);
  }

  function toast(msg) {
    let t = document.getElementById("nsk-toast");
    if (!t) { t = document.createElement("div"); t.id = "nsk-toast"; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), 1600);
  }
  // 供其它 UI 模块复用（ad-buff-widget 等），避免各自造一套 toast 与计时器冲突。
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.UI = window.NSK.UI || {};
    window.NSK.UI.toast = toast;
    window.NSK.UI.showNoOffenseBox = showNoOffenseBox;
  }

  // 单张候选卡：复用 NPC 档案的视觉语言（肖像 / 人格语录 / 出身经历词条 / 技能矩阵 / 势力亲和）
  function recruitCardHtml(m, index) {
    const pers = Data.Names.personalityById(m.personalityId);
    const ship = Data.Ships.shipById(m.shipId);
    // 招人不送船（2026-12-07）：候选一律无舰，签约后需自行生产并到「舰队」交付。
    const shipName = m.pendingHull ? "不含舰船" : (ship ? ship.name : "—");
    const shipClass = (m.pendingHull || !ship) ? "" : Data.Ships.shipClassName(m.shipId);
    const bs = m.backstory || {};
    const skCells = SKILL_KEYS.map(k => {
      const lv = Engine.Settle.levelOf(m.skills[k]);
      const pf = m.passion && m.passion[k];
      const pfMark = pf === "major" ? '<span class="pf major" title="专精（经验×1.5）">★★</span>'
        : pf === "minor" ? '<span class="pf minor" title="擅长（经验×1.0）">★</span>' : '';
      return '<div class="sk-cell"><span class="sk-n">' + (SKILL_CN[k] || k) + '</span>'
        + '<span class="sk-l">L' + lv + '</span>' + pfMark + '</div>';
    }).join("");
    const affinityFaction = m.factionAffinity && Data.Factions.factionById(m.factionAffinity);
    const affinity = m.affinity || {};
    const affinityText = affinityFaction
      ? esc(affinityFaction.name) + ' · 声望 ×' + Number(affinity.repMult || 1).toFixed(2) + ' · 收入 ×' + Number(affinity.creditMult || 1).toFixed(2)
      : "未登记势力亲和";
    const portraitUrl = npcPortraitUrl(m);
    // #82（2027-01-01）：借入团员（rented）不占名册上限，招募按钮满员判定与 Recruit.rosterOccupancy 同口径
    const full = state.members.filter(m => !m || !m.rented).length >= rosterCap();
    // 招募费（2026-12-08 定稿）：按名册序号双轨递增 —— 星币第 4 位起 ×1.5、功勋第 6 位起 ×1.3。
    const price = Engine.Recruit.priceOf(state, m);
    const affordable = (state.res.credits || 0) >= price.credits && (state.res.lp || 0) >= price.lp;
    return '<div class="recruit-card">'
      + '<div class="rc-profile">'
      + '<aside class="rc-id-column">'
      + '<div class="rc-portrait"><img src="' + esc(portraitUrl) + '" alt="' + esc(m.name) + ' 的登记影像" draggable="false">'
      + '<span class="rc-stamp">候选 · 待招募</span><span class="rc-corner tl"></span><span class="rc-corner br"></span></div>'

      + '</aside>'
      + '<div class="rc-record">'
      + '<div class="rc-filehead"><span>PERSONNEL FILE</span><b>NO. ' + String(index + 1).padStart(2, "0") + '</b></div>'
      + '<div class="rc-name-line"><b class="rc-name">' + esc(m.name) + '</b><span class="rc-origin">' + esc(m.origin || "未登记") + '</span></div>'
      + '<div class="rc-quote">' + lineSayHtml(m) + '</div>'
      + '<div class="rc-facts">'
      + '<div class="rc-fact"><span>谈吐风格</span><b>' + esc(pers.name) + '</b></div>'
      + '<div class="rc-fact"><span>绑定舰船</span><b>' + esc(shipName) + (shipClass ? ' · ' + esc(shipClass) : '') + '</b></div>'
      + '<div class="rc-fact wide"><span>势力倾向</span><b>' + esc(affinityText) + '</b></div>'
      + '</div>'
      + '<div class="rc-goal-line">' + goalToggleHtml(m, "c:" + index) + '</div>'
      + '</div></div>'
      + traitPanel(m,true)
      + '<div class="rc-story">'
      + (bs.childhood ? '<span class="story-seg" title="' + esc(bs.childhood.desc) + '">出身·' + esc(bs.childhood.title) + '</span>' : '')
      + (bs.adulthood ? '<span class="story-seg" title="' + esc(bs.adulthood.desc) + '">经历·' + esc(bs.adulthood.title) + '</span>' : '')
      + '</div>'
      + '<div class="sk-grid">' + skCells + '</div>'
      + '<div class="rc-actions">' + (full
        ? '<button class="sm" disabled>名册已满（' + rosterCap() + '）</button>'
        : '<button class="sm primary" data-act="recruit_pick:' + m.id + '"' + (affordable ? '' : ' disabled') + '>'
          + '签约招募 · ' + (price.free
            ? '免费'
            : '◆' + fmt(price.credits) + (price.lp > 0 ? ' + ' + fmt(price.lp) + ' 功勋' : '')) + '</button>')
      + '<span><i></i> 第 ' + price.seq + ' 位 · 不含舰船，入职后需自行生产并交付</span></div>'
      + '</div>';
  }

  function recruitHubInner() {
    if (!Engine.Recruit) return "";
    const apkBuild = !!(window.NSK && window.NSK.Build && window.NSK.Build.flavor === "android-apk");
    const adFree = !!(Engine.AdFree && Engine.AdFree.isActive(state, Persistence && Persistence.deviceId));
    const adFreeUsage = adFree && Engine.AdFree.usageOf ? Engine.AdFree.usageOf(state) : null;
    const adFreeAvailable = !!(adFree && !apkBuild && adFreeUsage && adFreeUsage.remaining > 0);
    const rs = Engine.Recruit.getState(state);
    const cards = rs.candidates.length
      ? rs.candidates.map((m, i) => recruitCardHtml(m, i)).join("")
      : '<div class="recruit-empty">当前无候选 · 等待 4 小时自然刷新，或花费星币 / 功勋换一批。</div>';
    const remainMs = Math.max(0, rs.nextFreeAt - Date.now());
    const nextLegendPull = rs.legendPityCount + 1;
    const legendPityText = rs.hasLegendaryCandidate
      ? "本批已有传奇候选；之后连续未出 " + rs.legendPityCount + " 名，下一名是第 " + nextLegendPull + " 名。"
      : "连续未出 " + rs.legendPityCount + " 名，下一名是第 " + nextLegendPull + " 名；第 " + rs.legendPityMax + " 名必出传奇。";
    const nextNormalLegendPct = (100 * rs.nextLegendRateNormal).toFixed(1);
    const nextHunterLegendPct = (100 * rs.nextLegendRateHunter).toFixed(1);
    // 下一位签约费：价格只跟名册人数走，与本批候选是谁无关（2026-12-07 定稿）。
    const nextPrice = Engine.Recruit.priceOf(state, null);
    return '<div class="recruit-topbar">'
      + '<div class="recruit-heading"><span>CANDIDATE REVIEW / 星疆人员征募</span><b>候选档案审阅</b><small>核对履历、特质与技能，选择新成员加入军团 · 招募<b>不含舰船</b>，入职后须自行生产并到「舰队」交付 · 前 3 位免费，第 4 位起星币递增、第 6 位起另需功勋 · 换一批可用星币或功勋，两轨各自翻倍不封顶</small></div>'
      + '<div class="recruit-metrics">'
      + '<span><small>本轮候选</small><b>' + rs.candidates.length + ' <i>份档案</i></b></span>'
      + '<span><small>成员名册</small><b>' + rs.rosterCount + '<i> / ' + rs.rosterCap + '</i></b></span>'
      + '<span><small>下一位签约费</small><b>' + (nextPrice.free
        ? '免费'
        : '◆ ' + fmt(nextPrice.credits) + (nextPrice.lp > 0 ? ' + ' + fmt(nextPrice.lp) + ' 功勋' : '')) + '</b></span>'
      + '<span><small>可用星币</small><b>◆ ' + fmt(Math.floor(state.res.credits)) + '</b></span>'
      + '</div></div>'
      + '<div class="dim" style="padding:6px 12px">品质决定词条数量。指挥和外交附赠仅在担任指挥官时生效。前三个在册名额免薪。</div>'
      + '<div class="dim" style="padding:0 12px 6px">传奇基础率：普通候选 1%，人才猎头额外候选 2%。第 ' + rs.legendPitySoftStart + ' 名起逐名线性提高；当前下一名普通候选 ' + nextNormalLegendPct + '%、猎头候选 ' + nextHunterLegendPct + '%。自然刷新与免费、付费换批共用计数。' + legendPityText + '</div>'
      + '<div class="recruit-grid">' + cards + '</div>'
      + '<div class="recruit-foot">'
      + '<button class="sm" data-act="recruit_reroll" ' + (rs.canAffordCredits ? '' : 'disabled') + '>'
      + '换一批 · ◆' + fmt(rs.costCredits) + ' <span class="recruit-mult">×' + rs.multCredits + '</span></button>'
      + '<button class="sm" data-act="recruit_reroll_lp" ' + (rs.canAffordLp ? '' : 'disabled') + '>'
      + '换一批 · ' + fmt(rs.costLp) + ' 功勋 <span class="recruit-mult">×' + rs.multLp + '</span></button>'
      + (apkBuild
        ? '<button type="button" class="recruit-ad" data-act="recruit_ad"' + (rs.apkFreeRerollsRemaining <= 0 || recruitAdBusy ? ' disabled' : '') + '>'
          + '<span class="ad-tag">免广告版</span><span class="ad-body">免费换一批 · 本周期剩 ' + rs.apkFreeRerollsRemaining + ' / ' + Engine.Recruit.APK_FREE_REROLLS_PER_CYCLE + ' 次</span></button>'
        : '<button type="button" class="recruit-ad" data-act="recruit_ad"' + (recruitAdBusy ? ' disabled' : '') + '>'
          + '<span class="ad-tag">' + (adFreeAvailable ? '免广授权' : '广告位 · AD') + '</span><span class="ad-body">' + (adFreeAvailable
            ? '◆ 免广换一批 · 今日剩 ' + adFreeUsage.remaining + ' / ' + adFreeUsage.limit + ' 次'
            : adFree ? '▶ 看广告换一批 · 今日免广次数已用完'
            : '▶ 观看广告 · 免费换一批') + '</span></button>')
      + '<div class="recruit-countdown">免费刷新倒计时 <span id="recruit_cd">' + fmtCountdown(remainMs) + '</span></div>'
      + '</div>';
  }

  let recruitAdBusy = false;
  async function watchRecruitAd() {
    if (recruitAdBusy || !Engine.Recruit) return;
    if (window.NSK && window.NSK.Build && window.NSK.Build.flavor === "android-apk") {
      const r = Engine.Recruit.rerollApkFree(state, Data, Date.now());
      if (!r.ok) return toast("本周期 10 次免费换批已用完，等待自然刷新后恢复");
      toast("已免费更换候选人 · 本周期剩余 " + r.remaining + " 次");
      if (Persistence) Persistence.save(state); else Core.save(state);
      refreshRecruitHubBody();
      return;
    }
    if (Engine.AdFree && Engine.AdFree.isActive(state, Persistence && Persistence.deviceId)
        && (!Engine.AdFree.usageOf || Engine.AdFree.usageOf(state).remaining > 0)) {
      const usage = Engine.AdFree.usageOf ? Engine.AdFree.usageOf(state) : { remaining: 100 };
      const r = Engine.Recruit.reroll(state, Data, Date.now(), { free: true });
      if (!r.ok) return toast("候选人刷新失败");
      if (Engine.AdFree.consumeUse) Engine.AdFree.consumeUse(state, "recruit");
      toast("免广领取成功：已免费更换一批候选人");
      if (Persistence) Persistence.save(state); else Core.save(state);
      refreshRecruitHubBody();
      return;
    }
    const owner = state;
    recruitAdBusy = true;
    try {
      const status = window.getAdStatus?.();
      if (status?.mode !== "taptap" || !status.connected || typeof window.showRewardedAd !== "function") {
        return toast("当前广告不可用，未刷新候选人");
      }
      refreshRecruitHubBody();
      const result = await window.showRewardedAd("rewarded_default", {});
      if (owner !== state) return;
      if (!result?.rewarded) {
        return toast(result?.status === "closed" ? "未看完广告，未刷新候选人"
          : result?.status === "busy" ? "已有广告正在播放" : "广告加载失败，请稍后重试");
      }
      const r = Engine.Recruit.reroll(state, Data, Date.now(), { free: true });
      if (!r.ok) return toast("候选人刷新失败");
      toast("已免费更换一批候选人");
      if (Persistence) Persistence.save(state); else Core.save(state);
    } catch (err) {
      toast("招募刷新遇到异常，请检查候选名单");
    } finally {
      recruitAdBusy = false;
      refreshRecruitHubBody();
    }
  }

  function refreshRecruitHubBody() {
    const body = document.getElementById("recruit_hub_body");
    if (body) body.innerHTML = recruitHubInner();
  }

  function openRecruitHub() {
    closeRecruitHub();
    if (Engine.Recruit) Engine.Recruit.ensureRecruitState(state, Data, Date.now());
    const el = document.createElement("div");
    el.className = "wh-detail-mask recruit-hub-mask";
    el.tabIndex = -1;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "星疆招募中心");
    el.innerHTML = '<div class="wh-detail recruit-hub">'
      + '<div class="npc-terminal-bar"><span><i></i> 星疆招募中心 <b>/ RECRUITMENT HUB</b></span><span>访问级别 · 指挥部</span></div>'
      + '<button class="whd-x" data-whclose="1" aria-label="关闭招募中心">✕</button>'
      + '<div id="recruit_hub_body">' + recruitHubInner() + '</div>'
      + '</div>';
    document.body.appendChild(el);
    // 仅处理关闭与背景点击；候选卡上的 data-act 按钮交给全局 document 监听（与 openNpcDetail 同款，避免双重触发）
    el.addEventListener("click", function (ev) {
      if (ev.target.closest("[data-whclose]")) { closeRecruitHub(); return; }
      if (!ev.target.closest(".wh-detail")) { closeRecruitHub(); return; } // 点背景关闭
    });
    recruitHubEl = el;
    if (recruitCountdownTimer) clearInterval(recruitCountdownTimer);
    recruitCountdownTimer = setInterval(function () {
      const cd = document.getElementById("recruit_cd");
      if (!cd || !Engine.Recruit) return;
      cd.textContent = fmtCountdown(Math.max(0, Engine.Recruit.getState(state).nextFreeAt - Date.now()));
    }, 1000);
  }

  function closeRecruitHub() {
    if (recruitCountdownTimer) { clearInterval(recruitCountdownTimer); recruitCountdownTimer = null; }
    if (recruitHubEl) { recruitHubEl.remove(); recruitHubEl = null; }
  }

  function applyMapTransform() {
    const c = document.getElementById("nsk-map-canvas");
    if (!c) return;
    const cw = c.clientWidth, ch = c.clientHeight;
    // meet 基准比例（scale=1 时 SVG 用户单位 -> CSS px）。letterbox 偏移 offX/offY 在
    // viewBox 等比缩放时恒定，这是对焦与坐标换算的共同基准。
    const baseK = (cw && ch && _mapBox.w && _mapBox.h)
      ? Math.min(cw / _mapBox.w, ch / _mapBox.h) : 0;
    const offX = (cw - _mapBox.w * baseK) / 2;
    const offY = (ch - _mapBox.h * baseK) / 2;

    // 首次进入 / 星图尺寸变化：把「当前所在节点」摆到视野中心。
    // 旧 4×3 阵列起点靠图心；径向布局起点在最外圈，不居中会把玩家甩出视野（2026-11-28 实测）。
    // mapView.x/y 惯用 CSS 像素平移语义，这里对焦公式照旧，下面统一换算成 viewBox。
    if (_mapSizeKey && mapView._key !== _mapSizeKey && cw) {
      mapView._key = _mapSizeKey;
      const n = _mapFocusNode;
      if (n && baseK) {
        const s = mapView.scale;
        mapView.x = -((offX + n.x * baseK) - cw / 2) * s;
        mapView.y = -((offY + n.y * baseK) - ch / 2) * s;
      } else { mapView.x = 0; mapView.y = 0; }
    }

    // ★ 2026-12-12 治本：用 SVG viewBox 缩放替代 CSS transform: scale()。
    // 旧方案把整张 SVG 栅格化成位图再放大，文字（.nlabel/.nsec/.nraid）发虚；
    // viewBox 缩放让浏览器按最终设备像素矢量重绘，字锐利。屏幕坐标与旧方案逐点等价：
    //   旧(CSS transform, origin=center): Px = s*k*nx + x + s*(offX-cw/2) + cw/2
    //   新(viewBox vx, W/s):             Px = offX + (nx-vx)*s*k
    //   联立得 vx = [(s-1)*(cw/2-offX) - x] / (s*k)，vy 同理。
    // 因此拖拽 / 双指 / 滚轮对 mapView 的读写一行不用改，命中测试也仍走 elementFromPoint。
    const svg = c.querySelector("svg");
    if (svg && baseK) {
      const s = mapView.scale;
      const vx = ((s - 1) * (cw / 2 - offX) - mapView.x) / (s * baseK);
      const vy = ((s - 1) * (ch / 2 - offY) - mapView.y) / (s * baseK);
      svg.setAttribute("viewBox", vx + " " + vy + " " + (_mapBox.w / s) + " " + (_mapBox.h / s));
    }
    // 缩放分层：先显示已探明节点，再显示星座标签；远景保留星域名作索引。
    c.classList.toggle("show-nodes", mapView.scale >= NODE_LABEL_SHOW_SCALE);
    c.classList.toggle("show-const", mapView.scale >= CONST_SHOW_SCALE);
  }

  // 重绘后把玩家展开过的折叠面板重新打开（键见 details[data-fold]）
  function restoreFolds() {
    const nodes = $view.querySelectorAll("details[data-fold]");
    for (let i = 0; i < nodes.length; i++) {
      const k = nodes[i].getAttribute("data-fold");
      if (k && foldOpen[k]) nodes[i].open = true;
    }
  }
  // 重绘前把当前 DOM 里的开合状态抄下来 —— 比听 toggle 事件可靠（toggle 不冒泡、且是排队任务）
  function captureFolds() {
    const nodes = $view.querySelectorAll("details[data-fold]");
    for (let i = 0; i < nodes.length; i++) {
      const k = nodes[i].getAttribute("data-fold");
      if (k) foldOpen[k] = !!nodes[i].open;
    }
  }

  // 视图内部可滚动容器（分段页签条 .seg-tabs / 船坞卡片 .base-hull-cards / 库存条 .base-inventory-strip /
  // 舱段库 .bs-list / 势力页签 .fac-mission-tabs / 商店分类与门店 .sr-cats .sr-stores …）：
  // 1Hz 整页重设 innerHTML 会把它们的 scrollLeft/scrollTop 清零（与星图视角、科技树滚动同一类坑）。
  // 遍历 #nsk-view 子树，用「相对根的元素路径（父路径/标签名+同标签序号）」作键：同构重绘后键一一对应。
  function _walkViewScroll(root, fn) {
    (function rec(parent, prefix) {
      const cnt = Object.create(null);
      for (let el = parent.firstElementChild; el; el = el.nextElementSibling) {
        const tag = el.tagName;
        cnt[tag] = (cnt[tag] || 0) + 1;
        const key = prefix + "/" + tag + cnt[tag];
        fn(el, key);
        if (el.firstElementChild) rec(el, key);
      }
    })(root, "");
  }
  function captureInnerScroll() {
    const out = [];
    _walkViewScroll($view, function (el, key) {
      if (el.scrollLeft || el.scrollTop) out.push([key, el.scrollLeft, el.scrollTop]);
    });
    return out;
  }
  function restoreInnerScroll(list) {
    if (!list || !list.length) return;
    const m = Object.create(null);
    for (const r of list) m[r[0]] = r;
    _walkViewScroll($view, function (el, key) {
      const r = m[key];
      if (!r) return;
      if (r[1]) el.scrollLeft = r[1];
      if (r[2]) el.scrollTop = r[2];
    });
  }

  // 2026-12-22 闪动修复：舰基页秒级字段的局部刷新入口。
  // 舰基页 HTML 里不再写燃料/星币读数、维护倒计时、队列百分比与进度条宽度（那些每秒变，
  // 会让 renderView 的整页 innerHTML 比对永不相等 → 1Hz 整页重建 → 移动端 WebView 闪屏）。
  // 这里只改文本/宽度，不碰 DOM 结构，也不写回 _lastViewHtml，因此不会触发重绘。
  function basePanelOpen() {
    return NSK.UI.Workbench?.isOpen?.() || NSK.UI.BaseInfo?.isOpen?.();
  }
  function refreshBaseLive() {
    if (tab !== "base" || basePanelOpen()) return;
    // 1) 顶栏资源读数（baseInventoryStrip 里的 <b data-live="res:k">）
    const resNodes = $view.querySelectorAll('[data-live^="res:"]');
    for (let i = 0; i < resNodes.length; i++) {
      const k = resNodes[i].getAttribute("data-live").slice(4);
      const value = fmt(Math.floor(k === "fuel" ? fuelOf(state) : (state.res[k] || 0)));
      if (resNodes[i].textContent !== value) resNodes[i].textContent = value;
    }
    // 3) 舱段队列百分比与进度条宽度（按 slot 定位，复用 baseModuleLiveOf）
    const slots = Engine.Base.stateSlots(state);
    for (let i = 0; i < slots.length; i++) {
      const sid = slots[i].id;
      const pct = $view.querySelector('[data-live-pct="' + sid + '"]');
      const bar = $view.querySelector('[data-live-bar="' + sid + '"]');
      if (!pct && !bar) continue;
      const live = baseModuleLiveOf(slots[i]);
      const label = live.progress ? " · " + Math.round(live.progress * 100) + "%" : "";
      if (pct && pct.textContent !== label) pct.textContent = label;
      if (bar) {
        const w = live.mobileProgress == null ? 0 : Math.round(live.mobileProgress * 1000) / 10;
        if (bar.firstElementChild.style.width !== w + "%") bar.firstElementChild.style.width = w + "%";
        const progressLabel = "本批进度 " + Math.round(w) + "%";
        if (bar.getAttribute("aria-label") !== progressLabel) bar.setAttribute("aria-label", progressLabel);
      }
    }
  }

  // ★ 2026-12-22 星系页秒级字段局部回填（与 refreshBaseLive 同一套路）：
  //   采集装置的缓冲量与维护剩余时间每秒都在变。若把它们写进 viewSystem() 的 HTML，
  //   renderView 的整页比对每秒都不相等 → $view.innerHTML 整块重建 →
  //   「选择星系」的原生 <select> 节点被销毁 → 安卓 Chrome 的下拉弹层当场关闭（用户反馈「一闪而过」）。
  //   这里只回填数值文本，不动 DOM 结构，整页 HTML 保持稳定。
  function refreshSystemLive() {
    if (tab !== "system") return;
    const S = Engine.Sites;
    if (!S) return;
    // 1) 采集装置缓冲量
    const bufNodes = $view.querySelectorAll('[data-live^="sitebuf:"]');
    for (let i = 0; i < bufNodes.length; i++) {
      const bodyId = bufNodes[i].getAttribute("data-live").slice(8);
      const site = S.byBody(state, bodyId);
      if (!site) continue;
      bufNodes[i].textContent = "缓冲 " + fmt(Math.floor(site.buffer || 0));
    }
    // 2) 维护剩余时间
    const remNodes = $view.querySelectorAll('[data-live^="siterem:"]');
    for (let i = 0; i < remNodes.length; i++) {
      const bodyId = remNodes[i].getAttribute("data-live").slice(8);
      const rem = S.remainingSecOf ? S.remainingSecOf(state, bodyId) : 0;
      remNodes[i].textContent = "⏳ 剩余 " + fmtLong(rem);
    }
  }

  // ★ 2026-12-22 原生下拉保护：武装 / 解除 / 判定。
  //   武装：指针按下 <select>（覆盖这次点击手势本身，防止节点在 touchstart→click 之间被换掉，
  //         那正是「要点好几次才出来」的成因）；<select> 获得焦点时再延长一档（原生弹层正开着）。
  //   解除：选择生效（change）、点到别处（pointerdown 命中非 select）。
  // 保护窗用单调时钟（performance.now）而不是 Date.now()：
  //   墙钟会被系统对时 / 时区调整拨动，拨一下窗口就失效；单调时钟只增不减。
  function guardNow() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  }
  function selGuardArm(ms) {
    const until = guardNow() + ms;
    if (until > _selGuardUntil) _selGuardUntil = until;
  }
  function selGuardClear() { _selGuardUntil = 0; }
  function selGuardActive() {
    if (!_selGuardUntil) return false;
    if (guardNow() >= _selGuardUntil) { _selGuardUntil = 0; return false; }
    return true;
  }

  function renderView() {
    if (!towerEnabled && tab === "tower") tab = "base";
    // 正在拖动舱段/队列项时冻结重绘（1Hz 定时器会打断拖拽）。pointerup/cancel 必定清空这两个状态。
    if (baseDragState || techQueueDrag || (tab === "tech" && rtTreePointerId !== null) || hScrollDrag) return;
    const introStory = storyRuntime();
    if (introStory && introStory.hasActive(state)) { tab = "quest"; questSub = "story"; }
    // ★ 2026-12-24 工作台刷新挪到 rAF：原先在 renderView 开头直接调 Wb.refresh()，
    //   其 captureScroll() 读 scrollTop 会在主视图 DOM 刚变更时触发强制同步重排（实测占 refresh 95% 耗时），
    //   到新星系舰基 DOM 更复杂时表现为「打开工作台新窗口卡的很厉害」。
    //   rAF 里浏览器已完成正常布局，读 scrollTop 零额外重排；去重标志防止堆积。
    const Wb = window.NSK.UI && NSK.UI.Workbench;
    if (Wb && Wb.isOpen && Wb.isOpen() && !window.__wbRefreshRaf) {
      window.__wbRefreshRaf = requestAnimationFrame(function () {
        window.__wbRefreshRaf = 0;
        if (Wb.isOpen && Wb.isOpen()) Wb.refresh();
      });
    }
    // 焦点战场：只有正看着星系页、且该星系里有我们在打的仗，才走逐轮真仿真；
    // 其余一律闭式（成本与离线时长无关）。切页签时引擎会自动退回闭式，进度不丢。
    state.combatFocus = (tab === "system" && curSystem) ? curSystem : null;
    // 舱段弹窗独立刷新。关闭后下一次 renderView 会按最新状态补画舰基和维修坞。
    if (tab === "base" && basePanelOpen()) return;
    const fn = { starmap: viewStarMap, system: viewSystem, base: viewBase, fleet: viewFleet, tower: () => NSK.UI.Tower.html(state), warehouse: viewWarehouse, archaeology: viewArchaeology, members: viewMembers, factions: viewFactions, tech: viewTech, quest: viewQuest, report: viewReport, achievements: viewAchievements, leaderboard: viewLeaderboard }[tab];
    const html = fn ? fn() : "";
    // 内容无变化（如星图缓存命中、仅燃料数值变化）则不重设 innerHTML，
    // 避免 207 节点 SVG 每秒销毁重建导致的整图刷新 / 脉冲重播 / 视角闪烁。
    if (html === _lastViewHtml) {
      if (tab === "base") refreshRepairDock();
      if (boNodeId) refreshBattleObserve();
      return;
    }
    // ★ 2026-12-22 原生下拉保护：此刻整页重建会把 <select> 节点换掉 →
    //   安卓 Chrome 的原生弹层锚点消失 → 弹层当场关闭（「一闪而过」）。
    //   保护窗口内跳过本次重建（_lastViewHtml 不更新，窗口结束后下一次 tick 自动补画）。
    if (selGuardActive()) {
      if (boNodeId) refreshBattleObserve();
      if (tab === "base") refreshBaseLive();
      if (tab === "system") refreshSystemLive();
      return;
    }
    const rtScroll = tab === "tech" ? (function () {
      const box = document.getElementById("nsk-rt");
      return box ? { left: box.scrollLeft, top: box.scrollTop } : null;
    })() : null;
    const pageY = tab === "tech" ? (window.scrollY || window.pageYOffset || 0) : 0;
    _lastViewHtml = html;
    captureFolds();
    const groupScroll = tab === "achievements" ? $view.querySelector(".ach-groups")?.scrollLeft : 0;
    const mvPathsScroll = tab === "achievements" ? ($view.querySelector(".mv-paths")?.scrollLeft || 0) : 0;
    const mvDetail = tab === "achievements" ? (function () { const d = $view.querySelector(".mv-detail"); return d ? { top: d.scrollTop, left: d.scrollLeft } : null; })() : null;
    const innerScroll = captureInnerScroll();
    $view.innerHTML = html;
    attachPageHelp(tab);
    syncActionGuide();
    const FSVr = window.NSK && NSK.UI && NSK.UI.FactionShopView;
    if (FSVr && FSVr.afterRender) FSVr.afterRender();
    const LBVr = window.NSK && NSK.UI && NSK.UI.Leaderboard;
    if (LBVr && LBVr.afterRender) LBVr.afterRender();   // 排行页：异步拉取平台榜单（仅页面存在时生效）
    restoreInnerScroll(innerScroll);
    if (groupScroll) $view.querySelector(".ach-groups").scrollLeft = groupScroll;
    if (mvPathsScroll) { const mp = $view.querySelector(".mv-paths"); if (mp) mp.scrollLeft = mvPathsScroll; }
    if (mvDetail) { const md = $view.querySelector(".mv-detail"); if (md) { md.scrollTop = mvDetail.top; md.scrollLeft = mvDetail.left; } }
    restoreFolds();
    if (rtScroll) {
      const box = document.getElementById("nsk-rt");
      if (box) { box.scrollLeft = rtScroll.left; box.scrollTop = rtScroll.top; }
      if (pageY && (window.scrollY || window.pageYOffset || 0) !== pageY) window.scrollTo(0, pageY);
    }
    if (boNodeId) refreshBattleObserve();
    if (tab === "starmap") applyMapTransform();   // 重建后保持平移/缩放视角
    if (tab === "base") { refreshBaseLive(); refreshRepairDock(); }
    if (tab === "system") refreshSystemLive();    // 星系页秒级字段占位回填（重建后首帧）
  }

  // 弹窗也可能独立刷新，按当前可操作的控件更新提示。
  const guideMarks = new Set();
  function syncActionGuide() {
    const obj = state.tutorial?.track && activeTutorialObjective();
    const k = obj?.step?.key, next = new Set();
    function mark(selector, root = document) {
      const el = Array.from(root.querySelectorAll(selector)).find(n => !n.disabled && n.getClientRects().length);
      if (el) next.add(el);
      return !!el;
    }
    const act = prefix => '[data-act^="' + prefix + '"]';
    if (k && obj.tracked) {
      const dest = obj.step.target;
      if (tab === "system" && dest.kind === "body") {
        const node = Data.StarMap.nodeById(state.starMap,curSystem || state.base.nodeId);
        for (const body of node?.bodies || []) if (tutorialTargetForBody(obj,node.id,body)) {
          const id = node.id + ":" + body.id;
          mark('[data-act="body:' + id + '"]',$view);
          if (k !== "boosterFullSlots") mark(act("assignBody:"+id+":"));
        }
      }
      if (k === "boosterFullSlots") {
        if (!mark(act("booster:equip:")) && !mark(".booster-slot.empty "+act("booster:load:")) && dest.tab === "system") mark(act("raidOpen:"));
      }
      if (tab === "tech" && k === "research") mark(act("techStart:")) || mark(".rt-node--available") || mark(act("techTreeTab:"));
      if (tab === "system" && (k === "combatDispatch" || k === "combatDeathspace" || k === "combatWave")) {
        const ds = k === "combatDeathspace";
        if (k === "combatWave" && mark(act("battle:open:"))) { /* 已进入战斗 */ }
        else if (mark('[data-raidtab="'+(ds?"ds":"belt")+'"]:not(.on)')) { /* 切换模式 */ }
        else mark(ds ? "[data-dsenter]" : act("raidCommit:")) || mark(".raid-pick:not(.on)") || mark("button"+act("raidOpen:"));
      }
      if (tab === "warehouse" && k === "archSell") mark(act("tradeRecycleAll")) || mark(act("wh:trade"));
      if (tab === "members" && k === "industrialAura") mark(act("industrialAura:")) || mark(act("membersSub:roster"));
      if (tab === "members" && k === "diplomacyRecruit") mark(act("recruit_pick:"));
      if (tab === "factions") {
        if (k === "diplomacyMission" || k === "diplomacyFriendly") mark(act("deliver:")+","+act("attempt:")) || mark(act("factionView:missions"));
        if (k === "diplomacyBlueprint") mark(act("shopRwBuy:")+","+act("shopRwBuyBp:")+","+act("shopRwHullBuy:")) || mark(act("factionView:shop"));
      }
      if (tab === "fleet" && dest.tab === "fleet") {
        const ship = state.ships.find(s => s.id === dest.ship);
        const part = dest.part;
        if (k === "combatWeapon") {
          for (const button of $view.querySelectorAll('button[data-act^="fleetFit:"]:enabled')) next.add(button);
        } else if (ship) {
          mark('[data-act="'+(ship.memberId?"fleetFit:":"fleetPick:")+ship.id+'"]');
        } else mark(act("fleetPick:"));
        if ((k === "combatWeapon" || ship?.memberId) && part) {
          const option = [...document.querySelectorAll(".fo-opt:not(.is-fitted)")].find(el =>
            part.choices.includes(el.dataset.equip || state.equipInstances?.[el.dataset.fitUid]?.itemId));
          if (option) next.add(option);
          else mark(".slot-segment."+part.slot+".empty") || mark(".slot-segment."+part.slot);
        }
      }
    }
    for (const el of guideMarks) if (!next.has(el)) el.classList.remove("quest-action-guide");
    guideMarks.clear();
    for (const el of next) { el.classList.add("quest-action-guide"); guideMarks.add(el); }
  }

  function renderTabs() {
    // 「任务」标签红点：新手引导有解锁提醒，或剧情有未播完的一屏
    const S = storyRuntime();
    const storyActive = !!(S && S.hasActive(state));
    const Tm = Engine.Tutorial;
    const questActive = !!(Tm && Tm.hasBadge(state));
    const tutorialObjective = activeTutorialObjective();
    $tabs.innerHTML = TAB_GROUPS.map(group => {
      const groupTabs = TABS.filter(t => group.tabs.includes(t.id));
      const groupActive = groupTabs.some(t => t.id === tab);
      const items = groupTabs.map(t => {
        const pendingDot = (t.id === "report" && (state.pendingEvents || []).length) ? '<i class="tab-dot"></i>' : "";
        const dot = ((t.id === "quest" && (storyActive || questActive)) || pendingDot) ? '<i class="tab-dot"></i>' : "";
        const targetTab = !!(tutorialObjective && tutorialObjective.tracked && tutorialObjective.step.target
          && tab !== t.id && (tutorialObjective.step.target.tab || ({body:"system",starNode:"starmap",baseModule:"base"})[tutorialObjective.step.target.kind]) === t.id);
        return '<div class="tab' + (t.id === tab ? " on" : "") + (targetTab ? " quest-step-target" : "") + '" data-act="tab:' + t.id + '">' + t.name + dot + "</div>";
      }).join("");
      return '<div class="tab-group' + (groupActive ? " has-active" : "") + '"><div class="tab-group-label">' + group.name + '</div><div class="tab-group-items">' + items + "</div></div>";
    }).join("");
  }

  // ---------- 交互 ----------
  function onAction(act, e) {
    hideNodeMenu();   // 任何操作先收起星图节点浮层
    const introStory = storyRuntime();
    if (introStory && introStory.hasActive(state) && String(act).split(":")[0] !== "story") { toast("请先完成开场剧情"); return; }
    const FSVa = window.NSK && NSK.UI && NSK.UI.FactionShopView;
    if (FSVa && FSVa.handleAction && FSVa.handleAction(act)) return;
    // 排行（2026-12-22）：data-act="lb:..." 由 js/ui/leaderboard.js 处理（前缀独立，先于通用分发）
    if (!towerEnabled && (act === "tab:tower" || act?.startsWith("tower:"))) { toast("战域暂未开放"); return; }
    if (towerEnabled && NSK.UI.Tower.handleAction(act)) return;
    const LBVa = window.NSK && NSK.UI && NSK.UI.Leaderboard;
    if (LBVa && LBVa.handleAction && LBVa.handleAction(act)) return;
    const MVa = window.NSK && NSK.UI && NSK.UI.MasteryView;
    if (MVa && MVa.handleAction && MVa.handleAction(act, e)) return;
    // 第五轮专项委托：先于通用 settle / render，接取与领取要结算到点击时刻。
    const MGVA = window.NSK && NSK.UI && NSK.UI.MiningGuildContractView;
    if (MGVA && MGVA.handleAction && MGVA.handleAction(act, e)) return;
    // 第七轮战略合约：独立前缀 sgc，先于通用 settle / render。
    const SGVA = window.NSK && NSK.UI && NSK.UI.StrategicContractView;
    if (SGVA && SGVA.handleAction && SGVA.handleAction(act, e)) return;
    const [cmd, a, b] = act.split(":");
    // 星系视图缩放（2026-12-12）：只改 viewBox 就地重画，不整页重绘（不丢滚动、不闪）。
    if (cmd === "sysZoom") {
      if (a === "in") sysZoomTo(sysView.scale * 1.5, null, null);
      else if (a === "out") sysZoomTo(sysView.scale / 1.5, null, null);
      else if (a === "reset") { sysView.scale = 1; sysView.cx = 200; sysView.cy = 200; applySysTransform(); }
      return;
    }
    // 战斗观测弹窗（星系页右侧栏入口）
    if (cmd === "battle") {
      if (a === "open") openBattleObserve(b);
      else if (a === "close") closeBattleObserve();
      else if (a === "log") openBattleLog();
      else if (a === "logclose") closeBattleLog();
      return;
    }
    if (cmd === "factionView") {
      factionSubtab = (a === "missions" || a === "shop") ? a : "factions";
      renderView(); return;
    }
    if (cmd === "blueprintSource") {
      if (a === "shop") {
        const category = act.split(":")[3] || "equip";
        tab = "factions"; factionSubtab = "shop"; shopFaction = b || "federation";
        const FSVbp = window.NSK && NSK.UI && NSK.UI.FactionShopView;
        if (FSVbp && FSVbp.openFaction) FSVbp.openFaction(shopFaction, category);
      } else if (a === "archaeology") tab = "archaeology";
      renderTabs(); renderView(); return;
    }
    // ---- 委托终端（2026-12-05）：切换势力页 / 未开放席位直达科技详情 ----
    if (cmd === "missionFaction") { missionFaction = a; renderView(); return; }
    if (cmd === "questTech") {
      // 委托席位在「后勤」线，走现成的 tab/techOpen 状态，不自创新面板
      tab = "tech";
      techLineKey = "logistics";
      techDetailId = (a === "questslot_2") ? "questslot_2" : "questslot_1";
      renderTabs(); renderView(); return;
    }
    // ---- 任务页（2026-12-08）：二级切换 + 会话选择 / 追踪开关 / 前往目标 ----
    if (cmd === "questSub") { questSub = (a === "story" || a === "permit") ? a : "guide"; renderTabs(); renderView(); return; }
    if (cmd === "deepPermit" && Engine.DeepSpacePermit) {
      const P = Engine.DeepSpacePermit;
      if (a === "pay") {
        confirmBox({ kicker: "0.0 开拓许可", titleHtml: "缴纳许可审查费？",
          lines: ["将扣除 3,000,000 星币", "签发后开放 0.0 星域"], okText: "缴费并签发许可",
          onOk: function () {
            const r = P.payFee(state);
            toast(r.ok ? "0.0 开拓许可已签发" : (r.err || "缴费失败"));
            renderTabs(); renderView();
          } });
      } else {
        const r = a === "accept" ? P.accept(state) : a === "industry" ? P.deliverIndustry(state) : null;
        if (r) toast(r.ok ? (a === "accept" ? "已接取 0.0 开拓许可" : "许可物资已验收") : (r.err || "操作失败"));
        renderTabs(); renderView();
      }
      return;
    }
    if (cmd === "frontierPermit") {
      if (a === "accept" && Engine.FrontierPermit) {
        const r = Engine.FrontierPermit.accept(state);
        toast(r.ok ? (r.alreadyDone ? "拓荒许可已签发" : "已接取拓荒许可评估") : (r.err || "无法接取拓荒许可"));
        questSub = "permit";
        renderTabs(); renderView();
      } else if (a === "deliverBoosters" && Engine.FrontierPermit) {
        const r = Engine.FrontierPermit.deliverBoosters(state);
        toast(r.ok ? "采矿与采气增幅剂已验收" : (r.err || "增强剂验收失败"));
        renderTabs(); renderView();
      } else if (a === "payFee" && Engine.FrontierPermit) {
        const P = Engine.FrontierPermit;
        const v = P.view(state);
        if (v.credits < v.licenseFee) { toast("星币不足：需要 " + fmt(v.licenseFee)); return; }
        confirmBox({
          kicker: "FRONTIER CLEARANCE / FINAL FEE",
          titleHtml: "缴纳拓荒许可审查费？",
          lines: ["将扣除 500,000 星币", "完成后开放低安星域，0.0 仍保留后续门槛"],
          okText: "缴纳并签发许可",
          onOk: function () {
            const r = P.payFee(state);
            toast(r.ok ? "拓荒许可已签发 · 低安星域开放" : (r.err || "缴费失败"));
            renderTabs(); renderView();
          },
        });
      }
      return;
    }
    if (cmd === "quest") {
      const Tu = window.NSK && NSK.UI && NSK.UI.Tutorial;
      if (Tu && Tu.handle(state, a, b)) { renderTabs(); renderView(); }
      return;
    }
    // ---- 势力商店（2026-11-28）：切换势力页 / 购买蓝图 ----
    if (cmd === "shopFaction") { shopFaction = a || "federation"; const FSVf = window.NSK && NSK.UI && NSK.UI.FactionShopView; if (FSVf && FSVf.selectStore) FSVf.selectStore(shopFaction); renderView(); return; }
    if (cmd === "openShipyard") return openShipyard();
    if (cmd === "editDeck") { editingDeck = !editingDeck; baseStockPick = null; renderView(); return; }
    if (cmd === "baseHullView" || cmd === "hullPreview") editingDeck = false;
    if (cmd === "hullPreview" || cmd === "hullShop") {
      const h=Data.Ships.baseHullById(a); if(!h) return;
      pendingHullId=null; baseStockPick=null; baseFocus="core";
      Engine.Base.normalize(state);
      if(cmd==="hullShop"){shopFaction=h.factionId;factionSubtab="shop";tab="factions";const FSVh=window.NSK&&NSK.UI&&NSK.UI.FactionShopView;if(FSVh&&FSVh.openFaction)FSVh.openFaction(h.factionId,"hull");}
      else {baseViewHullId=a===state.base.hullId?null:a;tab="base";}
      window.NSK.UI.BaseInfo?.close();renderTabs();renderView();
      document.querySelector(cmd==="hullShop"?".hull-offer":".base-stage")?.scrollIntoView({block:"center"});return;
    }
    if (cmd === "shopBuy") {
      const FS = Engine.FactionShop;
      if (!FS) { toast("势力商店未加载"); return; }
      const r = FS.buy(state, a, b);
      if (!r.ok) { toast(r.err || "购买失败"); return; }
      const cur = FS.curMeta(r.currency);
      // 2026-12-15：28 型 2 级全是蓝图 —— 买断写 ownedBlueprints，播报指路总装船坞制造
      if (a === "modulebp") {
        const cr = (r.item.reqMat && r.item.reqMat.key === "credits") ? r.item.reqMat.qty : 0;
        toast("已解锁蓝图：" + r.item.name + "（-" + r.paid + " " + cur.name + (cr ? " / -" + fmt(cr) + " 星币" : "") + "）· 可到「总装船坞 → 舱段」制造");
      } else {
        toast("已解锁蓝图：" + r.item.name + "（-" + r.paid + " " + cur.name + "）");
      }
      renderView();
      return;
    }
    if (cmd === "workbench") { const Wb = window.NSK.UI && NSK.UI.Workbench; if (Wb && Wb.handle) Wb.handle(act); return; }
    if (cmd === "enhance_open") { const Wb = window.NSK.UI && NSK.UI.Workbench; if (Wb && Wb.openEnhance) { closeNpcDetail(); Wb.openEnhance(a); } else toast("工作台未加载（js/ui/workbench.js 缺失）"); return; }
    if (cmd === "tab") { closeNpcDetail(); closeWhDetail(); closeFleetPicker(); closeFleetFit(); closeFleetFx(); closeBattleObserve(); const Wb2 = window.NSK.UI && NSK.UI.Workbench; if (Wb2) Wb2.close(); const Bi2 = window.NSK.UI && NSK.UI.BaseInfo; if (Bi2) Bi2.close(); tab = a; if(towerEnabled && tab==="tower") NSK.UI.Tower.open(); renderTabs(); renderView(); return; }
    if (cmd === "membersSub") { membersSubtab = a === "rental" ? "rental" : "roster"; renderView(); return; }
    if (cmd === "rental") {
      const R = Engine.Rental;
      if (!R) return;
      if (a === "issue") {
        const out = R.issue(state, b, Date.now());
        if (!out.ok) { toast(out.err); return; }
        copyRentalCodeQuiet(out.code);
        if (Persistence) Persistence.save(state);
        rentalCodeBox({
          readonly: true,
          title: "角色码已生成",
          message: "请复制这段代码并发给借用方。角色码有效期为 24 小时。",
          value: out.code,
        });
      } else if (a === "borrow") {
        rentalCodeBox({
          title: "输入角色码",
          message: "粘贴出租方发来的完整角色码。",
          onSubmit: function (code) {
            const out = R.borrow(state, code, Date.now());
            toast(out.ok ? "借用成功，回执码已生成" : out.err);
            if (!out.ok) return;
            if (Persistence) Persistence.save(state); else Core.save(state);
            copyRentalCodeQuiet(out.receipt);
            renderView();
            rentalCodeBox({
              readonly: true,
              title: "回执码已生成",
              message: "请复制回执码并发回出租方，出租方领取奖励后本次回执失效。",
              value: out.receipt,
            });
          },
        });
      } else if (a === "redeem") {
        rentalCodeBox({
          title: "输入回执码领奖",
          message: "粘贴借用方发回的完整回执码。",
          submitText: "确认领奖",
          onSubmit: function (code) {
            const out = R.redeem(state, code, Date.now());
            if (out.ok && state.mastery && Engine.Mastery) Engine.Mastery.refresh(state);
            toast(out.ok ? (out.reward === "mastery" ? "获得 0.5 精通点" : "获得 10,000 星币") : out.err);
            if (out.ok) { if (Persistence) Persistence.save(state); else Core.save(state); renderView(); }
          },
        });
      }
      return;
    }
    if (cmd === "booster") {
      const parts = act.split(":");
      const sub = parts[1];
      if (sub === "load") {
        openBoosterPicker(parts[2]);
      } else if (sub === "equip") {
        const slot = parts[2], id = parts[3];
        const r = Engine.Booster.equip(state, slot, id);
        if (!r.ok) toast(r.holder ? ("同种已装在「" + boosterSlotLabel(r.holder) + "」，本组同款只能装一瓶") : (r.err || "装载失败"));
        else toast("已装载 " + Data.Resources.displayName(id, "增强剂"));
        closeBoosterPicker();
        // 槽块分散后要同时更新：舰基总览 / 舱段工作台 / 天体浮层 / 据点浮层
        refreshBoosterBlocks();
        renderView();
      } else if (sub === "unequip") {
        const r = Engine.Booster.unequip(state, parts[2]);
        if (!r.ok) toast(r.err || "卸下失败"); else toast("已卸下");
        refreshBoosterBlocks();
        renderView();
      } else if (sub === "cancel") {
        closeBoosterPicker();
      }
      return;
    }
    // ---- 舰队页（船只是独立资产，见 engine/fleet.js）----
    if (cmd === "fleetTab") { fleetFilter = a || "all"; renderView(); return; }
    if (cmd === "fleetPreview") {
      const preview = window.NSK && window.NSK.UI && window.NSK.UI.ShipPreview;
      if (preview) preview.open(); else toast("舰影样机模块未加载");
      return;
    }
    if (cmd === "fleetFx") { openFleetFx(a); return; }
    if (cmd === "fleetPick") { openFleetPicker(a); return; }
    if (cmd === "fleetRename") { openFleetRename(a); return; }
    if (cmd === "fleetScrap") return openShipScrap(a);
    if (cmd === "fleetAssign") {
      const r = Engine.Fleet.assign(state, a, b);
      if (!r.ok) { toast(r.err); return; }
      closeFleetPicker();
      toast(r.shipName + (r.swapped ? " 与 " + r.memberName + " 的现役舰对调完成" : " 已配属给 " + r.memberName));
      renderView();
      return;
    }
    if (cmd === "fleetUnassign") {
      const r = Engine.Fleet.unassign(state, a);
      if (!r.ok) { toast(r.err); return; }
      toast(r.shipName + " 已解除配属，" + r.memberName + " 转为待配船；装配已移交船体");
      renderView();
      return;
    }
    if (cmd === "story") {
      const S = storyRuntime();
      if (!S) return;
      if (a === "next") {
        const r = S.advance(state);
        if (!r.ok) { if (r.err === "need-choice") toast("这一句要先做选择"); return; }
        if (r.done) toast("章节结束");
      } else if (a === "choice") {
        const r = S.choose(state, parseInt(b, 10));
        if (!r.ok) { toast(r.err); return; }
        const g = storyEffText(r.effect);
        if (g) toast(g);
        else if (r.done) toast("章节结束");
      } else if (a === "skip") {
        const r = S.skipToChoice(state);
        if (!r.ok) toast(r.err);
      } else if (a === "start") {
        const r = S.start(state, b);
        if (!r.ok) { toast(r.err); return; }
      } else if (a === "reset") {
        S.resetProgress(state);
        toast("剧情进度已重置");
      }
      renderTabs(); renderView();   // 播放进度会影响页签红点，两个都要刷
      return;
    }
    if (cmd === "wh") {
      if (a === "toggle") whShowEmpty = !whShowEmpty;
      else { warehouseFilter = a; warehouseSub = ""; }
      renderView(); return;
    }
    if (cmd === "whsub") {
      warehouseSub = decodeURIComponent(act.slice(6));
      renderView(); return;
    }
    // 交易品一键回收（1 代 renderTradeTab 口径）：货柜具名战利品 + 考古文物一起清
    if (cmd === "tradeRecycleAll") {
      const Cg = Engine.Cargo, Ar = Engine.Archaeology;
      let count = 0, credits = 0, lp = 0;
      const lr = (Cg && Cg.sellLoot) ? Cg.sellLoot(state) : { count: 0, credits: 0, lp: 0 };
      count += lr.count || 0; credits += lr.credits || 0; lp += lr.lp || 0;
      const ar = (Ar && Ar.recycleAll) ? Ar.recycleAll(state, "all") : { count: 0, credits: 0, lp: 0 };
      count += ar.count || 0; credits += ar.credits || 0; lp += ar.lp || 0;
      if (!count) { toast("没有可回收的交易品"); return; }
      pushReport("仓库 · 交易品一键回收", [
        "共回收 " + count + " 件（货柜具名战利品 + 考古文物）。",
        "星币 +" + fmt(credits) + " ⛁，功勋 +" + fmt(lp) + " 🎖。",
      ]);
      toast("回收 " + count + " 件：+" + fmt(credits) + "⛁ / +" + fmt(lp) + "🎖");
      renderView(); return;
    }
    // 考古条目键自带冒号（art:xxx / probe:xxx / voucher:xxx），不能用 split()[1] 截断
    if (cmd === "whinfo") {
      const ref = act.slice(7);
      if (ref.indexOf("equipuid:") === 0) { openWhDetail({ equipUid: ref.slice(9) }); return; }
      openWhDetail(ref.indexOf("equip:") === 0 ? { equipId: ref.slice(6) } : ref);
      return;
    }
    if (cmd === "archRecycle") {
      const A = Engine.Archaeology;
      if (!A) { toast("考古引擎未加载"); return; }
      const r = A.recycleAll(state, "all");
      if (!r || !r.count) { toast("没有可回收的文物（校准基体保留）"); return; }
      closeWhDetail();
      pushReport("考古 · 一键回收文物", [
        "共回收 " + r.count + " 件文物：星币 +" + fmt(r.credits) + " ⛁，功勋 +" + fmt(r.lp || 0) + " 🎖。",
        "普通/独特文物折星币，功勋信标折功勋（均按凭证加成）；校准基体不回收。",
      ]);
      toast("一键回收 " + r.count + " 件 · " + fmt(r.credits) + "⛁ / " + fmt(r.lp || 0) + "🎖");
      renderView(); return;
    }
    if (cmd === "archSell") {
      const A = Engine.Archaeology;
      if (!A) { toast("考古引擎未加载"); return; }
      const art = Data.ArchaeologyContent && Data.ArchaeologyContent.artifactById(a);
      const r = A.recycleArtifact(state, a, 1);
      if (!r) { toast("背包里没有这件文物"); return; }
      toast("回收「" + (art ? art.name : a) + "」→ " + fmt(r.qty) + (r.kind === "lp" ? "🎖 功勋" : "⛁"));
      renderView(); return;
    }
    if (cmd === "npc") { openNpcDetail(a); return; }
    if (cmd === "fire") { pendingFireId = a; openNpcDetail(a); return; }
    if (cmd === "fire_confirm") {
      const r = Engine.State.fireMember(state, a);
      pendingFireId = null;
      if (r.ok) {
        closeNpcDetail();
        toast((r.member && r.member.rented ? "已提前结束借用 " : "已解雇 ") + (r.member && r.member.name || "该成员"));
        if (Persistence) Persistence.save(state); else Core.save(state);
        renderView();
      }
      else if (r.err === "not-found") toast("该成员已不在名册");
      return;
    }
    if (cmd === "fire_cancel") { pendingFireId = null; openNpcDetail(a); return; }
    if (cmd === "sys") { curSystem = a; tab = "system"; renderTabs(); renderView(); return; }
    if (cmd === "sysHome") { curSystem = state.base.nodeId; tab = "system"; renderTabs(); renderView(); return; }
    if (cmd === "actFit") {
      const id = String(a || "");
      if (id) {
        if (activityMiningBonusExpanded.has(id)) activityMiningBonusExpanded.delete(id);
        else activityMiningBonusExpanded.add(id);
        if ($actDrawer && $actDrawer.classList.contains("show") && activityTab === "members") renderActivityDrawer();
      }
      return;
    }
    if (cmd === "activityTab" && ["members","sites","output"].includes(a)) { activityTab=a; renderActivityDrawer(); return; }
    if (cmd === "activityUnit") { activityOutput.toggleUnit(); renderActivityDrawer(); return; }
    if (cmd === "activityPause") { activityOutput.togglePause(); renderActivityDrawer(); return; }
    if (cmd === "toggleActivity") { toggleActivityDrawer(); return; }
    if (cmd === "adbuff") {
      const W = (window.NSK && window.NSK.UI) ? window.NSK.UI.AdBuff : null;
      if (W && W.open) W.open();
      else toast("脑突触加速界面未加载");
      return;
    }
    if (cmd === "checkIn") return NSK.UI.CheckIn.open();
    if (cmd === "openSettings") { openSettings(); return; }
    if (cmd === "achGroup" || cmd === "achStatus") {
      if (cmd === "achGroup") achGroup = +a;
      else achStatus = +a;
      renderView(); return;
    }
    if (cmd === "nodeinfo") { openNodeMenu(a, e); return; }
    if (cmd === "body") { hideActivityDrawer(); showBody(a, b); return; }
    // 舱段库（2026-11-03）：点卡片选中 → 再点舱位落地（触屏等价于拖放）。
    // 必须排在 baseinfo 之前：否则「已选中」状态下点舱位会弹详情而不是装配。
    if (cmd === "stockPick") {
      baseStockPick = (baseStockPick === a) ? null : a;
      renderView();
      return;
    }
    // 2026-12-25（编号 35）：手机端舱段库「显示全部 / 收起」，纯 UI 临时状态。
    if (cmd === "stockExpand") { baseStockExpanded = !baseStockExpanded; renderView(); return; }
    // 舱段库「＋新建」（2026-12-12）：直达总装船坞的「舱段」页签。
    // 记得舱段库的选中态要先清，否则工作台里点回甲板会被当成「放置选中舱段」。
    if (cmd === "stockNew") {
      const Wb = window.NSK.UI && NSK.UI.Workbench;
      if (!Wb || !Wb.open) { toast("工作台未加载（js/ui/workbench.js 缺失）"); return; }
      const inst = (state.base.modules && state.base.modules.installed) || [];
      let slotId = null;
      for (let i = 0; i < inst.length; i++) {
        const m = Engine.Base.moduleAt(state, inst[i].slotId);
        if (m && m.type === "manufacture") { slotId = inst[i].slotId; break; }
      }
      // 只认已装配的总装船坞：舱段库里的（未装配）也开不出制造页。
      if (!slotId) { toast("还没有「总装船坞」舱段 · 先在甲板装一个，再回这里新建"); return; }
      baseStockPick = null;
      Wb.open(slotId, moduleDetailHtml);
      if (Wb.handle) Wb.handle("workbench:tab:module");
      return;
    }
    if (cmd === "baseinfo" && !isViewingOther() && baseStockPick && a && a !== "close" && a !== "core") {
      const mid = baseStockPick;
      baseStockPick = null;
      applyStockToSlot(mid, a);
      return;
    }
    if (cmd === "baseinfo") {
      if (a === "close") { const Bi = window.NSK.UI && NSK.UI.BaseInfo; if (Bi) Bi.close(); return; }
      baseFocus = a || "core";
      const Wb = window.NSK.UI && NSK.UI.Workbench;
      const Bi = window.NSK.UI && NSK.UI.BaseInfo;
      const ind = !isViewingOther() && Wb && Wb.slotIfIndustrial ? Wb.slotIfIndustrial(state, a) : null;
      renderView();
      // 工业舱段 → 工作台（顶部含明细）；其余 → 明细弹窗。右侧常驻面板已拆除。
      if (ind) Wb.open(a, moduleDetailHtml);
      else if (Bi) Bi.open(a, moduleDetailHtml);
      return;
    }
    // 驻舱（2026-11-01 技能体系）：派/撤/换演训技能。一舱一人由 Dispatch.assign 兜底校验；
    // 舰队泊位例外：按 duty 双岗位判重（2026-12-07）。
    if (cmd === "station") {
      const B = Engine.Base, D = Engine.Dispatch;
      if (a === "skill") { habitatSkill = b; renderView(); refreshOpenModuleModal(); return; }
      if (a === "clear") {
        const duty = act.split(":")[3];
        const w = duty ? B.stationedAt(state, b, duty) : B.stationedAt(state, b);
        if (w) { D.recall(state, w.id); toast("已撤下 " + w.name); }
        renderView(); refreshOpenModuleModal(); return;
      }
      if (a === "put") {
        const slotId = b, mid = act.split(":")[3], duty = act.split(":")[4];
        const slot = B.slotById(state, slotId);
        const opts = { slotId: slotId };
        if (duty) opts.duty = duty;
        if (slot && (Engine.Base.moduleAt(state, slot.id) || {}).type === "habitat") opts.trainSkill = habitatSkill;
        const r = D.assign(state, mid, "station", opts);
        toast(r.ok ? ("已驻舱" + (duty ? " · " + ((B.DOCK_DUTIES[duty] || {}).name || duty) : "")) : r.err);
        renderView(); refreshOpenModuleModal(); return;
      }
      if (a === "train") {
        const mm = state.members.find(x => x.id === b);
        const slot = B.stateSlots(state).find(s => (B.moduleAt(state, s.id) || {}).type === "habitat");
        if (!mm) return;
        if (!slot) { toast("本舰没有演训舱"); return; }
        // 默认练它最高的一项 —— 修掉旧版「演训恒练激光」的 bug
        const best = SKILL_KEYS.slice().sort((x, y) =>
          Engine.Settle.levelOf((mm.skills || {})[y] || 0) - Engine.Settle.levelOf((mm.skills || {})[x] || 0))[0];
        const r = D.assign(state, mm.id, "station", { slotId: slot.id, trainSkill: best });
        toast(r.ok ? ("已派往演训舱 · " + SKILL_CN[best]) : r.err);
        renderView(); return;
      }
      return;
    }
    // 成员页「驻物流岗」快捷入口 → 自动找舰队泊位并派到「星际物流」岗位。
    if (cmd === "dockput") {
      const B = Engine.Base, D = Engine.Dispatch;
      const duty = b || "logistics";
      const slotId = B.dockSlotIdOf ? B.dockSlotIdOf(state) : null;
      if (!slotId) { toast("未安装舰队泊位，无法派驻物流岗"); return; }
      const r = D.assign(state, a, "station", { slotId: slotId, duty: duty });
      toast(r.ok ? ("已派驻 · " + ((B.DOCK_DUTIES[duty] || {}).name || duty)) : r.err);
      renderView();
      return;
    }
    if (cmd === "closePop") { hidePop(); return; }
    if (cmd === "assignBody") {
      const [nodeId, bodyId, type] = [a, b, act.split(":")[3]];
      const mid = (document.getElementById("body-mem") || {}).value || "";
      let oreId = (document.getElementById("body-ore") || {}).value || "";
      // 「自动」在存在任务矿种时优先锁定任务矿种，与下拉文案一致（序号 8）
      if (!oreId) {
        const note = $("body-task-ore-note");
        const reqOre = note && note.dataset.requiredOre;
        if (reqOre) oreId = reqOre;
      }
      const focusEl = (e && e.target && e.target.closest) ? e.target.closest("[data-focus]") : null;
      const focus = (focusEl && focusEl.dataset.focus) || (document.getElementById("body-focus") || {}).value || "salvage";
      if (!mid) return;
      const result = Engine.Dispatch.assign(state, mid, type, { nodeId, bodyId, oreId: oreId || null, focus });
      if (!result.ok) {
        const hint = $("gather-hint");
        if (hint) hint.textContent = gatheringHullHint(state.members.find(m => m.id === mid), hint.dataset.job) || result.err;
        else toast(result.err);
        return;
      }
      hidePop();
    }
    if (cmd === "gate") {
      const dest = Data.StarMap.nodeById(state.starMap, a);
      if (!Engine.Settle.isGate(dest)) return toast("星门不可用");
      const region = state.starMap.regions.find(r => r.id === dest.region);
      const origin = Data.StarMap.nodeById(state.starMap, state.base.nodeId);
      const cost = Engine.Settle.GATE_FUEL;
      if (!Engine.Settle.isGate(origin)) return toast("请先抵达高安星门");
      if (state.base.fuel < cost) return toast("燃料不足");
      return confirmBox({
        kicker: "高安星门 / 母舰传送",
        title: origin.name + " → " + dest.name,
        lines: [
          "目的地 · " + region.name + " · " + dest.name,
          { html: '燃料消耗　<b class="warn">' + cost.toLocaleString("zh-CN") + '</b>' },
          "预计剩余　" + Math.floor(state.base.fuel - cost).toLocaleString("zh-CN") + " 燃料"
        ],
        okText: "确认传送",
        onOk() {
          if (state.base.nodeId !== origin.id) return toast("母舰位置已变化，请重新选择星门");
          const result = Engine.Settle.moveBase(state, a, true);
          if (!result.ok) return toast(result.err);
          curSystem = a;
          mapView._key = null;
          toast("已抵达「" + dest.name + "」 · 消耗 " + result.fuelCost + " 燃料");
          finishAction();
        }
      });
    }
    else if (cmd === "navStart") {
      if (state.base.nodeId !== b) return toast("母舰位置已变化，请重新选择目的地");
      const result = Engine.Settle.startRoute(state, a);
      if (!result.ok) return toast(result.err);
      toast("自动导航已启动");
    }
    else if (cmd === "navStop") {
      Engine.Settle.stopRoute(state);
      toast("已取消导航");
    }
    else if (cmd === "move") {
      const origin = state.base.nodeId;
      const result = Engine.Settle.moveBase(state, a);
      if (!result.ok) return toast(result.err);
      if (curSystem === origin) curSystem = state.base.nodeId;
      mapView._key = null;
    }
    // —— 据点派遣（取代旧的 squad* 命令）——
    else if (cmd === "raidOpen") openRaidDispatch(a);
    else if (cmd === "raidOut") { Engine.Dispatch.recall(state, a); renderView(); }
    else if (cmd === "raidRecall") {
      const r = Engine.Dispatch.recallGroup(state, a);
      toast(r.ok ? "已召回 " + r.recalled + " 人" : "此处无人");
      renderView();
    }
    // 索敌模式由索敌理论逐级解锁：tgt:<nodeId>:<modeId>
    else if (cmd === "tgt") {
      const r = Engine.Combat.setTargetMode(state, a, b);
      if (!r.ok) toast(r.reason === "locked" ? "先研究对应等级的索敌理论" : "无效的索敌模式");
      else state._dirty = true;
      renderView();
    }
    else if (cmd === "formationHelp") { showFormationHelp(a); return; }
    else if (cmd === "formation") {
      const r = Engine.Combat.setFormationMode(state, a, b);
      if (r.ok) refreshBattleObserve();
      if (!r.ok) toast(r.reason === "locked" ? "先研究该阵型科技" : "无效的阵型");
      else state._dirty = true;
      renderView();
    }
    else if (cmd === "ammoPref") {
      // 每船优先高级弹药开关（2026-11-28）：a = memberId
      const AS = window.NSK && window.NSK.Core ? window.NSK.Core.AmmoStacks : null;
      if (!AS || !a) { toast("弹药模块未加载"); return; }
      const cur = AS.prefOf(state, a);
      AS.setPref(state, a, !cur);
      toast(!cur ? "高级弹优先：本船 T2 弹伤害/命中 +10%" : "本船改为仅用 T1 弹药");
      renderView();
    }
    else if (cmd === "salvage") {
      if (a !== "toggle") return;
      const S = Engine.Salvage;
      if (!S) { toast("打捞模块未加载"); return; }
      const now = S.isActive(state);
      const r = S.setActive(state, !now);
      if (r.ok) {
        const cc = S.infoOf ? S.infoOf(state).componentChances : null;
        const chanceTxt = cc ? "（普通 " + (Math.round(cc.normal * 1000) / 10) + "% / 精英 "
          + (Math.round(cc.elite * 1000) / 10) + "% / BOSS " + (Math.round(cc.boss * 1000) / 10)
          + "% ×打捞臂，上限 50%）" : "";
        toast(!now
          ? "主动打捞已开启：每击杀耗同位素换舰船组件" + chanceTxt
          : "主动打捞已关闭：仅保留被动货柜加成");
      }
      renderView();
    }
    else if (cmd === "raidPick") {
      if (!raidSel) return;
      const candidate = state.members.find(m => m.id === a);
      if (!raidSelectable(candidate)) {
        raidSel.ids = raidSel.ids.filter(id => id !== a);
        refreshRaidDlg();
        return;
      }
      const cap = Engine.Combat.squadCapacity(state);
      const i = raidSel.ids.indexOf(a);
      if (i >= 0) raidSel.ids.splice(i, 1);
      else if (raidSel.ids.length >= cap) { toast("编制上限 " + cap + " 人，需先在科技页研究「战斗编制」"); return; }
      else raidSel.ids.push(a);
      refreshRaidDlg();
    }
    else if (cmd === "raidCommit") {
      if (!raidSel) return;
      const ids = raidSel.ids.slice();
      if (a !== raidSel.nodeId || !Data.Raids.raidAt(state.starMap, a)) {
        toast("据点已失效，原编队已保留");
        return;
      }
      const available = ids.filter(id => raidSelectable(state.members.find(m => m.id === id)));
      const cap = Engine.Dispatch.squadCapOf(state);
      if (!ids.length || available.length !== ids.length || new Set(ids).size !== ids.length || ids.length > cap) {
        raidSel.ids = [...new Set(available)].slice(0, cap);
        refreshRaidDlg();
        toast("编队已变化，请重新确认。原编队已保留。");
        return;
      }
      if (!ids.some(id => raidOffense(state.members.find(m => m.id === id)))) {
        showNoOffenseBox();
        return;
      }
      if (!checkRaidAmmo(ids)) return;
      // 重设编制：先撤掉本据点原有人员，再按名单派遣
      Engine.Dispatch.recallGroup(state, a);
      const r = Engine.Dispatch.assignGroup(state, ids, a);
      if (r.ok) {
        toast("已派遣 " + r.assigned + " 人");
        if (r.fail && r.fail.length) toast(r.fail[0].err);
        closeRaidDispatch();
        // ★ 2026-12-06：派遣成功后自动切到交战星系页。
        //   此前从星图浮层「派遣剿匪」进来时 curSystem 不变，星系页停在原星系，
        //   战斗观测面板按 node.id 判定「这里没人打仗」→ 完全不渲染；但结算照跑
        //   （星币涨、燃料减），玩家看不到任何战况。tab=system 同时让 renderView
        //   把 combatFocus 指向该节点，面板走逐轮真仿真而不是闭式。
        curSystem = a;
        tab = "system";
        renderTabs();
      } else toast(r.err || "派遣失败");
      renderView();
    }
    else if (cmd === "techTab") {
      // 切功能线（或循环 ∞）：关掉可能跨页残留的详情弹窗
      techLineKey = a || "combat";
      techDetailId = null;
      renderView();
    }
    else if (cmd === "techTreeTab") {
      const T = Data.Tech;
      if (techLineKey === "combat" && T && T.COMBAT_TREES && T.COMBAT_TREES.some(t => t.key === a)) {
        techTreeKey = a;
        techDetailId = null;
        renderView();
      }
    }
    else if (cmd === "techOpen") { techDetailId = a; renderView(); }
    else if (cmd === "techHourHelp") { openHourHelp(); return; }
    else if (cmd === "techClose") { techDetailId = null; renderView(); }
    else if (cmd === "techOpenCycle") { techDetailId = "cycle:" + a; renderView(); }
    else if (cmd === "techStart" || cmd === "techStartCycle") {
      const tid = cmd === "techStartCycle" ? "cycle:" + a : a;
      const r = Engine.Tech.start(state, tid, gameNow());
      if (!r.ok) toast(r.err || "无法开始研究");
      else {
        toast("开始研究「" + r.node.name + "」，" + fmtSpan((r.fullSec || 0) * (1 - (r.base || 0))) + "后完成" +
          (r.base > 0 ? "（承接已保留的 " + Math.round(r.base * 100) + "% 进度）" : ""));
        techDetailId = null;
      }
      renderView();
    }
    else if (cmd === "techHours" || cmd === "techHoursCycle") {
      const tid = cmd === "techHoursCycle" ? "cycle:" + a : a;
      const used = Engine.Tech.applyHours(state, gameNow(), Infinity, tid);
      toast(used ? "已投入科研工时 " + fmtSpan(used) : "当前没有可投入的工时");
      renderView();
    }
    else if (cmd === "techCancel" || cmd === "techCancelCycle") {
      const tid = cmd === "techCancelCycle" ? "cycle:" + a : a;
      const r = Engine.Tech.cancel(state, gameNow(), tid);
      if (!r.ok) toast(r.err || "没有可取消的研究");
      else toast("已取消「" + (r.node ? r.node.name : "科技研究") + "」：保留 " +
        Math.round(r.progress * 100) + "% 进度，星币不退");
      renderView();
    }
    // ── 研究队列（2026-12-05）────────────────────────────────────────────
    else if (cmd === "techQAdd" || cmd === "techQAddCycle") {
      const T = Engine.Tech;
      const tid = cmd === "techQAddCycle" ? "cycle:" + a : a;
      const targetLevel = (b && /^\d+$/.test(b)) ? parseInt(b, 10) : undefined;
      // 1 代详情区的「加入队列」走的是级联入队：前置链先排、目标最后排。
      const r = T.enqueueCascade(state, tid, targetLevel);
      if (!r.ok) toast(r.err || (r.queueFull ? "队列已满，后续未排入" : "无法加入队列"));
      else {
        if (!r.enqueued.length && !r.skipped.length && !r.queueFull) {
          toast("无需补排：这一级已完成或已在队列中");
        } else {
          let msg = "已加入队列（共 " + r.enqueued.length + " 项";
          if (r.skipped.length) msg += "，跳过 " + r.skipped.length + " 项已存在";
          if (r.queueFull) msg += "，队列已满未排后续";
          msg += "）";
          toast(msg);
        }
      }
      // 保留详情弹窗；队列投影等级已更新，按钮随即指向同一科技的下一级。
      renderView();
    }
    else if (cmd === "techQDel" || cmd === "techQTop" || cmd === "techQUp" ||
             cmd === "techQDown" || cmd === "techQBottom" || cmd === "techQStart") {
      const T = Engine.Tech;
      const idx = parseInt(a, 10);
      const view = T.queueView(state);
      const item = view[idx];
      if (!item) { toast("队列项已变化，请重试"); renderView(); return; }
      let r;
      if (cmd === "techQDel") r = T.dequeue(state, item.key);
      else if (cmd === "techQTop") r = T.moveQueueToTop(state, idx);
      else if (cmd === "techQBottom") r = T.moveQueueToBottom(state, idx);
      else if (cmd === "techQUp") r = T.moveQueue(state, idx, idx - 1);
      else if (cmd === "techQDown") r = T.moveQueue(state, idx, idx + 1);
      else {
        // 原子启动：前置/星币不满足时队列原位不动（1 代 startQueuedResearch）
        r = T.startQueued(state, item.key, gameNow());
        if (r.ok) toast("已开始研究「" + item.name + "」Lv." + item.targetLevel);
      }
      if (r && !r.ok) toast(r.err || "操作失败");
      renderView();
    }
    // ★ 2026-11-30 研究协议操作
    else if (cmd === "intshipStart") {
      const RP = Engine.ResearchProtocols;
      const view = document.querySelector("#view") || document.querySelector(".view") || document.body;
      const shipSel = view.querySelector(".rp-ship");
      const qtyIn = view.querySelector(".rp-qty");
      const shipId = shipSel ? shipSel.value : null;
      const qty = qtyIn ? parseInt(qtyIn.value, 10) : 1;
      if (!RP) { toast("协议模块未加载"); return; }
      const r = RP.startIntship(state, shipId, qty, gameNow());
      toast(r.ok ? "一体化造船作业已建立：自动补缺件→制造→总装" : (r.err || "无法建立作业"));
      renderView();
    }
    else if (cmd === "intshipCancel") {
      const RP = Engine.ResearchProtocols;
      if (RP) { RP.cancelIntship(state); toast("造船作业已取消（已造出的部件保留）"); }
      renderView();
    }
    else if (cmd === "autoenhRun") {
      const RP = Engine.ResearchProtocols;
      const view = document.querySelector("#view") || document.querySelector(".view") || document.body;
      const mSel = view.querySelector(".rp-member");
      const aIn = view.querySelector(".rp-attempts");
      const memberId = mSel ? mSel.value : null;
      const attempts = aIn ? parseInt(aIn.value, 10) : 0;
      if (!RP) { toast("协议模块未加载"); return; }
      const r = RP.runAutoEnhance(state, memberId, isFinite(attempts) ? attempts : 0, gameNow());
      toast(r.ok ? "已排入 " + r.attempts + " 次自动强化（走总装船坞队列）" : (r.err || "无法强化"));
      renderView();
    }
    else if (cmd === "upgrade") {
      const level = state.base.bodyLevel;
      const cost = Data.Ships.upgradeCost(level);
      if (!cost) return;
      const can = Engine.Base.coreUpgradeAffordable(state, cost);
      const num = n => Math.floor(n).toLocaleString("zh-CN");
      confirmBox({
        kicker: "母舰核心升级",
        title: "Lv." + (level + 1) + " → Lv." + (level + 2),
        lines: Object.entries(cost).map(([k, need]) => {
          const have = k === "fuel" ? fuelOf(state) : (state.res[k] || 0);
          return {html: '<div class="core-cost">' + resIcon(k) + '<span>' + esc(resName(k)) +
            '</span><b>' + num(have) + ' / ' + num(need) + '</b>' +
            (have < need ? '<span class="warn">还缺 ' + num(Math.ceil(need - have)) + '</span>' : '') + '</div>'};
        }),
        okDisabled: !can, okText: can ? "确认升级" : "资源不足",
        onOk: () => onAction("upgradeConfirm:" + level)
      });
      return;
    } else if (cmd === "upgradeConfirm") {
      if (String(state.base.bodyLevel) !== a) return toast("核心等级已变化，请重新查看");
      const r = Engine.Base.upgradeCore(state);
      if (!r.ok) return toast(r.err);
      if (r.ok) pushReport("母舰核心升级 · Lv." + r.plan.lv,
        ["核心升至 Lv." + r.plan.lv + "（" + r.plan.name + "）。",
         "核心基础电网预算 " + r.plan.energy + "，工业槽 精炼 " + r.plan.smelt + " / 制造 " + r.plan.manufacture + " / 发明 " + r.plan.invent + "。"]);
    } else if (cmd === "baseBlueprint") {
      const h=Data.Ships.baseHullById(a);
      if(!h || !confirm("花费 "+Engine.Base.hullPrice(state,h).credits.toLocaleString()+" 星币和 "+Engine.Base.hullPrice(state,h).lp.toLocaleString()+" 功勋购买"+h.name+"？购买后永久拥有，当前母舰不变。")) return;
      const r=Engine.Base.buyBlueprint(state,a);
      toast(r.ok?"已购买"+h.name:r.err);
    }
    else if (cmd === "baseHullView") { pendingHullId = null; baseStockPick=null; baseViewHullId = (a === state.base.hullId) ? null : a; baseFocus = "core"; const Bi = window.NSK.UI && NSK.UI.BaseInfo; if (Bi) Bi.close(); renderView(); }   // 纯视角：切换看哪条船，不卸载、不改基地状态
    else if (cmd === "baseHullPick") { pendingHullId = a; baseFocus = "core"; renderView(); const Bi = window.NSK.UI && NSK.UI.BaseInfo; if (Bi) Bi.open("core", moduleDetailHtml); }   // 预览船上点核心舱位 → 打开明细弹窗并请求转移确认
    else if (cmd === "baseHullConfirm") {
      const target = pendingHullId || baseViewHullId;
      if (!target || target === state.base.hullId) { pendingHullId = null; renderView(); }
      else {
        const ph = Data.Ships.baseHullById(target);
        const r = Engine.Base.switchHull(state, target);
        if (r.ok) { toast("已装载母舰核心 · " + (ph ? ph.name : target)); pendingHullId = null; baseViewHullId = null; baseFocus = "core"; const Bi = window.NSK.UI && NSK.UI.BaseInfo; if (Bi) Bi.close(); }
        else { toast(r.err || "装载失败"); }
        renderView();
      }
    }
    else if (cmd === "baseHullCancel") { pendingHullId = null; const Bi = window.NSK.UI && NSK.UI.BaseInfo; if (Bi) Bi.close(); renderView(); }
    else if (cmd === "moduleInstall") { Engine.Base.installModule(state, a, b); baseFocus = a; refreshOpenModuleModal(); }
    else if (cmd === "moduleRemove") {
      const rd = Engine.Base.uninstallModule(state, a);
      baseFocus = a;
      refreshOpenModuleModal();
      if (rd.ok && rd.freed) toast("已拆下 · 同步撤下 " + rd.freed + " 名驻舱成员（岗位已消失）");
    }
    // 2026-12-12：moduleEvo / moduleEvoBack 两个命令已删除（势力进化改为 2 级舱段制造件）。
    else if (cmd === "baseSlotReset") {
      const r = Engine.Base.resetSlotPos(state);
      if (r.ok) { baseFocus = "core"; toast("已恢复初始摆位"); }
    }
    // ---- 舰船装配（环带面板在 js/ui/fit-orbit.js，数据回写走引擎，不经命令分发）----
    else if (cmd === "droneBay") { openDroneBay(a); }
    else if (cmd === "fleetFit") { openFleetFit(a); }
    else if (cmd === "dispatch") {
      // 剿匪只能从具名据点发起（2026-11-01）：本星系有据点就开派遣面板，否则引导去星图
      if (b === "combat") {
        const here = state.base.nodeId;
        const raid = (Data.Raids && Data.Raids.raidAt) ? Data.Raids.raidAt(state.starMap, here) : null;
        if (raid) openRaidDispatch(here, a);
        // 文案口径（2026-12-04 修）：星图自 2026-11-01 起**不再画 ⚔ 角标**（207 个环会把图糊成噪点），
        //   旧文案却仍叫玩家「去星图上找标有 ⚔ 的据点」——指路指向一个已经不存在的图元。
        //   现在据点信息只在「点开星图节点后的弹窗」里（⚔ 名字 + 快捷作业行的「战斗」按钮），照实际路径写。
        else { toast("本星系没有海盗据点 —— 在星图上点开一个星系，再从弹窗快捷作业里点「战斗」"); tab = "starmap"; renderTabs(); renderView(); }
        return;
      }
      const result = Engine.Dispatch.assign(state, a, b, { nodeId: state.base.nodeId });
      if (!result.ok) {
        const hint = b === "mine" && gatheringHullHint(state.members.find(m => m.id === a), "采矿");
        toast(hint || result.err);
        return;
      }
    }
    else if (cmd === "industrialAura") {
      const member = state.members.find(x => x.id === a);
      const ship = member && Data.Ships.shipById(member.shipId);
      if (!member || !ship || !ship.industrialClass || ship.industrialClass.indexOf("command_") !== 0) {
        toast("只有工业指挥舰可以切换采集光环");
        return;
      }
      member.industrialAuraMode = member.industrialAuraMode === "gas" ? "mining" : "gas";
      state._dirty = true;
      toast("" + ship.name + "已切换为" + (member.industrialAuraMode === "gas" ? "采气" : "采矿") + "光环");
      renderView();
      return;
    }
    else if (cmd === "recall") {
      const mm = state.members.find(x => x.id === a);
      const nm = mm ? mm.name : "成员";
      const rr = Engine.Dispatch.recall(state, a);
      if (rr && rr.ok === false) toast(rr.err || "召回失败");
      else toast("已召回 " + nm);
      // 成员动态抽屉里的就地召回：立刻刷新抽屉，不等 1Hz 轮询
      if ($actDrawer && $actDrawer.classList.contains("show")) renderActivityDrawer();
      renderView();
      // 天体面板开着时原地刷新，避免显示过期的在岗名单
      if ($pop.classList.contains("show") && $pop.dataset.nodeId) showBody($pop.dataset.nodeId, $pop.dataset.bodyId);
    }
    else if (cmd === "site_deploy") {
      const S = Engine.Sites;
      const r = S ? S.deploy(state, a, b) : { ok: false, reason: "模块未加载" };
      if (r.ok) {
        const nd = Data.StarMap.nodeById(state.starMap, a);
        pushReport("行星设施 · 部署采集装置", ["已在「" + (nd ? nd.name : a) + "」行星部署采集装置 Lv1。", "装置持续把产物累积到行星缓冲；舰基在本星系可全额回收，不在则由舰队泊位「星际物流」岗远程提取。"]);
        toast("采集装置已部署");
      } else toast(r.reason || "部署失败");
      if ($pop.classList.contains("show") && $pop.dataset.nodeId) showBody($pop.dataset.nodeId, $pop.dataset.bodyId);
    }
    else if (cmd === "site_renew") {
      const S = Engine.Sites;
      const r = S ? S.renew(state, a) : { ok: false, reason: "模块未加载" };
      if (r.ok) {
        pushReport("行星设施 · 续期 24h", [
          "已支付维护费 " + r.cost + " ⛁，装置恢复生产。",
          "缓冲保留未清空；到期时间重置为此刻 +24h（1 代 maintenanceDuration）。",
        ]);
        toast("已续费 " + fmt(r.cost) + "⛁，装置恢复生产");
      } else toast(r.reason || "续费失败");
      if ($pop.classList.contains("show") && $pop.dataset.nodeId) showBody($pop.dataset.nodeId, $pop.dataset.bodyId);
      renderView();
    }
    else if (cmd === "cargoOpen") {
      doCargoOpen(a, b);
    }
    else if (cmd === "cargoSell") {
      const Cg = Engine.Cargo;
      if (!Cg || !Cg.sellLoot) { toast("货柜模块未加载"); return; }
      const rr = Cg.sellLoot(state);
      if (!rr.count) { toast("没有可兑换的战利品"); return; }
      pushReport("货柜 · 战利品兑换", [
        "共兑换 " + rr.count + " 件具名战利品。",
        "星币 +" + fmt(rr.credits) + " ⛁，功勋 +" + fmt(rr.lp || 0) + " 🎖。",
      ]);
      toast("兑换 " + rr.count + " 件：+" + fmt(rr.credits) + "⛁ / +" + fmt(rr.lp || 0) + "🎖");
      renderView();
    }
    else if (cmd === "site_upgrade") {
      const S = Engine.Sites;
      const r = S ? S.upgrade(state, b) : { ok: false, reason: "模块未加载" };
      if (r.ok) toast("采集装置已升级");
      else toast(r.reason || "升级失败");
      if ($pop.classList.contains("show") && $pop.dataset.nodeId) showBody($pop.dataset.nodeId, $pop.dataset.bodyId);
    }
    else if (cmd === "site_collect") {
      const S = Engine.Sites;
      const r = S ? S.collect(state, b) : { ok: false, reason: "模块未加载" };
      if (r.ok) {
        const nm = resName(r.resKey) || "产物";
        toast("回收 " + nm + " ×" + fmt(Math.floor(r.amount)));
        // 2026-12-22：手动回收此前只有 toast、日报无记录；补一条带产物名/数量的日报（与远程提取同口径）。
        const site = S.byBody ? S.byBody(state, b) : null;
        const body = (S.findBody && site) ? S.findBody(state, site.nodeId, b) : null;
        pushReport("行星回收 · " + ((body && body.name) || "行星"), [
          "入库 " + nm + " ×" + fmt(Math.floor(r.amount)) + "（舰基亲收 · 全额 100%）",
        ]);
      } else toast(r.reason || "回收失败");
      if ($pop.classList.contains("show") && $pop.dataset.nodeId) showBody($pop.dataset.nodeId, $pop.dataset.bodyId);
    }
    // 远程提取：先把算式摊开给玩家看，确认后才真的运（2026-12-07 用户定案）。
    else if (cmd === "site_remote") {
      const S = Engine.Sites, L = Engine.Logistics;
      const site = S ? S.byBody(state, b) : null;
      if (!site) { toast("无采集装置"); return; }
      const amount = site.buffer || 0;
      const hops = L ? L.hopsTo(state, site.nodeId) : 0;
      const pen = L ? L.hopPenaltyOf(state) : 0.2;
      const comp = L ? L.compensationOf(state) : 0;
      const eff = L ? L.jobEfficiency(state, site.nodeId) : 1;
      const gained = amount * eff;
      const body = Engine.Sites.findBody ? Engine.Sites.findBody(state, site.nodeId, b) : null;
      const nd = Data.StarMap.nodeById(state.starMap, site.nodeId);
      confirmBox({
        kicker: "REMOTE HAUL / 远程提取",
        title: "远程提取 · " + (body ? body.name : b),
        lines: [
          { html: "行星缓冲 " + fmt(Math.floor(amount)) + " · 产物 " + (S.resKeyOf(state, b) ? resIcon(S.resKeyOf(state, b)) + " " + esc(resName(S.resKeyOf(state, b))) : "—") },
          "距离 " + hops + " 跳（从 " + (nd ? nd.name : state.base.nodeId) + "）· 每跳 −" + Math.round(pen * 100) + "%",
          "物流补偿 +" + comp + "%（舰队泊位值班驾驶等级，瞬时生效）",
          { html: "实际到达 <b>" + fmt(Math.floor(gained)) + "</b> · 途中损耗 " + fmt(Math.floor(amount - gained)) },
          "远程提取按物流效率折算；舰基在该星系时手动回收为 100% 全额。",
        ],
        okText: "提取 " + fmt(Math.floor(gained)),
        onOk: function () {
          const r = S.remoteCollect(state, b);
          if (r.ok) {
            pushReport("远程提取 · " + ((body && body.name) || b), [
              "缓冲 " + fmt(Math.floor(r.amount)) + " × 效率 " + Math.round(r.eff * 100) + "%（" + r.hops + " 跳 / 补偿 +" + r.comp + "%）",
              "入库 " + (resName(r.resKey) || r.resKey) + " ×" + fmt(Math.floor(r.gained)) + "，途中损耗 " + fmt(Math.floor(r.lost)),
            ]);
            toast("远程提取 " + (resName(r.resKey) || "产物") + " ×" + fmt(Math.floor(r.gained)));
          } else toast(r.reason || "远程提取失败");
          if ($pop.classList.contains("show") && $pop.dataset.nodeId) showBody($pop.dataset.nodeId, $pop.dataset.bodyId);
        },
      });
      return;
    }
    else if (cmd === "site_demolish") {
      const S = Engine.Sites;
      const site = S ? S.byBody(state, b) : null;
      if (!site) { toast("无采集装置"); return; }
      const level = site.level || 1;
      const amount = Math.max(0, Math.floor(site.buffer || 0));
      const resKey = S.resKeyOf(state, b);
      const body = S.findBody ? S.findBody(state, site.nodeId, b) : null;
      confirmBox({
        danger: true,
        kicker: "DEMOLISH / 拆除采集装置",
        title: "永久拆除 Lv" + level + " 采集装置？",
        lines: [
          { html: esc(body ? body.name : b) + " · 产物 " + (resKey ? resIcon(resKey) + " " + esc(resName(resKey)) : "—") },
          "建设与升级投入（星币、合金）不会返还。",
          amount > 0
            ? "⚠ 尚未回收的 " + fmt(amount) + " " + (resName(resKey) || "产物") + "将一并销毁，不予返还。"
            : "当前缓冲为空，无产物损失。",
          "拆除后释放该行星槽位；日后重建需再次支付全额部署费用。",
        ],
        okText: "确认拆除",
        onOk: function () {
          const r = S.demolish(state, b);
          if (!r.ok) { toast(r.reason || "拆除失败"); return; }
          pushReport("行星采集装置 · 拆除", [
            "已拆除 " + ((body && body.name) || b) + " 的 Lv" + r.level + " 采集装置，槽位已释放。",
            "所有投入不返还；未回收缓冲 " + fmt(Math.floor(r.lost)) + " 已销毁。",
          ]);
          toast("采集装置已拆除 · 槽位已释放");
          renderView();
          if ($pop.classList.contains("show") && $pop.dataset.nodeId) showBody($pop.dataset.nodeId, $pop.dataset.bodyId);
        },
      });
      return;
    }
    else if (cmd === "wage_pay") {
      if (!Engine.Wage) return;
      const r = Engine.Wage.payNow(state, { now: gameNow() });
      if (r.ok) { toast("已补发欠薪 ◆" + fmt(r.paid) + " · 产出恢复"); renderView(); }
      else if (r.reason === "no-arrears") toast("当前没有待补发的欠薪");
      else toast("星币不足，无法补发欠薪（需 ◆" + fmt(r.due) + "）");
    }
    else if (cmd === "recruit_hub") { openRecruitHub(); }
    else if (cmd === "recruit_pick") {
      if (!Engine.Recruit) return;
      const r = Engine.Recruit.recruit(state, a);
      if (r.ok) {
        if (Engine.Tutorial) Engine.Tutorial.record(state, "diplomacyRecruit", 1);
        toast("已招募 " + r.member.name + " · " + (r.price.free
          ? "免费签约"
          : "支付 ◆" + fmt(r.price.credits) + (r.price.lp > 0 ? " + " + fmt(r.price.lp) + " 功勋" : "")) + " · 未配舰船");
        refreshRecruitHubBody();
      }
      else if (r.reason === "roster-full") toast("名册已满（" + rosterCap() + "）");
      else if (r.reason === "insufficient") {
        const lack = (r.lack && r.lack.lp) ? "功勋" : "星币";
        toast(lack + "不足：第 " + r.price.seq + " 位签约需 " + (r.price.lp > 0
          ? "◆" + fmt(r.price.credits) + " + " + fmt(r.price.lp) + " 功勋"
          : "◆" + fmt(r.price.credits)) + "，现有 ◆" + fmt((r.have && r.have.credits) || 0) + " / " + fmt((r.have && r.have.lp) || 0) + " 功勋");
      }
    }
    else if (cmd === "recruit_reroll") {
      if (!Engine.Recruit) return;
      const r = Engine.Recruit.reroll(state, Data, Date.now(), { pay: "credits" });
      if (r.ok) refreshRecruitHubBody();
      else if (r.reason === "insufficient") toast("星币不足：本次换批需 ◆" + fmt(r.cost) + "，现有 ◆" + fmt(r.have));
    }
    else if (cmd === "recruit_reroll_lp") {
      if (!Engine.Recruit) return;
      const r = Engine.Recruit.reroll(state, Data, Date.now(), { pay: "lp" });
      if (r.ok) refreshRecruitHubBody();
      else if (r.reason === "insufficient") toast("功勋不足：本次换批需 " + fmt(r.cost) + " 功勋，现有 " + fmt(r.have));
    }
    else if (cmd === "recruit_ad") {
      return watchRecruitAd();
    }
    else if (cmd === "deliver") Engine.Faction.deliverQuest(state, a, b);
    else if (cmd === "questRefresh") {
      // 每日 3 次按势力刷新（全局共享额度），只重掷未备齐物资的单；点按钮先弹确认框。
      const meta = Data.Factions.factionById(a);
      const facName = meta ? meta.name : a;
      const pv = Engine.Faction.rerollPreview ? Engine.Faction.rerollPreview(state, a, Date.now()) : null;
      if (!pv || !pv.ok) { toast((pv && pv.err) || "刷新失败"); return; }
      if (pv.remaining <= 0) { toast("今日刷新次数已用完（每日 3 次）"); return; }
      if (pv.rerollable <= 0) { toast("没有可刷新的委托（已备齐物资 / 已开打的单会保留）"); return; }
      // 文案只两行：作废 + 重新抽取；派系名按该派系自己的颜色显示。
      const nameTag = facNameTag(meta, a);
      const rl = ["该任务将作废", { html: "「" + nameTag + "」任务将重新抽取" }];
      confirmBox({
        kicker: "CONTRACT REROLL / 刷新委托",
        titleHtml: "刷新「" + nameTag + "」的委托？",
        lines: rl,
        okText: "确认刷新",
        onOk: function () {
          const r = Engine.Faction.rerollFaction(state, a, Date.now());
          toast(r.ok
            ? "已刷新「" + facName + "」" + r.rerolled + " 单 · 今日剩 " + r.remaining + " 次"
            : (r.err || "刷新失败"));
          renderView();
        },
      });
      return;
    }
    else if (cmd === "abandon") {
      // 放弃单张委托：先弹确认框，说明作废的进度与势力共享补单冷却，确认后才真的移除。
      const f = Engine.Faction.findFaction(state, a);
      const meta = Data.Factions.factionById(a);
      const facName = meta ? meta.name : a;
      const q = (f && Array.isArray(f.quests)) ? f.quests.find(x => x && x.id === b) : null;
      if (!q) { toast("任务不存在"); return; }
      if (q.mode === "kill" && Engine.Faction.killQuestReady(q)) { toast("该悬赏已完成，请先领取奖励"); return; }
      const nameTag = facNameTag(meta, a);
      const currentCd = Engine.Faction.cooldownText(Engine.Faction.missionCdMs(state));
      const lines = ["该任务将作废", { html: "「" + nameTag + "」所在势力将重置共享补单节拍，当前间隔 " + currentCd + "；该势力其它空位也会等待同一节拍" }];
      confirmBox({
        kicker: "CONTRACT ABANDON / 放弃委托",
        titleHtml: "放弃「" + nameTag + "」的委托？",
        lines: lines,
        okText: "确认放弃",
        danger: true,
        onOk: function () {
          const r = Engine.Faction.abandonQuest(state, a, b, gameNow());
          toast(r.ok
            ? "已放弃委托 · 该势力 " + Engine.Faction.cooldownText(r.cooldownMs) + " 后补下一单"
            : (r.err || "放弃失败"));
          renderView();
        },
      });
      return;
    }
    else if (cmd === "attempt") {
      // 派遣突发任务：优先用持久化的选中成员，DOM 选不到时兜底读 select
      const sel = document.querySelector('.mbr-sel[data-qid="' + b + '"]');
      let mid = sel ? sel.value : "";
      if (!mid) {
        const f = (state.factions || []).find(x => x.id === a);
        const q = f && (f.quests || []).find(x => x.id === b);
        mid = (q && q.selectedMemberId) || "";
      }
      const r = Engine.Faction.attemptMission(state, a, b, mid, gameNow());
      if (!r.ok) toast(r.err || "派遣失败");
      else if (!r.success) toast("派遣失败 · 委托已失效 · 该势力 " + Engine.Faction.cooldownText(r.cooldownMs) + " 后补单");
    }
    else if (cmd === "evopt") {
      // 待决事件选项：uid + 选项下标
      // 1D-D4/C1：唯一出口 settlePending —— 先摘卡+写凭据并落档，落档失败整笔回滚；
      // 重复点击 / 旧弹窗携带的 uid 已结算时直接静默返回，绝不发第二份奖励。
      const N = (typeof window !== "undefined" && window.NSK.Narrative) || null;
      if (!N || !N.settlePending) return;
      const idx = parseInt(b, 10);
      const saveNow = (st) => {
        try { return Persistence ? (Persistence.save(st) !== false) : (Core.save(st), true); }
        catch (e) { return false; }
      };
      const r = N.settlePending(state, a, idx, saveNow, null);
      if (!r.ok) {
        if (!r.duplicate) toast(r.err || "事件结算失败");
        return;
      }
      toast((r.success === false ? "失败 · " : r.success === true ? "成功 · " : "") + r.title);
    }

    finishAction();
  }

  function finishAction() {
    Engine.Achievements.sync(state);
    // 立即结算一次 + 刷新，避免等待下一 tick
    activityOutput.settle(state, Date.now());
    renderHUD(); renderView();
    if ($actDrawer.classList.contains("show")) renderActivityDrawer();   // 抽屉开着则同步刷新成员动态
    if (Persistence) Persistence.save(state); else Core.save(state);
  }

  // ---------- 舱段拖拽（2026-10-29 换位 / 2026-11-03 扩到舱段库）----------
  // 用 pointer 事件统一鼠标 / 触屏，不依赖 HTML5 DnD（移动端不支持）。
  // 关键点：
  //  1) 换的是「舱位坐标」，模块类型与舱位一一绑定 → 拖动会真实改变相邻增效与特化舱位位置。
  //  2) 6px 阈值区分「点击看详情/选中」与拖动，未越阈值时不动，原 data-act 流程照旧。
  //  3) 拖动中的卡片加 .dragging（pointer-events:none），让 elementFromPoint 穿透拿到下方目标卡。
  //  4) 唯一核心固定（舰体中轴锚点），不能拖也不能作为落点。
  //  2026-11-03 新增两种以舱段库为起点的语义：
  //  a) 库 → 同类型空舱位 = 装配   b) 库 → 同类型已占舱位 = 直接交换（原舱段退回库）
  //  以及 c) 已装 → 舱段库 = 拆下。
  const BASE_DRAG_THRESHOLD = 6;
  function baseSlotIdOf(el) {
    if (isViewingOther()) return "";
    const act = (el && el.getAttribute) ? el.getAttribute("data-act") || "" : "";
    return act.indexOf("baseinfo:") === 0 ? act.slice(9) : "";
  }
  function clearBaseDropMarks() {
    const nodes = document.querySelectorAll(".base-module.drop-target,.base-module.drop-deny,.mod-stock.drop-target");
    for (let i = 0; i < nodes.length; i++) nodes[i].classList.remove("drop-target", "drop-deny");
  }
  function markBaseDrop(el, deny) {
    if (!el) return;
    el.classList.add(deny ? "drop-deny" : "drop-target");
  }
  function onBaseDragDown(e) {
    if (tab !== "base") return;
    if (isViewingOther()) return;   // 预览船体是空壳，不允许拖拽装配
    if (e.button != null && e.button > 0) return;
    const stockEl = e.target && e.target.closest ? e.target.closest(".bs-item") : null;
    if (stockEl) {
      const mid = stockEl.getAttribute("data-module");
      if (!mid) return;
      baseDragState = { el: stockEl, kind: "stock", moduleId: mid, pid: e.pointerId, sx: e.clientX, sy: e.clientY, active: false, pointerType: e.pointerType };
      return;
    }
    if (!editingDeck) return;
    const el = e.target && e.target.closest ? e.target.closest(".base-module") : null;
    if (!el || !el.closest(".base-layout")) return;
    if (el.classList.contains("base-core")) return;   // 唯一核心固定
    const slotId = baseSlotIdOf(el);
    if (!slotId) return;
    baseDragState = { el: el, kind: "slot", slotId: slotId, pid: e.pointerId, sx: e.clientX, sy: e.clientY, active: false };
  }
  function onBaseDragMove(e) {
    const d = baseDragState;
    if (!d || e.pointerId !== d.pid) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.active) {
      if (Math.abs(dx) < BASE_DRAG_THRESHOLD && Math.abs(dy) < BASE_DRAG_THRESHOLD) return;
      // 2026-12-25（编号 35）：手机端舱段库手势分流，避免 6px 拖拽抢走横滑/纵滚 ——
      //   收起态（一排）触屏：横滑让给 .bs-list 滚动；只有向上拖（dy<-6 且纵向为主）启动装配拖拽；
      //   展开态（三列网格）触屏：上下滚看全部，装舱走点选保底（stockPick），不抢滚动；
      //   桌面鼠标两种态都可拖（展开态横向为主让给滚动条）。
      if (d.kind === "stock") {
        const isMobile = !!(window.matchMedia && window.matchMedia("(max-width: 760px)").matches);
        if (isMobile && d.pointerType === "touch") {
          if (baseStockExpanded || Math.abs(dx) >= Math.abs(dy) || dy > -BASE_DRAG_THRESHOLD) {
            baseDragState = null;
            return;
          }
        } else if (baseStockExpanded && Math.abs(dx) >= Math.abs(dy)) {
          baseDragState = null;
          return;
        }
      }
      d.active = true;
      d.el.classList.add("dragging");
      const layout = document.querySelector(".base-layout");
      if (layout) layout.classList.add("is-dragging");
    }
    d.el.style.setProperty("--dx", dx + "px");
    d.el.style.setProperty("--dy", dy + "px");
    clearBaseDropMarks();
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const slotEl = hit && hit.closest ? hit.closest(".base-module") : null;
    if (slotEl && !slotEl.classList.contains("base-core")) {
      if (d.kind === "stock") {
        // 折中：任意类型舱段均可落（空的=装配、已占=交换），不再按类型拒绝
        const sid = baseSlotIdOf(slotEl);
        markBaseDrop(slotEl, false);
      } else if (slotEl !== d.el) {
        markBaseDrop(slotEl, false);
      }
    } else if (d.kind === "slot" && hit && hit.closest && hit.closest("#mod-stock")) {
      const zone = document.getElementById("mod-stock");
      if (zone) zone.classList.add("drop-target");
    }
  }
  function onBaseDragEnd(e, cancelled) {
    const d = baseDragState;
    if (!d || (e && e.pointerId != null && e.pointerId !== d.pid)) return;
    baseDragState = null;
    if (!d.active) return;              // 未越阈值 = 普通点击，交给既有 click 委托
    baseDragEndedAt = Date.now();
    // 必须在移除 .dragging（pointer-events:none）**之前**取命中，否则拿到的是自己
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    d.el.classList.remove("dragging");
    d.el.style.removeProperty("--dx");
    d.el.style.removeProperty("--dy");
    const layout = document.querySelector(".base-layout.is-dragging");
    if (layout) layout.classList.remove("is-dragging");
    clearBaseDropMarks();
    if (cancelled) return;
    const slotEl = hit && hit.closest ? hit.closest(".base-module") : null;
    const toId = (slotEl && !slotEl.classList.contains("base-core")) ? baseSlotIdOf(slotEl) : "";
    if (d.kind === "stock") {
      if (!toId) return;                // 没落到舱位 = 取消（库卡片留在库里）
      baseStockPick = null;             // 拖放已完成意图，别让残留选中态影响下一次点击
      applyStockToSlot(d.moduleId, toId);
      return;
    }
    const inStock = hit && hit.closest && hit.closest("#mod-stock");
    if (inStock) {
      const r = Engine.Base.uninstallModule(state, d.slotId);
      if (!r.ok) { toast(r.err || "拆不下来"); renderView(); return; }
      baseFocus = d.slotId;
      const rd = (r.module && Data.Ships.moduleSpecOf(r.module)) || null;
      toast("已拆下「" + (rd ? rd.name : "舱段") + "」· 退回舱段库");
      if (Persistence) Persistence.save(state); else Core.save(state);
      renderView();
      return;
    }
    if (!toId || toId === d.slotId) return;
    const r = Engine.Base.swapSlots(state, d.slotId, toId);
    if (!r.ok) { if (r.err) toast(r.err); renderView(); return; }
    baseFocus = d.slotId;
    toast(r.swapped ? "已交换两格舱段 · 特化与组合按新摆位重算" : "已移动到空位 · 特化与组合按新摆位重算");
    if (Persistence) Persistence.save(state); else Core.save(state);   // 与装配/拆下对齐：换位后立即落档，不依赖 5s 自动存档
    renderView();
  }

  function bind() {
    installTechQueueDrag();   // 研究队列拖拽（一次性安装，事件委托，重绘不影响）
    // 科技树横向滚动条由浏览器处理；只在指针按住画布空白/滚动条时暂停 1Hz 整页刷新。
    // 节点本身不设闸门，仍可正常点开详情；pointerup/cancel 后下次刷新会恢复进度并保留 scrollLeft。
    document.addEventListener("pointerdown", function (e) {
      if (tab !== "tech" || !e.target.closest) return;
      const box = e.target.closest("#nsk-rt");
      if (box && !e.target.closest(".rt-node")) rtTreePointerId = e.pointerId;
    }, true);
    document.addEventListener("pointerup", function (e) {
      if (rtTreePointerId === e.pointerId) rtTreePointerId = null;
    }, true);
    document.addEventListener("pointercancel", function (e) {
      if (rtTreePointerId === e.pointerId) rtTreePointerId = null;
    }, true);
    window.addEventListener("blur", function () { rtTreePointerId = null; });

    // 天体详情里换派遣成员 → 重算考古成功率。
    // ⚠️ 必须挂在 $pop 上：#nsk-pop 是 body 直属节点、在 $view 之外，$view 的 change 委托收不到。
    $pop.addEventListener("change", function (e) {
      // ★ 2026-12-23 原生下拉保护：天体弹窗里选完成员/探针 → 立即解除保护窗。
      if (e.target && e.target.tagName === "SELECT") selGuardClear();
      if (e.target && e.target.id === "body-mem") {
        const hint = $("gather-hint");
        if (hint) hint.textContent = gatheringHullHint(state.members.find(m => m.id === e.target.value), hint.dataset.job);
        refreshBodyRates();
      }
      if (e.target && e.target.id === "body-ore") {
        const note = $("body-task-ore-note");
        if (note) {
          const requiredOre = note.dataset.requiredOre || "";
          const requiredName = note.dataset.requiredName || "任务矿种";
          const selectedName = e.target.value ? resName(e.target.value)
            : (requiredOre ? "自动（优先任务矿种 " + requiredName + "）"
              : "自动（系统推荐 " + (note.dataset.recommendedName || "高丰度矿种") + "）");
          const isTarget = e.target.value ? (e.target.value === requiredOre) : !!requiredOre;
          note.classList.toggle("is-caution", !isTarget);
          note.textContent = isTarget
            ? "任务目标已选中：" + requiredName + "。"
            : "当前选择“" + selectedName + "”，不会推进“采集 10 个" + requiredName + "”任务。可重新选中任务目标矿种。";
        }
      }
      if (e.target && e.target.id === "body-probe") {
        const A = (Engine.Archaeology && Engine.Archaeology.ensureArch) ? Engine.Archaeology.ensureArch(state) : null;
        if (A) {
          if (e.target.value) A.selectedProbe = e.target.value;
          else delete A.selectedProbe;              // 自动 = 引擎按扫描加成挑最强可用
          refreshBodyRates();
          if (Persistence) Persistence.save(state); else Core.save(state);
        }
        return;
      }
    });
    document.addEventListener("click", e => {
      // 拖动舱段后紧跟的 click：target 是「落到的那张卡」，会误开右侧详情，用时间窗吞掉。
      // 舱段库卡片拖完松手也会冒一个 click（不在 .base-layout 内），条件必须带上 #mod-stock，
      // 否则「拖到舱位装配」之后紧接着的 click 会再走一次 stockPick，把刚装好的舱段重新选中。
      if (Date.now() - baseDragEndedAt < 320 && e.target.closest && e.target.closest(".base-layout, #mod-stock")) return;
      // 轻点/拖拽收尾的误触：抑制窗口内、且不是点在菜单自身的点击，全部吞掉。
      // 关键：setPointerCapture 会把轻点后的 click 目标重定向到 $view 容器，若只判断
      // 「落在星图内」会漏掉——重定向的 click.target 是 $view（starmap-wrap 的父级），
      // 它不在 starmap-wrap 之内，反而会一路走到 hideNodeMenu() 把刚打开的菜单秒关。
      // 故改为「窗口内且目标不在菜单内则抑制」，菜单按钮（在 $nodePop 内）不受影响。
      if (Date.now() < suppressClickUntil && !$nodePop.contains(e.target)) return;
      const copperBadge = e.target.closest && e.target.closest('.ach-summary .ach-grade[data-tier="铜"]');
      if (tab === "achievements" && copperBadge) {
        const now = Date.now();
        if (!bronzeSecretTapCount || now - bronzeSecretTapLastAt > 1800 || now - bronzeSecretTapStartedAt > 7000) {
          bronzeSecretTapCount = 0;
          bronzeSecretTapStartedAt = now;
        }
        bronzeSecretTapCount++;
        bronzeSecretTapLastAt = now;
        if (bronzeSecretTapCount >= 5) {
          bronzeSecretTapCount = 0;
          bronzeSecretTapStartedAt = 0;
          bronzeSecretTapLastAt = 0;
          e.preventDefault();
          e.stopPropagation();
          showAdFreeRequestCode();
          return;
        }
      } else {
        bronzeSecretTapCount = 0;
        bronzeSecretTapStartedAt = 0;
        bronzeSecretTapLastAt = 0;
      }
      // ⓘ（方案 C）必须先于 [data-act] 判定：蓝图卡等容器自身带 data-act，
      // 嵌在里面的 ⓘ 若走 closest("[data-act]") 会命中父卡片，误触发选卡而不是弹浮层。
      const trait=e.target.closest(".trait-name");
      if(trait){showTraitDetail(trait);return;}
      // 人生志向按钮：先于 [data-act] 判定，避免误触成员卡档案 / 招募卡动作
      const goalBtn=e.target.closest(".goal-toggle");
      if(goalBtn){
        e.preventDefault();
        const ref=goalBtn.getAttribute("data-goal-open");
        const gpop=document.getElementById("goal-detail");
        if(isCompatPopoverOpen(gpop) && goalPopRef===ref) hideGoalDetail();
        else showGoalDetail(ref, goalBtn);
        return;
      }
      const info = e.target.closest(".hover-info-btn");
      if (info) { showPop(info); return; }
      // 掉落预览的物资链接（照 1 代 .drop-row[data-drop-id] → openItemDetailModal）：
      //   必须排在 [data-act] 之前 —— 预览在据点弹窗里，外层容器可能自带 data-act，
      //   走 closest("[data-act]") 会把「点物资」变成「点外层按钮」。
      const rdp = e.target.closest(".rdp-link[data-item]");
      if (rdp) { openWhDetail(rdp.getAttribute("data-item")); return; }
      const el = e.target.closest("[data-act]");
      if (el) { onAction(el.getAttribute("data-act"), e); return; }
      if (!$pop.contains(e.target)) hidePop();
      if (!$nodePop.contains(e.target)) hideNodeMenu();
      if ($actDrawer.classList.contains("show") && !$actDrawer.contains(e.target) && !e.target.closest('[data-act="toggleActivity"]')) hideActivityDrawer();
    });

    // 舱段拖拽换位（pointer 统一鼠标 / 触屏；HTML5 DnD 在移动端不可用）
    document.addEventListener("pointerdown", onBaseDragDown);
    document.addEventListener("pointermove", onBaseDragMove);
    document.addEventListener("pointerup", e => onBaseDragEnd(e, false));
    document.addEventListener("pointercancel", e => onBaseDragEnd(e, true));

    // 横向滚动容器的鼠标拖拽 + 滚轮横移（2026-12-16）：
    // .seg-tabs / 库存条 / 势力页签 / 商店分类等隐藏了原生滚动条，桌面端拖不动也滚不了。
    // 鼠标按下后位移 ≥6px 才进入拖拽并吞掉随后的 click（避免拖页签误切分类）；触屏走原生滑动。
    const HSCROLL_SEL = ".seg-tabs, .base-inventory-strip, .fac-mission-tabs, .sr-cats, .sr-stores, .base-hull-cards";
    document.addEventListener("pointerdown", e => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const box = e.target.closest && e.target.closest(HSCROLL_SEL);
      if (!box || box.scrollWidth <= box.clientWidth + 1) return;
      hScrollDrag = { el: box, id: e.pointerId, sx: e.clientX, sl: box.scrollLeft, moved: false };
    });
    window.addEventListener("pointermove", e => {
      const d = hScrollDrag;
      if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.sx;
      if (!d.moved) {
        if (Math.abs(dx) < 6) return;
        d.moved = true;
        d.el.classList.add("hscroll-dragging");
      }
      d.el.scrollLeft = d.sl - dx;
      e.preventDefault();
    });
    function endHScrollDrag(e) {
      const d = hScrollDrag;
      if (!d || (e && e.pointerId !== d.id)) return;
      hScrollDrag = null;
      d.el.classList.remove("hscroll-dragging");
      if (d.moved) hScrollSuppressAt = Date.now() + 250;
    }
    window.addEventListener("pointerup", endHScrollDrag);
    window.addEventListener("pointercancel", endHScrollDrag);
    document.addEventListener("click", e => {
      if (Date.now() < hScrollSuppressAt) { hScrollSuppressAt = 0; e.stopPropagation(); e.preventDefault(); }
    }, true);
    document.addEventListener("wheel", e => {
      if (e.ctrlKey) return;
      const box = e.target.closest && e.target.closest(HSCROLL_SEL);
      if (!box || box.scrollWidth <= box.clientWidth + 1) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      box.scrollLeft += e.deltaY;
    }, { passive: false });

    // 势力商店重做（2026-12-16）：跨势力搜索输入（重绘后由 afterRender 恢复焦点与光标）
    $view.addEventListener("input", e => {
      if (!e.target || e.target.id !== "sr-search-input") return;
      const FSVi = window.NSK && NSK.UI && NSK.UI.FactionShopView;
      if (FSVi && FSVi.setQuery) { FSVi.setQuery(e.target.value); renderView(); }
    });
    // 派遣任务选人 → 实时刷新预测成功率
    $view.addEventListener("change", e => {
      // ★ 2026-12-22 原生下拉保护：选择已生效 → 立即解除保护，让本次改动正常重绘。
      if (e.target && e.target.tagName === "SELECT") selGuardClear();
      const sysSel = e.target.closest(".sys-sel");
      if (sysSel) { curSystem = sysSel.value; renderView(); return; }
      // 研究协议总开关：不同协议沿用各自的存档位置，由统一面板集中管理。
      const rp = e.target.closest(".rp-toggle");
      if (rp) {
        const kind = rp.getAttribute("data-rp");
        const T = Engine.Tech;
        if (!T || T.levelOf(state, kind) < 1) { toast("需先研究对应协议科技"); renderView(); return; }
        if (kind === "autoconv") {
          const Arch = Engine.Archaeology;
          if (!Arch || !Arch.protocolUnlocked(state, kind)) { toast("需先研究文物自动兑换协议科技"); renderView(); return; }
          Arch.ensureArch(state).protocols[kind] = !!rp.checked;
          toast(rp.checked ? "文物自动兑换已开启" : "文物自动兑换已关闭");
        } else if (kind === "inv_dec_auto") {
          const Chips = Engine.Chips;
          if (!Chips || !Chips.isAutoUnlocked(state)) { toast("需先研究自动解码协议科技"); renderView(); return; }
          Chips.setAutoEnabled(state, rp.checked);
          toast(rp.checked ? "自动解码已开启" : "自动解码已关闭");
        } else {
          state.protocols = state.protocols || {};
          state.protocols[kind] = !!rp.checked;
          toast(rp.checked ? "协议已开启（离线期间同样生效）" : "协议已关闭");
        }
        renderView(); return;
      }
      // 行星维护协议的总面板内仍按每个装置单独保存开关。
      const st = e.target.closest(".rp-site-toggle");
      if (st) {
        const S = Engine.Sites;
        const bodyId = st.getAttribute("data-body");
        if (st.checked && S && S.autoRenewUnlocked && !S.autoRenewUnlocked(state)) {
          toast("需先研究科技「行星维护自动化」才能开启自动续费");
          renderView(); return;
        }
        const rr = S.setAutoRenew(state, bodyId, st.checked);
        if (!rr.ok) toast(rr.reason || "设置失败");
        else toast(st.checked ? "到期自动续费已开启" : "到期自动续费已关闭");
        renderView(); return;
      }
      const sr = e.target.closest(".rp-site-reserve");
      if (sr) {
        const rr = Engine.Sites.setAutoRenew(state, sr.getAttribute("data-body"), undefined, sr.value);
        if (!rr.ok) toast(rr.reason || "设置失败");
        renderView(); return;
      }
      const sel = e.target.closest(".mbr-sel");
      if (!sel) return;
      const qid = sel.getAttribute("data-qid");
      const fid = sel.getAttribute("data-fid");
      const f = state.factions.find(x => x.id === fid);
      const q = f && f.quests.find(x => x.id === qid);
      const m = state.members.find(x => x.id === sel.value);
      // 持久化选中的执行成员：否则 1Hz 整页重建会把 <select> 弹回第一项（玩家反馈「会自动跳转」）
      if (q && m) q.selectedMemberId = m.id;
      const pay=sel.closest(".fac-mission-card")?.querySelector(".fac-rewards");
      if(pay && q && m) pay.outerHTML=missionPay(f,q,m);
      const ch = document.getElementById("chance_" + qid);
      if (q && m && ch) ch.textContent = "成功率 " + Math.round(Engine.Faction.missionSuccessChance(m, q,state) * 100) + "%";
    });

    // ★ 2026-12-22 原生下拉保护（pointerdown / touchstart / focus）。
    //   1) 按到 <select>：武装 10s —— 覆盖整个原生弹层交互。
    //      ⚠️ 2026-12-23 修正：最初只有 1.6s，靠 focus 再续到 8s；但部分安卓 WebView 打开
    //      原生弹层时**不派发 focus**，窗口 1.6s 就到期 → 1Hz 重建把节点换掉 → 玩家看到
    //      「下拉过一秒自动消失」（势力页选派遣成员，二十多人要翻列表，1.6s 更不够）。
    //      选择生效（change）或点到别处会立即解除，不会真冻住 10s。
    //   2) select 获得焦点：再兜底延到 10s（与上面同档，取 max）。
    //   3) 按到别处：立即解除 —— 玩家已离开下拉交互，界面恢复实时刷新。
    const onSelGuardPointer = (e) => {
      const t = e.target;
      const sel = t && t.closest ? t.closest("select") : null;
      if (sel) { selGuardArm(10000); return; }
      if (_selGuardUntil) selGuardClear();
    };
    // ★ 2026-12-23：监听挂在 document 而非 $view —— $pop（天体详情）是 body 直属节点，
    //   挂在 $view 上时，弹窗内三个下拉（#body-mem / #body-ore / #body-probe）的指针事件
    //   根本不经过 $view，保护窗永远不会武装。document 捕获覆盖全页所有原生下拉。
    document.addEventListener("pointerdown", onSelGuardPointer, true);
    // 部分 ROM / 老 WebView 只派 touchstart，两个都挂（idempotent，取 max 不会叠加）。
    document.addEventListener("touchstart", onSelGuardPointer, true);
    document.addEventListener("focus", (e) => {
      const t = e.target;
      if (t && t.tagName === "SELECT") selGuardArm(10000);
    }, true);

    // 星图拖拽平移 + 滚轮/双指缩放（指针事件同时覆盖鼠标/触屏）
    const pointers = new Map();   // pointerId -> {x,y}
    let pinch = null;             // { startDist, startScale }
    $view.addEventListener("pointerdown", e => {
      const w = e.target.closest(".starmap-wrap");
      if (!w) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { $view.setPointerCapture(e.pointerId); } catch (_) { }
      if (pointers.size === 2) {
        const p = [...pointers.values()];
        pinch = { startDist: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, startScale: mapView.scale };
        mapDrag = null; // 进入双指缩放，取消单指拖拽
      } else if (pointers.size === 1) {
        mapDrag = { sx: e.clientX, sy: e.clientY, ox: mapView.x, oy: mapView.y };
      }
    });
    $view.addEventListener("pointermove", e => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2 && pinch) {
        const p = [...pointers.values()];
        const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        mapView.scale = Core.clamp(pinch.startScale * (d / pinch.startDist), MAP_SCALE_MIN, MAP_SCALE_MAX);
        applyMapTransform();
      } else if (mapDrag) {
        mapView.x = mapDrag.ox + (e.clientX - mapDrag.sx);
        mapView.y = mapDrag.oy + (e.clientY - mapDrag.sy);
        applyMapTransform();
      }
    });
    function endPointer(e) {
      if (!pointers.has(e.pointerId)) return;
      const wasDragging = mapDrag;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 0) {
        if (wasDragging) {
          const dx = e.clientX - wasDragging.sx, dy = e.clientY - wasDragging.sy;
          if (Math.abs(dx) > 10 || Math.abs(dy) > 10) suppressClickUntil = Date.now() + 350; // 真拖拽：抑制随后的误触 click
          else {
            // 轻点（位移 < 10px）= 点击节点。用真实命中测试绕过 pointer capture 把 click 目标重定向到容器的坑，
            // 否则在触屏/捕获下 click.target 会变成 $view，closest("[data-act]") 取不到节点，菜单打不开。
            const hit = document.elementFromPoint(e.clientX, e.clientY);
            const g = hit && hit.closest ? hit.closest('[data-act^="nodeinfo:"]') : null;
            if (g) {
              // 吞掉随后被重定向到 $view 的那个 click，避免它被文档委托当成「浮层外点击」而关掉刚打开的菜单。
              // 仅抑制星图内的点击，菜单按钮在星图外不受影响。
              suppressClickUntil = Date.now() + 350;
              onAction(g.getAttribute("data-act"), e);
            }
          }
        }
        mapDrag = null;
      } else if (pointers.size === 1) {
        // 双指松开一指后，剩一指转为拖拽基准，避免跳变
        const [pt] = [...pointers.values()];
        mapDrag = { sx: pt.x, sy: pt.y, ox: mapView.x, oy: mapView.y };
      }
    }
    $view.addEventListener("pointerup", endPointer);
    $view.addEventListener("pointercancel", endPointer);
    $view.addEventListener("wheel", e => {
      if (!e.target.closest(".starmap-wrap")) return;
      e.preventDefault();
      const f = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      mapView.scale = Core.clamp(mapView.scale * f, MAP_SCALE_MIN, MAP_SCALE_MAX);
      applyMapTransform();
      hideNodeTip();   // 缩放后节点位置变了，先收掉悬停框
    }, { passive: false });

    // 星系图缩放 / 平移（2026-12-12）：双指 pinch + 放大后单指拖动 + 桌面滚轮。
    // 与星图共用 suppressClickUntil：真拖过/缩过就吞掉紧跟的 click，避免误开天体详情。
    // ⚠️ touch-action（见 main.css .sys-svg）：
    //   1× 时是 pan-y（单指上下仍滚页面、双指交给 JS）；放大后加 .zoomed 变 none（进入地图模式）。
    const sysPointers = new Map();
    let sysPinch = null, sysPan = null;
    $view.addEventListener("pointerdown", e => {
      if (!(e.target.closest && e.target.closest(".system-wrap"))) return;
      if (e.target.closest(".sys-zoom")) return;          // 按钮自己处理，不进手势
      sysPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (sysPointers.size === 2) {
        const p = [...sysPointers.values()];
        const mx = (p[0].x + p[1].x) / 2, my = (p[0].y + p[1].y) / 2;
        sysPinch = { dist: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, scale: sysView.scale, mx: mx, my: my, moved: false };
        sysPan = null;
      } else if (sysPointers.size === 1) {
        sysPan = { lastX: e.clientX, lastY: e.clientY, moved: 0 };
      }
    });
    $view.addEventListener("pointermove", e => {
      if (!sysPointers.has(e.pointerId)) return;
      const prev = sysPointers.get(e.pointerId);
      sysPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (sysPointers.size === 2 && sysPinch) {
        const p = [...sysPointers.values()];
        const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        if (Math.abs(d - sysPinch.dist) > 4) sysPinch.moved = true;
        sysZoomTo(sysPinch.scale * (d / sysPinch.dist), sysPinch.mx, sysPinch.my);
      } else if (sysPan && sysView.scale > 1.001) {
        // 只在放大后平移：1× 时拖动无意义，还容易和页面滚动打架
        const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
        sysPan.moved += Math.abs(dx) + Math.abs(dy);
        sysPanBy(dx, dy);
      }
    });
    function sysEndPointer(e) {
      if (!sysPointers.has(e.pointerId)) return;
      sysPointers.delete(e.pointerId);
      if (sysPointers.size < 2) sysPinch = null;
      if (sysPointers.size === 0) {
        const dragged = (sysPan && sysPan.moved > 12);
        if (dragged) suppressClickUntil = Date.now() + 350;
        sysPan = null;
      }
    }
    $view.addEventListener("pointerup", sysEndPointer);
    $view.addEventListener("pointercancel", sysEndPointer);
    $view.addEventListener("wheel", e => {
      if (!e.target.closest || !e.target.closest(".system-wrap")) return;
      if (e.target.closest(".sys-zoom")) return;
      e.preventDefault();
      const f = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      sysZoomTo(sysView.scale * f, e.clientX, e.clientY);
    }, { passive: false });

    // 节点悬停信息：独立 HTML 浮层，跟着鼠标走，不占 SVG 坐标（避免压到邻近节点）。
    function hideNodeTip() {
      if (!$nodeTip) return;
      $nodeTip.classList.remove("show");
      _tipNodeId = null;
    }
    function showNodeTip(id, x, y) {
      if (!$nodeTip || !id || !_nodeTips[id]) { hideNodeTip(); return; }
      if (_tipNodeId !== id) {
        $nodeTip.innerHTML = _nodeTips[id];
        _tipNodeId = id;
      }
      $nodeTip.classList.add("show");
      const pad = 10, gap = 16;
      const w = $nodeTip.offsetWidth, h = $nodeTip.offsetHeight;
      let left = x + gap, top = y + gap;
      if (left + w > window.innerWidth - pad) left = x - w - gap;
      if (top + h > window.innerHeight - pad) top = y - h - gap;
      $nodeTip.style.left = Math.max(pad, left) + "px";
      $nodeTip.style.top = Math.max(pad, top) + "px";
    }
    $view.addEventListener("mousemove", e => {
      if (e.buttons) { hideNodeTip(); return; }   // 拖拽中不弹
      const g = e.target.closest ? e.target.closest('[data-act^="nodeinfo:"]') : null;
      if (!g) { hideNodeTip(); return; }
      showNodeTip(g.getAttribute("data-act").slice("nodeinfo:".length), e.clientX, e.clientY);
    });
    $view.addEventListener("mouseleave", hideNodeTip);
  }
  function showPop(el) {
    $pop.textContent = el.getAttribute("data-info");
    $pop.classList.remove("body-detail-pop", "pop-scrollable");
    const r = el.getBoundingClientRect();
    $pop.style.left = Math.min(window.innerWidth - 270, r.left) + "px";
    $pop.style.top = (r.top - $pop.offsetHeight - 8 < 0 ? r.bottom + 8 : r.top - $pop.offsetHeight - 8) + "px";
    $pop.classList.add("show");
  }
  function hidePop() {
    $pop.classList.remove("show", "body-detail-pop", "pop-scrollable");
    if (archPopTimer) { clearInterval(archPopTimer); archPopTimer = null; }
  }

  // 星图节点浮层：查看星系 + 跃迁（跃迁按可达性 / 燃料决定可用状态）
  function hideNodeMenu() {
    if ($nodePop) $nodePop.classList.remove("show");
    if ($nodeTip) $nodeTip.classList.remove("show");
  }
  function openNodeMenu(nodeId, e) {
    const map = state.starMap;
    const node = Data.StarMap.nodeById(map, nodeId);
    if (!$nodePop || !node) return;
    const discovered = !!node.discovered;
    const cur = state.base.nodeId;
    const isCur = nodeId === cur;
    const adj = Data.StarMap.adjacency(map);
    const edge = (adj[cur] || []).find(x => x.to === nodeId);
    const warpSave = (Engine.Repair && Engine.Repair.fuelSaveOf) ? Engine.Repair.fuelSaveOf(state) : 0;
    const warpMult2 = (Engine.Settle && Engine.Settle.WARP_FUEL_MULT) ? Engine.Settle.WARP_FUEL_MULT : 200;
    const warpTech2 = (Engine.Tech && Engine.Tech.fuelMult) ? Engine.Tech.fuelMult(state) : 1;
    const fuelCost = edge ? edge.fuelCost * warpMult2 * warpTech2 * (1 - warpSave) * (1-Data.Ships.hullBonus(state,"warp")) : null;
    const canWarp = !!edge && state.base.fuel >= fuelCost;
    const taskTarget = tutorialTargetForStarNode(activeTutorialObjective(), nodeId, !!edge, node.trialOpen === false);
    const showWarpGuide = !!(taskTarget && taskTarget.tracked);
    const region = (map.regions || []).find(r => r.id === node.region) || null;
    const secBand = node.raid?.band || Data.StarMap.SECLEVEL_TABLE[region?.secLevel]?.band;
    const slName = secBand ? Data.StarMap.bandSecLabel(secBand) : "";
    let html = '<div class="np-head"><b>' + (discovered ? esc(node.name) : "未探明星系") + "</b></div>";
    html += discovered
      ? '<div class="np-sub dim">' + (region ? esc(region.name) : "") + (slName ? " · " + slName : "") + (isCur ? " · 当前所在" : "") + "</div>"
      : '<div class="np-sub dim">' + (slName ? "安全等级 · " + esc(slName) + "<br>" : "") + '跃迁抵达后解锁星系名称与详情</div>';
    // 海盗据点：这是战斗节点，点开直接进派遣面板（名字在星图上标了，这里再确认一次）
    if (discovered && node.raid) {
      html += '<div class="np-sub"><span class="tag bad">⚔ ' + esc(node.raid.name) + "</span>" +
        '<span class="tag">赏金 ×' + node.raid.iskMult + "</span></div>";
    }
    if (Engine.Settle.isGate(node)) {
      const cost = Engine.Settle.GATE_FUEL;
      const short = state.base.fuel < cost;
      html += '<div class="np-sub"><b>高安星门 · ' + cost + ' 燃料</b>'
        + (!isCur ? " · 母舰抵达后可用" : short ? " · 燃料不足" : "") + '</div>';
      if (isCur) for (const dest of map.nodes.filter(Engine.Settle.isGate)) {
        if (dest.id === cur) continue;
        const target = map.regions.find(r => r.id === dest.region);
        html += '<button class="sm" style="width:100%;margin-bottom:5px" data-act="gate:' + dest.id + '"' + (short ? ' disabled' : '') + '>前往 ' + esc(target.name) + ' · ' + esc(dest.name) + '</button>';
      }
    }
    if (showWarpGuide) html += '<div class="quest-pop-hint" role="status">' + (canWarp
      ? '当前任务：点击下方发光的跃迁按钮。'
      : '当前任务：燃料不足，请先补充燃料，再回来跃迁。') + '</div>';
    // 天体快捷作业 + 清单（2026-12-05）：不用点进星系，直接跳对应天体详情浮窗。
    // 空间站不列（无派遣内容）；行星写种类+产物、已部署基地挂 ⌂ 标记。
    // bodies 由星图展开时的完整基线带来，与系统页同源，这里只读不补、不碰存档。
    const bodies = discovered ? (node.bodies || []).filter(b => b.kind !== "station") : [];
    const quickDefs = [
      { kind: "belt", label: "⛏ 采矿" },
      { kind: "gas", label: "☁ 采气" },
      { kind: "derelict", label: "⚒ 考古" },
    ];
    // 2026-12-12：战斗并入快捷作业行（原底部「派遣剿匪」全宽按钮退役），
    // 四个按钮同为 .sm、同尺寸，.np-quick 的 flex:1 自动均分。
    // 忌用 primary：四项并列时单项高亮会破坏尺寸观感一致。
    const quickHtml = quickDefs.map(q => {
      const t = bodies.find(b => b.kind === q.kind);
      return t ? '<button class="sm" data-act="body:' + nodeId + ':' + t.id + '">' + q.label + "</button>" : "";
    }).join("") + (discovered && node.raid
      ? '<button class="sm" data-act="raidOpen:' + nodeId + '">⚔ 战斗</button>'
      : "");
    if (quickHtml) {
      html += '<div class="np-sec">快捷作业</div>'
        + '<div class="np-quick">' + quickHtml + "</div>";
    }
    if (bodies.length) {
      const S = Engine.Sites;
      html += '<div class="np-sec">本星系天体 · 点开详情</div><div class="np-bodies">';
      for (const b of bodies) {
        let sub = kindCN(b.kind), subIcon = "";
        if (b.kind === "planet") {
          sub = planetTypeName(b.planetType) + "型";
          const pk = planetProductKey(b.planetType);
          const prod = planetProductName(b.planetType);
          if (prod) { sub += " · " + prod; subIcon = pk ? resIcon(pk) : ""; }
          if (planetAbTxt(b.abundance)) sub += " · 丰度 " + planetAbTxt(b.abundance);
        }
        const hasBase = !!(S && b.kind === "planet" && S.byBody && S.byBody(state, b.id));
        html += '<div class="np-body click" data-act="body:' + nodeId + ':' + b.id + '">'
          + '<span class="np-btag">' + subIcon + (subIcon ? " " : "") + esc(sub) + "</span>"
          + '<span class="np-bname">' + esc(b.name) + "</span>"
          + (hasBase ? '<span class="np-bbase" title="这颗行星已部署采集装置">⌂</span>' : "")
          + "</div>";
      }
      html += "</div>";
    }
    // 手机上没有 hover：点开节点浮窗时给出与星图悬停标签等价的在岗信息。
    const nodeWorkersHere = discovered ? nodeWorkers(node) : [];
    if (nodeWorkersHere.length) {
      html += '<div class="np-sec">在岗成员</div><div class="np-workers">'
        + nodeWorkersHere.map(m => '<span class="np-worker ' + m.assignment.type + '">'
          + workIcon(m.assignment.type) + esc(m.name) + "</span>").join("")
        + "</div>";
    }
    html += '<div class="np-acts">';
    if (discovered) html += '<button class="sm" data-act="sys:' + nodeId + '">查看星系</button>';
    if (!discovered) {
      if (!edge) html += '<button class="sm" disabled>非直达 · 不可探索</button>';
      else if (!canWarp) html += '<button class="sm" disabled>跃迁探索 ⛽' + fuelCost.toFixed(1) + '（燃料不足）</button>';
      else html += '<button class="sm primary' + (showWarpGuide ? " quest-step-target" : "") + '" data-act="move:' + nodeId + '">跃迁探索 ⛽' + fuelCost.toFixed(1) + "</button>";
    } else if (isCur) {
      html += '<button class="sm" disabled>跃迁（当前所在）</button>';
    } else if (!edge) {
      const route = Engine.Settle.planRoute(state, nodeId);
      if (!route) html += '<div class="dim">暂无可通行航线，请先探索沿途星系或解锁星域。</div>';
      else {
        const names = route.steps.map(step => (step.gate ? " ⇢ 星门 ⇢ " : " → ") + esc(Data.StarMap.nodeById(map, step.to).name));
        html += '<div class="np-sub">' + esc(Data.StarMap.nodeById(map, cur).name) + names.join("") + '</div>'
          + '<div>' + route.steps.length + ' 跳 · ' + route.steps.length * Engine.Settle.HOP_MS / 1000 + ' 秒 · 预计燃料 ' + route.fuel.toFixed(1) + '</div>'
          + (state.base.fuel < route.fuel ? '<div class="warn">燃料不足，途中可能停航</div>' : '')
          + '<button class="sm primary" data-act="navStart:' + nodeId + ':' + cur + '">' + (state.base.navigation ? "改为导航至" : "自动导航至") + esc(node.name) + '</button>';
      }
    } else if (!canWarp) {
      html += '<button class="sm" disabled>跃迁 ⛽' + fuelCost.toFixed(1) + '（燃料不足）</button>';
    } else {
      html += '<button class="sm primary' + (showWarpGuide ? " quest-step-target" : "") + '" data-act="move:' + nodeId + '">跃迁 ⛽' + fuelCost.toFixed(1) + "</button>";
    }
    if (edge) html += '<div class="dim">基础航程油耗 ⛽' + (edge.fuelCost * warpMult2).toFixed(0)
      + '（星图距离 ' + edge.fuelCost + ' × ' + warpMult2 + (warpTech2 !== 1 ? ' × 科技' + warpTech2.toFixed(2) : '') + '）'
      + (warpSave > 0 ? ' · 维修整备减免 −' + (warpSave * 100).toFixed(1) + '%' : '') + '</div>';
    html += "</div>";
    $nodePop.innerHTML = html;
    $nodePop.classList.add("show");
    if ($nodeTip) $nodeTip.classList.remove("show");
    // 定位：菜单必须「永不覆盖点击点」。否则 pointerup 的合成 click 会落到菜单里的
    // body: 天体按钮上，把节点菜单误变成天体详情（灰之域有 6 个天体、菜单最高，
    // 旧的视口底部钳制会把它拉回点击点，是唯一复现的星系）。
    // 做法：按点击点上/下方的可用空间收缩菜单高度（CSS 已有 overflow-y:auto），
    // 上方优先；这样合成 click 只会落到星图上，被原有抑制窗口吞掉，而用户主动
    // 点菜单按钮时不受窗口影响，照常生效。
    const pw = $nodePop.offsetWidth;
    const gap = 14, pad = 8;
    const cy = e ? e.clientY : window.innerHeight / 2;
    const spaceUp = cy - gap - pad;
    const spaceDown = window.innerHeight - cy - gap - pad;
    const placeUp = spaceUp >= spaceDown || spaceUp >= 200;
    const avail = Math.max(120, placeUp ? spaceUp : spaceDown);
    $nodePop.style.maxHeight = avail + "px";
    const ph = $nodePop.offsetHeight;   // 收缩后重读，保证 top 计算用真实高度
    let left = e ? e.clientX : window.innerWidth / 2;
    left = Math.min(Math.max(pad, left), window.innerWidth - pw - pad);
    const top = placeUp ? (cy - gap - ph) : (cy + gap);
    $nodePop.style.left = left + "px";
    $nodePop.style.top = Math.max(pad, top) + "px";
  }

  // ---------- 设置 / 存档面板 ----------
  let settingsPollTimer = null;
  function $(id) { return document.getElementById(id); }
  function relTime(ts) {
    const d = Date.now() - ts;
    if (d < 60000) return "刚刚";
    if (d < 3600000) return Math.floor(d / 60000) + " 分钟前";
    if (d < 86400000) return Math.floor(d / 3600000) + " 小时前";
    return Math.floor(d / 86400000) + " 天前";
  }
  function hintSettings(msg) { const el = $("nsk-settings-hint"); if (el) el.textContent = msg; }

  async function redeemAdFreeForm(form) {
    const input = $("nsk-adfree-code");
    const button = $("nsk-adfree-redeem");
    const AdFree = Engine.AdFree;
    const installId = Persistence && Persistence.deviceId;
    if (!input || !button || button.disabled || !state) return;
    const code = input.value.trim();
    if (!code) { hintSettings("请输入礼包码。"); input.focus(); return; }
    if (code.toUpperCase() === "DSF50000") {
      const st = state;
      if (st.giftClaims?.galeWelcome) return hintSettings("当前存档已领取疾风级礼包。");
      if (Persistence?.tempReadOnly || Persistence?.switching || Persistence?.deleting)
        return hintSettings("当前无法保存，请恢复正常存档后再领取。");
      const ship = Engine.Fleet.newShip(st, "gale", null);
      button.disabled = true;
      button.textContent = "领取中…";
      st.giftClaims ||= {};
      st.giftClaims.galeWelcome = true;
      st.res.credits += 50000;
      st.ships.push(ship);
      let saved = false;
      try { saved = Persistence ? Persistence.save(st) : Core.save(st); } catch (_) {}
      if (!saved) {
        st.ships.pop();
        st.res.credits -= 50000;
        delete st.giftClaims.galeWelcome;
      }
      button.disabled = false;
      button.textContent = "兑换";
      if (!saved) return hintSettings("存档写入失败，礼包未领取，请稍后重试。");
      input.value = "";
      renderHUD();
      renderView();
      const message = "获得 50,000 星币和疾风级驱逐舰 ×1，请到「舰队 → 库存」配属驾驶员。";
      toast(message);
      hintSettings(message);
      try {
        if (Core.Storage?.flush && !await Core.Storage.flush(Core.SAVE_KEY) && state === st)
          hintSettings("礼包已到账，但本地保存未完成，请立即手动保存。");
      } catch (_) { hintSettings("礼包已到账，请手动保存存档。"); }
      return;
    }
    if (!AdFree) return hintSettings("礼包码无效，请检查后重试。");
    if (Persistence?.tempReadOnly || Persistence?.switching || Persistence?.deleting)
      return hintSettings("当前无法保存，请恢复正常存档后再兑换。");
    const previous = state.adFreeLicense || "";
    button.disabled = true;
    button.textContent = "验证中…";
    let result;
    try { result = await AdFree.redeem(state, code, installId); }
    catch (_) { result = { ok: false, reason: "error" }; }
    if (!result.ok) {
      const message = result.reason === "corps" ? "这串兑换码不适用于当前存档。"
        : result.reason === "already-corps" ? "奖励已生效，无需重复兑换。"
        : result.reason === "already-permanent" ? "永久权益已生效，无需再兑换月卡。"
        : result.reason === "existing-later" ? "当前月卡的到期时间更晚，本次兑换码没有替换现有权益。"
        : result.reason === "device" ? "这串兑换码不属于当前安装。"
        : result.reason === "expired" ? "这张月卡兑换码已过期，请联系开发者重新签发。"
        : result.reason === "signature" ? "兑换码校验失败，请检查是否完整复制。"
          : result.reason === "crypto-unavailable" ? "当前运行环境暂不支持授权码验证。"
            : "兑换码格式无效，请检查后重试。";
      $("nsk-settings-summary").innerHTML = settingsSummary();
      hintSettings(message);
      toast(message);
      return;
    }
    let saved = false;
    try { saved = Persistence ? Persistence.save(state) : Core.save(state); } catch (_) {}
    if (saved && Core.Storage && Core.Storage.flush) {
      try { saved = await Core.Storage.flush(Core.SAVE_KEY); } catch (_) { saved = false; }
    }
    if (!saved) {
      state.adFreeLicense = previous;
      await AdFree.restore(state, installId);
      $("nsk-settings-summary").innerHTML = settingsSummary();
      hintSettings("兑换验证成功，但本机保存失败，请检查存储空间后重试。");
      return;
    }
    $("nsk-settings-summary").innerHTML = settingsSummary();
    const successMessage = result.tier === "monthly"
      ? "月卡兑换成功，30 天权益已生效：免广告、考古与战斗稀有掉落率 ×2、团员技能经验 ×2。"
      : "永久权益已生效：免广告、考古与战斗稀有掉落率 ×2、团员技能经验 ×2。";
    hintSettings(successMessage);
    toast(result.tier === "monthly" ? "月卡兑换成功" : "永久权益兑换成功");
    refreshRecruitHubBody();
  }

  function bindSettings() {
    const sc = $("nsk-settings-close"); if (sc) sc.addEventListener("click", closeSettings);
    $("nsk-code-area").addEventListener("input", function () {
      $("nsk-import-code").disabled = $("nsk-copy-code").disabled = !this.value.trim();
    });
    $("nsk-settings-summary").addEventListener("click", async function (e) {
      const toggle = e.target.closest("[data-audio-toggle]");
      if (toggle) {
        const Audio = (NSK.Core && NSK.Core.Audio) || null;
        if (!Audio || !Audio.getSettings || !Audio.setSettings) return;
        const key = toggle.getAttribute("data-audio-toggle");
        const current = Audio.getSettings();
        if (key === "bgm") Audio.setSettings({ bgmEnabled: !current.bgmEnabled });
        else if (key === "sfx") Audio.setSettings({ sfxEnabled: !current.sfxEnabled });
        this.innerHTML = settingsSummary();
        hintSettings("音频设置已保存。");
        return;
      }
      if (e.target.closest("#nsk-save-scan")) return showSaveScan();
      if (!e.target.closest("#nsk-save-now")) return;
      let ok = false;
      try { ok = Persistence ? Persistence.save(state) : Core.save(state); } catch (_) {}
      if(ok) ok=await Core.Storage.flush(Core.SAVE_KEY);
      if (ok) lastManualSaveAt = Date.now();
      this.innerHTML = settingsSummary();
      hintSettings(ok ? "已保存到本地" : "本地保存失败，请导出存档备份。");
    });
    $("nsk-settings-summary").addEventListener("submit", function (e) {
      const form = e.target.closest("#nsk-adfree-form");
      if (!form) return;
      e.preventDefault();
      redeemAdFreeForm(form);
    });
    $("nsk-settings-summary").addEventListener("input", function (e) {
      const input = e.target.closest("[data-audio-volume]");
      const Audio = (NSK.Core && NSK.Core.Audio) || null;
      if (!input || !Audio || !Audio.setSettings) return;
      const key = input.getAttribute("data-audio-volume");
      const value = Number(input.value) || 0;
      if (key === "bgm") Audio.setSettings({ bgmVolume: value }, false);
      else if (key === "sfx") Audio.setSettings({ sfxVolume: value }, false);
      const output = this.querySelector('[data-audio-value="' + key + '"]');
      if (output) output.textContent = value + "%";
    });
    $("nsk-settings-summary").addEventListener("change", async function (e) {
      if (e.target.id === "nsk-shop-confirm") {
        if (savingShopConfirm) return;
        const next = e.target.value === "1";
        const storage = Core.Storage;
        savingShopConfirm = e.target.disabled = true;
        try {
          if (!storage.setItem(SHOP_CONFIRM_KEY, next ? "1" : "0") ||
              (storage.flush && !await storage.flush(SHOP_CONFIRM_KEY))) throw Error();
          shopConfirm = next;
        } catch (_) {
          try { storage.setItem(SHOP_CONFIRM_KEY, shopConfirm ? "1" : "0"); } catch (_) {}
          toast("购买确认设置保存失败，已恢复原设置");
        } finally {
          savingShopConfirm = false;
          const field = $("nsk-shop-confirm");
          if (field) { field.disabled = false; field.value = shopConfirm ? "1" : "0"; }
        }
        return;
      }
      const displaySelect = e.target.closest("#nsk-display-scale");
      if (displaySelect) {
        const S = Core && Core.Storage;
        const previous = currentDisplayScale();
        const next = Number(displaySelect.value);
        if (!S || !S.setItem || !S.setItem(DISPLAY_SCALE_KEY, String(next))) {
          displaySelect.value = String(previous);
          hintSettings("界面比例保存失败。");
          return;
        }
        let saved = true;
        if (S.flush) {
          try { saved = await S.flush(DISPLAY_SCALE_KEY); } catch (_) { saved = false; }
        }
        if (!saved) {
          S.setItem(DISPLAY_SCALE_KEY, String(previous));
          if (S.flush) { try { await S.flush(DISPLAY_SCALE_KEY); } catch (_) {} }
          displaySelect.value = String(previous);
          hintSettings("界面比例保存失败，已恢复原设置。");
          return;
        }
        applyDisplayScale(next);
        hintSettings("界面比例已保存。");
        return;
      }
      if (!e.target.closest("[data-audio-volume]")) return;
      const Audio = (NSK.Core && NSK.Core.Audio) || null;
      if (Audio && Audio.saveSettings) Audio.saveSettings();
      hintSettings("音频设置已保存。");
    });
    const exp = $("nsk-export-code"); if (exp) exp.addEventListener("click", doExportCode);
    const copy = $("nsk-copy-code"); if (copy) copy.addEventListener("click", doCopyCode);
    const imp = $("nsk-import-code"); if (imp) imp.addEventListener("click", doImportCode);
    const expf = $("nsk-export-file"); if (expf) expf.addEventListener("click", doExportFile);
    const impf = $("nsk-import-file"); if (impf) impf.addEventListener("change", doImportFile);
    const del = $("nsk-delete-save"); if (del) del.addEventListener("click", doDeleteSave);
  }

  // 设置面板「关于」：版本号 + 更新日志（数据见 js/data/changelog.js，与 1 代同口径：数据驱动、最新在前）
  function renderSettingsAbout() {
    const el = $("nsk-settings-about"); if (!el) return;
    const CL = (window.NSK && NSK.Data && NSK.Data.Changelog) || null;
    if (!CL) { el.innerHTML = ""; return; }
    let h = '<div class="nsk-about-row"><span>当前版本</span><span class="nsk-ver">Ver' + esc(CL.VERSION || "") + "</span></div>"
      + '<div class="nsk-log-title">更新日志</div>';
    (CL.LOG || []).forEach(function (entry) {
      if (!entry) return;
      h += '<div class="nsk-log-entry"><div class="nsk-log-date">' + esc(entry.date || "") + "</div>"
        + '<ul class="nsk-log-list">'
        + (entry.items || []).map(function (it) { return "<li>" + esc(it) + "</li>"; }).join("")
        + "</ul></div>";
    });
    el.innerHTML = h;
  }

  function openSettings() {
    $("nsk-settings-summary").innerHTML = settingsSummary();
    renderSettingsAbout();
    refreshCloudStatus();
    hintSettings("");
    const ov = $("nsk-settings"); if (ov) ov.classList.add("show");
    if (settingsPollTimer) clearInterval(settingsPollTimer);
    settingsPollTimer = setInterval(refreshCloudStatus, 2000);
  }
  function closeSettings() {
    const ov = $("nsk-settings"); if (ov) ov.classList.remove("show");
    if (settingsPollTimer) { clearInterval(settingsPollTimer); settingsPollTimer = null; }
  }
  function refreshCloudStatus() {
    const el = $("nsk-cloud-status"); if (!el || !Persistence) return;
    const s = Persistence.getCloudStatus();
    let txt, cls = "";
    if (!s.available) { txt = "云存档：不可用（本地模式）"; cls = "warn"; }
    else if (s.busy) { txt = "云存档：同步中…"; cls = "busy"; }
    else if (s.state === "error") { txt = "云存档：同步出错（本地档安全）"; cls = "err"; }
    else if (s.lastSuccessfulSyncAt) { txt = "云存档：已连接 · 上次同步 " + relTime(s.lastSuccessfulSyncAt); cls = "ok"; }
    else { txt = "云存档：已连接 · 等待首次同步"; cls = "ok"; }
    el.textContent = txt;
    el.className = "nsk-cloud-status " + cls;
  }

  function doExportCode() {
    if (!Persistence) return;
    try {
      const code = Persistence.exportCode(false);
      const area = $("nsk-code-area"); if (area) area.value = code;
      const copy = $("nsk-copy-code"); if (copy) copy.disabled = false;
      const imp = $("nsk-import-code"); if (imp) imp.disabled = false;
      hintSettings("已生成存档码（NSK1.），可复制发送到其他设备或好友。");
    } catch (e) { hintSettings("生成失败：" + (e && e.message ? e.message : e)); }
  }
  function doCopyCode() {
    const area = $("nsk-code-area"); if (!area) return;
    const text = area.value;
    if (!text) { hintSettings("请先生成存档码。"); return; }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { hintSettings("已复制到剪贴板。"); }, function () { fallbackCopy(text); });
      } else fallbackCopy(text);
    } catch (e) { fallbackCopy(text); }
  }
  function fallbackCopy(text) {
    const area = $("nsk-code-area");
    if (!area) return;
    area.removeAttribute("readonly"); area.select();
    try { document.execCommand("copy"); hintSettings("已复制（兼容模式）。"); } catch (e) { hintSettings("复制失败，请手动选择文本复制。"); }
    area.setAttribute("readonly", "");
  }
  function doImportCode() {
    const area = $("nsk-code-area"); if (!area) return;
    const text = area.value.trim();
    if (!text) { hintSettings("请先粘贴存档码。"); return; }
    applyImported(text, "存档码");
  }
  function doExportFile() {
    if (!Persistence) return;
    try {
      const text = Persistence.exportFileText();
      const blob = new Blob([text], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      a.href = url; a.download = "nsk-save-" + ts + ".json";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      hintSettings("已导出存档文件（含校验信封）。");
    } catch (e) { hintSettings("导出失败：" + (e && e.message ? e.message : e)); }
  }
  function doImportFile(e) {
    const file = e && e.target && e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () { applyImported(String(reader.result || ""), "存档文件"); };
    reader.onerror = function () { hintSettings("读取文件失败。"); };
    reader.readAsText(file);
    if (e.target) e.target.value = ""; // 允许重复选择同一文件
  }
  async function applyImported(text, label) {
    if (!Persistence) return;
    try {
      const st = Persistence.importFromText(text);
      if (!st || typeof st !== "object") throw new Error("解析结果为空");
      Persistence.switching=true;
      try { if(!await Persistence._commitLocal(st)) throw Error("本机写入失败"); } finally { Persistence.switching=false; }
      state = st;
      lastManualSaveAt = 0;
      if (Engine.AdFree) await Engine.AdFree.restore(state, Persistence.deviceId);
      Engine.Achievements.sync(state);
      curSystem = st.base.nodeId;
      Persistence.state=state;
      renderTabs(); renderHUD(); renderView();
      if ($actDrawer.classList.contains("show")) renderActivityDrawer();
      $("nsk-settings-summary").innerHTML = settingsSummary();
      hintSettings(label + "导入成功，已应用到当前存档。");
      toast(label + "导入成功");
    } catch (e) { hintSettings("导入失败：" + (e && e.message ? e.message : e)); toast("导入失败：" + (e && e.message ? e.message : e)); }
  }
  function doDeleteSave() {
    const retryCloud = Persistence && !Persistence.state;
    if (!confirm(retryCloud
      ? "本机存档已删除，正在重试删除云端存档。继续吗？"
      : "确定删除本机存档吗？此操作不可恢复（云端存档也会一并删除）。")) return;
    hintSettings("正在删除…");
    Promise.resolve(Persistence ? Persistence.deleteSave() : Core.wipe()).then(function () {
      hintSettings("已删除，正在重启…");
      setTimeout(function () { location.reload(); }, 400);
    }).catch(function (e) {
      const msg = e && e.message ? e.message : "删除失败，请重试";
      hintSettings(msg);
      toast(msg);
    });
  }

  // 启动存档冲突（本地 vs 云端）弹窗
  async function showSaveScan() {
    const d=document.createElement("dialog");
    d.className="save-picker";
    d.innerHTML='<header><h2>存档诊断</h2></header><section><p>只读检查，不会修改存档。请将结果截图发给开发者。</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.6 monospace;user-select:text">正在检查本机文件、缓存和备份…</pre><div class="save-menu"><button type="button">关闭</button></div></section>';
    document.body.append(d);
    d.onclose=()=>d.remove();
    d.querySelector("button").onclick=()=>{d.close?.();d.remove();};
    if(d.showModal)d.showModal();else d.setAttribute("open","");
    const out=d.querySelector("pre");
    try { out.textContent=await Persistence.diagnose(); }
    catch(e){out.textContent="DSF-D4 诊断服务异常，请截图反馈。";}
  }
  function selectSave(result) {
    const conflict=result.needsChoice;
    const panel=document.createElement("dialog");
    panel.className="save-picker";
    panel.setAttribute("aria-labelledby","save-title");
    panel.innerHTML=`
      <header><svg width="32" height="36" viewBox="0 0 32 36" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M16 2 30 8v10Q29 28 16 34 3 28 2 18V8Z"/><path d="m9 17 5 5 9-10"/></svg>
      <h2 id="save-title" tabindex="-1" autofocus>${conflict?"选择存档":"存档保护"}</h2></header>
      <section><p></p><div class="save-list"></div>
      <div class="save-status" role="alert"></div>
      <div class="save-controls"></div></section>`;
    const list=panel.querySelector(".save-list"),controls=panel.querySelector(".save-controls"),status=panel.querySelector(".save-status");
    panel.querySelector("p").textContent=conflict?"本机与云端进度不同。请选择要继续的存档，后续同步以所选进度为准。":result.reason+"。自动保存和上传已暂停。";
    // ★ 2026-12-23：展示底层写入的具体错误，方便后续定位是容量/超时/回读不一致
    (function () {
      const err=Core.Storage && Core.Storage.status && Core.Storage.status().lastError;
      const detail=err?String(err.errMsg||err.message||err).replace(/NSK2\..*/g,"…").slice(0,160):"";
      if(!detail)return;
      const d=document.createElement("div");
      d.className="dim";
      d.style.cssText="margin:6px 0 0;font-size:11px;line-height:1.5;word-break:break-all;color:#e9b57f";
      d.textContent="技术详情："+Core.Storage.backend()+" · "+detail;
      panel.querySelector("p").after(d);
    })();
    let resolve, busy=false;
    const done=new Promise(r=>resolve=r);
    function button(parent,label,fn,cls="ghost"){
      const b=document.createElement("button");
      b.type="button";b.className=cls;b.textContent=label;parent.append(b);
      b.onclick=async()=>{
        if(busy)return;
        status.textContent="";
        try { await fn(); } catch(e){status.textContent=e.message||"写入失败，请重试";}
      };
      return b;
    }
    const menu=document.createElement("div");
    menu.className="save-menu";controls.append(menu);
    function cancel(){
      list.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed","false"));
      controls.replaceChildren(menu);status.textContent="";
    }
    function choose(label,apply,card,danger=false){
      cancel();
      card?.setAttribute("aria-pressed","true");
      const row=document.createElement("div");row.className="save-menu";
      controls.replaceChildren(row);
      status.textContent=conflict?"确认采用"+label+"？":label+"将替换本机进度并重新启动。";
      button(row,"取消",cancel).focus();
      button(row,danger?"确认新建":"确认使用",async()=>{
        if(danger&&!confirm("确定放弃恢复并新建存档？"))return cancel();
        busy=true;panel.querySelector("section").inert=true;status.textContent="正在写入并核对存档…";
        try {
          const selected=await apply();
          if(conflict){panel.close?.();panel.remove();resolve(selected);}
          else location.reload();
        } finally {busy=false;panel.querySelector("section").inert=false;}
      },danger?"save-danger":"primary");
    }
    function add(label,s,apply,time=s.lastSeen){
      const b=button(list,label,()=>choose(label,apply,b),"save-entry");
      b.setAttribute("aria-pressed","false");
      const stamp=time?new Date(time).toLocaleString("zh-CN",{hour12:false}):"时间未知";
      b.innerHTML='<strong>'+esc(label)+'</strong><time>'+esc(stamp)+'</time><span>母舰核心 Lv.'+(Number(s.base.bodyLevel||0)+1)+'　团员 '+s.members.length+' 人</span><b>'+Number(s.res.credits).toLocaleString("zh-CN")+' 星币</b>';
    }
    function showBackup(raw,label){
      const code=Persistence.recoveryCode(raw);
      const input=document.createElement("textarea");
      input.readOnly=true;input.value=code;input.setAttribute("aria-label",label);
      const row=document.createElement("div");row.className="save-menu";
      controls.replaceChildren(input,row);
      status.textContent="请完整复制到自己的备忘录，勿公开分享。";
      button(row,"返回",cancel);
      button(row,"复制存档码",async()=>{
        input.focus();input.select();
        try {
          if(typeof window.tap?.setClipboardData==="function"){
            await new Promise((success,fail)=>window.tap.setClipboardData({data:code,success,fail}));
          } else await navigator.clipboard.writeText(code);
          status.textContent="已复制，请粘贴到自己的备忘录保存。";
        } catch(_) {status.textContent="请长按文本框，全选后复制。";}
      },"primary");
    }
    button(menu,"存档诊断",showSaveScan);
    if(result.startupFailure){
      // 不依赖主界面事件委托，也不提供覆盖或清档操作。
      button(menu,"重新启动",()=>location.reload(),"primary");
      if(result.localRaw) button(menu,"备份本机存档",()=>showBackup(result.localRaw,"本机存档码"));
    }else if(conflict){
      add("本机存档",result.state,()=>Persistence.resolveConflict("local"),result.conflict.localSavedAt);
      add("云端存档",Persistence._pending.payload,()=>Persistence.resolveConflict("cloud"),result.conflict.cloudSavedAt);
    }else{
      for(const {label,raw} of [{label:"云端",raw:result.cloudRaw},{label:"本机",raw:result.current},{label:"浏览器旧档",raw:result.legacy},...Persistence.backups()]){
        if(!raw)continue;
        try {add(label,Core.decodeLocalSave(raw),()=>Persistence.recover(raw));}catch(_){}
      }
      button(menu,"重新读取",async()=>{
        if (!result.cloudUnconfirmed) return location.reload();
        busy=true;
        panel.querySelector("section").inert=true;
        status.textContent="正在重新检查本机和云端存档…";
        try {
          await Core.Storage.flush();
          Core.Storage.reset();
          const next=await Persistence.bootstrap({now:Date.now(),requireCloud:true});
          panel.close?.();panel.remove();
          if(next.localOnly) toast("云端暂不可用，仅保存至本机。重新启动后再同步。");
          resolve(next.blocked || next.needsChoice || !next.state ? selectSave(next) : next.state);
        } finally {busy=false;panel.querySelector("section").inert=false;}
      },"primary");
      // ★ 2026-12-23 兜底：本地所有后端都写不进时，允许用完好云档临时进入游戏，
      //   只读不保存、也不覆盖云档，并提示先备份存档码。
      if(result.cloudRaw && result.cloudWriteFailed) button(menu,"云档临时进入（不保存）",()=>{
        const s=Persistence.enterReadOnly(result.cloudRaw);
        if(!s){status.textContent="云档解析失败，请改用「备份云档码」或「导入存档」。";return;}
        panel.close?.();panel.remove();resolve(s);
      },"primary");
      if(result.cloudRaw) button(menu,"备份云档码",()=>showBackup(result.cloudRaw,"云存档码"));
      button(menu,"导入存档",()=>{
        const input=document.createElement("textarea");
        input.placeholder="粘贴存档码或存档文件内容";input.setAttribute("aria-label",input.placeholder);
        const row=document.createElement("div");row.className="save-menu";
        controls.replaceChildren(input,row);input.focus();
        button(row,"取消",cancel);
        button(row,"读取存档",()=>{
          const s=Persistence.importFromText(input.value);
          cancel();add("导入的存档",s,()=>Persistence.recover(Core.encodeLocalSave(s)));
          list.lastElementChild.click();
        },"primary");
      });
      if(!result.cloudWriteFailed&&Core.Storage.backend()!=="memory"&&Core.Storage.readStatus(Core.SAVE_KEY)!=="error")
        button(menu,"新建存档",()=>choose("新档",()=>Persistence.recover(Core.encodeLocalSave(Engine.State.defaultState(Date.now(),Data))),null,true),"save-danger");
    }
    document.body.append(panel);
    panel.oncancel=e=>{e.preventDefault();if(!busy)cancel();};
    if(panel.showModal)panel.showModal();else panel.open=true;
    return done;
  }
  let bootStage = "读取存档";
  function bootFailed(err) {
    console.error("[boot]", bootStage, err);
    if (new URLSearchParams(location.search).get("bot") === "1") throw err;
    if (Persistence) {
      Persistence.tempReadOnly = true;
      Persistence.uploadBlocked = true;
    }
    let localRaw = null;
    try { localRaw = Core.Storage.getItem(Core.SAVE_KEY); } catch (_) {}
    // 只显示脚本位置，不将异常中的玩家数据、存档内容或 URL 参数带进截图。
    const at = String(err?.stack || "").match(/([\w-]+\.js)(?:\?[^:\s)]*)?:(\d+):(\d+)/);
    const where = at ? " · " + at.slice(1).join(":") : "";
    selectSave({startupFailure:true, localRaw,
      reason:"启动中断（" + bootStage + where + "）。请截图反馈，保留本机数据，勿卸载或清理缓存"});
  }

  async function boot() {
    // Bot preview uses a fresh in-memory state and must never touch local/cloud saves.
    const botMode = new URLSearchParams(location.search || "").get("bot") === "1";
    // 存储预载：TapTap 沙盒的 getStorage 是异步的，而 Core.load() 是同步的 →
    // 启动时先把存档读进内存镜像，之后同步读才拿得到（浏览器 localStorage 下是空操作）。
    const Storage = (NSK.Core && NSK.Core.Storage) || null;
    const Audio = (NSK.Core && NSK.Core.Audio) || null;
    if (!botMode && Storage && Storage.preload) {
      try { await Storage.preload("nsk_audio_prefs_v1"); } catch (_) { /* 音频偏好读取失败不影响存档启动 */ }
      await Promise.allSettled([
        Storage.preload(DISPLAY_SCALE_KEY),
        Storage.preload(SHOP_CONFIRM_KEY).then(read => {
          shopConfirm = !(read?.status === "ok" && Storage.getItem(SHOP_CONFIRM_KEY) === "0");
        })
      ]);
    }
    applyDisplayScale(botMode ? 100 : currentDisplayScale());
    if (!botMode && Audio && Audio.init) Audio.init();
    const portraits = NSK.UI && NSK.UI.Portraits;
    const portraitsReady = portraits ? portraits.loadManifest().catch(() => null) : Promise.resolve(null);
    let res = null;
    if (botMode) {
      state = null;
    } else if (Persistence) {
      try { res = await Persistence.bootstrap({ now: Date.now() }); }
      catch (_) { res={blocked:true,reason:"无法完成存档检查"}; }
      if(res.localOnly) toast("云端暂不可用，仅保存至本机。重新启动后再同步。");
      state = res.blocked || !res.state || res.needsChoice ? await selectSave(res) : res.state;
      if (Persistence.tempReadOnly) toast("⚠ 临时只读模式：本地存储写入失败，本次进度不会保存，请先到「设置 · 导出存档」留底");
    } else {
      state = Core.load();
    }
    bootStage = "载入角色";
    // 头像资源请求可能一直不返回，不能阻塞主界面。
    let portraitTimer;
    try {
      await Promise.race([portraitsReady, new Promise(resolve => { portraitTimer=setTimeout(resolve,3000); })]);
    } finally { clearTimeout(portraitTimer); }
    if (!botMode && state && Engine.AdFree) {
      try { await Engine.AdFree.restore(state, Persistence && Persistence.deviceId); }
      catch (_) { /* 验证服务不可用时保持未授权，不影响正常启动 */ }
    }
    if (state) Engine.Achievements.resume(state);
    document.addEventListener("visibilitychange", () => {
      if (state) Engine.Achievements.resume(state);
      if (state && document.hidden && !botMode) {
        try { if (Persistence) Persistence.save(state); else Core.save(state); } catch (_) {}
        try { if (Storage && Storage.flush) Storage.flush(); } catch (_) {}
      }
    });
    window.addEventListener("pagehide", () => {
      if (!state || botMode) return;
      try { if (Persistence) Persistence.save(state); else Core.save(state); } catch (_) {}
      try { if (Storage && Storage.flush) Storage.flush(); } catch (_) {}
    });

    if (!state && !botMode) { selectSave({reason:"存档服务未就绪"}); return; }
    if (!state) {
      state = Engine.State.defaultState(Date.now(), Data);
      if (!botMode) { if (Persistence) Persistence.save(state); else Core.save(state); }
    }
    if (Engine.Base && Engine.Base.normalize) Engine.Base.normalize(state);
    // 舰队名册迁移（幂等，不升 STATE_VERSION）：旧档每个成员自动获得一艘「初始配发舰」，
    // 舰种沿用其现有 m.shipId、血量不动。见 engine/fleet.js 顶部注释。
    if (Engine.Fleet && Engine.Fleet.ensure) Engine.Fleet.ensure(state);
    if (Engine.Recruit) Engine.Recruit.ensureRecruitState(state, Data, Date.now()); // 招募中心补档 + 生成首批候选
    // 剧情：补齐 state.story（旧档没这个字段也能直接跑）+ 找首个 trigger:"firstBoot" 且未看过的场景自动开播
    const StoryMod = storyRuntime();
    let storyAuto = null;
    if (StoryMod) { StoryMod.ensure(state); if (!botMode) storyAuto = StoryMod.autoStart(state); }
    // 新手任务：幂等补档（不升 STATE_VERSION），注入 UI 回调；完成播报从当前进度起算，不补播老档
    const Tm = Engine.Tutorial;
    if (Tm) Tm.ensure(state);
    lastTutorialDone = (state.tutorial && Array.isArray(state.tutorial.done)) ? state.tutorial.done.length : 0;
    const Tu = window.NSK && NSK.UI && NSK.UI.Tutorial;
    if (Tu && Tu.setCtx) Tu.setCtx({
      toast: toast,
      findSystem: (chapter, step) => {
        const home = state.base.nodeId, k = step?.key;
        const nodes = state.starMap.nodes.filter(n => n.discovered && n.trialOpen !== false);
        const here = nodes.find(n => n.id === home);
        const fail = msg => { toast(msg); return false; };
        if (k === "logisticsRemote") {
          const site = Object.values(state.sites || {}).filter(s => s && s.nodeId !== home && nodes.some(n => n.id === s.nodeId))
            .sort((a,b) => b.buffer - a.buffer)[0];
          if (site) return site.nodeId;
          tab = "starmap"; renderTabs(); renderView();
          return fail("请先在行星部署采集装置，再让母舰跃迁离开，之后点「前往」。");
        }
        if (k === "combatWave") return state.members.find(m => m.assignment?.type === "combat" && m.assignment.mode !== "deathspace")?.assignment.nodeId || home;
        if (k === "combatDeathspace") {
          const match = n => n && Engine.DeathSpace.siteForNode(state,n.id)?.dedTier === 2;
          return (match(here) ? home : nodes.find(match)?.id) || fail("请先探明有 2/10 死亡空间的高安星系。");
        }
        if (step?.target.kind !== "body") return home;
        const match = n => n?.bodies?.some(b => tutorialTargetForBody({chapter,step,tracked:true},n.id,b));
        if (match(here)) return home;
        if (k === "collect") {
          tab = "starmap"; renderTabs(); renderView();
          return fail("请跃迁回部署采集装置的星系，再点击回收。");
        }
        const found = nodes.find(match);
        if (found) return found.id;
        tab = "starmap"; renderTabs(); renderView();
        return fail("已探明星系里没有合适目标，请先探索其他星系。");
      },
      goto: (target, objective) => {
        const parts = String(target || "quest").split(":");
        tab = parts[0] || "quest";
        if (tab === "members") membersSubtab = "roster";
        if (tab === "fleet") fleetFilter = "all";
        if (tab === "factions") factionSubtab = (parts[1] === "missions" || parts[1] === "shop") ? parts[1] : "factions";
        renderTabs(); renderView();
        if (tab === "fleet" && objective?.assign && state.ships.some(s => s.id === objective.ship && !s.memberId)) openFleetPicker(objective.ship);
        if (tab === "members" && parts[1] === "recruit") { openRecruitHub(); syncActionGuide(); }
      },
      // 新手任务正文点星系名 / 前往星系类目标：定位到母舰当前所在星系。
      openSystem: (nodeId) => {
        curSystem = nodeId || state.base.nodeId;
        tab = "system"; renderTabs(); renderView();
      },
      refresh: () => { renderTabs(); renderView(); },
    });
    // 军团精通界面（成就页并列标签）：首帧渲染前注入上下文
    const MV0 = window.NSK && NSK.UI && NSK.UI.MasteryView;
    if (MV0 && MV0.init) MV0.init({
      getState: () => state, esc, fmt, toast, confirmBox, renderView, renderTabs, renderHUD,
      save: () => { try { return Persistence ? Persistence.save(state) : Core.save(state); } catch (e) { return false; } },
    });
    // 势力商店重做界面（2026-12-16）：首帧渲染前注入上下文
    const FSV0 = window.NSK && NSK.UI && NSK.UI.FactionShopView;
    if (FSV0 && FSV0.init) FSV0.init({
      getState: () => state, esc, fmt, toast,
      confirmBox: options => shopConfirm ? confirmBox(options) : options.onOk(),
      renderView, renderTabs, renderHUD,
      save: () => { try { return Persistence ? Persistence.save(state) : Core.save(state); } catch (e) { return false; } },
      gotoFactionMissions: (fid) => { missionFaction = fid || missionFaction; factionSubtab = "missions"; tab = "factions"; renderTabs(); renderView(); },
      gotoPermit: (which) => { questSub = "permit"; tab = "quest"; renderTabs(); renderView(); },
    });
    // 排行（2026-12-22，参考 1 代标准服技能排行榜）：界面/动作独立在 js/ui/leaderboard.js。
    if (towerEnabled) NSK.UI.Tower.init({ getState: () => state, renderView, save:()=>Persistence?Persistence.save(state):Core.save(state) });
    const LBV0 = window.NSK && NSK.UI && NSK.UI.Leaderboard;
    if (LBV0 && LBV0.init) LBV0.init({ getState: () => state, renderView, toast });
    // 矿业公会专项委托（第五轮）：首帧渲染前注入上下文，界面/动作独立在 js/ui/mining-guild-contract.js。
    const MGVI = window.NSK && NSK.UI && NSK.UI.MiningGuildContractView;
    if (MGVI && MGVI.init) MGVI.init({
      getState: () => state, esc, fmt, toast, confirmBox,
      renderView, renderTabs, renderHUD,
      save: () => { try { return Persistence ? Persistence.save(state) : Core.save(state); } catch (e) { return false; } },
    });
    // 战略合约《黎明之前》（第七轮）：首帧渲染前注入上下文，界面/动作独立在 js/ui/strategic-contract.js。
    const SGVI = window.NSK && NSK.UI && NSK.UI.StrategicContractView;
    if (SGVI && SGVI.init) SGVI.init({
      getState: () => state, esc, fmt, toast, confirmBox,
      renderView, renderTabs, renderHUD,
      save: () => { try { return Persistence ? Persistence.save(state) : Core.save(state); } catch (e) { return false; } },
    });
    curSystem = state.base.nodeId;
    const h = (location.hash || "").replace("#", "");
    if ((towerEnabled || h !== "tower") && TABS.some(t => t.id === h)) tab = h; if(towerEnabled && tab==="tower") NSK.UI.Tower.open();   // 支持 #base / #members 等直达（调试/分享）
    // 势力商店直达（2026-12-16）：#factions:shop[:势力ID[:分类]]（调试/截图）
    if (h === "factions:shop" || h.indexOf("factions:shop:") === 0) {
      tab = "factions"; factionSubtab = "shop";
      const hp = h.split(":");
      if (hp[2] && FSV0 && FSV0.openFaction) FSV0.openFaction(hp[2], hp[3] || "supply");
    }
    else if (h === "factions:missions:special") {
      tab = "factions"; factionSubtab = "missions";
      if (MGVI && MGVI.setSection) MGVI.setSection("special");
    }
    else if (h === "factions:missions:strategic") {
      tab = "factions"; factionSubtab = "missions";
      if (MGVI && MGVI.setSection) MGVI.setSection("strategic");
    }
    else if (storyAuto && storyAuto.started) { tab = "quest"; questSub = "story"; }   // 开局无指定页时推到「任务 · 剧情回放」
    bootStage = "绘制首页";
    renderTabs(); renderHUD(); renderView();
    bootStage = "初始化操作";
    bind();
    bindSettings();
    let awardTotal = Object.keys(state.tech?.hourAwards || {}).length;
    // 12-22 离线归来报告：只在启动后第一次拿到 report（dt>=60s）时弹一次，持久弹窗不自动关。
    let offlineReportShown = false;
    if (h === "settings") openSettings();
    // 舰船装配 · 环带面板（js/ui/fit-orbit.js）：注入 state 读取与操作后回调。
    // 面板自己处理点击与渲染，这里只给数据入口；onChanged 让舰队页卡片（槽位计数）同步刷新。
    const FitOrbit = NSK.UI && NSK.UI.FitOrbit;
    if (FitOrbit && FitOrbit.init) FitOrbit.init({ getState: () => state, toast: toast, onChanged: () => renderView() });
    const Workbench = NSK.UI && NSK.UI.Workbench;
    if (Workbench && Workbench.init) Workbench.init({ openShipScrap, boosterFxLabel, ammoStockOf, getState: () => state, getTutorialTarget: () => { const objective = activeTutorialObjective(); const target = objective && objective.tracked ? objective.step.target : null; return target && objective.chapter.buildShip ? Object.assign({}, target, { shipId: objective.chapter.buildShip, key:objective.step.key }) : target && {...target,key:objective.step.key}; }, renderView: renderView, toast: toast, resIcon: resIcon, resName: resName, esc: esc, fmt: fmt, skillCn: (k) => SKILL_CN[k] || k, openItemDetail: openWhDetail, boosterStripHtml: boosterStripHtml });
    const BaseInfo = NSK.UI && NSK.UI.BaseInfo;
    if (BaseInfo && BaseInfo.init) BaseInfo.init({ getState: () => state, renderView: renderView, toast: toast, detailHtml: moduleDetailHtml });
    initBoosterPicker(); // 增强剂装载选择器弹窗
    // 排行榜后台自动记录：本地快照及 TapTap 分数每 10 分钟同步一次，不依赖打开排行榜页。
    setInterval(() => {
      if (botMode) return;
      const LBV = window.NSK && NSK.UI && NSK.UI.Leaderboard;
      if (LBV && LBV.autoRecord) LBV.autoRecord();
    }, 10 * 60 * 1000);
    if (!botMode) NSK.UI.CheckIn.init({
      state: () => state, persistence: Persistence, refresh: () => { renderHUD(); renderView(); },
      story: () => !!storyRuntime()?.hasActive(state)
    });
    // 4Hz：结算 + HUD；1Hz：视图
    setInterval(() => {
      if (Engine.Recruit) Engine.Recruit.refreshDue(state, Data, Date.now()); // 招募中心 4h 自然刷新（免费、清零手动次数）
      if (document.hidden) Engine.Achievements.resume(state);
      const FSVt = window.NSK && NSK.UI && NSK.UI.FactionShopView;
      if (FSVt && FSVt.tick) FSVt.tick();
      // ★ 2026-12-25：结算异常留痕并自恢复。此前 settle 半路抛错会让 lastSeen 永不前进，
      //   4Hz 结算中断而 1Hz 视图照常重绘，表现为「战斗/采矿全停、无任何停火提示」。
      if (settleHealth.fails && Date.now() - settleHealth.lastErrAt <
          (settleHealth.fails >= 3 ? 30000 : 1000)) return;
      let sres;
      try {
        const origin = state.base.nodeId;
        sres = activityOutput.settle(state, Date.now());
        if (origin !== state.base.nodeId) {
          hideNodeMenu();
          if (curSystem === origin) curSystem = state.base.nodeId;
          if (tab === "starmap" || tab === "system") renderView();
        }
        if (settleHealth.fails) settleHealth.fails = 0;
      } catch (err) {
        settleHealth.fails++;
        settleHealth.lastErrAt = Date.now();
        console.error("[settle] 结算异常，已跳过本帧（连续 " + settleHealth.fails + " 次）", err);
        if (settleHealth.fails === 1) toast("结算遇到异常，正在尝试自动恢复…");
        if (settleHealth.fails === 3) toast("结算仍未完成，已保留进度，每 30 秒重试一次");
        return;
      }
      // 12-22 离线归来报告：只弹启动后的第一份 report（引擎在 dt>=60s 时才生成），持久弹窗不自动关。
      if (!offlineReportShown && sres && sres.report && !botMode) {
        const OR = NSK.UI && NSK.UI.OfflineReport;
        if (OR && OR.open) {
          offlineReportShown = true;
          OR.open(sres.report, { resMeta: (k) => Data.Resources.meta(k), fmt: fmt });
        }
      }
      const ledger = state.tech?.hourAwards || {};
      const total = Object.keys(ledger).length;
      if (total > awardTotal) {
        const ids = Object.keys(ledger).slice(awardTotal);
        const row = Data.Achievements.find(r => r.id === ids[0]);
        const hours = ids.reduce((n,id) => n + ledger[id],0) / 3600;
        toast("解锁成就 · " + (ids.length > 1 ? ids.length + " 项" : row?.name || row?.goal || ids[0]) + " · 科研工时 +" + hours + " 小时");
      }
      awardTotal = total;
      // 植入体激活提示（2026-11-29）：里程碑达成时 settle 会带一条 event。
      // 只在真正「这一刻刚获得」时弹，不补弹历史（reconcile 幂等，已拥有的不会重复进事件）。
      if (sres && sres.events && sres.events.length) {
        for (let i = 0; i < sres.events.length; i++) {
          const ev = sres.events[i];
          if (ev && ev.type === "implant") {
            toast("💠 收集宇宙奇珍：" + ev.name + "（" + ev.desc + "）");
            // 若此刻正停在科技页，立刻重绘让新卡片变亮
            if (tab === "tech") renderView();
          }
        }
      }
      renderHUD();
      if (tab === "base") refreshBaseLive();   // 舰基页秒级读数 4Hz 局部更新，不触发整页重绘
      if (tab === "system") refreshSystemLive(); // 星系页采集装置读数 4Hz 局部更新，不触发整页重绘
      // 新手任务：悬浮追踪条任何页签都常驻；章节刚完成时播报一次（不补播老档）
      if (Tm) {
        if (Tu && Tu.renderFloat) Tu.renderFloat(state);
        if (guideMarks.size || state.tutorial?.track) syncActionGuide();
        const dn = (state.tutorial && Array.isArray(state.tutorial.done)) ? state.tutorial.done.length : 0;
        if (dn > lastTutorialDone) {
          lastTutorialDone = dn;
          const doneCh = Tm.chapters()[dn - 1];
          toast("新手任务完成：" + (doneCh ? doneCh.title : ""));
        }
      }
    }, 250);
    // 成员动态抽屉打开时随视图一起刷新（2026-12-10）：
    // 作业进度条取 a.mineCycleProgress / a.exploreProgress，产出率取 m.lastMineRate，
    // 都由 4Hz 结算写入；此前抽屉只在打开与点操作时重绘，打开后进度条会一直定格。
    setInterval(() => {
      renderView();
      if ($actDrawer && $actDrawer.classList.contains("show")) renderActivityDrawer();
      if (!botMode) NSK.UI.CheckIn.tick();
    }, 1000);
    setInterval(() => {
      if (!botMode) {
        if (Persistence) Persistence.save(state); else Core.save(state);
        Core.Storage.flush(Core.SAVE_KEY).then(saveHealthCheck);
      }
    }, 5000);
    if (botMode) {
      window.dispatchEvent(new CustomEvent("nsk:bot-ready", {
        detail: {
          state: state,
          refresh: () => { renderTabs(); renderHUD(); renderView(); },
          toast: toast,
          goto: (target) => { tab = target; renderTabs(); renderView(); },
        },
      }));
    }
  }

  const start = () => boot().catch(bootFailed);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
