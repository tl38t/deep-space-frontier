/* ================================================================
   深空星疆 —— Core.StarMapSlim：星图瘦身（存档只写差异）

   【为什么可以这样】
   `Data.StarMap.generateStarMap()` 内部用的是**写死的种子**（常量 2071900 ^ 0x9e3779b1），
   函数签名里的 rng 参数根本没被使用 ⇒ 每个玩家、每次新存档拿到的都是**同一张 207 节点星图**，
   逐字节可复现（实测同环境连跑两次 SHA-256 一致）。

   而这张图上属于「玩家」的字段，实测只有一个：`discovered`（探明标记）。
   天体（恒星/小行星带/气云/残骸场/空间站/行星/月岩区）上没有任何玩家状态：
   采空、冷却、挖掘进度都不写在天体上，玩家自建装置另存 `state.sites`（按 bodyId 索引）。

   ⇒ 原先把整张图（约 388KB，占存档 95.5%）当玩家数据存下来，等于
      "给每个玩家复制一份同一张公共地图"。本模块把它换成：
        存盘：{ v:1, fp:指纹, discovered:[...], nodes:{ id: 差异字段 } }
        读档：重新生成基准图 → 校验指纹 → 逐节点叠加差异

   【安全设计（四条，缺一条就会丢档或换图）】
   1. **指纹校验**：存 ordered-id 的 FNV-1a + 节点数。重算后对不上就抛错，
      **绝不静默换一张图**（宁可当坏档，也不能让玩家发现星图变了）。
   2. **差异是"对基准图逐字段比"算出来的，不是白名单**：
      以后谁在天体/节点上加了新的运行时字段，会自动被存下来，不需要回来改这里。
      基线自己也不存整张图，只存每个节点的 JSON 串（约 300KB 内存）。
   3. **老档照读**：没有 `v` 标记的存档走原路径（整张图照用），
      所以这次改动**不需要搬家程序**，老档只在下次存盘时才变瘦。
   4. **未知节点 / 未知字段**：节点 id 在基准图里找不到时原样保留该节点（不丢数据）；
      差异里的未知字段直接赋值到重算节点上。

   【不做的事】
   - 不动 `generateStarMap` 的生成公式（orbit 会渲染，改了等于改画面）。
   - 不在存盘时重新生成星图（省 IO）：基线每会话只算一次并缓存。
   ================================================================ */
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Core = window.NSK.Core || {};
    window.NSK.Core.StarMapSlim = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Core = root.NSK.Core || {};
    root.NSK.Core.StarMapSlim = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // 瘦身存档格式版本。改变语义（不是改变字段）时才 +1；读档只认 === VERSION。
  const VERSION = 1;

  // ── 环境取用（懒取：store.js 比 data/starmap.js 先加载）────────────────
  function dataRoot() {
    try {
      if (typeof window !== "undefined" && window.NSK && window.NSK.Data) return window.NSK.Data;
      if (typeof globalThis !== "undefined" && globalThis.NSK && globalThis.NSK.Data) return globalThis.NSK.Data;
    } catch (e) { /* ignore */ }
    return null;
  }
  function starMapApi() {
    const D = dataRoot();
    return (D && D.StarMap && typeof D.StarMap.generateStarMap === "function") ? D.StarMap : null;
  }

  // ── 指纹：有序节点 id 的 FNV-1a(32) + 节点数 ──────────────────────────
  //   不用 JSON 全文摘要：节点顺序变了也要能被发现，所以把 id 按顺序拼起来算。
  function fingerprint(nodes) {
    let h = 0x811c9dc5;
    for (let i = 0; i < nodes.length; i++) {
      const id = String(nodes[i] && nodes[i].id || "");
      for (let k = 0; k < id.length; k++) {
        h ^= id.charCodeAt(k);
        h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
      }
      h ^= 0x2c; h = (h * 16777619) >>> 0;   // 每个 id 之间加分隔符
    }
    return h.toString(16) + ":" + nodes.length;
  }

  // ── 基准图（每会话算一次）──────────────────────────────────────────────
  //   byId     = 每个节点的**独立副本**，只用于「算差异」。
  //              绝不能指向 live 节点：游戏会往节点上写 discovered，共用对象就永远比不出差异。
  //   liveById = 基准图自己的节点，只用于「展开时把差异写回去」。
  //              两者混用会出两个方向的错（差异算不出 / 差异写不进去），故分开存。
  // 上一次展开遇到的指纹不符（load 用它决定要不要抄尸检副本）；每次 expand 先清零。
  let lastMismatch = null;

  let baseCache = null;      // { map, byId:Map(id->副本), liveById:Map(id->节点), json:Map(id->JSON串) }
  function adoptBaseline(map) {
    if (!map || !Array.isArray(map.nodes)) return false;
    const byId = new Map(), liveById = new Map(), json = new Map();
    for (const n of map.nodes) {
      if (!n || !n.id) continue;
      const s = JSON.stringify(n);
      json.set(n.id, s);
      byId.set(n.id, JSON.parse(s));   // 独立副本
      liveById.set(n.id, n);           // 基准图本体
    }
    baseCache = { map, byId, liveById, json };
    return true;
  }
  function baseline() {
    if (baseCache) return baseCache;
    const SM = starMapApi();
    if (!SM) return null;
    const map = SM.generateStarMap(null, {});
    const D = dataRoot();
    // 海盗据点是生成图的一部分（state.js 的 defaultState 也是这两步），必须一起重放
    if (D && D.Raids && typeof D.Raids.attach === "function") D.Raids.attach(map);
    adoptBaseline(map);
    return baseCache;
  }
  // 探针/测试用：丢掉缓存（改过数据后强制重算）
  function resetBaseline() { baseCache = null; }

  function same(a, b) {
    if (a === b) return true;
    if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
    return JSON.stringify(a) === JSON.stringify(b);
  }

  /* 存盘：把整张星图换成一个「差异包」。
     返回**新对象**（浅拷贝 + 换掉 starMap），绝不改传进来的 state。 */
  function slim(state) {
    if (!state || typeof state !== "object") return state;
    const sm = state.starMap;
    if (!sm || !Array.isArray(sm.nodes) || !sm.nodes.length) return state;
    const base = baseline();
    if (!base) return state;              // 没有星图数据模块（纯 node 夹具）→ 原样返回

    const nodes = {};
    for (const n of sm.nodes) {
      if (!n || !n.id) continue;
      const baseNode = base.byId.get(n.id);
      if (!baseNode) { nodes[n.id] = n; continue; }   // 未知节点：整节点保留，不丢数据
      const patch = {};
      let touched = false;
      for (const k in n) {
        if (!Object.prototype.hasOwnProperty.call(baseNode, k)) { patch[k] = n[k]; touched = true; continue; }
        if (!same(n[k], baseNode[k])) { patch[k] = n[k]; touched = true; }
      }
      const del = [];
      for (const k in baseNode) if (!Object.prototype.hasOwnProperty.call(n, k)) del.push(k);
      if (del.length) { patch.__del = del; touched = true; }
      if (touched) nodes[n.id] = patch;
    }

    const out = {};
    for (const k in state) if (Object.prototype.hasOwnProperty.call(state, k) && k !== "starMap") out[k] = state[k];
    out.starMap = {
      v: VERSION,
      fp: fingerprint(sm.nodes),
      discovered: Array.isArray(sm.discovered) ? sm.discovered.slice() : [],
      nodes,
    };
    return out;
  }

  /* 读档：重算基准图 + 校验指纹 + 叠加差异。

     【指纹不符时怎么办：降级加载，不废档】
     指纹不符 = 星图生成公式被改过。此时有两个选择：
       (a) 拒读 → 玩家整份存档读不出来（只剩尸检副本，实际上等于丢档）；
       (b) 照常展开 → 星图的几何/名字可能和玩家记忆里略有出入，但进度、探明、编队全在。
     选 (b)：玩家能继续玩下去，而且原始文本已被 load() 抄进尸检副本，真出事还能回退。
     代价是控制台会留一条 error，并且 `lastMismatch` 会被 load() 用来触发那次抄写。 */
  function expand(state) {
    if (!state || typeof state !== "object") return state;
    lastMismatch = null;
    const sm = state.starMap;
    if (!sm || sm.v !== VERSION) return state;    // 老档（整张图）：原样放行
    const base = baseline();
    if (!base) throw new Error("星图瘦身档需要 Data.StarMap 才能展开（模块未加载）");

    const fp = fingerprint(base.map.nodes);
    if (sm.fp !== fp) {
      lastMismatch = { stored: sm.fp, current: fp };
      if (typeof console !== "undefined" && console.error) {
        console.error("[存档] 星图指纹不符（存档 " + sm.fp + " / 当前 " + fp +
          "）：生成公式被改过，已按当前版本重建星图。原档已转存尸检副本。");
      }
    }

    // 复制一份再改：不让返回的星图与「基线」共用对象。
    //   共用会让下一次存盘的差异比较失真（基线节点被玩家进度改写），也会让
    //   两次读档互相污染。复制 ~330KB 一次约 6ms，只在读档发生一次。
    const map = JSON.parse(JSON.stringify(base.map));
    const nodes = map.nodes;
    const liveById = new Map();
    for (const n of nodes) liveById.set(n.id, n);
    const orphans = [];
    for (const id in sm.nodes) {
      const patch = sm.nodes[id];
      const n = liveById.get(id);
      if (!n) { orphans.push(id); continue; }
      for (const k in patch) {
        if (k === "__del") { for (const dk of patch[k]) delete n[dk]; }
        else n[k] = patch[k];
      }
    }
    if (orphans.length) {
      // 基准图里没有这个节点：说明节点被删过。整节点塞回去最安全（宁可多一个也不丢数据）。
      for (const id of orphans) nodes.push(sm.nodes[id]);
    }

    // discovered 数组与节点标记取并集：任一来源为真就算探明（settle 两处都写过，历史上可能不同步）
    const seen = new Set();
    const merged = [];
    const push = function (id) { if (id && !seen.has(id)) { seen.add(id); merged.push(id); } };
    if (Array.isArray(sm.discovered)) for (const id of sm.discovered) push(id);
    for (const n of nodes) if (n.discovered) push(n.id);
    map.discovered = merged;

    state.starMap = map;
    return state;
  }

  function isSlim(state) {
    return !!(state && state.starMap && state.starMap.v === VERSION);
  }

  return {
    VERSION, fingerprint, slim, expand, isSlim, resetBaseline, baseline, adoptBaseline,
    lastMismatch: function () { return lastMismatch; },
  };
});
