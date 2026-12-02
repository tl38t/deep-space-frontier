// ================================================================
// 深空星疆 —— Narrative.MiningEvents：NPC 采矿突发事件（2026-12-01 用户细化稿）
// ----------------------------------------------------------------
// 接入 Narrative.registerEvents，事件 schema 与 events.js 完全一致。
// 分档：tier normal/rare/ultra → 抽取概率 60%/30%/10%，档内等概率（见 narrative/events.js TIERS）。
// 成功率：chanceFrom "miningEff" 走 p = 2t - t² 凹曲线，t = 采矿效率/门槛，门槛处精确 100%。
// 门槛 400/600 按用户拍板保留（1 代采矿效率倍率可叠至数百上千）。
// 资源口径：基础铁材 → fe_alloy（标准钛材）；随机驱逐舰组件 → 三种独立键等概率抽一种。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Narrative = window.NSK.Narrative || {};
    window.NSK.Narrative.MiningEvents = mod;
    const N = window.NSK.Narrative;
    if (N && N.registerEvents) N.registerEvents(mod.EVENTS);
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Narrative = root.NSK.Narrative || {};
    root.NSK.Narrative.MiningEvents = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const INDUSTRIAL = { shipType: "industrial_capital" };
  // 呼叫支援（00 海盗）：工业旗舰 + 舰基在 1 跳以内，或同星系正在战斗。用户 12-01 澄清「母舰」= 舰基。
  const INDUSTRIAL_SUPPORT = { shipType: "industrial_capital", baseSupport: true };

  const EVENTS = [
    // ---------------- 普通 60% ----------------
    {
      id: "mine_rich_asteroid", activity: "mine", tier: "normal", weight: 1,
      title: "富矿小行星",
      lines: [
        "[触发Npc名]在采矿的过程中发现了一颗富矿小行星！",
        "这可是一项意外之喜，运气差一些的宇宙矿工，恐怕一个月也碰不上一回。富矿小行星矿石的纯度比起普通小行星会高出30%~50%，其核心甚至纯度还会更高一些。但其外表与普通小行星看上去并无不同，只有在采矿激光剥开外部岩层后才能分辨其区别。",
        "但说起来，银河泛娱乐网上前前后后涌现过林林总总几十种或者免费或是付费的课程，专门教授如何从亿万颗小行星中准确地找出富矿小行星。说实话，绝大部分头脑清醒的人都会对之嗤之以鼻——真要有准确锁定富矿小行星的办法，恐怕也只会在联邦那些超级矿业公司里流传……",
        "不过，或许，只是说或许，那几十种异想天开的锁定富矿办法，也是矿业公司的烟雾弹策略？只为掩盖其实早已被公布出来的真正屠龙之法？",
        "说回富矿小行星的事情，要不要就这样稳定开采外层的矿石？还是放弃外层矿石，直接钻入核心，寻找可能存在的更高纯度的矿石？",
      ],
      options: [
        { label: "稳妥起见……", dels: { minutesOfOre: 10, minutesBonus: { trait: "vein_guide", mult: 1.15 }, title: "富矿小行星 · 稳妥开采", lines: ["外层矿石稳定入账，相当于额外 10 分钟开采量。"] } },
        { label: "钻入核心！", chanceFrom: "miningEff", chanceCap: 400,
          success: { minutesOfOre: 60, title: "富矿小行星 · 直取核心", lines: ["核心纯度远超预期，额外获得 60 分钟开采量的矿石。"] },
          fail: { title: "富矿小行星 · 核心品位不及预期", lines: ["钻探落空，外层矿石也已散失。"] } },
      ],
    },
    {
      id: "mine_rubble_shower", activity: "mine", tier: "normal", weight: 1,
      title: "碎石雨",
      lines: [
        "当[触发Npc名]在[所在星系名]采矿的时候，附近的两颗小行星在尾流的扰动下发生了碰撞！",
        "剧烈但无声的碰撞霎时在宇宙中散出一蓬岩石碎片构成的雨幕，其中大部分都是朝着[触发Npc名]所在的位置而来。小型的岩石碎末应该能依靠护盾挡下，但大型的碎块很可能对船体造成损伤，如果恰好击中引擎舱的话……",
        "不巧的是，[触发Npc名]十分钟前才挑准了这个矿石小行星富集的位置放下锚点，采矿激光也就将将预热完毕准备开工，如果现在紧急避让再重新挑选位置的话，今天这一上午恐怕就都白忙活了……",
      ],
      options: [
        { label: "紧急避让", dels: { debuff: { kind: "miningEff", mult: 0.8, durationSec: 1800 }, title: "碎石雨 · 避让", lines: ["[触发Npc名]获得 30min 的采矿效率降低 20%。"] } },
        { label: "拼一枪！", chanceFrom: "skillLevel", skill: "defense", chanceCap: 80,
          success: { title: "碎石雨 · 有惊无险", lines: ["碎石擦着护盾掠过，采矿作业一寸未停。"] },
          fail: { debuff: { kind: "miningEff", mult: 0.8, durationSec: 1800 }, damageFrac: 0.25, title: "碎石雨 · 船体受损", lines: ["大型碎块击中船体，舰船需维修，且[触发Npc名]获得 30min 的采矿效率降低 20%。"] } },
        { label: "此事平平无奇（要求使用工业旗舰）", require: INDUSTRIAL,
          dels: { title: "碎石雨 · 不值一提", lines: ["工业旗舰的护盾把碎石雨挡了个干净，无事发生。"] } },
        { label: "护盾功率最大！（要求词条·铁壁）", require: { trait: "iron_wall" },
          dels: { title: "碎石雨 · 硬顶", lines: ["护盾推到最大功率，大型碎块全数弹开，无事发生。"] } },
      ],
    },
    {
      id: "mine_dust_storm", activity: "mine", tier: "rare", weight: 1,
      title: "尘埃静电风暴",
      lines: [
        "[触发Npc名]在[所在星系名]的小行星带中发现了一颗富矿矿脉显于表面的特大号小行星，只需要用矿船上的扫描仪简单一扫，就能发现其矿石纯度能达到普通矿石的140%左右——矿石纯度高，矿脉体积大，就意味着不仅收入不菲，还可以锚在原地一整天都不用挪窝。",
        "捡漏的喜悦让[他/她]无视了仪器的警告，没有注意到自己实际已经进入了强磁场临界区域。[他/她]兴致勃勃地停船锚定，将采矿激光对准了小行星表面的富矿矿脉，便放倒驾驶座打起了盹。",
        "采矿激光在运行过程中激发大量矿石粉尘，粉尘在强磁场的作用下穿透护盾，覆盖了船体。",
        "等[触发Npc名]醒来的时候，[他/她]的[当前绑定船名]整个表面都被金属粉尘来了一次狠狠地抛光，这下钱包可惨咯。",
      ],
      options: [
        { label: "该死！", dels: { deltas: { credits: -50000 }, fuelDelta: -3000, title: "尘埃静电风暴 · 抛光账单", lines: ["扣除星币 50000，燃料 3000（最多扣减至 0）。"] } },
      ],
    },
    {
      id: "mine_pirates", activity: "mine", tier: "normal", weight: 1,
      title: "宇宙海盗",
      lines: [
        "当[触发Npc名]在[所在星系名]采矿的时候，三艘驱逐舰组成的宇宙海盗自一颗大型小行星后出现，飞快地朝已经下锚的[触发Npc名]逼近过来。",
        "时机对海盗及其有利，看样子他们已经在小行星带埋伏了许久，而[触发Npc名]正是他们等待了许久的猎物。采矿船固然不如货舰那么值钱，但在采矿中几乎会一直保持原位不动的采矿船也是更容易得手的猎物，采矿激光器拿到黑市去倒卖也会是一笔不小的收入——当然，如果矿船的主人愿意投降，能收获一架完好的矿船那更能大赚一笔。",
        "所以，来者不善啊……",
      ],
      options: [
        { label: "拔锚逃走", chanceFrom: "skillLevel", skill: "piloting", chanceCap: 50,
          success: { pilotXp: 10000, title: "宇宙海盗 · 甩脱追兵", lines: ["成功无视发生，额外获得 10000 驾驶经验。"] },
          fail: { debuff: { kind: "miningEff", mult: 0, durationSec: 1200 }, title: "宇宙海盗 · 被堵住了", lines: ["扣除 20min 采矿所得（停收，不扣库存）。"] } },
        { label: "用采矿激光反击！（要求激光等级 60 以上）", require: { skill: "combatLaser", min: 60 },
          chanceFrom: "skillSum", skills: ["combatLaser", "mining"], chanceCap: 160, backstoryBonus: { fleet_brat: 0.3 },
          success: { deltas: { credits: 30000 }, title: "宇宙海盗 · 激光退敌", lines: ["成功获取星币 30000。"] },
          fail: { debuff: { kind: "miningEff", mult: 0, durationSec: 1200 }, title: "宇宙海盗 · 反击失利", lines: ["扣除 20min 采矿所得（停收，不扣库存）。"] } },
        { label: "哦？（要求使用工业旗舰）", require: INDUSTRIAL,
          dels: { deltas: { credits: 30000 }, title: "宇宙海盗 · 不构成威胁", lines: ["三艘驱逐舰在工业旗舰面前根本不够看，获取星币 30000。"] } },
      ],
    },
    {
      id: "mine_old_prospector", activity: "mine", tier: "normal", weight: 1,
      title: "老矿工的遗物",
      lines: [
        "在[所在星系名]的小行星带里，[触发Npc名]正驾驶着[他/她]的[当前绑定船名]寻觅着合适的采矿位置。只可惜今天运气不怎么好，这附近的小行星都有明显被开采过的痕迹，或许应该做一次短跃迁，跳到环带的另一边去，但这又要花掉不少燃料……",
        "[他/她]绕过一颗明显已经被采集一空的小行星，却见得眼前出现了一艘严重破损，且明显已经废弃许久的采矿船。",
        "[触发Npc名]绕着残骸飞了一圈，那艘船的驾驶仓连同正面的采矿激光器一同被砸了个粉碎，大约是飞船失控撞上了小行星，驾驶员显然是没能活下来。",
        "根据船身上的标记，船只应该是属于[随机派系名]，如果能把这个事情告知他们，或许能获得一些奖励，但似乎也可以……",
      ],
      options: [
        { label: "通知[派系名]", dels: { repFaction: "random", repAmount: 60, title: "老矿工的遗物 · 物归原主", lines: ["获得[派系名] 60 声望。"] } },
        { label: "拆解船只，拿走能用的东西", dels: { randomComp: 5, title: "老矿工的遗物 · 拆解", lines: ["获取随机驱逐舰组件 x5。"] } },
        { label: "能拿走的全拿走（要求出身·拾荒遗孤）", require: { backstory: "salvage_waif" },
          dels: { randomComp: 5, deltas: { cargo_S: 5 }, title: "老矿工的遗物 · 一件不留", lines: ["连舱壁里的线束都没放过：随机驱逐舰组件 x5，货柜 S x5。"] } },
      ],
    },

    // ---------------- 稀有 30% ----------------
    {
      id: "mine_high_purity_asteroid", activity: "mine", tier: "rare", weight: 1,
      title: "高纯富矿小行星",
      lines: [
        "[触发Npc名]在采矿的过程中发现了一颗高纯富矿小行星！",
        "这可真是中大奖了，相比起普通富矿小行星，高纯富矿小行星更称得上是可遇而不可求。运气差一些的宇宙矿工，挖上十年八年的矿恐怕都遇不上一回。",
        "高纯富矿小行星相对于普通富矿小行星，区别不仅在于其纯度比起普通小行星会高出100%~140%，更在于其核心几乎肯定存在更稀有的矿物。要不要就这样稳定开采外层的矿石？还是放弃外层矿石，直接钻入核心，寻找可能存在的更高纯度的矿石？",
      ],
      options: [
        { label: "稳妥起见……", dels: { minutesOfOre: 30, minutesBonus: { trait: "vein_guide", mult: 1.15 }, title: "高纯富矿 · 稳妥开采", lines: ["100% 额外获得 30min 开采量的矿石。"] } },
        { label: "钻入核心！", chanceFrom: "miningEff", chanceCap: 600,
          success: { minutesOfOre: 30, randomAdvancedOre: 15, title: "高纯富矿 · 直取核心", lines: ["额外获得 30min 开采量的矿石 + 15min 开采量的随机高级矿石。"] },
          fail: { title: "高纯富矿 · 钻探落空", lines: ["核心崩解，外层矿石也没能留下。"] } },
      ],
    },
    {
      id: "mine_pirates_lowsec", activity: "mine", tier: "rare", weight: 1, secLevels: ["0.4-0.3"],
      title: "宇宙海盗 · 低安",
      lines: [
        "当[触发Npc名]在[所在星系名]采矿的时候，三艘巡洋舰与数艘驱逐舰组成的宇宙海盗自一颗大型小行星后出现，飞快地朝已经下锚的[触发Npc名]逼近过来。",
        "时机对海盗及其有利，看样子他们已经在小行星带埋伏了许久，而[触发Npc名]正是他们等待了许久的猎物。采矿船固然不如货舰那么值钱，但在采矿中几乎会一直保持原位不动的采矿船也是更容易得手的猎物，采矿激光器拿到黑市去倒卖也会是一笔不小的收入——当然，如果矿船的主人愿意投降，能收获一架完好的矿船那更能大赚一笔。",
        "所以，来者不善啊……",
      ],
      options: [
        { label: "拔锚逃走", chanceFrom: "skillLevel", skill: "piloting", chanceCap: 70,
          success: { pilotXp: 100000, title: "低安海盗 · 甩脱追兵", lines: ["成功无视发生，额外获得 100000 驾驶经验。"] },
          fail: { debuff: { kind: "miningEff", mult: 0, durationSec: 1200 }, title: "低安海盗 · 被堵住了", lines: ["扣除 20min 采矿所得（停收，不扣库存）。"] } },
        { label: "用采矿激光反击！（要求激光等级 60 以上）", require: { skill: "combatLaser", min: 60 },
          chanceFrom: "skillSum", skills: ["combatLaser", "mining"], chanceCap: 200, backstoryBonus: { fleet_brat: 0.3 },
          success: { deltas: { credits: 30000 }, title: "低安海盗 · 激光退敌", lines: ["成功获取星币 30000。"] },
          fail: { debuff: { kind: "miningEff", mult: 0, durationSec: 1200 }, title: "低安海盗 · 反击失利", lines: ["扣除 20min 采矿所得（停收，不扣库存）。"] } },
        { label: "哦？（要求使用工业旗舰）", require: INDUSTRIAL,
          dels: { deltas: { credits: 250000 }, title: "低安海盗 · 不构成威胁", lines: ["获取星币 250000。"] } },
      ],
    },

    // ---------------- 罕见 10% ----------------
    {
      id: "mine_pirates_null", activity: "mine", tier: "ultra", weight: 1, secLevels: ["0.2-0.1", "0.0"],
      title: "宇宙海盗 · 00区",
      lines: [
        "当[触发Npc名]在[所在星系名]采矿的时候，三艘战列舰与数艘辅助舰船组成的宇宙海盗自一颗大型小行星后出现，飞快地朝已经下锚的[触发Npc名]逼近过来。",
        "你实在不知道战列舰这样的船体为何没有被你的扫描仪探查到，但现在显然不是追究出产方责任的时候了。",
        "时机对海盗及其有利，看样子他们已经在小行星带埋伏了许久，而[触发Npc名]正是他们等待了许久的猎物。采矿船固然不如货舰那么值钱，但在采矿中几乎会一直保持原位不动的采矿船也是更容易得手的猎物，采矿激光器拿到黑市去倒卖也会是一笔不小的收入——当然，如果矿船的主人愿意投降，能收获一架完好的矿船那更能大赚一笔。",
        "所以，来者不善啊……",
      ],
      options: [
        { label: "拔锚逃走", chanceFrom: "skillLevel", skill: "piloting", chanceCap: 90,
          success: { pilotXp: 300000, title: "00区海盗 · 甩脱追兵", lines: ["成功无视发生，额外获得 300000 驾驶经验。"] },
          fail: { debuff: { kind: "miningEff", mult: 0, durationSec: 1200 }, title: "00区海盗 · 被堵住了", lines: ["扣除 20min 采矿所得（停收，不扣库存）。"] } },
        { label: "呼叫支援（要求工业旗舰，舰基 1 跳内或同星系交战中）", require: INDUSTRIAL_SUPPORT,
          dels: { deltas: { credits: 500000 }, title: "00区海盗 · 支援抵达", lines: ["获取星币 500000。"] } },
      ],
    },
    {
      id: "mine_pirate_depot", activity: "mine", tier: "ultra", weight: 1,
      kind: "chain", chain: { next: "mine_pirate_depot_2a", delaySec: 3600 },
      title: "废弃海盗补给站",
      lines: [
        "因为一次小小的跃迁失误，[触发Npc名]不小心偏离了选定的采矿区域，跃迁到了[所在星系名]人迹罕至的小行星带深处。",
        "略略查看了周围小行星内矿石的纯度，[他/她]失望地摇了摇头，没人来这地方采矿果然是有道理的，在这种地方采上一天的矿大约比不过别的地方半天。",
        "正当打算再次跃迁离开的时候，扫描仪突然扫到了一个奇怪的信号。抱着来都来了干脆给自己放天假的心态，[他/她]驾着船来到了信号源头，竟赫然是一栋建设在大型小行星上的永久建筑。建筑隐藏得很好，只可惜似乎已经被废弃，否则应该也不会这么轻易地被一艘采矿船发现。",
        "这有些勾起了[触发Npc名]的兴趣。",
      ],
      options: [
        { label: "呃，还是工作比较重要。", dels: { title: "废弃海盗补给站 · 路过", lines: ["无事发生。"] } },
        { label: "拆掉可见建筑吧。", dels: { deltas: { fe_alloy: 300 }, fuelDelta: -100, title: "废弃海盗补给站 · 拆解", lines: ["消耗燃料 100，获取基础铁材（标准钛材）300。"] } },
        { label: "来都来了，进去看看吧。", chainNext: true, dels: { title: "废弃海盗补给站 · 深入", lines: ["一小时后触发后续事件。"] } },
      ],
    },
    {
      id: "mine_pirate_depot_2a", activity: "mine", chainOnly: true, weight: 0,
      title: "废弃海盗补给站 · 二",
      lines: [
        "[触发Npc名]穿着太空服，拿着一柄防身用的气泵射钉枪，关闭背包的喷射器，缓缓飘进了破旧的建筑物。",
        "[他/她]花了数个小时时间，将整个设施上上下下仔细转了一圈。这个设施有明确的生活区、仓库、以及两个秘密泊位。根据经验判断，这里大约应该是某个势力的秘密补给站。再考虑到那些规格不一的设备，生活区中毫无协调性可言的破烂家具，海盗的可能性最大。",
        "建筑物内部的陈设已经很是破败了，显然距离建筑物的主人们离开已经过去了不少时间。而且此地的原主人明显是有计划地放弃了这里，能搬走的东西大约都已经搬走了，不能搬走的东西也基本被砸了个粉碎。",
        "很遗憾，没能找到太多有用的东西……要不干脆把这儿拆了泄愤吧？",
      ],
      options: [
        { label: "算了吧，今天算我倒霉", dels: { title: "废弃海盗补给站 · 空手而归", lines: ["无事发生。"] } },
        { label: "拆！", dels: { deltas: { fe_alloy: 100 }, fuelDelta: -100, title: "废弃海盗补给站 · 泄愤", lines: ["消耗燃料 100，获取基础铁材（标准钛材）100。"] } },
      ],
    },
  ];

  return { EVENTS };
});
