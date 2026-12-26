// ================================================================
// 深空星疆 —— Data.StrategicContract：第七轮 · 联邦海军战略合约《黎明之前》
//   规则正本：DS-势力委托/07-战略合约实装.md
//   文案正本：DS-势力委托/07-黎明之前.md
//   本文件只放配置与完整通讯正文；周额度 / 三阶段推进 / 资产扣除 / 奖励在引擎。
// ================================================================
(function (root, factory) {
  var mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.StrategicContract = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var CONFIG = Object.freeze({
    version: 1,
    factionId: "fed_navy",
    contractId: "dawn_before",
    sourceTitle: "战略合约 · 黎明之前",
    sourceCode: "FEDERAL NAVY / STRATEGIC CONTRACT",
    signer: "维尔海姆提督",
    signerTitle: "舰队作战参谋部",
    requiredReputation: 3800,
    requiredPermit: "frontier",
    quotaKind: "strategic",
    reward: Object.freeze({ credits: 1200000, rep: 1200, lp: 150 }),
    mementoKey: "navy_patrol_letter",
    mementoName: "第七巡逻队的感谢信",
    mementoDesc: "六十一个不同的签名，挤满了这张薄薄的电子纸。",
    stages: [
      {
        id: 1, key: "stage1", title: "被遗忘的仓库",
        brief: "前线仓库已被搬空。交付指定弹药和燃料，让救援舰队能够出发。",
        demands: [
          { kind: "resource", item: "ammo_laser", qty: 20000, label: "T1 聚能弹药" },
          { kind: "resource", item: "fuel", qty: 500, label: "燃料" }
        ],
        objectives: null
      },
      {
        id: 2, key: "stage2", title: "没有编号的舰队",
        brief: "为救援队交付指定驱逐舰、武器和防御装备。",
        demands: [
          { kind: "ship", item: "raylight", qty: 5, label: "雷光级" },
          { kind: "equipment", item: "t1_small_laser", qty: 10, label: "小型激光炮 I" },
          { kind: "equipment", item: "shield_ext_small", qty: 10, label: "小型护盾扩展" }
        ],
        objectives: null
      },
      {
        id: 3, key: "stage3", title: "仍有人在等待",
        brief: "完成低安清剿和指定死亡空间作战，掩护救援舰队撤离。",
        demands: [],
        objectives: {
          lowSecKills: 500,
          dsBand3Clears: 5,
          lowSecKillsLabel: "低安区域普通据点击杀",
          dsBand3ClearsLabel: "完整通关低安（0.4～0.3）4/10 死亡空间"
        }
      }
    ]
  });

  // 章节键：prologue / stage1 / stage1Done / stage2 / stage2Done / stage3 / stage3Done / final
  var CHAPTERS = [
    {
      id: "prologue", title: "序章 · 失联的第七巡逻队",
      brief: "标准时间03时17分，联邦海军第七巡逻队在例行巡航中失去联系。最后一段通讯只有十二秒。",
      body: [
        "标准时间03时17分，联邦海军第七巡逻队在例行巡航中失去联系。最后一段通讯只有十二秒。",
        "「……数量远超预期……」",
        "「……他们知道我们的航线……」",
        "「……不要派遣救援……」",
        "随后，频道里只剩下电磁杂音。六小时后，维尔海姆提督接入了你的私人频道。",
        "“指挥官，第七巡逻队共有十二艘舰船，四百一十六名舰员。截至目前，没有一艘返回。”",
        "“海军主力正在其他星域执行任务。我们手里还有人，有一处封存的仓库，也有一条能避开伏击区的航线。”",
        "“我需要您的帮助。在黎明到来之前。”"
      ]
    },
    {
      id: "stage1", title: "第一阶段 · 被遗忘的仓库",
      brief: "前线仓库已被搬空。交付指定弹药和燃料，让救援舰队能够出发。",
      body: [
        "“距离事发地点最近的补给站已经裁撤了三年。按后勤部门的记录，那里储存着足够一支分舰队用两个月的物资。”",
        "“先遣队打开了仓库。”",
        "“里面什么都没有。”",
        "提督摘下眼镜，捏了捏鼻梁。",
        "“那批物资去了哪里，我会查清楚。眼下，我得让下一支舰队带着足够的弹药出发。”"
      ]
    },
    {
      id: "stage1Done", title: "第一阶段 · 交付后",
      brief: "物资清点完毕，运输舰已经出发。",
      body: [
        "“物资清点完毕，运输舰已经出发。”",
        "“还有一件事。最后一批库存是在巡逻队失联前两天被运走的。”",
        "“使用的是海军内部授权。”"
      ]
    },
    {
      id: "stage2", title: "第二阶段 · 没有编号的舰队",
      brief: "为救援队交付指定驱逐舰、武器和防御装备。",
      body: [
        "“从现在起，我们之间的通讯不再经过海军公共网络。”",
        "“有人提前知道巡逻队的航线，又有人清空了补给站。如果我现在申请调舰，那个人就会知道我们打算从哪里进去。”",
        "“我需要一支没有编号、没有服役记录，也不会出现在调度名单上的舰队。”"
      ]
    },
    {
      id: "stage2Done", title: "第二阶段 · 交付后",
      brief: "舰队已经完成装配。三十七名军官自愿参加行动。",
      body: [
        "“舰队已经完成装配。三十七名军官自愿参加行动。他们都知道，如果行动失败，联邦可能不会承认他们的存在。”",
        "“没有人退出。”",
        "一名通讯员俯身向提督说了几句话。",
        "“指挥官，我们刚刚收到了一段新的信号。来自第七巡逻队。”"
      ]
    },
    {
      id: "stage3", title: "第三阶段 · 仍有人在等待",
      brief: "完成低安清剿和指定死亡空间作战，掩护救援舰队撤离。",
      body: [
        "通讯频道里传来断断续续的呼吸声。",
        "「这里是……第七巡逻队……」",
        "「我们还有……六十三人……」",
        "「生命维持系统预计……九小时……」",
        "提督按停了录音。",
        "“他们躲进了一处废弃的空间设施。敌人正在搜索最后几个舱室。”",
        "“我们的舰队负责接应幸存者。请您为他们打开一条回家的路。”"
      ]
    },
    {
      id: "stage3Done", title: "第三阶段 · 作战完成后",
      brief: "救援舰队已经返回。六十一人生还。",
      body: [
        "“救援舰队已经返回。”",
        "“六十一人生还。”",
        "“另外两名舰员在救援队抵达前，将最后的氧气让给了伤员。”",
        "“他们的名字已经被记录下来。”"
      ]
    },
    {
      id: "final", title: "终章 · 黎明之后",
      brief: "行动结束四十八小时后，联邦海军发布了一份简短的官方通告。",
      body: [
        "行动结束四十八小时后，联邦海军发布了一份简短的官方通告。",
        "「第七巡逻队在例行巡航中遭遇袭击。经各方努力，部分失联人员已被成功救回。相关调查仍在进行。」",
        "整篇通告没有提到你的军团。",
        "当天晚些时候，你收到一封来自私人频道的邮件。附件是一张六十一人共同签署的电子感谢信。",
        "“有些事情不会被写进历史，指挥官。”",
        "“但总有人会记得。”",
        "“联邦海军欠您一份人情。”",
        "“我个人也是。”"
      ]
    }
  ];

  var CHAPTER_IDS = CHAPTERS.map(function (c) { return c.id; });
  var ORDER = { prologue: 0, stage1: 1, stage1Done: 2, stage2: 3, stage2Done: 4, stage3: 5, stage3Done: 6, final: 7 };

  function chapterById(id) {
    for (var i = 0; i < CHAPTERS.length; i++) if (CHAPTERS[i].id === id) return CHAPTERS[i];
    return null;
  }
  function stageByNum(n) {
    for (var i = 0; i < CONFIG.stages.length; i++) if (CONFIG.stages[i].id === Number(n)) return CONFIG.stages[i];
    return null;
  }

  return {
    CONFIG: CONFIG,
    CHAPTERS: CHAPTERS,
    CHAPTER_IDS: CHAPTER_IDS,
    CHAPTER_ORDER: ORDER,
    chapterById: chapterById,
    stageByNum: stageByNum
  };
});
