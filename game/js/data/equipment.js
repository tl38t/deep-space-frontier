// ================================================================
// 深空星疆 —— Data.Equipment：舰船装备定义（§14 舰船装配）
// 中文解耦（IP 铁律）：名/机制复刻 1 代（EVE-IDLE），但去除所有 EVE 裸名/商标。
// 1 代考古装备加成键（archaeologyScan / Stabilizer / Decoder / NonFatalAvoid / CycleReduction / CopyChance）
// 为通用语义键，本文件沿用，运行时只认键不认名。
// 资源键映射到深空星疆合金/气体/组件体系（fe_alloy=标准钛材, ni_alloy=银镍, bo_alloy=晶格聚合物,
//   mx_alloy=同位复材, no_alloy=重, px_alloy=奇点, morph_alloy=磁场聚合物, he/hy/poly_gas=气体）。
// 装配舰种门禁（2026-12-31 照 1 代 canFitEquipmentOnShip 全量接入）：
//   1 代装备的 shipTypes 白名单逐件落库——旗舰级武器/维修/损伤控制限 capital+supercapital（泰坦沿用）、
//   旗舰采矿/气采/无人机核心/采矿提升/采气提升限 industrial_capital、
//   旗舰打捞臂限 capital+supercapital+archaeology_capital、考古仪器 22 件限 ARCHAEOLOGY_SHIP_TYPES。
//   小/中/大档常规装备在 1 代本来就不设 shipTypes（1 代全表仅 40 件带白名单），不自行加严。
// Phase 1 仅含考古线装备；Phase 2（2026-10-31）接入 1 代 98 条非考古装备：
//   采矿/气采/打捞/冶炼/战斗/维修/损伤控制，共 113 条。
// 资源键已全部映射到本作 40 键体系（零新增资源）；1 代「势力装备生产许可」
//   改为 requiresRep 声望门槛；1 代 faction:alliance → 本作 federation。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.Equipment = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Data = root.NSK.Data || {};
    root.NSK.Data.Equipment = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // slot: high | mid | low | rig
  // level: 制造门禁等级（复用 1 代舰船制造等级档位：1/15/35/55/80）
  // cost: 深空星疆资源
  // bonuses: 通用加成键（考古线）
  const JAM_CAP = 45;
  const droneSizes = {
    drone: {level:1,time:30,xp:12,mbps:5,minClass:1,size:"轻型"},
    drone_medium: {level:35,time:68,xp:35,mbps:10,minClass:3,size:"中型"},
    drone_heavy: {level:55,time:105,xp:55,mbps:25,minClass:4,size:"重型"}
  };
  function drone(key,name,cat,cost,stats) {
    const {level,time,xp,mbps,minClass,size} = droneSizes[cat];
    const description = stats.damage ? "跟随母舰攻击，每轮伤害 "+stats.damage+"，命中 "+stats.hit+"，不耗弹药"
      : stats.repair ? "每轮为护盾比例最低的存活友舰回盾 "+stats.repair+"，自修效果 70%，按实际维修耗油"
      : "敌方全体命中 −"+stats.jam+"，小队上限 −"+JAM_CAP+"，按生效比例耗油";
    return {id:"drone_"+key,img:"assets/icons/combat-drones/"+key+".webp",name:name+" I",
      slot:"drone",cat,level,time,xp,cost,drone:{mbps,minClass,size,...stats},description};
  }
  const EQUIPMENT = {
    drone_wasp: drone("wasp","黄蜂","drone",{fe_alloy:68,ni_alloy:18},{damage:24,hit:115,fuel:0.9}),
    drone_firefly: drone("firefly","萤火虫","drone",{fe_alloy:68,mx_alloy:18},{repair:6,fuel:0.3}),
    drone_jammer: drone("jammer","干扰蜂","drone",{fe_alloy:68,ni_alloy:9,mx_alloy:9},{jam:3,fuel:0.5}),
    drone_hawk: drone("hawk","猎隼","drone_medium",{fe_alloy:225,ni_alloy:60,bo_alloy:15,planet_gas:12},{damage:56,hit:100,fuel:2}),
    drone_watch: drone("watch","守望者","drone_medium",{fe_alloy:225,mx_alloy:60,bo_alloy:15,planet_ice:8},{repair:14,fuel:0.7}),
    drone_owl: drone("owl","夜枭","drone_medium",{fe_alloy:225,ni_alloy:30,mx_alloy:30,bo_alloy:15,planet_ice:4,planet_gas:6},{jam:7,fuel:1.1}),
    drone_hornet: drone("hornet","大黄蜂","drone_heavy",{fe_alloy:450,ni_alloy:150,no_alloy:23,planet_gas:18},{damage:160,hit:85,fuel:5.5}),
    drone_aegis: drone("aegis","圣盾","drone_heavy",{fe_alloy:450,bo_alloy:75,no_alloy:23,planet_plasma:12},{repair:40,fuel:2}),
    drone_nightmare: drone("nightmare","梦魇","drone_heavy",{fe_alloy:450,ni_alloy:75,bo_alloy:38,no_alloy:23,planet_plasma:6,planet_gas:9},{jam:20,fuel:3}),
    // —— 高槽：遗迹扫描仪（archaeologyScan，叠加进成功率扫描强度）——
    analyzer_t1: { id: "analyzer_t1", name: "遗迹扫描仪 I",   slot: "high", level: 1,  time: 20,  xp: 14,  cost: { fe_alloy: 40,  ni_alloy: 15 },                                   bonuses: { archaeologyScan: 5 },  cat: "archaeology" },
    analyzer_t2: { id: "analyzer_t2", name: "遗迹扫描仪 II",  slot: "high", level: 15, time: 40,  xp: 35,  cost: { fe_alloy: 160, ni_alloy: 60, mx_alloy: 15 },                            bonuses: { archaeologyScan: 8 },  cat: "archaeology" },
    analyzer_t3: { id: "analyzer_t3", name: "遗迹扫描仪 III", slot: "high", level: 35, time: 70,  xp: 60,  cost: {fe_alloy: 400, ni_alloy: 150, bo_alloy: 25, planet_lava: 12},              bonuses: { archaeologyScan: 12 }, cat: "archaeology" },
    analyzer_t4: { id: "analyzer_t4", name: "遗迹扫描仪 IV",  slot: "high", level: 55, time: 120, xp: 110, cost: {fe_alloy: 900, no_alloy: 40, planet_plasma: 20, pm_moon: 5},              bonuses: { archaeologyScan: 18, archaeologyCycleReduction: 0.05 }, cat: "archaeology" },
    analyzer_t5: { id: "analyzer_t5", name: "遗迹扫描仪 V",   slot: "high", level: 80, time: 200, xp: 180, cost: {fe_alloy: 2000, px_alloy: 15, rb_moon: 10, planet_mag: 40},           bonuses: { archaeologyScan: 25, archaeologyCycleReduction: 0.06 }, cat: "archaeology" },

    // —— 中槽：信号稳定器（archaeologyStabilizer 反噬减免；高阶附非致命免伤）——
    stabilizer_t1: { id: "stabilizer_t1", name: "信号稳定器 I",   slot: "mid", level: 1,  time: 20,  xp: 14,  cost: { fe_alloy: 40,  ni_alloy: 15 },                                   bonuses: { archaeologyStabilizer: 0.05 },                  cat: "archaeology" },
    stabilizer_t2: { id: "stabilizer_t2", name: "信号稳定器 II",  slot: "mid", level: 15, time: 40,  xp: 35,  cost: { fe_alloy: 160, ni_alloy: 60, mx_alloy: 15 },                            bonuses: { archaeologyStabilizer: 0.08 },                  cat: "archaeology" },
    stabilizer_t3: { id: "stabilizer_t3", name: "信号稳定器 III", slot: "mid", level: 35, time: 70,  xp: 60,  cost: {fe_alloy: 400, ni_alloy: 150, bo_alloy: 25, planet_lava: 12},              bonuses: { archaeologyStabilizer: 0.11 },                  cat: "archaeology" },
    stabilizer_t4: { id: "stabilizer_t4", name: "信号稳定器 IV",  slot: "mid", level: 55, time: 120, xp: 110, cost: {fe_alloy: 900, no_alloy: 40, planet_plasma: 20, pm_moon: 5},              bonuses: { archaeologyStabilizer: 0.14, archaeologyNonFatalAvoid: 0.05 }, cat: "archaeology" },
    stabilizer_t5: { id: "stabilizer_t5", name: "信号稳定器 V",   slot: "mid", level: 80, time: 200, xp: 180, cost: {fe_alloy: 2000, px_alloy: 15, rb_moon: 10, planet_mag: 40},           bonuses: { archaeologyStabilizer: 0.17, archaeologyNonFatalAvoid: 0.12 }, cat: "archaeology" },

    // —— 低槽：文物译码器（archaeologyDecoder 稀有掉率；高阶附货柜额外掉落）——
    decoder_t1: { id: "decoder_t1", name: "文物译码器 I",   slot: "low", level: 1,  time: 20,  xp:14,  cost: { fe_alloy: 40,  mx_alloy: 15 },                                   bonuses: { archaeologyDecoder: 0.10 },            cat: "archaeology" },
    decoder_t2: { id: "decoder_t2", name: "文物译码器 II",  slot: "low", level: 15, time: 40,  xp:35,  cost: {fe_alloy: 160, mx_alloy: 50, planet_lava: 8},                            bonuses: { archaeologyDecoder: 0.14 },            cat: "archaeology" },
    decoder_t3: { id: "decoder_t3", name: "文物译码器 III", slot: "low", level: 35, time: 70,  xp:60,  cost: {fe_alloy: 400, bo_alloy: 105, planet_gas: 8},                             bonuses: { archaeologyDecoder: 0.18 },            cat: "archaeology" },
    decoder_t4: { id: "decoder_t4", name: "文物译码器 IV",  slot: "low", level: 55, time: 120, xp:110, cost: {fe_alloy: 900, bo_alloy: 200, planet_plasma: 20, pm_moon: 5},              bonuses: { archaeologyDecoder: 0.22, archaeologyCopyChance: 0.04 }, cat: "archaeology" },
    decoder_t5: { id: "decoder_t5", name: "文物译码器 V",   slot: "low", level: 80, time: 200, xp:180, cost: {fe_alloy: 2000, bo_alloy: 450, rb_moon: 10, planet_mag: 40},           bonuses: { archaeologyDecoder: 0.26, archaeologyCopyChance: 0.07 }, cat: "archaeology" },

    // —— 改装件（rig）：同位素节流器（电容回充系，archaeologyFuelEfficiency = 节省比例，1 代加算口径）——
    //    ⚠ 旧 id 保留为兼容别名（1 代原 id 为 rig_archaeology_fuel_i~v，见文件末尾 buildRigDefinitions），
    //      避免已装配旧件在存档里变成幽灵条目；两条同 stackGroup，谐振按一组处理。
    fe_rig_t1: { id: "fe_rig_t1", name: "同位素节流器 I",   slot: "rig", level: 1,  time: 20,  xp: 14,  stackGroup: "rig_archaeology_fuel", rigCategory: "capacitor", rigTier: "I",   cost: { fe_alloy: 40,  ni_alloy: 15, "art:art_i_calib": 1 },                                  bonuses: { archaeologyFuelEfficiency: 0.04 }, cat: "archaeology" },
    fe_rig_t2: { id: "fe_rig_t2", name: "同位素节流器 II",  slot: "rig", level: 15, time: 40,  xp: 35,  stackGroup: "rig_archaeology_fuel", rigCategory: "capacitor", rigTier: "II",  cost: { fe_alloy: 160, ni_alloy: 60, mx_alloy: 15, "art:art_ii_calib": 1 },                       bonuses: { archaeologyFuelEfficiency: 0.055 }, cat: "archaeology" },
    fe_rig_t3: { id: "fe_rig_t3", name: "同位素节流器 III", slot: "rig", level: 35, time: 70,  xp: 60,  stackGroup: "rig_archaeology_fuel", rigCategory: "capacitor", rigTier: "III", cost: { fe_alloy: 400, ni_alloy: 150, bo_alloy: 25, no_alloy: 12, "art:art_iii_calib": 2 },         bonuses: { archaeologyFuelEfficiency: 0.07 }, cat: "archaeology" },
    fe_rig_t4: { id: "fe_rig_t4", name: "同位素节流器 IV",  slot: "rig", level: 55, time: 120, xp: 110, stackGroup: "rig_archaeology_fuel", rigCategory: "capacitor", rigTier: "IV",  cost: { fe_alloy: 900, px_alloy: 40, hy_gas: 20, morph_alloy: 5, "art:art_iv_calib": 2 },          bonuses: { archaeologyFuelEfficiency: 0.085 }, cat: "archaeology" },
    fe_rig_t5: { id: "fe_rig_t5", name: "同位素节流器 V",   slot: "rig", level: 80, time: 200, xp: 180, stackGroup: "rig_archaeology_fuel", rigCategory: "capacitor", rigTier: "V",   cost: { fe_alloy: 2000, px_alloy: 15, morph_alloy: 10, poly_gas: 40, "art:art_v_calib": 3 },      bonuses: { archaeologyFuelEfficiency: 0.1 }, cat: "archaeology" },

    // ★ 2026-11-27 S5：1 代考古稀有池专属 7 件（research.js/data/archaeology.js 逐值）。
    //   资源键按 display-names 冻结映射：三钛→fe_alloy、类银→ni_alloy、类晶体胶矿→mx_alloy、
    //   同位聚合体→bo_alloy、超噬矿→px_alloy、超新星诺克石→no_alloy、钷→pm_moon、
    //   磁场聚合物→planet_mag、稀有气体→he_gas、等离子体→planet_plasma。
    //   ⚠️ 这 7 件**必须** requiresBlueprint:true 且被 RARE_BLUEPRINT_ONLY 排除在 BP_GRANT_ALL 之外，
    //      否则稀有池掉的蓝图在建档时已被全授予 = 死数据。
    archaeo_analyzer_frontier_i:   { id:"archaeo_analyzer_frontier_i",   name:"边疆遗迹分析仪 I",   slot:"high", level:1,  time:25,  xp:18,  cost:{ fe_alloy:60,   ni_alloy:25 },                                  bonuses:{ archaeologyScan:7,  archaeologyCycleReduction:0.02 }, cat:"archaeology", requiresBlueprint:true },
    archaeo_stabilizer_station_ii: { id:"archaeo_stabilizer_station_ii", name:"环站信号稳定器 II",  slot:"mid",  level:15, time:45,  xp:40,  cost:{ fe_alloy:200,  ni_alloy:80, mx_alloy:20 },                   bonuses:{ archaeologyStabilizer:0.08, archaeologyNonFatalAvoid:0.05 }, cat:"archaeology", requiresBlueprint:true },
    archaeo_decoder_fleet_iii:     { id:"archaeo_decoder_fleet_iii",     name:"舰墓文物译码器 III", slot:"low",  level:35, time:75,  xp:65,  cost: {fe_alloy: 450, bo_alloy: 120, planet_gas: 10},                   bonuses:{ archaeologyDecoder:0.19, archaeologyCopyChance:0.04 }, cat:"archaeology", requiresBlueprint:true },
    archaeo_analyzer_forbidden_iv: { id:"archaeo_analyzer_forbidden_iv", name:"禁区遗迹分析仪 IV",  slot:"high", level:55, time:130, xp:120, cost:{ fe_alloy:1000, no_alloy:50, planet_plasma:25, pm_moon:5 }, bonuses:{ archaeologyScan:23, archaeologyCycleReduction:0.05 }, cat:"archaeology", requiresBlueprint:true },
    archaeo_analyzer_pioneer_v:    { id:"archaeo_analyzer_pioneer_v",    name:"先驱遗迹分析仪 V",   slot:"high", level:80, time:210, xp:190, cost:{ fe_alloy:2200, px_alloy:20, rb_moon:12, planet_mag:50 },     bonuses:{ archaeologyScan:32, archaeologyCycleReduction:0.06 }, cat:"archaeology", requiresBlueprint:true },
    archaeo_stabilizer_pioneer_v:  { id:"archaeo_stabilizer_pioneer_v",  name:"先驱信号稳定器 V",   slot:"mid",  level:80, time:210, xp:190, cost:{ fe_alloy:2200, px_alloy:20, rb_moon:12, planet_mag:50 },     bonuses:{ archaeologyStabilizer:0.20, archaeologyNonFatalAvoid:0.12 }, cat:"archaeology", requiresBlueprint:true },
    archaeo_decoder_pioneer_v:     { id:"archaeo_decoder_pioneer_v",     name:"先驱文物译码器 V",   slot:"low",  level:80, time:210, xp:190, cost:{ fe_alloy:2200, bo_alloy:500, rb_moon:12, planet_mag:50 },   bonuses:{ archaeologyDecoder:0.28, archaeologyCopyChance:0.07 }, cat:"archaeology", requiresBlueprint:true },

    // —— 高槽：采矿/气采/武器 ——
    t1_mining_laser: { id: "t1_mining_laser", name: "T1采矿激光器", slot: "high", level: 1, time: 15, xp: 8, cost: {fe_alloy: 20, ni_alloy: 10}, bonuses: {miningEfficiency: 0.05}, cat: "mining" },
    t1_gas_harvester: { id: "t1_gas_harvester", name: "T1气云采集器", slot: "high", level: 1, time: 15, xp: 8, cost: {fe_alloy: 20, crude_fullerene: 6}, bonuses: {gasEfficiency: 0.05}, cat: "gas" },
    t2_mining_laser: { id: "t2_mining_laser", name: "中型采矿激光器", slot: "high", level: 15, time: 35, xp: 20, cost: {fe_alloy: 80, ni_alloy: 30, mx_alloy: 10}, bonuses: {miningEfficiency: 0.15}, cat: "mining" },
    t2_gas_harvester: { id: "t2_gas_harvester", name: "中型气云采集器", slot: "high", level: 15, time: 35, xp: 20, cost: {fe_alloy: 80, stable_fullerene: 10}, bonuses: {gasEfficiency: 0.15}, cat: "gas" },
    raider_mining_laser: { id: "raider_mining_laser", name: "联邦拓殖公社采矿激光器", slot: "high", level: 25, time: 45, xp: 30, cost: {fe_alloy: 120, ni_alloy: 48}, bonuses: {miningEfficiency: 0.2}, faction: "federation", requiresRel: {federation: 600}, requiresBlueprint: true, cat: "mining" },
    raider_gas_harvester: { id: "raider_gas_harvester", name: "联邦拓殖公社气云采集器", slot: "high", level: 25, time: 45, xp: 30, cost: {fe_alloy: 120, stable_fullerene: 15}, bonuses: {gasEfficiency: 0.2}, faction: "federation", requiresRel: {federation: 600}, requiresBlueprint: true, cat: "gas" },
    angel_mining_laser: { id: "angel_mining_laser", name: "苍穹劫团联合采矿激光器", slot: "high", level: 25, time: 45, xp: 30, cost: {fe_alloy: 100, ni_alloy: 40}, bonuses: {miningEfficiency: 0.22}, faction: "angel", requiresRel: {angel: 3800}, requiresBlueprint: true, cat: "mining" },
    angel_gas_harvester: { id: "angel_gas_harvester", name: "苍穹劫团联合气云采集器", slot: "high", level: 25, time: 45, xp: 30, cost: {fe_alloy: 100, stable_fullerene: 12}, bonuses: {gasEfficiency: 0.22}, faction: "angel", requiresRel: {angel: 3800}, requiresBlueprint: true, cat: "gas" },
    t3_mining_laser: { id: "t3_mining_laser", name: "重型采矿激光器", slot: "high", level: 35, time: 60, xp: 40, cost: {fe_alloy: 200, ni_alloy: 80, bo_alloy: 20, planet_lava: 10}, bonuses: {miningEfficiency: 0.3}, cat: "mining" },
    t3_gas_harvester: { id: "t3_gas_harvester", name: "重型气云采集器", slot: "high", level: 35, time: 60, xp: 40, cost: {fe_alloy: 200, stable_fullerene: 8, he_gas: 5}, bonuses: {gasEfficiency: 0.3}, cat: "gas" },
    t4_mining_laser: { id: "t4_mining_laser", name: "大型采矿激光器", slot: "high", level: 55, time: 100, xp: 75, cost: {fe_alloy: 500, planet_plasma: 15, pm_moon: 5, no_alloy: 30}, bonuses: {miningEfficiency: 0.5}, cat: "mining" },
    t4_gas_harvester: { id: "t4_gas_harvester", name: "大型气云采集器", slot: "high", level: 55, time: 100, xp: 75, cost: {fe_alloy: 500, hy_gas: 5, high_purity_fullerene: 10}, bonuses: {gasEfficiency: 0.5}, cat: "gas" },
    t5_mining_laser: { id: "t5_mining_laser", name: "旗舰采矿激光器", slot: "high", level: 80, time: 180, xp: 130, cost: {fe_alloy: 1200, rb_moon: 10, planet_mag: 30, px_alloy: 20}, bonuses: {miningEfficiency: 0.8}, cat: "mining" },
    t5_gas_harvester: { id: "t5_gas_harvester", name: "旗舰气云采集器", slot: "high", level: 80, time: 180, xp: 130, cost: {fe_alloy: 1200, ultra_pure_poly_gas: 3, rb_moon: 5}, bonuses: {gasEfficiency: 0.8}, cat: "gas" },
    t1_small_laser: { id: "t1_small_laser", name: "小型激光炮 I", slot: "high", level: 1, time: 20, xp: 12, cost: {fe_alloy: 45, mx_alloy: 12}, combat: {kind:"weapon", weaponType:"laser", baseDamage:120, baseHit:100, fuelCost:3, ammoCost:1}, cat: "combat" },
    t1_light_missile_launcher: { id: "t1_light_missile_launcher", name: "轻型导弹发射器 I", slot: "high", level: 1, time: 20, xp: 12, cost: {fe_alloy: 45, ni_alloy: 12}, combat: {kind:"weapon", weaponType:"missile", baseDamage:100, baseHit:130, fuelCost:2, ammoCost:1}, cat: "combat" },
    t1_small_cannon: { id: "t1_small_cannon", name: "小型射弹炮 I", slot: "high", level: 1, time: 20, xp: 12, cost: {fe_alloy: 45, ni_alloy: 10}, combat: {kind:"weapon", weaponType:"cannon", baseDamage:80, baseHit:80, fuelCost:1, ammoCost:1}, cat: "combat" },
    t1_medium_laser: { id: "t1_medium_laser", name: "中型激光炮 I", slot: "high", level: 35, time: 45, xp: 35, cost: {fe_alloy: 150, mx_alloy: 40, bo_alloy: 10, planet_ice: 5}, combat: {kind:"weapon", weaponType:"laser", baseDamage:240, baseHit:100, fuelCost:6, ammoCost:1}, cat: "combat" },
    t1_heavy_missile_launcher: { id: "t1_heavy_missile_launcher", name: "重型导弹发射器 I", slot: "high", level: 35, time: 45, xp: 35, cost: {fe_alloy: 150, ni_alloy: 40, bo_alloy: 10, planet_gas: 8}, combat: {kind:"weapon", weaponType:"missile", baseDamage:200, baseHit:130, fuelCost:4, ammoCost:1}, cat: "combat" },
    t1_medium_cannon: { id: "t1_medium_cannon", name: "中型射弹炮 I", slot: "high", level: 35, time: 45, xp: 35, cost: {fe_alloy: 150, bo_alloy: 35, planet_lava: 8}, combat: {kind:"weapon", weaponType:"cannon", baseDamage:160, baseHit:80, fuelCost:2, ammoCost:1}, cat: "combat" },
    t1_large_laser: { id: "t1_large_laser", name: "大型激光炮 I", slot: "high", level: 55, time: 70, xp: 55, cost: {fe_alloy: 300, bo_alloy: 50, planet_plasma: 8, no_alloy: 15}, combat: {kind:"weapon", weaponType:"laser", baseDamage:480, baseHit:100, fuelCost:12, ammoCost:1}, cat: "combat" },
    t1_cruise_missile_launcher: { id: "t1_cruise_missile_launcher", name: "巡航导弹发射器 I", slot: "high", level: 55, time: 70, xp: 55, cost: {fe_alloy: 300, ni_alloy: 100, no_alloy: 15, planet_gas: 12}, combat: {kind:"weapon", weaponType:"missile", baseDamage:400, baseHit:130, fuelCost:8, ammoCost:1}, cat: "combat" },
    t1_large_cannon: { id: "t1_large_cannon", name: "大型射弹炮 I", slot: "high", level: 55, time: 70, xp: 55, cost: {fe_alloy: 300, bo_alloy: 70, no_alloy: 12, planet_lava: 12}, combat: {kind:"weapon", weaponType:"cannon", baseDamage:320, baseHit:80, fuelCost:4, ammoCost:1}, cat: "combat" },
    t1_capital_laser: { id: "t1_capital_laser", name: "旗舰级聚焦激光炮 I", slot: "high", level: 80, time: 180, xp: 130, cost: {fe_alloy: 500, rb_moon: 2, planet_plasma: 10, zr_alloy: 12, px_alloy: 8}, combat: {kind:"weapon", weaponType:"laser", baseDamage:600, baseHit:100, fuelCost:15, ammoCost:1, aoe:{mode:"next", multiplier:0.3, maxTargets:1, description:"扫掠光束：下一目标受到30%最终伤害"}}, cat: "combat" },
    t1_capital_missile_array: { id: "t1_capital_missile_array", name: "旗舰级巡航导弹阵列 I", slot: "high", level: 80, time: 180, xp: 130, cost: {fe_alloy: 500, rb_moon: 2, ultra_pure_poly_gas: 1, planet_mag: 8, zr_alloy: 10, px_alloy: 8}, combat: {kind:"weapon", weaponType:"missile", baseDamage:500, baseHit:130, fuelCost:10, ammoCost:1, aoe:{mode:"all", multiplier:0.12, description:"扩散弹头：其他所有目标受到12%最终伤害"}}, cat: "combat" },
    t1_capital_cannon: { id: "t1_capital_cannon", name: "旗舰级攻城射弹炮 I", slot: "high", level: 80, time: 180, xp: 130, cost: {fe_alloy: 500, rb_moon: 2, zr_alloy: 12, px_alloy: 7, planet_lava: 12}, combat: {kind:"weapon", weaponType:"cannon", baseDamage:400, baseHit:80, fuelCost:5, ammoCost:1, aoe:{mode:"next", multiplier:0.15, maxTargets:2, description:"破片齐射：最多两个其他目标受到15%最终伤害"}}, cat: "combat" },
    angel_mining_laser_outpost: { id: "angel_mining_laser_outpost", name: "苍穹劫团采矿激光器·前哨型", slot: "high", level: 10, time: 30, xp: 15, cost: {fe_alloy: 60, ni_alloy: 20}, bonuses: {miningEfficiency: 0.1}, faction: "angel", requiresRel: {angel: 600}, requiresBlueprint: true, cat: "mining" },
    blood_mining_laser_hunt: { id: "blood_mining_laser_hunt", name: "赤誓采矿激光器·猎杀型", slot: "high", level: 45, time: 75, xp: 55, cost: {fe_alloy: 300, ni_alloy: 100, bo_alloy: 20, planet_lava: 15}, bonuses: {miningEfficiency: 0.4}, faction: "blood", requiresRel: {blood: 25200}, requiresBlueprint: true, cat: "mining" },
    blood_gas_harvester_iron: { id: "blood_gas_harvester_iron", name: "赤誓气云采集器·铁血型", slot: "high", level: 65, time: 130, xp: 95, cost: {fe_alloy: 700, hy_gas: 15, he_gas: 10}, bonuses: {gasEfficiency: 0.65}, faction: "blood", requiresRel: {blood: 25200}, requiresBlueprint: true, cat: "gas" },
    sansha_gas_harvester_nexus: { id: "sansha_gas_harvester_nexus", name: "静默气云采集器·枢纽型", slot: "high", level: 45, time: 75, xp: 55, cost: {fe_alloy: 300, stable_fullerene: 15, he_gas: 10}, bonuses: {gasEfficiency: 0.4}, faction: "sansha", requiresBlueprint: true, cat: "gas" },
    sansha_mining_laser_war: { id: "sansha_mining_laser_war", name: "静默采矿激光器·破阵型", slot: "high", level: 65, time: 130, xp: 95, cost: {fe_alloy: 700, pm_moon: 4, planet_plasma: 20, no_alloy: 40}, bonuses: {miningEfficiency: 0.65}, faction: "sansha", requiresBlueprint: true, cat: "mining" },
    angel_mining_gas_apoc: { id: "angel_mining_gas_apoc", name: "苍穹劫团采矿·气云采集器·终焉型", slot: "high", level: 85, time: 200, xp: 150, cost: {fe_alloy: 2000, morph_alloy: 5, rb_moon: 15, planet_mag: 50, px_alloy: 40}, bonuses: {miningEfficiency: 1, gasEfficiency: 1}, faction: "angel", requiresRel: {angel: 25200}, requiresBlueprint: true, cat: "mining" },

    // —— 中槽：无人机链路/护盾/回充/损伤控制 ——
    t1_drone_control: { id: "t1_drone_control", name: "T1无人机控制单元", slot: "mid", level: 1, time: 20, xp: 10, cost: {fe_alloy: 25, ni_alloy: 8}, bonuses: {miningEfficiency: 0.02, gasEfficiency: 0.02}, cat: "mining" },
    t2_drone_link: { id: "t2_drone_link", name: "协同无人机指挥链路", slot: "mid", level: 15, time: 35, xp: 20, cost: {fe_alloy: 100, ni_alloy: 35, mx_alloy: 10, stable_fullerene: 5}, bonuses: {miningEfficiency: 0.05, gasEfficiency: 0.05}, cat: "mining" },
    t3_drone_link: { id: "t3_drone_link", name: "高级无人机指挥链路", slot: "mid", level: 35, time: 60, xp: 40, cost: {fe_alloy: 250, ni_alloy: 90, bo_alloy: 20, stable_fullerene: 5, planet_gas: 10}, bonuses: {miningEfficiency: 0.1, gasEfficiency: 0.1}, cat: "mining" },
    blood_servant_drone_link: { id: "blood_servant_drone_link", name: "赤誓仆从无人机指挥链路", slot: "mid", level: 45, time: 75, xp: 55, cost: {fe_alloy: 350, ni_alloy: 120, bo_alloy: 20}, bonuses: {miningEfficiency: 0.13, gasEfficiency: 0.13}, faction: "blood", requiresRel: {blood: 25200}, requiresBlueprint: true, cat: "mining" },
    blood_servant_drone_link_sacrifice: { id: "blood_servant_drone_link_sacrifice", name: "赤誓仆从无人机指挥链路·献祭型", slot: "mid", level: 25, time: 45, xp: 30, cost: {fe_alloy: 150, ni_alloy: 50, mx_alloy: 15}, bonuses: {miningEfficiency: 0.08, gasEfficiency: 0.08}, faction: "blood", requiresRel: {blood: 3800}, requiresBlueprint: true, cat: "mining" },
    alliance_drone_link: { id: "alliance_drone_link", name: "联邦拓殖公社无人机指挥链路", slot: "mid", level: 45, time: 75, xp: 55, cost: {fe_alloy: 420, ni_alloy: 144, bo_alloy: 24}, bonuses: {miningEfficiency: 0.13, gasEfficiency: 0.13}, faction: "federation", requiresRel: {federation: 3800}, requiresBlueprint: true, cat: "mining" },
    t4_drone_link: { id: "t4_drone_link", name: "深空无人机指挥链路", slot: "mid", level: 55, time: 100, xp: 75, cost: {fe_alloy: 600, planet_plasma: 15, pm_moon: 5, no_alloy: 25}, bonuses: {miningEfficiency: 0.16, gasEfficiency: 0.16}, cat: "mining" },
    t5_drone_core: { id: "t5_drone_core", name: "旗舰无人机指挥核心", slot: "mid", level: 80, time: 180, xp: 130, cost: {fe_alloy: 1400, rb_moon: 8, ultra_pure_poly_gas: 2, planet_mag: 30, px_alloy: 20}, bonuses: {miningEfficiency: 0.25, gasEfficiency: 0.25}, cat: "mining" },
    // 护盾扩展：平值护盾（引擎 ships.js maxHp 的 priority30 `add`，不是百分比）。
    // 1 代只有 shield_ext_small(+50，cost fe50/ni20 按其原值)；中型/大型/旗舰级为 2026-12-31 按同族防御件档位
    // （1/35/55/80，与损伤控制、护盾回充同档）补全：
    //   · 制造材料/造时/xp 逐键对齐同档「护盾回充器」（t1_medium/large_shield_booster、t1_capital_shield_array）；
    //   · 加成值按各档舰船护盾池定标（+250/+600/+1500）；
    //   · 舰种门禁：旗舰级按 1 代旗舰级防御件限 capital+supercapital；中/大档按 1 代（同族中/大回充器无 shipTypes）不限。
    shield_ext_small: { id: "shield_ext_small", name: "小型护盾扩展", slot: "mid", level: 1, time: 15, xp: 6, cost: {fe_alloy: 50, ni_alloy: 20}, bonuses: {shieldCapacity: 50}, cat: "shield" },
    shield_ext_medium: { id: "shield_ext_medium", name: "中型护盾扩展", slot: "mid", level: 35, time: 42, xp: 30, cost: {fe_alloy: 120, ni_alloy: 40, planet_ice: 8}, bonuses: {shieldCapacity: 250}, cat: "shield" },
    shield_ext_large: { id: "shield_ext_large", name: "大型护盾扩展", slot: "mid", level: 55, time: 65, xp: 50, cost: {fe_alloy: 240, ni_alloy: 80, no_alloy: 10, planet_ice: 12}, bonuses: {shieldCapacity: 600}, cat: "shield" },
    shield_ext_capital: { id: "shield_ext_capital", name: "旗舰级护盾扩展", slot: "mid", level: 80, time: 160, xp: 110, cost: {fe_alloy: 400, rb_moon: 1, planet_mag: 8, zr_alloy: 8, px_alloy: 6, planet_ice: 8}, bonuses: {shieldCapacity: 1500}, cat: "shield", shipTypes: ["capital", "supercapital"] },
    t1_shield_booster: { id: "t1_shield_booster", name: "小型护盾回充器 I", slot: "mid", level: 1, time: 18, xp: 10, cost: {fe_alloy: 35, ni_alloy: 15}, combat: {kind:"repair", target:"shield", amount:30, fuelCost:1}, cat: "repair" },
    t1_medium_shield_booster: { id: "t1_medium_shield_booster", name: "中型护盾回充器 I", slot: "mid", level: 35, time: 42, xp: 30, cost: {fe_alloy: 120, ni_alloy: 40, planet_ice: 8}, combat: {kind:"repair", target:"shield", amount:60, fuelCost:2}, cat: "repair" },
    t1_large_shield_booster: { id: "t1_large_shield_booster", name: "大型护盾回充器 I", slot: "mid", level: 55, time: 65, xp: 50, cost: {fe_alloy: 240, ni_alloy: 80, no_alloy: 10, planet_ice: 12}, combat: {kind:"repair", target:"shield", amount:120, fuelCost:4}, cat: "repair" },
    t1_capital_shield_array: { id: "t1_capital_shield_array", name: "旗舰级护盾回充阵列 I", slot: "mid", level: 80, time: 160, xp: 110, cost: {fe_alloy: 400, rb_moon: 1, planet_mag: 8, zr_alloy: 8, px_alloy: 6, planet_ice: 8}, combat: {kind:"repair", target:"shield", amount:150, fuelCost:5}, cat: "repair" },
    angel_drone_link_war: { id: "angel_drone_link_war", name: "苍穹劫团无人机指挥链路·破阵型", slot: "mid", level: 65, time: 130, xp: 95, cost: {fe_alloy: 900, pm_moon: 2, planet_plasma: 20, no_alloy: 35}, bonuses: {miningEfficiency: 0.2, gasEfficiency: 0.2}, faction: "angel", requiresRel: {angel: 25200}, requiresBlueprint: true, cat: "mining" },
    blood_drone_link_sacrifice: { id: "blood_drone_link_sacrifice", name: "赤誓仆从无人机指挥链路·献祭型", slot: "mid", level: 25, time: 45, xp: 30, cost: {fe_alloy: 150, ni_alloy: 50, mx_alloy: 15}, bonuses: {miningEfficiency: 0.08, gasEfficiency: 0.08}, faction: "blood", requiresRel: {blood: 12600}, requiresBlueprint: true, cat: "mining" },
    sansha_drone_link_outpost: { id: "sansha_drone_link_outpost", name: "静默无人机指挥链路·前哨型", slot: "mid", level: 10, time: 30, xp: 15, cost: {fe_alloy: 40, ni_alloy: 15}, bonuses: {miningEfficiency: 0.04, gasEfficiency: 0.04}, faction: "sansha", requiresBlueprint: true, cat: "mining" },
    t1_damage_control: { id: "t1_damage_control", name: "小型损伤控制单元 I", slot: "mid", level: 1, time: 18, xp: 10, cost: {fe_alloy: 35, ni_alloy: 15}, bonuses: {globalDamageReduction: 0.05}, combat: {kind:"damageControl", fuelCost:1}, cat: "shield" },
    t1_medium_damage_control: { id: "t1_medium_damage_control", name: "中型损伤控制单元 I", slot: "mid", level: 35, time: 42, xp: 30, cost: {fe_alloy: 120, ni_alloy: 40, planet_ice: 8}, bonuses: {globalDamageReduction: 0.08}, combat: {kind:"damageControl", fuelCost:2}, cat: "shield" },
    t1_large_damage_control: { id: "t1_large_damage_control", name: "大型损伤控制单元 I", slot: "mid", level: 55, time: 65, xp: 50, cost: {fe_alloy: 240, ni_alloy: 80, no_alloy: 10, planet_ice: 12}, bonuses: {globalDamageReduction: 0.12}, combat: {kind:"damageControl", fuelCost:3}, cat: "shield" },
    t1_capital_damage_control: { id: "t1_capital_damage_control", name: "旗舰级损伤控制阵列 I", slot: "mid", level: 80, time: 160, xp: 110, cost: {fe_alloy: 400, rb_moon: 1, planet_mag: 8, zr_alloy: 8, px_alloy: 6, planet_ice: 8}, bonuses: {globalDamageReduction: 0.18}, combat: {kind:"damageControl", fuelCost:4}, cat: "shield" },
    angel_damage_control: { id: "angel_damage_control", name: "苍穹劫团损伤控制单元", slot: "mid", level: 45, time: 55, xp: 45, cost: {fe_alloy: 240, ni_alloy: 80, bo_alloy: 10}, bonuses: {globalDamageReduction: 0.12, shieldRepair: 0.01}, combat: {kind:"damageControl", fuelCost:3}, faction: "angel", requiresRel: {angel: 25200}, requiresBlueprint: true, cat: "shield" },
    blood_damage_control: { id: "blood_damage_control", name: "赤誓教团损伤控制单元", slot: "mid", level: 10, time: 22, xp: 12, cost: {fe_alloy: 60, ni_alloy: 20}, bonuses: {globalDamageReduction: 0.08, armorRepair: 0.03}, combat: {kind:"damageControl", fuelCost:1}, faction: "blood", requiresRel: {blood: 25200}, requiresBlueprint: true, cat: "shield" },
    angel_drone_link_apoc: { id: "angel_drone_link_apoc", name: "苍穹劫团无人机指挥链路·终焉型", slot: "mid", level: 85, time: 200, xp: 150, cost: {fe_alloy: 2000, morph_alloy: 5, rb_moon: 15, planet_mag: 50, px_alloy: 40}, bonuses: {miningEfficiency: 0.35, gasEfficiency: 0.35}, faction: "angel", requiresRel: {angel: 25200}, requiresBlueprint: true, cat: "mining" },

    // —— 低槽：维修器/提升器 ——
    t1_armor_repairer: { id: "t1_armor_repairer", name: "小型装甲维修器 I", slot: "low", level: 1, time: 18, xp: 10, cost: {fe_alloy: 35, ni_alloy: 12}, combat: {kind:"repair", target:"armor", amount:20, fuelCost:1}, cat: "repair" },
    t1_structure_repairer: { id: "t1_structure_repairer", name: "小型结构修理器 I", slot: "low", level: 1, time: 18, xp: 10, cost: {fe_alloy: 40, ni_alloy: 8}, combat: {kind:"repair", target:"structure", amount:10, fuelCost:1}, cat: "repair" },
    t1_medium_armor_repairer: { id: "t1_medium_armor_repairer", name: "中型装甲维修器 I", slot: "low", level: 35, time: 42, xp: 30, cost: {fe_alloy: 120, bo_alloy: 35, planet_lava: 10}, combat: {kind:"repair", target:"armor", amount:40, fuelCost:2}, cat: "repair" },
    t1_medium_structure_repairer: { id: "t1_medium_structure_repairer", name: "中型结构修理器 I", slot: "low", level: 35, time: 42, xp: 30, cost: {fe_alloy: 130, ni_alloy: 25, bo_alloy: 25, planet_gas: 6}, combat: {kind:"repair", target:"structure", amount:20, fuelCost:2}, cat: "repair" },
    t1_large_armor_repairer: { id: "t1_large_armor_repairer", name: "大型装甲维修器 I", slot: "low", level: 55, time: 65, xp: 50, cost: {fe_alloy: 240, bo_alloy: 50, no_alloy: 10, planet_lava: 14}, combat: {kind:"repair", target:"armor", amount:80, fuelCost:4}, cat: "repair" },
    t1_large_structure_repairer: { id: "t1_large_structure_repairer", name: "大型结构修理器 I", slot: "low", level: 55, time: 65, xp: 50, cost: {fe_alloy: 260, ni_alloy: 50, no_alloy: 12, planet_gas: 10}, combat: {kind:"repair", target:"structure", amount:40, fuelCost:4}, cat: "repair" },
    t1_capital_armor_array: { id: "t1_capital_armor_array", name: "旗舰级装甲维修阵列 I", slot: "low", level: 80, time: 160, xp: 110, cost: {fe_alloy: 400, rb_moon: 1, zr_alloy: 9, planet_plasma: 6, px_alloy: 6, planet_lava: 10}, combat: {kind:"repair", target:"armor", amount:100, fuelCost:5}, cat: "repair" },
    t1_capital_structure_array: { id: "t1_capital_structure_array", name: "旗舰级结构修复阵列 I", slot: "low", level: 80, time: 160, xp: 110, cost: {fe_alloy: 400, rb_moon: 1, planet_mag: 6, zr_alloy: 8, px_alloy: 7, planet_gas: 8}, combat: {kind:"repair", target:"structure", amount:50, fuelCost:5}, cat: "repair" },
    t1_mining_booster: { id: "t1_mining_booster", name: "T1采矿提升器", slot: "low", level: 10, time: 20, xp: 12, cost: {fe_alloy: 50, ni_alloy: 20}, bonuses: {miningLaserEfficiency: 0.1}, cat: "mining" },
    t2_mining_booster: { id: "t2_mining_booster", name: "中型采矿提升器", slot: "low", level: 15, time: 35, xp: 20, cost: {fe_alloy: 160, ni_alloy: 60, mx_alloy: 15}, bonuses: {miningLaserEfficiency: 0.3}, cat: "mining" },
    t3_mining_booster: { id: "t3_mining_booster", name: "重型采矿提升器", slot: "low", level: 35, time: 60, xp: 40, cost: {fe_alloy: 400, ni_alloy: 150, bo_alloy: 30, planet_lava: 15}, bonuses: {miningLaserEfficiency: 0.5}, cat: "mining" },
    t4_mining_booster: { id: "t4_mining_booster", name: "大型采矿提升器", slot: "low", level: 55, time: 110, xp: 80, cost: {fe_alloy: 900, planet_plasma: 25, pm_moon: 5, no_alloy: 45}, bonuses: {miningLaserEfficiency: 0.7}, cat: "mining" },
    sansha_mineral_assimilation: { id: "sansha_mineral_assimilation", name: "矿物同化注入器", slot: "low", level: 65, time: 130, xp: 95, cost: {fe_alloy: 1100, pm_moon: 5, planet_plasma: 25, no_alloy: 50}, bonuses: {miningLaserEfficiency: 0.8}, faction: "sansha", requiresBlueprint: true, cat: "mining" },
    angel_mineral_assimilation_outpost: { id: "angel_mineral_assimilation_outpost", name: "苍穹劫团矿物同化注入器·前哨型", slot: "low", level: 10, time: 30, xp: 15, cost: {fe_alloy: 80, ni_alloy: 20}, bonuses: {miningLaserEfficiency: 0.2}, faction: "angel", requiresRel: {angel: 600}, requiresBlueprint: true, cat: "mining" },
    blood_mineral_assimilation_nexus: { id: "blood_mineral_assimilation_nexus", name: "赤誓矿物同化注入器·枢纽型", slot: "low", level: 45, time: 75, xp: 55, cost: {fe_alloy: 600, bo_alloy: 25, he_gas: 10, planet_lava: 15}, bonuses: {miningLaserEfficiency: 0.6}, faction: "blood", requiresRel: {blood: 25200}, requiresBlueprint: true, cat: "mining" },
    sansha_mineral_assimilation_node: { id: "sansha_mineral_assimilation_node", name: "矿物同化注入器·节点型", slot: "low", level: 25, time: 45, xp: 30, cost: {fe_alloy: 300, ni_alloy: 100, mx_alloy: 20}, bonuses: {miningLaserEfficiency: 0.4}, faction: "sansha", requiresBlueprint: true, cat: "mining" },
    alliance_mineral_assimilation: { id: "alliance_mineral_assimilation", name: "联邦拓殖公社矿物同化注入器", slot: "low", level: 65, time: 130, xp: 95, cost: {fe_alloy: 1320, rb_moon: 6, planet_plasma: 30, no_alloy: 60}, bonuses: {miningLaserEfficiency: 0.8}, faction: "federation", requiresRel: {federation: 3800}, requiresBlueprint: true, cat: "mining" },
    t5_mining_booster: { id: "t5_mining_booster", name: "旗舰采矿提升核心", slot: "low", level: 80, time: 200, xp: 150, cost: {fe_alloy: 2000, rb_moon: 15, planet_mag: 50, px_alloy: 35}, bonuses: {miningLaserEfficiency: 0.9}, cat: "mining" },
    t1_gas_booster: { id: "t1_gas_booster", name: "T1采气提升器", slot: "low", level: 10, time: 20, xp: 12, cost: {fe_alloy: 50, crude_fullerene: 20}, bonuses: {gasLaserEfficiency: 0.1}, cat: "gas" },
    t2_gas_booster: { id: "t2_gas_booster", name: "中型采气提升器", slot: "low", level: 15, time: 35, xp: 20, cost: {fe_alloy: 160, stable_fullerene: 60, mx_alloy: 15}, bonuses: {gasLaserEfficiency: 0.3}, cat: "gas" },
    t3_gas_booster: { id: "t3_gas_booster", name: "重型采气提升器", slot: "low", level: 35, time: 60, xp: 40, cost: {fe_alloy: 400, stable_fullerene: 150, bo_alloy: 30, planet_lava: 15}, bonuses: {gasLaserEfficiency: 0.5}, cat: "gas" },
    t4_gas_booster: { id: "t4_gas_booster", name: "大型采气提升器", slot: "low", level: 55, time: 110, xp: 80, cost: {fe_alloy: 900, planet_plasma: 25, high_purity_fullerene: 55, pm_moon: 5}, bonuses: {gasLaserEfficiency: 0.7}, cat: "gas" },
    t5_gas_booster: { id: "t5_gas_booster", name: "旗舰采气提升核心", slot: "low", level: 80, time: 200, xp: 150, cost: {fe_alloy: 2000, ultra_pure_poly_gas: 35, rb_moon: 15, planet_mag: 50}, bonuses: {gasLaserEfficiency: 0.9}, cat: "gas" },
    sansha_gas_assimilation: { id: "sansha_gas_assimilation", name: "静默气体同化注入器", slot: "low", level: 65, time: 130, xp: 95, cost: {fe_alloy: 1100, high_purity_fullerene: 50, pm_moon: 5, planet_plasma: 25}, bonuses: {gasLaserEfficiency: 0.8}, faction: "sansha", requiresBlueprint: true, cat: "gas" },
    angel_gas_assimilation_outpost: { id: "angel_gas_assimilation_outpost", name: "苍穹劫团气体同化注入器·前哨型", slot: "low", level: 10, time: 30, xp: 15, cost: {fe_alloy: 80, stable_fullerene: 20}, bonuses: {gasLaserEfficiency: 0.2}, faction: "angel", requiresRel: {angel: 600}, requiresBlueprint: true, cat: "gas" },
    blood_gas_assimilation_nexus: { id: "blood_gas_assimilation_nexus", name: "赤誓气体同化注入器·枢纽型", slot: "low", level: 45, time: 75, xp: 55, cost: {fe_alloy: 600, bo_alloy: 15, he_gas: 15}, bonuses: {gasLaserEfficiency: 0.6}, faction: "blood", requiresRel: {blood: 25200}, requiresBlueprint: true, cat: "gas" },
    sansha_gas_assimilation_node: { id: "sansha_gas_assimilation_node", name: "静默气体同化注入器·节点型", slot: "low", level: 25, time: 45, xp: 30, cost: {fe_alloy: 300, stable_fullerene: 100, mx_alloy: 20}, bonuses: {gasLaserEfficiency: 0.4}, faction: "sansha", requiresBlueprint: true, cat: "gas" },
    alliance_gas_assimilation: { id: "alliance_gas_assimilation", name: "联邦拓殖公社气体同化注入器", slot: "low", level: 65, time: 130, xp: 95, cost: {fe_alloy: 1320, poly_gas: 60, rb_moon: 6, planet_plasma: 30}, bonuses: {gasLaserEfficiency: 0.8}, faction: "federation", requiresRel: {federation: 3800}, requiresBlueprint: true, cat: "gas" },
    t1_salvage_arm: { id: "t1_salvage_arm", name: "T1同位素标记打捞臂", slot: "low", level: 10, time: 20, xp: 12, cost: {fe_alloy: 50, planet_lava: 20, planet_gas: 12}, bonuses: {salvageEfficiency: 0.1}, cat: "salvage" },
    t2_salvage_arm: { id: "t2_salvage_arm", name: "中型同位素标记打捞臂", slot: "low", level: 15, time: 35, xp: 20, cost: {fe_alloy: 160, mx_alloy: 15, planet_ice: 60}, bonuses: {salvageEfficiency: 0.3}, cat: "salvage" },
    // ⚠️ 2026-11-06：planet_plasma 是 stage2（低安 0.4-0.3）行星产物，试玩期不可得，
    // 而本件 level 35（船坞 Lv1 即可造）是全表唯一「门槛已达却永远缺料」的装备；
    // 且原值 150 比 t5 装备的同类用量（8~30）大 5~20 倍，属标定笔误。
    // 改为 stage1 可产的 planet_ice（冰行星产物，T2），数量按 t3 档位重定。
    t3_salvage_arm: { id: "t3_salvage_arm", name: "重型同位素标记打捞臂", slot: "low", level: 35, time: 60, xp: 40, cost: {fe_alloy: 400, planet_ice: 30, planet_plasma: 150, planet_lava: 15}, bonuses: {salvageEfficiency: 0.5}, cat: "salvage" },
    t4_salvage_arm: { id: "t4_salvage_arm", name: "大型同位素标记打捞臂", slot: "low", level: 55, time: 110, xp: 80, cost: {fe_alloy: 900, planet_bio: 45, planet_plasma: 25, pm_moon: 5}, bonuses: {salvageEfficiency: 0.7}, cat: "salvage" },
    t5_salvage_arm: { id: "t5_salvage_arm", name: "旗舰同位素标记打捞核心", slot: "low", level: 80, time: 200, xp: 150, cost: {fe_alloy: 2000, planet_mag: 35, rb_moon: 15, planet_bio: 50}, bonuses: {salvageEfficiency: 0.9}, cat: "salvage" },
    sansha_salvage_injector: { id: "sansha_salvage_injector", name: "静默残骸打捞注入器", slot: "low", level: 65, time: 130, xp: 95, cost: {fe_alloy: 1100, planet_plasma: 50, pm_moon: 5, planet_bio: 25}, bonuses: {salvageEfficiency: 0.8}, faction: "sansha", requiresBlueprint: true, cat: "salvage" },
    angel_salvage_injector_outpost: { id: "angel_salvage_injector_outpost", name: "苍穹劫团残骸打捞注入器·前哨型", slot: "low", level: 10, time: 30, xp: 15, cost: {fe_alloy: 80, planet_gas: 20}, bonuses: {salvageEfficiency: 0.2}, faction: "angel", requiresRel: {angel: 600}, requiresBlueprint: true, cat: "salvage" },
    blood_salvage_injector_nexus: { id: "blood_salvage_injector_nexus", name: "赤誓残骸打捞注入器·枢纽型", slot: "low", level: 45, time: 75, xp: 55, cost: {fe_alloy: 600, bo_alloy: 25, planet_lava: 15}, bonuses: {salvageEfficiency: 0.6}, faction: "blood", requiresRel: {blood: 25200}, requiresBlueprint: true, cat: "salvage" },
    sansha_salvage_injector_node: { id: "sansha_salvage_injector_node", name: "静默残骸打捞注入器·节点型", slot: "low", level: 25, time: 45, xp: 30, cost: {fe_alloy: 300, mx_alloy: 20, planet_ice: 100}, bonuses: {salvageEfficiency: 0.4}, faction: "sansha", requiresBlueprint: true, cat: "salvage" },
    alliance_salvage_injector: { id: "alliance_salvage_injector", name: "联邦拓殖公社残骸打捞注入器", slot: "low", level: 65, time: 130, xp: 95, cost: {fe_alloy: 1320, rb_moon: 6, planet_bio: 105}, bonuses: {salvageEfficiency: 0.8}, faction: "federation", requiresRel: {federation: 3800}, requiresBlueprint: true, cat: "salvage" },
    blood_mineral_assimilation_apoc: { id: "blood_mineral_assimilation_apoc", name: "赤誓矿物同化注入器·终焉型", slot: "low", level: 85, time: 200, xp: 150, cost: {fe_alloy: 2000, morph_alloy: 5, rb_moon: 15, planet_mag: 50, px_alloy: 40}, bonuses: {miningLaserEfficiency: 1.1}, faction: "blood", requiresRel: {blood: 25200}, requiresBlueprint: true, cat: "mining" },
    blood_salvage_injector_apoc: { id: "blood_salvage_injector_apoc", name: "赤誓残骸打捞注入器·终焉型", slot: "low", level: 85, time: 200, xp: 150, cost: {fe_alloy: 2000, morph_alloy: 5, rb_moon: 15, planet_mag: 50, px_alloy: 40}, bonuses: {salvageEfficiency: 1.1}, faction: "blood", requiresRel: {blood: 25200}, requiresBlueprint: true, cat: "salvage" },
    sansha_gas_assimilation_apoc: { id: "sansha_gas_assimilation_apoc", name: "静默集群气体同化注入器·终焉型", slot: "low", level: 85, time: 200, xp: 150, cost: {fe_alloy: 2000, morph_alloy: 5, rb_moon: 15, planet_mag: 50, px_alloy: 40}, bonuses: {gasLaserEfficiency: 1.1}, faction: "sansha", requiresBlueprint: true, cat: "gas" },

    // —— 通用槽 ——
    refinery_pump: { id: "refinery_pump", name: "外接大型精炼泵", slot: "mid", level: 40, time: 100, xp: 70, cost: {fe_alloy: 450, ni_alloy: 160, bo_alloy: 36, planet_plasma: 30, planet_gas: 18}, bonuses: {smeltingSpeed: 0.1}, cat: "industry" },
    refinery_pump_dark: { id: "refinery_pump_dark", name: "暗流体精炼泵", slot: "mid", level: 50, time: 200, xp: 140, cost: {fe_alloy: 800, ni_alloy: 400, bo_alloy: 120, planet_plasma: 80, planet_gas: 60, star_corpse_titanium: 40, phase_iridium_core: 20}, bonuses: {smeltingSpeed: 0.15}, cat: "industry" },
  };

  // ================================================================
  // 装配舰种门禁（2026-12-31）：1 代 js/data/equipment.js `canFitEquipmentOnShip` 逐件搬运
  //   1 代口径：装备带 shipTypes 白名单 → 船的 type 必须在表内；无白名单 = 任意舰可装；
  //   泰坦（type === "titan"）沿用 capital/supercapital 白名单（1 代同函数第 7-9 行）。
  //   1 代全表仅 40 件带白名单（下面一张表逐条对齐），小/中/大档常规装备 1 代不限 → 这里也不加。
  //   死亡空间派生装备在生成循环里继承 base.shipTypes（见下方 `if (base.shipTypes)`）。
  //   2 代 id 对照：1 代 archaeo_analyzer_i..v / stabilizer_i..v / decoder_i..v → analyzer_t1..5 等 15 件改名，
  //   其余 7 件考古稀有池与 18 件原 id 一致。
  // ================================================================
  const ARCHAEOLOGY_SHIP_TYPES = ["archaeology_frigate", "archaeology_destroyer", "archaeology_cruiser", "archaeology_battleship", "archaeology_capital"];
  const CAPITAL_SHIP_TYPES = ["capital", "supercapital"];
  const INDUSTRIAL_CAPITAL_SHIP_TYPES = ["industrial_capital"];
  const SALVAGE_CAPITAL_SHIP_TYPES = ["capital", "supercapital", "archaeology_capital"];
  const SHIP_TYPES_BY_EQUIP = {
    // 旗舰级武器 / 维修 / 损伤控制（1 代 7 件）
    t1_capital_laser: CAPITAL_SHIP_TYPES,
    t1_capital_missile_array: CAPITAL_SHIP_TYPES,
    t1_capital_cannon: CAPITAL_SHIP_TYPES,
    t1_capital_shield_array: CAPITAL_SHIP_TYPES,
    t1_capital_armor_array: CAPITAL_SHIP_TYPES,
    t1_capital_structure_array: CAPITAL_SHIP_TYPES,
    t1_capital_damage_control: CAPITAL_SHIP_TYPES,
    // 工业旗舰装备（1 代 9 件：旗舰采矿/气采/无人机核心/采矿提升/采气提升 + 4 件势力终焉型）
    t5_mining_laser: INDUSTRIAL_CAPITAL_SHIP_TYPES,
    t5_gas_harvester: INDUSTRIAL_CAPITAL_SHIP_TYPES,
    t5_drone_core: INDUSTRIAL_CAPITAL_SHIP_TYPES,
    t5_mining_booster: INDUSTRIAL_CAPITAL_SHIP_TYPES,
    t5_gas_booster: INDUSTRIAL_CAPITAL_SHIP_TYPES,
    angel_mining_gas_apoc: INDUSTRIAL_CAPITAL_SHIP_TYPES,
    angel_drone_link_apoc: INDUSTRIAL_CAPITAL_SHIP_TYPES,
    blood_mineral_assimilation_apoc: INDUSTRIAL_CAPITAL_SHIP_TYPES,
    sansha_gas_assimilation_apoc: INDUSTRIAL_CAPITAL_SHIP_TYPES,
    // 旗舰打捞（1 代 2 件：旗舰打捞核心 + 赤誓终焉型）
    t5_salvage_arm: SALVAGE_CAPITAL_SHIP_TYPES,
    blood_salvage_injector_apoc: SALVAGE_CAPITAL_SHIP_TYPES,
    // 考古仪器（1 代 22 件：I~V 共 15 件 + 稀有池 7 件）
    analyzer_t1: ARCHAEOLOGY_SHIP_TYPES, analyzer_t2: ARCHAEOLOGY_SHIP_TYPES, analyzer_t3: ARCHAEOLOGY_SHIP_TYPES,
    analyzer_t4: ARCHAEOLOGY_SHIP_TYPES, analyzer_t5: ARCHAEOLOGY_SHIP_TYPES,
    stabilizer_t1: ARCHAEOLOGY_SHIP_TYPES, stabilizer_t2: ARCHAEOLOGY_SHIP_TYPES, stabilizer_t3: ARCHAEOLOGY_SHIP_TYPES,
    stabilizer_t4: ARCHAEOLOGY_SHIP_TYPES, stabilizer_t5: ARCHAEOLOGY_SHIP_TYPES,
    decoder_t1: ARCHAEOLOGY_SHIP_TYPES, decoder_t2: ARCHAEOLOGY_SHIP_TYPES, decoder_t3: ARCHAEOLOGY_SHIP_TYPES,
    decoder_t4: ARCHAEOLOGY_SHIP_TYPES, decoder_t5: ARCHAEOLOGY_SHIP_TYPES,
    archaeo_analyzer_frontier_i: ARCHAEOLOGY_SHIP_TYPES,
    archaeo_stabilizer_station_ii: ARCHAEOLOGY_SHIP_TYPES,
    archaeo_decoder_fleet_iii: ARCHAEOLOGY_SHIP_TYPES,
    archaeo_analyzer_forbidden_iv: ARCHAEOLOGY_SHIP_TYPES,
    archaeo_analyzer_pioneer_v: ARCHAEOLOGY_SHIP_TYPES,
    archaeo_stabilizer_pioneer_v: ARCHAEOLOGY_SHIP_TYPES,
    archaeo_decoder_pioneer_v: ARCHAEOLOGY_SHIP_TYPES,
  };
  for (const _id in SHIP_TYPES_BY_EQUIP) {
    if (EQUIPMENT[_id]) EQUIPMENT[_id].shipTypes = SHIP_TYPES_BY_EQUIP[_id].slice();
  }

  // 舰种中文（含泰坦放宽：capital/supercapital 白名单对泰坦生效），UI 文案统一走这两个函数
  const SHIP_TYPE_CN = {
    frigate: "护卫舰", destroyer: "驱逐舰", cruiser: "巡洋舰", battleship: "战列舰",
    capital: "旗舰", supercapital: "超级旗舰", titan: "泰坦",
    industrial_frigate: "工业护卫舰", industrial_destroyer: "工业驱逐舰", industrial_cruiser: "工业巡洋舰",
    industrial_battleship: "工业战列舰", industrial_capital: "工业旗舰", industrial_support: "工业支援舰",
    archaeology_frigate: "考古护卫舰", archaeology_destroyer: "考古驱逐舰", archaeology_cruiser: "考古巡洋舰",
    archaeology_battleship: "考古战列舰", archaeology_capital: "考古旗舰",
  };
  function shipTypeLabelOf(type) { return SHIP_TYPE_CN[type] || type || "舰船"; }
  function shipTypesLabelOf(list) {
    const arr = Array.isArray(list) ? list : [];
    if (!arr.length) return "任意舰船";
    const capped = arr.indexOf("capital") >= 0 || arr.indexOf("supercapital") >= 0;
    return arr.map(shipTypeLabelOf).join(" / ") + (capped && arr.indexOf("titan") < 0 ? "（泰坦可用）" : "");
  }
  // 唯一判定出口：引擎 fitEquipment/fitInstance 与装配界面候选过滤都调这里
  function canEquipOnShipType(eqOrId, shipType) {
    const eq = (typeof eqOrId === "string") ? byId(eqOrId) : eqOrId;
    if (!eq) return false;
    const allowed = eq.shipTypes;
    if (!Array.isArray(allowed) || !allowed.length) return true;
    if (!shipType) return false;
    if (allowed.indexOf(shipType) >= 0) return true;
    if (shipType === "titan" && (allowed.indexOf("capital") >= 0 || allowed.indexOf("supercapital") >= 0)) return true;
    return false;
  }

  // ================================================================
  // 死亡空间 10/10 先驱签名装 —— 1 代 equipment.js:283-459 逐值派生
  //   标准 6 件：10/10 boss 每次击杀掷 1 次 2%，中了从这 6 件里取 1 件（1 代生效口径；
  //     `rollDeathspaceSignatureDrops` 那个"逐件 2%"版本在 1 代零调用，是死代码）。
  //   Θ 型 6 件：1 件标准装 + 资源制造，只造不掉（1 代 inputEquipment）。
  //   ⚠ 1 代 capacitorRecharge 在本作无消费方，按「禁死字段」不落库；
  //     shipTypes 2026-12-31 起有消费方（装配舰种门禁），派生件一律继承 base.shipTypes。
  //   ⚠ 1 代 special:锻星合金/熔虚晶体 → 本作 titan_struct_alloy/titan_phase_alloy（同位置产物）。
  // ================================================================
  const DS_T10_SIG = Object.freeze({
    level: 110, time: 240, xp: 200,
    effect: 1.30, supEffect: 1.65,
    mult: 4.0, supMult: 3.0,
    damageMult: 1.2,
    routes: Object.freeze([
      { base: "t1_capital_laser",              suffix: "laser",     role: "weapon", name: "先驱·噬光棱镜" },
      { base: "t1_capital_missile_array",      suffix: "missile",   role: "weapon", name: "先驱·亡魂蜂群" },
      { base: "t1_capital_cannon",             suffix: "cannon",    role: "weapon", name: "先驱·墓界重锤" },
      { base: "t1_capital_shield_array",       suffix: "shield",    role: "repair", name: "先驱·回响穹壁" },
      { base: "t1_capital_armor_array",        suffix: "armor",     role: "repair", name: "先驱·不朽亡骸" },
      { base: "t1_capital_structure_array",    suffix: "structure", role: "repair", name: "先驱·永寂骨架" },
    ])
  });

  // 1 代 getDeathspaceXWeaponEffect（equipment.js:357-366）逐值照搬；
  // 8/10 三势力与 10/10 先驱共用这一张表，故在此定义并导出给战斗层。
  function getDeathspaceXWeaponEffect(faction, variant, baseItemId) {
    const sup = variant === "supervisor";
    if (faction === "angel") return { kind: "dot", rate: sup ? 0.008 : 0.005, rounds: 3, label: "灼蚀" };
    if (faction === "blood") return { kind: "lifesteal", rate: sup ? 0.008 : 0.005, target: "armor", label: "装甲回流" };
    if (faction === "sansha") return { kind: "vulnerability", rate: sup ? 0.035 : 0.025, rounds: 2, label: "伤害加深" };
    if (baseItemId === "t1_capital_cannon") return { kind: "vulnerability", rate: sup ? 0.035 : 0.025, rounds: 2, label: "伤害加深" };
    if (baseItemId === "t1_capital_missile_array") return { kind: "lifesteal", rate: sup ? 0.008 : 0.005, target: "armor", label: "装甲回流" };
    if (baseItemId === "t1_capital_laser") return { kind: "dot", rate: sup ? 0.008 : 0.005, rounds: 3, label: "灼蚀" };
    return null;
  }

  function _scaleDsCost(cost, mult) {
    const out = {};
    for (const k in cost) if (Object.prototype.hasOwnProperty.call(cost, k)) {
      out[k] = Math.max(1, Math.ceil((Number(cost[k]) || 0) * mult));
    }
    return out;
  }

  const SIGNATURE_DROP_IDS = [];
  for (const r of DS_T10_SIG.routes) {
    const base = EQUIPMENT[r.base];
    if (!base || !base.combat) continue;
    const stdId = "ded_precursor_10_" + r.role + "_" + r.suffix;
    const stdCombat = Object.assign({}, base.combat);
    if (stdCombat.kind === "weapon") stdCombat.baseDamage = Math.round(stdCombat.baseDamage * DS_T10_SIG.effect);
    else stdCombat.amount = Math.round(stdCombat.amount * DS_T10_SIG.effect);
    const x = getDeathspaceXWeaponEffect("precursor", "standard", r.base);
    if (x) stdCombat.xEffect = x;

    EQUIPMENT[stdId] = {
      id: stdId, name: r.name, slot: base.slot, level: DS_T10_SIG.level,
      time: DS_T10_SIG.time, xp: DS_T10_SIG.xp,
      cost: _scaleDsCost(base.cost, DS_T10_SIG.mult),
      combat: stdCombat, faction: "precursor", cat: base.cat,
      signature: true, droppableOnly: true,
      sourceDeathspaceId: "precursor_ded_10_10", deathspaceVariant: "standard",
    };
    // 舰种门禁沿用底子装（2026-12-31）：底子是旗舰级武器/维修 → capital/supercapital
    if (Array.isArray(base.shipTypes)) EQUIPMENT[stdId].shipTypes = base.shipTypes.slice();
    SIGNATURE_DROP_IDS.push(stdId);

    const supId = stdId + "_supervisor";
    const supCombat = Object.assign({}, base.combat);
    if (supCombat.kind === "weapon") supCombat.baseDamage = Math.round(supCombat.baseDamage * DS_T10_SIG.supEffect);
    else supCombat.amount = Math.round(supCombat.amount * DS_T10_SIG.supEffect);
    const supX = getDeathspaceXWeaponEffect("precursor", "supervisor", r.base);
    if (supX) supCombat.xEffect = supX;
    const supCost = _scaleDsCost(base.cost, DS_T10_SIG.supMult);
    supCost.titan_struct_alloy = 25;
    supCost.titan_phase_alloy = 25;

    EQUIPMENT[supId] = {
      id: supId, name: r.name + "·Θ", slot: base.slot, level: DS_T10_SIG.level + 5,
      time: Math.round(DS_T10_SIG.time * 1.4), xp: Math.round(DS_T10_SIG.xp * 1.5),
      cost: supCost, combat: supCombat, faction: "precursor", cat: base.cat,
      signature: true, inputEquipment: { itemId: stdId, quantity: 1 },
      sourceDeathspaceId: "precursor_ded_10_10", deathspaceVariant: "supervisor",
    };
    if (Array.isArray(base.shipTypes)) EQUIPMENT[supId].shipTypes = base.shipTypes.slice();
    // 1 代 T10 主战斗值统一再 ×1.2（两阶段各自 Math.round）
    const fin = EQUIPMENT[stdId].combat;
    if (fin.kind === "weapon") fin.baseDamage = Math.round(fin.baseDamage * DS_T10_SIG.damageMult);
    else fin.amount = Math.round(fin.amount * DS_T10_SIG.damageMult);
    const finSup = EQUIPMENT[supId].combat;
    if (finSup.kind === "weapon") finSup.baseDamage = Math.round(finSup.baseDamage * DS_T10_SIG.damageMult);
    else finSup.amount = Math.round(finSup.amount * DS_T10_SIG.damageMult);
  }

  // ================================================================
  const DEATHSPACE_EQUIPMENT_TIERS = Object.freeze({
    // 设计锚点（2026-08-28 定稿）：标准型 = 通关船级T1 ×1.10；监督者型 = 下一阶船级T1 ×1.03 余量
    // tier2/3/4/6 通关船级 = 驱逐(small)/巡洋(medium)/战列(large)/旗舰(capital)
    2:{ level:10, effect:1.10, supEffect:2.05, coreRequired:2, materialMultiplier:1.0, time:30, xp:18 },
    3:{ level:40, effect:1.10, supEffect:2.05, coreRequired:4, materialMultiplier:1.5, time:50, xp:32 },
    4:{ level:60, effect:1.10, supEffect:1.30, coreRequired:6, materialMultiplier:2.0, time:80, xp:55 },
    6:{ level:85, effect:1.10, supEffect:1.35, coreRequired:10, materialMultiplier:2.5, time:120, xp:90 },
  });
  const DEATHSPACE_EQUIPMENT_ROUTES = Object.freeze({
    angel:{ prefix:{2:"劫团试制",3:"劫团强化",4:"劫团精锐",6:"劫团A型"}, weapon:{2:"t1_small_laser",3:"t1_medium_laser",4:"t1_large_laser",6:"t1_capital_laser"}, repair:{2:"t1_shield_booster",3:"t1_medium_shield_booster",4:"t1_large_shield_booster",6:"t1_capital_shield_array"} },
    blood:{ prefix:{2:"赤誓试制",3:"赤誓强化",4:"赤誓精锐",6:"赤誓A型"}, weapon:{2:"t1_light_missile_launcher",3:"t1_heavy_missile_launcher",4:"t1_cruise_missile_launcher",6:"t1_capital_missile_array"}, repair:{2:"t1_armor_repairer",3:"t1_medium_armor_repairer",4:"t1_large_armor_repairer",6:"t1_capital_armor_array"} },
    sansha:{ prefix:{2:"静默试制",3:"静默强化",4:"静默精锐",6:"静默A型"}, weapon:{2:"t1_small_cannon",3:"t1_medium_cannon",4:"t1_large_cannon",6:"t1_capital_cannon"}, repair:{2:"t1_structure_repairer",3:"t1_medium_structure_repairer",4:"t1_large_structure_repairer",6:"t1_capital_structure_array"} },
  });
  const DEATHSPACE_BASE_SUFFIX = Object.freeze({
    t1_capital_laser:"laser", t1_capital_missile_array:"missile", t1_capital_cannon:"cannon",
    t1_capital_shield_array:"shield", t1_capital_armor_array:"armor", t1_capital_structure_array:"structure"
  });

  for (const [faction, route] of Object.entries(DEATHSPACE_EQUIPMENT_ROUTES)) {
    for (const tier of [2, 3, 4, 6]) {
      const cfg = DEATHSPACE_EQUIPMENT_TIERS[tier];
      for (const role of ["weapon", "repair"]) {
        const base = EQUIPMENT[route[role][tier]];
        const suffix = DEATHSPACE_BASE_SUFFIX[base.id] || base.id.replace(/^t1_/, "");
        const standard = "ded_" + faction + "_" + tier + "_" + role + "_" + suffix;
        for (const improved of [false, true]) {
          const id = standard + (improved ? "_supervisor" : "");
          const combat = { ...base.combat };
          const stat = role === "weapon" ? "baseDamage" : "amount";
          combat[stat] = Math.round(combat[stat] * (improved ? cfg.supEffect : cfg.effect));
          const cost = _scaleDsCost(base.cost, improved ? Math.max(1, cfg.materialMultiplier * .75) : cfg.materialMultiplier);
          cost["ds_core_" + faction + "_" + tier] = improved ? Math.ceil(cfg.coreRequired / 2) : cfg.coreRequired;
          if (improved) cost["ds_proto_" + faction + "_" + tier] = 1;
          EQUIPMENT[id] = {
            id, faction, combat, cost, slot: base.slot, cat: base.cat, bonuses: { ...base.bonuses },
            name: route.prefix[tier] + base.name.replace(/ I$/, "") + (improved ? "·监督者改良型" : ""),
            level: cfg.level + (improved ? 5 : 0), time: improved ? Math.round(cfg.time * 1.4) : cfg.time,
            xp: improved ? Math.round(cfg.xp * 1.5) : cfg.xp, requiresBlueprint: true,
            inputEquipment: { itemId: improved ? standard : base.id, quantity: 1 },
            deathspaceTier: tier, deathspaceVariant: improved ? "supervisor" : "standard",
            sourceDeathspaceId: faction + "_ded_" + tier + "_10", baseItemId: base.id,
            img: "assets/icons/deathspace-gear/" + id + ".svg"
          };
          if (base.shipTypes) EQUIPMENT[id].shipTypes = [...base.shipTypes];
        }
      }
    }
  }

  // 死亡空间 8/10 X 型装备 —— 1 代 tier8 逐值（equipment.js:287,446-459）
  //   每势力 1 武器底子 + 1 维修底子，各出 X 型标准版 + 监督者改良型 = 12 件。
  //   xEffect 只挂武器；三种效果对应 1 代 getDeathspaceXWeaponEffect 的势力分支。
  //   ⚠ 1 代标准型 droppableOnly、改进型 requiresBlueprint:true，但本作没有
  //     「死亡空间掉装备蓝图」通道 → 两档都设 requiresBlueprint:false 且可造，
  //     否则这 12 件是永不可得的死数据。成本仍照搬 1 代（核心/协议材料由 8/10 清场产出）。
  // ================================================================
  const DS_X8 = Object.freeze({
    level: 95, time: 180, xp: 140,
    effect: 1.20, supEffect: 1.50,
    mult: 3.0, supMult: 2.25, core: 14,
    routes: Object.freeze([
      { faction: "angel",  base: "t1_capital_laser",            suffix: "laser",     role: "weapon", name: "劫团X型旗舰级聚焦激光炮" },
      { faction: "blood",  base: "t1_capital_missile_array",    suffix: "missile",   role: "weapon", name: "赤誓X型旗舰级巡航导弹阵列" },
      { faction: "sansha", base: "t1_capital_cannon",           suffix: "cannon",    role: "weapon", name: "静默X型旗舰级攻城射弹炮" },
      { faction: "angel",  base: "t1_capital_shield_array",     suffix: "shield",    role: "repair", name: "劫团X型旗舰级护盾回充阵列" },
      { faction: "blood",  base: "t1_capital_armor_array",      suffix: "armor",     role: "repair", name: "赤誓X型旗舰级装甲维修阵列" },
      { faction: "sansha", base: "t1_capital_structure_array",  suffix: "structure", role: "repair", name: "静默X型旗舰级结构修复阵列" },
    ])
  });

  for (const r of DS_X8.routes) {
    const base = EQUIPMENT[r.base];
    if (!base || !base.combat) continue;
    const coreKey = "ds_core_" + r.faction + "_8";
    const protoKey = "ds_proto_" + r.faction + "_8";
    const stdId = "ded_" + r.faction + "_8_" + r.role + "_" + r.suffix;
    const stdCombat = Object.assign({}, base.combat);
    if (stdCombat.kind === "weapon") stdCombat.baseDamage = Math.round(stdCombat.baseDamage * DS_X8.effect);
    else stdCombat.amount = Math.round(stdCombat.amount * DS_X8.effect);
    const x = getDeathspaceXWeaponEffect(r.faction, "standard", r.base);
    if (x) stdCombat.xEffect = x;
    const stdCost = _scaleDsCost(base.cost, DS_X8.mult);
    stdCost[coreKey] = DS_X8.core;

    EQUIPMENT[stdId] = {
      id: stdId, name: r.name, slot: base.slot, level: DS_X8.level,
      time: DS_X8.time, xp: DS_X8.xp, cost: stdCost,
      combat: stdCombat, faction: r.faction, cat: base.cat,
      deathspaceTier: 8, deathspaceVariant: "standard",
      sourceDeathspaceId: r.faction + "_ded_8_10",
    };
    if (Array.isArray(base.shipTypes)) EQUIPMENT[stdId].shipTypes = base.shipTypes.slice();

    const supId = stdId + "_supervisor";
    const supCombat = Object.assign({}, base.combat);
    if (supCombat.kind === "weapon") supCombat.baseDamage = Math.round(supCombat.baseDamage * DS_X8.supEffect);
    else supCombat.amount = Math.round(supCombat.amount * DS_X8.supEffect);
    const supX = getDeathspaceXWeaponEffect(r.faction, "supervisor", r.base);
    if (supX) supCombat.xEffect = supX;
    const supCost = _scaleDsCost(base.cost, DS_X8.supMult);
    supCost[coreKey] = Math.max(1, Math.ceil(DS_X8.core / 2));
    supCost[protoKey] = 1;
    EQUIPMENT[supId] = {
      id: supId, name: r.name + "·监督者改良型", slot: base.slot, level: DS_X8.level + 5,
      time: Math.round(DS_X8.time * 1.4), xp: Math.round(DS_X8.xp * 1.5), cost: supCost,
      combat: supCombat, faction: r.faction, cat: base.cat,
      deathspaceTier: 8, deathspaceVariant: "supervisor",
      inputEquipment: { itemId: stdId, quantity: 1 },
      sourceDeathspaceId: r.faction + "_ded_8_10",
    };
    if (Array.isArray(base.shipTypes)) EQUIPMENT[supId].shipTypes = base.shipTypes.slice();
  }

  // ================================================================
  // 改装件（rig）13 系 × 5 档 = 65 件 —— 1 代 equipment.js:184-269 逐值照搬
  //   同 stackGroup 可重复装配，受谐振惩罚（见 engine/rig-resonance.js）；
  //   校准基体走 "art:art_*_calib" 前缀（production.js artKeyOf 桥接 archaeology.artifacts）。
  //   ⚠ 电容回充系的 5 件 id 为 rig_archaeology_fuel_i~v；上面 fe_rig_t1~5 是旧 id 别名，
  //     两者同 stackGroup，谐振聚合时按同一组降序处理。
  // ================================================================
  const RIG_SERIES = [
    // 战斗：三围容量，15% 族
    { stackGroup:"rig_shield_capacity",    label:"护盾容量",     rigCategory:"combat",      bonusKey:"shieldCapacityPercent",          values:[0.05,0.07,0.09,0.12,0.15] },
    { stackGroup:"rig_armor_capacity",     label:"装甲容量",     rigCategory:"combat",      bonusKey:"armorCapacityPercent",           values:[0.05,0.07,0.09,0.12,0.15] },
    { stackGroup:"rig_structure_capacity", label:"结构容量",     rigCategory:"combat",      bonusKey:"structureCapacityPercent",       values:[0.05,0.07,0.09,0.12,0.15] },
    // 工业：采矿/采气/冶炼/伴生矿/伴生气，15% 族
    { stackGroup:"rig_mining_speed",       label:"采矿速度",     rigCategory:"industry",    bonusKey:"miningEfficiency",               values:[0.05,0.07,0.09,0.12,0.15] },
    { stackGroup:"rig_gas_speed",          label:"采气速度",     rigCategory:"industry",    bonusKey:"gasEfficiency",                  values:[0.05,0.07,0.09,0.12,0.15] },
    { stackGroup:"rig_smelting_speed",     label:"冶炼速度",     rigCategory:"industry",    bonusKey:"smeltingSpeed",                  values:[0.05,0.07,0.09,0.12,0.15] },
    { stackGroup:"rig_mining_rich",        label:"伴生矿物采集", rigCategory:"industry",    bonusKey:"miningRichChance",               values:[0.05,0.07,0.09,0.12,0.15] },
    { stackGroup:"rig_gas_rich",           label:"伴生气云采集", rigCategory:"industry",    bonusKey:"gasRichChance",                  values:[0.05,0.07,0.09,0.12,0.15] },
    // 考古：扫描/干扰/速掘 20% 族，电容回充 10% 族
    { stackGroup:"rig_archaeology_scan",         label:"扫描强度",     rigCategory:"archaeology", bonusKey:"archaeologyScanPercent",         values:[0.08,0.11,0.14,0.17,0.20] },
    { stackGroup:"rig_archaeology_fuel",         label:"电容回充",     rigCategory:"capacitor",   bonusKey:"archaeologyFuelEfficiency",     values:[0.04,0.055,0.07,0.085,0.10] },
    { stackGroup:"rig_archaeology_interference", label:"考古干扰缩短", rigCategory:"archaeology", bonusKey:"archaeologyInterferenceReduction", values:[0.08,0.11,0.14,0.17,0.20] },
    { stackGroup:"rig_archaeology_speed",        label:"遗迹速掘",     rigCategory:"archaeology", bonusKey:"archaeologyCycleReductionPercent", values:[0.08,0.11,0.14,0.17,0.20] },
    // 训练：技能经验，15% 族
    { stackGroup:"rig_skill_xp", label:"神经训练", rigCategory:"training", bonusKey:"skillXpBonus", values:[0.05,0.07,0.09,0.12,0.15] },
  ];
  const RIG_TIER_META = [
    { suffix:"i",   roman:"I",   level:1,  time:20,  xp:14,  calib:"art_i_calib",   calibQty:1, minerals:{ fe_alloy:100,  ni_alloy:40  } },
    { suffix:"ii",  roman:"II",  level:15, time:40,  xp:35,  calib:"art_ii_calib",  calibQty:1, minerals:{ fe_alloy:400,  mx_alloy:60  } },
    { suffix:"iii", roman:"III", level:35, time:70,  xp:60,  calib:"art_iii_calib", calibQty:2, minerals:{ fe_alloy:800,  bo_alloy:150 } },
    { suffix:"iv",  roman:"IV",  level:55, time:120, xp:110, calib:"art_iv_calib",  calibQty:2, minerals:{ fe_alloy:1500, no_alloy:40,  pm_moon:5 } },
    { suffix:"v",   roman:"V",   level:80, time:200, xp:180, calib:"art_v_calib",   calibQty:3, minerals:{ fe_alloy:2500, px_alloy:10,  rb_moon:8 } },
  ];
  (function buildRigDefinitions() {
    const CAT_OF = { combat:"combat", industry:"industry", archaeology:"archaeology", capacitor:"archaeology", training:"training" };
    for (const s of RIG_SERIES) {
      for (let t = 0; t < RIG_TIER_META.length; t++) {
        const meta = RIG_TIER_META[t];
        const id = s.stackGroup + "_" + meta.suffix;
        if (EQUIPMENT[id]) continue;   // 幂等：同名不覆盖
        const cost = { ...meta.minerals };
        cost["art:" + meta.calib] = meta.calibQty;
        EQUIPMENT[id] = {
          id: id,
          name: s.label + "改装件 " + meta.roman,
          slot: "rig", level: meta.level, time: meta.time, xp: meta.xp,
          stackGroup: s.stackGroup, rigCategory: s.rigCategory, rigTier: meta.roman,
          cost: cost, bonuses: { [s.bonusKey]: s.values[t] },
          cat: CAT_OF[s.rigCategory] || "other",
        };
      }
    }
  })();

  // ★ 2026-12-07：考古装备油耗标定（用户定「按同级战斗装备标定」）。
  //   1 代考古装备只有 bonuses、无 combat.fuelCost ⇒ 考古免费；本作按用户裁决补独立字段
  //   archFuelCost（**不写进 combat**，否则 combat.js:311 会把它算进战斗每齐射油耗，双源污染）。
  //   「同级」= 同 level 对应战斗装备档：1/15→Lv1 档，35→Lv35，55→Lv55，80→Lv80。
  //   高槽对标激光炮（战斗同槽油耗最高：3/6/12/15）；中低/rig 对标护盾/维修/节流（1/2/4/5）。
  //   唯一标定处：改这里即可，不逐件改 47 条定义（含 buildRigDefinitions 动态生成的 20 件）。
  const ARCH_FUEL_BY_SLOT = {
    high: { 1: 3, 15: 3, 35: 6, 55: 12, 80: 15 },
    mid:  { 1: 1, 15: 1, 35: 2, 55: 4, 80: 5 },
    low:  { 1: 1, 15: 1, 35: 2, 55: 4, 80: 5 },
    rig:  { 1: 1, 15: 1, 35: 2, 55: 4, 80: 5 },
  };
  (function tagArchFuel() {
    for (const e of Object.values(EQUIPMENT)) {
      if (e.cat !== "archaeology" || e.archFuelCost !== undefined) continue;
      const tbl = ARCH_FUEL_BY_SLOT[e.slot];
      e.archFuelCost = (tbl && tbl[e.level]) || 0;
    }
  })();

  // ================================================================
  // 势力装备生产许可消耗（2026-12-12 回填，1 代 data/equipment.js cost 逐条原样）
  //   1 代 31 条势力装备的 cost 里都有一项「<势力>装备生产许可 D/C/B/A/S」，
  //   本作此前把这条线换成「声望档门槛」（requiresRel），本次按 1 代补回真材料。
  //   ⚠️ 只在这一张表里维护：合并发生在模块初始化末尾（见 applyLicenseCost），
  //      所以 EQUIPMENT[id].cost 读取时已含许可，UI/引擎/探针全部零改动。
  //   ⚠️ q 是 1 代配方里的原始数量，未做任何缩放 —— 改这张表就是改数值口径。
  // ================================================================
  const LICENSE_COST = {
    angel_mining_laser: { f: "angel", t: "c", q: 3 },
    angel_gas_harvester: { f: "angel", t: "c", q: 3 },
    blood_servant_drone_link: { f: "blood", t: "b", q: 5 },
    blood_servant_drone_link_sacrifice: { f: "blood", t: "c", q: 3 },
    sansha_mineral_assimilation: { f: "sansha", t: "a", q: 6 },
    angel_mining_laser_outpost: { f: "angel", t: "d", q: 2 },
    angel_mineral_assimilation_outpost: { f: "angel", t: "d", q: 2 },
    angel_drone_link_war: { f: "angel", t: "a", q: 6 },
    blood_drone_link_sacrifice: { f: "blood", t: "c", q: 5 },
    blood_mining_laser_hunt: { f: "blood", t: "b", q: 5 },
    blood_mineral_assimilation_nexus: { f: "blood", t: "b", q: 5 },
    blood_gas_harvester_iron: { f: "blood", t: "a", q: 6 },
    sansha_mineral_assimilation_node: { f: "sansha", t: "c", q: 3 },
    sansha_gas_harvester_nexus: { f: "sansha", t: "b", q: 5 },
    sansha_mining_laser_war: { f: "sansha", t: "a", q: 6 },
    sansha_drone_link_outpost: { f: "sansha", t: "d", q: 2 },
    sansha_gas_assimilation: { f: "sansha", t: "a", q: 6 },
    angel_gas_assimilation_outpost: { f: "angel", t: "d", q: 3 },
    blood_gas_assimilation_nexus: { f: "blood", t: "b", q: 8 },
    sansha_gas_assimilation_node: { f: "sansha", t: "c", q: 3 },
    sansha_salvage_injector: { f: "sansha", t: "a", q: 10 },
    angel_salvage_injector_outpost: { f: "angel", t: "d", q: 3 },
    blood_salvage_injector_nexus: { f: "blood", t: "b", q: 8 },
    sansha_salvage_injector_node: { f: "sansha", t: "c", q: 5 },
    angel_damage_control: { f: "angel", t: "b", q: 5 },
    blood_damage_control: { f: "blood", t: "b", q: 5 },
    angel_mining_gas_apoc: { f: "angel", t: "s", q: 10 },
    angel_drone_link_apoc: { f: "angel", t: "s", q: 10 },
    blood_mineral_assimilation_apoc: { f: "blood", t: "s", q: 10 },
    blood_salvage_injector_apoc: { f: "blood", t: "s", q: 10 },
    sansha_gas_assimilation_apoc: { f: "sansha", t: "s", q: 10 },
  };
  // 许可键名：与 Resources.licKey 同一构造式（lic_<势力>_<档位>）。
  //   这里不 import Resources（data 层互不依赖），但两边键名必须一致 —— 有探针守。
  function licKeyOf(faction, tier) {
    const f = (faction === "angel" || faction === "blood" || faction === "sansha") ? faction : "sansha";
    const t = String(tier || "d").toLowerCase();
    return "lic_" + f + "_" + ((t === "c" || t === "b" || t === "a" || t === "s") ? t : "d");
  }
  // 合并进 cost：只加不覆盖（若某条配方已手写许可，以手写为准并保留原值）。
  (function applyLicenseCost() {
    for (const id in LICENSE_COST) {
      const e = EQUIPMENT[id];
      if (!e) continue;
      const spec = LICENSE_COST[id];
      const key = licKeyOf(spec.f, spec.t);
      if (!e.cost) e.cost = {};
      if (e.cost[key] == null) e.cost[key] = spec.q;
      e.licenseKey = key;          // UI 用：标明这件装备吃哪一份许可
    }
  })();

  // 母舰编队。各自沿用同规格攻击机的原料、制造技能和基础工时。
  for (const [i,base] of ["wasp","hawk","hornet"].entries()) {
    const ref=EQUIPMENT["drone_"+base], {hit,fuel}=ref.drone;
    const add=(role,names,stats,description)=>{
      const item=drone(role+"_"+i,names[i],ref.cat,{...ref.cost},{role,...stats});
      item.description=description;
      item.img="assets/icons/combat-drones/"+role+"-"+i+".webp";
      EQUIPMENT[item.id]=item;
    };
    for (const [layer,names,amount,label] of [
      ["armor",["工蜂","修补者","铸甲者"],[5,12,35],"装甲"],
      ["structure",["蚂蚁","重构者","不朽者"],[4,10,30],"结构"]]) {
      add(layer,names,{layer,repair:amount[i],fuel:[.3,.7,2][i]},
        "每轮维修"+label+"比例最低的存活舰船 "+amount[i]+" 点"+label+"，自修 70%，实际维修才耗油");
    }
    const mark=[3,7,20][i], loot=[2,5,14][i], drain=[25,30,35][i], over=[3,7,20][i], damage=[16,38,110][i];
    add("mark",["蜻蜓","鹰眼","先知"],{mark,fuel:[.5,1.1,3][i]},"全体敌舰闪避 −"+mark+"，上限 45，按生效比例耗油");
    add("loot",["拾荒者","渡鸦","秃鹫"],{loot:loot/100,fuel:[1,2.5,7][i]},"击毁时 "+loot+"% 概率额外打捞普通货柜，上限 50%，触发才耗油");
    add("drain",["水蛭","蚀骨者","噬魂者"],{damage,hit,drain:drain/100,fuel:[1,2.3,6][i]},"伤害 "+damage+"，命中 "+hit+"，实际伤害的 "+drain+"% 转为母舰护盾");
    add("over",["脉冲","共振者","超新星"],{over:over/100,fuel:[.6,1.4,4][i]},"本舰攻击、寄生、维修机额外行动率 +"+over+"%，上限 60%，额外行动等比耗油");
  }
  // 势力型沿用同规格带宽和舰级，蓝图只解锁新配方。
  for(const [faction,prefix,names,keys,stat] of [
    ["angel","苍穹",["红隼","雀鹰","金雕"],["wasp","hawk","hornet"],"damage"],
    ["blood","赤誓",["血蠓","钩蝠","噬髓兽"],["drain_0","drain_1","drain_2"],"drain"],
    ["federation","联邦",["缝叶莺","白鹮","丹顶鹤"],["firefly","watch","aegis"],"repair"]
  ]) keys.forEach((key,i)=>{
    const base=EQUIPMENT["drone_"+key], id="drone_"+faction+"_"+key;
    const d={...base.drone};
    if(stat==="drain") d.drain=Math.round(d.drain*100+10)/100;
    else d[stat]=Math.round(d[stat]*1.2);
    const description=d.repair?"每轮修复护盾 "+d.repair+"，自修效果 70%，按实际维修耗油":
      "每轮伤害 "+d.damage+"，命中 "+d.hit+(d.drain?"，实际伤害的 "+Math.round(d.drain*100)+"% 转为母舰护盾":"，不耗弹药");
    EQUIPMENT[id]={...base,id,name:prefix+"·"+names[i],blueprintLP:[300,700,1500][i],drone:d,description,faction,requiresBlueprint:true,
      // 声望表晚于装备表加载，读取配方时再解析档位。
      get requiresRel(){return {[faction]:globalThis.window?.NSK?.Data?.Reputation?.thresholdOf(i+1)??[600,3800,12600][i]};},
      time:Math.ceil(base.time*1.5),
      cost:Object.fromEntries(Object.entries(base.cost).map(([k,v])=>[k,Math.ceil(v*1.5)]))};
  });

  const droneGearLabels={link:"带宽",damage:"伤害",repair:"维修",hit:"命中",ew:"电子战",self:"自修效率",save:"节油",drain:"吸能转化率"};
  for (const [group,label,slot,values,maxFit] of [
    ["control","无人机控制单元","high",{link:[5,10,15,20,25]},2],
    ["tactics","无人机战术协调阵列","high",{damage:[8,12,16,20,25],repair:[8,12,16,20,25]}],
    ["track","无人机全方位追踪计算机","mid",{hit:[8,12,16,20,25]}],
    ["ew","无人机电子战处理器","mid",{ew:[10,15,20,25,30]}],
    ["medical","无人机远程维修协调器","mid",{repair:[8,12,16,20,25],self:[3,5,7,10,15]}],
    ["amp","无人机伤害增效器","low",{damage:[10,15,20,25,30]}],
    ["energy","无人机能源管理单元","low",{save:[5,8,11,14,18]}],
    ["siphon","无人机吸能增幅器","low",{drain:[3,5,7,10,15]},1],
    ["fire","无人机火控优化改装件","rig",{damage:[4,6,8,10,12],hit:[3,5,7,9,12]}],
    ["service","无人机维护优化改装件","rig",{repair:[5,8,11,14,18],save:[3,4,5,6,8]}]
  ]) {
    const stackGroup="wing_"+group;
    if(slot==="rig") RIG_SERIES.push({stackGroup,label});
    for(const [i,tier] of ["I","II","III","IV","V"].entries()){
      const id=stackGroup+"_"+tier.toLowerCase(), ref=EQUIPMENT["fe_rig_t"+(i+1)];
      const cost={},droneGear={},lines=[];
      for(const [k,v] of Object.entries(ref.cost)) if(!k.startsWith("art:")) cost[k]=Math.ceil(v*1.2);
      for(const [k,v] of Object.entries(values)){
        droneGear[k]=v[i];
        lines.push(droneGearLabels[k]+" +"+v[i]+(k==="link"?" Mbit/s":k==="hit"?"":"%"));
      }
      if(maxFit) lines.push("限装 "+maxFit+" 件");
      if(group==="control") lines.push("最多增加基础带宽的 50%，向下取整至 5，强化只节油");
      if(group==="amp") lines.push("同类按强度递减至 100/70/40/20%");
      EQUIPMENT[id]={id,name:label+" "+tier,slot,cat:"drone_gear",level:ref.level,time:ref.time,xp:ref.xp,cost,
        droneGear,group,maxFit,description:lines.join(" · "),img:"assets/icons/combat-drones/"+group+".webp",
        ...(slot==="rig"?{stackGroup,rigTier:tier,rigCategory:"combat"}:{})};
    }
  }

  // 装备旧版 level 字段就是制造技能需求档位；显式复制为统一字段，
  // 供强化成功率与舰船 manufactureLevelReq 使用。舰基核心门槛仍由 Production 单独换算。
  for (const item of Object.values(EQUIPMENT)) {
    const level = Number(item && item.level);
    if (Number.isFinite(level) && level >= 1) item.manufactureLevelReq = Math.floor(level);
  }

  function byId(id) { return EQUIPMENT[id] || null; }
  function all() { return Object.values(EQUIPMENT); }
  function bySlot(slot) { return Object.values(EQUIPMENT).filter(e => e.slot === slot); }
  function byCategory(cat) { return Object.values(EQUIPMENT).filter(e => e.cat === cat); }

  // ---- 装备制造蓝图（1 代 equipment.js:634-641 原样搬入）----
  // 1 代用 state.ownedBlueprints: string[] 存所有权，装备键 = "equipment:" + id，
  // 舰船键 = 裸 shipId，两种前缀共用一个数组（1 代 actions.js:196/339 同口径）。
  // 蓝图是**一次性解锁**（BPO），解锁后该装备可无限制造，永不再消耗图纸。
  // 与限次抄本（BPC，state.blueprintCharges）完全分离；本作暂不引入 BPC。
  function bpKey(equipmentId) { return "equipment:" + equipmentId; }
  function hasBlueprint(state, equipmentId) {
    return Array.isArray(state && state.ownedBlueprints) &&
      state.ownedBlueprints.includes(bpKey(equipmentId));
  }

  // 势力商店（2026-11-28 实装）：蓝图改由「势力商店」永久买断获得，全量授予关闭。
  //   关闭后生效的三处门禁：Production.buildEquipment / Booster.canCraft / Production.buildShip。
  //   老档一次性回落见 Engine.FactionShop.migrate（清空 → 发 FREE_BLUEPRINT_KEYS → 打 shopMigrated）。
  //   保留 grantAllBlueprints 函数体（被 store.js 调用），由本开关短路，避免破坏调用点。
  const BP_GRANT_ALL = false;

  // 初始免费集（设计稿 §3/§0-6）：federation 两件基础采集装备蓝图。
  //   选 Lv25 的联邦采矿/气云件 —— 开局不卡新手，也不至于白送高阶货。
  //   ⚠️ 与 Engine.FactionShop.migrate 同源，两侧都只读这一处，禁各写一份字面量。
  const FREE_BLUEPRINT_KEYS = ["equipment:raider_mining_laser", "equipment:raider_gas_harvester"];

  // 商店定价（★ 2026-12-01 对回 1 代 equipment.js:580-596 原式）：lpPrice = 源区域 clearLp × 10。
  //   语义是「打满 10 轮该区域 = 换一张永久图纸」，不是按装备等级拍的价。
  //   1 代用装备自身的 sourceZoneId 取区域 clearLp；本作装备没有区域字段，
  //   只能按 level 映射到 band（1 代区域等级 1/20/40/60/80 ↔ 本作装备 level 1/10/25/45/65/85）：
  //     lv ≤1 → band1(clearLp 3) → 30        lv ≤25 → band2(6) → 60
  //     lv ≤45 → band3(10) → 100             lv ≤65 → band4(15) → 150
  //     lv ≥80 → band5(25) → 250
  //   ⚠️ 与旧的自创台阶 20/40/80/160/320 逐档对比（27 件，排除 sansha）：
  //     lv10  20→60（3.0×）· lv25 40→60（1.5×）· lv45 80→100（1.25×）
  //     lv65 160→150（0.94×）· lv85 320→250（0.78×）· 总价 2960→3110（+5%）
  //   低档涨价是因为 1 代**没有 lv1 区域的势力装备**（星带装备最低就是 lv20 区域 = 60），
  //   本作 lv10「前哨型」6 件对齐 1 代最低档；高档降价是因为 1 代外环只有 250。
  const BLUEPRINT_PRICE_BY_BAND = { 1: 30, 2: 60, 3: 100, 4: 150, 5: 250 };
  function blueprintBandOfLevel(lv) {
    const v = Number(lv) || 1;
    if (v <= 1) return 1;
    if (v <= 25) return 2;
    if (v <= 45) return 3;
    if (v <= 65) return 4;
    return 5;
  }
  function shopPrice(eq) {
    if (eq?.blueprintLP) return eq.blueprintLP;
    if (!eq) return 60;
    if (eq.sourceDeathspaceId && eq.deathspaceTier <= 6) {
      const site = typeof window !== "undefined" && window.NSK?.Data?.DeathSpace?.byId(eq.sourceDeathspaceId);
      return site ? (site.waveLp * site.maxWave + site.clearLpBonus) * 10
        : ({2:120, 3:220, 4:400, 6:600})[eq.deathspaceTier];
    }
    return BLUEPRINT_PRICE_BY_BAND[blueprintBandOfLevel(eq.level)] || 60;
  }

  // ★ 2026-11-27 S5：考古稀有池专属蓝图**不参与**全授予。
  //   这 7 件的唯一来源是考古稀有发现（data/archaeology-content.js LOCATIONS[].equipmentBlueprints），
  //   若跟着 BP_GRANT_ALL 建档全发，稀有池掉落就是死数据（拿到也没意义）。
  //   其余势力装备维持「门不拦人」的临时口径，等势力商店实装后统一收回。
  const RARE_BLUEPRINT_ONLY = {
    archaeo_analyzer_frontier_i:1, archaeo_stabilizer_station_ii:1, archaeo_decoder_fleet_iii:1,
    archaeo_analyzer_forbidden_iv:1, archaeo_analyzer_pioneer_v:1, archaeo_stabilizer_pioneer_v:1,
    archaeo_decoder_pioneer_v:1,
  };

  // 把所有需要蓝图的装备一次性授予该存档（幂等，返回本次新授予数量）
  function grantAllBlueprints(state) {
    if (!state || typeof state !== "object") return 0;
    if (!Array.isArray(state.ownedBlueprints)) state.ownedBlueprints = [];
    if (!BP_GRANT_ALL) return 0;
    let n = 0;
    for (const eq of all()) {
      if (!eq.requiresBlueprint) continue;
      if (RARE_BLUEPRINT_ONLY[eq.id]) continue;   // 考古专属：只走稀有池
      const key = bpKey(eq.id);
      if (!state.ownedBlueprints.includes(key)) { state.ownedBlueprints.push(key); n++; }
    }
    return n;
  }

  // 加成键中文标签（UI 显示用）
  const BONUS_LABELS = {
    archaeologyScan: "扫描强度",
    archaeologyStabilizer: "失败反噬减免",
    archaeologyNonFatalAvoid: "非致命免伤",
    archaeologyDecoder: "稀有发现掉率加成",
    archaeologyCycleReduction: "考古周期缩短",
    archaeologyCopyChance: "货柜额外掉落",
    archaeologyFuelEfficiency: "考古燃料效率",
    // —— 生产/采集/工业线（Phase 2 接入）——
    miningEfficiency: "采矿效率",
    gasEfficiency: "气采效率",
    miningLaserEfficiency: "采矿激光效率",
    gasLaserEfficiency: "气采激光效率",
    salvageEfficiency: "打捞效率",
    smeltingSpeed: "冶炼速度",
    // —— 战斗线（Phase 2 接入，真实时战斗生效）——
    // ⚠️ 装备侧 shieldCapacity/armorCapacity/structureCapacity 是「平值」（1 代 selectors.js:2513 flat add），
    //   与舰船本体 bonuses 里同名键的「百分比」不是一回事（舰船走 SHIP_BONUS_LABELS，不经本表）。
    shieldCapacity: "护盾容量",
    armorCapacity: "装甲容量",
    structureCapacity: "结构容量",
    globalDamageReduction: "全局减伤",
    shieldRepair: "护盾回充量",
    armorRepair: "装甲维修量",
    // —— 改装件（rig）聚合键（RIG_SERIES.bonusKey，UI 装配详情需要中文标签）——
    shieldCapacityPercent: "护盾容量",
    armorCapacityPercent: "装甲容量",
    structureCapacityPercent: "结构容量",
    miningRichChance: "伴生矿物采集",
    gasRichChance: "伴生气云采集",
    archaeologyScanPercent: "扫描强度",
    archaeologyInterferenceReduction: "考古干扰缩短",
    archaeologyCycleReductionPercent: "遗迹速掘",
    skillXpBonus: "神经训练",
  };

  // ---- 装备属性展示口径（2026-12-07）----
  // 唯一真值：加成「绝对值 / 百分比」判断表 + 逐行属性生成，四处共读
  // （装配页 fit-orbit.js、势力商店 faction-shop.js、配方明细 workbench.js、物品卡 app.js）。
  // 来源：ABS_BONUS_KEYS 从 fit-orbit.js:54 收编；原注释「只列加成名不列数值」的铁律
  // 因无共用口径而立，现口径统一到此处，故四处均可显示数值。新增加成键只改 ABS_BONUS_KEYS。
  // 绝对值型加成键：直接 +N（其余键一律 ×100 写 +N%）。
  //   shieldCapacity/armorCapacity/structureCapacity：装备侧是平值三围（2026-12-31 修正：此前误按 %
  //   显示成 +5000%，与 1 代 percentKeys 同款键名撞车；引擎侧 ships.js maxHp 已接平值）。
  const ABS_BONUS_KEYS = { archaeologyScan: 1, shieldCapacity: 1, armorCapacity: 1, structureCapacity: 1 };
  const SLOT_CN = { drone:"无人机", high: "高槽", mid: "中槽", low: "低槽", rig: "改装件" };
  const CAT_CN = { drone_gear:"无人机装备", drone:"轻型无人机", drone_medium:"中型无人机", drone_heavy:"重型无人机",
    combat: "战斗", repair: "维修", shield: "防护", archaeology: "考古",
    mining: "采矿", gas: "采气", salvage: "打捞", industry: "工业", capacitor: "电容",
  };
  const WEAPON_CN = { laser: "激光", missile: "导弹", cannon: "射弹" };
  const TARGET_CN = { shield: "护盾", armor: "装甲", structure: "结构" };

  // 加成数值格式化：绝对值键直接 +N，其余 ×100 写 +N%
  function bonusTextOf(k, v) {
    return ABS_BONUS_KEYS[k] ? ("+" + v) : ("+" + Math.round((Number(v) || 0) * 100) + "%");
  }
  function bonusLineOf(k, v) { return { label: BONUS_LABELS[k] || k, value: bonusTextOf(k, v) }; }

  // 装备属性逐行数据：返回 [{label, value}]，不含 HTML，各页面套自己的行样式。
  // 考古件单列 archFuelCost（独立于 combat.fuelCost，不污染战斗扣费）。
  function statLinesOf(eq) {
    if (!eq) return [];
    const out = [];
    out.push({ label: "槽位", value: SLOT_CN[eq.slot] || eq.slot || "—" });
    if (eq.droneGear) out.push({label:"效果",value:eq.description});
    if (eq.drone) out.push({label:"最低舰级",value:({1:"护卫舰",3:"巡洋舰",4:"战列舰"})[eq.drone.minClass]}, {label:"通信链路带宽",value:eq.drone.mbps+" Mbit/s"}, {label:"效果",value:eq.description}, {label:eq.drone.loot?"燃料/次":"燃料/轮",value:String(eq.drone.fuel)});
    if (eq.level) out.push({ label: "制造门禁", value: "Lv" + eq.level });
    if (eq.cat) out.push({ label: "类别", value: CAT_CN[eq.cat] || eq.cat });
    if (Array.isArray(eq.shipTypes) && eq.shipTypes.length) out.push({ label: "适用舰种", value: shipTypesLabelOf(eq.shipTypes) });
    const c = eq.combat;
    if (c && c.kind === "weapon") {
      out.push({ label: "武器类型", value: WEAPON_CN[c.weaponType] || c.weaponType || "—" });
      out.push({ label: "基础伤害", value: String(c.baseDamage || 0) });
      out.push({ label: "基础命中", value: String(c.baseHit || 0) });
      if (c.fuelCost) out.push({ label: "燃料消耗", value: c.fuelCost + " / 齐射" });
      if (c.ammoCost) out.push({ label: "弹药消耗", value: c.ammoCost + " 发 / 齐射" });
      if (c.aoe && c.aoe.description) out.push({ label: "溅射", value: c.aoe.description });
    } else if (c && c.kind === "repair") {
      out.push({ label: "恢复目标", value: TARGET_CN[c.target] || c.target || "—" });
      out.push({ label: "恢复量", value: (c.amount || 0) + " / 轮" });
      if (c.fuelCost) out.push({ label: "燃料消耗", value: c.fuelCost + " / 齐射" });
    } else if (c && c.kind === "damageControl") {
      if (c.fuelCost) out.push({ label: "燃料消耗", value: c.fuelCost + " / 齐射" });
    }
    if (eq.bonuses) for (const k in eq.bonuses) out.push(bonusLineOf(k, eq.bonuses[k]));
    if (eq.archFuelCost) out.push({ label: "考古燃料", value: eq.archFuelCost + " / 装备基数" });
    return out;
  }

  // RIG_SERIES 一并导出（2026-12-06）：制造车间「改装件」二级子标签要按系列分组，
  // 标签名只能取这里的 label（1 代 RIG_ENGINEERING_SERIES 同源），UI 禁再写一遍中文。
  return { JAM_CAP, EQUIPMENT, byId, all, bySlot, byCategory, BONUS_LABELS, RIG_SERIES, ARCH_FUEL_BY_SLOT,
           ABS_BONUS_KEYS, bonusTextOf, bonusLineOf, statLinesOf,
           ARCHAEOLOGY_SHIP_TYPES, SHIP_TYPES_BY_EQUIP, SHIP_TYPE_CN,
           shipTypeLabelOf, shipTypesLabelOf, canEquipOnShipType,
           SIGNATURE_DROP_IDS, getDeathspaceXWeaponEffect,
           bpKey, hasBlueprint, BP_GRANT_ALL, grantAllBlueprints,
           FREE_BLUEPRINT_KEYS, BLUEPRINT_PRICE_BY_BAND, blueprintBandOfLevel, shopPrice };
});
