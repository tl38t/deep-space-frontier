// ================================================================
// 深空星疆 —— Core.Store：localStorage 存档（浏览器）；Node 直操内存态
// 单一真相源 = state。所有写盘走这里，便于将来接服务端校验/云存档。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Core = window.NSK.Core || {};
    Object.assign(window.NSK.Core, mod);
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Core = Object.assign(root.NSK.Core || {}, mod);
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const SAVE_KEY = "nsk_save_v9";
  // v7：星域安全等级改 EVE 式 secLevel 分档（弃用旧 sec 浮点）；新增玩家持久战斗小队 squad + base.squadTier。
  //     旧 v6 存档 region 无 secLevel、无 squad，作废重开。
  // v8（2026-11-27，STATE_VERSION 9）：星图 9→12 星域（4 安等×3 势力）+ 据点 band 改节点级。
  //     旧档 9 域固定星图无法平移到 12 域（节点坐标/归属/band 全变），用户授权强制升级 ⇒ 旧档作废重开。
  // v9（2026-11-28，STATE_VERSION 10）：星图布局改「径向分层 + 先驱遗迹居中」（用户定案）。
  //     4×3 等距阵列作废：12 域坐标、域归属、区域间星门、每跳燃料全部重排，
  //     节点 id 与名字的对应关系也变（node_0 起仍按 高安→边境→低安→00 顺序分配），
  //     ⇒ 旧档作废重开（用户当次授权）。
  // v10（2026-11-28，STATE_VERSION 11）：装备实例化。成员 fitted 从裸 itemId 字符串
  //     升级为实例 uid（eq_<N>），实例本体存独立顶层字段 state.equipInstances。
  //     旧档 fitted 逐件幂等迁移（affixes 空）， wardrobe 计数库存不变 ⇒ 可平移，不重开。
  // v11（2026-12-15，STATE_VERSION 12）：NPC 人生志向 / 觉醒潜能 / 固定台词。
  //     成员新增 m.goals（固定 3 项新格式）/ m.potential / m.lineId / m.goalStats；
  //     旧 goals 已完成项保留为 legacy 记录占前 N 槽，未完成槽按新规则补齐；可平移不重开。
  const STATE_VERSION = 12;

  // 本地存档 NSK2：轻量混淆 + 完整性摘要。仅用于阻止误改/随手改，不等同于服务端防作弊签名。
  // 与 EVE 的 DSI2 同算法，前缀 / 掩码解耦为本作字面。无 NSK2 前缀的旧明文档走 JSON.parse 兼容。
  const LOCAL_SAVE_PREFIX = "NSK2.";
  const LOCAL_SAVE_MASK = "shenkong-xingjiang-local-v2";
  const Codec = (typeof window !== "undefined" && window.NSK && window.NSK.Core) ? window.NSK.Core.Codec : null;
  function _bytesToB64(bytes) { return Codec ? Codec.bytesToBase64Url(bytes) : ""; }
  function _b64ToBytes(v) { return Codec ? Codec.base64UrlToBytes(v) : new Uint8Array(0); }
  function _digest(text) { return Codec ? Codec.fnv1a32(text) : ""; }
  function _utf8Encode(t) { return Codec ? Codec.utf8Encode(t) : new Uint8Array(0); }
  function _utf8Decode(b) { return Codec ? Codec.utf8Decode(b) : ""; }
  // ── 星图瘦身（2026-12-04，技术债 #59 的正解）────────────────────────────
  //  星图是「写死种子生成的同一张 207 节点公共地图」，占存档 95.5%（约 388KB），
  //  而图上属于玩家的只有 discovered 探明标记。见 js/core/starmap-slim.js 的模块注释。
  //  这里的咽喉只管**本地档**（NSK2）：编码前换成差异包，解码后重算并叠加。
  //  存档码 / 文件导出由 persistence.js 的信封层负责，走它自己的 _slimPayload /
  //  _expandPayload（2026-12-05 补齐）；云存档仍传 live state，checksum 口径不变。
  function _Slim() {
    const C = (typeof window !== "undefined" && window.NSK && window.NSK.Core) ? window.NSK.Core : null;
    return (C && C.StarMapSlim) ? C.StarMapSlim : null;
  }
  function encodeLocalSave(data) {
    const Slim = _Slim();
    let payload = data;
    if (Slim && data && data.starMap) {
      try { payload = Slim.slim(data); } catch (e) { payload = data; }  // 瘦身失败绝不能挡存盘
    }
    const text = JSON.stringify(payload);
    const bytes = _utf8Encode(text);
    for (let i = 0; i < bytes.length; i++) bytes[i] ^= LOCAL_SAVE_MASK.charCodeAt(i % LOCAL_SAVE_MASK.length) ^ (i & 0xff);
    return LOCAL_SAVE_PREFIX + _digest(text) + "." + _bytesToB64(bytes);
  }
  function decodeLocalSave(value) {
    const text = String(value || "").trim();
    if (text.indexOf(LOCAL_SAVE_PREFIX) !== 0) return _expandSlim(JSON.parse(text)); // 兼容旧版明文存档
    const parts = text.split(".");
    if (parts.length !== 3 || parts[1].length !== 8) throw new Error("本地存档格式无效");
    const bytes = _b64ToBytes(parts[2]);
    for (let i = 0; i < bytes.length; i++) bytes[i] ^= LOCAL_SAVE_MASK.charCodeAt(i % LOCAL_SAVE_MASK.length) ^ (i & 0xff);
    const payloadText = _utf8Decode(bytes);
    if (_digest(payloadText) !== parts[1]) throw new Error("本地存档校验失败（可能已被修改或损坏）");
    return _expandSlim(JSON.parse(payloadText));
  }
  // 展开瘦身档。⚠️ 失败必须抛错（交给调用方当坏档）：绝不当成"没有存档"，
  //    也绝不静默换一张星图 —— 那是把玩家的探索结果换成另一张地图。
  function _expandSlim(parsed) {
    const Slim = _Slim();
    if (!Slim || !parsed || !parsed.starMap || parsed.starMap.v == null) return parsed;
    return Slim.expand(parsed);
  }

  // 13 技能键（与 state.js SKILL_KEYS 对齐）。2026-11-01 技能体系重构，旧键迁移见 SKILL_MIGRATE。
  const SKILL_KEYS = ["mining", "gas", "archaeology", "combatLaser", "combatTurret", "missile", "droneControl", "defense", "refine", "manufacture", "research", "capacitor", "piloting"];
  // 旧键 → 新键：scanning 并入采气、command 由导弹取代、invent 改名科研、logistics 改名驾驶(1代 piloting)。
  // ⚠️ 迁移必须删除旧键：否则每次 load 都会把同一个 xp 再加一遍（存档越读越强）。
  const SKILL_MIGRATE = { scanning: "gas", command: "missile", invent: "research", logistics: "piloting" };
  function migrateSkillKeys(m) {
    if (!m) return;
    if (m.skills && typeof m.skills === "object") {
      for (const oldK in SKILL_MIGRATE) {
        if (typeof m.skills[oldK] !== "number") continue;
        const nk = SKILL_MIGRATE[oldK];
        m.skills[nk] = (m.skills[nk] || 0) + m.skills[oldK];
        delete m.skills[oldK];
      }
    }
    if (m.passion && typeof m.passion === "object") {
      for (const oldK in SKILL_MIGRATE) {
        const pv = m.passion[oldK];
        if (pv === undefined) continue;
        const nk = SKILL_MIGRATE[oldK];
        // 新键已有实质档位就不覆盖（"none" 视为空位，可继承旧天赋）
        if (m.passion[nk] === undefined || m.passion[nk] === "none") m.passion[nk] = pv;
        delete m.passion[oldK];
      }
    }
  }

  // 成员字段规范化（防御旧档/半成品档缺字段导致 UI 报错）
  function ensureCheckIn(s) {
    const c = s.checkIn && typeof s.checkIn === "object" && !Array.isArray(s.checkIn) ? s.checkIn : (s.checkIn = {});
    for (const k of ["lastClaimDay","lastPopupDay","total","progress","cycle"]) {
      const min = k.endsWith("Day") ? -1 : 0;
      if (!Number.isSafeInteger(c[k]) || c[k] < min) c[k] = min;
    }
    c.progress = Math.min(30,c.progress);
    if (!Array.isArray(c.special)) c.special = [];
    if (!Array.isArray(c.pending)) c.pending = [];
    return c;
  }

  // 同一旧档的本地、云端和导出副本必须得到相同编号。UID 只标识军团，不作授权凭据。
  function ensureCorpsUid(s) {
    if (!s || typeof s !== "object") return "";
    if (/^DSF(?:-[A-F0-9]{4}){4}$/.test(s.corpsUid)) return s.corpsUid;
    const seed = s.rngSeed, born = s.createdAt;
    let hex;
    if (Codec && Number.isSafeInteger(born) && Number.isInteger(seed)) {
      hex = _digest("corps:" + born + ":" + seed) + _digest("dsf:" + seed + ":" + born);
    } else {
      // 极早期存档可能没有开局种子。只在首次迁移时生成，随后随存档持久化。
      const words = new Uint32Array(2);
      if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(words);
      else for (let i=0; i<2; i++) words[i] = Math.random() * 4294967296;
      hex = Array.from(words, n => n.toString(16).padStart(8,"0")).join("");
    }
    s.corpsUid = "DSF-" + hex.toUpperCase().match(/.{4}/g).join("-");
    return s.corpsUid;
  }

  function normalizeMembers(s) {
    if (!s || typeof s !== "object") return s;
    ensureCorpsUid(s);
    ensureCheckIn(s);
    // 蓝图所有权（1 代同义，state.ownedBlueprints）：旧档补字段。
    // 放在 members 校验之前，避免 members 异常时整段规范化被提前 return 掉。
    if (!Array.isArray(s.ownedBlueprints)) s.ownedBlueprints = [];
    const EqData = (typeof window !== "undefined" && window.NSK && window.NSK.Data)
      ? window.NSK.Data.Equipment : null;
    // BP_GRANT_ALL 已于 2026-11-28 关掉（势力商店上线），调用点保留、函数内部短路。
    if (EqData && EqData.grantAllBlueprints) EqData.grantAllBlueprints(s);

    // —— 2026-11-28 势力商店一次性回落（设计稿 §3，幂等，不升 STATE_VERSION）——
    //   老档被 BP_GRANT_ALL 全量污染 → 清空 → 发初始免费集 → 打 shopMigrated 标记。
    //   Engine.FactionShop 由引擎层提供；未就绪时用同形兜底（免费集键只从 EqData 取，不写字面量）。
    try {
      const FS = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
        ? window.NSK.Engine.FactionShop : null;
      if (FS && FS.migrate) FS.migrate(s);
      else if (s.shopMigrated !== true) {
        s.ownedBlueprints = (EqData && EqData.FREE_BLUEPRINT_KEYS) ? EqData.FREE_BLUEPRINT_KEYS.slice() : [];
        s.shopMigrated = true;
      }
      // ★ 2026-12-16 势力商店重做：每日补给共享次数（旧档无字段→补空；跨日清零；幂等）
      if (FS && FS.ensureSupply) FS.ensureSupply(s);
    } catch (e) { /* 迁移失败不阻断读档（下一轮会重试） */ }

    // 舱段「势力进化」旧档清账（2026-12-05 引入，2026-12-12 改为 2 级舱段后作废）：
    // 清空 evolutionBlueprints / evolutions，并剔除队列里遗留的 kind:"evolution" 施工项。
    // 已付的研究点/材料不返还（该机制从未正式上线，见 TODO-2级舱段方案.md §十）。
    // store 层先于 engine 层加载，故惰性取；未就绪时跳过，引擎启动后会再清洗一次。
    try {
      const ME = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
        ? window.NSK.Engine.ModuleEvolution : null;
      if (ME && ME.ensure) ME.ensure(s);
    } catch (e) { /* 清洗失败不阻断读档 */ }

    // 蓝图效率研究状态（2026-11-08）：旧档无 state.invention 时幂等补齐，
    // **不升 STATE_VERSION**（沿用 ensure*() 既有模式）。放在 members 校验之前，
    // 避免成员异常时整段规范化被提前 return 掉。
    // store 层先于 engine 层加载，故惰性取 Engine.Invention；未就绪时用同形兜底，
    // 运行期 Invention.ensure 会再次清洗（幂等，脏计数归 0）。
    try {
      const IE = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
        ? window.NSK.Engine.Invention : null;
      if (IE && IE.ensure) IE.ensure(s);
      else {
        if (!s.invention || typeof s.invention !== "object") s.invention = { schemaVersion: 1, blueprints: {} };
        if (s.invention.schemaVersion !== 1) s.invention.schemaVersion = 1;
        if (!s.invention.blueprints || typeof s.invention.blueprints !== "object" || Array.isArray(s.invention.blueprints))
          s.invention.blueprints = {};
      }
    } catch (e) { /* 发明状态迁移失败不阻断读档 */ }

    // 植入体（2026-11-29，1 代 state.implants）：旧档补空对象。
    // **不升 STATE_VERSION**（沿用 ensure*() 既有模式）；脏值一律清空而非猜测修复。
    try {
      const IM = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
        ? window.NSK.Engine.Implants : null;
      if (IM && IM.ensure) IM.ensure(s);
      else if (!s.implants || typeof s.implants !== "object" || Array.isArray(s.implants)) s.implants = {};
    } catch (e) { /* 植入体状态迁移失败不阻断读档 */ }

    // 脑突触加速 / 广告额度池（2026-11-30，1 代 state.adBuffs / state.adQuota）：
    // 旧档补默认结构；不升 STATE_VERSION（沿用 ensure*() 模式）。
    try {
      const AB = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
        ? window.NSK.Engine.AdBuff : null;
      if (AB && AB.ensure) AB.ensure(s);
    } catch (e) { /* 广告状态迁移失败不阻断读档 */ }

    // 每日委托刷新额度（2026-12-02）：旧档补 questRefresh，不升 STATE_VERSION。
    // 直接内联规范化而不调 Engine.Faction：store.js 在 engine/faction.js 之前加载，
    // normalize 虽在运行时才执行，内联可避免依赖加载顺序。
    if (!s.questRefresh || typeof s.questRefresh !== "object" || Array.isArray(s.questRefresh)) {
      s.questRefresh = { date: "", used: 0 };
    }
    if (typeof s.questRefresh.date !== "string") s.questRefresh.date = "";
    if (!isFinite(Number(s.questRefresh.used)) || Number(s.questRefresh.used) < 0) s.questRefresh.used = 0;

    // 拓荒许可 v2（2026-12-15）：迁移为四阶段任务链；旧版简化许可不跳过新门槛。
    if (!s.frontierPermit || typeof s.frontierPermit !== "object" || Array.isArray(s.frontierPermit)
        || Number(s.frontierPermit.v) !== 2) {
      s.frontierPermit = { v: 2, accepted: false, currentStep: 0, boostersDelivered: false, feePaid: false, unlocked: false };
    }
    s.frontierPermit.v = 2;
    s.frontierPermit.accepted = s.frontierPermit.accepted === true;
    s.frontierPermit.currentStep = Math.max(0, Math.min(5, Math.floor(Number(s.frontierPermit.currentStep) || 0)));
    s.frontierPermit.boostersDelivered = s.frontierPermit.boostersDelivered === true;
    s.frontierPermit.feePaid = s.frontierPermit.feePaid === true;
    s.frontierPermit.unlocked = s.frontierPermit.unlocked === true;
    if (s.frontierPermit.unlocked) { s.frontierPermit.accepted = true; s.frontierPermit.currentStep = 5; }
    // 0.0 许可独立保存，已有低安许可和其他进度保持原样。
    if (!s.deepSpacePermit || typeof s.deepSpacePermit !== "object" || Array.isArray(s.deepSpacePermit)) {
      s.deepSpacePermit = {};
    }
    const dp = s.deepSpacePermit;
    if (Number(dp.v) === 1) {
      if (Number(dp.step) >= 3) dp.step = Number(dp.step) - 1;
      delete dp.surveys; delete dp.surveyDelivered;
      dp.v = 2;
    }
    if (Number(dp.v) === 2) {
      dp.step = dp.unlocked ? 6 : Math.min(3, Math.max(0, Math.floor(Number(dp.step) || 0)));
      dp.v = 3;
    } else if (Number(dp.v) !== 3) {
      s.deepSpacePermit = { v: 3 };
    }
    const permit = s.deepSpacePermit;
    permit.v = 3;
    for (const key of ["accepted", "equipmentMade", "industryDelivered", "unlocked"]) permit[key] = permit[key] === true;
    permit.step = Math.max(0, Math.min(6, Math.floor(Number(permit.step) || 0)));
    permit.waves = Math.max(0, Math.min(30, Math.floor(Number(permit.waves) || 0)));
    if (permit.unlocked) { permit.accepted = true; permit.step = 6; }

    // 泰坦门禁状态（④ 泰坦子系统，2026-11-10）：旧档补 legion.formed / starMapDone
    if (!s.legion || typeof s.legion !== "object") s.legion = { formed: false };
    if (typeof s.legion.formed !== "boolean") s.legion.formed = false;
    if (typeof s.starMapDone !== "boolean") s.starMapDone = false;

    // —— 2026-11-27：星域定义幂等刷新（REGION_DEFS 为唯一真值）——
    //   SAVE_KEY v8 已让 9 域旧档作废重开；此段对新档幂等无害（region 本就等于定义），
    //   仅作保险：覆盖 secLevel/stage/pirate/rich/trialOpen，不碰坐标/size。
    //   刷新必须在 RaidsData.attach 之前：attach 按 region.secLevel/pirate 重算据点 band/势力。
    const SData = (typeof window !== "undefined" && window.NSK && window.NSK.Data)
      ? window.NSK.Data.StarMap : null;
    if (SData && SData.REGION_DEFS && s.starMap && Array.isArray(s.starMap.regions)) {
      SData.REGION_DEFS.forEach((def, i) => {
        const reg = s.starMap.regions[i];
        if (!reg || reg.name !== def.name) return;   // 按名称对齐，防序错位改
        reg.secLevel = def.secLevel;
        reg.stage = def.stage;
        reg.pirate = def.pirate;
        reg.rich = def.rich;
        reg.trialOpen = def.stage <= 1 || (def.stage === 2 && s.frontierPermit.unlocked)
          || (def.stage === 3 && s.frontierPermit.unlocked && permit.unlocked);
      });
      // 只刷星域门禁（stage 1 开放、stage 2/3 分别检查对应许可）；节点 richness/abundance/bodies 是生成时
      // 烘焙的内容，重算要动主 PRNG 且会改玩家既有产出，本次范围外 —— 旧档保持原值。
      for (const n of (s.starMap.nodes || [])) {
        const reg = s.starMap.regions.find(r => r.id === n.region);
        if (reg) n.trialOpen = reg.trialOpen !== false;
      }
    }

    // —— 2026-11-01：战斗小队改为「具名据点 + 科技编制」，旧档迁移 ——
    // ① 星图补据点（幂等重算，覆盖旧值）：raid 挂在 node.raid 上，见 data/raids.js
    const RaidsData = (typeof window !== "undefined" && window.NSK && window.NSK.Data)
      ? window.NSK.Data.Raids : null;
    if (RaidsData && s.starMap) RaidsData.attach(s.starMap);
    // ② state.squad（持久名册 + enabled/targetId）已退役，直接丢弃
    if (s.squad !== undefined) delete s.squad;
    // ③ base.squadTier（花钱升级的小队协议 0/1/2）折算成科技等级：
    //    老玩家花掉的 5000/25000 星币不能白扔，按「已研究」补齐对应科技节点。
    const TechEngine = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
      ? window.NSK.Engine.Tech : null;
    if (TechEngine) {
      TechEngine.ensure(s);
      const tier = (s.base && typeof s.base.squadTier === "number") ? s.base.squadTier : 0;
      if (tier >= 1) s.tech.levels.combat_squad_1 = 1;
      if (tier >= 2) s.tech.levels.combat_squad_2 = 1;
      // 只有「迁移得来的」等级才回填；如果玩家自己研究完了也保持 1（都是 1 级封顶）
    }
    if (s.base && s.base.squadTier !== undefined) delete s.base.squadTier;

    if (!Array.isArray(s.members)) return s;
    // 待决事件 / 成员里程碑兜底（精通账本统一在函数末尾 Mastery.ensure 处理）
    if (!Array.isArray(s.pendingEvents)) s.pendingEvents = [];
    // 唯一组台账（2026-12-04）：{ groupId: true } ＝ 这一组唯一事件**已走到终点**，全团永久排除。
    //   ⚠️ 只记「通关」，不记「进行中」：进行中由 events.js 的 uniqueInFlight 查
    //      pendingEvents / scheduledEvents 里是否还有本组事件推导，所以失败一结算就自动释放。
    //   纯 additive、幂等，旧档读入即补空表，不升 STATE_VERSION。
    if (!s.uniqueDone || typeof s.uniqueDone !== "object" || Array.isArray(s.uniqueDone)) s.uniqueDone = {};
    // 旧 onceItem 口径回落：当年靠「持有物品」排他的唯一物品，补记成已通关，
    //   否则老档玩家已经拿到的母核会让事件重新出现一次（甚至再刷一枚）。
    {
      const UNIQ_ITEMS = ["metal_crystal_core", "stellar_forge_core"];
      for (const k of UNIQ_ITEMS) {
        if (!s.uniqueDone[k] && Number(s.res && s.res[k]) > 0) s.uniqueDone[k] = true;
      }
    }
    // once 中间台账（同日在 unique 定稿前短暂存在过）已废弃，读到就删。
    if (s.eventOnce !== undefined) delete s.eventOnce;
    // NPC 采矿事件（2026-12-01）：预约链 + 临时减益。纯 additive，旧档读入即补齐，幂等。
    if (!Array.isArray(s.scheduledEvents)) s.scheduledEvents = [];
    // 1B 事件冷却 / 每日预算：纯 additive、幂等，旧档读入即补空表，不升 STATE_VERSION。
    if (!s.eventCooldowns || typeof s.eventCooldowns !== "object" || Array.isArray(s.eventCooldowns)) s.eventCooldowns = {};
    if (!s.eventBudgetDay || typeof s.eventBudgetDay !== "object") s.eventBudgetDay = null;
    if (!s.eventMemberBudget || typeof s.eventMemberBudget !== "object" || Array.isArray(s.eventMemberBudget)) s.eventMemberBudget = {};
    // 2A 全局事件独立时钟：纯 additive、幂等，旧档读入即补，不升 STATE_VERSION。
    if (!s.worldClock || typeof s.worldClock !== "object" || Array.isArray(s.worldClock)) s.worldClock = null;
    // 1D 结算凭据：纯 additive、幂等；旧档读入补空表，不升 STATE_VERSION。
    // 上限 200 条（按插入顺序裁最旧），防长存档无限增长。
    if (!s.eventResolved || typeof s.eventResolved !== "object" || Array.isArray(s.eventResolved)) s.eventResolved = {};
    {
      const rk = Object.keys(s.eventResolved);
      if (rk.length > 200) for (const k of rk.slice(0, rk.length - 200)) delete s.eventResolved[k];
    }
    if (!Array.isArray(s.debuffs)) s.debuffs = [];
    // 行星采集设施（EVE 式收菜，2026-10-27 方案 B）字段兜底
    if (!s.sites || typeof s.sites !== "object") s.sites = {};
    // ★ 2026-11-27 S5 维护费字段（1 代 data/planets.js：每 24h 付费，到期停产）
    //   ⚠️ deployedAt 缺失必须补成「现在」：若补 0，`now - 0` 早已超过 duration，
    //      所有旧档装置在读档瞬间集体停产；若永远 undefined，引擎兜底成 now 则永不到期、
    //      等于永久免费。两个极端都是 bug，只有「从现在开始计 24h」是玩家能接受的迁移。
    //   ⚠️ 不升 STATE_VERSION：纯 additive，旧档读入后即带全部新字段。
    {
      const nowMs = Date.now();
      for (const bid in s.sites) {
        const st = s.sites[bid];
        if (!st || typeof st !== "object") { delete s.sites[bid]; continue; }
        let dep = Number(st.deployedAt);
        if (!isFinite(dep) || dep <= 0) dep = nowMs;
        st.deployedAt = dep;
        let dur = Number(st.duration);
        if (!isFinite(dur) || dur <= 0) dur = 86400;          // 1 代 maintenanceDuration
        st.duration = dur;
        if (st.active === undefined) st.active = (dep + dur * 1000) > nowMs;
        st.active = !!st.active;
        if (!st.autoRenew || typeof st.autoRenew !== "object") st.autoRenew = { enabled: false, minIskReserve: 0 };
        st.autoRenew.enabled = !!st.autoRenew.enabled;
        let minRes = Math.floor(Number(st.autoRenew.minIskReserve) || 0);
        if (!isFinite(minRes) || minRes < 0) minRes = 0;
        st.autoRenew.minIskReserve = minRes;
        if (st.lastRenewFail !== undefined && typeof st.lastRenewFail !== "string") delete st.lastRenewFail;
      }
    }

    // ★ 2026-11-27 P3 战斗统计（幂等补字段，不升 STATE_VERSION）
    //   全部按「有限非负整数」清洗；非法一律归零（1 代 statistics.js 同一口径）
    if (!s.stats || typeof s.stats !== "object") s.stats = {};
    if (!s.stats.combat || typeof s.stats.combat !== "object") s.stats.combat = {};
    {
      const KEYS = ["maxWave", "waves", "rounds", "bossKills", "eliteKills", "defeats"];
      for (const k of KEYS) {
        let v = Number(s.stats.combat[k]);
        if (!isFinite(v) || v < 0) v = 0;
        s.stats.combat[k] = Math.floor(v);
      }
      if (s.stats.combat.maxWave > 20) s.stats.combat.maxWave = 20;   // 一轮只有 20 波
    }

    // ★ 2026-11-27 S1 货柜：具名战利品背包（1 代 state.cargoLoot，cargo.js 的 cargoGrantLoot 会懒建）
    //   这里提前补空数组，保证旧档字段齐全；元素结构 {id,name,kind,value}，非法条目直接丢。
    if (!Array.isArray(s.cargoLoot)) s.cargoLoot = [];
    else {
      s.cargoLoot = s.cargoLoot.filter(function (it) {
        return it && typeof it === "object" && (it.kind === "isk" || it.kind === "lp")
          && isFinite(Number(it.value)) && Number(it.value) > 0;
      });
    }
    // 舰船装备库存（2026-10-31 总装船坞制造）：旧档补 equipment
    if (!s.equipment || typeof s.equipment !== "object") s.equipment = {};
    // 装备实例层（2026-11-28，STATE_VERSION 11）：ensure 实例表须在成员循环之前，
    // 因为下方 fitted 迁移会分配 uid。store 层先于 engine 层加载，惰性取 Core.EquipInstances。
    let _EI = null;
    try {
      _EI = (typeof window !== "undefined" && window.NSK && window.NSK.Core)
        ? window.NSK.Core.EquipInstances : null;
      if (_EI && _EI.ensure) _EI.ensure(s);
      else {
        if (!s.equipInstances || typeof s.equipInstances !== "object" || Array.isArray(s.equipInstances)) s.equipInstances = {};
        if (typeof s.nextEquipUid !== "number" || !isFinite(s.nextEquipUid) || s.nextEquipUid < 1) s.nextEquipUid = 1;
      }
    } catch (e) { /* 实例表迁移失败不阻断读档 */ }
    const Ships = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Ships : null;
    // 舰船强化改挂船实例（2026-12-02，幂等）：成员级 enhancementLevel → 其驾驶船的 enhancementLevel。
    //   真源改为 state.ships[i].enhancementLevel（对齐 1 代 instance.enhancementLevel）；
    //   先跑 Fleet.ensure 保证每人有船且 shipUid 有效，再搬迁，避免旧档等级白丢；
    //   搬完 delete 成员字段，杜绝两本账。必须早于下面 maxHpOf 的调用，否则读档首帧按 0 级算上限。
    try {
      const FleetMod = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.Fleet : null;
      if (FleetMod && FleetMod.ensure) FleetMod.ensure(s);
      for (const m of s.members) {
        if (typeof m.enhancementLevel === "number" && m.enhancementLevel > 0) {
          const ship = (Array.isArray(s.ships) ? s.ships : []).find(x => x && x.id === m.shipUid);
          if (ship && !(Number(ship.enhancementLevel) > 0)) ship.enhancementLevel = Math.floor(m.enhancementLevel);
        }
        delete m.enhancementLevel;
      }
    } catch (e) { /* 迁移失败不阻断读档 */ }
    // 伴生矿/气 rig 掷骰计数器（1 代 miningRichChance/gasRichChance）：旧档幂等补 0，不升版本。
    if (typeof s.richCounter !== "number" || !isFinite(s.richCounter) || s.richCounter < 0) s.richCounter = 0;
    for (const m of s.members) {
      // develop 岗已退役（行星产出走 Engine.Sites 设施）：旧档驻留行星的成员召回待命
      if (m.assignment && m.assignment.type === "develop") { m.assignment = null; m.status = "idle"; }
      // 伴生矿/气累加器（richProgress ∈ [0,1)）：旧档/中途派遣幂等补 0，防 NaN
      if (m.assignment && (typeof m.assignment.richProgress !== "number" || !isFinite(m.assignment.richProgress) || m.assignment.richProgress < 0 || m.assignment.richProgress >= 1))
        m.assignment.richProgress = 0;
      // 采集节拍（mineCycleProgress ∈ [0,1)）：纯 UI 进度条数据，旧档幂等补 0，不升版本。
      if (m.assignment && (typeof m.assignment.mineCycleProgress !== "number" || !isFinite(m.assignment.mineCycleProgress) || m.assignment.mineCycleProgress < 0 || m.assignment.mineCycleProgress >= 1))
        m.assignment.mineCycleProgress = 0;
      if (m.origin === undefined) m.origin = "人才市场";
      // 性别（2026-12-01）：事件文案 [他/她] 用。旧档按与 makeMember 相同的名字哈希兜底，纯 additive 不升版本。
      if (m.gender !== "male" && m.gender !== "female") {
        let h = 0; const s = String(m.name || m.id || "");
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
        m.gender = (h & 1) ? "male" : "female";
        // 旧档已有头像缓存是按「不分性别」抽的，补性别后清一次缓存让立绘按性别重选（幂等：之后 gender 有值不再清）。
        delete m.portraitUrl;
      }
      if (!Array.isArray(m.milestones)) m.milestones = [];
      if (!m.passion) m.passion = {};
      // 旧键迁移必须先于下面的「补默认」：否则 scanning/command/invent 会被当成缺失字段补成 0，
      // 旧玩家的技能进度就白丢了。
      migrateSkillKeys(m);
      // 2026-12-07：旧「物流派遣到星系」退役，改为舰队泊位「星际物流」岗。
      // 老档里这类成员一律转待命（不丢人、不自动顶掉泊位现有驻员），由玩家重新派驻。
      if (m.assignment && m.assignment.type === "logistics") {
        m.assignment = null;
        if (m.status !== "stationed") m.status = "idle";
      }
      for (const k of SKILL_KEYS) if (m.passion[k] === undefined) m.passion[k] = "none";
      if (!m.skills) m.skills = {};
      for (const k of SKILL_KEYS) if (typeof m.skills[k] !== "number") m.skills[k] = 0;
      if (!m.shipId) m.shipId = "rookie_corvette";
      // 待配船标记（2026-12-07）：老档一律 false（每人都有船，Fleet.ensure 原有补船行为不变）。
      if (m.pendingHull === undefined) m.pendingHull = false;
      if (m.wage === undefined) m.wage = 0;
      // 欠薪状态：1 代同名字段 paid|overdue；老档缺省 paid（工资刚恢复，不追溯旧档欠薪）。
      if (m.salaryState !== "paid" && m.salaryState !== "overdue") m.salaryState = "paid";
      if (m.merit === undefined) m.merit = 0;
      if (!m.hp) {
        // 用 maxHpOf 而非 maxHp：缺失 hp 的旧档也应按「舰船 + 防御技能容量」建池，
        // 否则会被填成不含技能容量的旧值（虽然 refreshHpCaps 会补，但读档当帧 UI 会先闪一下）。
        // ⚠️ 第二参必须传 s（state）：漏传会丢掉防御技能/rig/科研/植入体四层容量乘区，
        //   旧档缺失 hp 的成员会被填成「偏小的池」，读档后血条直接顶到 100%。
        const hp = Ships ? (Ships.maxHpOf ? Ships.maxHpOf(m, s) : Ships.maxHp(m.shipId)) : { shield: 100, armor: 100, structure: 100 };
        m.hp = { shield: hp.shield, armor: hp.armor, structure: hp.structure };
      }
      // ★ 2026-12-25 编号 37 第二步：装备真源已迁到船实例 s.fitted，
      //   成员 m.fitted 由 Fleet.ensure 建立不可枚举内存别名，存档不再写该字段。
      //   老档残留的 m.fitted 先经下方 migrateFitted 转 uid，再由 Fleet.ensure
      //   一次性合并进 s.fitted 并做槽位溢出回收（reclaimOverflow）；此处不再强建/清洗 m.fitted。
      if (!m.backstory) m.backstory = null;
      if (!m.trait) m.trait = null;
      if (m.destroyed === undefined) m.destroyed = false;
      if (!m.mods) {
        const State = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.State : null;
        m.mods = State && State.EMPTY_MODS ? State.EMPTY_MODS : { xpMult: {}, yieldMult: {}, creditMult: {}, learnMult: 1 };
      }
      // 出身势力亲和（按 childhood.id 从 BACKSTORY_DEFS 重算，兼容旧档缺字段）
      if (m.factionAffinity === undefined || !m.affinity) {
        const State = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.State : null;
        const defs = State && State.BACKSTORY_DEFS ? State.BACKSTORY_DEFS : null;
        const cd = (m.backstory && m.backstory.childhood && defs) ? defs.find(d => d.id === m.backstory.childhood.id) : null;
        m.factionAffinity = (cd && cd.factionAffinity) || null;
        m.affinity = (cd && cd.affinity) || { repMult: 1, creditMult: 1, urgentSuccess: 0 };
      }
      // 人生志向 / 潜能 / 台词（2026-12-15，STATE_VERSION 12）：成员循环后统一迁移
      //   （见下方 Npc.migrateRoster + Names.ensureLines）
    }
    // 旧档职业/词条迁移必须先于人生志向与潜能生成（2026-12-15 修复）：
    //   缺 profile 的旧成员若先跑 migrateRoster，会以默认采集职业抽潜能/职业理想；
    //   先补/校正 profile（migrateProfiles），再用确定的职业生成志向与潜能。
    {
      const Traits = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.State)
        ? window.NSK.Engine.State.Traits : null;
      if (Traits && Traits.migrateProfiles) Traits.migrateProfiles(s);
    }
    // 固定台词补分配：旧成员/候选按谈吐分组、稳定 ID 顺序一次分配（幂等，已有合法 lineId 保留）
    {
      const Names = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Names : null;
      if (Names && Names.ensureLines) {
        const all = (Array.isArray(s.members) ? s.members : []).slice();
        if (s.recruit && Array.isArray(s.recruit.candidates)) for (const c of s.recruit.candidates) all.push(c);
        Names.ensureLines(all);
      }
    }
    // 旧档志向迁移（幂等）：0/1/2/3 项保留 → 未完成槽补齐；缺潜能/台词补齐；3/3 直接觉醒；
    //   立即认可可靠状态（技能等级等），累计类统计从迁移后起算；读档两次一致（不重抽）。
    {
      const Npc = (typeof window !== "undefined" && window.NSK && window.NSK.Engine && window.NSK.Engine.Npc) || null;
      if (Npc && Npc.migrateRoster) Npc.migrateRoster(s);
      else if (Npc) {
        for (const m of (Array.isArray(s.members) ? s.members : [])) {
          if (m && m.mods && Npc.recomputeGoalXp) Npc.recomputeGoalXp(m);
        }
      }
    }
    // 装备实例迁移（2026-11-28，STATE_VERSION 11）：成员 fitted 裸 itemId → 实例 uid。
    // 必须在上面的「越界回收」之后——回收退回库存的是 itemId 字符串，若先转 uid 会退错键。
    // migrateFitted 幂等：已是合法 uid 跳过；重复 normalize 不重复建实例。
    try {
      if (_EI && _EI.migrateFitted) _EI.migrateFitted(s);
    } catch (e) { /* fitted 迁移失败不阻断读档（下一轮重试） */ }

    // 军团精通 v2（2026-12-16）：成员/成就/许可/势力/觉醒数据都已就位后统一核对迁移
    //   幂等（旧档首次迁移发额外免费重置；新档空账本）；读档/导入/云档/离线补结算都走这里。
    try {
      const ME = (typeof window !== "undefined" && window.NSK && window.NSK.Engine)
        ? window.NSK.Engine.Mastery : null;
      if (ME && ME.ensure) ME.ensure(s, Date.now());
      globalThis.window?.NSK?.Engine?.Tutorial?.reconcileTaskMastery?.(s);
      // 三防上限快照（缺省补记当前值，不改变 any hp；供 refreshHpCaps 区分精通改上限）
      const ShipsD = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Ships : null;
      if (ShipsD && ShipsD.maxHpOf && Array.isArray(s.members)) {
        for (const m of s.members) {
          if (!m || m.capSnap) continue;
          const cap = ShipsD.maxHpOf(m, s);
          const _cmN = (ME && ME.combatDefenseMult) ? ME.combatDefenseMult(s) : 1;
          m.capSnap = { shield: cap.shield || 0, armor: cap.armor || 0, structure: cap.structure || 0,
            cm: _cmN, full: { shield: cap.shield || 0, armor: cap.armor || 0, structure: cap.structure || 0 } };
        }
      }
    } catch (e) { /* 精通迁移失败不阻断读档 */ }
    // 星系内部天体回填（旧档 node 可能无 bodies；ensureBodies 幂等，按 node.id 确定性生成）
    if (s.starMap && s.starMap.nodes && window.NSK.Data && window.NSK.Data.StarMap && window.NSK.Data.StarMap.ensureBodies) {
      window.NSK.Data.StarMap.ensureBodies(s.starMap, { protect: Object.keys(s.sites || {}) });
    }
    // ⚠️ 2026-11-01：持久战斗小队（s.squad）与 base.squadTier 已退役，此处不再补默认值。
    //    迁移在上方 normalizeMembers 开头做（squadTier → 科技等级，然后删字段）。
    // 势力声望迁移（2026-12-01，幂等）：旧 relation(0~100) → rep（八档刻度，见 data/reputation.js）。
    //   ⚠️ 按「旧档位」映射而非数值缩放：25/45/70/90 是旧商店四档门槛，对应新刻度
    //   友善/尊敬/崇敬/崇拜的下界，这样已解锁的货架不会突然关门。旧值 <25 一律归中立。
    //   迁移完删除 relation 字段，避免残留旧值被门槛逻辑误读。
    try {
      if (Array.isArray(s.factions)) {
        const R = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Reputation : null;
        const conv = (R && R.migrateRelation) ? R.migrateRelation : null;
        for (const f of s.factions) {
          if (f.rep === undefined) f.rep = conv ? conv(f.relation) : 0;
          if (f.lastMissionAt === undefined) f.lastMissionAt = 0;
          if (f.relation !== undefined) delete f.relation;
          // 2026-12-01：repSpent（已消费额度）方案作废 —— 声望只做门槛，付账走 state.res.lp。
          if (f.repSpent !== undefined) delete f.repSpent;
        }
      }
    } catch (e) { /* 声望迁移失败不阻断读档 */ }

    const newBoards = [];
    // 势力任务板迁移（幂等）：老档补齐新增的 questGiver 势力（questGiver:false 的野怪势力不补）。
    // 放在 normalize 里，load / 云档合并都会过这里；some() 去重保证多次调用不重复派任务。
    try {
      const F = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Factions : null;
      if (F && F.FACTIONS && Array.isArray(s.factions)) {
        for (const f of F.FACTIONS) {
          if (f.questGiver === false) continue;
          if (s.factions.some(x => x.id === f.id)) continue;
          const board = { id: f.id, rep: 0, lastMissionAt: 0, quests: [] };
          s.factions.push(board);
          newBoards.push(board);
        }
        // nextRefreshAt 已退役（2026-12-01：整板 6 小时重掷 → 30 分钟累积补单）；
        // 静默集群的板必须为空，questGiver:false 的旧档残留任务一并清掉。
        for (const x of s.factions) {
          if (x.nextRefreshAt !== undefined) delete x.nextRefreshAt;
          const meta = F.factionById ? F.factionById(x.id) : null;
          if (meta && meta.questGiver === false) x.quests = [];
          if (Array.isArray(x.quests)) for (const q of x.quests) if (F.normalizeDroneQuest?.(q)) s._dirty = true;
        }
      }
    } catch (e) { /* 势力迁移失败不阻断读档 */ }

    // 弹药实例栈迁移（2026-11-28）：旧档 res.ammo_* 三计数 → state.ammo[] T1 实例栈。
    // 必须在下方「资源键清洗」之前做——后者会把非 number 键清掉，但 ammo_* 仍注册在 R.ALL，
    // 故顺序上先迁移再清洗更安全。migrateFromRes 内部幂等（ammoBootstrapped 标志），不升 STATE_VERSION。
    try {
      const AS = (typeof window !== "undefined" && window.NSK && window.NSK.Core)
        ? window.NSK.Core.AmmoStacks : null;
      if (AS && AS.migrateFromRes) AS.migrateFromRes(s);
    } catch (e) { /* 弹药迁移失败不阻断读档 */ }
    // 每船「优先高级弹药」开关表：旧档补空（缺省 true，见 ammoPrefOf）
    if (!s.ammoPrefs || typeof s.ammoPrefs !== "object" || Array.isArray(s.ammoPrefs)) s.ammoPrefs = {};
    if (typeof s.ammoSeq !== "number" || !isFinite(s.ammoSeq) || s.ammoSeq < 0) s.ammoSeq = 0;

    // 发明系统状态（2026-11-29）：旧档无 state.invention → 幂等补空壳。
    // 目前只有改装件强化用到 rigEnhance；缺字段时 RigEnhance._inv 也会补，这里提前补好统一口径。
    if (!s.invention || typeof s.invention !== "object" || Array.isArray(s.invention)) s.invention = {};
    if (!s.invention.rigEnhance || typeof s.invention.rigEnhance !== "object" || Array.isArray(s.invention.rigEnhance)) {
      s.invention.rigEnhance = { attempts: 0, success: 0, pending: null };
    } else {
      const re = s.invention.rigEnhance;
      if (typeof re.attempts !== "number" || !isFinite(re.attempts) || re.attempts < 0) re.attempts = 0;
      if (typeof re.success !== "number" || !isFinite(re.success) || re.success < 0) re.success = 0;
      if (re.pending !== null && (typeof re.pending !== "object" || Array.isArray(re.pending))) re.pending = null;
    }

    // 功勋迁移（2026-12-01）：旧档的全局 state.res.rep（曾显示为「宇宙声望/功勋」）整体并入
    //   state.res.lp，键名与 1 代 currency:lp 对齐；玩家已刷的量不丢。
    //   ⚠️ 必须在下面的「资源键清洗」之前跑 —— rep 已不在 Resources.ALL 里，清洗会直接删掉它。
    try {
      if (s.res && typeof s.res === "object"
        && typeof s.res.rep === "number" && isFinite(s.res.rep)) {
        s.res.lp = (Number(s.res.lp) || 0) + Math.max(0, s.res.rep);
        delete s.res.rep;
      }
    } catch (e) { /* 功勋迁移失败不阻断读档 */ }

    // 资源键清洗（2026-10-31）：历史 bug（配方 in 曾是字符串，production.canAfford/spend 用
    // for...in 遍历 → 拿到字符下标 "0".."7"）曾往 state.res 写入 NaN 键并随存档落盘。
    // 这里按资源注册表白名单清掉非法键，并给新资源（弹药）补默认值，旧档可直接进新战斗系统。
    try {
      const R = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.Resources : null;
      if (R && R.ALL && s.res && typeof s.res === "object") {
        for (const k in s.res) {
          // ⚠️ 增强剂瓶身（booster:<id>）存在 state.res 但不进 R.ALL 静态白名单
          // （见 data/resources.js 注释：避免与 1 代增强剂数据重复维护）。
          // 若在此按「非注册键」删除，会在每次读档时清空玩家全部瓶身库存 → 增强剂系统失效。
          // 故对 booster: 前缀的有限数值键予以保留（非有限数值仍清除，防御脏数据）。
          const isBooster = (typeof k === "string" && k.indexOf("booster:") === 0);
          const validNum = typeof s.res[k] === "number" && isFinite(s.res[k]);
          if (isBooster) { if (!validNum) delete s.res[k]; continue; }
          if (!R.ALL[k] || !validNum) delete s.res[k];
        }
        for (const k in R.ALL) if (typeof s.res[k] !== "number") s.res[k] = 0;
      }
    } catch (e) { /* 资源清洗失败不阻断读档 */ }

    // 旧档考古植入体转换为奇珍，保留原有永久增益。
    const implantData = typeof window !== "undefined" && window.NSK && window.NSK.Data && window.NSK.Data.Implants;
    if (implantData && implantData.ARCH_COSMIC && s.res && s.implants) {
      for (const [id, key] of Object.entries(implantData.ARCH_COSMIC)) {
        if (s.implants[id] || Number(s.res[key]) > 0) { s.implants[id] = true; s.res[key] = 1; }
      }
    }
    s.archBand4Success = isFinite(Number(s.archBand4Success)) ? Math.max(0, Math.floor(Number(s.archBand4Success))) : 0;
    s.archBand3Success = isFinite(Number(s.archBand3Success)) ? Math.max(0, Math.floor(Number(s.archBand3Success))) : 0;

    // 燃料口径统一（2026-11-26）：base.fuel 为唯一真相源，res.fuel 退为镜像；燃料无容量上限。
    // 旧档两本账开局同为 100、之后只有 base.fuel 随回复/消耗变化 → 取 base.fuel 为准，
    // 并清掉历史 fuelMax 字段，避免旧 UI / 探针误读成容量墙。幂等，不升 STATE_VERSION。
    if (s.base) {
      const mirror = Number(s.res && s.res.fuel);
      let v = Number(s.base.fuel);
      if (!isFinite(v)) v = isFinite(mirror) ? mirror : 100;
      s.base.fuel = Math.max(0, v);
      if (s.res) s.res.fuel = s.base.fuel;
      if (s.base.fuelMax !== undefined) delete s.base.fuelMax;
    }

    // 燃料队列归属迁移（2026-11-27）：燃料从总装船坞迁回制造车间（对齐 1 代「装备工程」面板）。
    // 11-26 的旧档里可能还排着 outType:"fuel" 的总装队列项 → 整体平移到 equipQueue，
    // 否则它继续占着总装槽位、而新入队的燃料又进制造车间，两处槽位账各算一半。
    // 幂等：搬完 manufactureQueue 中不再有 outType:"fuel"，重复读档不动作；不升 STATE_VERSION。
    if (s.base && s.base.industry && Array.isArray(s.base.industry.manufactureQueue)) {
      const mq = s.base.industry.manufactureQueue;
      const carried = mq.filter(function (it) { return it && it.outType === "fuel"; });
      if (carried.length) {
        s.base.industry.manufactureQueue = mq.filter(function (it) { return !(it && it.outType === "fuel"); });
        const eq = s.base.industry.equipQueue || (s.base.industry.equipQueue = []);
        for (const it of carried) eq.push(it);
      }
    }

    // 弹药队列归属迁移（2026-12-06）：弹药从总装船坞迁回制造车间（1 代弹药属「装备工程」产线，
    // ammunition.js category:"ammunition" → 技能 equipmentEngineering，与燃料同面板同队列）。
    // 旧档里可能还排着弹药的总装队列项（T1 是 outType:"res"、T2 是 outType:"ammoStack"，两者 out 都以
    // ammo_ 开头）→ 整体平移到 equipQueue，否则继续占着总装槽位，而新入队的弹药进制造车间，账各算一半。
    // 幂等：搬完 manufactureQueue 中不再有弹药项，重复读档不动作；不升 STATE_VERSION。
    // ⚠️ 判据只看 out 前缀，不看 outType —— T1 的 outType 是 "res"，与普通部件项相同，必须按产物键分辨。
    if (s.base && s.base.industry && Array.isArray(s.base.industry.manufactureQueue)) {
      const mq2 = s.base.industry.manufactureQueue;
      const carriedAmmo = mq2.filter(function (it) {
        return it && typeof it.out === "string" && it.out.indexOf("ammo_") === 0;
      });
      if (carriedAmmo.length) {
        s.base.industry.manufactureQueue = mq2.filter(function (it) {
          return !(it && typeof it.out === "string" && it.out.indexOf("ammo_") === 0);
        });
        const eq2 = s.base.industry.equipQueue || (s.base.industry.equipQueue = []);
        for (const it of carriedAmmo) eq2.push(it);
      }
    }

    // 战斗状态字段补齐（不升 STATE_VERSION：旧字段 combatCarry 语义已废弃，直接丢弃即可）
    if (!s.combatWaveHp || typeof s.combatWaveHp !== "object") s.combatWaveHp = {};
    if (s.combatFocus === undefined) s.combatFocus = null;
    if (s.combatCarry !== undefined) delete s.combatCarry;

    // ★ 12-04 精英难度（幂等补字段，不升 STATE_VERSION）
    //   · combatDifficulty: nodeId → 0(普通) | 2(精英)；只认这两档，其余删 key 回落普通。
    //   · 3(地狱)未开放，存档里若出现也删（1 代 combat-render.js:1946 同口径）。
    if (!s.combatDifficulty || typeof s.combatDifficulty !== "object" || Array.isArray(s.combatDifficulty)) s.combatDifficulty = {};
    for (const nid in s.combatDifficulty) {
      const d = Number(s.combatDifficulty[nid]);
      if (d === 2) s.combatDifficulty[nid] = 2;
      else delete s.combatDifficulty[nid];
    }

    // ★ 2026-11-27 P0 波次系统（幂等补字段，不升 STATE_VERSION）
    //   · combatWave：钳到 [1,20]，脏档夹回而不是重置（保留玩家进度）
    //   · combatWavePlan：只校验 compId 是否在合法集合内；非法/缺失一律删 key，
    //     由 combat.js 在下次波开始时按该据点 band 重新抽签（不在读档里抽，读档必须纯幂等）
    //   · combatClears：非负整数，缺失补 0
    if (!s.combatWave || typeof s.combatWave !== "object") s.combatWave = {};
    for (const nid in s.combatWave) {
      let w = Math.round(Number(s.combatWave[nid]) || 1);
      if (!isFinite(w)) w = 1;
      s.combatWave[nid] = Math.min(20, Math.max(1, w));
    }
    const VALID_COMPS = { "2_normal": 1, "3_normal": 1, "2_normal_1_elite": 1, "3_normal_1_elite": 1, "boss": 1 };
    if (!s.combatWavePlan || typeof s.combatWavePlan !== "object") s.combatWavePlan = {};
    for (const nid in s.combatWavePlan) {
      const p = s.combatWavePlan[nid];
      if (!p || typeof p !== "object" || !VALID_COMPS[p.compId]) delete s.combatWavePlan[nid];
    }
    if (!s.combatClears || typeof s.combatClears !== "object") s.combatClears = {};
    for (const nid in s.combatClears) {
      let c = Math.floor(Number(s.combatClears[nid]) || 0);
      if (!isFinite(c) || c < 0) c = 0;
      s.combatClears[nid] = c;
    }

    // ★ 2026-11-27 P1a 逐敌实例（D1 = 路线 B，幂等补字段，不升 STATE_VERSION）
    //   · combatEnemies：nodeId → [{k, hp:[盾,甲,构]}]，长度 1..6、hp 三项有限非负
    //   · 结构非法整条删掉 → combat.js 下次按当前波编队满血重建（不在这里抽签/不碰 prepareNode）
    //   · ⚠️ combatWaveHp 故意**保留不清**：它是旧档唯一进度来源，由 combat.js 首次 ensureEnemies
    //     摊成逐敌血量后自行删除。在这里删会让老玩家的半截进度白丢。
    if (!s.combatEnemies || typeof s.combatEnemies !== "object") s.combatEnemies = {};
    for (const nid in s.combatEnemies) {
      const arr = s.combatEnemies[nid];
      let bad = !Array.isArray(arr) || arr.length < 1 || arr.length > 6;
      if (!bad) {
        for (const e of arr) {
          if (!e || typeof e !== "object" || !Array.isArray(e.hp) || e.hp.length < 3) { bad = true; break; }
          for (let i = 0; i < 3; i++) {
            const v = Number(e.hp[i]);
            if (!isFinite(v) || v < 0) { bad = true; break; }
            e.hp[i] = v;
          }
          if (bad) break;
          if (e.k !== "n" && e.k !== "e" && e.k !== "b") e.k = "n";
        }
      }
      if (bad) delete s.combatEnemies[nid];
    }

    // 索敌模式（幂等补字段，不升 STATE_VERSION）
    //   · 顺序索敌（内部 id="formation"）是默认值，不落盘；非法模式清除
    //   · 不在这里判研究等级，解锁状态交给战斗引擎处理
    if (!s.combatTargeting || typeof s.combatTargeting !== "object") s.combatTargeting = {};
    const VALID_TARGET_MODES = {
      elite: 1, boss: 1, highest_damage: 1, lowest_hp: 1, highest_hp: 1,
    };
    for (const nid in s.combatTargeting) {
      if (!VALID_TARGET_MODES[s.combatTargeting[nid]]) delete s.combatTargeting[nid];
    }
    // 战斗阵型设置：标准阵型是默认值（不落盘），仅保留已知主动阵型。
    if (!s.combatFormations || typeof s.combatFormations !== "object") s.combatFormations = {};
    const VALID_COMBAT_FORMATIONS = { assault: 1, bastion: 1, volley: 1 };
    for (const nid in s.combatFormations) {
      if (!VALID_COMBAT_FORMATIONS[s.combatFormations[nid]]) delete s.combatFormations[nid];
    }

    // ★ 2026-11-27 死亡空间（幂等补字段，不升 STATE_VERSION）
    //   · dsRuns: nodeId → {siteId,ticket,wave}；siteId 非法/波次越界 → 删（自动出本）
    //   · dsClears: siteId → 非负整数；dsTicketReserve 钳到 [0,99]
    //   · 成员 mode:"deathspace" 与 dsRuns 必须一致：无 run 的悬挂标记清掉，防幽灵锁定
    const DSD = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.DeathSpace : null;
    if (!s.dsRuns || typeof s.dsRuns !== "object" || Array.isArray(s.dsRuns)) s.dsRuns = {};
    if (!s.dsClears || typeof s.dsClears !== "object" || Array.isArray(s.dsClears)) s.dsClears = {};
    s.dsTicketReserve = Math.max(0, Math.min(99, Math.round(Number(s.dsTicketReserve) || 0)));
    for (const nid in s.dsRuns) {
      const run = s.dsRuns[nid];
      const site = (DSD && DSD.byId) ? DSD.byId(run && run.siteId) : null;
      if (!run || !site || !(site.waves && site.waves.length)) { delete s.dsRuns[nid]; continue; }
      run.siteId = site.id;
      run.ticket = site.ticket;
      const w = Math.round(Number(run.wave) || 1);
      run.wave = Math.max(1, Math.min(site.waves.length, w));
    }
    for (const sid in s.dsClears) {
      let c = Math.floor(Number(s.dsClears[sid]) || 0);
      if (c <= 0 || (DSD && DSD.byId && !DSD.byId(sid))) delete s.dsClears[sid];
      else s.dsClears[sid] = c;
    }
    for (const m of (s.members || [])) {
      if (m.assignment && m.assignment.mode === "deathspace" && !s.dsRuns[m.assignment.nodeId]) {
        delete m.assignment.mode;
      }
    }
    if (!s.stats) s.stats = {};
    if (!s.stats.deathspace || typeof s.stats.deathspace !== "object") s.stats.deathspace = { clears: 0, waves: 0, lastSite: null };
    for (const k of ["clears", "waves"]) s.stats.deathspace[k] = Math.max(0, Math.floor(Number(s.stats.deathspace[k]) || 0));

    // ★ 2026-11-27 打捞臂主动打捞开关（1 代 settings.salvageArmActive）
    //   · 幂等：旧档没有就补 { active:false }；非对象整段重建；active 强制布尔
    //   · 不在这里判「队里有没有打捞臂」：装备会拆会换，读档必须纯幂等，
    //     引擎侧 hasArm() 每次结算现算（salvage.js:rollComponents 有 no_arm 提前退出）
    if (!s.salvage || typeof s.salvage !== "object" || Array.isArray(s.salvage)) s.salvage = { active: false };
    s.salvage.active = !!s.salvage.active;

    // ★ 2026-11-27 考古复刻 S2（幂等补字段，不升 STATE_VERSION）
    //   · 三个库存子对象按注册键白名单清洗：未知 key 删除、数量非正删除（防幽灵库存）
    //   · 不在这里判「有没有探针/解锁」：读档必须纯幂等，玩家读了档再决定
    //   · 旧档没有 state.archaeology → 全零库存 = 探针缺货停摆（用户拍板 1 代原样）
    const AC = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data.ArchaeologyContent : null;
    if (!s.archaeology || typeof s.archaeology !== "object" || Array.isArray(s.archaeology)) {
      s.archaeology = {};
    }
    const A = s.archaeology;
    // 1 代考古干扰锁站字段幂等补 0（1 代 persistence.js:708 同口径）
    if (typeof A.interferenceUntil !== "number" || !isFinite(A.interferenceUntil) || A.interferenceUntil < 0)
      A.interferenceUntil = 0;
    const validKeys = (kind) => {
      const table = !AC ? null : (kind === "probes" ? AC.PROBES : kind === "artifacts" ? AC.ARTIFACTS : null);
      if (!table) return null;
      const out = {};
      for (const it of table) out[it.id] = 1;
      return out;
    };
    function cleanInv(obj, kind) {
      const allow = validKeys(kind);
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
      const out = {};
      for (const k in obj) {
        if (allow && !allow[k]) continue;
        const q = Math.floor(Number(obj[k]) || 0);
        if (q > 0 && isFinite(q)) out[k] = q;
      }
      return out;
    }
    A.probes = cleanInv(A.probes, "probes");
    A.artifacts = cleanInv(A.artifacts, "artifacts");
    if (!A.vouchers || typeof A.vouchers !== "object" || Array.isArray(A.vouchers)) A.vouchers = {};
    for (const k in A.vouchers) {
      if (!AC || !AC.VOUCHERS[k]) delete A.vouchers[k];
      else A.vouchers[k] = 1;                 // 唯一凭证，只认 1
    }
    if (!A.protocols || typeof A.protocols !== "object" || Array.isArray(A.protocols)) A.protocols = {};
    A.protocols.autoconv = !!A.protocols.autoconv;
    delete A.protocols.autosell;
    // 手动探针选择：非法 id 删掉，交给引擎 selectedProbeOf 自动回退（不升 STATE_VERSION）
    if (typeof A.selectedProbe === "string" && (!AC || !AC.probeById || !AC.probeById(A.selectedProbe))) delete A.selectedProbe;
    else if (typeof A.selectedProbe !== "string") delete A.selectedProbe;
    const rem = Number(A.probeSavingRemainder);
    A.probeSavingRemainder = (isFinite(rem) && rem > 0) ? (rem - Math.floor(rem)) : 0;

    // ★ 2026-11-30 研究协议状态（幂等补字段，不升 STATE_VERSION）
    //   · 三个开关强制布尔；旧档无此字段 → 全关（等同未解锁，读档纯幂等）
    //   · intshipJob 只允许纯对象或 null；autoenhCfg 的 maxAttempts 限非负整数
    if (!s.protocols || typeof s.protocols !== "object" || Array.isArray(s.protocols)) s.protocols = {};
    const PR = s.protocols;
    PR.intship = !!PR.intship; PR.autoenh = !!PR.autoenh; PR.autorepair = !!PR.autorepair;
    if (PR.intshipJob !== null && (typeof PR.intshipJob !== "object" || Array.isArray(PR.intshipJob))) PR.intshipJob = null;
    if (!PR.autoenhCfg || typeof PR.autoenhCfg !== "object" || Array.isArray(PR.autoenhCfg)) PR.autoenhCfg = {};
    if (typeof PR.autoenhCfg.memberId !== "string") PR.autoenhCfg.memberId = null;
    const ma = Math.floor(Number(PR.autoenhCfg.maxAttempts) || 0);
    PR.autoenhCfg.maxAttempts = (isFinite(ma) && ma > 0) ? ma : 0;

    // 仅补新增势力，既有任务板和离线补单计时器留给正常结算。
    if (newBoards.length) window.NSK.Engine?.Faction?.refreshFactions(s, Date.now(), newBoards);
    // 旧订单可能仍带有移动前的格位折扣。用存档时钟校正，离线时段交给正常结算。
    globalThis.window?.NSK?.Engine?.Production?.repriceLayout?.(s, s.gameClock ?? s.lastSeen);
    return s;
  }

  // 存储后端：优先走 Core.Storage 抽象（浏览器 localStorage / TapTap 沙盒 tap.setStorage / 内存兜底）。
  // 注释：TapTap 小游戏沙盒里没有 localStorage，必须走 tap.setStorage，否则每次启动都是新档。
  function _Storage() {
    return (typeof window !== "undefined" && window.NSK && window.NSK.Core) ? window.NSK.Core.Storage : null;
  }
  function hasLocal() {
    const S = _Storage();
    if (S && S.backend) return S.backend() !== "memory";
    try { return typeof localStorage !== "undefined"; } catch (e) { return false; }
  }

  // ── 存档体积与写入结果（2026-12-04 技术债 #59 / 12-05 改阈值）────────────
  //   记账体积 + 如实上报失败，不改存档格式。
  //   原 1MB 阈值是「该拆键了」的信号；12-04 星图瘦身后真实档只有 ~34KB，
  //   1MB 永远到不了，拆键议题随之作废。改判为「体积异常增长」告警：
  //   256KB ≈ 正常体积的 7.5 倍，越过说明又有大块静态数据被写回存档，提示玩家留底。
  const SAVE_SOFT_LIMIT_BYTES = 256 * 1024;    // 256KB：异常增长告警，不是拆键触发线
  let lastSaveBytes = 0;
  let lastSaveOk = true;

  function saveStats() {
    return {
      bytes: lastSaveBytes,
      kb: Math.round(lastSaveBytes / 1024),
      ok: lastSaveOk && _Storage()?.writeStatus?.(SAVE_KEY)!=="error",
      pending: _Storage()?.writeStatus?.(SAVE_KEY)==="pending",
      softLimit: SAVE_SOFT_LIMIT_BYTES,
      nearLimit: lastSaveBytes >= SAVE_SOFT_LIMIT_BYTES,
    };
  }

  function save(state) {
    if (!hasLocal()) return false;
    try {
      // lastSeen 是结算游标。保存（包括失败重试）不能跳过尚未结算的时间。
      const val = encodeLocalSave(state);
      lastSaveBytes = val ? val.length : 0;   // base64url 全 ASCII，字符数≈字节数
      const S = _Storage();
      let ok;
      if (S) ok = S.setItem(SAVE_KEY, val);
      else { localStorage.setItem(SAVE_KEY, val); ok = true; }
      lastSaveOk = !!ok;
      return ok;
    } catch (e) { lastSaveOk = false; return false; }
  }

  function load() {
    if (!hasLocal()) return null;
    let raw = null;
    try {
      const S = _Storage();
      raw = S ? S.getItem(SAVE_KEY) : localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const s = decodeLocalSave(raw); // 处理 NSK2 + 旧明文兼容
      // 瘦身档指纹不符：星图生成公式被改过 ⇒ 已按当前版本重建（不废档），
      //   但先把原始文本抄进尸检副本，免得重建出来的图和玩家记忆差太多时无从回退。
      const Slim = _Slim();
      if (Slim && typeof Slim.lastMismatch === "function") {
        const mm = Slim.lastMismatch();
        if (mm) _rescueRaw(raw, "星图指纹不符（存档 " + mm.stored + " / 当前 " + mm.current + "）");
      }
      // 版本兼容：接受 ≤ 当前版本的旧档（normalizeMembers 补新字段后升版），拒绝更高版本（未知存档格式）。
      if (!s || typeof s.version !== "number" || s.version > STATE_VERSION) return _rescueRaw(raw, "版本不符");
      // 布局改版硬门槛（STATE_VERSION 10，2026-11-28 径向分层）：
      // 旧 4×3 阵列的星图没有 region.ring，坐标/域归属/燃料无法平移到新布局，只能作废重开。
      // 本地档靠 SAVE_KEY 换名（v8→v9）已经挡掉；这里再挡云端存档、存档码导入、外部夹具等旁路。
      const _regs = (s.starMap && s.starMap.regions) || [];
      if (!_regs.length || _regs.some(r => r.ring == null)) return _rescueRaw(raw, "星图布局不符");
      const n = normalizeMembers(s);
      n.version = STATE_VERSION;
      return n;
    } catch (e) {
      return _rescueRaw(raw, e && e.message ? e.message : String(e));
    }
  }

  /* ── 尸检副本（2026-12-04，随星图瘦身一起加）───────────────────────────
     背景：读档失败时 load() 返回 null，启动流程会当「没有存档」→ 建新档 → **覆盖**原档。
     瘦身引入的「指纹不符」正好落在这条路上（生成公式变过就会触发），所以这里先把
     原始存档文本原样抄进一个独立键，再返回 null。
     · 只留一份，固定键，**永不自动恢复**（玩家要恢复必须自己在控制台/工具里取，避免误覆盖）。
     · 抄写失败不影响主流程（配额满时本来就写不进去）。
     · 不在这里转成对象：原始文本才是证据，解不出来也照样保全。 */
  const RESCUE_KEY = "nsk_save_rescue_v1";
  function _rescueRaw(raw, why) {
    if (typeof console !== "undefined" && console.error) {
      console.error("[存档] 读取失败，已转存尸检副本 " + RESCUE_KEY + "：" + why);
    }
    if (raw) {
      try {
        const S = _Storage();
        const prev = S ? S.getItem(RESCUE_KEY) : (typeof localStorage !== "undefined" ? localStorage.getItem(RESCUE_KEY) : null);
        if (prev !== raw) {
          if (S) S.setItem(RESCUE_KEY, raw);
          else if (typeof localStorage !== "undefined") localStorage.setItem(RESCUE_KEY, raw);
        }
      } catch (e2) { /* 救不了就算了，绝不因此抛错 */ }
    }
    return null;
  }

  // 2026-12-25：改为全端清除（tapfile / tap 缓存 / localStorage 副本一次删净），
  // 返回 Promise<boolean>，供 Persistence.deleteSave 核对真正删净后才报成功。
  function wipe() {
    const S = _Storage();
    if (S && typeof S.purge === "function") return S.purge(SAVE_KEY);
    if (S) { S.removeItem(SAVE_KEY); return S.flush ? S.flush(SAVE_KEY) : Promise.resolve(true); }
    if (hasLocal()) localStorage.removeItem(SAVE_KEY);
    return Promise.resolve(true);
  }

  return { SAVE_KEY, STATE_VERSION, ensureCorpsUid, ensureCheckIn, save, load, wipe, hasLocal, normalize: normalizeMembers, encodeLocalSave, decodeLocalSave, saveStats, SAVE_SOFT_LIMIT_BYTES };
});
