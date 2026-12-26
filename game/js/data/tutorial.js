// ================================================================
// 深空星疆 —— Data.Tutorial：新手引导任务文案（单一真相源）
// ----------------------------------------------------------------
// 新手任务与中级教程：采矿 → 冶炼 → 行星开发 → 船只总装 → 探索 → 科技研究 → 战斗入门。
// 台词中的 {ore}/{alloy}/{system} 是显示名占位，展示层按真源解析：
//   {ore}    = Data.Resources.meta("fe_ore").name
//   {alloy}  = Data.Resources.meta("fe_alloy").name
//   {system} = 当前母舰所在星系名（state.base.nodeId → StarMap.nodeById().name）
// 展示层同时兼容老存档里已固化的旧字面：原矿名 / 旧合金名 / 方括号星域名占位。
//
// line.type:
//   "ai"    F.I.O.N.A 发言（左气泡，带头像）
//   "act"   动作/场景描写（居中斜体）
//   "task"  任务目标提示（右气泡，暖色）
// step:
//   { key, label, max }  key 对应 state.tutorial.progress 的 ASCII 键
//   完成判定全部走真实事件：Engine.Tutorial.record(state, key, amount)
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.Tutorial = mod;   // 命名子键，禁 flat assign
  }
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const L = (type, text) => ({ type: type, text: text });

  const tutorial = {
    version: 17,
    chapters: [
      {
        id: "mining", title: "新手任务：采矿", icon: "⛏", path: "星系 → 小行星带",
        lines: [
          L("ai", "您好，指挥官，我是F.I.O.N.A，接下来我将对您进行拓殖的系列培训。"),
          L("act", "[女性模样的AI投影露出一个标准的笑容]"),
          L("ai", "首先，我们现在所在的位置是{system}星系，这里隶属联邦拓殖公社管辖，在这里进行拓殖活动的风险较低，但相对应的，产出也较为贫瘠。"),
          L("ai", "拓殖公社将星系分成了不同的安全等级，安全等级越低，风险越高，但产出也越丰富，而且有些资源仅在低安等地区出产。"),
          L("ai", "如果您想要进入低安等地区，请向拓殖公社申请，并签署风险协议。"),
          L("act", "[AI投影闪动了两下]"),
          L("ai", "我们开始拓殖的第一步吧，俗话说——{ore}是宇宙的基石。"),
          L("ai", "我们需要您派遣船只前往{system}星系的小行星带，采集10个{ore}。"),
          L("task", "目标：采集 10 个{ore}（0/10）"),
          L("ai", "您军团母舰的位置会显示在星图上，如要前往其他星系，可以选择“跃迁”，消耗燃料跳跃至目标星系。"),
          L("ai", "然后您可以点击星系标签，进入查看星系的具体情况。您曾经探索过的星系将被记录，您可以随时在星图中查看具体情况。"),
          L("ai", "通过右上角的团员列表，可以随时确认其是否处于空闲状态"),
          L("ai", "点击星系中的小行星带，点击{ore}，填选采集次数，即可开始采集。")
        ],
        steps: [{ key: "ore", label: "采集 10 个{ore}", max: 10,
          target: { kind: "body", bodyKind: "belt", resourceId: "fe_ore" } }],
        reward: { resources: { fe_ore: 20 } },
        doneLines: [
          L("act", "[F.I.O.N.A朝你微微欠身致意。]"),
          L("ai", "恭喜您完成了拓殖的第一步，接下来我们进入冶炼相关培训。")
        ]
      },
      {
        id: "refine", title: "新手任务：冶炼", icon: "🔥", path: "舰基 → 舱段布局 → 精炼环",
        lines: [
          L("act", "[F.I.O.N.A的投影闪动了两下]"),
          L("ai", "指挥官，之前采集到的矿石不能直接用于工业生产中。"),
          L("ai", "接下来要将矿石冶炼为矿材，请您进入您的母舰界面。"),
          L("ai", "在您母舰舱段的部署界面中，您可以在这里调整各个舱段的布置位置。但现在请您先点开已经安装完成的精炼环。"),
          L("ai", "精炼环可以自动运行，但在经验丰富的军团成员的操作下显然效率会高得多，您可以为精炼环指定一名操作人。"),
          L("ai", "您可以在精炼环中将之前的{ore}冶炼为{alloy}，在冶炼过程中，被指派到该舱段的军团成员也将获得冶炼经验。"),
          L("task", "目标：指定操作人 · 冶炼 10 个{alloy}")
        ],
        reward: { resources: { fe_alloy: 20 } },
        steps: [
          { key: "operator", label: "为精炼环指定一名操作人", max: 1,
            target: { kind: "baseModule", moduleType: "smelt", stage: "assign" } },
          { key: "smelt", label: "冶炼 10 个{alloy}", max: 10,
            target: { kind: "baseModule", moduleType: "smelt", stage: "produce" } }
        ],
        doneLines: [
          L("act", "[F.I.O.N.A朝你微微欠身致意。]"),
          L("ai", "恭喜您完成了拓殖的第二步，接下来我们进入行星开发相关培训。")
        ]
      },
      {
        id: "planet", title: "新手任务：行星开发", icon: "🪐", path: "星系 → 行星",
        lines: [
          L("act", "[F.I.O.N.A面色变得有些严肃。]"),
          L("ai", "指挥官，星系中除了小行星带，各个星球中液蕴含着宝贵的资源，接下来请您进入星系界面。"),
          L("ai", "这里可以看到星系内的所有行星，每种行星会生产不同行星资源，很难在同一个星系中获取所有行星资源。"),
          L("ai", "点击行星上的「部署采集装置」，产出会暂存在该行星，记得手动回收。"),
          L("ai", "等待行星资源自动生产，再打开该行星点击「回收」。"),
          L("task", "目标：布置采集基地 · 收取行星资源")
        ],
        reward: { resources: { fe_alloy: 82, ni_alloy: 13, planet_lava: 9, planet_gas: 9 } },
        steps: [
          { key: "base", label: "在行星上布置采集基地", max: 1,
            target: { kind: "body", bodyKind: "planet", action: "site_deploy" } },
          { key: "collect", label: "手动收取行星资源", max: 1,
            target: { kind: "body", bodyKind: "planet", action: "site_collect" } }
        ],
        doneLines: [
          L("ai", "恭喜您完成了拓殖的第三步，接下来是初级拓殖培训的最后一项，船只总装。")
        ]
      },
      {
        // buildShip：要造的船（真源指针）。追踪面板据此从 Data.Ships.SHIPS[buildShip].cost
        // 逐条展开「需要做哪些组件 + 数量」，组件名走 Data.Resources.meta——改蓝图即自动跟着变，不另写文案。
        id: "assembly", title: "新手任务：船只总装", icon: "🛠", path: "舰基 → 总装船坞 → 部件",
        buildShip: "rookie_corvette",
        lines: [
          L("act", "[F.I.O.N.A露出一个标准的微笑。]"),
          L("ai", "指挥官，为提高外勤效率，制造更多更强的船只是不二之选。总装依然在母舰界面完成。"),
          L("ai", "基本操作与冶炼相同，现在请您点开总装船坞。"),
          L("ai", "您可以在此建造船只组件、将组件组装为船只，以及制造母舰的舱段。同时，船只被破坏后的修理也是在这里进行。"),
          L("ai", "现在请您将矿材制造为组件，再将组件组装为船只——和精炼环一样，如果指派一名合适的军团成员负责，不仅能提高效率，也能为该成员积累制造经验。"),
          L("ai", "请您完成一艘启程级船只的建造。"),
          L("task", "目标：矿材 → 组件 → 组装一艘启程级船只")
        ],
        reward: { resources: { credits: 20000, fuel: 500 } },
        steps: [
          { key: "component", label: "把矿材制造为船只组件", max: 1,
            guide: "选择一项启程级所需组件并加入队列。",
            target: { kind: "baseModule", moduleType: "manufacture", stage: "produce", workbenchTab: "component" } },
          { key: "ship", label: "完成一艘启程级船只的建造", max: 1,
            guide: "选择启程级并加入队列。",
            target: { kind: "baseModule", moduleType: "manufacture", stage: "produce", workbenchTab: "ship" } }
        ],
        doneLines: [
          L("ai", "恭喜您，指挥官！您已经完成了拓殖基础训练，已经能独立完成采集、精炼、行星开发和船只总装。"),
          L("ai", "接下来我们进入中级探索训练：先准备燃料，再进行跃迁、设置物流港，最后熟悉高安与边境星系。"),
          L("ai", "当然，我们也推荐您与其他势力进行适度的交流与合作……。")
        ]
      },
      {
        id: "gas", title: "进阶探索：采气", icon: "☁", branchLabel: "探索", path: "星系 → 气云",
        lines: [
          L("act", "[气云采集系统在星图上亮起。]"),
          L("ai", "燃料制造需要粗制富勒烯。请派遣一艘可采气的舰船前往气云，采集第一批气体。"),
          L("task", "目标：采集 10 个粗制富勒烯")
        ],
        steps: [{ key: "industrygas1", label: "采集 10 个粗制富勒烯", max: 10,
          target: { kind: "body", bodyKind: "gas", resourceId: "crude_fullerene" } }],
        doneLines: [L("ai", "粗制富勒烯已经入库。现在可以为跃迁准备燃料。" )]
      },
      {
        id: "fuel", title: "进阶探索：燃料准备", icon: "⛽", branchLabel: "探索", path: "舰基 → 制造车间 → 燃料",
        lines: [
          L("act", "[星图在舰桥上展开，几条航线从母舰所在星系延伸出去。]"),
          L("ai", "指挥官，接下来我们开始中级探索训练。跃迁之前，先准备好燃料。"),
          L("ai", "燃料不会自动恢复，跃迁、战斗和考古都会消耗燃料。您可以在舰基的制造车间生产燃料。"),
          L("ai", "标准燃料单元需要3份粗制富勒烯，制造完成后可补充100单位燃料。如果仓库里没有粗制富勒烯，请先派遣成员前往气云采集。"),
          L("ai", "请打开制造车间的燃料分类，生产一份标准燃料单元。"),
          L("task", "目标：生产一份标准燃料单元")
        ],
        steps: [{ key: "fuel", label: "生产一份标准燃料单元", max: 1,
          target: { kind: "baseModule", moduleType: "equip", stage: "produce" } }],
        doneLines: [
          L("act", "[标准燃料单元完成生产，燃料储量随之增加。]"),
          L("ai", "燃料已经准备好了。现在打开星图，选择一条可直达航线，前往新的星系。")
        ]
      },
      {
        id: "warp", title: "进阶探索：星际跃迁", icon: "✦", branchLabel: "探索", path: "星图",
        lines: [
          L("act", "[星图上的数条航线逐渐亮起。]"),
          L("ai", "星图上与当前位置相连的节点代表可以直达的星系。未探明的星系也可以点开查看跃迁所需燃料；抵达之后，星系名称和详情才会解锁。"),
          L("ai", "请点开一个相邻星系，确认燃料足够后选择跃迁。记住，跃迁会消耗燃料，出发前要留意储量。"),
          L("task", "目标：跃迁抵达一个相邻星系")
        ],
        steps: [{ key: "warp", label: "完成一次星际跃迁", max: 1,
          target: { kind: "starNode", relation: "adjacent" } }],
        doneLines: [
          L("act", "[新的星系坐标加入星图。]"),
          L("ai", "星图已经记录了新的星系。以后您可以前往不同星系拓展采集范围。不过，舰基不在采集地时，带回来的资源会受到距离影响。接下来我们设置物流港。")
        ]
      },
      {
        id: "logistics", title: "进阶探索：设置物流港", icon: "🚚", branchLabel: "探索", path: "舰基 → 舰队泊位",
        lines: [
          L("act", "[舰基的物流网络界面亮起，远方的行星设施开始回传缓冲数据。]"),
          L("ai", "舰基不在行星所在星系时，您可以安排物流人员远程提取行星采集装置缓冲中的资源。"),
          L("ai", "请进入舰基的舰队泊位，为「星际物流」岗位安排一名成员。成员的驾驶等级会提供物流补偿。"),
          L("ai", "远程物流会受到距离衰减：基础情况下每跳效率降低20%。例如没有补偿时，相隔一跳的效率为80%，相隔两跳则为60%。航线优化等加成可以降低衰减。"),
          L("ai", "远程提取时，损耗的部分不会入库；如果舰基就在采集地，亲自回收仍可全额收取。"),
          L("task", "目标：为舰队泊位的「星际物流」岗位安排一名成员")
        ],
        steps: [{ key: "logistics", label: "派驻一名星际物流成员", max: 1,
          target: { kind: "baseModule", moduleType: "dock", stage: "assign", duty: "logistics" } }],
        doneLines: [
          L("act", "[舰队泊位接入物流网络，远程物流岗位开始运转。]"),
          L("ai", "物流港已经设置完成。接下来请按安全等级规划航线，完成高安与边境星系的勘察。")
        ]
      },
      {
        id: "survey", title: "进阶探索：星域勘察", icon: "⌖", branchLabel: "探索", path: "星图",
        lines: [
          L("act", "[星图上的高安与边境航区被分别标出。]"),
          L("ai", "点击星图上的星系，查看名称下方的安全等级。数值越低，风险越高。最外圈是高安（1.0～0.8），往中心依次是边境（0.7～0.5）、低安（0.4～0.3）和更危险的 0.0 区域。"),
          L("ai", "规划航线时，请留意每个星系所属的安全等级。您可以沿着相连的星系逐步拓展航程。"),
          L("ai", "请探明10个高安星系和5个边境星系。星图中此前已经探明的星系也会计入本次勘察。"),
          L("task", "目标：探明 10 个高安星系 · 5 个边境星系")
        ],
        steps: [
          { key: "exploreHigh", label: "探明高安星系", max: 10,
            target: { kind: "starNode", relation: "adjacent", security: "high" } },
          { key: "exploreBorder", label: "探明边境星系", max: 5,
            target: { kind: "starNode", relation: "adjacent", security: "border" } }
        ],
        reward: { resources: { destroyer_integrated_hull: 10, destroyer_power_core: 10, destroyer_functional_system: 10 } },
        doneLines: [
          L("act", "[星图勘察记录归档，驱逐舰组件送达舰基。]"),
          L("ai", "高安与边境勘察完成。奖励已发放：驱逐舰综合舰体组件、驱逐舰动力控制核心、驱逐舰舰船功能组件，各10件。接下来，您可以继续学习科技研究。")
        ]
      },
      {
        id: "research", title: "科技研究", icon: "⌬", branchLabel: "科技", requires: [], path: "科技",
        lines: [
          L("act", "[F.I.O.N.A调出一面布满节点与连线的科技树。]"),
          L("ai", "科技研究会为军团提供长期加成。每项科技都有前置要求、研究时间和星币费用；先选择一项前置已满足的科技。"),
          L("ai", "您可以把研究加入队列。多级科技也能把后续等级继续排入，当前等级完成后会自动接续队列。"),
          L("ai", "请在科技页选择一项可研究的科技，加入队列并启动研究。真正完成一个等级后，训练就会记为完成。"),
          L("task", "目标：完成一项科技研究")
        ],
        steps: [{ key: "research", label: "完成任意一项科技研究", max: 1,
          target: { kind: "tab", tab: "tech" } }],
        doneLines: [
          L("act", "[研究数据归档，新的技术参数同步到舰基系统。]"),
          L("ai", "科技训练完成。您已经掌握拓殖、造船、航行和研究的基础流程。接下来先熟悉舰船武装与据点作战，完成后就可以自由发展，也可以继续探索考古与工业生产。")
        ]
      },
      {
        id: "combatWeapon", title: "进阶战斗：舰船武装", icon: "⚙", branchLabel: "战斗", path: "舰基 → 制造车间",
        lines: [
          L("act", "[舰队名册中，一艘待命舰船的武器槽位亮起。]"),
          L("ai", "海盗作战前，舰船需要装配武器。请在舰基的「制造车间」制作一件适合当前舰级的 T1 小型武器，再到「舰队」页为一艘已配属驾驶员的在役舰船装配，并放入高槽。"),
          L("ai", "激光、导弹和射弹炮使用不同弹药。出战前确认弹药类型与武器匹配、库存充足；弹药不足时可以在制造车间补充。"),
          L("task", "目标：为一艘在役舰船装配一件武器")
        ],
        steps: [{ key: "combatWeapon", label: "装配一件战斗武器", max: 1,
          target: { kind: "baseModule", moduleType: "equip", stage: "produce" } }],
        doneLines: [
          L("act", "[武器完成锁定，舰船系统回传装配状态。]"),
          L("ai", "武器已经就绪。接下来前往一个高安星系，找到海盗据点并开始首次出击。")
        ]
      },
      {
        id: "combatDispatch", title: "进阶战斗：首次出击", icon: "⚔", branchLabel: "战斗", path: "星系 → 海盗据点",
        lines: [
          L("act", "[星图上的海盗信号被标记，舰队进入待命状态。]"),
          L("ai", "星系中的海盗据点是常规战斗入口。第一次出击建议选择高安星系，并使用「普通」难度。"),
          L("ai", "进入星系后打开海盗据点，选择刚才装配武器的舰船并确认派遣。派遣成功后会自动切到该星系的战斗观测界面。"),
          L("task", "目标：派遣一艘舰船前往海盗据点")
        ],
        steps: [{ key: "combatDispatch", label: "派遣一艘舰船至海盗据点", max: 1,
          target: { kind: "starNode", relation: "adjacent", security: "high" } }],
        doneLines: [
          L("act", "[舰船抵达据点，战场观测面板开始回传实时战况。]"),
          L("ai", "战斗会自动进行。您可以在战斗观测中查看舰船耐久、弹药、燃料、伤害和当前敌方编队；武器齐射会持续消耗对应弹药与燃料。")
        ]
      },
      {
        id: "combatWave", title: "进阶战斗：击溃编队", icon: "✦", branchLabel: "战斗", path: "星系 → 战斗观测",
        lines: [
          L("act", "[敌方护盾、装甲与结构状态依次显示在战场上。]"),
          L("ai", "敌舰依次承受护盾、装甲和结构伤害。激光更擅长打击护盾，导弹针对装甲，射弹炮擅长拆解结构。"),
          L("ai", "观察战斗面板中的敌方编队、舰船耐久与弹药余量。先击溃一支海盗编队，熟悉战斗结算。"),
          L("task", "目标：在海盗据点击溃一支敌舰编队")
        ],
        steps: [{ key: "combatWave", label: "击溃一支海盗编队", max: 1,
          target: { kind: "tab", tab: "system" } }],
        doneLines: [
          L("act", "[敌方编队被击溃，新的海盗信号随即出现。]"),
          L("ai", "一支编队已经被击败。普通据点会持续刷新敌人，每20波会出现首领编队。需要结束出击时，可在据点面板点击「全部召回」；舰船结构被击穿或弹药耗尽时也会自动撤离。"),
          L("ai", "战斗入门完成。接下来进入进阶制造：先扩建反应实验室，再选择强化剂、战斗、考古或工业/采矿方向继续发展。各条任务线可以按你的计划独立推进。")
        ]
      },
      {
        id: "advancedLab", title: "进阶制造：建造反应实验室", icon: "⚗", branchLabel: "制造", path: "舰基 → 总装船坞 → 舱段",
        lines: [
          L("act", "[舰基施工图上，反应实验室的第二个舱段位置亮起。]"),
          L("ai", "舰基已有一座基础反应实验室。请在总装船坞的「舱段」页中再制造一座新的「反应实验室」，建成后即可扩展增强剂生产能力，并开启后续制造方向。"),
          L("task", "目标：新建一座反应实验室")
        ],
        steps: [{ key: "advancedLab", label: "新建一座反应实验室", max: 1,
          target: { kind: "baseModule", moduleType: "manufacture", stage: "module" } }],
        doneLines: [
          L("act", "[新的反应实验室通过验收，四条制造任务线已开放。]"),
          L("ai", "你可以先制造一瓶强化剂，也可以按兴趣打造战斗舰、考古舰或工业采矿舰。每条路线都有自己的后续任务。")
        ]
      },
      {
        id: "shipEnhance", title: "进阶制造·船只强化", icon: "🛠", branchLabel: "船只强化", requires: ["advancedLab"], path: "舰基 → 总装船坞 → 强化舰船",
        lines: [
          L("act", "[总装船坞的强化工位接入舰船维护网络。]"),
          L("ai", "对任意一艘已拥有的舰船完成一次强化，熟悉舰体升级流程。"),
          L("task", "目标：完成一次舰船强化")
        ],
        steps: [{ key: "shipEnhance", label: "完成一次舰船强化", max: 1,
          target: { kind: "baseModule", moduleType: "manufacture", stage: "enhance" } }],
        doneLines: [L("ai", "舰船强化完成，强化工位已纳入制造训练。")]
      },
      {
        id: "equipmentEnhance", title: "进阶制造·装备强化", icon: "🔧", branchLabel: "装备强化", requires: ["advancedLab"], path: "舰基 → 总装船坞 → 强化舰船 → 强化装备",
        lines: [
          L("act", "[装备工位的校准灯逐一亮起。]"),
          L("ai", "对任意一件已拥有的装备完成一次强化，掌握装备升级流程。"),
          L("task", "目标：完成一次装备强化")
        ],
        steps: [{ key: "equipmentEnhance", label: "完成一次装备强化", max: 1,
          target: { kind: "baseModule", moduleType: "manufacture", stage: "enhance" } }],
        doneLines: [L("ai", "装备强化完成，后续装备研发方向已开放。")]
      },
      {
        id: "boosterManufacture", title: "进阶制造·生产强化剂", icon: "⚗", branchLabel: "强化剂", requires: ["advancedLab"], path: "舰基 → 反应实验室",
        lines: [
          L("act", "[反应实验室的首条增强剂生产线开始运转。]"),
          L("ai", "选择一种当前可制造的增强剂并完成生产。增强剂会进入库存，之后可以在舰基的增强剂面板中装载和使用。"),
          L("task", "目标：制造一瓶增强剂")
        ],
        steps: [{ key: "boosterMade", label: "制造一瓶增强剂", max: 1,
          target: { kind: "baseModule", moduleType: "booster", stage: "produce" } }],
        doneLines: [
          L("act", "[强化剂瓶身完成封装并入库。]"),
          L("ai", "强化剂生产已掌握。接下来可以分别挑战装满全部强化剂槽与制造精工级强化剂，精工制造完成后将开启传奇制造。")
        ]
      },
      {
        id: "boosterFullSlots", title: "强化剂·全部装填", icon: "⚗", branchLabel: "强化剂", requires: ["boosterManufacture"], path: "舰基",
        lines: [L("ai", "在增强剂面板中，为全部 {boosterSlots} 个强化剂槽位同时装入有效的强化剂；任务追踪会逐槽显示已装状态。"), L("task", "目标：给所有强化剂槽（{boosterSlots} 个）装上强化剂")],
        steps: [{ key: "boosterFullSlots", label: "给所有强化剂槽装上强化剂", max: 1,
          target: { kind: "baseModule", moduleType: "booster", stage: "load" } }],
        doneLines: [L("ai", "给所有强化剂槽装上强化剂已完成。")]
      },
      {
        id: "boosterRefined", title: "强化剂·精工制造", icon: "⚗", branchLabel: "强化剂", requires: ["boosterManufacture"], path: "舰基 → 反应实验室",
        lines: [L("ai", "选择精工品质的强化剂配方，完成一瓶生产。"), L("task", "目标：制造一瓶精工级强化剂")],
        steps: [{ key: "boosterRefinedMade", label: "制造一瓶精工级强化剂", max: 1,
          target: { kind: "baseModule", moduleType: "booster", stage: "produce" } }],
        doneLines: [L("ai", "制造一瓶精工级强化剂已完成。")]
      },
      {
        id: "boosterLegendary", title: "强化剂·传奇制造", icon: "⚗", branchLabel: "强化剂", requires: ["boosterRefined"], path: "舰基 → 反应实验室",
        lines: [L("ai", "继续提升制造能力，选择传奇品质的强化剂配方并完成生产。"), L("task", "目标：制造一瓶传奇级强化剂")],
        steps: [{ key: "boosterLegendaryMade", label: "制造一瓶传奇级强化剂", max: 1,
          target: { kind: "baseModule", moduleType: "booster", stage: "produce" } }],
        doneLines: [L("ai", "制造一瓶传奇级强化剂已完成。")]
      },
      {
        id: "combatDestroyer", title: "进阶制造·战斗驱逐舰", icon: "⚔", branchLabel: "战斗舰船", requires: ["advancedLab"], path: "舰基 → 总装船坞 → 造船",
        // 套件清单（真源与 Engine.Tutorial.hasKit 的 combat 分支一致，供任务追踪逐项显示）
        kit: [
          { id: "t1_small_laser", alts: ["t1_small_laser", "t1_light_missile_launcher", "t1_small_cannon"], label: "小型武器（三选一）", slot: "high" },
          { id: "t1_shield_booster", slot: "mid" },
          { id: "t1_armor_repairer", alts: ["t1_armor_repairer", "t1_structure_repairer"], label: "装甲/结构维修器（二选一）", slot: "low" },
          { id: "ammo_laser", alts: ["ammo_laser", "ammo_missile", "ammo_cannon"], label: "匹配弹药", kind: "res" }
        ],
        lines: [
          L("act", "[总装船坞展开战斗驱逐舰的船体结构图，武器与防御清单同时亮起。]"),
          L("ai", "先制造一艘军用战斗驱逐舰，再为它配属驾驶员。随后制造并装配一套基础战斗装备：一件小型武器、与武器匹配的弹药、一件护盾维修器，以及一件装甲或结构维修器。工业舰和考古舰不算战斗驱逐舰。"),
          L("task", "目标：制造战斗驱逐舰，并完成武器、弹药与防御装配")
        ],
        steps: [
          { key: "combatDestroyer", label: "制造一艘战斗驱逐舰", max: 1,
            target: { kind: "baseModule", moduleType: "manufacture", stage: "produce" } },
          { key: "combatDestroyerKit", label: "制造并装配武器、弹药与防御装备", max: 1,
            target: { kind: "baseModule", moduleType: "equip", stage: "produce" } }
        ],
        doneLines: [
          L("act", "[战斗驱逐舰及其基础装备完成整备。]"),
          L("ai", "下一步可以制造一艘任意势力的战斗巡洋舰，继续扩充主力舰队。")
        ]
      },
      {
        id: "combatCruiser", title: "战斗制造·势力巡洋舰", icon: "⚔", branchLabel: "战斗舰船", requires: ["combatDestroyer"], path: "舰基 → 总装船坞 → 造船",
        lines: [
          L("act", "[势力船坞的巡洋舰蓝图通过验证。]"),
          L("ai", "选择任意势力的军用战斗巡洋舰完成总装。制造势力舰船可能需要先取得对应蓝图。"),
          L("task", "目标：制造任意势力的战斗巡洋舰")
        ],
        steps: [{ key: "combatCruiser", label: "制造一艘势力战斗巡洋舰", max: 1,
          target: { kind: "baseModule", moduleType: "manufacture", stage: "produce" } }],
        doneLines: [
          L("act", "[战斗巡洋舰完成总装，势力识别码写入舰船名册。]"),
          L("ai", "更强的舰体与完整配装已为死亡空间挑战做好准备。")
        ]
      },
      {
        id: "combatDeathspace", title: "战斗进阶·清剿死亡空间", icon: "✦", branchLabel: "战斗舰船", requires: ["combatCruiser"], path: "星系 → 海盗据点 → 死亡空间",
        lines: [
          L("act", "[密钥校验通过，死亡空间内的三段敌军信号依次展开。]"),
          L("ai", "最低档死亡空间是高安2/10，共三波，最后一波有首领。进入会消耗一把对应势力的密钥；建议派出已装配武器与防御装备的舰船，并备好弹药。"),
          L("ai", "若舰船损毁或战况不利，可以召回撤离；只有击败全部三波并完成结算，才算肃清该死亡空间。"),
          L("task", "目标：完整肃清一次高安2/10死亡空间")
        ],
        steps: [{ key: "combatDeathspace", label: "肃清一次高安2/10死亡空间", max: 1,
          target: { kind: "tab", tab: "system" } }],
        doneLines: [
          L("act", "[最后一支敌军被击溃，死亡空间信号归于沉寂。]"),
          L("ai", "战斗制造路线已完成。之后可以继续研究攻击、防御和小队编制科技，逐步扩展舰队作战能力。")
        ]
      },
      {
        id: "archDestroyer", title: "进阶制造·考古驱逐舰", icon: "⌖", branchLabel: "考古舰船", requires: ["advancedLab"], path: "舰基 → 总装船坞 → 造船",
        kit: [
          { id: "analyzer_t1", slot: "high" },
          { id: "stabilizer_t1", slot: "mid" },
          { id: "decoder_t1", slot: "low" },
          { id: "core_probe_i", kind: "res" }
        ],
        lines: [
          L("act", "[追迹级驱逐舰的扫描阵列与遗迹分析设备进入装配清单。]"),
          L("ai", "制造追迹级考古驱逐舰，并配属驾驶员。再制造并装配一套基础考古设备：高槽装遗迹扫描仪 I，中槽装信号稳定器 I，低槽装文物译码器 I。制造一批标准考古探针 I，留在库存即可。"),
          L("task", "目标：制造追迹级，并备齐、装配考古设备")
        ],
        steps: [
          { key: "archDestroyer", label: "制造追迹级考古驱逐舰", max: 1,
            target: { kind: "baseModule", moduleType: "manufacture", stage: "produce" } },
          { key: "archDestroyerKit", label: "制造并装配三类考古设备，备好标准考古探针 I", max: 1,
            target: { kind: "baseModule", moduleType: "equip", stage: "produce" } }
        ],
        doneLines: [
          L("act", "[考古驱逐舰的扫描、稳定与解译模块全部上线。]"),
          L("ai", "考古舰已可执行遗址勘察。下一阶段可以出发探测遗迹并回收文物。")
        ]
      },
      {
        id: "archExplore", title: "考古进阶·首次考古", icon: "⌖", branchLabel: "考古舰船", requires: ["archDestroyer"], path: "星系 → 遗迹",
        lines: [L("ai", "派遣已完成装配的考古舰前往遗迹，备好燃料和考古探针，成功完成一次遗址解析。"), L("task", "目标：成功完成一次考古")],
        steps: [{ key: "archExplore", label: "成功完成一次考古", max: 1,
          target: { kind: "body", bodyKind: "derelict" } }],
        doneLines: [L("ai", "遗址解析完成。发现的文物会进入仓库，接下来学习出售文物。")]
      },
      {
        id: "archSell", title: "考古进阶·出售文物", icon: "⌖", branchLabel: "考古舰船", requires: ["archExplore"], path: "仓库 → 交易品",
        lines: [L("ai", "在仓库中选择可兑换星币的文物并回收出售。单件出售、一键回收或自动兑换均可完成目标；功勋信标兑换不计入出售。"), L("task", "目标：出售至少一件文物，获得星币")],
        steps: [{ key: "archSell", label: "出售至少一件文物，获得星币", max: 1,
          target: { kind: "tab", tab: "warehouse" } }],
        doneLines: [L("ai", "文物出售完成。继续考古，寻找能解锁制造能力的蓝图。")]
      },
      {
        id: "archBlueprint", title: "考古进阶·发现蓝图", icon: "⌖", branchLabel: "考古舰船", requires: ["archSell"], path: "星系 → 遗迹",
        lines: [L("ai", "继续探索遗迹，在考古成功解析后有机会发现装备或强化剂蓝图。I级「边疆信标残骸」的基础稀有发现率为2%，实际还会受解析成功率、欠薪与装备效果影响，可能需要多次尝试。暂时没找到可以先做其他任务。"), L("task", "目标：在考古中获得任意一张蓝图")],
        steps: [{ key: "archBlueprint", label: "在考古中获得任意一张蓝图", max: 1,
          target: { kind: "body", bodyKind: "derelict", bodyBand: 1 } }],
        doneLines: [L("ai", "蓝图已登记，考古训练完成。可以前往对应制造设施查看新解锁的配方。")]
      },
      {
        id: "industryDestroyer", title: "进阶制造·采矿驱逐舰", icon: "⛏", branchLabel: "工业 / 采矿", requires: ["advancedLab"], path: "舰基 → 总装船坞 → 造船",
        kit: [
          { id: "t1_mining_laser", slot: "high" },
          { id: "t1_drone_control", slot: "mid" },
          { id: "t1_mining_booster", slot: "low" }
        ],
        lines: [
          L("act", "[凿岩级驱逐舰的采矿激光、无人机链路与增效设备进入装配清单。]"),
          L("ai", "制造凿岩级工业驱逐舰，并配属驾驶员。再制造并装配一套基础采矿设备：采矿激光器、无人机控制单元和采矿提升器。"),
          L("task", "目标：制造凿岩级，并备齐、装配采矿设备")
        ],
        steps: [
          { key: "industryDestroyer", label: "制造凿岩级工业驱逐舰", max: 1,
            target: { kind: "baseModule", moduleType: "manufacture", stage: "produce" } },
          { key: "industryDestroyerKit", label: "制造并装配采矿设备套件", max: 1,
            target: { kind: "baseModule", moduleType: "equip", stage: "produce" } }
        ],
        doneLines: [
          L("act", "[工业驱逐舰的采矿系统完成联调。]"),
          L("ai", "下一步可以制造驮星级工业指挥巡洋舰，学习为采矿舰队提供光环支援。")
        ]
      },
      {
        id: "industryOres", title: "工业进阶·矿石采集", icon: "⛏", branchLabel: "工业 / 采矿", requires: ["industryDestroyer"], path: "星系 → 小行星带",
        lines: [L("ai", "依次采集铁硅原矿、赤镍矿、蓝硼晶、同位晶簇，数量分别为1000、1000、500、500。按实际采集产出累计，无需交付。完成后奖励一艘采集者级采气工业驱逐舰。")],
        steps: [
          { key: "industryore1", label: "采集铁硅原矿", max: 1000,
            target: { kind: "body", bodyKind: "belt", resourceId: "fe_ore" } },
          { key: "industryore2", label: "采集赤镍矿", max: 1000,
            target: { kind: "body", bodyKind: "belt", resourceId: "ni_ore" } },
          { key: "industryore3", label: "采集蓝硼晶", max: 500,
            target: { kind: "body", bodyKind: "belt", resourceId: "bo_ore" } },
          { key: "industryore4", label: "采集同位晶簇", max: 500,
            target: { kind: "body", bodyKind: "belt", resourceId: "mx_ore" } }
        ],
        reward: { ships: { gas_destroyer: 1 } },
        doneLines: [L("ai", "矿石采集完成，采集者级已送达舰队。接下来学习采气。")]
      },
      {
        id: "industryGases", title: "工业进阶·气体采集", icon: "⛏", branchLabel: "工业 / 采矿", requires: ["industryOres"], path: "星系 → 气云",
        lines: [L("ai", "依次采集粗制富勒烯、氦同位素、稳定富勒烯、氢同位素，数量分别为1000、1000、500、500。按实际采集产出累计，无需交付。为采气舰配属驾驶员并准备采气装备后出发。")],
        steps: [
          { key: "industrygas1", label: "采集粗制富勒烯", max: 1000,
            target: { kind: "body", bodyKind: "gas", resourceId: "crude_fullerene" } },
          { key: "industrygas2", label: "采集氦同位素", max: 1000,
            target: { kind: "body", bodyKind: "gas", resourceId: "he_gas" } },
          { key: "industrygas3", label: "采集稳定富勒烯", max: 500,
            target: { kind: "body", bodyKind: "gas", resourceId: "stable_fullerene" } },
          { key: "industrygas4", label: "采集氢同位素", max: 500,
            target: { kind: "body", bodyKind: "gas", resourceId: "hy_gas" } }
        ],
        doneLines: [L("ai", "四种气体采集完成。")]
      },
      {
        id: "industrialCommandCruiser", title: "采矿制造·工业指挥巡洋舰", icon: "⛏", branchLabel: "工业 / 采矿", requires: ["industryDestroyer"], path: "舰基 → 总装船坞 → 造船",
        lines: [
          L("act", "[驮星级的舰队采矿光环控制台接入总装网络。]"),
          L("ai", "制造驮星级工业指挥巡洋舰。它可以切换采矿光环与采气光环，为相应工业舰队提供支援。"),
          L("task", "目标：制造一艘驮星级工业指挥巡洋舰")
        ],
        steps: [{ key: "industrialCommandCruiser", label: "制造驮星级工业指挥巡洋舰", max: 1,
          target: { kind: "baseModule", moduleType: "manufacture", stage: "produce" } }],
        doneLines: [
          L("act", "[驮星级完成总装，舰队光环控制权限已开放。]"),
          L("ai", "接下来为指挥舰选择合适的光环，再与采矿舰编组出航，完成光环支援训练。")
        ]
      },
      {
        id: "industrialAura", title: "工业进阶·启用光环", icon: "⚡", branchLabel: "工业 / 采矿", requires: ["industrialCommandCruiser"], path: "成员",
        lines: [L("ai", "为工业指挥舰选择采矿或采气光环，并派往作业星系。让同星系的采集作业实际获得对应光环加成。")],
        steps: [{ key: "industrialAura", label: "在工业光环支援下进行一次采集", max: 1,
          target: { kind: "tab", tab: "members" } }],
        doneLines: [L("ai", "工业光环已支援采集作业，工业指挥训练完成。")]
      },
      {
        id: "diplomacyRecruit", title: "进阶外交·招募团员", icon: "👥", branchLabel: "外交", requires: ["assembly"], path: "成员",
        lines: [L("ai", "打开成员页，点击「招募成员」，从候选名单中签约一名新团员。新团员不会自动配发舰船。"), L("task", "目标：招募一名团员")],
        steps: [{ key: "diplomacyRecruit", label: "招募一名团员", max: 1,
          guide: "点击右上方「招募成员」，再从候选名单中签约一名新团员。",
          target: { kind: "tab", tab: "members", action: "recruit" } }],
        doneLines: [L("ai", "新团员已经加入名册。接下来可以与边疆势力建立关系。" )]
      },
      {
        id: "diplomacyMission", title: "进阶外交·完成势力任务", icon: "🤝", branchLabel: "外交", requires: ["assembly"], path: "势力 → 任务终端",
        lines: [
          L("ai", "势力任务会发放星币并提升对应势力声望。前往势力的「任务终端」，选择一项物资交付、击杀悬赏或派遣任务并成功完成。派遣任务需要选择成员，交付任务则需先备齐目标物资。"),
          L("task", "目标：成功完成一项势力任务")
        ],
        steps: [{ key: "diplomacyMission", label: "成功完成一项势力任务", max: 1,
          target: { kind: "tab", tab: "factions" } }],
        doneLines: [
          L("act", "[势力任务结算完成，声望与报酬记入军团账目。]"),
          L("ai", "任务已提升对应势力声望并发放星币。声望可解锁部分势力商品；装备和势力舰船蓝图通常使用功勋购买，中立舰船蓝图使用星币。先选一张当前可购买的蓝图；若货币不足，可以先放着，继续其他任务。")
        ]
      },
      {
        id: "diplomacyFriendly", title: "进阶外交·建立友善关系", icon: "🤝", branchLabel: "外交", requires: ["diplomacyMission"], path: "势力 → 势力档案",
        lines: [L("ai", "继续完成任意势力任务，直到一个势力达到友善。"), L("task", "目标：任意势力达到友善")],
        steps: [{ key: "diplomacyFriendly", label: "任意势力达到友善", max: 1,
          target: { kind: "tab", tab: "factions" } }],
        doneLines: [L("ai", "你已经获得一个势力的友善关系。现在可以进入势力商店购买物品。")]
      },
      {
        id: "diplomacyBlueprint", title: "进阶外交·购买势力物品", icon: "📜", branchLabel: "外交", requires: ["diplomacyFriendly"], path: "势力 → 势力商店",
        lines: [L("ai", "在任意势力商店购买一件当前可购买的物品或蓝图。"), L("task", "目标：在势力商店购买任意物品")],
        steps: [{ key: "diplomacyBlueprint", label: "购买任意势力商店物品", max: 1,
          target: { kind: "tab", tab: "factions" } }],
        doneLines: [L("ai", "势力商店购买完成，外交训练结束。")]
      },
      {
        id: "logisticsRemote", title: "探索进阶·远程提取", icon: "🚚", branchLabel: "探索 / 物流", requires: ["logistics"], path: "星系 → 行星",
        lines: [
          L("ai", "舰队泊位已安排物流人员后，等待一处行星缓冲积累资源，并让舰基停在另一个星系。打开该行星的远程提取按钮，确认界面会显示物流效率、预计入库量和损耗，再执行提取。"),
          L("task", "目标：从其他星系远程提取一次行星资源")
        ],
        steps: [{ key: "logisticsRemote", label: "从其他星系远程提取一次行星资源", max: 1,
          target: { kind: "body", bodyKind: "planet", action: "site_remote" } }],
        doneLines: [L("ai", "远程物流已完成一次实际运输。距离会影响提取效率，之后可以在回收收益与航程之间自行安排。")]
      },
    ]
  };

  // 每个目标单独给出操作路径。追踪、跳转和工作台共用同一份目标。
  const guides = {
    ore: ["星系 → 小行星带", "选择含铁硅原矿的矿带，选定铁硅原矿，派遣采矿成员并等待产出。"],
    operator: ["舰基 → 舱段布局 → 精炼环", "点击「安排驻舱」，选择一名空闲成员。"],
    smelt: ["舰基 → 精炼环", "选择标准钛材，按剩余需求设置批次，加入队列并等待冶炼完成。"],
    base: ["星系 → 行星", "选一颗未部署的行星，点击「部署采集装置」。"],
    collect: ["星系 → 行星", "打开已部署的行星，等缓冲有产出后点击「回收」。"],
    component: ["舰基 → 总装船坞 → 部件", "按清单补齐缺少的部件，每种至少一件。选择配方并加入队列，等待全部完工。","component"],
    ship: ["舰基 → 总装船坞 → 造船", "选择启程级，加入队列并等待建造完成。","ship"],
    fuel: ["舰基 → 制造车间 → 燃料","选择标准燃料单元，备好 3 份粗制富勒烯，加入队列并等待完工。","make"],
    warp: ["星图","选择高亮的相邻星系，确认燃料充足后点击「跃迁」或「跃迁探索」。"],
    logistics: ["舰基 → 舰队泊位","在「星际物流」岗位点击「安排驻舱」，选择空闲成员。"],
    research: ["科技","选择可研究的科技，点击「开始研究」或「继续研究」，等待完成一级。"],
    combatWeapon: ["舰基 → 制造车间","制作小型武器，已有武器可直接到舰队，打开在役舰船的装配并装入高槽。","make"],
    combatDispatch: ["星系 → 海盗据点","点击「派遣 / 调整编制」，选择已配武器和弹药的成员，点击「确认派遣」。"],
    combatWave: ["星系 → 战斗观测","在作战星系查看战况，保持燃料、弹药充足，等待击溃一波海盗。"],
    advancedLab: ["舰基 → 总装船坞 → 舱段","选择反应实验室，加入队列，新建一座并等待完工。","module"],
    shipEnhance: ["舰基 → 总装船坞 → 强化舰船","选择可强化的舰船，备齐材料，执行一次强化。","enhance"],
    equipmentEnhance: ["舰基 → 总装船坞 → 强化舰船 → 强化装备","选择成员和已装配的装备，备齐材料并强化一次。","enhance"],
    boosterFullSlots: ["舰基","在各舱段的增强剂栏点击空槽的「装载」，选择对应增强剂。所有槽位须同时生效。"],
    combatDeathspace: ["星系 → 海盗据点 → 死亡空间","在 2/10 星系备好对应密钥，选择参战成员，进入并打完全部波次。"],
    archExplore: ["星系 → 遗迹","选一处遗迹，选择考古焦点并派遣考古成员，等待一次成功结算。"],
    archSell: ["仓库 → 交易品","选择可兑换星币的文物回收，或点击「一键回收全部」。只兑换功勋不计入。"],
    archBlueprint: ["星系 → 遗迹","派遣考古成员探索遗迹，蓝图随机掉落。任意遗迹取得蓝图均计入。"],
    industrialAura: ["成员","在工业指挥舰驾驶员处切换采矿或采气光环，再派往作业星系，让同星系成员采集对应资源。"],
    diplomacyRecruit: ["成员","点击右上方的「＋ 招募成员」。\n选一名候选人，核对费用后点击「签约招募」。"],
    diplomacyMission: ["势力 → 任务终端","选择势力，交付所需物资、完成击杀后领取悬赏，或选择成员派遣执行并成功。"],
    diplomacyFriendly: ["势力 → 势力档案","查看声望，在任务终端持续完成同一势力的委托，直到声望达到友善（600）。"],
    diplomacyBlueprint: ["势力 → 势力商店","选择已解锁的商品，核对货币和价格，购买任意一件。"],
    logisticsRemote: ["星系 → 行星","安排星际物流成员，等行星有产出后将母舰跃迁到别处。返回查看原行星，点击「远程提取」并确认。"]
  };
  for (const ch of tutorial.chapters) {
    for (const step of ch.steps) {
      const k = step.key, target = step.target;
      let g = guides[k];
      if (/^industry(ore|gas)/.test(k)) {
        const gas = target.bodyKind === "gas";
        g = ["星系 → " + (gas ? "气云" : "小行星带"), "选择含目标资源的天体，指定" + step.label.replace(/^采集( 10 个)?/, "") + "，派遣成员并等待累计产量达到 " + step.max + "。"];
      }
      if (/^explore/.test(k)) {
        const high = k === "exploreHigh";
        g = ["星图", "点击带青色光圈的相邻星系，查看弹窗顶部的安全等级。\n"
          + (high ? "找最外圈的高安（1.0～0.8）。" : "从高安往内一圈找边境（0.7～0.5）。")
          + "低安（0.4～0.3）不计入本任务。\n"
          + "确认目标后点击「跃迁探索」。没有光圈时，检查燃料和通行许可，沿连线逐跳靠近目标区域。"];
      }
      if (/^booster.*Made$/.test(k)) g = ["舰基 → 反应实验室","选择配方，" + step.label + "。缺少蓝图时先解锁配方，加入队列后等待完工。"];
      if (/Kit$/.test(k)) g = ["舰基 → 制造车间","按任务清单制作缺少的装备和耗材，再到舰队为目标舰船装配。弹药与探针留在库存。","make"];
      if (/Destroyer$|Cruiser$/.test(k)) g = ["舰基 → 总装船坞 → 造船","切换到「全部」，" + step.label + "。先备齐蓝图和部件，再加入队列并等待完工。","ship"];
      if (!g) continue;
      step.path = g[0]; step.guide = g[1];
      if (g[2]) target.workbenchTab = g[2];
      if (k === "archBlueprint") delete target.bodyBand;
      if (k === "combatDispatch") step.target = {kind:"tab",tab:"system"};
      if (k === "component") step.label = "备齐启程级所需的全部组件";
    }
    ch.path = ch.steps[0].path || ch.path;
  }
  return tutorial;
});
