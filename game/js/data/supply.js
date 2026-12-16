// ================================================================
// 深空星疆 —— Data.Supply：势力商店「每日补给」唯一设计清单
//   （2026-12-16 势力商店重做，源自 DS-势力商店重做/01-supply.json，随游戏打包离线可用）
//   10 家可交易势力 / 56 种商品 / 105 个上架位置；每种商品只有一个全局 key。
//   kind: res | fuel | ammo | probe | booster；credits/lp 为首份未打折二选一价。
//   permit: none | low（拓荒许可）| zero（拓荒 + 0.0 许可）。
//   ⚠️ 运行时禁止读取交接目录；改价/改货只改这里。
// ================================================================
(function (root) {
  "use strict";
  const SUPPLY = {
    "version": 1,
    "stores": [
      {
        "id": "federation",
        "name": "联邦拓殖公社",
        "theme": "拓荒补给"
      },
      {
        "id": "mining_guild",
        "name": "边陲矿业公会",
        "theme": "原矿与精炼"
      },
      {
        "id": "salvage_union",
        "name": "拾荒者联合体",
        "theme": "舰体与回收"
      },
      {
        "id": "lone_star",
        "name": "孤星商社",
        "theme": "气云与运输"
      },
      {
        "id": "abyssal_inst",
        "name": "深空研究院",
        "theme": "遗迹与研究"
      },
      {
        "id": "bounty_league",
        "name": "悬赏者同盟",
        "theme": "弹药与战备"
      },
      {
        "id": "settlers",
        "name": "拓殖议会",
        "theme": "行星与工业"
      },
      {
        "id": "fed_navy",
        "name": "联邦海军",
        "theme": "舰船动力与功能组件"
      },
      {
        "id": "angel",
        "name": "苍穹劫团",
        "theme": "突击与机动"
      },
      {
        "id": "blood",
        "name": "赤誓教团",
        "theme": "装甲与修复"
      }
    ],
    "products": [
      {
        "key": "fe_ore",
        "name": "铁硅原矿",
        "kind": "res",
        "qty": 200,
        "credits": 3000,
        "lp": 3,
        "limit": 5,
        "rep": 0,
        "permit": "none",
        "factionIds": [
          "federation",
          "mining_guild"
        ]
      },
      {
        "key": "ni_ore",
        "name": "赤镍矿",
        "kind": "res",
        "qty": 200,
        "credits": 3000,
        "lp": 3,
        "limit": 5,
        "rep": 0,
        "permit": "none",
        "factionIds": [
          "federation",
          "mining_guild"
        ]
      },
      {
        "key": "bo_ore",
        "name": "蓝硼晶",
        "kind": "res",
        "qty": 100,
        "credits": 10000,
        "lp": 10,
        "limit": 5,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "mining_guild"
        ]
      },
      {
        "key": "mx_ore",
        "name": "同位晶簇",
        "kind": "res",
        "qty": 100,
        "credits": 10000,
        "lp": 10,
        "limit": 5,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "mining_guild"
        ]
      },
      {
        "key": "no_ore",
        "name": "诺瓦矿",
        "kind": "res",
        "qty": 50,
        "credits": 30000,
        "lp": 30,
        "limit": 3,
        "rep": 12600,
        "permit": "zero",
        "factionIds": [
          "mining_guild"
        ]
      },
      {
        "key": "zr_ore",
        "name": "重锆岩",
        "kind": "res",
        "qty": 50,
        "credits": 30000,
        "lp": 30,
        "limit": 3,
        "rep": 12600,
        "permit": "zero",
        "factionIds": [
          "mining_guild"
        ]
      },
      {
        "key": "px_ore",
        "name": "极星矿",
        "kind": "res",
        "qty": 20,
        "credits": 80000,
        "lp": 80,
        "limit": 2,
        "rep": 25200,
        "permit": "zero",
        "factionIds": [
          "mining_guild"
        ]
      },
      {
        "key": "crude_fullerene",
        "name": "粗制富勒烯",
        "kind": "res",
        "qty": 200,
        "credits": 3000,
        "lp": 3,
        "limit": 5,
        "rep": 0,
        "permit": "none",
        "factionIds": [
          "federation",
          "lone_star"
        ]
      },
      {
        "key": "he_gas",
        "name": "氦同位素",
        "kind": "res",
        "qty": 100,
        "credits": 8000,
        "lp": 8,
        "limit": 5,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "lone_star",
          "angel"
        ]
      },
      {
        "key": "stable_fullerene",
        "name": "稳定富勒烯",
        "kind": "res",
        "qty": 100,
        "credits": 10000,
        "lp": 10,
        "limit": 5,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "lone_star",
          "abyssal_inst"
        ]
      },
      {
        "key": "hy_gas",
        "name": "氢同位素",
        "kind": "res",
        "qty": 50,
        "credits": 30000,
        "lp": 30,
        "limit": 3,
        "rep": 12600,
        "permit": "zero",
        "factionIds": [
          "lone_star",
          "blood"
        ]
      },
      {
        "key": "high_purity_fullerene",
        "name": "高纯富勒烯",
        "kind": "res",
        "qty": 50,
        "credits": 35000,
        "lp": 35,
        "limit": 3,
        "rep": 12600,
        "permit": "zero",
        "factionIds": [
          "lone_star",
          "abyssal_inst"
        ]
      },
      {
        "key": "poly_gas",
        "name": "聚合气体",
        "kind": "res",
        "qty": 20,
        "credits": 80000,
        "lp": 80,
        "limit": 2,
        "rep": 25200,
        "permit": "zero",
        "factionIds": [
          "lone_star",
          "angel"
        ]
      },
      {
        "key": "ultra_pure_poly_gas",
        "name": "超纯聚合气体",
        "kind": "res",
        "qty": 20,
        "credits": 90000,
        "lp": 90,
        "limit": 2,
        "rep": 25200,
        "permit": "zero",
        "factionIds": [
          "lone_star",
          "blood"
        ]
      },
      {
        "key": "fe_alloy",
        "name": "标准钛材",
        "kind": "res",
        "qty": 100,
        "credits": 5000,
        "lp": 5,
        "limit": 5,
        "rep": 600,
        "permit": "none",
        "factionIds": [
          "federation",
          "mining_guild",
          "salvage_union",
          "settlers"
        ]
      },
      {
        "key": "ni_alloy",
        "name": "银镍合金",
        "kind": "res",
        "qty": 100,
        "credits": 6000,
        "lp": 6,
        "limit": 5,
        "rep": 600,
        "permit": "none",
        "factionIds": [
          "federation",
          "mining_guild",
          "salvage_union",
          "fed_navy"
        ]
      },
      {
        "key": "mx_alloy",
        "name": "晶格聚合物",
        "kind": "res",
        "qty": 40,
        "credits": 12000,
        "lp": 12,
        "limit": 5,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "mining_guild",
          "settlers",
          "fed_navy"
        ]
      },
      {
        "key": "bo_alloy",
        "name": "同位复材",
        "kind": "res",
        "qty": 30,
        "credits": 15000,
        "lp": 15,
        "limit": 5,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "mining_guild",
          "salvage_union",
          "abyssal_inst"
        ]
      },
      {
        "key": "no_alloy",
        "name": "诺瓦陶金",
        "kind": "res",
        "qty": 15,
        "credits": 36000,
        "lp": 36,
        "limit": 3,
        "rep": 12600,
        "permit": "low",
        "factionIds": [
          "mining_guild",
          "settlers",
          "fed_navy"
        ]
      },
      {
        "key": "zr_alloy",
        "name": "重锆晶材",
        "kind": "res",
        "qty": 12,
        "credits": 42000,
        "lp": 42,
        "limit": 3,
        "rep": 12600,
        "permit": "low",
        "factionIds": [
          "mining_guild",
          "salvage_union",
          "blood"
        ]
      },
      {
        "key": "px_alloy",
        "name": "奇点合金",
        "kind": "res",
        "qty": 6,
        "credits": 90000,
        "lp": 90,
        "limit": 2,
        "rep": 25200,
        "permit": "zero",
        "factionIds": [
          "mining_guild",
          "salvage_union",
          "settlers",
          "fed_navy"
        ]
      },
      {
        "key": "planet_lava",
        "name": "重金属",
        "kind": "res",
        "qty": 30,
        "credits": 4000,
        "lp": 4,
        "limit": 5,
        "rep": 0,
        "permit": "none",
        "factionIds": [
          "salvage_union",
          "settlers",
          "fed_navy"
        ]
      },
      {
        "key": "planet_gas",
        "name": "稀有气体",
        "kind": "res",
        "qty": 30,
        "credits": 4000,
        "lp": 4,
        "limit": 5,
        "rep": 0,
        "permit": "none",
        "factionIds": [
          "lone_star",
          "settlers",
          "blood"
        ]
      },
      {
        "key": "planet_ice",
        "name": "同位素",
        "kind": "res",
        "qty": 20,
        "credits": 10000,
        "lp": 10,
        "limit": 5,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "salvage_union",
          "lone_star",
          "settlers"
        ]
      },
      {
        "key": "planet_plasma",
        "name": "等离子体",
        "kind": "res",
        "qty": 10,
        "credits": 30000,
        "lp": 30,
        "limit": 3,
        "rep": 12600,
        "permit": "low",
        "factionIds": [
          "settlers",
          "fed_navy",
          "angel"
        ]
      },
      {
        "key": "planet_bio",
        "name": "生物质",
        "kind": "res",
        "qty": 5,
        "credits": 60000,
        "lp": 60,
        "limit": 2,
        "rep": 25200,
        "permit": "zero",
        "factionIds": [
          "abyssal_inst",
          "settlers"
        ]
      },
      {
        "key": "planet_mag",
        "name": "磁场聚合物",
        "kind": "res",
        "qty": 5,
        "credits": 60000,
        "lp": 60,
        "limit": 2,
        "rep": 25200,
        "permit": "zero",
        "factionIds": [
          "settlers",
          "blood"
        ]
      },
      {
        "key": "integrated_hull",
        "name": "综合舰体组件",
        "kind": "res",
        "qty": 2,
        "credits": 9000,
        "lp": 9,
        "limit": 3,
        "rep": 600,
        "permit": "none",
        "factionIds": [
          "salvage_union"
        ]
      },
      {
        "key": "power_core",
        "name": "动力控制核心",
        "kind": "res",
        "qty": 2,
        "credits": 7000,
        "lp": 7,
        "limit": 3,
        "rep": 600,
        "permit": "none",
        "factionIds": [
          "fed_navy"
        ]
      },
      {
        "key": "functional_system",
        "name": "舰船功能组件",
        "kind": "res",
        "qty": 2,
        "credits": 4000,
        "lp": 4,
        "limit": 3,
        "rep": 600,
        "permit": "none",
        "factionIds": [
          "settlers",
          "fed_navy"
        ]
      },
      {
        "key": "destroyer_integrated_hull",
        "name": "驱逐舰综合舰体组件",
        "kind": "res",
        "qty": 2,
        "credits": 12000,
        "lp": 12,
        "limit": 3,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "salvage_union"
        ]
      },
      {
        "key": "destroyer_power_core",
        "name": "驱逐舰动力控制核心",
        "kind": "res",
        "qty": 2,
        "credits": 10000,
        "lp": 10,
        "limit": 3,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "fed_navy"
        ]
      },
      {
        "key": "destroyer_functional_system",
        "name": "驱逐舰舰船功能组件",
        "kind": "res",
        "qty": 2,
        "credits": 6000,
        "lp": 6,
        "limit": 3,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "fed_navy"
        ]
      },
      {
        "key": "cruiser_integrated_hull",
        "name": "巡洋舰综合舰体组件",
        "kind": "res",
        "qty": 1,
        "credits": 16000,
        "lp": 16,
        "limit": 3,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "salvage_union"
        ]
      },
      {
        "key": "cruiser_power_core",
        "name": "巡洋舰动力控制核心",
        "kind": "res",
        "qty": 1,
        "credits": 12000,
        "lp": 12,
        "limit": 3,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "fed_navy"
        ]
      },
      {
        "key": "cruiser_functional_system",
        "name": "巡洋舰舰船功能组件",
        "kind": "res",
        "qty": 1,
        "credits": 7000,
        "lp": 7,
        "limit": 3,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "fed_navy"
        ]
      },
      {
        "key": "battleship_integrated_hull",
        "name": "战列舰综合舰体组件",
        "kind": "res",
        "qty": 1,
        "credits": 95000,
        "lp": 95,
        "limit": 3,
        "rep": 12600,
        "permit": "low",
        "factionIds": [
          "salvage_union"
        ]
      },
      {
        "key": "battleship_power_core",
        "name": "战列舰动力控制核心",
        "kind": "res",
        "qty": 1,
        "credits": 60000,
        "lp": 60,
        "limit": 3,
        "rep": 12600,
        "permit": "low",
        "factionIds": [
          "fed_navy"
        ]
      },
      {
        "key": "battleship_functional_system",
        "name": "战列舰舰船功能组件",
        "kind": "res",
        "qty": 1,
        "credits": 32000,
        "lp": 32,
        "limit": 3,
        "rep": 12600,
        "permit": "low",
        "factionIds": [
          "fed_navy"
        ]
      },
      {
        "key": "fuel",
        "name": "燃料",
        "kind": "fuel",
        "qty": 100,
        "credits": 2000,
        "lp": 2,
        "limit": 5,
        "rep": 0,
        "permit": "none",
        "factionIds": [
          "federation",
          "lone_star",
          "angel"
        ]
      },
      {
        "key": "ammo_laser",
        "name": "聚能弹药",
        "kind": "ammo",
        "qty": 200,
        "credits": 3000,
        "lp": 3,
        "limit": 5,
        "rep": 0,
        "permit": "none",
        "factionIds": [
          "bounty_league",
          "angel"
        ]
      },
      {
        "key": "ammo_missile",
        "name": "制导弹药",
        "kind": "ammo",
        "qty": 200,
        "credits": 3000,
        "lp": 3,
        "limit": 5,
        "rep": 0,
        "permit": "none",
        "factionIds": [
          "bounty_league",
          "fed_navy"
        ]
      },
      {
        "key": "ammo_cannon",
        "name": "射弹装药",
        "kind": "ammo",
        "qty": 200,
        "credits": 3000,
        "lp": 3,
        "limit": 5,
        "rep": 0,
        "permit": "none",
        "factionIds": [
          "bounty_league",
          "blood"
        ]
      },
      {
        "key": "core_probe_i",
        "name": "标准考古探针 I",
        "kind": "probe",
        "qty": 10,
        "credits": 3000,
        "lp": 3,
        "limit": 5,
        "rep": 0,
        "permit": "none",
        "factionIds": [
          "federation",
          "abyssal_inst"
        ]
      },
      {
        "key": "enhanced_probe_ii",
        "name": "强化考古探针 II",
        "kind": "probe",
        "qty": 5,
        "credits": 16000,
        "lp": 16,
        "limit": 3,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "abyssal_inst"
        ]
      },
      {
        "key": "deep_probe_iii",
        "name": "深空考古探针 III",
        "kind": "probe",
        "qty": 3,
        "credits": 50000,
        "lp": 50,
        "limit": 2,
        "rep": 12600,
        "permit": "low",
        "factionIds": [
          "abyssal_inst"
        ]
      },
      {
        "key": "booster:shield_recharge_n",
        "name": "护盾回充液·普通",
        "kind": "booster",
        "qty": 5,
        "credits": 6000,
        "lp": 6,
        "limit": 3,
        "rep": 600,
        "permit": "none",
        "factionIds": [
          "bounty_league",
          "blood"
        ]
      },
      {
        "key": "booster:armor_nano_n",
        "name": "装甲纳米修复剂·普通",
        "kind": "booster",
        "qty": 5,
        "credits": 6000,
        "lp": 6,
        "limit": 3,
        "rep": 600,
        "permit": "none",
        "factionIds": [
          "blood"
        ]
      },
      {
        "key": "booster:structure_gel_n",
        "name": "结构再生胶·普通",
        "kind": "booster",
        "qty": 5,
        "credits": 10000,
        "lp": 10,
        "limit": 3,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "blood"
        ]
      },
      {
        "key": "booster:laser_coolant_n",
        "name": "激光炮冷却剂·普通",
        "kind": "booster",
        "qty": 5,
        "credits": 6000,
        "lp": 6,
        "limit": 3,
        "rep": 600,
        "permit": "none",
        "factionIds": [
          "bounty_league",
          "angel"
        ]
      },
      {
        "key": "booster:missile_catalyst_n",
        "name": "导弹燃烧催化剂·普通",
        "kind": "booster",
        "qty": 5,
        "credits": 6000,
        "lp": 6,
        "limit": 3,
        "rep": 600,
        "permit": "none",
        "factionIds": [
          "bounty_league",
          "angel"
        ]
      },
      {
        "key": "booster:cannon_booster_n",
        "name": "火炮增压药·普通",
        "kind": "booster",
        "qty": 5,
        "credits": 6000,
        "lp": 6,
        "limit": 3,
        "rep": 600,
        "permit": "none",
        "factionIds": [
          "bounty_league",
          "angel"
        ]
      },
      {
        "key": "booster:relic_solver_n",
        "name": "遗迹解析液·普通",
        "kind": "booster",
        "qty": 5,
        "credits": 6000,
        "lp": 6,
        "limit": 3,
        "rep": 600,
        "permit": "none",
        "factionIds": [
          "abyssal_inst"
        ]
      },
      {
        "key": "booster:artifact_tracer_n",
        "name": "文物示踪剂·普通",
        "kind": "booster",
        "qty": 5,
        "credits": 10000,
        "lp": 10,
        "limit": 3,
        "rep": 3800,
        "permit": "none",
        "factionIds": [
          "abyssal_inst"
        ]
      },
      {
        "key": "booster:high_temp_flux_n",
        "name": "高温助熔剂·普通",
        "kind": "booster",
        "qty": 5,
        "credits": 6000,
        "lp": 6,
        "limit": 3,
        "rep": 600,
        "permit": "none",
        "factionIds": [
          "mining_guild",
          "salvage_union"
        ]
      },
      {
        "key": "booster:assembly_coordinator_n",
        "name": "装配协调剂·普通",
        "kind": "booster",
        "qty": 5,
        "credits": 6000,
        "lp": 6,
        "limit": 3,
        "rep": 600,
        "permit": "none",
        "factionIds": [
          "settlers",
          "fed_navy"
        ]
      }
    ]
  };
  root.NSK = root.NSK || {};
  root.NSK.Data = root.NSK.Data || {};
  root.NSK.Data.Supply = SUPPLY;
})(typeof self !== "undefined" ? self : this);
