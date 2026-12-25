// 深空星疆 —— Data.Mastery：军团精通节点配置（由 DS-军团精通/01-节点配置.json 首版固化，运行时离线可用）
(function(root,factory){
  const mod=factory();
  if(typeof module!=="undefined"&&module.exports) module.exports=mod;
  if(typeof window!=="undefined"){
    window.NSK=window.NSK||{}; window.NSK.Data=window.NSK.Data||{};
    window.NSK.Data.Mastery=mod;
  } else if(root){
    root.NSK=root.NSK||{}; root.NSK.Data=root.NSK.Data||{};
    root.NSK.Data.Mastery=mod;
  }
})(typeof self!=="undefined"?self:this,function(){
  "use strict";
  return {
  "version": 2,
  "ultimateThresholds": [
    15,
    25
  ],
  "legendPityMax": 30,
  "legendPitySoftStart": 13,
  "titleAt": 30,
  "paths": [
    {
      "id": "mining",
      "name": "资源开采",
      "title": "星海掘金者",
      "nodes": [
        {
          "id": "mining_ore",
          "name": "高效采掘",
          "effect": "普通采矿产量",
          "perLevel": 3,
          "unit": "%",
          "requiresSpent": 0,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "mining_gas",
          "name": "气云捕获",
          "effect": "采气产量",
          "perLevel": 3,
          "unit": "%",
          "requiresSpent": 0,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "mining_moon",
          "name": "深层开采",
          "effect": "月矿产量",
          "perLevel": 4,
          "unit": "%",
          "requiresSpent": 5,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "mining_survey",
          "name": "资源勘测",
          "effect": "普通采矿与采气产量",
          "perLevel": 1,
          "unit": "%",
          "requiresSpent": 5,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "mining_training",
          "name": "熟练矿工",
          "effect": "采矿与采气技能经验",
          "perLevel": 5,
          "unit": "%",
          "requiresSpent": 10,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "mining_resonance",
          "name": "富矿共鸣",
          "effect": "普通矿石与气体产量额外乘1.10，按10%双倍期望结算",
          "ultimate": true,
          "maxRank": 1,
          "cost": 5
        },
        {
          "id": "mining_companion",
          "name": "伴生矿脉",
          "effect": "普通矿石主产量的8%转为额外同阶矿石，单品阶返同种",
          "ultimate": true,
          "maxRank": 1,
          "cost": 5
        }
      ]
    },
    {
      "id": "industry",
      "name": "工业制造",
      "title": "工业巨擘",
      "nodes": [
        {
          "id": "industry_refine",
          "name": "高效精炼",
          "effect": "精炼速度",
          "perLevel": 4,
          "unit": "%",
          "requiresSpent": 0,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "industry_line",
          "name": "流水作业",
          "effect": "舰船组件与装备制造速度",
          "perLevel": 3,
          "unit": "%",
          "requiresSpent": 0,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "industry_dock",
          "name": "船坞扩建",
          "effect": "舰船总装速度",
          "perLevel": 4,
          "unit": "%",
          "requiresSpent": 5,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "industry_precision",
          "name": "精密加工",
          "effect": "合格工业材料消耗",
          "perLevel": -1,
          "unit": "%",
          "requiresSpent": 5,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "industry_chem",
          "name": "化学工程",
          "effect": "增强剂制造速度",
          "perLevel": 4,
          "unit": "%",
          "requiresSpent": 10,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "industry_recycle",
          "name": "零损耗工艺",
          "effect": "完成后返还符合条件的实际投入基础材料5%",
          "ultimate": true,
          "maxRank": 1,
          "cost": 5
        },
        {
          "id": "industry_extra",
          "name": "超额生产",
          "effect": "精炼、舰船组件、弹药、燃料、增强剂有8%概率额外产一批",
          "ultimate": true,
          "maxRank": 1,
          "cost": 5
        }
      ]
    },
    {
      "id": "combat",
      "name": "舰队作战",
      "title": "战争领主",
      "nodes": [
        {
          "id": "combat_fire",
          "name": "火力集中",
          "effect": "全舰队伤害",
          "perLevel": 2,
          "unit": "%",
          "requiresSpent": 0,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "combat_defense",
          "name": "防御矩阵",
          "effect": "全舰队护盾、装甲、结构上限",
          "perLevel": 3,
          "unit": "%",
          "requiresSpent": 0,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "combat_aim",
          "name": "精准射击",
          "effect": "命中",
          "perLevel": 1,
          "unit": "数值",
          "requiresSpent": 5,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "combat_dodge",
          "name": "战术机动",
          "effect": "闪避",
          "perLevel": 1,
          "unit": "数值",
          "requiresSpent": 5,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "combat_training",
          "name": "实战训练",
          "effect": "六项战斗技能经验",
          "perLevel": 5,
          "unit": "%",
          "requiresSpent": 10,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "combat_elite",
          "name": "斩首行动",
          "effect": "对精英及首领伤害额外乘1.20",
          "ultimate": true,
          "maxRank": 1,
          "cost": 5
        },
        {
          "id": "combat_last",
          "name": "最后防线",
          "effect": "本舰结构低于30%时受到的伤害乘0.75",
          "ultimate": true,
          "maxRank": 1,
          "cost": 5
        }
      ]
    },
    {
      "id": "explore",
      "name": "深空探索",
      "title": "文明追寻者",
      "nodes": [
        {
          "id": "explore_speed",
          "name": "快速解析",
          "effect": "考古速度",
          "perLevel": 3,
          "unit": "%",
          "requiresSpent": 0,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "explore_success",
          "name": "信号增强",
          "effect": "考古成功率",
          "perLevel": 1,
          "unit": "百分点",
          "requiresSpent": 0,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "explore_probe",
          "name": "探针维护",
          "effect": "探针消耗",
          "perLevel": -3,
          "unit": "%",
          "requiresSpent": 5,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "explore_rare",
          "name": "文物鉴定",
          "effect": "稀有文物获取概率相对提高",
          "perLevel": 4,
          "unit": "%",
          "requiresSpent": 5,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "explore_training",
          "name": "遗迹研究",
          "effect": "考古技能经验",
          "perLevel": 5,
          "unit": "%",
          "requiresSpent": 10,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "explore_second",
          "name": "二次解析",
          "effect": "成功后10%概率额外获得一次普通考古战利品",
          "ultimate": true,
          "maxRank": 1,
          "cost": 5
        },
        {
          "id": "explore_cosmic",
          "name": "文明追寻者",
          "effect": "考古宇宙奇珍概率相对乘1.50",
          "ultimate": true,
          "maxRank": 1,
          "cost": 5
        }
      ]
    },
    {
      "id": "trade",
      "name": "星际贸易",
      "title": "星际大亨",
      "nodes": [
        {
          "id": "trade_credits",
          "name": "商务谈判",
          "effect": "势力委托星币奖励",
          "perLevel": 4,
          "unit": "%",
          "requiresSpent": 0,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "trade_rep",
          "name": "外交手腕",
          "effect": "势力委托声望",
          "perLevel": 3,
          "unit": "%",
          "requiresSpent": 0,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "trade_lp",
          "name": "功勋授予",
          "effect": "战斗获得的LP",
          "perLevel": 3,
          "unit": "%",
          "requiresSpent": 5,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "trade_supply",
          "name": "采购协议",
          "effect": "每日补给价格",
          "perLevel": -2,
          "unit": "%",
          "requiresSpent": 5,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "trade_bounty",
          "name": "赏金猎人",
          "effect": "剿匪星币收益",
          "perLevel": 3,
          "unit": "%",
          "requiresSpent": 10,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "trade_partner",
          "name": "长期合作",
          "effect": "北京时间每日各势力首个成功委托声望额外乘1.50",
          "ultimate": true,
          "maxRank": 1,
          "cost": 5
        },
        {
          "id": "trade_purchase",
          "name": "战略采购",
          "effect": "每件补给当天第三份只需首份实价的3倍",
          "ultimate": true,
          "maxRank": 1,
          "cost": 5
        }
      ]
    },
    {
      "id": "support",
      "name": "舰队后勤",
      "title": "虚空领航员",
      "nodes": [
        {
          "id": "support_base",
          "name": "能源管理",
          "effect": "母舰核心与能源舱维护燃料消耗",
          "perLevel": -3,
          "unit": "%",
          "requiresSpent": 0,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "support_fuel",
          "name": "节能航行",
          "effect": "战斗与考古燃料消耗",
          "perLevel": -3,
          "unit": "%",
          "requiresSpent": 0,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "support_route",
          "name": "航线优化",
          "effect": "每跳物流距离惩罚",
          "perLevel": -1,
          "unit": "百分点",
          "requiresSpent": 5,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "support_repair",
          "name": "快速维修",
          "effect": "舰船维修速度",
          "perLevel": 5,
          "unit": "%",
          "requiresSpent": 5,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "support_ammo",
          "name": "弹药管理",
          "effect": "战斗弹药消耗",
          "perLevel": -3,
          "unit": "%",
          "requiresSpent": 10,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "support_emergency",
          "name": "应急供能",
          "effect": "母舰缺油工作速度由30%改为50%",
          "ultimate": true,
          "maxRank": 1,
          "cost": 5
        },
        {
          "id": "support_network",
          "name": "物流网络",
          "effect": "已可达的远程作业最终物流效率最低60%",
          "ultimate": true,
          "maxRank": 1,
          "cost": 5
        }
      ]
    },
    {
      "id": "management",
      "name": "军团管理",
      "title": "传奇指挥官",
      "nodes": [
        {
          "id": "management_training",
          "name": "人才培养",
          "effect": "全体团员技能经验",
          "perLevel": 3,
          "unit": "%",
          "requiresSpent": 0,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "management_wage",
          "name": "薪资管理",
          "effect": "团员日薪",
          "perLevel": -3,
          "unit": "%",
          "requiresSpent": 0,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "management_drill",
          "name": "集中演训",
          "effect": "演训舱技能经验",
          "perLevel": 5,
          "unit": "%",
          "requiresSpent": 5,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "management_recruit",
          "name": "招募渠道",
          "effect": "团员签约费用",
          "perLevel": -4,
          "unit": "%",
          "requiresSpent": 5,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "management_research",
          "name": "科研统筹",
          "effect": "科技研究速度",
          "perLevel": 2,
          "unit": "%",
          "requiresSpent": 10,
          "maxRank": 5,
          "cost": 1
        },
        {
          "id": "management_hunter",
          "name": "人才猎头",
          "effect": "自然刷新额外1人，稀有85%、史诗13%、传奇2%；所有候选共用保底，第13名起提高，第30名必出",
          "ultimate": true,
          "maxRank": 1,
          "cost": 5
        },
        {
          "id": "management_staff",
          "name": "军团编制",
          "effect": "免薪名额从3人提高到5人",
          "ultimate": true,
          "maxRank": 1,
          "cost": 5
        }
      ]
    }
  ]
};
});
