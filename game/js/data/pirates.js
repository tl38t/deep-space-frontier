/* 深空星疆 · 敌方编队数据（data/pirates.js）
 *
 * ⚠️ 数据来源：EVE-IDLE 正本 js/data/combat.js 的 ENEMY_DATABASE（2026-10-31 整组搬入）。
 *    hp / hit / dodge / baseDamage 全部为 1 代原值，未做任何缩放、未自创系数。
 *    只有「哪几型编成一队」是本作的分档映射（见 BAND_COMPOSITION）。
 *
 * 为什么必须整组搬：
 *   敌舰血量、我方武器伤害、命中率三者是同一量纲。若只搬武器不搬敌舰（或反之），
 *   击杀时间（TTK）就会失真——这正是 2026-10-31 之前用 HP_PER_POWER/DPS_PER_POWER
 *   自创缩放系数造成的错误（敌我耗时比与 1 代差 115 倍，敌人形同空气）。
 *
 * 分档映射：按 1 代敌舰等级段切 5 档（与 starmap 的安等分档一一对应）
 *   band1 高安  → lv1  normal + lv10 elite
 *   band2 边境  → lv20 normal + lv25 elite
 *   band3 低安  → lv40 normal + lv45 elite
 *   band4 深空  → lv60 normal + lv65 elite
 *   band5 0.0   → lv80 normal + lv82 elite
 * ★ 2026-12-02 追加 band6（lv90/92/99 深域超旗）与 band7（lv110 泰坦 boss），
 *   逐值搬自 1 代 ENEMY_DATABASE；普通星图据点仍封顶 band5。
 *
 * 三势力的三防分布是 1 代的原生设计，天然对应三种武器克制：
 *   苍穹劫团 护盾厚（220/88/55）  → 激光（克护盾）好用
 *   赤誓教团 装甲厚（88/220/55）  → 导弹（克装甲）好用
 *   静默集群 结构厚（88/55/220）  → 射弹（克结构）好用
 *   （旧版「随安等变化」的三防占比是自创，已删除）
 *
 * 编队构成：2 普通 + 1 精英（UI 战斗面板固定 3 张敌舰卡）
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    var NSK = root.NSK || (root.NSK = {});
    NSK.Data = NSK.Data || {};
    NSK.Data.Pirates = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const KIND_CN = { normal: "普通", elite: "精英", boss: "BOSS" };

  // ---- 1 代敌舰原始数值（ENEMY_DATABASE 摘录，逐值照搬）----
  // 字段：name 中文名 / level 等级 / kind 类型 / hp 三防 / hit 命中 / dodge 闪避 / baseDamage 每轮伤害 / iskDrop 赏金
  const SHIPS = {
    angel: {
      factionName: "苍穹劫团",
      normal: {
        1: { id: "scout",             name: "苍穹劫团侦察兵",       level: 1,  kind: "normal", hp: { shield: 220,  armor: 88,   structure: 55    }, hit: 100, dodge: 30, baseDamage: 40,   iskDrop: 500  },
        2: { id: "patrol_destroyer",  name: "苍穹劫团巡猎驱逐舰",   level: 20, kind: "normal", hp: { shield: 545,  armor: 220,  structure: 135   }, hit: 120, dodge: 45, baseDamage: 94,   iskDrop: 500  },
        3: { id: "strike_cruiser",    name: "苍穹劫团突击巡洋舰",   level: 40, kind: "normal", hp: { shield: 1800, armor: 720,  structure: 450   }, hit: 145, dodge: 55, baseDamage: 310,  iskDrop: 1000 },
        4: { id: "siege_battleship",  name: "苍穹劫团攻城战列舰",   level: 60, kind: "normal", hp: { shield: 5400, armor: 2160, structure: 1350  }, hit: 170, dodge: 45, baseDamage: 930,  iskDrop: 2000 },
        5: { id: "frontier_capital",  name: "苍穹劫团边疆旗舰",     level: 80, kind: "normal", hp: { shield: 15000, armor: 6000, structure: 3750 }, hit: 310, dodge: 65, baseDamage: 1800, iskDrop: 4000 },
        // ---- band6 超旗 / band7 泰坦（2026-12-02 搬入，1 代 combat.js ENEMY_DATABASE 逐值照搬）----
        // 来源：band6 = 1 代 lv90 深渊超级旗舰（angel_deep_domain.enemyPool.normal）
        //       band7 = 1 代 lv110 亡灵统御者的护航（precursor_abyss_echo.enemyPool.normal，同为 abyssal_supercapital）
        6: { id: "abyssal_supercapital", name: "苍穹劫团深渊超级旗舰", level: 90, kind: "normal", hp: { shield: 27000, armor: 10800, structure: 6750 }, hit: 380, dodge: 75, baseDamage: 2900, iskDrop: 8000 },
        7: { id: "abyssal_supercapital", name: "苍穹劫团深渊超级旗舰", level: 90, kind: "normal", hp: { shield: 27000, armor: 10800, structure: 6750 }, hit: 380, dodge: 75, baseDamage: 2900, iskDrop: 8000 },
      },
      elite: {
        1: { id: "raider",            name: "苍穹劫团突击舰",       level: 10, kind: "elite",  hp: { shield: 550,   armor: 220,   structure: 110   }, hit: 130, dodge: 40, baseDamage: 59,   iskDrop: 1500 },
        2: { id: "raider_destroyer",  name: "苍穹劫团掠袭驱逐舰",   level: 25, kind: "elite",  hp: { shield: 1200,  armor: 500,   structure: 300   }, hit: 150, dodge: 60, baseDamage: 141,  iskDrop: 1500 },
        3: { id: "war_cruiser",       name: "苍穹劫团战斗巡洋舰",   level: 45, kind: "elite",  hp: { shield: 4140,  armor: 1620,  structure: 900   }, hit: 180, dodge: 70, baseDamage: 465,  iskDrop: 3000 },
        4: { id: "marauder_battleship", name: "苍穹劫团掠袭战列舰", level: 65, kind: "elite",  hp: { shield: 12420, armor: 4860,  structure: 2700  }, hit: 210, dodge: 60, baseDamage: 1395, iskDrop: 6000 },
        // ★ P1b：auraDamage 是 1 代原值（data/combat.js 该条目带 auraDamage:1.3）。
        //   在场时其余敌舰伤害 ×1.3（自身不吃）。P0 搬数据时漏了这一字段，P1b 补。
        5: { id: "frontier_commander", name: "苍穹劫团边疆指挥舰",  level: 82, kind: "elite",  hp: { shield: 37500, armor: 15000, structure: 9375  }, hit: 320, dodge: 68, baseDamage: 1800, auraDamage: 1.3, iskDrop: 12000 },
        // band6 = 1 代 lv92 深渊指挥舰（angel_deep_domain.enemyPool.elite）；band7 沿用同一 elite 作 10/10 护航
        6: { id: "abyssal_commander", name: "苍穹劫团深渊指挥舰", level: 92, kind: "elite", hp: { shield: 67500, armor: 27000, structure: 16875 }, hit: 380, dodge: 75, baseDamage: 2900, auraDamage: 1.3, iskDrop: 20000 },
        7: { id: "abyssal_commander", name: "苍穹劫团深渊指挥舰", level: 92, kind: "elite", hp: { shield: 67500, armor: 27000, structure: 16875 }, hit: 380, dodge: 75, baseDamage: 2900, auraDamage: 1.3, iskDrop: 20000 },
      },
      // ★ 2026-11-27 P0：boss 档（1 代 ENEMY_DATABASE 逐值照搬）。第 20 波强制出现，不参与抽签。
      //   对照 1 代据点→boss：lv1 高安=commander(lv20) / lv20 边境=hunter_commander(lv30) /
      //   lv40 低安=fleet_commander(lv50) / lv60 深空=war_master(lv70) / lv80 0.0=outer_reach_overseer(lv90)。
      //   ⚠️ 三势力的三防分布沿用 1 代原生设计：苍穹护盾厚 / 赤誓装甲厚 / 静默结构厚。
      boss: {
        1: { id: "commander",            name: "苍穹劫团指挥官",     level: 20, kind: "boss", hp: { shield: 1853,  armor: 65,    structure: 32    }, hit: 160, dodge: 50, baseDamage: 96,   iskDrop: 4000  },
        2: { id: "hunter_commander",     name: "苍穹劫团猎杀指挥官", level: 30, kind: "boss", hp: { shield: 4200,  armor: 200,   structure: 100   }, hit: 200, dodge: 70, baseDamage: 308,  iskDrop: 4000  },
        3: { id: "fleet_commander",      name: "苍穹劫团舰队指挥官", level: 50, kind: "boss", hp: { shield: 14040, armor: 630,   structure: 270   }, hit: 235, dodge: 85, baseDamage: 990,  iskDrop: 8000  },
        4: { id: "war_master",           name: "苍穹劫团战争主宰",   level: 70, kind: "boss", hp: { shield: 42120, armor: 1890,  structure: 810   }, hit: 270, dodge: 70, baseDamage: 2970, iskDrop: 16000 },
        5: { id: "outer_reach_overseer", name: "苍穹劫团外环督军",   level: 90, kind: "boss", hp: { shield: 117000, armor: 5250, structure: 2250  }, hit: 400, dodge: 85, baseDamage: 5700, iskDrop: 32000 },
        // band6 = 1 代 lv99 苍穹劫团深域战争领主（deep_domain_overlord）
        6: { id: "deep_domain_overlord", name: "苍穹劫团深域战争领主", level: 99, kind: "boss", hp: { shield: 210600, armor: 9450, structure: 4050 }, hit: 480, dodge: 95, baseDamage: 9000, iskDrop: 64000 },
        // band7 = 1 代 lv110 亡灵统御者（deathspace_10_overlord，10/10 深渊回响终局 boss = 泰坦模型）
        //   ★ 特殊字段 bossHealPct/bossHealEvery/enrageMul/enrageAt/repairSuppr 已在 SPECIAL_FIELDS 登记，fleetFor 会透传。
        7: { id: "deathspace_10_overlord", name: "亡灵统御者", level: 110, kind: "boss", hp: { shield: 2400000, armor: 1800000, structure: 1800000 }, hit: 480, dodge: 95, baseDamage: 45000, bossHealPct: 0.04, bossHealEvery: 5, enrageMul: 1.5, enrageAt: 0.3, repairSuppr: 0.4, iskDrop: 200000 },
      },
    },
    blood: {
      factionName: "赤誓教团",
      normal: {
        1: { id: "acolyte",           name: "赤誓教团侍僧",         level: 1,  kind: "normal", hp: { shield: 88,   armor: 220,   structure: 55    }, hit: 110, dodge: 25, baseDamage: 44,   iskDrop: 500  },
        2: { id: "ritual_destroyer",  name: "赤誓教团仪式驱逐舰",   level: 20, kind: "normal", hp: { shield: 220,  armor: 545,   structure: 135   }, hit: 130, dodge: 40, baseDamage: 82,   iskDrop: 500  },
        3: { id: "sermon_cruiser",    name: "赤誓教团布道巡洋舰",   level: 40, kind: "normal", hp: { shield: 702,  armor: 1755,  structure: 439   }, hit: 155, dodge: 50, baseDamage: 280,  iskDrop: 1000 },
        4: { id: "iron_battleship",   name: "赤誓教团铁律战列舰",   level: 60, kind: "normal", hp: { shield: 2106, armor: 5265,  structure: 1317  }, hit: 180, dodge: 40, baseDamage: 840,  iskDrop: 2000 },
        5: { id: "covenant_capital",  name: "赤誓教团圣约旗舰",     level: 80, kind: "normal", hp: { shield: 5850, armor: 14625, structure: 3656  }, hit: 320, dodge: 60, baseDamage: 1620, iskDrop: 4000 },
        // band6 = 1 代 lv90 深渊超级旗舰；band7 = 1 代 10/10 先驱编队的 normal（跨势力共用）
        6: { id: "abyssal_blood_supercapital", name: "赤誓教团深渊超级旗舰", level: 90, kind: "normal", hp: { shield: 10530, armor: 26325, structure: 6581 }, hit: 390, dodge: 70, baseDamage: 2610, iskDrop: 8000 },
        7: { id: "abyssal_supercapital", name: "苍穹劫团深渊超级旗舰", level: 90, kind: "normal", hp: { shield: 27000, armor: 10800, structure: 6750 }, hit: 380, dodge: 75, baseDamage: 2900, iskDrop: 8000 },
      },
      elite: {
        1: { id: "priest",            name: "赤誓教团祭司",         level: 10, kind: "elite",  hp: { shield: 220,  armor: 550,   structure: 110   }, hit: 140, dodge: 35, baseDamage: 66,   iskDrop: 1500 },
        2: { id: "blood_destroyer",   name: "苦修弹鼓艇",           modelId: "hybrid_t25", level: 25, kind: "elite",  hp: { shield: 500,  armor: 1200,  structure: 300   }, hit: 160, dodge: 55, baseDamage: 123,  iskDrop: 1500 },
        3: { id: "sacrament_cruiser", name: "赤誓教团圣礼巡洋舰",   level: 45, kind: "elite",  hp: { shield: 1580, armor: 4037,  structure: 878   }, hit: 190, dodge: 65, baseDamage: 420,  iskDrop: 3000 },
        4: { id: "apostle_battleship", name: "审判铸造舰",           modelId: "hybrid_t45", level: 65, kind: "elite",  hp: { shield: 4740, armor: 12111, structure: 2634  }, hit: 220, dodge: 55, baseDamage: 1260, iskDrop: 6000 },
        5: { id: "covenant_commander", name: "赤誓教团圣约指挥舰",  level: 82, kind: "elite",  hp: { shield: 14625, armor: 36563, structure: 9141 }, hit: 330, dodge: 63, baseDamage: 1620, auraDamage: 1.3, iskDrop: 12000 },
        // band6 = 1 代 lv92 深渊指挥舰；band7 = 1 代 10/10 先驱编队的 elite（跨势力共用）
        6: { id: "abyssal_blood_commander", name: "启示录军火圣环", modelId: "hybrid_t65", level: 92, kind: "elite", hp: { shield: 26325, armor: 65813, structure: 16453 }, hit: 390, dodge: 70, baseDamage: 2610, auraDamage: 1.3, iskDrop: 20000 },
        7: { id: "abyssal_commander", name: "苍穹劫团深渊指挥舰", level: 92, kind: "elite", hp: { shield: 67500, armor: 27000, structure: 16875 }, hit: 380, dodge: 75, baseDamage: 2900, auraDamage: 1.3, iskDrop: 20000 },
      },
      boss: {
        1: { id: "cardinal",                name: "赤誓教团主教",       level: 20, kind: "boss", hp: { shield: 65,     armor: 1853,  structure: 32    }, hit: 170, dodge: 45, baseDamage: 96,   iskDrop: 4000  },
        2: { id: "high_priest",             name: "赤誓教团大祭司",     level: 30, kind: "boss", hp: { shield: 200,    armor: 4200,  structure: 100   }, hit: 210, dodge: 65, baseDamage: 260,  iskDrop: 4000  },
        3: { id: "blood_archon",            name: "赤誓教团鲜血执政官", level: 50, kind: "boss", hp: { shield: 614,    armor: 13689, structure: 263   }, hit: 245, dodge: 80, baseDamage: 840,  iskDrop: 8000  },
        4: { id: "blood_sovereign",         name: "赤誓教团鲜血君王",   level: 70, kind: "boss", hp: { shield: 1842,   armor: 41067, structure: 789   }, hit: 280, dodge: 65, baseDamage: 2570, iskDrop: 16000 },
        5: { id: "outer_reliquary_overseer", name: "赤誓教团外环圣主",  level: 90, kind: "boss", hp: { shield: 5119,   armor: 114075, structure: 2194 }, hit: 410, dodge: 80, baseDamage: 5130, iskDrop: 32000 },
        // band6 = 1 代 lv99 赤誓教团深域大君（deep_reliquary_overlord）
        6: { id: "deep_reliquary_overlord", name: "赤誓教团深域大君", level: 99, kind: "boss", hp: { shield: 9214, armor: 205335, structure: 3949 }, hit: 490, dodge: 90, baseDamage: 8100, iskDrop: 64000 },
        // band7 = 1 代 lv110 亡灵统御者（10/10 先驱跨势力 boss，三家同值）
        7: { id: "deathspace_10_overlord", name: "亡灵统御者", level: 110, kind: "boss", hp: { shield: 2400000, armor: 1800000, structure: 1800000 }, hit: 480, dodge: 95, baseDamage: 45000, bossHealPct: 0.04, bossHealEvery: 5, enrageMul: 1.5, enrageAt: 0.3, repairSuppr: 0.4, iskDrop: 200000 },
      },
    },
    sansha: {
      factionName: "静默集群",
      normal: {
        1: { id: "drone",                   name: "静默集群无人机",     level: 1,  kind: "normal", hp: { shield: 88,    armor: 55,    structure: 220   }, hit: 90,  dodge: 35, baseDamage: 42,   iskDrop: 500  },
        2: { id: "control_destroyer",       name: "静默集群控制驱逐舰", level: 20, kind: "normal", hp: { shield: 220,   armor: 135,   structure: 545   }, hit: 110, dodge: 50, baseDamage: 74,   iskDrop: 500  },
        3: { id: "assimilation_cruiser",    name: "静默集群同化巡洋舰", level: 40, kind: "normal", hp: { shield: 720,   armor: 450,   structure: 1800  }, hit: 135, dodge: 60, baseDamage: 250,  iskDrop: 1000 },
        4: { id: "command_battleship",      name: "静默集群指令战列舰", level: 60, kind: "normal", hp: { shield: 2160,  armor: 1350,  structure: 5400  }, hit: 160, dodge: 50, baseDamage: 750,  iskDrop: 2000 },
        5: { id: "nexus_capital",           name: "静默集群枢纽旗舰",   level: 80, kind: "normal", hp: { shield: 6000,  armor: 3750,  structure: 15000 }, hit: 300, dodge: 70, baseDamage: 1440, iskDrop: 4000 },
        // band6 = 1 代 lv90 深渊超级旗舰；band7 = 1 代 10/10 先驱编队的 normal（跨势力共用）
        6: { id: "abyssal_nexus_supercapital", name: "静默集群深渊超级旗舰", level: 90, kind: "normal", hp: { shield: 10800, armor: 6750, structure: 27000 }, hit: 370, dodge: 80, baseDamage: 2320, iskDrop: 8000 },
        7: { id: "abyssal_supercapital", name: "苍穹劫团深渊超级旗舰", level: 90, kind: "normal", hp: { shield: 27000, armor: 10800, structure: 6750 }, hit: 380, dodge: 75, baseDamage: 2900, iskDrop: 8000 },
      },
      elite: {
        1: { id: "sentinel",                name: "静默集群哨兵",       level: 10, kind: "elite",  hp: { shield: 220,   armor: 110,   structure: 550   }, hit: 120, dodge: 45, baseDamage: 63,   iskDrop: 1500 },
        2: { id: "sentinel_destroyer",      name: "T2.5 碎叉蛛影级",   modelId: "structure_hybrid_t25", level: 25, kind: "elite", hp: { shield: 500, armor: 300, structure: 1200 }, hit: 140, dodge: 65, baseDamage: 111, iskDrop: 1500 },
        3: { id: "dominion_cruiser",        name: "静默集群统御巡洋舰", level: 45, kind: "elite",  hp: { shield: 1620,  armor: 900,   structure: 4140  }, hit: 170, dodge: 75, baseDamage: 375,  iskDrop: 3000 },
        4: { id: "domination_battleship",   name: "T4.5 冥环攻城级",   modelId: "structure_hybrid_t45", level: 65, kind: "elite", hp: { shield: 4860, armor: 2700, structure: 12420 }, hit: 200, dodge: 65, baseDamage: 1125, iskDrop: 6000 },
        5: { id: "nexus_commander",         name: "静默集群枢纽指挥舰", level: 82, kind: "elite",  hp: { shield: 15000, armor: 9375,  structure: 37500 }, hit: 310, dodge: 73, baseDamage: 1440, auraDamage: 1.3, iskDrop: 12000 },
        // band6 = 1 代 lv92 深渊指挥舰；band7 = 1 代 10/10 先驱编队的 elite（跨势力共用）
        6: { id: "abyssal_nexus_commander", name: "T6.5 永寂裂星级", modelId: "structure_hybrid_t65", level: 92, kind: "elite", hp: { shield: 27000, armor: 16875, structure: 67500 }, hit: 370, dodge: 80, baseDamage: 2320, auraDamage: 1.3, iskDrop: 20000 },
        7: { id: "abyssal_commander", name: "苍穹劫团深渊指挥舰", level: 92, kind: "elite", hp: { shield: 67500, armor: 27000, structure: 16875 }, hit: 380, dodge: 75, baseDamage: 2900, auraDamage: 1.3, iskDrop: 20000 },
      },
      boss: {
        1: { id: "overlord",             name: "静默集群领主",     level: 20, kind: "boss", hp: { shield: 65,    armor: 32,    structure: 1853  }, hit: 150, dodge: 55, baseDamage: 96,   iskDrop: 4000  },
        2: { id: "control_overlord",     name: "静默集群控制领主", level: 30, kind: "boss", hp: { shield: 200,   armor: 100,   structure: 4200  }, hit: 190, dodge: 75, baseDamage: 226,  iskDrop: 4000  },
        3: { id: "nexus_overlord",       name: "静默集群枢纽领主", level: 50, kind: "boss", hp: { shield: 630,   armor: 270,   structure: 14040 }, hit: 225, dodge: 90, baseDamage: 801,  iskDrop: 8000  },
        4: { id: "matrix_overlord",      name: "静默集群矩阵领主", level: 70, kind: "boss", hp: { shield: 1890,  armor: 810,   structure: 42120 }, hit: 260, dodge: 75, baseDamage: 2550, iskDrop: 16000 },
        5: { id: "outer_array_overseer", name: "静默集群外环主脑", level: 90, kind: "boss", hp: { shield: 5250,  armor: 2250,  structure: 117000 }, hit: 390, dodge: 90, baseDamage: 4560, iskDrop: 32000 },
        // band6 = 1 代 lv99 静默集群深域主宰（deep_nexus_overlord）
        6: { id: "deep_nexus_overlord", name: "静默集群深域主宰", level: 99, kind: "boss", hp: { shield: 9450, armor: 4050, structure: 210600 }, hit: 470, dodge: 100, baseDamage: 7200, iskDrop: 64000 },
        // band7 = 1 代 lv110 亡灵统御者（10/10 先驱跨势力 boss，三家同值）
        7: { id: "deathspace_10_overlord", name: "亡灵统御者", level: 110, kind: "boss", hp: { shield: 2400000, armor: 1800000, structure: 1800000 }, hit: 480, dodge: 95, baseDamage: 45000, bossHealPct: 0.04, bossHealEvery: 5, enrageMul: 1.5, enrageAt: 0.3, repairSuppr: 0.4, iskDrop: 200000 },
      },
    },
  };

  // 默认编队：2 普通 + 1 精英。
  // ★ 2026-11-27 P0 起**只作为向后兼容默认值**（`fleetFor` 不传 compId 时使用），
  //   真实战斗每波由 rollFormation 按 band 的池抽签（见 BAND_FORMATION_POOLS）。
  //   保留它是为了让探针（sim/arch_probe.mjs:1248 断言 3 艘）与所有旧调用点行为完全不变。
  const BAND_COMPOSITION = {
    1: ["normal", "normal", "elite"],
    2: ["normal", "normal", "elite"],
    3: ["normal", "normal", "elite"],
    4: ["normal", "normal", "elite"],
    5: ["normal", "normal", "elite"],
    6: ["normal", "normal", "elite"],
    7: ["normal", "normal", "elite"],
  };

  // ★ 2026-11-27 P0：band → 编队池（1 代 js/data/combat.js:95-131 的 COMBAT_FORMATION_POOLS 逐值照搬）
  // ⚠️⚠️ **各安等的池不同** —— 这是 1 代的核心手感：越危险，精英编队占比越高。
  //   含精英概率：band1 10% → band2 30% → band3 40% → band4 50% → band5 60%。
  //   本作 band 与 1 代池的对应：
  //     1 → highsec   (安等 1.0-0.8)
  //     2 → bordersec (安等 0.7-0.5)
  //     3 → lowsec    (安等 0.4-0.3)
  //     4 → deepsec   (安等 0.2-0.1)
  //     5 → nullsec   (安等 0.0 外环)
  //   ⚠️ band5 用 nullsec **不是** deepnull：0.0 星域高档节点为 band5，
  //      band5 敌舰是 lv80/lv82，对应 1 代「0.0 外环」（data/combat.js:166-168，formationPool:"nullsec"）。
  //      deepnull 对应 lv90 深层 / lv110 深渊，本作没有这两档敌舰，暂不接（将来加深层星域再启用）。
  //   ★ 2026-12-04 接回 1 代 getFactionEliteChanceBonus（负势力声望拉高精英率）：
  //      映射表在 1 代 js/systems/reputation.js:12-16 的 BANDS[].eliteBonus
  //      （警戒 +5% / 敌对 +15% / 死敌 +30%），重分配算法见下方 formationPoolFor。
  //      声望档走本作 signOf()（阈值 -200/-2000/-8000），不照抄 1 代分数。
  const BAND_FORMATION_POOLS = {
    1: [ { id: "2_normal",         normal: 2, elite: 0, chance: 0.45 },
         { id: "3_normal",         normal: 3, elite: 0, chance: 0.45 },
         { id: "2_normal_1_elite", normal: 2, elite: 1, chance: 0.08 },
         { id: "3_normal_1_elite", normal: 3, elite: 1, chance: 0.02 } ],
    2: [ { id: "2_normal",         normal: 2, elite: 0, chance: 0.30 },
         { id: "3_normal",         normal: 3, elite: 0, chance: 0.40 },
         { id: "2_normal_1_elite", normal: 2, elite: 1, chance: 0.20 },
         { id: "3_normal_1_elite", normal: 3, elite: 1, chance: 0.10 } ],
    3: [ { id: "2_normal",         normal: 2, elite: 0, chance: 0.25 },
         { id: "3_normal",         normal: 3, elite: 0, chance: 0.35 },
         { id: "2_normal_1_elite", normal: 2, elite: 1, chance: 0.25 },
         { id: "3_normal_1_elite", normal: 3, elite: 1, chance: 0.15 } ],
    4: [ { id: "2_normal",         normal: 2, elite: 0, chance: 0.20 },
         { id: "3_normal",         normal: 3, elite: 0, chance: 0.30 },
         { id: "2_normal_1_elite", normal: 2, elite: 1, chance: 0.30 },
         { id: "3_normal_1_elite", normal: 3, elite: 1, chance: 0.20 } ],
    5: [ { id: "2_normal",         normal: 2, elite: 0, chance: 0.15 },
         { id: "3_normal",         normal: 3, elite: 0, chance: 0.25 },
         { id: "2_normal_1_elite", normal: 2, elite: 1, chance: 0.35 },
         { id: "3_normal_1_elite", normal: 3, elite: 1, chance: 0.25 } ],
    // ---- 2026-12-02 搬入：1 代 deepnull 池原值（1 代 combat.js:126，逐值照搬）----
    //   用于 band6 深域 / band7 10/10 终局；普通星带仍只到 band5，不会抽到这两档。
    6: [ { id: "2_normal",         normal: 2, elite: 0, chance: 0.10 },
         { id: "3_normal",         normal: 3, elite: 0, chance: 0.20 },
         { id: "2_normal_1_elite", normal: 2, elite: 1, chance: 0.35 },
         { id: "3_normal_1_elite", normal: 3, elite: 1, chance: 0.35 } ],
    7: [ { id: "2_normal",         normal: 2, elite: 0, chance: 0.10 },
         { id: "3_normal",         normal: 3, elite: 0, chance: 0.20 },
         { id: "2_normal_1_elite", normal: 2, elite: 1, chance: 0.35 },
         { id: "3_normal_1_elite", normal: 3, elite: 1, chance: 0.35 } ],
  };

  // ================================================================
  // 负声望 → 精英编队率（1 代 systems/reputation.js:12-16 + combat.js:324-334 原样）
  // ----------------------------------------------------------------
  // 1 代 BANDS[].eliteBonus：警戒 +5% / 敌对 +15% / 死敌 +30%，正档 0。
  // 算法不是「多刷精英」，而是重分配池权重：
  //   baseElite   = Σ(池内 elite 项 chance)
  //   wanted      = min(1, baseElite + bonus)
  //   eliteScale  = wanted / baseElite
  //   normalScale = (1 - wanted) / (1 - baseElite)
  //   每项 chance × 对应 scale（第 20 波 boss 固定编队不抽签，天然不受影响）。
  // ⚠️ 唯一出口：在线 rollFormation 与离线 expectedRound 都必须读这里，
  //    否则会出现「在线精英率涨、离线不涨」的分叉。
  // ⚠️ 档位判定走本作 signOf()（阈值 -200/-2000/-8000），不照抄 1 代分数。
  // ⚠️ 只有 angel/blood/sansha 有敌方编队，其余势力无池可重分配。
  // ================================================================
  const ELITE_BONUS_BY_SIGN = Object.freeze({ "-3": 0.30, "-2": 0.15, "-1": 0.05 });
  const ENEMY_FACTIONS = Object.freeze({ angel: 1, blood: 1, sansha: 1 });

  function reputationApi() {
    if (typeof window !== "undefined" && window.NSK && window.NSK.Data && window.NSK.Data.Reputation) return window.NSK.Data.Reputation;
    if (typeof module !== "undefined" && module.exports && typeof require === "function") {
      try { return require("./reputation.js"); } catch (e) { return null; }
    }
    return null;
  }

  function eliteChanceBonus(faction, state) {
    if (!ENEMY_FACTIONS[faction]) return 0;
    const R = reputationApi();
    if (!R || typeof R.signOf !== "function") return 0;
    const list = (state && Array.isArray(state.factions)) ? state.factions : [];
    let rep = 0;
    for (const f of list) {
      if (f && f.id === faction) { rep = Number(f.rep) || 0; break; }
    }
    return ELITE_BONUS_BY_SIGN[R.signOf(rep)] || 0;
  }

  // 返回「按负声望重分配后的」编队池；无加成时原样返回原数组（零开销、旧行为不变）。
  function formationPoolFor(band, faction, state) {
    const base = BAND_FORMATION_POOLS[band] || BAND_FORMATION_POOLS[1];
    const bonus = eliteChanceBonus(faction, state);
    if (!(bonus > 0)) return base;
    let baseElite = 0;
    for (const c of base) if (c.elite) baseElite += c.chance;
    if (!(baseElite > 0 && baseElite < 1)) return base;
    const wanted = Math.min(1, baseElite + bonus);
    const eliteScale = wanted / baseElite;
    const normalScale = (1 - wanted) / (1 - baseElite);
    return base.map(function (c) {
      return { id: c.id, normal: c.normal, elite: c.elite,
        chance: c.chance * (c.elite ? eliteScale : normalScale) };
    });
  }

  // compId → 舰种序列。顺序沿用 1 代 buildCombatWave：先普通、后精英。
  const COMP_KINDS = {
    "2_normal":         ["normal", "normal"],
    "3_normal":         ["normal", "normal", "normal"],
    "2_normal_1_elite": ["normal", "normal", "elite"],
    "3_normal_1_elite": ["normal", "normal", "normal", "elite"],
  };

  // BOSS 波 = 1 个 boss + bossEscortCount 个 normal 护航（1 代 combat.js:321）。
  // 1 代仅「0.0 深层」lv90 据点 bossEscortCount=2，其余全为 1；
  // 本作 band5 对应 1 代「0.0 外环」⇒ 1。
  const BOSS_ESCORT = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 2, 7: 2 };

  // ★ 2026-11-27 P2：整轮肃清功勋（1 代 data/combat.js 每个据点的 clearLp 字段，
  //   `systems/combat.js:1374-1380` 在 wave >= maxWave 时按 clearLp 发 currency:lp）。
  //   1 代按据点**等级**给 7 档真值：lv1→3 / lv20→6 / lv40→10 / lv60→15 / lv80→25 / lv90→30 / 先驱→40。
  //   本作据点强度只由 band 决定（没有 1 代那套 level 字段），故按 band 取前五档；
  //   band5 对应 1 代 lv80（lv90/先驱 属死亡空间外围，本作暂无）。
  const CLEAR_LP_BY_BAND = { 1: 3, 2: 6, 3: 10, 4: 15, 5: 25, 6: 30, 7: 40 };
  function clearLpOf(band) { return CLEAR_LP_BY_BAND[clampBand(band)] || 0; }

  // 该 band 的一轮波数（一轮 = 19 普通波 + 1 boss 波，1 代 maxWave=20）
  const MAX_WAVE = 20;

  // 1 代 ENEMY_DATABASE 的 boss 特殊字段（combat.js 消费）。
  // fleetFor 是逐字段手抄的，漏掉任何一个 = 该机制静默失效，故集中登记、循环透传。
  const SPECIAL_FIELDS = [
    "auraDamage",      // 编队光环：存活时其余敌舰伤害 ×aura（自身不吃）
    "bossHealPct",     // 相位重构：每 bossHealEvery 轮回复 maxTotal × pct
    "bossHealEvery",
    "enrageMul",       // 狂暴：自身血量比 < enrageAt 时，自身伤害 ×enrageMul
    "enrageAt",
    "repairSuppr",     // 抑制修理：存活时我方维修 ×(1 - s)
  ];

  function compKinds(compId, band) {
    if (compId === "boss") {
      const n = BOSS_ESCORT[clampBand(band)] || 1;
      const arr = ["boss"];
      for (let i = 0; i < n; i++) arr.push("normal");
      return arr;
    }
    return COMP_KINDS[compId] || BAND_COMPOSITION[clampBand(band)];
  }

  // 抽签：按该 band 池的权重掷一次。返回 { compId, normal, elite, boss }
  // randomFn 可注入（探针钉桩用）；省略则 Math.random。
  // faction/state 只用于负声望权重重分配；不传 = 原池，旧探针行为完全不变。
  function rollFormation(band, randomFn, faction, state) {
    const b = clampBand(band);
    const pool = formationPoolFor(b, faction, state);
    const roll = (typeof randomFn === "function") ? randomFn : Math.random;
    const v = roll();
    let cum = 0;
    for (let i = 0; i < pool.length; i++) {
      cum += pool[i].chance;
      if (v < cum) return { compId: pool[i].id, normal: pool[i].normal, elite: pool[i].elite, boss: 0 };
    }
    const last = pool[pool.length - 1];
    return { compId: last.id, normal: last.normal, elite: last.elite, boss: 0 };
  }

  // BOSS 波固定编队（不抽签）
  function bossFormation(band) {
    const b = clampBand(band);
    return { compId: "boss", normal: BOSS_ESCORT[b] || 1, elite: 0, boss: 1 };
  }

  const BAND_TITLE = { 1: "游猎编队", 2: "劫掠编队", 3: "猎杀编队", 4: "深空战团", 5: "旗舰战团", 6: "深域战团", 7: "终局编队" };

  // ★ 2026-12-02：上限 5→7。1 代 band6（深域王庭 lv90/92/99）与 band7（10/10 深渊回响 lv110 泰坦 boss）
  //   敌舰已逐值搬入 SHIPS；clampBand 若仍封顶 5，fleetFor(6/7) 会被静默压回 band5 —— 搬了也取不到。
  //   ⚠️ 星图据点 band 仍由 raids.js 封顶 5；band6/7 当前只有死亡空间 10/10 数据（入口未开）与
  //   势力击杀任务的门禁上限会用到，不在普通星带出现。
  function clampBand(band) {
    const b = Math.round(Number(band) || 1);
    return Math.min(7, Math.max(1, b));
  }

  function totalOf(hp) { return (hp.shield || 0) + (hp.armor || 0) + (hp.structure || 0); }

  function factionKey(faction) {
    return SHIPS[faction] ? faction : "sansha";
  }

  // 生成某档某势力的敌方编队。
  // ★ 2026-11-27 P0：新增第三参 compId（"2_normal" / "3_normal" / "2_normal_1_elite" /
  //   "3_normal_1_elite" / "boss"）。**省略时退回 BAND_COMPOSITION 默认编队**，
  //   保证原有 4 处调用点（combat.js:309、app.js:83/720、arch_probe.mjs:1521+）与探针断言零影响。
  // 返回 { band, faction, factionName, title, compId, isBossWave, ships[], totalHp, dps, split, evasion, hpSum }
  //   dps      = 编队每轮总伤害（1 代 baseDamage 之和，未乘命中率；命中在我方结算侧算）
  //   split    = 三防在编队总血中的占比（克制判定用当前层，此字段仅供 UI/探针参考）
  //   evasion  = 按血量加权的编队闪避（命中率分母）
  function fleetFor(band, faction, compId) {
    const b = clampBand(band);
    const fac = factionKey(faction);
    const db = SHIPS[fac];
    const comp = compKinds(compId, b);
    const seen = { normal: 0, elite: 0, boss: 0 };
    const isBossWave = compId === "boss";

    const ships = comp.map(function (kind, i) {
      const tpl = db[kind] && db[kind][b];
      if (!tpl) return null;                       // 数据缺失时跳过，不让整队崩掉
      const n = seen[kind]++;
      const maxHp = { shield: tpl.hp.shield, armor: tpl.hp.armor, structure: tpl.hp.structure };
      const ship = {
        id: b + "_" + fac + "_" + tpl.id + "_" + n,
        type: tpl.id,
        name: tpl.name,
        level: tpl.level,
        kind: tpl.kind,
        kindCn: KIND_CN[tpl.kind] || "普通",
        hit: tpl.hit,
        dodge: tpl.dodge,
        baseDamage: tpl.baseDamage,
        iskDrop: tpl.iskDrop,
        maxHp: maxHp,
        hp: { shield: maxHp.shield, armor: maxHp.armor, structure: maxHp.structure },
        total: totalOf(maxHp),
      };
      // ★ P1c 修：boss 特殊机制字段必须**透传**。
      //   P1b 只在 SHIPS 模板上加了 auraDamage，却忘了 fleetFor 是逐字段手抄的 ——
      //   combat.js 读 ships[i].auraDamage / bossHealPct / repairSuppr 全是 undefined，
      //   于是光环、相位重构回血、抑制修理、狂暴四条机制**全是死代码**（本轮一并修）。
      for (let fi = 0; fi < SPECIAL_FIELDS.length; fi++) {
        const k = SPECIAL_FIELDS[fi];
        if (tpl[k] !== undefined) ship[k] = tpl[k];
      }
      if (tpl.modelId) ship.modelId = tpl.modelId;
      return ship;
    }).filter(Boolean);   // 数据缺失时剔除，避免后面解引用 null

    let totalHp = 0, dps = 0, wDodge = 0;
    const sum = { shield: 0, armor: 0, structure: 0 };
    for (const s of ships) {
      totalHp += s.total;
      dps += s.baseDamage;
      wDodge += s.dodge * s.total;
      sum.shield += s.maxHp.shield;
      sum.armor += s.maxHp.armor;
      sum.structure += s.maxHp.structure;
    }
    const split = totalHp > 0
      ? { shield: sum.shield / totalHp, armor: sum.armor / totalHp, structure: sum.structure / totalHp }
      : { shield: 0, armor: 0, structure: 0 };

    return {
      band: b,
      faction: fac,
      factionName: db.factionName,
      title: BAND_TITLE[b],
      compId: compId || "default",
      isBossWave: isBossWave,
      ships: ships,
      totalHp: totalHp,
      dps: dps,
      split: split,
      evasion: totalHp > 0 ? wDodge / totalHp : 30,
      hpSum: sum,
    };
  }

  // ★ 2026-11-27 死亡空间：按 1 代 systems/combat.js buildDeathspaceWave 原式构造单波编队。
  //   每波 = escortNormal 艘普通舰 + 1 艘 boss 当 wave leader（名字用 wave.name），
  //   血量 ×(balance.hp×[finalHp])×wave.hpMult，伤害 ×(balance.damage×[finalDamage])×wave.damageMult，
  //   与 1 代逐值同源。返回结构与 fleetFor 完全一致，可直接喂给 prepareNode 的 fleet 注入口。
  //   ⚠️ 本函数只被死亡空间调用；普通据点的 fleetFor 一行不改。
  function fleetForSite(site, waveIndex) {
    if (!site || !Array.isArray(site.waves)) return null;
    const wi = Math.max(0, Math.min(site.waves.length - 1, Math.round(waveIndex || 1) - 1));
    const w = site.waves[wi];
    if (!w) return null;
    const fac = factionKey(site.faction);
    const db = SHIPS[fac];
    if (!db) return null;                      // precursor 等无模板势力：数据先落库、入口不做
    const b = clampBand(site.band || 1);
    const bal = site.combatBalance || {};
    const isFinal = !!w.final;
    const hpScale = (bal.hp || 1) * (isFinal ? (bal.finalHp || 1) : 1);
    const dmgScale = (bal.damage || 1) * (isFinal ? (bal.finalDamage || 1) : 1);

    function makeShip(kind, seq, scaleHp, scaleDmg, displayName) {
      const tpl = db[kind] && db[kind][b];
      if (!tpl) return null;
      const maxHp = {
        shield: Math.max(1, Math.round(tpl.hp.shield * scaleHp)),
        armor: Math.max(1, Math.round(tpl.hp.armor * scaleHp)),
        structure: Math.max(1, Math.round(tpl.hp.structure * scaleHp)),
      };
      const ship = {
        id: "ds" + b + "_" + fac + "_" + tpl.id + "_" + seq,
        type: tpl.id,
        name: displayName || tpl.name,
        level: tpl.level,
        kind: tpl.kind,
        kindCn: KIND_CN[tpl.kind] || "普通",
        hit: tpl.hit,
        dodge: tpl.dodge,
        baseDamage: Math.max(1, Math.round(tpl.baseDamage * scaleDmg)),
        iskDrop: tpl.iskDrop,
        maxHp: maxHp,
        hp: { shield: maxHp.shield, armor: maxHp.armor, structure: maxHp.structure },
        total: totalOf(maxHp),
        deathspaceLeader: kind === "boss",
        deathspaceWave: wi + 1,
        deathspaceFinal: isFinal,
      };
      for (let fi = 0; fi < SPECIAL_FIELDS.length; fi++) {
        const k = SPECIAL_FIELDS[fi];
        if (tpl[k] !== undefined) ship[k] = tpl[k];
      }
      if (tpl.modelId) ship.modelId = tpl.modelId;
      return ship;
    }

    const ships = [];
    for (let i = 0; i < Math.max(0, Math.round(w.escortNormal || 0)); i++) {
      const s = makeShip("normal", i, hpScale, dmgScale);
      if (s) ships.push(s);
    }
    const leader = makeShip("boss", 0, hpScale * (w.hpMult || 1), dmgScale * (w.damageMult || 1), w.name);
    if (leader) ships.push(leader);

    let totalHp = 0, dps = 0, wDodge = 0;
    const sum = { shield: 0, armor: 0, structure: 0 };
    for (const s of ships) {
      totalHp += s.total;
      dps += s.baseDamage;
      wDodge += s.dodge * s.total;
      sum.shield += s.maxHp.shield;
      sum.armor += s.maxHp.armor;
      sum.structure += s.maxHp.structure;
    }
    return {
      band: b, faction: fac, factionName: db.factionName,
      title: w.name, compId: "ds_wave_" + (wi + 1), isBossWave: isFinal,
      ships: ships, totalHp: totalHp, dps: dps,
      split: totalHp > 0
        ? { shield: sum.shield / totalHp, armor: sum.armor / totalHp, structure: sum.structure / totalHp }
        : { shield: 0, armor: 0, structure: 0 },
      evasion: totalHp > 0 ? wDodge / totalHp : 30,
      hpSum: sum,
    };
  }

  // ★ 2026-12-04 精英难度（1 代 eliteTier>=2 整套倍率，逐值照搬）：
  //   1 代 systems/combat.js:373-376 HP/伤害/经验 ×1.5、闪避 ×1.3；
  //   1 代 core/selectors.js:2666 燃料 ×1.5；1 代 systems/combat.js:599 掉率 ×1.2。
  //   ⚠️ 唯一出口：在线 prepareNode、离线 expectedRound、死亡空间 fleetForSite 三处都读本函数，
  //      保证在线/离线同源、且难度按 nodeId 存（多据点并行互不干扰）。
  //   只认 2＝精英；0＝普通；3（地狱）未开放 → 回退普通（1 代 combat-render.js:1946 同口径）。
  const DIFFICULTY_MULT = {
    hp: 1.5, dmg: 1.5, dodge: 1.3, fuel: 1.5, xp: 1.5, drop: 1.2,
  };
  function difficultyOf(state, nodeId) {
    const d = (state && state.combatDifficulty && typeof state.combatDifficulty === "object")
      ? Number(state.combatDifficulty[nodeId]) : 0;
    return d === 2 ? DIFFICULTY_MULT : null;
  }
  // 编队难度缩放：只乘敌舰三防/伤害/闪避（1 代 createCombatEnemy 的 hp/dmg/dodge 乘区）。
  // 传 null（普通/无难度）时原样返回，零成本、旧档行为不变。
  function scaleFleet(fleet, mult) {
    if (!fleet || !mult) return fleet;
    const ships = fleet.ships.map(function (s) {
      const maxHp = {
        shield: Math.max(1, Math.round((s.maxHp.shield || 0) * mult.hp)),
        armor: Math.max(1, Math.round((s.maxHp.armor || 0) * mult.hp)),
        structure: Math.max(1, Math.round((s.maxHp.structure || 0) * mult.hp)),
      };
      return Object.assign({}, s, {
        maxHp: maxHp,
        hp: { shield: maxHp.shield, armor: maxHp.armor, structure: maxHp.structure },
        total: totalOf(maxHp),
        dodge: Math.max(0, Math.round((Number(s.dodge) || 0) * mult.dodge)),
        baseDamage: Math.max(1, Math.round((Number(s.baseDamage) || 0) * mult.dmg)),
      });
    });
    let totalHp = 0, dps = 0, wDodge = 0;
    const sum = { shield: 0, armor: 0, structure: 0 };
    for (const s of ships) {
      totalHp += s.total; dps += s.baseDamage; wDodge += s.dodge * s.total;
      sum.shield += s.maxHp.shield; sum.armor += s.maxHp.armor; sum.structure += s.maxHp.structure;
    }
    return Object.assign({}, fleet, {
      ships: ships,
      totalHp: totalHp,
      dps: dps,
      evasion: totalHp > 0 ? wDodge / totalHp : 30,
      hpSum: sum,
      split: totalHp > 0
        ? { shield: sum.shield / totalHp, armor: sum.armor / totalHp, structure: sum.structure / totalHp }
        : { shield: 0, armor: 0, structure: 0 },
    });
  }

  // ★ 2026-12-01 击坠声望分值（用户定值）：一艘护卫 0.005 / 驱逐 0.01 / 巡洋 0.015
  //   / 战列 0.02 / 旗舰 0.025 / 超级旗舰 0.03 / 泰坦 0.05。
  //   本作敌人表的「normal/elite/boss × band 1..5」与舰级**一一对应**：
  //     band1 = lv1~lv20   → 护卫舰
  //     band2 = lv20~lv30  → 驱逐舰
  //     band3 = lv40~lv50  → 巡洋舰
  //     band4 = lv60~lv70  → 战列舰
  //     band5 = lv80~lv90  → 旗舰
  //   所以「一艘敌舰值多少声望」= REP_BY_CLASS[band]，不必逐条目建表。
  //   ✅ 2026-12-02：槽位 6（超级旗舰 0.03）/ 7（泰坦 0.05）敌方单位已搬入 ——
  //      band6 = 1 代 lv90/92/99 深域战团；band7 = 1 代 lv110 亡灵统御者（10/10 泰坦模型 boss）。
  //      ⚠️ 玩家泰坦仍是 data/titans.js 的自组装舰，与敌方 band7 是两套数据，勿混。
  const REP_BY_CLASS = { 1: 0.005, 2: 0.01, 3: 0.015, 4: 0.02, 5: 0.025, 6: 0.03, 7: 0.05 };
  const CLASS_CN = { 1: "护卫舰", 2: "驱逐舰", 3: "巡洋舰", 4: "战列舰", 5: "旗舰", 6: "超级旗舰", 7: "泰坦" };
  function repPerKill(band) { return REP_BY_CLASS[clampBand(band)] || 0; }

  // ================================================================
  // 敌舰模板 key（= 1 代 enemy.type）的两个方向索引
  // ----------------------------------------------------------------
  // 为什么需要「按模板 key 反查」：1 代的掉落、赏金、船级**全部是敌舰实例字段**——
  //   `createCombatEnemy` 每只抽一个 key、写进 `enemy.type`、`enemy.kind`；之后
  //     · 赏金 `rawIsk = round(enemy.iskDrop × …)`       （systems/combat.js:1015）
  //     · 货柜 `getEnemyCargoClass(zone.faction, enemy.type)`（data/cargo.js:543）
  //     · 掉率 `CARGO_DROP_CHANCE[enemy.kind]`           （data/cargo.js:537）
  //   本作 §14.5 折叠段没有实例，只有「按模板 key 的计数账本」（Combat 的 kills.byType），
  //   所以要还原 1 代口径，就必须能把一个 key 反查回 kind 与 iskDrop —— 这就是本段。
  // ✅ 已核对：三势力 × 3 kind × 7 band 全表 0 处跨 kind 重复 id，
  //   即同一个 key 不会既是 normal 又是 elite，反查无歧义。
  // ⚠️ SHIPS 是只读常量表，索引懒建一次；热改 SHIPS 必须重置 __byType。
  // ================================================================
  let __byType = null;
  function typeIndex(faction) {
    const fac = factionKey(faction);
    if (!__byType) __byType = Object.create(null);
    if (__byType[fac]) return __byType[fac];
    const db = SHIPS[fac];
    const idx = Object.create(null);
    for (const kind of ["normal", "elite", "boss"]) {
      const slot = db[kind];
      if (!slot) continue;
      for (const b in slot) {
        const e = slot[b];
        if (!e || !e.id) continue;
        if (idx[e.id] && idx[e.id].kind !== kind) {
          if (typeof console !== "undefined" && console.warn) {
            console.warn("[pirates] 同一模板 key 跨 kind：" + e.id
              + "（" + idx[e.id].kind + " / " + kind + "），取先登记者");
          }
          continue;
        }
        idx[e.id] = { kind: kind, iskDrop: Number(e.iskDrop) || 0, name: e.name };
      }
    }
    __byType[fac] = idx;
    return idx;
  }

  // 模板 key → kind（货柜掉率档：1 代 CARGO_DROP_CHANCE[enemy.kind] 的输入）
  function kindOfType(faction, type) {
    if (!type) return null;
    const idx = typeIndex(faction);
    return (idx[type] && idx[type].kind) || null;
  }

  // 模板 key → 单艘赏金（1 代 `enemy.iskDrop` 唯一出口）
  function iskDropOfType(faction, type) {
    if (!type) return 0;
    const idx = typeIndex(faction);
    const v = (idx[type] && idx[type].iskDrop) || 0;
    return (v > 0) ? v : 0;
  }

  // (band, kind) → 该档该类型的模板对象（唯一的「取表」入口，其余访问器都走它）
  function templateOf(band, kind, faction) {
    const f = SHIPS[factionKey(faction)];
    const b = clampBand(band);
    const slot = (kind === "boss") ? f.boss : (kind === "elite") ? f.elite : f.normal;
    return (slot && slot[b]) ? slot[b] : null;
  }

  // ★ 2026-12-04：单艘敌舰的赏金（星币）取值出口 —— 1 代逐杀口径的唯一数据源。
  //   1 代 js/systems/combat.js:1015：`rawIsk = round(enemy.iskDrop × zone.iskMulti × mtu × getEliteDropMult)`
  //   ⇒ 星币是**逐杀**掉落的，每艘敌舰发它自己表里的 iskDrop，与「波数」「参战人数」无关。
  //   ⚠️ 本值是 band+kind 唯一定位到的那一个模板的值；结算账本走 iskDropOfType（按 key 取），
  //      二者今天完全同值，只是入参不同 —— 本函数供「按 kind 展示/预估」的调用方使用。
  function iskDropOf(band, kind, faction) {
    const t = templateOf(band, kind, faction);
    return t ? iskDropOfType(faction, t.id) : 0;
  }

  // 该 (band, kind) 在本势力下的**全部**模板 key（1 代 `zone.enemyPool[kind]` 的同构）。
  // ⚠️ 今天恒为 1 条（SHIPS[f][kind][band] 是单对象，1 代 60 个 enemyPool 条目也全是长度 1）。
  //   返回数组是为了让「将来某档混入两种精英」时，展示层天然按模板加权、不必再改结构。
  function templatesOf(band, kind, faction) {
    const t = templateOf(band, kind, faction);
    return t ? [t.id] : [];
  }

  // 兼容接口：某档编队总血 / 每轮总伤害（供探针与 UI 快速取用）
  // ⚠️ 2026-11-01 清理：删掉 totalHp(band) / fleetDps(band) 两个只取 angel 势力的
  //    便捷 wrapper（无人调用，且默认势力会让调用方误以为「强度与势力无关」）。
  //    要强度就 fleetFor(band, faction) 现取，势力不同血量/火力本来就不同。

  return {
    FACTION_NAME: { angel: "苍穹劫团", blood: "赤誓教团", sansha: "静默集群" },
    SHIPS: SHIPS,
    BAND_COMPOSITION: BAND_COMPOSITION,
    BAND_FORMATION_POOLS: BAND_FORMATION_POOLS,   // ★ P0：band → 编队池（各安等不同）
    CLEAR_LP_BY_BAND: CLEAR_LP_BY_BAND,           // ★ P2：整轮肃清功勋（1 代 zone.clearLp）
    COMP_KINDS: COMP_KINDS,
    BOSS_ESCORT: BOSS_ESCORT,
    MAX_WAVE: MAX_WAVE,
    fleetForSite: fleetForSite,                // ★ 死亡空间单波编队（1 代 buildDeathspaceWave 原式）
    KIND_CN: KIND_CN,
    clampBand: clampBand,
    factionKey: factionKey,
    compKinds: compKinds,
    clearLpOf: clearLpOf,
    REP_BY_CLASS: REP_BY_CLASS,       // ★ 2026-12-01 击坠声望：舰级 → 单艘声望
    CLASS_CN: CLASS_CN,
    repPerKill: repPerKill,           // band → 单艘声望（band 即舰级）
    iskDropOf: iskDropOf,             // ★ 12-04：band+kind → 单艘赏金（按 kind 展示/预估用）
    // ★ 12-12：按敌舰模板 key（= 1 代 enemy.type）取值 —— 逐杀结算账本的唯一取值口径
    templateOf: templateOf,           // (band, kind) → 模板对象
    templatesOf: templatesOf,         // (band, kind) → 模板 key 数组（今天恒 1 条）
    kindOfType, iskDropOfType,        // key → kind（定掉率档）/ key → 单艘赏金（1 代 enemy.iskDrop）
    rollFormation: rollFormation,     // ★ P0：每波抽签
    formationPoolFor: formationPoolFor,   // ★ 12-04：负声望精英率重分配唯一出口
    eliteChanceBonus: eliteChanceBonus,   // ★ 12-04：声望档 → 精英率加成（档位走本作 signOf）
    difficultyOf: difficultyOf,       // ★ 12-04：精英难度倍率唯一出口（按 nodeId，普通 null）
    scaleFleet: scaleFleet,           // ★ 12-04：按倍率缩放敌舰三防/伤害/闪避
    DIFFICULTY_MULT: DIFFICULTY_MULT, // ★ 12-04：1 代整套倍率常量（fuel/drop/xp 由结算侧读）
    bossFormation: bossFormation,     // ★ P0：第 20 波固定 boss
    fleetFor: fleetFor,               // ★ P0：第三参 compId
  };
});
