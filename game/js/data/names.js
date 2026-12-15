// ================================================================
// 深空星疆 —— Data.Names：成员名生成（按出身分音系，确定性 + 名册去重）
// 每个 NPC 是一个类玩家自主体；无评级（§13，多技能字典）。
//
// 设计（2026-11-26）：
//   · 名字不再是一个中文池抽三下，而是按「出身」分到 7 套命名制度：
//     chinese 内星区中文 / roman 罗马三段名 / spanish 西班牙式 / french 法国式 /
//     german 德国式 / japanese 日本式 / tribal 边疆部落音译 / void 无籍代号。
//   · 拉开差异靠「结构」——段数、连字符、von/de 前缀、连写，不是随机加字。
//   · 无籍代号（void）没有姓：没人在乎流民叫什么。
//   · 名册去重：makeName(rng, { childhood, used })；used 传数组会被就地追加。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.Names = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Data = root.NSK.Data || {};
    root.NSK.Data.Names = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ---------------------------------------------------------------
  // 七套命名制度
  // ---------------------------------------------------------------
  // 2026-12-01：各文化增设女性名池（*F）。性别由 makeMember 先抽，makeName 按 gender 选池；
  // 男性从原池抽并排除 *F（避免男角色叫「伊莎贝尔」）。中文单字名偏中性，仅柔字归女性池。
  const NAME_CULTURES = {
    // 内星区中文：姓 + 冷硬单字 / 动作双字（禁"有福/铁蛋"这类乡土词）
    chinese: {
      kind: "zh",
      sur: ["林", "沈", "江", "顾", "谢", "萧", "楚", "苏", "陆", "卫", "叶", "裴", "宋", "韩", "云", "程", "闻", "姜", "骆", "商", "岑", "费", "邵", "谭", "傅", "童", "桑", "穆", "应", "詹", "柏", "席"],
      g1: ["昭", "砚", "澈", "屿", "曜", "翎", "澜", "霁", "珩", "晏", "聿", "珞", "湛", "宁", "昀", "翊", "灏", "笙", "棠", "骞", "淮", "瑾", "玦", "榆", "渊", "砺", "隼", "朔", "沉", "野", "阙", "岳", "岸", "铖", "冽", "祁", "峤", "弦", "戎", "熹", "洵", "圭", "擎", "峋"],
      g1F: ["棠", "珞", "宁", "笙", "瑾", "榆", "翎", "澜", "霁", "昀", "凝", "绫", "芷", "芸", "苓", "菱", "霏", "嫣"],
      g2: ["行舟", "长风", "听雷", "望山", "定川", "执戈", "守夜", "渡海", "叩星", "折光", "临渊", "孤鸿"],
    },
    // 罗马式：三段名 praenomen · nomen · cognomen（联邦官僚 / 军官世家）
    roman: {
      kind: "tri",
      a: ["马库斯", "卢基乌斯", "盖乌斯", "提图斯", "昆图斯", "奥卢斯", "德西穆斯", "塞普提缪斯", "普布利乌斯", "阿庇乌斯", "格奈乌斯", "曼利乌斯"],
      aF: ["尤莉娅", "克劳狄娅", "奥克塔维娅", "埃米莉娅", "莉维娅", "维普萨尼娅", "阿格里皮娜", "多米提娅", "法比娅", "科尔内莉娅", "塞维莉娅", "安托尼娅"],
      b: ["奥雷利乌斯", "瓦莱里乌斯", "科尔内利乌斯", "尤利乌斯", "克劳狄乌斯", "塞维利乌斯", "安东尼乌斯", "弗拉维乌斯", "多米提乌斯", "卡尔普尔尼乌斯", "李锡尼乌斯", "帕皮里乌斯"],
      c: ["瓦伦斯", "塞维鲁斯", "费利克斯", "马克西穆斯", "隆古斯", "阿格里帕", "普里斯库斯", "鲁弗斯", "斯特拉波", "卡图卢斯", "格拉古", "纳西卡"],
      cF: ["奥古斯塔", "费利西塔斯", "维纳斯塔", "玛克西玛", "塞维拉", "普里斯卡", "保拉", "玛尔凯拉", "鲁菲拉", "康科尔迪娅"],
    },
    // 西班牙式：名 · 父姓 ·（母姓），商队 / 拓殖者
    spanish: {
      kind: "tri2",
      a: ["迭戈", "胡安", "卡洛斯", "米格尔", "罗德里戈", "阿隆索", "埃斯特万", "圣地亚哥", "伊莎贝尔", "露西亚", "玛尔塔", "哈维尔"],
      aF: ["伊莎贝尔", "露西亚", "玛尔塔", "卡门", "罗莎", "玛丽亚", "特蕾莎", "阿莉西亚", "克拉拉", "索菲娅"],
      b: ["阿尔瓦雷斯", "罗梅罗", "塞拉诺", "卡斯特罗", "门多萨", "奥尔特加", "纳瓦罗", "伊瓦拉", "富恩特斯", "卡里略"],
      c: ["德·拉·克鲁斯", "德·拉·维加", "德尔·坎波", "德·索托", "德·拉·托雷", "德尔·里奥", "德·莱昂", "德·拉·富恩特"],
    },
    // 法国式：名（可连字符）· 姓（de / le 前缀）
    french: {
      kind: "pair",
      given: ["让-吕克", "皮埃尔", "艾蒂安", "洛朗", "米歇尔", "奥克塔夫", "塞巴斯蒂安", "让-巴蒂斯特", "埃洛迪", "玛蒂尔德", "塞西尔", "安托万"],
      givenF: ["埃洛迪", "玛蒂尔德", "塞西尔", "卡特琳", "伊莎贝尔", "布朗什", "热纳维耶芙", "阿德莱德", "玛戈", "克莱尔"],
      sur: ["德·蒙福尔", "勒克莱尔", "杜瓦隆", "布歇", "拉菲特", "德·拉瓦利埃", "莫雷尔", "卡隆", "德·维尔纳夫", "勒鲁"],
    },
    // 德国式：名（可带中名）· 姓（von 前缀），工业 / 冶炼
    german: {
      kind: "german",
      given: ["汉斯", "弗里德里希", "卡尔", "京特", "沃尔夫冈", "迪特尔", "克劳斯", "洛塔尔", "安妮", "格蕾塔", "约阿希姆", "乌尔里希"],
      givenF: ["安妮", "格蕾塔", "玛尔塔", "伊尔莎", "莉泽", "埃玛", "克拉拉", "索菲", "弗里达", "赫塔"],
      mid: ["卡尔", "威廉", "海因里希", "恩斯特"],
      sur: ["冯·施特劳斯", "冯·霍恩", "施密特", "米勒", "鲍尔", "克吕格", "魏斯", "霍夫曼", "冯·艾森", "布劳恩"],
    },
    // 日本式：姓 + 名连写（研究 / 精细制造）
    japanese: {
      kind: "jp",
      sur: ["九条", "桐生", "黑田", "白石", "东云", "神崎", "鹰栖", "水无月", "结城", "相马", "绫濑", "早乙女"],
      given: ["玲奈", "隼人", "千夏", "悠真", "澪", "启介", "沙耶", "佑树", "葵", "龙之介", "冬马", "茜"],
      givenF: ["玲奈", "千夏", "澪", "沙耶", "葵", "茜", "由纪", "美咲", "奈央", "早纪"],
    },
    // 边疆部落：名 · 族名（硬辅音音译）
    tribal: {
      kind: "pair",
      given: ["卡伦", "薇达", "托尔", "娜塔", "斯兰", "格里", "布尔", "耶娃", "德尔", "拉姆", "提库", "米拉", "库什", "沙恩", "尔丹", "布丽", "塔洛", "赫姆"],
      givenF: ["薇达", "娜塔", "耶娃", "米拉", "布丽", "莉雅", "莎拉", "伊娜", "蕾雅", "安雅"],
      sur: ["沙克", "米杜", "格兰", "达兰", "图库", "布兰", "斯托", "哈夫", "耶尔", "达姆", "库兰", "瑟夫", "塔尔", "洛姆", "汉德", "芬里"],
    },
  };

  // 无籍：没有姓，只有代号 / 编号
  const VOID_TAGS = ["砾", "烬", "哑", "拾", "缺口", "断线", "空罐", "锈钉", "半截", "十号", "七号", "无灯", "破网", "孤盏", "三手", "失频", "断轨", "空转", "铁皮", "无籍", "空包", "静噪", "折翼", "弃号", "哑弦", "零号", "空号", "断签", "缺页", "静默", "灰罐", "二号", "走线", "空舱", "哑火", "断链", "无主", "旧号"];

  // 出身 → 命名制度（键 = state.js 的 BACKSTORY_DEFS.id）
  const CHILDHOOD_CULTURE = {
    orphan_void: "void",            // 虚空孤儿：没人给姓
    fleet_brat: "roman",            // 舰队子弟：军官世家，三段名
    belt_nomad: "tribal",           // 小行星带游牧：部落
    station_rat: "void",            // 空间站鼠辈：街名
    relic_kid: "tribal",            // 遗迹猎人之后
    corp_heir: "french",            // 财团继承人：旧大陆家族
    defector: "roman",              // 叛逃者：原帝国/联邦军官
    signal_orphan: "void",          // 信号弃儿
    smelter_apprentice: "german",   // 冶炼学徒：工业世家
    salvage_waif: "tribal",         // 拾荒遗孤
    gas_drifter: "spanish",         // 气井游商：商队
    abyss_acolyte: "japanese",      // 深空研习生：研究院体系
    bounty_foundling: "spanish",    // 赏金猎徒：悬赏网络
    settler_scion: "chinese",       // 拓殖农裔：中文移民
    turret_child: "chinese",        // 激光炮手之子
  };
  const DEFAULT_CULTURE = "chinese";

  const pick = (rng, a) => a[Math.floor(rng() * a.length)];
  // 按性别选名字段：女性从 *F 池抽；男性从主池抽并剔除 *F 名单，避免性别与称谓/立绘冲突。
  function giv(rng, C, gender, key) {
    const main = C[key] || [];
    const f = C[key + "F"] || [];
    if (gender === "female" && f.length) return pick(rng, f);
    const pool = f.length ? main.filter(x => f.indexOf(x) < 0) : main;
    return pick(rng, pool.length ? pool : main);
  }

  // 两段式（名·姓）：避免「布尔·尔姆」（叠音）与「布丽·布兰」（同首字）这类读着卡的组合
  function pairName(rng, C, gender) {
    for (let i = 0; i < 4; i++) {
      const g = giv(rng, C, gender, "given");
      const s = pick(rng, C.sur);
      if (g[g.length - 1] === s[0]) continue;
      if (g[0] === s[0]) continue;
      return g + "·" + s;
    }
    return giv(rng, C, gender, "given") + "·" + pick(rng, C.sur);
  }

  function composeName(rng, kind, gender) {
    if (kind === "void") return pick(rng, VOID_TAGS);
    const C = NAME_CULTURES[kind];
    if (!C) return pick(rng, VOID_TAGS);
    switch (C.kind) {
      case "zh": {
        // 姓 + 单字名（62%）/ 姓 + 动作双字（38%）；双字动作名中性不分性别
        const g = rng() < 0.62 ? giv(rng, C, gender, "g1") : pick(rng, C.g2);
        return pick(rng, C.sur) + g;
      }
      case "tri":  return giv(rng, C, gender, "a") + "·" + pick(rng, C.b) + "·" + giv(rng, C, gender, "c");
      case "tri2": {
        // 西班牙：60% 三段（含母姓），40% 两段
        const head = giv(rng, C, gender, "a") + "·" + pick(rng, C.b);
        return rng() < 0.6 ? head + "·" + pick(rng, C.c) : head;
      }
      case "pair": return pairName(rng, C, gender);
      case "german": {
        // 45% 带中名 → 三段（中名不与本名重复）
        const g = giv(rng, C, gender, "given");
        const s = pick(rng, C.sur);
        const m = pick(rng, C.mid);
        return (rng() < 0.45 && m !== g) ? g + "·" + m + "·" + s : g + "·" + s;
      }
      case "jp":   return pick(rng, C.sur) + giv(rng, C, gender, "given");
      default:     return pairName(rng, C, gender);
    }
  }

  // 名册去重：used 可为 Array（就地追加）或 Set；缺省则不查。
  function isTaken(used, n) {
    if (!used) return false;
    if (typeof used.has === "function") return used.has(n);
    return used.indexOf(n) >= 0;
  }
  function remember(used, n) {
    if (!used) return;
    if (typeof used.add === "function") used.add(n);
    else if (typeof used.push === "function") used.push(n);
  }

  // opts 可省略（老调用点 makeName(rng) 仍可用，走内星区中文）
  //   opts.childhood = BACKSTORY_DEFS.id → 决定命名制度
  //   opts.culture   = 直接指定制度（探针 / debug 用）
  //   opts.used      = 名册已用名字（数组就地追加 / Set 直接 add）
  //   opts.gender    = "female" | "male"：先抽性别再取名，按性别选 *F 名字池（12-01 用户拍板）
  function makeName(rng, opts) {
    const o = opts || {};
    const culture = o.culture || CHILDHOOD_CULTURE[o.childhood] || DEFAULT_CULTURE;
    const gender = o.gender === "female" ? "female" : "male";
    for (let i = 0; i < 24; i++) {
      const n = composeName(rng, culture, gender);
      if (!isTaken(o.used, n)) { remember(o.used, n); return n; }
    }
    // 兜底：池子被抽干（正常名册规模不会发生），追加序号保证不重名
    const base = composeName(rng, culture, gender);
    let k = 2, n = base + " " + k;
    while (isTaken(o.used, n)) { k++; n = base + " " + k; }
    remember(o.used, n);
    return n;
  }

  // 12 种谈吐（仅文案，不参与数值）：每类 8 句（首句 = 旧版固定台词，保留原 ID/原句），共 96 句。
  // 2026-12-15：成员级固定台词 —— 台词 id 存 member.lineId（"<pid>:<i>"），见 lineOf / assignLineFor / ensureLines。
  const PERSONALITIES = [
    { id: "stoic",   name: "沉静", line: "任务结束前，我不会多说一句话。", lines: [
      "任务结束前，我不会多说一句话。", "我听着。", "信号干净，可以走了。", "给我留一盏舷灯。", "坐标收到了。", "这趟我值夜班。", "等回港再说。", "我把返程的航线也标好了。" ] },
    { id: "eager",   name: "热忱", line: "又有活干了？太好了。", lines: [
      "又有活干了？太好了。", "下一班还缺人吗？", "给我也接一路舷窗画面！", "我想第一个看见那颗星。", "这次能让我试试吗？", "我连明天的行李都打好了。", "快看，星图上多了个点！", "回来记得叫我听故事。" ] },
    { id: "grumpy",  name: "冷面", line: "别在我校准火控的时候说话。", lines: [
      "别在我校准火控的时候说话。", "谁又动了我的座椅？", "交班就交班，别唱歌。", "咖啡凉了，简报还没完。", "舱门关好，漏光。", "有事说事，我这儿正忙。", "这频道就不能清静一会儿？", "我的工具，用完放回原位。" ] },
    { id: "witty",   name: "机敏", line: "这星系的风景，抵得上三倍佣金。", lines: [
      "这星系的风景，抵得上三倍佣金。", "迷路？我在给星图挑错。", "返航那段路，我闭着眼都能背。", "星星免费，靠窗得加钱。", "听这动静，食堂又在试菜。", "我赌一杯咖啡，左边更近。", "别眨眼，省得错过我的高光。", "好消息，绕的路也有风景。" ] },
    { id: "loyal",   name: "笃忠", line: "军团在哪，我就在哪。", lines: [
      "军团在哪，我就在哪。", "你们先跃迁，我数完信号再走。", "认得这个呼号，我就找得到家。", "名单再念一遍，还差一个。", "我的返航点一直设在母舰。", "给晚归的人留个泊位。", "换多少艘船，咱们也在一个频道。", "只要你们还在喊，我就会应。" ] },
    { id: "reckless",name: "莽撞", line: "冲就完了，分析留给别人。", lines: [
      "冲就完了，分析留给别人。", "我已经按下去了。", "那条近路看着挺宽。", "先替我留个维修位！", "倒数到三？我以为你说一！", "警报声还挺带劲。", "让我去看看那团光。", "安全带？哦，在这儿。" ] },
    { id: "calm",    name: "持重", line: "先观望，再决策。", lines: [
      "先观望，再决策。", "先把回程的燃料留出来。", "等信号再稳一点。", "把两份读数放一起看看。", "慢半拍，总比返工快。", "别急，窗口还有六分钟。", "听完最后一个人的意见再走。", "备用方案也演一遍吧。" ] },
    { id: "ambitious",name: "野心", line: "我要的不是星币，是名号。", lines: [
      "我要的不是星币，是名号。", "那张星图，迟早会有我的署名。", "下次简报，我坐前排。", "纪录留着，我回来就改。", "把最难的那份给我。", "总有一天，他们会用我的名字命名航线。", "我想让故乡也收得到这道广播。", "现在记住我的呼号，还来得及。" ] },
    { id: "kind",    name: "温厚", line: "新兵犯错，我替他扛。", lines: [
      "新兵犯错，我替他扛。", "先吃点热的，我来接班。", "晕船的话就看远处那颗星。", "别怕，头一趟都这样。", "你歇一会儿，我替你听着。", "我多带了一副手套。", "到港记得报声平安。", "慢慢说，频道里还有人听着呢。" ] },
    { id: "cynical", name: "讥诮", line: "又一个会画饼的老板。", lines: [
      "又一个会画饼的老板。", "上回说的临时安排，现在还在。", "这次的奖金也要下个星系领？", "简报越短，我越担心。", "免费的东西，通常最占货舱。", "又是一次绝对安全的例外。", "好极了，连休息都排上队了。", "我猜预算又花在欢迎横幅上了。" ] },
    { id: "brave",   name: "无畏", line: "炮口对准哪里，我就去哪里。", lines: [
      "炮口对准哪里，我就去哪里。", "我先过去，保持联络。", "要是信号断了，就跟着我的灯。", "总得有人先穿过那片影子。", "别回头，我守着这边。", "我也会怕，照样能上。", "前面那段交给我。", "给我一个坐标就够了。" ] },
    { id: "quiet",   name: "缄默", line: "……（点头）", lines: [
      "……（点头）", "嗯。", "收到。", "……走吧。", "（轻敲两下耳机）", "（把耳机分给你一只）", "（指了指舷窗外）", "（默默让出靠窗的位置）" ] },
  ];
  function personalityById(id) { return PERSONALITIES.find(p => p.id === id) || PERSONALITIES[0]; }

  // ---- 成员级台词（2026-12-15）----
  // 固定个人签名：台词 id 存 member.lineId（"<pid>:<i>"），不随名册重排、不轮播。
  function lineHash(s) { let h = 2166136261 >>> 0; const t = String(s || ""); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function lineList(personalityId) {
    const p = personalityById(personalityId);
    const arr = Array.isArray(p.lines) && p.lines.length ? p.lines : [p.line];
    return arr.map((text, i) => ({ id: p.id + ":" + i, text: text }));
  }
  function lineValid(id) {
    const s = String(id || ""); const k = s.lastIndexOf(":");
    if (k <= 0) return false;
    const pid = s.slice(0, k), idx = Number(s.slice(k + 1));
    const found = PERSONALITIES.find(p => p.id === pid);
    if (!found) return false;
    const arr = Array.isArray(found.lines) && found.lines.length ? found.lines : [found.line];
    return Number.isInteger(idx) && idx >= 0 && idx < arr.length;
  }
  function lineById(id, fallbackPid) {
    const s = String(id || ""); const k = s.lastIndexOf(":");
    if (k > 0 && lineValid(s)) return lineByIdText(s);
    const p = personalityById(fallbackPid);
    return (Array.isArray(p.lines) && p.lines[0]) || p.line || "";
  }
  function lineByIdText(id) {
    const s = String(id || ""); const k = s.lastIndexOf(":");
    const p = personalityById(s.slice(0, k));
    return p.lines[Number(s.slice(k + 1))];
  }
  // 成员台词读取：lineId 缺失/非法/谈吐未知 → 安全回退到该谈吐第 1 句（旧 line 字段）。
  function lineOf(member) {
    if (!member) return personalityById(null).line;
    const p = personalityById(member.personalityId);
    const id = member.lineId;
    if (id) {
      const s = String(id); const k = s.lastIndexOf(":");
      if (k > 0 && s.slice(0, k) === p.id && lineValid(s)) return lineByIdText(s);
    }
    return (Array.isArray(p.lines) && p.lines[0]) || p.line || "";
  }
  // 新成员/候选分配：优先避开 usedIds（同批候选 + 在役）；8 句用尽后选使用次数最少，平局按种子。
  function assignLineFor(member, usedIds) {
    if (!member) return null;
    const p = personalityById(member.personalityId);
    const arr = Array.isArray(p.lines) && p.lines.length ? p.lines : [p.line];
    const all = arr.map((_, i) => p.id + ":" + i);
    const used = Array.isArray(usedIds) ? usedIds : [];
    const avail = all.filter(id => used.indexOf(id) < 0);
    let id;
    if (avail.length) {
      const h = lineHash(String(member.id || "anon") + "|" + p.id + "|line");
      id = avail[h % avail.length];
    } else {
      const counts = all.map(x => used.filter(u => u === x).length);
      const min = Math.min.apply(null, counts);
      const cand = all.filter((x, i) => counts[i] === min);
      const h = lineHash(String(member.id || "anon") + "|" + p.id + "|line2");
      id = cand[h % cand.length];
    }
    member.lineId = id;
    return id;
  }
  // 老成员/旧候选补分配：按谈吐分组、稳定 ID 顺序分配一次；同类第一人保留原句（:0）。
  function ensureLines(list) {
    const arr = Array.isArray(list) ? list.filter(Boolean) : [];
    const byPid = {};
    for (const m of arr) { const p = personalityById(m.personalityId); (byPid[p.id] = byPid[p.id] || []).push(m); }
    for (const pid in byPid) {
      const g = byPid[pid];
      const used = [], missing = [];
      for (const m of g) { if (m.lineId && lineValid(m.lineId) && String(m.lineId).slice(0, String(m.lineId).lastIndexOf(":")) === pid) used.push(m.lineId); else missing.push(m); }
      missing.sort((a, b) => String(a.id || "").localeCompare(String(b.id || "")));
      for (const m of missing) {
        if (!used.length) { m.lineId = pid + ":0"; used.push(m.lineId); }
        else { const id = assignLineFor(m, used); used.push(id); }
      }
    }
    return arr;
  }

  return { makeName, PERSONALITIES, personalityById, NAME_CULTURES, CHILDHOOD_CULTURE, VOID_TAGS,
    lineList, lineById, lineOf, assignLineFor, ensureLines, lineValid };
});
