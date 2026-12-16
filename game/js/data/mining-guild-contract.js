// ================================================================
// 深空星疆 —— Data.MiningGuildContract：第五轮 · 边陲矿业公会专项委托
//   文案正本：DS-势力委托/05-矿业公会专项文案.md
//   规则正本：DS-势力委托/05-专项委托实装.md
//   本文件只放配置与正文；轮换、计数、发奖全在 Engine.MiningGuildContract。
//   ★ 采气篇《给孩子们的穹顶》留在 FUTURE_GAS，本版本不进池。
// ================================================================
(function (root, factory) {
  var mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.MiningGuildContract = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var CONFIG = Object.freeze({
    version: 1,
    factionId: "mining_guild",
    itemKey: "common_ore",
    itemName: "普通原矿",
    target: 20000,
    reward: Object.freeze({ credits: 45000, rep: 180, lp: 12 }),
    sourceTitle: "戈登的通讯",
    sourceCode: "MINING GUILD / FIELD CONTRACT",
    mementoKey: "gordon_whiskey",
    mementoName: "戈登珍藏的威士忌",
    mementoDesc: "瓶身上的生产日期，早于这片矿区的建立。"
  });

  var STORIES = [
    {
      id: "furnace",
      title: "今天的炉子不能停",
      brief: "两艘矿船出了事故，戈登需要补上今天的产量。",
      before: [
        "“你知道一座精炼厂停工一天要亏多少钱吗？”",
        "戈登没等你回答。他低头翻了翻电子账单，嘴里含糊地骂了一句。",
        "“八万六千星币。这还没算那些坐办公室的家伙要扣掉的季度奖金。”",
        "“昨天两艘矿船撞上了同一块小行星。别问我是怎么做到的，我也想知道。”",
        "“矿石你自己留着。把开采记录挂在公会的联产协议下面，我好让调度把明天的配额留给这座厂。”"
      ],
      done: [
        "“嚯，这么多！我得把你的作业记录发给那两个撞船的蠢货看看。”",
        "“钱已经打过去了。下次来矿区，第一杯算我的。”"
      ]
    },
    {
      id: "silent_vein",
      title: "沉默的矿脉",
      brief: "戈登想用一份新采样，核对三十七年前的勘探记录。",
      before: [
        "“三十七年前，我第一次来这片矿区的时候，这里连个像样的导航信标都没有。”",
        "戈登展开一张纸质星图。几条航线被人用铅笔擦了又画，最薄的地方已经透了光。",
        "“我们靠一条富矿脉建起了第一个补给站。后来矿脉枯了，大伙儿也就散了。”",
        "“前几天勘探队又收到了信号。那帮小伙子说是仪器老了。帮我采一批矿，把你们设备的读数传过来，我拿两份数据对一对。”"
      ],
      done: [
        "“仪器没坏。你看，把这两条曲线叠起来……这儿，还有这儿。”",
        "戈登拿起铅笔，在一条褪色的航线尽头添了个圈。",
        "“也许是时候把那座旧补给站修起来了。”"
      ]
    },
    {
      id: "uneven_bet",
      title: "一场不太公平的赌局",
      brief: "隔壁矿区的工头打了个赌。他忘了问戈登请了谁。",
      before: [
        "“隔壁那个老家伙说，他们那帮新人闭着眼睛都能超过我们这个月的开采记录。”",
        "“我告诉他，我们随便找个合作军团就能把他们甩在后头。”",
        "“然后他答应了。”",
        "戈登露出了一个相当灿烂的笑容。",
        "“所以，你最近应该不忙吧？”"
      ],
      done: [
        "“哈哈！你应该看看那家伙的表情！报酬给你打过去了，我还赢了一瓶真正的地球威士忌。”",
        "“什么？分你一半？……我们之前有说过这个吗？”",
        "稍后，补给艇送来一瓶酒。液面恰好停在戈登用记号笔画的横线上。"
      ],
      memento: true
    },
    {
      id: "thirteenth",
      title: "夜班的第十三个人",
      brief: "夜班少了一名矿工，戈登不想再让人顶两个班。",
      before: [
        "“我这班十二个人，食堂每天送十三份夜宵。你猜多出来那份给谁？”",
        "镜头转向更衣柜。柜门上贴着一张婴儿的照片。",
        "“老杜请了陪产假。其他人轮着替他多干一班，回来正好吃两份。昨天有人把勺子插在汤里，坐着睡着了。”",
        "“你帮我把缺的产量补上。我去把那张加班表撕了。”"
      ],
      done: [
        "“今天十二个人，十二份饭。食堂还特地打电话来，问是不是谁辞职了。”",
        "“对了，老杜说孩子取好名了。小满。”"
      ]
    },
    {
      id: "old_wrench",
      title: "一把旧扳手",
      brief: "新采矿机总在半途停转，维修班需要一份正常运行的数据。",
      before: [
        "“维修班说机器没问题，厂家说操作员没问题。挺好，看来停机是矿石的责任。”",
        "戈登把一把磨秃了的扳手搁在桌上。",
        "“劳驾，照常采一批矿。把钻头负载和冷却泵的读数一起发过来。厂家只给了我一张平均值表，我想看看每次起钻的头几秒。”"
      ],
      done: [
        "“找到了。泵比钻头晚启动四秒，平均下来当然什么毛病也没有。”",
        "“厂家问我能不能把那把扳手从保修申请里撤掉。我说，等你们先把那四秒撤掉。”"
      ]
    }
  ];

  var FUTURE_GAS = [{
    id: "children_dome",
    title: "给孩子们的穹顶",
    brief: "采气开放后启用；本版本不进采矿轮换池。",
    before: [
      "“七号采矿站要给居住区造一个人工穹顶。那里的孩子已经有两年没见过天空了。”",
      "“合金凑齐了，还差一批工业气体做气密测试。你们下次采气时，能让工程队接一下采样管吗？”",
      "“我从维修经费里挪了一点出来。这事儿别告诉财务。”"
    ],
    done: [
      "“测试通过了。”",
      "戈登发来一张照片。几个孩子坐在尚未完工的穹顶下，仰头望着投影出来的蓝天。",
      "“他们问我，那些白色的东西是什么。”",
      "“我告诉他们，那叫云。”"
    ],
    memento: false
  }];

  function storyById(id) {
    for (var i = 0; i < STORIES.length; i++) if (STORIES[i].id === id) return STORIES[i];
    for (var j = 0; j < FUTURE_GAS.length; j++) if (FUTURE_GAS[j].id === id) return FUTURE_GAS[j];
    return null;
  }
  function ids() { return STORIES.map(function (s) { return s.id; }); }

  return {
    CONFIG: CONFIG,
    STORIES: STORIES,
    FUTURE_GAS: FUTURE_GAS,
    STORY_IDS: ids(),
    storyById: storyById
  };
});
