// ================================================================
// 深空星疆 —— Data.Ships：舰船定义 + 造船厂(bodyLevel)门禁
// 门禁机制：base.bodyLevel 即舰基本体的造船厂等级（§11），逐舰种门禁见 SHIPS 表。
// tier→bodyLevel 映射：Lv1 空间站→护卫/驱逐；Lv2 星堡→巡洋/战列巡洋；
//   Lv3 星城→战列/旗舰；Lv4 深空要塞→泰坦。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.Ships = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Data = root.NSK.Data || {};
    root.NSK.Data.Ships = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // 舰名复用解耦显示名（启程级/星矛级…），泰坦沿用原创名。
  // 舰级（1~7）由 shipClassOf 从建造料键名派生，不再逐船手写字段；bodyLevel 门禁见各行 bodyLevelReq。
  // hp = 该舰三防满载（成员绑定舰船后 hp 上限即此值，见 state.makeMember）
  // 舰种门禁：bodyLevelReq 采用 0-based，与 BODY_LEVELS 下标、state.base.bodyLevel 起始值 0 对齐（2026-10-27 修 off-by-one）。
  //   frigate/destroyer 可在起始本体（空间站 Lv1，bodyLevel=0）直接建造；
  //   cruiser/battlecruiser 需升级核心一次（星堡 Lv2）；battleship/capital 需 Lv3；supercapital 需 Lv4。
    const SHIPS = {
      rookie_corvette: { id:"rookie_corvette", name:"启程级", bodyLevelReq:0, cost:{"integrated_hull":1,"power_core":1,"functional_system":1}, buildTime:30, xp:30, slots:4, dodge:22, hp:{shield:240,armor:80,structure:80}, archaeologyScanStrength:0, fuelEfficiency:1, bonuses:{shieldCapacity:0.05,laserDamage:0.02,missileDamage:0.02,cannonDamage:0.02} },
      rifter: { id:"rifter", name:"星矛级", bodyLevelReq:0, cost:{"integrated_hull":2,"power_core":2,"functional_system":2}, buildTime:30, xp:30, slots:6, dodge:25, hp:{shield:300,armor:100,structure:100}, archaeologyScanStrength:0, fuelEfficiency:1, bonuses:{shieldCapacity:0.1,laserDamage:0.05} },
      kestrel: { id:"kestrel", name:"铁卫级", bodyLevelReq:0, cost:{"integrated_hull":2,"power_core":2,"functional_system":2}, buildTime:30, xp:30, slots:6, dodge:22, hp:{shield:100,armor:300,structure:100}, archaeologyScanStrength:0, fuelEfficiency:0.9, bonuses:{armorCapacity:0.1,missileDamage:0.05} },
      atron: { id:"atron", name:"闪刃级", bodyLevelReq:0, cost:{"integrated_hull":2,"power_core":2,"functional_system":2}, buildTime:30, xp:30, slots:6, dodge:30, hp:{shield:100,armor:100,structure:300}, archaeologyScanStrength:0, fuelEfficiency:0.95, bonuses:{structureCapacity:0.1,cannonDamage:0.05,structureRepair:2,structureEmergencyRepair:1} },
      raylight: { id:"raylight", name:"雷光级", bodyLevelReq:0, cost:{"destroyer_integrated_hull":3,"destroyer_power_core":3,"destroyer_functional_system":4}, buildTime:45, xp:60, slots:8, dodge:18, hp:{shield:600,armor:150,structure:150}, archaeologyScanStrength:0, fuelEfficiency:0.95, bonuses:{shieldCapacity:0.15,laserDamage:0.1,hitBonus:10} },
      spearfalcon: { id:"spearfalcon", name:"矛隼级", bodyLevelReq:0, cost:{"destroyer_integrated_hull":3,"destroyer_power_core":3,"destroyer_functional_system":4}, buildTime:45, xp:60, slots:8, dodge:16, hp:{shield:150,armor:600,structure:150}, archaeologyScanStrength:0, fuelEfficiency:0.85, bonuses:{armorCapacity:0.15,missileDamage:0.1,hitBonus:10,armorRepair:0.5} },
      swiftblade: { id:"swiftblade", name:"疾锋级", bodyLevelReq:0, cost:{"destroyer_integrated_hull":3,"destroyer_power_core":3,"destroyer_functional_system":4}, buildTime:45, xp:60, slots:8, dodge:22, hp:{shield:150,armor:150,structure:600}, archaeologyScanStrength:0, fuelEfficiency:0.9, bonuses:{structureCapacity:0.15,cannonDamage:0.1,hitBonus:10,structureRepair:2,structureEmergencyRepair:1} },
      gale: { id:"gale", name:"疾风级", bodyLevelReq:0, cost:{"destroyer_integrated_hull":4,"destroyer_power_core":4,"destroyer_functional_system":5}, buildTime:60, xp:90, slots:8, dodge:26, hp:{shield:660,armor:165,structure:165}, archaeologyScanStrength:0, fuelEfficiency:0.95, bonuses:{shieldCapacity:0.2,laserDamage:0.15,hitBonus:10} },
      bloodthorn: { id:"bloodthorn", name:"血刺级", bodyLevelReq:0, cost:{"destroyer_integrated_hull":4,"destroyer_power_core":4,"destroyer_functional_system":5}, buildTime:60, xp:90, slots:8, dodge:12, hp:{shield:165,armor:660,structure:165}, archaeologyScanStrength:0, fuelEfficiency:0.85, bonuses:{armorCapacity:0.2,missileDamage:0.15,hitBonus:10,armorRepair:0.5} },
      umbra: { id:"umbra", name:"暗影级", bodyLevelReq:0, cost:{"destroyer_integrated_hull":4,"destroyer_power_core":4,"destroyer_functional_system":5}, buildTime:60, xp:90, slots:8, dodge:24, hp:{shield:165,armor:165,structure:660}, archaeologyScanStrength:0, fuelEfficiency:0.9, bonuses:{structureCapacity:0.2,cannonDamage:0.15,hitBonus:10,structureRepair:2,structureEmergencyRepair:1} },
      dawnlight: { id:"dawnlight", name:"曙光级", bodyLevelReq:1, cost:{"cruiser_integrated_hull":4,"cruiser_power_core":5,"cruiser_functional_system":4}, buildTime:70, xp:100, slots:12, dodge:12, hp:{shield:1300,armor:250,structure:250}, archaeologyScanStrength:0, fuelEfficiency:0.9, bonuses:{shieldCapacity:0.2,laserDamage:0.15,hitBonus:15} },
      warfalcon: { id:"warfalcon", name:"战隼级", bodyLevelReq:1, cost:{"cruiser_integrated_hull":4,"cruiser_power_core":5,"cruiser_functional_system":4}, buildTime:70, xp:100, slots:12, dodge:10, hp:{shield:300,armor:1200,structure:300}, archaeologyScanStrength:0, fuelEfficiency:0.8, bonuses:{armorCapacity:0.2,missileDamage:0.15,hitBonus:15,armorRepair:0.5} },
      stormblade: { id:"stormblade", name:"烈锋级", bodyLevelReq:1, cost:{"cruiser_integrated_hull":4,"cruiser_power_core":5,"cruiser_functional_system":4}, buildTime:70, xp:100, slots:12, dodge:15, hp:{shield:200,armor:200,structure:1400}, archaeologyScanStrength:0, fuelEfficiency:0.85, bonuses:{structureCapacity:0.2,cannonDamage:0.15,hitBonus:15,structureRepair:2,structureEmergencyRepair:1} },
      thunder: { id:"thunder", name:"雷霆级", bodyLevelReq:1, cost:{"cruiser_integrated_hull":5,"cruiser_power_core":5,"cruiser_functional_system":6}, buildTime:90, xp:140, slots:12, dodge:17, hp:{shield:1380,armor:345,structure:345}, archaeologyScanStrength:0, fuelEfficiency:0.9, bonuses:{shieldCapacity:0.25,laserDamage:0.2,hitBonus:15} },
      crimson: { id:"crimson", name:"猩红级", bodyLevelReq:1, cost:{"cruiser_integrated_hull":5,"cruiser_power_core":5,"cruiser_functional_system":6}, buildTime:90, xp:140, slots:12, dodge:14, hp:{shield:375,armor:1320,structure:375}, archaeologyScanStrength:0, fuelEfficiency:0.8, bonuses:{armorCapacity:0.25,missileDamage:0.2,hitBonus:15,armorRepair:0.5} },
      nether: { id:"nether", name:"幽冥级", bodyLevelReq:1, cost:{"cruiser_integrated_hull":5,"cruiser_power_core":5,"cruiser_functional_system":6}, buildTime:90, xp:140, slots:12, dodge:18, hp:{shield:285,armor:285,structure:1500}, archaeologyScanStrength:0, fuelEfficiency:0.85, bonuses:{structureCapacity:0.25,cannonDamage:0.2,hitBonus:15,structureRepair:2,structureEmergencyRepair:1} },
      sunlance: { id:"sunlance", name:"曜光级", bodyLevelReq:2, cost:{"battleship_integrated_hull":6,"battleship_power_core":5,"battleship_functional_system":5}, buildTime:100, xp:160, slots:15, dodge:8, hp:{shield:2600,armor:500,structure:500}, archaeologyScanStrength:0, fuelEfficiency:0.85, bonuses:{shieldCapacity:0.25,laserDamage:0.2,hitBonus:20} },
      fortfalcon: { id:"fortfalcon", name:"堡隼级", bodyLevelReq:2, cost:{"battleship_integrated_hull":6,"battleship_power_core":5,"battleship_functional_system":5}, buildTime:100, xp:160, slots:15, dodge:6, hp:{shield:550,armor:2500,structure:550}, archaeologyScanStrength:0, fuelEfficiency:0.75, bonuses:{armorCapacity:0.25,missileDamage:0.2,hitBonus:20,armorRepair:0.5} },
      thunderblade: { id:"thunderblade", name:"震锋级", bodyLevelReq:2, cost:{"battleship_integrated_hull":6,"battleship_power_core":5,"battleship_functional_system":5}, buildTime:100, xp:160, slots:15, dodge:10, hp:{shield:400,armor:400,structure:2800}, archaeologyScanStrength:0, fuelEfficiency:0.8, bonuses:{structureCapacity:0.25,cannonDamage:0.2,hitBonus:20,structureRepair:2,structureEmergencyRepair:1} },
      dawnbreaker: { id:"dawnbreaker", name:"破晓级", bodyLevelReq:2, cost:{"battleship_integrated_hull":6,"battleship_power_core":5,"battleship_functional_system":5}, buildTime:120, xp:200, slots:15, dodge:13, hp:{shield:3300,armor:510,structure:510}, archaeologyScanStrength:0, fuelEfficiency:0.85, bonuses:{shieldCapacity:0.3,laserDamage:0.25,hitBonus:20} },
      crimson_bastion: { id:"crimson_bastion", name:"赤垒级", bodyLevelReq:2, cost:{"battleship_integrated_hull":6,"battleship_power_core":5,"battleship_functional_system":5}, buildTime:120, xp:200, slots:15, dodge:8, hp:{shield:660,armor:3000,structure:660}, archaeologyScanStrength:0, fuelEfficiency:0.75, bonuses:{armorCapacity:0.3,missileDamage:0.25,hitBonus:20,armorRepair:0.5} },
      spectre_frame: { id:"spectre_frame", name:"幽构级", bodyLevelReq:2, cost:{"battleship_integrated_hull":6,"battleship_power_core":5,"battleship_functional_system":5}, buildTime:120, xp:200, slots:15, dodge:5, hp:{shield:460,armor:460,structure:3400}, archaeologyScanStrength:0, fuelEfficiency:0.8, bonuses:{structureCapacity:0.3,cannonDamage:0.25,hitBonus:20,structureRepair:2,structureEmergencyRepair:1} },
      // ===== 舰体固有特性 capitalTrait（2026-11-30，逐值照 1 代 data/ships.js:436/449/462/475/488/501）=====
      // 1 代是逐轮事件（每轮首个命中减伤 / 每轮末按甲损修甲 / 按结构缺失层数提伤）；
      // 本作 O(1) 闭式 ⇒ 见 engine/combat.js 的「舰体固有特性」段，全部按**稳态等效**折算。
      firmament: { id:"firmament", name:"天穹级", type:"capital", bodyLevelReq:2, cost:{"capital_integrated_hull":10,"capital_power_core":8,"capital_functional_system":8}, buildTime:300, xp:450, slots:18, dodge:5, hp:{shield:4400,armor:800,structure:800}, archaeologyScanStrength:0, fuelEfficiency:0.78, bonuses:{shieldCapacity:0.3,laserDamage:0.25,hitBonus:25},
        capitalTrait:{ id:"deflection_shield", name:"偏导护盾", description:"每轮敌方攻击阶段，第一个命中护盾的攻击最终伤害降低30%", shieldHits:1, reduction:0.30 } },
      heavy_bastion: { id:"heavy_bastion", name:"重垒级", type:"capital", bodyLevelReq:2, cost:{"capital_integrated_hull":10,"capital_power_core":8,"capital_functional_system":8}, buildTime:300, xp:450, slots:18, dodge:3, hp:{shield:900,armor:4200,structure:900}, archaeologyScanStrength:0, fuelEfficiency:0.68, bonuses:{armorCapacity:0.3,missileDamage:0.25,hitBonus:25,armorRepair:0.5},
        capitalTrait:{ id:"reactive_armor", name:"应激装甲", description:"敌方攻击阶段结束后，恢复本轮装甲损失的8%，每轮最多恢复最大装甲的2%", restoreRate:0.08, maxArmorRate:0.02 } },
      riftbreaker: { id:"riftbreaker", name:"裂界级", type:"capital", bodyLevelReq:2, cost:{"capital_integrated_hull":10,"capital_power_core":8,"capital_functional_system":8}, buildTime:300, xp:450, slots:18, dodge:7, hp:{shield:700,armor:700,structure:4600}, archaeologyScanStrength:0, fuelEfficiency:0.73, bonuses:{structureCapacity:0.3,cannonDamage:0.25,hitBonus:25,structureRepair:2,structureEmergencyRepair:1},
        capitalTrait:{ id:"structure_overdrive", name:"结构过载", description:"每损失10%结构，火炮最终伤害提高3%，最多7层", perLayer:0.03, maxLayers:7 } },
      starcrown: { id:"starcrown", name:"星冕级", type:"supercapital", bodyLevelReq:3, cost:{"supercapital_integrated_hull":18,"supercapital_power_core":16,"supercapital_functional_system":18}, buildTime:600, xp:800, slots:22, dodge:3, hp:{shield:6200,armor:1100,structure:1100}, archaeologyScanStrength:0, fuelEfficiency:0.72, bonuses:{shieldCapacity:0.35,laserDamage:0.3,hitBonus:30},
        capitalTrait:{ id:"deflection_shield", name:"强化偏导护盾", description:"每轮敌方攻击阶段，前两个命中护盾的攻击最终伤害降低30%", shieldHits:2, reduction:0.30 } },
      eternal_fortress: { id:"eternal_fortress", name:"恒城级", type:"supercapital", bodyLevelReq:3, cost:{"supercapital_integrated_hull":18,"supercapital_power_core":16,"supercapital_functional_system":18}, buildTime:600, xp:800, slots:22, dodge:2, hp:{shield:1250,armor:5900,structure:1250}, archaeologyScanStrength:0, fuelEfficiency:0.62, bonuses:{armorCapacity:0.35,missileDamage:0.3,hitBonus:30,armorRepair:0.5},
        capitalTrait:{ id:"reactive_armor", name:"强化应激装甲", description:"敌方攻击阶段结束后，恢复本轮装甲损失的12%，每轮最多恢复最大装甲的3%", restoreRate:0.12, maxArmorRate:0.03 } },
      arbiter: { id:"arbiter", name:"裁决级", type:"supercapital", bodyLevelReq:3, cost:{"supercapital_integrated_hull":18,"supercapital_power_core":16,"supercapital_functional_system":18}, buildTime:600, xp:800, slots:22, dodge:5, hp:{shield:950,armor:950,structure:6500}, archaeologyScanStrength:0, fuelEfficiency:0.67, bonuses:{structureCapacity:0.35,cannonDamage:0.3,hitBonus:30,structureRepair:2,structureEmergencyRepair:1},
        capitalTrait:{ id:"structure_overdrive", name:"强化结构过载", description:"每损失10%结构，火炮最终伤害提高4%，最多8层", perLayer:0.04, maxLayers:8 } },
      heron: { id:"heron", name:"觅迹级", bodyLevelReq:0, cost:{"integrated_hull":2,"power_core":2,"functional_system":2}, buildTime:30, xp:30, slots:6, dodge:22, hp:{shield:260,armor:80,structure:60}, archaeologyScanStrength:10, archaeologyFailureDamageReduction:0, fuelEfficiency:1 },
      tracer: { id:"tracer", name:"追迹级", bodyLevelReq:0, cost:{"destroyer_integrated_hull":3,"destroyer_power_core":3,"destroyer_functional_system":4}, buildTime:45, xp:60, slots:7, dodge:18, hp:{shield:430,armor:150,structure:120}, archaeologyScanStrength:25, archaeologyFailureDamageReduction:0.05, fuelEfficiency:0.95 },
      starmap: { id:"starmap", name:"星图级", bodyLevelReq:1, cost:{"cruiser_integrated_hull":4,"cruiser_power_core":5,"cruiser_functional_system":4}, buildTime:70, xp:100, slots:10, dodge:14, hp:{shield:780,armor:300,structure:220}, archaeologyScanStrength:50, archaeologyFailureDamageReduction:0.10, fuelEfficiency:0.9 },
      farscope: { id:"farscope", name:"远镜级", bodyLevelReq:2, cost:{"battleship_integrated_hull":6,"battleship_power_core":5,"battleship_functional_system":5}, buildTime:100, xp:160, slots:13, dodge:9, hp:{shield:1400,armor:600,structure:400}, archaeologyScanStrength:80, archaeologyFailureDamageReduction:0.15, fuelEfficiency:0.85 },
      illuminator: { id:"illuminator", name:"启明级", type:"archaeology_capital", bodyLevelReq:2, cost:{"capital_integrated_hull":10,"capital_power_core":8,"capital_functional_system":10}, buildTime:320, xp:500, slots:16, dodge:6, hp:{shield:2900,armor:1100,structure:800}, archaeologyScanStrength:120, archaeologyFailureDamageReduction:0.20, fuelEfficiency:0.8 },

      hummingbird: {"id":"hummingbird","name":"蜂鸟级","bodyLevelReq":0,"cost":{"integrated_hull":2,"power_core":2,"functional_system":3},"buildTime":35,"xp":30,"slots":6,"dodge":23,"hp":{"shield":280,"armor":100,"structure":100},"archaeologyScanStrength":0,"fuelEfficiency":1,"linkMbps":15,"wingLimit":2,"bonuses":{"droneDamage":0.25,"droneRepair":0.1,"shieldCapacity":0}},
      hive: {"id":"hive","name":"蜂巢级","bodyLevelReq":0,"cost":{"destroyer_integrated_hull":3,"destroyer_power_core":3,"destroyer_functional_system":6},"buildTime":55,"xp":60,"slots":8,"dodge":16,"hp":{"shield":550,"armor":150,"structure":150},"archaeologyScanStrength":0,"fuelEfficiency":0.95,"linkMbps":30,"wingLimit":2,"bonuses":{"droneDamage":0.4,"droneRepair":0.15,"shieldCapacity":0}},
      weaver: {"id":"weaver","name":"织网者级","bodyLevelReq":1,"cost":{"cruiser_integrated_hull":4,"cruiser_power_core":5,"cruiser_functional_system":7},"buildTime":85,"xp":100,"slots":12,"dodge":10,"hp":{"shield":1200,"armor":250,"structure":250},"archaeologyScanStrength":0,"fuelEfficiency":0.9,"linkMbps":75,"wingLimit":3,"bonuses":{"droneDamage":0.5,"droneRepair":0.2,"shieldCapacity":0.1}},
      minerva: {"id":"minerva","name":"密涅瓦级","bodyLevelReq":2,"cost":{"battleship_integrated_hull":6,"battleship_power_core":6,"battleship_functional_system":8},"buildTime":120,"xp":160,"slots":15,"dodge":6,"hp":{"shield":2400,"armor":500,"structure":500},"archaeologyScanStrength":0,"fuelEfficiency":0.85,"linkMbps":150,"wingLimit":4,"bonuses":{"droneDamage":0.6,"droneRepair":0.25,"shieldCapacity":0.15}},
      // ===== 工业舰（1 代 INDUSTRIAL_SHIPS × 11，忠实移植）=====
      // industrialClass 保留旧科技分组键，普通工业舰按实际船体显示舰级。
      // bonuses 仅搬运引擎真读的键：miningLaserEfficiency（采矿）/ gasLaserEfficiency（采气）/ fleetMiningSpeed（星系采矿光环）。
      // 接轨点：settle.js 采矿产出 ×(1+舰船.miningLaserEfficiency|gasLaserEfficiency) ×(1+星系光环)。
      // ★ 2026-12-04：smeltingSpeed（冶炼提速）已删。本作无船载冶炼（冶炼 = 基地精炼环舱位 + 驻舱成员），
      //   原先 production.js 按「成员名下有工业舰就给全基地加冶炼速度」实现，两艘即撞 50% 封顶，
      //   把外接精炼泵（0.10/0.15）挤成废件。改为 EVE 式采矿光环后该键无消费方，删除避免死字段。
      // ★ 光环数值照 1 代 fleetMiningSpeed：驮星级 0.10 / 云津级 0.17 / 山海级 0.20，唯一出口 starMiningAuraOf。
      miner_frigate: { id:"miner_frigate", name:"拓岩级", bodyLevelReq:0, cost:{"integrated_hull":2,"power_core":2,"functional_system":2}, buildTime:30, xp:30, slots:6, dodge:20, hp:{shield:220,armor:75,structure:75}, archaeologyScanStrength:0, fuelEfficiency:1, bonuses:{miningLaserEfficiency:0.25} },
      gas_frigate: { id:"gas_frigate", name:"捕云级", bodyLevelReq:0, cost:{"integrated_hull":2,"power_core":2,"functional_system":2}, buildTime:30, xp:30, slots:6, dodge:20, hp:{shield:220,armor:75,structure:75}, archaeologyScanStrength:0, fuelEfficiency:1, bonuses:{gasLaserEfficiency:0.25} },
      miner_destroyer: { id:"miner_destroyer", name:"凿岩级", industrialClass:"cruiser", bodyLevelReq:0, cost:{"destroyer_integrated_hull":3,"destroyer_power_core":3,"destroyer_functional_system":4}, buildTime:45, xp:60, slots:7, dodge:16, hp:{shield:300,armor:150,structure:110}, archaeologyScanStrength:0, fuelEfficiency:0.95, bonuses:{miningLaserEfficiency:0.5} },
      gas_destroyer: { id:"gas_destroyer", name:"采集者级", industrialClass:"cruiser", bodyLevelReq:0, cost:{"destroyer_integrated_hull":3,"destroyer_power_core":3,"destroyer_functional_system":4}, buildTime:45, xp:60, slots:7, dodge:16, hp:{shield:300,armor:150,structure:110}, archaeologyScanStrength:0, fuelEfficiency:0.95, bonuses:{gasLaserEfficiency:0.5} },
      miner_cruiser: { id:"miner_cruiser", name:"岩脊级", industrialClass:"battleship", bodyLevelReq:1, cost:{"cruiser_integrated_hull":4,"cruiser_power_core":5,"cruiser_functional_system":4}, buildTime:70, xp:100, slots:9, dodge:12, hp:{shield:450,armor:300,structure:220}, archaeologyScanStrength:0, fuelEfficiency:0.9, bonuses:{miningLaserEfficiency:1.0} },
      gas_cruiser: { id:"gas_cruiser", name:"云舶级", industrialClass:"battleship", bodyLevelReq:1, cost:{"cruiser_integrated_hull":4,"cruiser_power_core":5,"cruiser_functional_system":4}, buildTime:70, xp:100, slots:9, dodge:12, hp:{shield:450,armor:300,structure:220}, archaeologyScanStrength:0, fuelEfficiency:0.9, bonuses:{gasLaserEfficiency:1.0} },
      dolphin: { id:"dolphin", name:"驮星级", industrialClass:"command_cruiser", bodyLevelReq:1, cost:{"cruiser_integrated_hull":4,"cruiser_power_core":4,"cruiser_functional_system":6}, buildTime:80, xp:120, slots:9, dodge:11, hp:{shield:550,armor:350,structure:250}, archaeologyScanStrength:0, fuelEfficiency:0.9, bonuses:{fleetMiningSpeed:0.10} },
      miner_battleship: { id:"miner_battleship", name:"巨像级", industrialClass:"flagship", bodyLevelReq:2, cost:{"battleship_integrated_hull":6,"battleship_power_core":5,"battleship_functional_system":5}, buildTime:100, xp:160, slots:12, dodge:8, hp:{shield:1000,armor:500,structure:350}, archaeologyScanStrength:0, fuelEfficiency:0.85, bonuses:{miningLaserEfficiency:1.4} },
      gas_battleship: { id:"gas_battleship", name:"云海级", industrialClass:"flagship", bodyLevelReq:2, cost:{"battleship_integrated_hull":6,"battleship_power_core":5,"battleship_functional_system":5}, buildTime:100, xp:160, slots:12, dodge:8, hp:{shield:1000,armor:500,structure:350}, archaeologyScanStrength:0, fuelEfficiency:0.85, bonuses:{gasLaserEfficiency:1.4} },
      yunjin: { id:"yunjin", name:"云津级", industrialClass:"command_battleship", bodyLevelReq:2, cost:{"battleship_integrated_hull":7,"battleship_power_core":6,"battleship_functional_system":7}, buildTime:200, xp:280, slots:10, dodge:9, hp:{shield:1650,armor:850,structure:583}, archaeologyScanStrength:0, fuelEfficiency:0.83, bonuses:{fleetMiningSpeed:0.17} },
      orca: { id:"orca", name:"山海级", type:"industrial_capital", industrialClass:"command_flagship", bodyLevelReq:2, cost:{"capital_integrated_hull":10,"capital_power_core":8,"capital_functional_system":10}, buildTime:320, xp:500, slots:13, dodge:8, hp:{shield:2200,armor:1100,structure:750}, archaeologyScanStrength:0, fuelEfficiency:0.80, bonuses:{miningLaserEfficiency:1.8,gasLaserEfficiency:1.8,fleetMiningSpeed:0.20} },
      // ===== 泰坦（④ 泰坦子系统，2026-11-10）：Lv4 深空要塞门禁；cost=3 子总成（3×3×3 总装第三阶）=====
      // 门禁：requiresTech=titan_license（制造线单一生产许可）+ 需成立军团 + 需完成星图主线（buildShip 内校验）。
      // 自带主武器/核心（P5，2026-11-29）：真值在 data/titans.js，由 scanFit 按 1 代期望口径
      // 折算进 dpsByType；换装只改下面两个 id，不改战斗引擎。
      titan: { id:"titan", name:"渊灭级泰坦", type:"titan", bodyLevelReq:4,
        cost:{ titan_hull_assembly:1, titan_weapon_assembly:1, titan_core_assembly:1 },
        buildTime:3600, xp:5000, slots:60, dodge:1,
        hp:{shield:50000,armor:50000,structure:50000},
        archaeologyScanStrength:0, fuelEfficiency:0.5,
        bonuses:{ shieldCapacity:0.5, laserDamage:0.5, missileDamage:0.5, cannonDamage:0.5, hitBonus:50, structureRepair:5, armorRepair:2, structureEmergencyRepair:3 },
        requiresTech:"titan_license", requiresAlliance:true, requiresStarMap:true,
        titanWeapon:"titan_weapon_dawn_spear", titanCore:"titan_core_command_matrix",
        doomsday:{ name:"末日武器·湮灭脉冲", note:"核心打击已由 data/titans.js + scanFit 接线（每 2 轮均摊的期望 DPS）。" } },
    };

  // ================================================================
  // 舰级 1~7（2026-12-02）：删除自创的 classTier 字段，改由建造料键名派生。
  //   7 档舰级与 7 组建造料一一对应，45 艘全量验证零歧义：
  //   护卫 1=integrated_hull / 驱逐 2=destroyer_* / 巡洋 3=cruiser_* / 战列 4=battleship_*
  //   旗舰 5=capital_* / 超级旗舰 6=supercapital_* / 泰坦 7=titan_*_assembly。
  //   与 pirates.js 的 CLASS_CN 同口径（那是敌方 band，本表是玩家舰级）。
  // ================================================================
  const SHIP_CLASS_CN = { 1: "护卫舰", 2: "驱逐舰", 3: "巡洋舰", 4: "战列舰", 5: "旗舰", 6: "超级旗舰", 7: "泰坦" };
  const INDUSTRIAL_CLASS_CN = {
    command_cruiser: "工业指挥巡洋舰", command_battleship: "工业指挥战列舰", command_flagship: "工业指挥旗舰",
  };
  function shipClassOf(shipId) {
    const s = SHIPS[shipId];
    if (!s) return 0;
    const keys = Object.keys(s.cost || {}).join(",");
    if (keys.indexOf("titan_hull_assembly") >= 0 || keys.indexOf("titan_weapon_assembly") >= 0 || keys.indexOf("titan_core_assembly") >= 0) return 7;
    if (keys.indexOf("supercapital_") >= 0) return 6;
    if (keys.indexOf("capital_") >= 0) return 5;
    if (keys.indexOf("battleship_") >= 0) return 4;
    if (keys.indexOf("cruiser_") >= 0) return 3;
    if (keys.indexOf("destroyer_") >= 0) return 2;
    if (keys.indexOf("integrated_hull") >= 0) return 1;
    return 0;
  }
  // ================================================================
  // 舰种 type（照 1 代 ship.type 语义，2026-12-31 装配舰种门禁用）
  //   与舰级 shipClassOf(1~7) 是两套口径：舰级管建造/制造门禁，舰种管装备 shipTypes 白名单。
  //   49 艘逐船显式（考古 5 / 工业 11 / 无人机母舰 4 按对应舰级归普通护卫~战列）；
  //   未登记的舰回退 s.type（兼容后续新增显式 type 的舰）。
  // ================================================================
  const SHIP_TYPE_BY_ID = Object.freeze({
    rookie_corvette: "frigate", rifter: "frigate", kestrel: "frigate", atron: "frigate", hummingbird: "frigate",
    raylight: "destroyer", spearfalcon: "destroyer", swiftblade: "destroyer", gale: "destroyer", bloodthorn: "destroyer", umbra: "destroyer", hive: "destroyer",
    dawnlight: "cruiser", warfalcon: "cruiser", stormblade: "cruiser", thunder: "cruiser", crimson: "cruiser", nether: "cruiser", weaver: "cruiser",
    sunlance: "battleship", fortfalcon: "battleship", thunderblade: "battleship", dawnbreaker: "battleship", crimson_bastion: "battleship", spectre_frame: "battleship", minerva: "battleship",
    firmament: "capital", heavy_bastion: "capital", riftbreaker: "capital",
    starcrown: "supercapital", eternal_fortress: "supercapital", arbiter: "supercapital",
    titan: "titan",
    heron: "archaeology_frigate", tracer: "archaeology_destroyer", starmap: "archaeology_cruiser", farscope: "archaeology_battleship", illuminator: "archaeology_capital",
    miner_frigate: "industrial_frigate", gas_frigate: "industrial_frigate",
    miner_destroyer: "industrial_destroyer", gas_destroyer: "industrial_destroyer",
    miner_cruiser: "industrial_cruiser", gas_cruiser: "industrial_cruiser",
    dolphin: "industrial_support", yunjin: "industrial_support",
    miner_battleship: "industrial_battleship", gas_battleship: "industrial_battleship",
    orca: "industrial_capital",
  });
  function shipTypeOf(shipId) {
    const id = (typeof shipId === "string") ? shipId : (shipId && shipId.id);
    const s = SHIPS[id];
    if (!s) return "";
    return SHIP_TYPE_BY_ID[id] || s.type || "";
  }
  // 舰船制造所需技能等级：沿用旧版舰船工程技能档位 1/15/35/55/80/90，
  // 按造船材料所代表的物理舰级写入每艘船。泰坦与超级旗舰同属最高技能档 Lv90；
  // bodyLevelReq 仍是独立的舰基核心门槛，不作为成员技能等级使用。
  const LINK_MBPS = [0, 5, 10, 20, 50, 75, 100, 150];
  const SHIP_MANUFACTURE_LEVEL_BY_CLASS = { 1: 1, 2: 15, 3: 35, 4: 55, 5: 80, 6: 90, 7: 90 };
  function shipManufactureLevelOf(shipId) {
    const ship = SHIPS[shipId];
    if (!ship) return 1;
    const explicit = Number(ship.manufactureLevelReq);
    if (Number.isFinite(explicit) && explicit >= 1) return Math.floor(explicit);
    return SHIP_MANUFACTURE_LEVEL_BY_CLASS[shipClassOf(shipId)] || 1;
  }
  // 所有舰船数据都显式带有需求字段；舰级推导只提供旧版数据的默认值，单舰可覆盖。
  for (const shipId of Object.keys(SHIPS)) {
    SHIPS[shipId].linkMbps ??= LINK_MBPS[shipClassOf(shipId)];
    SHIPS[shipId].manufactureLevelReq = shipManufactureLevelOf(shipId);
  }
  function shipClassName(shipId) {
    const ship = SHIPS[shipId];
    const hull = SHIP_CLASS_CN[shipClassOf(shipId)] || "舰船";
    if (!ship || !ship.industrialClass) return hull;
    return INDUSTRIAL_CLASS_CN[ship.industrialClass] || "工业" + hull;
  }

  // 舰船装配槽位布局（2026-10-31 舰船装配系统）：把原有扁平 slots 拆成 high/mid/low/rig 四槽，总数与 slots 对齐。
  // 深空星疆成员以单舰执行全部活动，故每艘舰都给到考古/战斗/工业可共用的槽位；装配加成由 Engine.Archaeology / Combat / Production 读取。
    const SLOT_LAYOUT = {
      minerva: {"high":2,"mid":6,"low":4,"rig":3},
      weaver: {"high":2,"mid":5,"low":3,"rig":2},
      hive: {"high":1,"mid":3,"low":3,"rig":1},
      hummingbird: {"high":1,"mid":2,"low":2,"rig":1},
      rookie_corvette: { high:2, mid:1, low:1, rig:0 },
      rifter: { high:2, mid:2, low:1, rig:1 },
      kestrel: { high:2, mid:1, low:2, rig:1 },
      atron: { high:2, mid:1, low:2, rig:1 },
      raylight: { high:3, mid:3, low:1, rig:1 },
      spearfalcon: { high:3, mid:1, low:3, rig:1 },
      swiftblade: { high:3, mid:1, low:3, rig:1 },
      gale: { high:3, mid:3, low:1, rig:1 },
      bloodthorn: { high:3, mid:1, low:3, rig:1 },
      umbra: { high:3, mid:1, low:3, rig:1 },
      dawnlight: { high:4, mid:4, low:2, rig:2 },
      warfalcon: { high:4, mid:2, low:4, rig:2 },
      stormblade: { high:4, mid:2, low:4, rig:2 },
      thunder: { high:4, mid:4, low:2, rig:2 },
      crimson: { high:4, mid:2, low:4, rig:2 },
      nether: { high:4, mid:2, low:4, rig:2 },
      sunlance: { high:5, mid:5, low:2, rig:3 },
      fortfalcon: { high:5, mid:2, low:5, rig:3 },
      thunderblade: { high:5, mid:2, low:5, rig:3 },
      dawnbreaker: { high:5, mid:5, low:2, rig:3 },
      crimson_bastion: { high:5, mid:2, low:5, rig:3 },
      spectre_frame: { high:5, mid:2, low:5, rig:3 },
      firmament: { high:6, mid:6, low:2, rig:4 },
      heavy_bastion: { high:6, mid:2, low:6, rig:4 },
      riftbreaker: { high:6, mid:2, low:6, rig:4 },
      starcrown: { high:7, mid:7, low:3, rig:5 },
      eternal_fortress: { high:7, mid:3, low:7, rig:5 },
      arbiter: { high:7, mid:3, low:7, rig:5 },
      heron: { high:2, mid:2, low:1, rig:1 },
      tracer: { high:3, mid:2, low:1, rig:1 },
      starmap: { high:3, mid:3, low:2, rig:2 },
      farscope: { high:4, mid:4, low:2, rig:3 },
      illuminator: { high:4, mid:5, low:3, rig:4 },
      miner_frigate: { high:2, mid:2, low:1, rig:1 },
      gas_frigate: { high:2, mid:2, low:1, rig:1 },
      miner_destroyer: { high:3, mid:1, low:2, rig:1 },
      gas_destroyer: { high:3, mid:1, low:2, rig:1 },
      miner_cruiser: { high:3, mid:2, low:2, rig:2 },
      gas_cruiser: { high:3, mid:2, low:2, rig:2 },
      dolphin: { high:2, mid:3, low:2, rig:2 },
      miner_battleship: { high:4, mid:3, low:2, rig:3 },
      gas_battleship: { high:4, mid:3, low:2, rig:3 },
      yunjin: { high:3, mid:3, low:2, rig:2 },
      orca: { high:4, mid:4, low:2, rig:3 },
      titan: { high:20, mid:20, low:10, rig:10 },
    };
  function slotLayout(shipId, state) {
    const base = SLOT_LAYOUT[shipId] || { high: 1, mid: 1, low: 0, rig: 0 };
    const layout = { high: base.high, mid: base.mid, low: base.low, rig: base.rig };
    if (shipId === "titan" && state && typeof window !== "undefined" && window.NSK && window.NSK.Engine) {
      const Tech = window.NSK.Engine.Tech;
      if (Tech && Tech.titanSlotBonus) {
        for (const slot of ["high", "mid", "low", "rig"]) layout[slot] += Tech.titanSlotBonus(state, slot);
      }
    }
    return layout;
  }
  // 槽位总数（= 原 slots）
  function totalSlots(shipId, state) {
    const l = slotLayout(shipId, state);
    return l.high + l.mid + l.low + l.rig;
  }

  // 单个能源舱的发电输出（供能）。与 BODY_LEVELS[i].energy（本体外壳电网基础容量）共同构成总预算。
  const ENERGY_OUTPUT = 100;

  // 舰基母舰蓝图：每艘船的舱位拓扑各异；核心独立于船体，模块可在同类舱位间拆装。
  // energy 字段 = 该模块运行时电力占用（⚡ 能源舱自身为 0，其发电见 ENERGY_OUTPUT）。
  // 占用数值为 MVP 提议值（周四标定，E 项），后续可按平衡微调。
  // 格子是空容器（cellId = "x,y"），模块是实例（可同类多个），玩家在船型可用格内自由摆放。
  // 核心恒占 [3,3]，不可移动。可用格 = 该船旧 layout 九坐标（保证旧档零越界）
  //   + 按 shape 追加的空格（保留 8 船形状差异、给重排腾挪余地），每船 14–17 格。
  // 特化格（specialCell）：每船 1 格，放任意舱段都吃该船 speedMult（开罗式「风水宝地」）。
  // 行列坐标 0..6，沿用旧档的 3,3 核心锚点。- 空白，o 普通，X 核心。
  const GRID_SPECIAL = {
    I:["工业","#f69b4d","精炼、制造、装备、增强剂舱对应生产速度 +20%"],
    E:["能源","#ffd964","能源舱发电量 +30%"],
    R:["科研","#c099ff","科研舱研究及发明速度 +20%"],
    M:["军事","#f47279","指挥官战斗加成效果 +25%"],
    L:["后勤","#66baff","舰队泊位维修速度或演训舱经验 +25%"],
    S:["节能","#62d5af","本格舱段耗电量 -40%"]
  };
  const _cellCache = {};
  function hullCells(hullOrId) {
    const hull = typeof hullOrId === "string" ? baseHullById(hullOrId) : hullOrId;
    if (!hull) return [];
    if (_cellCache[hull.id]) return _cellCache[hull.id];
    const cells = [];
    hull.grid.forEach((row,y)=>[...row].forEach((ch,x)=>{
      if (ch === "-") return;
      const c = {id:x+","+y,x,y,core:ch==="X",type:ch==="X"?"core":null};
      const sp = GRID_SPECIAL[ch];
      if (sp) c.special = {id:ch,name:ch==="S"?"节能位":sp[0]+"增幅位",color:sp[1],effect:sp[2]};
      c.nativeType = Object.keys(hull.layout).find(k=>hull.layout[k].join(",")===c.id);
      cells.push(c);
    }));
    return _cellCache[hull.id] = cells;
  }
  function hullCellAt(hullOrId, x, y) {
    return hullCells(hullOrId).find(c => c.x === x && c.y === y) || null;
  }
  function hullSpecialCell(hullOrId) {
    return hullCells(hullOrId).find(c => c.special) || null;
  }

  // 数量不封顶，保留旧接口供外部工具查询。
  const MODULE_INSTANCE_CAP = Infinity;
  // 2026-12-08：基础舱段材料照搬 1 代空间站建筑 Lv1 共享成本表
  //   （station.js:427-438 「三钛250 / 类银94 / 镓125 / 稳定富勒烯150 / 同位素38」）。
  //   · 镓 125 → 40（本次标定：高安原 125 需挂 3–4h，40 约 1.1h）。
  //   · 1 代中文键 → 本作键按 cargo-bridge.js ID_MAP 唯一出口：
  //     三钛合金→fe_alloy、类银超金属→ni_alloy、镓→ga_moon、
  //     稳定富勒烯→stable_fullerene、同位素→planet_ice。
  //   ⚠️ 只换材料；星币仍走本作自建四档（resources.js:37-38 自建价不走 ISK÷46），
  //      建造时间见下方 MODULE_BUILD_TIME（2026-12-12 已改为 5/8/12/15 分钟）。
  // 2026-12-15：矿物金属 ×2（用户口径「矿物材料要求翻个倍」）——只翻 5 项矿物金属，
  //   稀有气体 / 燃料不动。原值 250/94/40/150/38 → 500/188/80/300/76。
  const STATION_LV1_MODULE_MATERIALS = Object.freeze({
    fe_alloy: 500, ni_alloy: 188, ga_moon: 80, stable_fullerene: 300, planet_ice: 76,
  });
  // 资源建造造价（按模块耗电分档），锚定本体升级曲线，一个舱段显著便宜于升一次本体。
  // 2026-12-08：energy 标定为 300 标准钛材 + 300 稀有气体 + 2000 燃料（星币档位不动）；
  // 2026-12-15：矿物金属 ×2 → 能源舱钛材 300→600（稀有气体/燃料不动）；
  //   指挥塔钛材 20→500（用户指定「虽然没有用但是弄上」）；
  //   科研舱 struct 20 → mx_alloy 20（struct 是未注册幽灵键，见下方说明）。
  const MODULE_BUILD_COST = {
    energy:      { credits: 4000,  fe_alloy: 600, planet_gas: 300, fuel: 2000 },
    dock:        Object.assign({ credits: 4000 }, STATION_LV1_MODULE_MATERIALS),
    command:     { credits: 4000,  fe_alloy: 500 },
    habitat:     Object.assign({ credits: 4000 }, STATION_LV1_MODULE_MATERIALS),
    equip:       Object.assign({ credits: 8000 }, STATION_LV1_MODULE_MATERIALS),
    smelt:       Object.assign({ credits: 8000 }, STATION_LV1_MODULE_MATERIALS),
    booster:     Object.assign({ credits: 12000 }, STATION_LV1_MODULE_MATERIALS),
    manufacture: Object.assign({ credits: 12000 }, STATION_LV1_MODULE_MATERIALS),
    invent:      { credits: 16000, ni_alloy: 180, mx_alloy: 20 },
  };

  // ============================================================
  // 2 级舱段（2026-12-12 立项；★ 2026-12-15 用户最终口径：**全部是真蓝图 + 船坞两段式制造**）
  //
  // 演变：
  //   ① 12-12 原「势力进化」是挂在已装实例上的三级改造（研究点 + 蓝图 + 声望门槛 + 回退）。
  //   ② 12-14 改成「可制造件」（材料 6 项 + 1800s + 星币 ×5），曾改为商店购买即得成品。
  //   ③ 12-15 用户明确「卖的应该都是蓝图」⇒ 28 型统一：势力商店买断蓝图 → 总装船坞制造；
  //      19 势力型造价 = 按 baseType 差异化的边境料配方（总量≈1 级×3），9 张拓殖议会 II 型 = 同配方 ×0.7。
  //
  // 效果值仍取原设计第 1 档（不因为叫「2 级」就翻倍）：研习 +15% / 速炼 ×0.95 / 富矿 +8%。
  //
  // ★ 实例结构 { id, type:<1 级类型>, tier:2, branch:"study"|"speed"|"yield" }
  //   type **刻意保持 1 级类型不变**：全引擎大量判定是「m.type === "smelt"」
  //   （Base.installedTypeCount / queueCap / 驻舱者找工位 / energyUsed / 特化格 / 组合成套）。
  //   若把 type 改成 "smelt2_study"，装上一座 2 级精炼环会同时导致：精炼队列掉一个槽位、
  //   精炼工位变成「无人驻舱 ×1.4」、电网负载漏算、成套组合断掉。故 2 级只加 tier/branch。
  //   配方键（制造页选中 / 成本查表 / 上限计数）由 moduleKeyOf() 合成，不写进实例。
  //
  // ★ 12-15 起建造成本恢复：1800s + 星币 ×1 级 5 倍 + 按 baseType 差异化的边境料配方（总量≈1 级 ×3）
  //   （TIER2_MATERIAL_BY_TYPE / MODULE_TIER2_COST / TIER2_BUILD_SEC），II 型走同配方 ×0.7。
  //   商店售价（1,500 功勋 + 500,000 星币 / II 型 700 + 10k）只买蓝图，不再代替建造成本。
  const TIER2_BODY_LEVEL_REQ = 1;        // 本体升到「星堡」才能买（1 代「建筑等级 ≤ 本体等级」同层）
  const TIER2_CAP_PER_KEY = MODULE_INSTANCE_CAP;
  // 显示名 / 效果文案沿用原进化面板措辞，让老玩家一眼认出这是同一个东西。
  const MODULE_TIER2 = {
    smelt2_study:       { type:"smelt",       branch:"study", name:"研习精炼环",     effect:"精炼技能经验 +15%",     desc:"精炼环的 2 级版本，驻舱者精炼经验 +15%。" },
    smelt2_speed:       { type:"smelt",       branch:"speed", name:"速炼环",         effect:"精炼耗时 ×0.95",        desc:"精炼环的 2 级版本，精炼耗时 ×0.95（与特化格同层，最终夹在 0.65~1）。" },
    smelt2_yield:       { type:"smelt",       branch:"yield", name:"富矿精炼环",     effect:"矿材产出 +8%",          desc:"精炼环的 2 级版本，所有精炼配方的矿材产出 +8%。" },
    manufacture2_study: { type:"manufacture", branch:"study", name:"研习总装船坞",   effect:"制造技能经验 +15%",     desc:"总装船坞的 2 级版本，驻舱者制造经验 +15%。" },
    invent2_study:      { type:"invent",      branch:"study", name:"研习科研舱",     effect:"科研技能经验 +15%",     desc:"科研舱的 2 级版本，驻舱者科研经验 +15%。" },
    equip2_study:       { type:"equip",       branch:"study", name:"研习制造车间",   effect:"装备制造技能经验 +15%", desc:"制造车间的 2 级版本，驻舱者制造经验 +15%。" },
    booster2_study:     { type:"booster",     branch:"study", name:"研习反应实验室", effect:"增强剂技能经验 +15%",   desc:"反应实验室的 2 级版本，驻舱者科研经验 +15%。" },
    habitat2_study:     { type:"habitat",     branch:"study", name:"研习演训舱",     effect:"演训技能经验 +15%",     desc:"演训舱的 2 级版本，演训涨经验 +15%。" },
    // —— 2026-12-14 v6 扩充（用户确认，省料制造车间已删）——
    smelt2_double:       { type:"smelt",       branch:"double", name:"循环精炼环",     effect:"精炼双倍产出几率 +8%",   desc:"精炼环的 2 级版本，精炼双倍产出几率 +8%（与增强剂/植入体同池相加）。" },
    manufacture2_speed:  { type:"manufacture", branch:"speed",  name:"迅捷总装船坞",   effect:"制造耗时 ×0.95（含舰船强化）", desc:"总装船坞的 2 级版本，制造与舰船强化耗时 ×0.95。" },
    manufacture2_lucky:  { type:"manufacture", branch:"lucky",  name:"鸿运总装船坞",   effect:"组件 3% 概率 ×2 · 强化 3% 概率 +2", desc:"总装船坞的 2 级版本：制造舰船组件时 3% 概率产出翻倍；舰船强化成功时 3% 概率额外升 1 级（+1→+2）。" },
    equip2_speed:        { type:"equip",       branch:"speed",  name:"迅捷制造车间",   effect:"装备制造耗时 ×0.95",     desc:"制造车间的 2 级版本，装备队列耗时 ×0.95。" },
    booster2_speed:      { type:"booster",     branch:"speed",  name:"迅捷反应实验室", effect:"增强剂耗时 ×0.95",       desc:"反应实验室的 2 级版本，增强剂队列耗时 ×0.95。" },
    booster2_yield:      { type:"booster",     branch:"yield",  name:"丰产反应实验室", effect:"增强剂瓶数 +8%",         desc:"反应实验室的 2 级版本，增强剂瓶数产出 +8%。" },
    invent2_speed:       { type:"invent",      branch:"speed",  name:"迅捷科研舱",     effect:"科技与发明耗时 ×0.95",   desc:"科研舱的 2 级版本，科技研究与发明循环耗时 ×0.95。" },
    energy2_fusion:      { type:"energy",      branch:"fusion", name:"聚变能源舱",     effect:"发电输出 +150",          desc:"能源舱的 2 级版本，发电输出 150（1 级为 100）。", energyOut: 150 },
    dock2_repair:        { type:"dock",        branch:"repair", name:"快修泊位",       effect:"舰船修复耗时 ×0.85",     desc:"舰队泊位的 2 级版本，舰船修复耗时 ×0.85。" },
    dock2_logistics:     { type:"dock",        branch:"logistics", name:"物流泊位",    effect:"物流补偿上限 40% → 50%", desc:"舰队泊位的 2 级版本，星际物流岗补偿软顶 40% → 50%。" },
    command2_fire:       { type:"command",     branch:"fire",   name:"指挥塔海军型",   effect:"武器伤害 +10%",          desc:"指挥塔的 2 级版本，全队武器伤害 +10%。" },
  };
  // ============================================================
  // 2 级通用效果（2026-12-14 用户决策：**全部 2 级舱段都带**）
  //   · 生产 5 类：对应产线排队位 +2（不叠加）、耗时 ÷1.2（不叠加）
  //   · habitat：演训经验 +20%；energy：发电输出 ×1.2
  //   · dock：泊位双岗经验 ×1.2；command：全队战斗经验 ×1.2
  //   判定按 baseType（产线）聚合，见 Engine.ModuleEvolution.hasTier2Base。
  // ============================================================
  const TIER2_GENERIC = Object.freeze({
    smelt:       Object.freeze({ queue: 2, speedDiv: 1.2, text: "排队位 +2 · 耗时 ÷1.2" }),
    manufacture: Object.freeze({ queue: 2, speedDiv: 1.2, text: "排队位 +2 · 耗时 ÷1.2" }),
    equip:       Object.freeze({ queue: 2, speedDiv: 1.2, text: "排队位 +2 · 耗时 ÷1.2" }),
    booster:     Object.freeze({ queue: 2, speedDiv: 1.2, text: "排队位 +2 · 耗时 ÷1.2" }),
    invent:      Object.freeze({ queue: 2, speedDiv: 1.2, text: "排队位 +2 · 耗时 ÷1.2" }),
    habitat:     Object.freeze({ queue: 0, speedDiv: 1, text: "演训经验 +20%" }),
    energy:      Object.freeze({ queue: 0, speedDiv: 1, text: "发电输出 ×1.2" }),
    dock:        Object.freeze({ queue: 0, speedDiv: 1, text: "泊位双岗经验 ×1.2" }),
    command:     Object.freeze({ queue: 0, speedDiv: 1, text: "全队战斗经验 ×1.2" }),
  });
  function tier2GenericTextOf(type) {
    const g = TIER2_GENERIC[type];
    return "通用：" + (g ? g.text : "");
  }
  // 给全部 2 级舱段的 effect 拼上通用效果后缀（II 型在下方建表时直接只写通用效果，不重复拼）
  for (const k in MODULE_TIER2) {
    const t = MODULE_TIER2[k];
    if (!t || t.ii) continue;
    t.effect = t.effect + " · " + tier2GenericTextOf(t.type);
  }
  // ============================================================
  // 拓殖议会「II 型」整套（2026-12-14 用户决策）：1 级 9 类各一张
  //   · 无专属效果，**只有**上面的 2 级通用效果
  //   · 蓝图 700 功勋 + 10,000 星币（友善 600 + 星堡），键 `module:<配方键>` 写 ownedBlueprints
  //   · 买断后回总装船坞制造（全游戏唯一「两段式」的 2 级舱段）：
  //     造价 = 同类型 2 级配方 ×0.7（星币 = 1 级 ×5 ×0.7；材料 = TIER2_MATERIAL_BY_TYPE[类型] ×0.7 四舍五入；1260s）
  // ============================================================
  const TIER2_II_BUILD_SEC = 1260;
  const TIER2_II_PRICE_LP = 700;
  const TIER2_II_PRICE_CREDITS = 10000;
  const TIER2_II_REL_MIN = 600;
  const TIER2_BP_PREFIX = "module:";          // 全部 28 型 2 级蓝图共用（19 势力型 + 9 II 型）
  // ============================================================
  // 2 级建造材料（2026-12-15 用户口径 D 项）：只用「边境（band2）」可产出的料，
  //   各类舱段用料总量 ≈ 对应 1 级总用料的 3 倍，且 9 类舱段配方两两不同（不再共用一套）。
  //   边境可产清单（starmap.js RES_RANGE band2 / BAND_YIELD 1.25）：
  //     · 矿材：fe_alloy（铁硅原矿 0.7–1.7）、ni_alloy（赤镍矿 0.7–1.7）、
  //             bo_alloy（蓝硼晶 0.4–1.0）、mx_alloy（同位晶簇 0.4–1.0）
  //     · 气体：stable_fullerene / hy_gas（0.4–1.0）、he_gas（0.7–1.7）
  //     · 行星（stage1）：planet_lava 重金属 / planet_gas 稀有气体 / planet_ice 同位素
  //     · 月矿：ga_moon / pt_moon / hf_moon（band2 月矿丰度 ×1.25）
  //     · 例外：energy 保留 1 级就有的 fuel（制造品，来源稳定富勒烯），按 1 级 ×3。
  //   ⚠️ 旧统一表里的 planet_plasma 是 stage2（低安起）行星产物，已从 2 级配方移出。
  //   ⚠️ 同 baseType 的不同分支共用同一套（同一种舱段的 2 级版）；II 型 = 对应类型 ×0.7。
  //   总量核对：smelt/manufacture/equip/booster/dock/habitat 各 3,432（= 1 级 1,144 ×3.00）、
  //             energy 8,880（2,900 ×3.06）、command 1,650（500 ×3.30）、invent 680（200 ×3.40）。
  const TIER2_MATERIAL_BY_TYPE = Object.freeze({
    smelt:       Object.freeze({ fe_alloy: 1500, bo_alloy: 564, ga_moon: 240, stable_fullerene: 900, planet_lava: 228 }),
    manufacture: Object.freeze({ fe_alloy: 1500, mx_alloy: 564, pt_moon: 240, stable_fullerene: 900, planet_ice: 228 }),
    equip:       Object.freeze({ fe_alloy: 1500, ni_alloy: 564, mx_alloy: 240, he_gas: 900, planet_gas: 228 }),
    booster:     Object.freeze({ fe_alloy: 1500, he_gas: 564, hy_gas: 240, stable_fullerene: 900, planet_gas: 228 }),
    dock:        Object.freeze({ fe_alloy: 1500, ni_alloy: 564, pt_moon: 240, planet_ice: 228, stable_fullerene: 900 }),
    habitat:     Object.freeze({ fe_alloy: 1500, ni_alloy: 564, ga_moon: 240, planet_ice: 228, planet_lava: 900 }),
    energy:      Object.freeze({ fe_alloy: 1800, planet_gas: 900, fuel: 6000, hy_gas: 180 }),
    command:     Object.freeze({ fe_alloy: 1500, mx_alloy: 120, hf_moon: 30 }),
    invent:      Object.freeze({ ni_alloy: 540, mx_alloy: 60, he_gas: 60, hf_moon: 20 }),
  });
  function tier2MaterialsOf(type, mult) {
    const src = TIER2_MATERIAL_BY_TYPE[type] || {};
    const out = {};
    const m = (mult == null ? 1 : mult);
    for (const k in src) out[k] = Math.round(src[k] * m);
    return out;
  }
  const TIER2_II_NAMES = {
    smelt: "精炼环 II", manufacture: "总装船坞 II", equip: "制造车间 II", booster: "反应实验室 II",
    invent: "科研舱 II", habitat: "演训舱 II", energy: "能源舱 II", dock: "舰队泊位 II", command: "指挥塔 II",
  };
  const MODULE_TIER2_II_DEFS = {};
  for (const t in TIER2_II_NAMES) {
    const rk = t + "2_ii";
    const base = MODULE_BUILD_COST[t] || { credits: 4000 };
    MODULE_TIER2[rk] = {
      type: t, branch: "ii", ii: true,
      name: TIER2_II_NAMES[t],
      effect: tier2GenericTextOf(t),
      desc: TIER2_II_NAMES[t] + "（拓殖议会蓝图）：无专属效果，只有 2 级通用效果——" + (TIER2_GENERIC[t] ? TIER2_GENERIC[t].text : "") + "。需在总装船坞制造。",
    };
    MODULE_TIER2_II_DEFS[rk] = {
      recipeKey: rk, factionId: "settlers",
      price: TIER2_II_PRICE_LP, currency: "lp", relMin: TIER2_II_REL_MIN,
      bodyLevelReq: TIER2_BODY_LEVEL_REQ, credits: TIER2_II_PRICE_CREDITS, cap: 1,
      buildSec: TIER2_II_BUILD_SEC,
      buildCost: Object.assign({ credits: Math.round(base.credits * 5 * 0.7) }, tier2MaterialsOf(t, 0.7)),
    };
  }
  // 2026-12-15 用户改口径：28 型 2 级**全部是蓝图**（买断写 ownedBlueprints → 回总装船坞制造）。
  //   · 19 势力型：1,500 功勋 + 500,000 星币，造价 = 1 级星币 ×5 + 按类型差异化边境料（1800s）
  //   · 9 张 II 型：700 功勋 + 10,000 星币，造价 = 同类型配方 ×0.7（1260s）
  const TIER2_CREDITS_MULT = 5;
  const TIER2_BUILD_SEC = 1800;
  const MODULE_TIER2_COST = {};
  for (const k in MODULE_TIER2) {
    const d = MODULE_TIER2[k];
    if (!d || d.ii) continue;
    const t1 = MODULE_BUILD_COST[d.type] || { credits: 8000 };
    MODULE_TIER2_COST[k] = Object.assign({ credits: t1.credits * TIER2_CREDITS_MULT }, tier2MaterialsOf(d.type, 1));
  }

  function tier2IIDef(recipeKey) { return MODULE_TIER2_II_DEFS[recipeKey] || null; }
  function tier2BlueprintKey(recipeKey) { return recipeKey ? (TIER2_BP_PREFIX + recipeKey) : null; }
  function tier2IIBlueprintKey(recipeKey) { return tier2BlueprintKey(recipeKey); } // 兼容旧调用点
  // 唯一真源：19 势力型在 MODULE_TIER2_SHOP_DEFS，9 II 型在 MODULE_TIER2_II_DEFS
  function tier2BlueprintDef(recipeKey) {
    return (MODULE_TIER2_SHOP_DEFS && MODULE_TIER2_SHOP_DEFS[recipeKey])
      || MODULE_TIER2_II_DEFS[recipeKey] || null;
  }
  // 是否已买断该型 2 级蓝图（唯一判据；购买门禁 / 船坞入队 / 制造页三处同源）
  function hasTier2Blueprint(state, recipeKey) {
    const k = tier2BlueprintKey(recipeKey);
    return !!(k && state && Array.isArray(state.ownedBlueprints) && state.ownedBlueprints.indexOf(k) >= 0);
  }
  function hasTier2IIBlueprint(state, recipeKey) { return hasTier2Blueprint(state, recipeKey); } // 兼容旧调用点
  // ============================================================
  // 2 级舱段商品（19 型势力蓝图；2026-12-15 用户最终口径：「卖的应该都是蓝图」）
  //
  // 设计口径（用户原话：「研习系列全部给深空研究院，2 级舱全部要求友善门禁，
  // 价格按照 1500lp 500k 星币」+ 追问确认「双币同时扣」；12-15 确认**全部走真蓝图两段式**）：
  //   · 归属：6 型研习（study）全归「深空研究院」；其余按 v6 归属表各归 1 家势力。
  //   · 门槛：全部「友善」（Reputation.THRESHOLD.friendly = 600）+ 舰基「星堡」。
  //   · 价格：1,500 功勋 + 500,000 星币**同时扣**（星币这一半走商店条目 reqMat 通道）。
  //   · 产出：**蓝图**。买断写 `ownedBlueprints`（键 `module:<配方键>`），
  //     再回「总装船坞 → 舱段」按造价表制造（1,800s、星币 1 级 ×5、材料按类型走边境料配方）。
  //
  // ⚠️ 归属判据 = 蓝图键（`Ships.hasTier2Blueprint`），不再是 owned 里的实例；
  //    建造成本/时长真值在 MODULE_TIER2_COST / TIER2_BUILD_SEC（II 型走 ×0.7 的 MODULE_TIER2_II_DEFS）。
  // ============================================================
  const TIER2_SHOP_PRICE_LP = 1500;
  const TIER2_SHOP_PRICE_CREDITS = 500000;
  const TIER2_SHOP_REL_MIN = 600;                 // 友善（Reputation.THRESHOLD.friendly）
  const MODULE_TIER2_SHOP_DEFS = {
    // —— 深空研究院：研习 6 型 ——
    smelt2_study:       { recipeKey:"smelt2_study",       factionId:"abyssal_inst" },
    manufacture2_study: { recipeKey:"manufacture2_study", factionId:"abyssal_inst" },
    invent2_study:      { recipeKey:"invent2_study",      factionId:"abyssal_inst" },
    equip2_study:       { recipeKey:"equip2_study",       factionId:"abyssal_inst" },
    booster2_study:     { recipeKey:"booster2_study",     factionId:"abyssal_inst" },
    habitat2_study:     { recipeKey:"habitat2_study",     factionId:"abyssal_inst" },
    // —— 非研习 2 型 ——
    smelt2_speed:       { recipeKey:"smelt2_speed",       factionId:"salvage_union" },
    smelt2_yield:       { recipeKey:"smelt2_yield",       factionId:"mining_guild" },
    // —— 2026-12-14 v6 扩充 11 型（省料制造车间已按用户指令删除）——
    smelt2_double:      { recipeKey:"smelt2_double",      factionId:"lone_star" },
    manufacture2_speed: { recipeKey:"manufacture2_speed", factionId:"federation" },
    manufacture2_lucky: { recipeKey:"manufacture2_lucky", factionId:"angel" },
    equip2_speed:       { recipeKey:"equip2_speed",       factionId:"blood" },
    booster2_speed:     { recipeKey:"booster2_speed",     factionId:"federation" },
    booster2_yield:     { recipeKey:"booster2_yield",     factionId:"lone_star" },
    invent2_speed:      { recipeKey:"invent2_speed",      factionId:"abyssal_inst" },
    energy2_fusion:     { recipeKey:"energy2_fusion",     factionId:"settlers" },
    dock2_repair:       { recipeKey:"dock2_repair",       factionId:"bounty_league" },
    dock2_logistics:    { recipeKey:"dock2_logistics",    factionId:"lone_star" },
    command2_fire:      { recipeKey:"command2_fire",      factionId:"fed_navy" },
  };
  for (const rk in MODULE_TIER2_SHOP_DEFS) {
    const d = MODULE_TIER2_SHOP_DEFS[rk];
    d.price = TIER2_SHOP_PRICE_LP;
    d.currency = "lp";
    d.relMin = TIER2_SHOP_REL_MIN;
    d.bodyLevelReq = TIER2_BODY_LEVEL_REQ;
    d.credits = TIER2_SHOP_PRICE_CREDITS;
    d.cap = 1; // Blueprint purchase only
  }
  function tier2ShopDef(recipeKey) { return MODULE_TIER2_SHOP_DEFS[recipeKey] || null; }
  // 已拥有的该型 2 级舱段座数（唯一计数口径：商店门禁 / 上限 / 装配前预览必须同走这里）
  function tier2OwnedCount(state, recipeKey) {
    const list = (state && state.base && state.base.modules && state.base.modules.owned) || [];
    return list.filter(m => moduleKeyOf(m) === recipeKey).length;
  }

  // 配方键判定：tier1 的键就是类型名（"smelt"），tier2 的键是 "<type>2_<branch>"（"smelt2_study"）。
  function isTier2Key(key) { return !!MODULE_TIER2[key]; }
  function tier2KeysOf(type) { return Object.keys(MODULE_TIER2).filter(k => MODULE_TIER2[k].type === type); }
  // 实例 → 配方键。2 级实例存的是 type+branch（不存键），此处合成，保证与查表同一口径。
  function moduleKeyOf(inst) {
    if (!inst) return null;
    return inst.tier === 2 ? (inst.type + "2_" + inst.branch) : inst.type;
  }
  // 统一规格：1 级读 BASE_MODULES，2 级由 BASE_MODULES 的 icon/color/energy 叠加 MODULE_TIER2 的名称。
  const TIER2_LOAD = { energy:0, smelt:30, manufacture:45, equip:25, invent:60, dock:15, command:15, habitat:15, booster:40 };
  function moduleSpec(key) {
    if (!key) return null;
    if (BASE_MODULES[key]) {
      const d = BASE_MODULES[key];
      return { key: key, type: key, tier: 1, branch: null, name: d.name, icon: d.icon, color: d.color, desc: d.desc, energy: d.energy, effect: "",
        energyOut: (d.energyOut != null ? d.energyOut : (key === "energy" ? ENERGY_OUTPUT : 0)) };
    }
    const t2 = MODULE_TIER2[key];
    if (!t2) return null;
    const b = BASE_MODULES[t2.type] || {};
    return {
      key: key, type: t2.type, tier: 2, branch: t2.branch,
      name: t2.name, icon: b.icon || "▣", color: b.color || "", desc: t2.desc,
      energy: TIER2_LOAD[t2.type] ?? b.energy ?? 0, effect: t2.effect,
      energyOut: (t2.energyOut != null ? t2.energyOut
        : (t2.type === "energy" ? ((b.energyOut != null) ? b.energyOut : ENERGY_OUTPUT) : 0)),
    };
  }
  // 单座舱段的发电输出（1 级能源舱 = ENERGY_OUTPUT，聚变能源舱 = 150；其余 0）。
  // 供 Base.energyBudget / 装机预算 / 焦点卡文案统一读取，禁各自查常量。
  function energyOutputOf(x) {
    if (!x) return 0;
    if (typeof x === "string") { const d = moduleSpec(x); return (d && d.energyOut) || 0; }
    if (x.id) { const d = moduleSpecOf(x); return (d && d.energyOut) || 0; }
    return Number(x.energyOut) || 0;
  }
  function moduleSpecOf(inst) { return moduleSpec(moduleKeyOf(inst)); }
  function moduleInstanceCapOf() { return MODULE_INSTANCE_CAP; }
  const BUILD_TIER_LABEL = { 4000: "轻型", 8000: "中型", 12000: "重型", 16000: "特种" };
  // 舱段建造耗时（2026-11-25：从即时建造改为走总装船坞队列，与造船同管线）。
  // ★ 2026-12-12 整体拉长（用户决策）：按造价四档 5 / 8 / 12 / 15 分钟。
  //   锚点：1 代空间站附属建筑 Lv1 施工 = 15min（stations/station.js:429 durationMs 900000），
  //   让「最贵的特种舱段 = 1 代最便宜建筑的等待时长」作为上限；轻型取 1/3，保留轻/中/重/特梯度。
  //   ⚠️ 旧值 45/60/75/90 秒作废：当时为对齐「造舱段快于造舰 30~120s」的直觉，但舱段是永久产能、
  //   造一次用一辈子，理应比消耗品性质的舰船更耗时；改成顺序队列（production.js processModuleQueue）
  //   后，多座舱段串行累计才是真实等待时长。
  //   实际入队时长仍会乘 queueDurationMultiplier（电网/增强剂/精通/科技/特化格），与 1 代
  //   「研究 build 组 ÷ getResearchMultiplier」等价。
  const MODULE_BUILD_TIME = { 4000: 300, 8000: 480, 12000: 720, 16000: 900 };
  const MODULE_BUILD_TIME_FALLBACK = 300;   // 未登记造价档 → 按最轻档，避免出现 0 秒白嫖
  // 成本 / 耗时 / 档名：1 级走 MODULE_BUILD_COST；2 级势力型走 MODULE_TIER2_COST（1800s）；
  // II 型走 MODULE_TIER2_II_DEFS.buildCost（1260s）。2026-12-15 起 28 型全能制造。
  function moduleBuildCost(type) {
    if (MODULE_BUILD_COST[type]) return MODULE_BUILD_COST[type];
    const ii = MODULE_TIER2_II_DEFS[type];
    if (ii) return ii.buildCost;
    return MODULE_TIER2_COST[type] || null;
  }
  function moduleBuildTime(type) {
    if (MODULE_TIER2_II_DEFS[type]) return TIER2_II_BUILD_SEC;
    if (MODULE_TIER2_COST[type]) return TIER2_BUILD_SEC;
    const c = MODULE_BUILD_COST[type];
    return c ? (MODULE_BUILD_TIME[c.credits] || MODULE_BUILD_TIME_FALLBACK) : 0;
  }
  function buildCostLabel(type) {
    if (MODULE_TIER2_II_DEFS[type]) return "2 级 · II 型";
    if (MODULE_TIER2_COST[type]) return "2 级";
    const c = MODULE_BUILD_COST[type];
    if (!c) return "";
    return BUILD_TIER_LABEL[c.credits] || "";
  }

  const BASE_MODULES = {
    energy:      { type: "energy",      name: "能源舱",   icon: "⚡", color: "#e7b45d", desc: "发电并稳定工业电网。", energy: 0, energyOut: ENERGY_OUTPUT },
    smelt:       { type: "smelt",       name: "精炼环",   icon: "⚗",  color: "#67d4a1", desc: "将采集矿石转化为矿材。", energy: 20 },
    manufacture: { type: "manufacture", name: "总装船坞", icon: "⌬",  color: "#42d6e8", desc: "制造舰船组件与整舰。", energy: 30 },
    // 2026-11-03 新增：装备制造独立成舱（此前内联在舰基页，与总装坞共用槽位）。
    // energy 15 = 提议值，介于泊位 10 与精炼环 20 之间。
    // 开局实测（真机 powerReport）：10 舱全装负载 165 / 供能 180（本体 80 + 能源舱 100），
    // 供能充足、余量 15，并未超预算；后续标定须以保住余量为约束，避免再加棕化。
    equip:       { type: "equip",       name: "制造车间", icon: "⚒",  color: "#e08a5a", desc: "制造装备与改装件，独立产线。", energy: 15 },
    invent:      { type: "invent",      name: "科研舱",   icon: "◇",  color: "#b28cff", desc: "科技研究与蓝图发明共用这一个舱位。", energy: 40 },
    dock:        { type: "dock",        name: "舰队泊位", icon: "◈",  color: "#b28cff", desc: "停泊与维护舰队。", energy: 10 },
    command:     { type: "command",     name: "指挥塔",   icon: "⌁",  color: "#e8c46a", desc: "统筹成员、舰队与基地行动。", energy: 10 },
    habitat:     { type: "habitat",     name: "演训舱",   icon: "⌂",  color: "#ef7b87", desc: "成员技能演训，全游戏唯一纯时间涨经验通道。", energy: 10 },
    booster:     { type: "booster",     name: "反应实验室", icon: "⚗", color: "#c98bff", desc: "制造增强剂瓶身（反应实验室）。", energy: 25 },
  };

  function hullDef(id,name,factionId,tier,shape,accent,tagline,bonus,pattern) {
    const grid=pattern.split("/");
    const layout={core:[3,3]};
    const free=[];
    grid.forEach((row,y)=>[...row].forEach((c,x)=>{if(c!=="-" && c!=="X") free.push([x,y]);}));
    const types=["energy","smelt","manufacture","invent","dock","command","habitat","booster","equip"];
    const defaults=[[3,1],[4,4],[3,2],[2,2],[2,3],[3,4],[3,5],[1,3],[4,2]];
    types.forEach((t,i)=>{
      const idx=free.findIndex(v=>v.join()===defaults[i].join());
      layout[t]=free.splice(idx<0?0:idx,1)[0];
    });
    return {id:"hull_"+id,name,factionId,shape,accent,tagline,bonus,grid,layout,
      tier:tier===5?"传奇":"T"+tier,bodyLevelReq:Math.min(tier-1,3),
      relationReq:[0,0,600,3800,12600,25200][tier],
      blueprintCost:tier===1?{}:{credits:[0,0,500000,3000000,15000000,50000000][tier],lp:[0,0,500,3000,12000,50000][tier]}};
  }
  const BASE_HULLS = [
    hullDef("frontier","拓荒者级","settlers",1,"frontier","#b5c46a","初始通用母舰",{},
      "-------/---o---/--ooo--/-ooXoo-/--ooo--/---o---/-------"),
    hullDef("mining_ark","矿脉级","mining_guild",2,"ark","#b5793f","采矿、采气产量 +12%",{mine:.12,gas:.12},
      "-------/---o---/--ooo--/oIoXoIo/-ooooo-/---o---/-------"),
    hullDef("salvage_union","拾荒者级","salvage_union",2,"salvage","#c9772e","拆解回收率 +10 个百分点，装备制造速度 +15%",{recover:.10,equip:.15},
      "---o---/--oo---/-oIo---/-ooXoo-/--ooSo-/---oo--/-------"),
    hullDef("colony","新大陆级","settlers",2,"caravan","#b5c46a","行星产量 +20%，装置上限 +1",{planet:.20,sites:1},
      "---o---/--ooo--/--oLo--/--oXo--/--oEo--/--ooo--/---o---"),
    hullDef("lone_star","天路级","lone_star",3,"caravan","#d8c07a","委托星币 +25%，另获相当于委托声望 15% 的功勋",{questCredits:.25,questLp:.15},
      "---o---/--ooo--/-oLoLo-/-ooXoo-/-ooSoo-/---o---/---o---"),
    hullDef("bounty","猎首级","bounty_league",3,"spear","#d46957","剿匪赏金 +20%，全队伤害 +8%",{bounty:.20,damage:.08},
      "---o---/--ooo--/-oMoMo-/oooXooo/--oEo--/---o---/---o---"),
    hullDef("angel_raider","掠星级","angel",3,"raider","#5ad1a0","全队伤害 +12%，跃迁燃料消耗 -30%",{damage:.12,warp:.30},
      "-o---o-/-M-o-M-/-ooooo-/--oXo--/-ooSoo-/-o-o-o-/-------"),
    hullDef("blood_oath","永誓级","blood",4,"bastion","#e879a8","三防上限 +20%，全队伤害 +10%，维修速度 +30%",{hp:.20,damage:.10,repair:.30},
      "-------/-ooooo-/-oMoMo-/-ooXoo-/-oEoLo-/-ooooo-/-------"),
    hullDef("abyssal","先知级","abyssal_inst",4,"research","#9b8fd0","科研、考古速度 +20%，考古成功率 +5 个百分点",{research:.20,arch:.20,chance:.05},
      "---o---/--ooo--/-ooRoo-/ooEXSoo/-ooRoo-/--ooo--/---o---"),
    hullDef("expedition","远疆级","federation",5,"ark","#4d8fe0","采矿、采气产量与工业速度 +20%，舰船及部件材料 -8%，母舰油耗 -20%。工业奇迹 · 部件有 10% 概率额外产出一份",{mine:.20,gas:.20,industry:.20,materials:.08,fuel:.20,extra:.10},
      "---o---/--oIo--/ooooooo/oIoXoIo/ooEoEoo/--oSo--/---o---"),
    hullDef("navy","统御级","fed_navy",5,"spear","#5f98ea","伤害与三防上限 +20%，剿匪赏金、总装速度 +25%。远征舰队 · 死亡空间通关有 15% 概率加发一份普通材料",{damage:.20,hp:.20,bounty:.25,build:.25,ds:.15},
      "---o---/-ooMoo-/oMoooMo/-ooXoo-/ooEoEoo/--oLo--/---o---")
  ];
  function hullBonus(state,key) {
    return baseHullById(state?.base?.hullId)?.bonus?.[key] || 0;
  }
  function baseHullById(id) { return BASE_HULLS.find(h => h.id === id) || null; }
  function baseModuleByType(type) { return BASE_MODULES[type] || null; }
  // 船体可用格列表（id = "x,y"，核心 id="core" 固定 [3,3]）。
  // 开罗化后格子是空容器、模块是实例，故不再按 BASE_MODULES 生成 type 插座。
  // 预览与实际装配共用同一组格位。
  function baseHullSlots(hullOrId) {
    const hull = typeof hullOrId === "string" ? baseHullById(hullOrId) : hullOrId;
    if (!hull) return [];
    return hullCells(hull);
  }
  function createInitialBase() {
    const owned = Object.keys(BASE_MODULES).map(type => ({ id: "module_" + type + "_01", type: type }));
    const hull = baseHullById("hull_frontier");
    // 旧版每类一实例落在该船 layout[type]；开罗化改为落在可用格中对应坐标（若 layout 坐标合法）。
    const installed = [];
    for (const m of owned) {
      const p = hull.layout[m.type];
      const cell = p && hullCellAt(hull, p[0], p[1]);
      installed.push({ slotId: cell ? cell.id : "3,2", moduleId: m.id });
    }
    return {
      coreId: "base_core_01", hullId: "hull_frontier", ownedHullBlueprints: ["hull_frontier"],
      modules: { owned: owned, installed: installed },
    };
  }

  // 各级本体电网基础容量（energy）。总供能预算 = 本项 + 已装能源舱数 × ENERGY_OUTPUT。MVP 提议值，待标定。
  // ⚠️ smelt / manufacture / equip 三条队列的槽位真值走 Base.queueCap()（= 本表[q] + 已装同类舱段数−1），
  //    本表这三列只是「每个该类舱段自带的基线槽位」，不再随本体核心等级递增（2026-12-06 用户定）：
  //    精炼环 / 总装船坞 / 制造车间各 2 槽，故全等级均为 2；后续从势力商店买蓝图造出同类舱段装上，每多一个 +1 槽。
  //    旧曲线 Lv3/Lv4 的 3 槽随本体升级移除——「升级」指多装舱段，不再是升核心。
  // booster = 反应实验室基线槽位（增强剂制造）。invent = 科研舱基线槽位。本次不动。
  const BODY_LEVELS = [
    // 燃料池不设容量上限（2026-11-26 定案）：唯一来源是制造车间制造（2026-11-27 迁回），本体升级不改变燃料容量。
    { lv: 1, name: "母舰核心", smelt: 2, manufacture: 2, invent: 0, booster: 1, equip: 2, energy: 80 },
    { lv: 2, name: "母舰核心", smelt: 2, manufacture: 2, invent: 1, booster: 1, equip: 2, energy: 110 },
    { lv: 3, name: "母舰核心", smelt: 2, manufacture: 2, invent: 2, booster: 2, equip: 2, energy: 140 },
    { lv: 4, name: "母舰核心", smelt: 2, manufacture: 2, invent: 3, booster: 3, equip: 2, energy: 160 },
  ];

  // ============================================================
  // 舰船制造蓝图（2026-11-28 势力商店）：照 1 代 js/data/ships.js:67-87 SHIP_BLUEPRINTS 十八艘，
  //   扣掉 sansha 4 艘（暗影/幽冥/幽构/裁决 —— 用户 11-25 定「挂起，未来走战斗掉落」）= 14 艘。
  //   键格式：写**裸 shipId**（1 代 actions.js:196 同款），与 equipment:/booster: 前缀互不冲突。
  //   currency：阵营 8 艘付 rep（照 1 代 LP 原值 60/100/150/1000）；
  //             中立 6 艘付 credits（照 1 代 ISK 原值 50,000，1 代这批本就无势力归属）。
  //   bodyLevelReq 语义 = 1 代 level 20/40/60/90 映射到本作 0/1/2/3（与 SHIPS.bodyLevelReq 同一字段）。
  //   ⚠️ rookie_corvette / raylight / spearfalcon / swiftblade / dawnlight / warfalcon / stormblade /
  //      sunlance / fortfalcon / thunderblade / firmament / heavy_bastion / riftbreaker / 工业舰 / 考古舰
  //      **不在**本表 = 无蓝图门禁（1 代 SHIP_ASSEMBLY_RECIPES 里 requiresBlueprint:false 的同批）。
  // ============================================================
  const SHIP_BLUEPRINT_DEFS = {
    // —— 苍穹劫团（angel）——
    // 2026-12-16 势力商店重做：驱逐→超旗依次 友善600 / 尊敬3800 / 崇敬12600 / 崇拜25200（relMin）
    gale:          { shipId: "gale",          factionId: "angel",  price: 60,   currency: "lp",     bodyLevelReq: 0, relMin: 600 },
    thunder:       { shipId: "thunder",       factionId: "angel",  price: 100,  currency: "lp",     bodyLevelReq: 1, relMin: 3800 },
    dawnbreaker:   { shipId: "dawnbreaker",   factionId: "angel",  price: 150,  currency: "lp",     bodyLevelReq: 2, relMin: 12600 },
    starcrown:     { shipId: "starcrown",     factionId: "angel",  price: 1000, currency: "lp",     bodyLevelReq: 3, relMin: 25200 },
    // —— 赤誓教团（blood）——
    bloodthorn:    { shipId: "bloodthorn",    factionId: "blood",  price: 60,   currency: "lp",     bodyLevelReq: 0, relMin: 600 },
    crimson:       { shipId: "crimson",       factionId: "blood",  price: 100,  currency: "lp",     bodyLevelReq: 1, relMin: 3800 },
    crimson_bastion: { shipId: "crimson_bastion", factionId: "blood", price: 150, currency: "lp",    bodyLevelReq: 2, relMin: 12600 },
    eternal_fortress: { shipId: "eternal_fortress", factionId: "blood", price: 1000, currency: "lp", bodyLevelReq: 3, relMin: 25200 },
    // —— 中立（无势力归属，付星币；商店里挂在联邦拓殖公社页的「中立船坞」）——
    rifter:        { shipId: "rifter",        factionId: null,     price: 50000, currency: "credits", bodyLevelReq: 0 },
    kestrel:       { shipId: "kestrel",       factionId: null,     price: 50000, currency: "credits", bodyLevelReq: 0 },
    atron:         { shipId: "atron",         factionId: null,     price: 50000, currency: "credits", bodyLevelReq: 0 },
    miner_frigate: { shipId: "miner_frigate", factionId: null,     price: 50000, currency: "credits", bodyLevelReq: 0 },
    gas_frigate:   { shipId: "gas_frigate",   factionId: null,     price: 50000, currency: "credits", bodyLevelReq: 0 },
    heron:         { shipId: "heron",         factionId: null,     price: 50000, currency: "credits", bodyLevelReq: 0 },
  };
  function shipBlueprintDef(shipId) { return SHIP_BLUEPRINT_DEFS[shipId] || null; }
  // 该舰是否要蓝图才能造（真值只来自 SHIP_BLUEPRINT_DEFS；表外舰船一律放行）
  function shipNeedsBlueprint(shipId) { return !!SHIP_BLUEPRINT_DEFS[shipId]; }

  function bodyLevelPlan(lv) { return BODY_LEVELS[Math.max(0, Math.min(3, lv))] || BODY_LEVELS[0]; }
  function canBuildAt(shipId, bodyLevel) {
    const s = SHIPS[shipId];
    return !!s && bodyLevel >= s.bodyLevelReq;
  }
  function shipsAtLevel(bodyLevel) {
    return Object.values(SHIPS).filter(s => s.bodyLevelReq <= bodyLevel)
      .sort((a, b) => shipClassOf(a.id) - shipClassOf(b.id));
  }
  function shipById(id) { return SHIPS[id] || null; }
  // 舰船详情面板的速度 / 锁定 / 电容基础读数，沿用一代舰船档案值。
  // 本作战斗结算不读取这些字段；它们只作为船体档案展示，避免把旧机制误接进新战斗公式。
  const SHIP_DISPLAY_STATS = {
    minerva: {"speed":120,"targeting":180,"capacitor":420},
    weaver: {"speed":170,"targeting":155,"capacitor":260},
    hive: {"speed":230,"targeting":135,"capacitor":170},
    hummingbird: {"speed":280,"targeting":120,"capacitor":120},
    rookie_corvette:{speed:240,targeting:105,capacitor:90}, rifter:{speed:280,targeting:120,capacitor:120},
    kestrel:{speed:250,targeting:135,capacitor:100}, atron:{speed:320,targeting:110,capacitor:100},
    raylight:{speed:230,targeting:135,capacitor:170}, spearfalcon:{speed:210,targeting:155,capacitor:160},
    swiftblade:{speed:260,targeting:125,capacitor:160}, gale:{speed:230,targeting:135,capacitor:170},
    bloodthorn:{speed:210,targeting:155,capacitor:160}, umbra:{speed:260,targeting:125,capacitor:160},
    dawnlight:{speed:170,targeting:155,capacitor:260}, warfalcon:{speed:155,targeting:180,capacitor:240},
    stormblade:{speed:195,targeting:145,capacitor:240}, thunder:{speed:170,targeting:155,capacitor:260},
    crimson:{speed:155,targeting:180,capacitor:240}, nether:{speed:195,targeting:145,capacitor:240},
    sunlance:{speed:120,targeting:180,capacitor:420}, fortfalcon:{speed:110,targeting:210,capacitor:390},
    thunderblade:{speed:135,targeting:165,capacitor:390}, dawnbreaker:{speed:120,targeting:180,capacitor:420},
    crimson_bastion:{speed:110,targeting:210,capacitor:390}, spectre_frame:{speed:135,targeting:165,capacitor:390},
    firmament:{speed:85,targeting:235,capacitor:650}, heavy_bastion:{speed:75,targeting:270,capacitor:620},
    riftbreaker:{speed:95,targeting:215,capacitor:620}, starcrown:{speed:65,targeting:270,capacitor:850},
    eternal_fortress:{speed:58,targeting:310,capacitor:820}, arbiter:{speed:75,targeting:250,capacitor:820},
    miner_frigate:{speed:240,targeting:90,capacitor:100}, gas_frigate:{speed:240,targeting:90,capacitor:100},
    miner_destroyer:{speed:210,targeting:100,capacitor:120}, gas_destroyer:{speed:210,targeting:100,capacitor:120},
    miner_cruiser:{speed:160,targeting:110,capacitor:150}, gas_cruiser:{speed:160,targeting:110,capacitor:150},
    dolphin:{speed:150,targeting:120,capacitor:180}, miner_battleship:{speed:120,targeting:120,capacitor:240},
    gas_battleship:{speed:120,targeting:120,capacitor:240}, yunjin:{speed:120,targeting:95,capacitor:260},
    orca:{speed:100,targeting:80,capacitor:300}, heron:{speed:250,targeting:100,capacitor:100},
    tracer:{speed:220,targeting:120,capacitor:140}, starmap:{speed:180,targeting:150,capacitor:200},
    farscope:{speed:125,targeting:180,capacitor:280}, illuminator:{speed:90,targeting:220,capacitor:400},
  };
  function shipDisplayStatsOf(shipId) { return SHIP_DISPLAY_STATS[shipId] || null; }
  // 舰船三防满载（成员 hp 上限来源）。enhLvl=舰船强化等级，乘 hpMultiplier（惰性取 ShipEnh，enhLvl=0 时 enh=1 不依赖模块）。
  // capBonus=防御技能容量加成（小数，如 0.20），三层同系数。
  //   2026-11-27 防御技能对回 1 代口径：1 代 shieldOperation/armorReinforcement/hullEngineering
  //   三个技能各管一层容量（selectors.js:2532/2544/2555，均 ×(1+lv×0.03)），本作三合一为 defense，
  //   故同一系数作用于三层。此前 defense 被接进 combat 的 dmgRedRaw（减伤），1 代技能从不产生减伤，已废除。
  // impCap：植入体三围乘区（1 代 `getImplantBonuses().hpCap[layer]`，priority 55 独立乘区，连乘）
  // flatCap：装备平值三围（1 代 selectors.js:2513 priority 30 `add`，只来自装配装备 bonuses 的
  //   shieldCapacity/armorCapacity/structureCapacity，不含百分比）。与舰船本体 bonuses 同名键
  //   （那里是 %，priority 10）是两回事：平值在船体%/技能% 之后、强化/rig/科研/脑插之前相加。
  function maxHp(shipId, enhLvl, capBonus, rigCap, impCap, researchCap, flatCap) {
    const s = SHIPS[shipId];
    if (!s) return { shield: 100, armor: 100, structure: 100 };
    // 舰船级 HP 容量加成（1 代 shield/armor/structureCapacity，全局生效 = 舰船本体属性，与 1 代一致）
    const b = s.bonuses || {};
    const fc = flatCap || {};
    const f = (v) => (typeof v === "number" && isFinite(v)) ? v : 0;
    const c = (typeof capBonus === "number" && isFinite(capBonus)) ? capBonus : 0;
    const rc = rigCap || {};
    const ic = impCap || {};
    const sc = researchCap || {};
    const ip = (layer) => (typeof ic[layer] === "number" && isFinite(ic[layer])) ? ic[layer] : 1;
    // 科研容量乘子（1 代 priority 60 组：tierHp + 该层专精 + tactical 同组相加）
    const sp = (layer) => (typeof sc[layer] === "number" && isFinite(sc[layer]) && sc[layer] > 0) ? sc[layer] : 1;
    const enh = (enhLvl && enhLvl > 0)
      ? (function () { const SE = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine.ShipEnhancement : null; return SE ? SE.getBonuses(shipId, enhLvl).hpMultiplier : 1; })()
      : 1;
    return {
      // 三乘区连乘：1 代 selectors.js:2532/2544/2555 + combat-modifiers.js:31
      //   （priority 10 船体、20 技能、50 rig），逐条 `value *= amount`，不复利合并；
      //   priority 30 的装备平值 `add` 夹在技能之后、强化/rig/科研/脑插之前（1 代原序）。
      shield: (s.hp.shield * (1 + (b.shieldCapacity || 0)) * (1 + c) + f(fc.shield)) * (1 + (rc.shieldCapacityPercent || 0)) * sp("shield") * ip("shield") * enh,
      armor: (s.hp.armor * (1 + (b.armorCapacity || 0)) * (1 + c) + f(fc.armor)) * (1 + (rc.armorCapacityPercent || 0)) * sp("armor") * ip("armor") * enh,
      structure: (s.hp.structure * (1 + (b.structureCapacity || 0)) * (1 + c) + f(fc.structure)) * (1 + (rc.structureCapacityPercent || 0)) * sp("structure") * ip("structure") * enh,
    };
  }
  // ---- 成员的舰船实例 / 强化等级（2026-12-02 单一真源改为船实例）----
  // 背景：本作 2026-11-10 舰船强化首版把等级存在成员身上（m.enhancementLevel），
  //   导致「换船把强化等级带过去」——低阶船练级、高阶船白嫖，且库存船没有强化属性，
  //   交付/拆解都无法表达「这艘是 +N」。1 代挂在船实例（actions.js:1900/1913
  //   instance.enhancementLevel、selectors.js:522、legion-starmap-trial.js:1489），
  //   故此处把真源搬回 state.ships[i].enhancementLevel，成员侧字段作废（见 store.js 迁移）。
  function shipInstanceOf(state, member) {
    if (!state || !member || !member.shipUid || !Array.isArray(state.ships)) return null;
    for (const s of state.ships) if (s && s.id === member.shipUid) return s;
    return null;
  }
  // 成员当前驾驶船的强化等级；无船视为 0（招募期临时对象、无 state 的 UI 快照同此）。
  function enhLevelOf(state, member) {
    const s = shipInstanceOf(state, member);
    return s ? Math.max(0, Math.floor(Number(s.enhancementLevel) || 0)) : 0;
  }

  // ---- 星系采矿/采气光环（按当前星系，不按全星图）----
  // 语义：指挥舰可选采矿或采气光环；被派遣到哪个 nodeId，就只给该星系对应作业加成。
  // 与 1 代 fleetMiningSpeed 的两点差异（均经用户确认）：
  //   ① 范围：1 代是 state.inventory.ships 全库存（1 代单星系，等价于当前场景）；本作多维星系 → 按 nodeId 取在役。
  //   ② 排除自己：1 代 fleetMiningExcludesSelf:true（简化取舍）；EVE 真实机制是脉冲始终作用于发射者自己
  //      （官方论坛："Your burst will always apply to yourself. For it to apply to others, they do have to be in your fleet."），
  //      故本作不排除自己。
  // 叠加：取当前作业对应的最高一艘，不叠加；光环强度科技按基础光环相对放大。
  // 返回 { bonus:number, mode:string, ship:{id,name}|null }，供结算和预览共用。
  function starMiningAuraOf(state, nodeId, operation) {
    const mode = operation === "gas" ? "gas" : "mining";
    const best = { bonus: 0, mode: mode, ship: null };
    if (!state || nodeId == null) return best;
    const members = Array.isArray(state.members) ? state.members : [];
    const E = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const T = E ? E.Tech : null;
    for (const m of members) {
      if (!m || m.destroyed || !m.assignment) continue;
      if (m.assignment.nodeId !== nodeId) continue;       // 只认被派遣到该星系的船
      const cfg = SHIPS[m.shipId];
      if (!cfg || !cfg.industrialClass || cfg.industrialClass.indexOf("command_") !== 0) continue;
      if ((m.industrialAuraMode || "mining") !== mode) continue;
      const baseBonus = (cfg && cfg.bonuses) ? (Number(cfg.bonuses.fleetMiningSpeed) || 0) : 0;
      const auraBonus = T && T.industrialShipAuraBonus ? T.industrialShipAuraBonus(state, cfg.industrialClass) : 0;
      const bonus = baseBonus * (1 + auraBonus);
      if (bonus <= best.bonus) continue;                  // 取最高，不叠加
      best.bonus = bonus;
      best.ship = { id: cfg.id, name: cfg.name };
    }
    return best;
  }

  // 装配装备的平值三围：1 代 selectors.js:2513 逐件 `flat.shield += bonuses.shieldCapacity * resolved.multiplier`。
  //   bonusesOf 已把强化倍率乘在基础值上（EquipInstances），故这里直接取聚合值即可。
  //   只认三槽（high/mid/low）装备的平值键；rig 走 *CapacityPercent 乘区，不进平值。
  //   无 state / 无 fitted / 引擎未加载时退化为 0，行为与改造前一致。
  function equipmentFlatCap(m, state) {
    const out = { shield: 0, armor: 0, structure: 0 };
    if (!m || !m.fitted) return out;
    const eng = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    const Arch = eng ? eng.Archaeology : null;
    if (!Arch || typeof Arch.fittedBonuses !== "function") return out;
    const b = Arch.fittedBonuses(m, state) || {};
    out.shield = Number(b.shieldCapacity) || 0;
    out.armor = Number(b.armorCapacity) || 0;
    out.structure = Number(b.structureCapacity) || 0;
    return out;
  }

  // 成员级三围上限：maxHp + 防御技能容量 + rig 谐振容量。
  //   可选 state：有则读装配 rig 的 *CapacityPercent（1 代 rig 容量走 priority50 独立乘区）；
  //   无 state（招募期临时对象、UI 快照）时退化为零加成，行为与改造前完全一致。
  function maxHpOf(m, state) {
    if (!m) return maxHp(m, 0, 0);
    const eng = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
    // 传 state 让「潜能芯片 · 防御」的全团 +5 级也进三围上限（无 state 时退化为旧行为）
    const bonus = (eng && eng.Settle && eng.Settle.defenseCapBonus) ? eng.Settle.defenseCapBonus(m, state) : 0;
    let rigCap = null;
    if (state && m.fitted && Array.isArray(m.fitted.rig) && m.fitted.rig.length && eng && eng.RigResonance) {
      const mods = eng.RigResonance.modifiersOf(state, m);
      rigCap = {
        shieldCapacityPercent: mods.shieldCapacityPercent || 0,
        armorCapacityPercent: mods.armorCapacityPercent || 0,
        structureCapacityPercent: mods.structureCapacityPercent || 0,
      };
    }
    // 科研三围乘区（1 代 priority 60 组）：tierHp + 该层专精 + tactical 同组相加。
    const T = (state && eng && eng.Tech) ? eng.Tech : null;
    const researchClass = shipClassOf(m.shipId);
    const researchCap = T ? {
      shield: T.researchHpMult(state, "shield", researchClass),
      armor: T.researchHpMult(state, "armor", researchClass),
      structure: T.researchHpMult(state, "structure", researchClass),
    } : null;
    const result = maxHp(m.shipId, enhLevelOf(state, m), bonus, rigCap, (function () {
      // 植入体三围乘区（1 代 getImplantBonuses().hpCap，账号级全船生效）
      const I = (eng && eng.Implants) ? eng.Implants : null;
      if (!I || !state) return null;
      return { shield: I.hpCapMult(state, "shield"), armor: I.hpCapMult(state, "armor"), structure: I.hpCapMult(state, "structure") };
    })(), researchCap, equipmentFlatCap(m, state));
    const Mg = (state && eng && eng.Mastery) ? eng.Mastery : null;
    const mDef = (Mg && Mg.combatDefenseMult) ? Mg.combatDefenseMult(state) : 1;   // 军团精通·防御矩阵：三防上限 +3%/级
    const hpBonus=(1+hullBonus(state,"hp"))*(1+(m.mods?.hp||0))*(1+(globalThis.window?.NSK?.Engine?.State?.Traits?.commandStats(state).hp||0))-1;
    if(hpBonus || mDef !== 1) for(const key of ["shield","armor","structure"]) result[key]=Math.round(result[key]*(1+hpBonus)*mDef);
    for(const [layer,key] of [["structure","everalloy"],["shield","azure"],["armor","scales"]]){
      if(state?.res?.["cosmic_war_"+key]>0)result[layer]=Math.round(result[layer]*1.05);
    }
    return result;
  }
  function recordHpCap(state, m, cap) {
    const eng = globalThis.window?.NSK?.Engine;
    const full = eng?.Npc?.noFillCap?.(m, state, cap) || cap;
    m.capSnap = { ...cap, cm: eng?.Mastery?.combatDefenseMult?.(state) ?? 1, full: {...full} };
  }

  // 精通和科技变更前取实际上限，只有原本满的层跟随扩容。保存失败可回滚。
  function captureHpChange(state) {
    const rows = (state.members || []).filter(m => m?.hp && !m.destroyed && m.shipId)
      .map(m => ({m, hp:{...m.hp}, cap:maxHpOf(m, state), snap:m.capSnap}));
    return {
      apply() {
        for (const {m, hp, cap} of rows) {
          const next = maxHpOf(m, state);
          for (const k of ["shield","armor","structure"]) {
            if (next[k] === cap[k]) continue;
            m.hp[k] = hp[k] >= cap[k] - 1e-6 ? next[k] : Math.min(hp[k], next[k]);
          }
          recordHpCap(state, m, next);
        }
      },
      restore() {
        for (const {m, hp, snap} of rows) { Object.assign(m.hp, hp); m.capSnap = snap; }
      }
    };
  }
  function upgradeCost(lv) {
    // lv = 当前等级，返回升到下一级的代价
    // 使用已注册的矿材、组件、行星产物和燃料；高级核心使用可在升级前取得的材料。
    const COST = {
      0: { credits: 200000, fe_alloy: 1200, ni_alloy: 300, mx_alloy: 100,
        integrated_hull: 12, power_core: 8, functional_system: 8, fuel: 1000 },
      1: { credits: 1000000, fe_alloy: 6000, bo_alloy: 1500, mx_alloy: 800, no_alloy: 600,
        planet_plasma: 300, planet_mag: 100, cruiser_integrated_hull: 8, cruiser_power_core: 8,
        cruiser_functional_system: 8, fuel: 5000 },
      2: { credits: 8000000, fe_alloy: 20000, no_alloy: 3000, zr_alloy: 2000, px_ore: 800,
        morph_alloy: 3, planet_plasma: 1000, planet_mag: 500,
        battleship_integrated_hull: 12, battleship_power_core: 12, battleship_functional_system: 12, fuel: 20000 }
    };
    return COST[lv] || null;
  }

  // ================================================================
  // 舰船稀有材料（2026-11-29·A4）—— 1 代 ships.js:103-130 逐值照搬
  //   1 代 materialCost 与 componentCost 平行；本作 SHIPS[].cost 即 componentCost，
  //   另立本表避免改 SHIPS[].cost 键结构（探针依赖它）。
  //   驱逐 镓10/铂8/数据10 · 巡洋 铪15/锇12/数据20 · 战列 钷20/铷16/数据30 · 旗舰 深层数据60
  //   引擎/UI 统一走 shipBuildCost() 合并两表，禁止各自拼接。
  // ================================================================
  const SHIP_MATERIAL_COST = {
    gale:         { ga_moon: 10, pt_moon: 8, enc_angel_low: 10 },
    bloodthorn:   { ga_moon: 10, pt_moon: 8, enc_blood_low: 10 },
    umbra:        { ga_moon: 10, pt_moon: 8, enc_sansha_low: 10 },
    thunder:      { hf_moon: 15, os_moon: 12, enc_angel_mid: 20 },
    crimson:      { hf_moon: 15, os_moon: 12, enc_blood_mid: 20 },
    nether:       { hf_moon: 15, os_moon: 12, enc_sansha_mid: 20 },
    dawnbreaker:  { pm_moon: 20, rb_moon: 16, enc_angel_high: 30 },
    crimson_bastion: { pm_moon: 20, rb_moon: 16, enc_blood_high: 30 },
    spectre_frame:   { pm_moon: 20, rb_moon: 16, enc_sansha_high: 30 },
    starcrown:       { deep_data_firmament: 60 },
    eternal_fortress:{ deep_data_bastion: 60 },
    arbiter:         { deep_data_rift: 60 },
  };
  function shipMaterialCost(shipId) { return SHIP_MATERIAL_COST[shipId] || null; }
  function shipBuildCost(shipId) {
    const s = SHIPS[shipId];
    if (!s) return null;
    const out = Object.assign({}, s.cost || {});
    const mc = SHIP_MATERIAL_COST[shipId];
    if (mc) for (const k in mc) out[k] = (out[k] || 0) + mc[k];
    return out;
  }

  // ===== 造船配方「六线」分组（2026-12-07，照 1 代 SHIP_ASSEMBLY_LINES：core/selectors.js:92-99）=====
  // 本作 SHIPS 没有 line 字段，从现有 bonuses / archaeologyScanStrength / type 派生，
  // 不在 UI 层手写舰名清单（新增船只要能自动归线）。
  // 顺序敏感：考古优先于工业；泰坦先于三武器线，避免泰坦（三种伤害加成齐备）被归进激光系。
  const SHIP_LINES = [
    { id:"shield_laser", name:"护盾激光系" },
    { id:"armor_missile", name:"装甲导弹系" },
    { id:"structure_cannon", name:"结构火炮系" },
    {id:"drone_carrier",name:"无人机母舰系"},
    { id:"industrial", name:"工业系" },
    { id:"archaeology", name:"考古系" },
    { id:"special", name:"特殊" }
  ];
  function shipLineOf(shipId) {
    const s = (typeof shipId === "string") ? SHIPS[shipId] : shipId;
    if (!s) return "special";
    const b = s.bonuses || {};
    if ((s.archaeologyScanStrength || 0) > 0) return "archaeology";
    if ((b.miningLaserEfficiency || 0) > 0 || (b.gasLaserEfficiency || 0) > 0 || (b.fleetMiningSpeed || 0) > 0) return "industrial";
    if (s.wingLimit) return "drone_carrier";
    if (s.type === "titan") return "special";
    if ((b.laserDamage || 0) > 0) return "shield_laser";
    if ((b.missileDamage || 0) > 0) return "armor_missile";
    if ((b.cannonDamage || 0) > 0) return "structure_cannon";
    return "special";
  }
  function shipLineName(lineId) { const l = SHIP_LINES.find(x => x.id === lineId); return l ? l.name : "特殊"; }
  // 战术定位：照 1 代 getShipRoleName 的 sec-top role 语义，与舰级是不同维度，二者不能重复显示。
  function shipRoleOf(shipId) {
    const s = (typeof shipId === "string") ? SHIPS[shipId] : shipId;
    if (!s) return "舰船";
    const line = shipLineOf(s), b = s.bonuses || {};
    if (s.wingLimit) return "无人机母舰";
    if (line === "archaeology") return "考古";
    if (line === "industrial") {
      if ((b.fleetMiningSpeed || 0) > 0) return "采集指挥";
      if ((b.gasLaserEfficiency || 0) > 0 && !(b.miningLaserEfficiency > 0)) return "采气";
      return "采矿";
    }
    if (line === "special") return s.type === "titan" ? "泰坦" : "特殊";
    if (line === "shield_laser") return "激光";
    if (line === "armor_missile") return "导弹";
    return "火炮";
  }

  // 舰船加成中文口径（照 1 代 manufacturing-render.js:214-225 逐值移植）：
  //   扫描强度 = 绝对值；失败反噬减免 = 固定百分比；hitBonus = 绝对值；其余 ×100。
  //   structureEmergencyRepair 不单列，并入 structureRepair 的「结构<70%」说明。
  const SHIP_BONUS_LABELS = {
    droneDamage:"无人机伤害",droneRepair:"无人机维修量",
    shieldCapacity:"护盾容量", laserDamage:"激光伤害", armorCapacity:"装甲容量", missileDamage:"导弹伤害",
    targetingSpeed:"锁定速度", structureCapacity:"结构容量", cannonDamage:"炮台伤害", speed:"速度",
    armorRepair:"装甲维修", structureRepair:"结构维修", hitBonus:"命中",
    miningLaserEfficiency:"采矿器效能", gasLaserEfficiency:"采气器效能", fleetMiningSpeed:"基础采集光环强度"
  };
  function shipBonusLinesOf(shipId) {
    const s = (typeof shipId === "string") ? SHIPS[shipId] : shipId;
    if (!s) return [];
    const out = [];
    if (s.wingLimit) out.push("混编上限 "+s.wingLimit+" 种型号");
    if (s.id==="minerva") out.push("集群意识 · 全队每种无人机功能提供伤害与维修 +6%、电子战 +3%、耗油 −2%，最多 8 种，同名不叠加");
    if ((s.archaeologyScanStrength || 0) > 0) out.push("扫描强度 " + s.archaeologyScanStrength);
    if ((s.archaeologyFailureDamageReduction || 0) > 0) {
      out.push("失败反噬减免 " + Math.round(s.archaeologyFailureDamageReduction * 100) + "%（固定）");
    }
    const b = s.bonuses || {};
    for (const k in b) {
      const v = b[k];
      if (!v || k === "structureEmergencyRepair") continue;
      if (k === "structureRepair") {
        const extra = b.structureEmergencyRepair || 0;
        let line = "结构维修 +" + Math.round(v * 100) + "%";
        if (extra > 0) line += "（结构<70%时 +" + Math.round((v + extra) * 100) + "%）";
        out.push(line);
      } else if (k === "hitBonus") out.push("命中 +" + v);
      else out.push((SHIP_BONUS_LABELS[k] || k) + " +" + Math.round(v * 100) + "%");
    }
    return out;
  }

  return { SHIPS, recordHpCap, captureHpChange, SHIP_CLASS_CN, shipClassOf, SHIP_TYPE_BY_ID, shipTypeOf, shipManufactureLevelOf, SHIP_MANUFACTURE_LEVEL_BY_CLASS, shipClassName, BODY_LEVELS, bodyLevelPlan, canBuildAt, shipsAtLevel, shipById, shipDisplayStatsOf, maxHp, maxHpOf,
    SHIP_LINES, shipLineOf, shipLineName, shipRoleOf, SHIP_BONUS_LABELS, shipBonusLinesOf,
    shipInstanceOf, enhLevelOf, starMiningAuraOf, upgradeCost, ENERGY_OUTPUT,
    SHIP_MATERIAL_COST, shipMaterialCost, shipBuildCost,
    SHIP_BLUEPRINT_DEFS, shipBlueprintDef, shipNeedsBlueprint,
    SLOT_LAYOUT, slotLayout, totalSlots,
    BASE_MODULES, BASE_HULLS, hullBonus, baseHullById, baseModuleByType, baseHullSlots, createInitialBase,
    GRID_SPECIAL, hullCells, hullCellAt, hullSpecialCell,
    MODULE_INSTANCE_CAP, moduleInstanceCapOf, MODULE_BUILD_COST, moduleBuildCost, buildCostLabel, moduleBuildTime,
    MODULE_TIER2, TIER2_BODY_LEVEL_REQ, TIER2_CAP_PER_KEY,
    TIER2_GENERIC, tier2GenericTextOf,
    TIER2_MATERIAL_BY_TYPE, tier2MaterialsOf, TIER2_CREDITS_MULT, TIER2_BUILD_SEC, MODULE_TIER2_COST,
    TIER2_BP_PREFIX, tier2BlueprintKey, tier2BlueprintDef, hasTier2Blueprint,
    MODULE_TIER2_II_DEFS, TIER2_II_BUILD_SEC, TIER2_II_PRICE_LP, TIER2_II_PRICE_CREDITS, TIER2_II_REL_MIN,
    tier2IIDef, tier2IIBlueprintKey, hasTier2IIBlueprint,
    MODULE_TIER2_SHOP_DEFS, TIER2_SHOP_PRICE_LP, TIER2_SHOP_PRICE_CREDITS, TIER2_SHOP_REL_MIN,
    tier2ShopDef, tier2OwnedCount, energyOutputOf,
    isTier2Key, tier2KeysOf, moduleKeyOf, moduleSpec, moduleSpecOf,
  };
});
