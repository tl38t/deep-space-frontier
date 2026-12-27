// ================================================================
// 深空星疆 —— Data.IconMap：产物图标解析（唯一出口）
// 来源：1 代 EVE-IDLE js/systems/production.js 的 *_ICON_ASSETS 映射表（按中文显示名），
//   逐条过滤为本作 assets/icons 下确实存在的文件（生成时校验过存在性），因此
//   BY_NAME 里每一条都必然能取到图。本作改名的装备走 ALIAS 前缀替换；
//   本作原创（先驱系列 / 三势力 X 型旗舰级）走 KEYWORD → cat|slot 兜底。
// 铁律：内部键 ASCII；此处 key 是显示名，仅用于图标查表，不参与存档。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Data = window.NSK.Data || {};
    window.NSK.Data.IconMap = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Data = root.NSK.Data || {};
    root.NSK.Data.IconMap = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // 1 代显示名 → 图标相对路径（仅含本作实际存在的文件）
  const BY_NAME = {
    "T1同位素标记打捞臂": "assets/icons/industrial-support/T1同位素标记打捞臂-t1-isotope-marking-salvage-arm.webp",
    "T1无人机控制单元": "assets/icons/drone-links/T1无人机控制单元-t1-drone-control-unit.webp",
    "T1气云采集器": "assets/icons/mining-equipment/T1气云采集器-t1-gas-harvester.webp",
    "T1采气提升器": "assets/icons/industrial-support/T1采气提升器-t1-gas-yield-booster.webp",
    "T1采矿提升器": "assets/icons/industrial-support/T1采矿提升器-t1-mining-yield-booster.webp",
    "T1采矿激光器": "assets/icons/mining-equipment/T1采矿激光器-t1-mining-laser.webp",
    "中型同位素标记打捞臂": "assets/icons/industrial-support/中型同位素标记打捞臂-medium-isotope-marking-salvage-arm.webp",
    "中型射弹炮 I": "assets/icons/ship-weapons/中型射弹炮 I-medium-projectile-cannon-i.webp",
    "中型护盾回充器 I": "assets/icons/defense-repair/中型护盾回充器-I-medium-shield-booster-i.webp",
    "中型损伤控制单元 I": "assets/icons/defense-repair/中型损伤控制单元-I-medium-damage-control-unit-i.webp",
    "中型气云采集器": "assets/icons/mining-equipment/中型气云采集器-medium-gas-harvester.webp",
    "中型激光炮 I": "assets/icons/ship-weapons/中型激光炮 I-medium-laser-cannon-i.webp",
    "中型结构修理器 I": "assets/icons/defense-repair/中型结构修理器-I-medium-structure-repairer-i.webp",
    "中型装甲维修器 I": "assets/icons/defense-repair/中型装甲维修器-I-medium-armor-repairer-i.webp",
    "中型采气提升器": "assets/icons/industrial-support/中型采气提升器-medium-gas-yield-booster.webp",
    "中型采矿提升器": "assets/icons/industrial-support/中型采矿提升器-medium-mining-yield-booster.webp",
    "中型采矿激光器": "assets/icons/mining-equipment/中型采矿激光器-medium-mining-laser.webp",
    "伴生气云采集改装件 I": "assets/icons/ship-rigs/伴生气云采集改装件-I-gas-yield-rig-i.webp",
    "伴生气云采集改装件 II": "assets/icons/ship-rigs/伴生气云采集改装件-II-gas-yield-rig-ii.webp",
    "伴生气云采集改装件 III": "assets/icons/ship-rigs/伴生气云采集改装件-III-gas-yield-rig-iii.webp",
    "伴生气云采集改装件 IV": "assets/icons/ship-rigs/伴生气云采集改装件-IV-gas-yield-rig-iv.webp",
    "伴生气云采集改装件 V": "assets/icons/ship-rigs/伴生气云采集改装件-V-gas-yield-rig-v.webp",
    "伴生矿物采集改装件 I": "assets/icons/ship-rigs/伴生矿物采集改装件-I-mineral-yield-rig-i.webp",
    "伴生矿物采集改装件 II": "assets/icons/ship-rigs/伴生矿物采集改装件-II-mineral-yield-rig-ii.webp",
    "伴生矿物采集改装件 III": "assets/icons/ship-rigs/伴生矿物采集改装件-III-mineral-yield-rig-iii.webp",
    "伴生矿物采集改装件 IV": "assets/icons/ship-rigs/伴生矿物采集改装件-IV-mineral-yield-rig-iv.webp",
    "伴生矿物采集改装件 V": "assets/icons/ship-rigs/伴生矿物采集改装件-V-mineral-yield-rig-v.webp",
    "信号稳定器 I": "assets/icons/archaeology-equipment/信号稳定器-I-signal-stabilizer-i.webp",
    "信号稳定器 II": "assets/icons/archaeology-equipment/信号稳定器-II-signal-stabilizer-ii.webp",
    "信号稳定器 III": "assets/icons/archaeology-equipment/信号稳定器-III-signal-stabilizer-iii.webp",
    "信号稳定器 IV": "assets/icons/archaeology-equipment/信号稳定器-IV-signal-stabilizer-iv.webp",
    "信号稳定器 V": "assets/icons/archaeology-equipment/信号稳定器-V-signal-stabilizer-v.webp",
    "先驱信号稳定器 V": "assets/icons/archaeology-equipment/先驱信号稳定器-V-pioneer-signal-stabilizer-v.webp",
    "先驱文物译码器 V": "assets/icons/archaeology-equipment/先驱文物译码器-V-pioneer-artifact-decoder-v.webp",
    "先驱遗迹分析仪 V": "assets/icons/archaeology-equipment/先驱遗迹分析仪-V-pioneer-relic-analyzer-v.webp",
    "冶炼速度改装件 I": "assets/icons/ship-rigs/冶炼速度改装件-I-smelting-speed-rig-i.webp",
    "冶炼速度改装件 II": "assets/icons/ship-rigs/冶炼速度改装件-II-smelting-speed-rig-ii.webp",
    "冶炼速度改装件 III": "assets/icons/ship-rigs/冶炼速度改装件-III-smelting-speed-rig-iii.webp",
    "冶炼速度改装件 IV": "assets/icons/ship-rigs/冶炼速度改装件-IV-smelting-speed-rig-iv.webp",
    "冶炼速度改装件 V": "assets/icons/ship-rigs/冶炼速度改装件-V-smelting-speed-rig-v.webp",
    "动力控制核心": "assets/icons/ship-components/动力控制核心-power-control-core.webp",
    "协同无人机指挥链路": "assets/icons/drone-links/协同无人机指挥链路-cooperative-drone-command-link.webp",
    "反应加速介质·传奇": "assets/icons/boosters/反应加速介质·传奇-reaction-acceleration-medium-legendary.webp",
    "反应加速介质·普通": "assets/icons/boosters/反应加速介质·普通-reaction-acceleration-medium-standard.webp",
    "反应加速介质·精工": "assets/icons/boosters/反应加速介质·精工-reaction-acceleration-medium-refined.webp",
    "反应链增殖剂·传奇": "assets/icons/boosters/反应链增殖剂·传奇-reaction-chain-proliferator-legendary.webp",
    "反应链增殖剂·普通": "assets/icons/boosters/反应链增殖剂·普通-reaction-chain-proliferator-standard.webp",
    "反应链增殖剂·精工": "assets/icons/boosters/反应链增殖剂·精工-reaction-chain-proliferator-refined.webp",
    "复原强化考古探针 II": "assets/icons/probes/复原强化考古探针-II-restored-enhanced-archaeological-probe-ii.webp",
    "复原深空考古探针 III": "assets/icons/probes/复原深空考古探针-III-restored-deep-space-archaeological-probe-iii.webp",
    "外接大型精炼泵": "assets/icons/industrial-specialty/外接大型精炼泵-external-large-refinery-pump.webp",
    "大型同位素标记打捞臂": "assets/icons/industrial-support/大型同位素标记打捞臂-large-isotope-marking-salvage-arm.webp",
    "大型射弹炮 I": "assets/icons/ship-weapons/大型射弹炮 I-large-projectile-cannon-i.webp",
    "大型护盾回充器 I": "assets/icons/defense-repair/大型护盾回充器-I-large-shield-booster-i.webp",
    "大型损伤控制单元 I": "assets/icons/defense-repair/大型损伤控制单元-I-large-damage-control-unit-i.webp",
    "大型气云采集器": "assets/icons/mining-equipment/大型气云采集器-large-gas-harvester.webp",
    "大型激光炮 I": "assets/icons/ship-weapons/大型激光炮 I-large-laser-cannon-i.webp",
    "大型结构修理器 I": "assets/icons/defense-repair/大型结构修理器-I-large-structure-repairer-i.webp",
    "大型装甲维修器 I": "assets/icons/defense-repair/大型装甲维修器-I-large-armor-repairer-i.webp",
    "大型采气提升器": "assets/icons/industrial-support/大型采气提升器-large-gas-yield-booster.webp",
    "大型采矿提升器": "assets/icons/industrial-support/大型采矿提升器-large-mining-yield-booster.webp",
    "大型采矿激光器": "assets/icons/mining-equipment/大型采矿激光器-large-mining-laser.webp",
    "富勒烯成核剂·传奇": "assets/icons/boosters/富勒烯成核剂·传奇-fullerene-nucleation-agent-legendary.webp",
    "富勒烯成核剂·普通": "assets/icons/boosters/富勒烯成核剂·普通-fullerene-nucleation-agent-standard.webp",
    "富勒烯成核剂·精工": "assets/icons/boosters/富勒烯成核剂·精工-fullerene-nucleation-agent-refined.webp",
    "富矿共振催化剂·传奇": "assets/icons/boosters/富矿共振催化剂·传奇-ore-resonance-catalyst-legendary.webp",
    "富矿共振催化剂·普通": "assets/icons/boosters/富矿共振催化剂·普通-ore-resonance-catalyst-standard.webp",
    "富矿共振催化剂·精工": "assets/icons/boosters/富矿共振催化剂·精工-ore-resonance-catalyst-refined.webp",
    "导弹": "assets/icons/ammunition/导弹-missile.webp",
    "导弹燃烧催化剂·传奇": "assets/icons/boosters/导弹燃烧催化剂·传奇-missile-combustion-catalyst-legendary.webp",
    "导弹燃烧催化剂·普通": "assets/icons/boosters/导弹燃烧催化剂·普通-missile-combustion-catalyst-standard.webp",
    "导弹燃烧催化剂·精工": "assets/icons/boosters/导弹燃烧催化剂·精工-missile-combustion-catalyst-refined.webp",
    "小型射弹炮 I": "assets/icons/ship-weapons/小型射弹炮 I-small-projectile-cannon-i.webp",
    "小型护盾回充器 I": "assets/icons/defense-repair/小型护盾回充器-I-small-shield-booster-i.webp",
    "小型护盾扩展": "assets/icons/defense-repair/小型护盾扩展-small-shield-extender.webp",
    "小型损伤控制单元 I": "assets/icons/defense-repair/小型损伤控制单元-I-small-damage-control-unit-i.webp",
    "小型激光炮 I": "assets/icons/ship-weapons/小型激光炮 I-small-laser-cannon-i.webp",
    "小型结构修理器 I": "assets/icons/defense-repair/小型结构修理器-I-small-structure-repairer-i.webp",
    "小型装甲维修器 I": "assets/icons/defense-repair/小型装甲维修器-I-small-armor-repairer-i.webp",
    "巡洋舰动力控制核心": "assets/icons/ship-components/巡洋舰动力控制核心-cruiser-power-control-core.webp",
    "巡洋舰综合舰体组件": "assets/icons/ship-components/巡洋舰综合舰体组件-cruiser-integrated-hull-component.webp",
    "巡洋舰舰船功能组件": "assets/icons/ship-components/巡洋舰舰船功能组件-cruiser-functional-system-component.webp",
    "巡航导弹发射器 I": "assets/icons/ship-weapons/巡航导弹发射器 I-cruise-missile-launcher-i.webp",
    "强化燃料单元": "assets/icons/consumables/强化燃料单元-reinforced-fuel-cell.webp",
    "强化考古探针 II": "assets/icons/probes/强化考古探针-II-enhanced-archaeological-probe-ii.webp",
    "战列舰动力控制核心": "assets/icons/ship-components/战列舰动力控制核心-battleship-power-control-core.webp",
    "战列舰综合舰体组件": "assets/icons/ship-components/战列舰综合舰体组件-battleship-integrated-hull-component.webp",
    "战列舰舰船功能组件": "assets/icons/ship-components/战列舰舰船功能组件-battleship-functional-system-component.webp",
    "扫描强度改装件 I": "assets/icons/ship-rigs/扫描强度改装件-I-scan-strength-rig-i.webp",
    "扫描强度改装件 II": "assets/icons/ship-rigs/扫描强度改装件-II-scan-strength-rig-ii.webp",
    "扫描强度改装件 III": "assets/icons/ship-rigs/扫描强度改装件-III-scan-strength-rig-iii.webp",
    "扫描强度改装件 IV": "assets/icons/ship-rigs/扫描强度改装件-IV-scan-strength-rig-iv.webp",
    "扫描强度改装件 V": "assets/icons/ship-rigs/扫描强度改装件-V-scan-strength-rig-v.webp",
    "技能超载催化器·传奇": "assets/icons/boosters/技能超载催化器·传奇-skill-overload-catalyst-legendary.webp",
    "技能超载催化器·普通": "assets/icons/boosters/技能超载催化器·普通-skill-overload-catalyst-standard.webp",
    "技能超载催化器·精工": "assets/icons/boosters/技能超载催化器·精工-skill-overload-catalyst-refined.webp",
    "护盾回充液·传奇": "assets/icons/boosters/护盾回充液·传奇-shield-recharge-fluid-legendary.webp",
    "护盾回充液·普通": "assets/icons/boosters/护盾回充液·普通-shield-recharge-fluid-standard.webp",
    "护盾回充液·精工": "assets/icons/boosters/护盾回充液·精工-shield-recharge-fluid-refined.webp",
    "护盾容量改装件 I": "assets/icons/ship-rigs/护盾容量改装件-I-shield-capacity-rig-i.webp",
    "护盾容量改装件 II": "assets/icons/ship-rigs/护盾容量改装件-II-shield-capacity-rig-ii.webp",
    "护盾容量改装件 III": "assets/icons/ship-rigs/护盾容量改装件-III-shield-capacity-rig-iii.webp",
    "护盾容量改装件 IV": "assets/icons/ship-rigs/护盾容量改装件-IV-shield-capacity-rig-iv.webp",
    "护盾容量改装件 V": "assets/icons/ship-rigs/护盾容量改装件-V-shield-capacity-rig-v.webp",
    "文物示踪剂·传奇": "assets/icons/boosters/文物示踪剂·传奇-artifact-tracer-legendary.webp",
    "文物示踪剂·普通": "assets/icons/boosters/文物示踪剂·普通-artifact-tracer-standard.webp",
    "文物示踪剂·精工": "assets/icons/boosters/文物示踪剂·精工-artifact-tracer-refined.webp",
    "文物译码器 I": "assets/icons/archaeology-equipment/文物译码器-I-artifact-decoder-i.webp",
    "文物译码器 II": "assets/icons/archaeology-equipment/文物译码器-II-artifact-decoder-ii.webp",
    "文物译码器 III": "assets/icons/archaeology-equipment/文物译码器-III-artifact-decoder-iii.webp",
    "文物译码器 IV": "assets/icons/archaeology-equipment/文物译码器-IV-artifact-decoder-iv.webp",
    "文物译码器 V": "assets/icons/archaeology-equipment/文物译码器-V-artifact-decoder-v.webp",
    "旗舰动力控制核心": "assets/icons/ship-components/旗舰动力控制核心-capital-power-control-core.webp",
    "旗舰同位素标记打捞核心": "assets/icons/industrial-support/旗舰同位素标记打捞核心-capital-isotope-marking-salvage-core.webp",
    "旗舰无人机指挥核心": "assets/icons/drone-links/旗舰无人机指挥核心-capital-drone-command-core.webp",
    "旗舰气云采集器": "assets/icons/mining-equipment/旗舰气云采集器-capital-gas-harvester.webp",
    "旗舰级巡航导弹阵列 I": "assets/icons/ship-weapons/旗舰级巡航导弹阵列 I-capital-cruise-missile-array-i.webp",
    "旗舰级护盾回充阵列 I": "assets/icons/defense-repair/旗舰级护盾回充阵列-I-capital-shield-booster-array-i.webp",
    "旗舰级损伤控制阵列 I": "assets/icons/defense-repair/旗舰级损伤控制阵列-I-capital-damage-control-array-i.webp",
    "旗舰级攻城射弹炮 I": "assets/icons/ship-weapons/旗舰级攻城射弹炮 I-capital-siege-projectile-cannon-i.webp",
    "旗舰级结构修复阵列 I": "assets/icons/defense-repair/旗舰级结构修复阵列-I-capital-structure-repair-array-i.webp",
    "旗舰级聚焦激光炮 I": "assets/icons/ship-weapons/旗舰级聚焦激光炮 I-capital-focused-laser-cannon-i.webp",
    "旗舰级装甲维修阵列 I": "assets/icons/defense-repair/旗舰级装甲维修阵列-I-capital-armor-repair-array-i.webp",
    "旗舰综合舰体组件": "assets/icons/ship-components/旗舰综合舰体组件-capital-integrated-hull-component.webp",
    "旗舰舰船功能组件": "assets/icons/ship-components/旗舰舰船功能组件-capital-functional-system-component.webp",
    "旗舰采气提升核心": "assets/icons/industrial-support/旗舰采气提升核心-capital-gas-yield-core.webp",
    "旗舰采矿提升核心": "assets/icons/industrial-support/旗舰采矿提升核心-capital-mining-yield-core.webp",
    "旗舰采矿激光器": "assets/icons/mining-equipment/旗舰采矿激光器-capital-mining-laser.webp",
    "星骸钛晶": "assets/icons/titan-materials/星骸钛晶-starward-titanium-crystal.webp",
    "晶格增殖剂·传奇": "assets/icons/boosters/晶格增殖剂·传奇-lattice-proliferation-agent-legendary.webp",
    "晶格增殖剂·普通": "assets/icons/boosters/晶格增殖剂·普通-lattice-proliferation-agent-standard.webp",
    "晶格增殖剂·精工": "assets/icons/boosters/晶格增殖剂·精工-lattice-proliferation-agent-refined.webp",
    "暗流体精炼泵": "assets/icons/industrial-specialty/暗流体精炼泵-dark-fluid-refinery-pump.webp",
    "标准燃料单元": "assets/icons/consumables/标准燃料单元-standard-fuel-cell.webp",
    "标准考古探针 I": "assets/icons/probes/标准考古探针-I-standard-archaeological-probe-i.webp",
    "气云流变剂·传奇": "assets/icons/boosters/气云流变剂·传奇-gas-cloud-rheology-agent-legendary.webp",
    "气云流变剂·普通": "assets/icons/boosters/气云流变剂·普通-gas-cloud-rheology-agent-standard.webp",
    "气云流变剂·精工": "assets/icons/boosters/气云流变剂·精工-gas-cloud-rheology-agent-refined.webp",
    "深层先驱遗迹探针 IV": "assets/icons/probes/深层先驱遗迹探针-IV-deep-layer-pioneer-ruins-probe-iv.webp",
    "深空无人机指挥链路": "assets/icons/drone-links/深空无人机指挥链路-deep-space-drone-command-link.webp",
    "深空考古探针 III": "assets/icons/probes/深空考古探针-III-deep-space-archaeological-probe-iii.webp",
    "激光晶体弹药": "assets/icons/ammunition/激光晶体弹药-laser-crystal-ammunition.webp",
    "激光炮冷却剂·传奇": "assets/icons/boosters/激光炮冷却剂·传奇-laser-cannon-coolant-legendary.webp",
    "激光炮冷却剂·普通": "assets/icons/boosters/激光炮冷却剂·普通-laser-cannon-coolant-standard.webp",
    "激光炮冷却剂·精工": "assets/icons/boosters/激光炮冷却剂·精工-laser-cannon-coolant-refined.webp",
    "火炮增压药·传奇": "assets/icons/boosters/火炮增压药·传奇-cannon-pressure-booster-legendary.webp",
    "火炮增压药·普通": "assets/icons/boosters/火炮增压药·普通-cannon-pressure-booster-standard.webp",
    "火炮增压药·精工": "assets/icons/boosters/火炮增压药·精工-cannon-pressure-booster-refined.webp",
    "炮台弹药": "assets/icons/ammunition/炮台弹药-turret-ammunition.webp",
    "熔虚晶体": "assets/icons/titan-materials/熔虚晶体-meltvoid-crystal.webp",
    "环站信号稳定器 II": "assets/icons/archaeology-equipment/环站信号稳定器-II-station-signal-stabilizer-ii.webp",
    "电容回充改装件 I": "assets/icons/ship-rigs/电容回充改装件-I-capacitor-recharge-rig-i.webp",
    "电容回充改装件 II": "assets/icons/ship-rigs/电容回充改装件-II-capacitor-recharge-rig-ii.webp",
    "电容回充改装件 III": "assets/icons/ship-rigs/电容回充改装件-III-capacitor-recharge-rig-iii.webp",
    "电容回充改装件 IV": "assets/icons/ship-rigs/电容回充改装件-IV-capacitor-recharge-rig-iv.webp",
    "电容回充改装件 V": "assets/icons/ship-rigs/电容回充改装件-V-capacitor-recharge-rig-v.webp",
    "相位铱核": "assets/icons/titan-materials/相位铱核-phase-iridium-core.webp",
    "矿物同化注入器": "assets/icons/industrial-injectors/矿物同化注入器-standard-mineral-assimilation-injector.webp",
    "矿物同化注入器·节点型": "assets/icons/industrial-injectors/矿物同化注入器·节点型-sansha-node-mineral-injector.webp",
    "神经训练催化器·传奇": "assets/icons/boosters/神经训练催化器·传奇-neural-training-catalyst-legendary.webp",
    "神经训练催化器·普通": "assets/icons/boosters/神经训练催化器·普通-neural-training-catalyst-standard.webp",
    "神经训练催化器·精工": "assets/icons/boosters/神经训练催化器·精工-neural-training-catalyst-refined.webp",
    "神经训练改装件 I": "assets/icons/ship-rigs/神经训练改装件-I-neural-training-rig-i.webp",
    "神经训练改装件 II": "assets/icons/ship-rigs/神经训练改装件-II-neural-training-rig-ii.webp",
    "神经训练改装件 III": "assets/icons/ship-rigs/神经训练改装件-III-neural-training-rig-iii.webp",
    "神经训练改装件 IV": "assets/icons/ship-rigs/神经训练改装件-IV-neural-training-rig-iv.webp",
    "神经训练改装件 V": "assets/icons/ship-rigs/神经训练改装件-V-neural-training-rig-v.webp",
    "禁区遗迹分析仪 IV": "assets/icons/archaeology-equipment/禁区遗迹分析仪-IV-forbidden-zone-relic-analyzer-iv.webp",
    "精密配给剂·传奇": "assets/icons/boosters/精密配给剂·传奇-precision-rationing-agent-legendary.webp",
    "精密配给剂·普通": "assets/icons/boosters/精密配给剂·普通-precision-rationing-agent-standard.webp",
    "精密配给剂·精工": "assets/icons/boosters/精密配给剂·精工-precision-rationing-agent-refined.webp",
    "纳米维修膏": "assets/icons/consumables/纳米维修膏-nano-repair-paste.webp",
    "纳米采掘润滑剂·传奇": "assets/icons/boosters/纳米采掘润滑剂·传奇-mining-nanofriction-lubricant-legendary.webp",
    "纳米采掘润滑剂·普通": "assets/icons/boosters/纳米采掘润滑剂·普通-mining-nanofriction-lubricant-standard.webp",
    "纳米采掘润滑剂·精工": "assets/icons/boosters/纳米采掘润滑剂·精工-mining-nanofriction-lubricant-refined.webp",
    "结构再生胶·传奇": "assets/icons/boosters/结构再生胶·传奇-structure-regeneration-gel-legendary.webp",
    "结构再生胶·普通": "assets/icons/boosters/结构再生胶·普通-structure-regeneration-gel-standard.webp",
    "结构再生胶·精工": "assets/icons/boosters/结构再生胶·精工-structure-regeneration-gel-refined.webp",
    "结构容量改装件 I": "assets/icons/ship-rigs/结构容量改装件-I-structure-capacity-rig-i.webp",
    "结构容量改装件 II": "assets/icons/ship-rigs/结构容量改装件-II-structure-capacity-rig-ii.webp",
    "结构容量改装件 III": "assets/icons/ship-rigs/结构容量改装件-III-structure-capacity-rig-iii.webp",
    "结构容量改装件 IV": "assets/icons/ship-rigs/结构容量改装件-IV-structure-capacity-rig-iv.webp",
    "结构容量改装件 V": "assets/icons/ship-rigs/结构容量改装件-V-structure-capacity-rig-v.webp",
    "综合舰体组件": "assets/icons/ship-components/综合舰体组件-integrated-hull-component.webp",
    "考古干扰缩短改装件 I": "assets/icons/ship-rigs/考古干扰缩短改装件-I-archaeology-interference-rig-i.webp",
    "考古干扰缩短改装件 II": "assets/icons/ship-rigs/考古干扰缩短改装件-II-archaeology-interference-rig-ii.webp",
    "考古干扰缩短改装件 III": "assets/icons/ship-rigs/考古干扰缩短改装件-III-archaeology-interference-rig-iii.webp",
    "考古干扰缩短改装件 IV": "assets/icons/ship-rigs/考古干扰缩短改装件-IV-archaeology-interference-rig-iv.webp",
    "考古干扰缩短改装件 V": "assets/icons/ship-rigs/考古干扰缩短改装件-V-archaeology-interference-rig-v.webp",
    "聚焦相位激光弹": "assets/icons/ammunition/聚焦相位激光弹-focused-phase-laser-ammo.webp",
    "舰墓文物译码器 III": "assets/icons/archaeology-equipment/舰墓文物译码器-III-fleet-wreck-artifact-decoder-iii.webp",
    "舰船功能组件": "assets/icons/ship-components/舰船功能组件-ship-functional-system-component.webp",
    "苍穹劫团损伤控制单元": "assets/icons/defense-repair/苍穹劫团损伤控制单元-angel-cartel-damage-control-unit.webp",
    "苍穹劫团无人机指挥链路·破阵型": "assets/icons/drone-links/苍穹劫团无人机指挥链路·破阵型-angel-cartel-warbreaker-drone-link.webp",
    "苍穹劫团无人机指挥链路·终焉型": "assets/icons/drone-links/苍穹劫团无人机指挥链路·终焉型-angel-cartel-apocalypse-drone-link.webp",
    "苍穹劫团残骸打捞注入器·前哨型": "assets/icons/industrial-injectors/苍穹劫团残骸打捞注入器·前哨型-angel-cartel-outpost-salvage-injector.webp",
    "苍穹劫团气体同化注入器·前哨型": "assets/icons/industrial-injectors/苍穹劫团气体同化注入器·前哨型-angel-cartel-outpost-gas-injector.webp",
    "苍穹劫团矿物同化注入器·前哨型": "assets/icons/industrial-injectors/苍穹劫团矿物同化注入器·前哨型-angel-cartel-outpost-mineral-injector.webp",
    "苍穹劫团考古探针·掠空型": "assets/icons/probes/苍穹劫团考古探针-掠空型-skybreak-marauders-sky-skimming-probe.webp",
    "苍穹劫团考古探针·掠空型 抄本": "assets/icons/probe-blueprints/苍穹劫团考古探针·掠空型 抄本-angel-cartel-sky-skimmer-probe-blueprint-copy.webp",
    "苍穹劫团联合气云采集器": "assets/icons/mining-equipment/苍穹劫团联合气云采集器-angel-cartel-gas-harvester.webp",
    "苍穹劫团联合采矿激光器": "assets/icons/mining-equipment/苍穹劫团联合采矿激光器-angel-cartel-mining-laser.webp",
    "苍穹劫团采矿·气云采集器·终焉型": "assets/icons/industrial-specialty/苍穹劫团采矿·气云采集器·终焉型-angel-apocalypse-mining-gas-harvester.webp",
    "苍穹劫团采矿激光器·前哨型": "assets/icons/industrial-specialty/苍穹劫团采矿激光器·前哨型-angel-outpost-mining-laser.webp",
    "虚境裂流": "assets/icons/titan-materials/虚境裂流-voidrift-flux.webp",
    "装备总装协调剂·传奇": "assets/icons/boosters/装备总装协调剂·传奇-equipment-assembly-coordinator-legendary.webp",
    "装备总装协调剂·普通": "assets/icons/boosters/装备总装协调剂·普通-equipment-assembly-coordinator-standard.webp",
    "装备总装协调剂·精工": "assets/icons/boosters/装备总装协调剂·精工-equipment-assembly-coordinator-refined.webp",
    "装甲容量改装件 I": "assets/icons/ship-rigs/装甲容量改装件-I-armor-capacity-rig-i.webp",
    "装甲容量改装件 II": "assets/icons/ship-rigs/装甲容量改装件-II-armor-capacity-rig-ii.webp",
    "装甲容量改装件 III": "assets/icons/ship-rigs/装甲容量改装件-III-armor-capacity-rig-iii.webp",
    "装甲容量改装件 IV": "assets/icons/ship-rigs/装甲容量改装件-IV-armor-capacity-rig-iv.webp",
    "装甲容量改装件 V": "assets/icons/ship-rigs/装甲容量改装件-V-armor-capacity-rig-v.webp",
    "装甲纳米修复剂·传奇": "assets/icons/boosters/装甲纳米修复剂·传奇-armor-nano-repair-agent-legendary.webp",
    "装甲纳米修复剂·普通": "assets/icons/boosters/装甲纳米修复剂·普通-armor-nano-repair-agent-standard.webp",
    "装甲纳米修复剂·精工": "assets/icons/boosters/装甲纳米修复剂·精工-armor-nano-repair-agent-refined.webp",
    "装配协调剂·传奇": "assets/icons/boosters/装配协调剂·传奇-assembly-coordinator-legendary.webp",
    "装配协调剂·普通": "assets/icons/boosters/装配协调剂·普通-assembly-coordinator-standard.webp",
    "装配协调剂·精工": "assets/icons/boosters/装配协调剂·精工-assembly-coordinator-refined.webp",
    "赤誓仆从无人机指挥链路": "assets/icons/drone-links/赤誓仆从无人机指挥链路-crimson-covenant-servitor-drone-link.webp",
    "赤誓仆从无人机指挥链路·献祭型": "assets/icons/drone-links/赤誓仆从无人机指挥链路·献祭型-crimson-covenant-sacrificial-drone-link.webp",
    "赤誓教团损伤控制单元": "assets/icons/defense-repair/赤誓教团损伤控制单元-crimson-covenant-damage-control-unit.webp",
    "赤誓教团考古探针·血誓型": "assets/icons/probes/赤誓教团考古探针-血誓型-crimson-covenant-blood-oath-probe.webp",
    "赤誓教团考古探针·血誓型 抄本": "assets/icons/probe-blueprints/赤誓教团考古探针·血誓型 抄本-blood-raider-blood-oath-probe-blueprint-copy.webp",
    "赤誓残骸打捞注入器·枢纽型": "assets/icons/industrial-injectors/赤誓残骸打捞注入器·枢纽型-blood-raider-nexus-salvage-injector.webp",
    "赤誓残骸打捞注入器·终焉型": "assets/icons/industrial-injectors/赤誓残骸打捞注入器·终焉型-blood-raider-apocalypse-salvage-injector.webp",
    "赤誓气云采集器·铁血型": "assets/icons/industrial-specialty/赤誓气云采集器·铁血型-blood-raider-iron-gas-harvester.webp",
    "赤誓气体同化注入器·枢纽型": "assets/icons/industrial-injectors/赤誓气体同化注入器·枢纽型-blood-raider-nexus-gas-injector.webp",
    "赤誓矿物同化注入器·枢纽型": "assets/icons/industrial-injectors/赤誓矿物同化注入器·枢纽型-blood-raider-nexus-mineral-injector.webp",
    "赤誓矿物同化注入器·终焉型": "assets/icons/industrial-injectors/赤誓矿物同化注入器·终焉型-blood-raider-apocalypse-mineral-injector.webp",
    "赤誓采矿激光器·猎杀型": "assets/icons/industrial-specialty/赤誓采矿激光器·猎杀型-blood-raider-hunt-mining-laser.webp",
    "赫利昂冷凝气": "assets/icons/titan-materials/赫利昂冷凝气-helion-condensate.webp",
    "超级旗舰动力控制核心": "assets/icons/ship-components/超级旗舰动力控制核心-supercapital-power-control-core.webp",
    "超级旗舰综合舰体组件": "assets/icons/ship-components/超级旗舰综合舰体组件-supercapital-integrated-hull-component.webp",
    "超级旗舰舰船功能组件": "assets/icons/ship-components/超级旗舰舰船功能组件-supercapital-functional-system-component.webp",
    "超纯燃料单元": "assets/icons/consumables/超纯燃料单元-ultra-pure-fuel-cell.webp",
    "跃迁燃料": "assets/icons/consumables/跃迁燃料-warp-fuel.webp",
    "轻型导弹发射器 I": "assets/icons/ship-weapons/轻型导弹发射器 I-light-missile-launcher-i.webp",
    "边疆遗迹分析仪 I": "assets/icons/archaeology-equipment/边疆遗迹分析仪-I-frontier-relic-analyzer-i.webp",
    "遗迹分析仪 I": "assets/icons/archaeology-equipment/遗迹分析仪-I-ruins-analyzer-i.webp",
    "遗迹分析仪 II": "assets/icons/archaeology-equipment/遗迹分析仪-II-ruins-analyzer-ii.webp",
    "遗迹分析仪 III": "assets/icons/archaeology-equipment/遗迹分析仪-III-ruins-analyzer-iii.webp",
    "遗迹分析仪 IV": "assets/icons/archaeology-equipment/遗迹分析仪-IV-ruins-analyzer-iv.webp",
    "遗迹分析仪 V": "assets/icons/archaeology-equipment/遗迹分析仪-V-ruins-analyzer-v.webp",
    "遗迹解析液·传奇": "assets/icons/boosters/遗迹解析液·传奇-relic-solver-legendary.webp",
    "遗迹解析液·普通": "assets/icons/boosters/遗迹解析液·普通-relic-solver-standard.webp",
    "遗迹解析液·精工": "assets/icons/boosters/遗迹解析液·精工-relic-solver-refined.webp",
    "遗迹速掘改装件 I": "assets/icons/ship-rigs/遗迹速掘改装件-I-relic-excavation-rig-i.webp",
    "遗迹速掘改装件 II": "assets/icons/ship-rigs/遗迹速掘改装件-II-relic-excavation-rig-ii.webp",
    "遗迹速掘改装件 III": "assets/icons/ship-rigs/遗迹速掘改装件-III-relic-excavation-rig-iii.webp",
    "遗迹速掘改装件 IV": "assets/icons/ship-rigs/遗迹速掘改装件-IV-relic-excavation-rig-iv.webp",
    "遗迹速掘改装件 V": "assets/icons/ship-rigs/遗迹速掘改装件-V-relic-excavation-rig-v.webp",
    "采气速度改装件 I": "assets/icons/ship-rigs/采气速度改装件-I-gas-speed-rig-i.webp",
    "采气速度改装件 II": "assets/icons/ship-rigs/采气速度改装件-II-gas-speed-rig-ii.webp",
    "采气速度改装件 III": "assets/icons/ship-rigs/采气速度改装件-III-gas-speed-rig-iii.webp",
    "采气速度改装件 IV": "assets/icons/ship-rigs/采气速度改装件-IV-gas-speed-rig-iv.webp",
    "采气速度改装件 V": "assets/icons/ship-rigs/采气速度改装件-V-gas-speed-rig-v.webp",
    "采矿速度改装件 I": "assets/icons/ship-rigs/采矿速度改装件-I-mining-speed-rig-i.webp",
    "采矿速度改装件 II": "assets/icons/ship-rigs/采矿速度改装件-II-mining-speed-rig-ii.webp",
    "采矿速度改装件 III": "assets/icons/ship-rigs/采矿速度改装件-III-mining-speed-rig-iii.webp",
    "采矿速度改装件 IV": "assets/icons/ship-rigs/采矿速度改装件-IV-mining-speed-rig-iv.webp",
    "采矿速度改装件 V": "assets/icons/ship-rigs/采矿速度改装件-V-mining-speed-rig-v.webp",
    "重型同位素标记打捞臂": "assets/icons/industrial-support/重型同位素标记打捞臂-heavy-isotope-marking-salvage-arm.webp",
    "重型导弹发射器 I": "assets/icons/ship-weapons/重型导弹发射器 I-heavy-missile-launcher-i.webp",
    "重型气云采集器": "assets/icons/mining-equipment/重型气云采集器-heavy-gas-harvester.webp",
    "重型轨道弹药": "assets/icons/ammunition/重型轨道弹药-heavy-orbital-ammunition.webp",
    "重型采气提升器": "assets/icons/industrial-support/重型采气提升器-heavy-gas-yield-booster.webp",
    "重型采矿提升器": "assets/icons/industrial-support/重型采矿提升器-heavy-mining-yield-booster.webp",
    "重型采矿激光器": "assets/icons/mining-equipment/重型采矿激光器-heavy-mining-laser.webp",
    "银河联盟无人机指挥链路": "assets/icons/drone-links/银河联盟无人机指挥链路-galactic-alliance-drone-link.webp",
    "银河联盟无人机指挥链路蓝图": "assets/icons/equipment-blueprints/银河联盟无人机指挥链路蓝图-alliance-drone-command-link-blueprint.webp",
    "银河联盟残骸打捞注入器": "assets/icons/industrial-injectors/银河联盟残骸打捞注入器-galactic-alliance-salvage-injector.webp",
    "银河联盟残骸打捞注入器蓝图": "assets/icons/equipment-blueprints/银河联盟残骸打捞注入器蓝图-alliance-wreck-salvage-injector-blueprint.webp",
    "银河联盟气云采集器": "assets/icons/mining-equipment/银河联盟气云采集器-alliance-gas-harvester.webp",
    "银河联盟气云采集器蓝图": "assets/icons/equipment-blueprints/银河联盟气云采集器蓝图-alliance-gas-harvester-blueprint.webp",
    "银河联盟气体同化注入器": "assets/icons/industrial-injectors/银河联盟气体同化注入器-galactic-alliance-gas-injector.webp",
    "银河联盟气体同化注入器蓝图": "assets/icons/equipment-blueprints/银河联盟气体同化注入器蓝图-alliance-gas-assimilation-injector-blueprint.webp",
    "银河联盟矿物同化注入器": "assets/icons/industrial-injectors/银河联盟矿物同化注入器-galactic-alliance-mineral-injector.webp",
    "银河联盟矿物同化注入器蓝图": "assets/icons/equipment-blueprints/银河联盟矿物同化注入器蓝图-alliance-mineral-assimilation-injector-blueprint.webp",
    "银河联盟采矿激光器": "assets/icons/mining-equipment/银河联盟采矿激光器-alliance-mining-laser.webp",
    "银河联盟采矿激光器蓝图": "assets/icons/equipment-blueprints/银河联盟采矿激光器蓝图-alliance-mining-laser-blueprint.webp",
    "锻星合金": "assets/icons/titan-materials/锻星合金-forgestar-alloy.webp",
    "静默无人机指挥链路·前哨型": "assets/icons/drone-links/静默无人机指挥链路·前哨型-sansha-outpost-drone-link.webp",
    "静默残骸打捞注入器": "assets/icons/industrial-injectors/静默残骸打捞注入器-sansha-basic-wreck-salvage-injector.webp",
    "静默残骸打捞注入器·节点型": "assets/icons/industrial-injectors/静默残骸打捞注入器·节点型-sansha-node-salvage-injector.webp",
    "静默气云采集器·枢纽型": "assets/icons/industrial-specialty/静默气云采集器·枢纽型-sansha-nexus-gas-harvester.webp",
    "静默气体同化注入器": "assets/icons/industrial-injectors/静默气体同化注入器-sansha-basic-gas-assimilation-injector.webp",
    "静默气体同化注入器·节点型": "assets/icons/industrial-injectors/静默气体同化注入器·节点型-sansha-node-gas-injector.webp",
    "静默采矿激光器·破阵型": "assets/icons/industrial-specialty/静默采矿激光器·破阵型-sansha-war-mining-laser.webp",
    "静默集群气体同化注入器·终焉型": "assets/icons/industrial-injectors/静默集群气体同化注入器·终焉型-sansha-apocalypse-gas-injector.webp",
    "静默集群考古探针·同化型": "assets/icons/probes/静默集群考古探针-同化型-silent-assembly-assimilation-probe.webp",
    "静默集群考古探针·同化型 抄本": "assets/icons/probe-blueprints/静默集群考古探针·同化型 抄本-sansha-assimilation-probe-blueprint-copy.webp",
    "驱逐舰动力控制核心": "assets/icons/ship-components/驱逐舰动力控制核心-destroyer-power-control-core.webp",
    "驱逐舰综合舰体组件": "assets/icons/ship-components/驱逐舰综合舰体组件-destroyer-integrated-hull-component.webp",
    "驱逐舰舰船功能组件": "assets/icons/ship-components/驱逐舰舰船功能组件-destroyer-functional-system-component.webp",
    "高温助熔剂·传奇": "assets/icons/boosters/高温助熔剂·传奇-high-temperature-smelting-flux-legendary.webp",
    "高温助熔剂·普通": "assets/icons/boosters/高温助熔剂·普通-high-temperature-smelting-flux-standard.webp",
    "高温助熔剂·精工": "assets/icons/boosters/高温助熔剂·精工-high-temperature-smelting-flux-refined.webp",
    "高爆制导导弹": "assets/icons/ammunition/高爆制导导弹-high-explosive-guided-missile.webp",
    "高级无人机指挥链路": "assets/icons/drone-links/高级无人机指挥链路-advanced-drone-command-link.webp",
  };

  // 本作改名 → 1 代原名（前缀替换，命中即用）
  const ALIAS = [
    ["联邦拓殖公社", "银河联盟"],
    ["遗迹扫描仪", "遗迹分析仪"],
    ["同位素节流器", "电容回充改装件"],
  ];

  // 本作原创高阶装：按名称关键词取同类图
  const KEYWORD = [
    ["护盾回充阵列", "旗舰级护盾回充阵列 I"],
    ["装甲维修阵列", "旗舰级装甲维修阵列 I"],
    ["结构修复阵列", "旗舰级结构修复阵列 I"],
    ["聚焦激光炮", "旗舰级聚焦激光炮 I"],
    ["巡航导弹阵列", "旗舰级巡航导弹阵列 I"],
    ["攻城射弹炮", "旗舰级攻城射弹炮 I"],
  ];

  // 装备 cat|slot 兜底（每组合一张代表图，保证任何装备都有图）
  const FALLBACK = {
    "archaeology|high": "assets/icons/archaeology-equipment/遗迹分析仪-I-ruins-analyzer-i.webp",
    "archaeology|low": "assets/icons/archaeology-equipment/文物译码器-I-artifact-decoder-i.webp",
    "archaeology|mid": "assets/icons/archaeology-equipment/信号稳定器-I-signal-stabilizer-i.webp",
    "archaeology|rig": "assets/icons/ship-rigs/电容回充改装件-I-capacitor-recharge-rig-i.webp",
    "combat|high": "assets/icons/ship-weapons/小型激光炮 I-small-laser-cannon-i.webp",
    "combat|rig": "assets/icons/ship-rigs/护盾容量改装件-I-shield-capacity-rig-i.webp",
    "gas|high": "assets/icons/mining-equipment/T1气云采集器-t1-gas-harvester.webp",
    "gas|low": "assets/icons/industrial-support/T1采气提升器-t1-gas-yield-booster.webp",
    "gas|mid": "assets/icons/mining-equipment/T1气云采集器-t1-gas-harvester.webp",
    "industry|mid": "assets/icons/industrial-specialty/外接大型精炼泵-external-large-refinery-pump.webp",
    "industry|rig": "assets/icons/ship-rigs/采矿速度改装件-I-mining-speed-rig-i.webp",
    "mining|high": "assets/icons/mining-equipment/T1采矿激光器-t1-mining-laser.webp",
    "mining|low": "assets/icons/industrial-support/T1采矿提升器-t1-mining-yield-booster.webp",
    "mining|mid": "assets/icons/drone-links/T1无人机控制单元-t1-drone-control-unit.webp",
    "repair|low": "assets/icons/defense-repair/小型装甲维修器-I-small-armor-repairer-i.webp",
    "repair|mid": "assets/icons/defense-repair/小型护盾回充器-I-small-shield-booster-i.webp",
    "salvage|low": "assets/icons/industrial-support/T1同位素标记打捞臂-t1-isotope-marking-salvage-arm.webp",
    "shield|mid": "assets/icons/defense-repair/小型护盾扩展-small-shield-extender.webp",
    "training|rig": "assets/icons/ship-rigs/神经训练改装件-I-neural-training-rig-i.webp",
  };

  // 弹药配方 id → 图（T1 / T2 各自一张）
  const AMMO = {
    "mk_ammo_laser": "assets/icons/ammunition/激光晶体弹药-laser-crystal-ammunition.webp",
    "mk_ammo_missile": "assets/icons/ammunition/导弹-missile.webp",
    "mk_ammo_cannon": "assets/icons/ammunition/炮台弹药-turret-ammunition.webp",
    "mk_ammo_laser_t2": "assets/icons/ammunition/聚焦相位激光弹-focused-phase-laser-ammo.webp",
    "mk_ammo_missile_t2": "assets/icons/ammunition/高爆制导导弹-high-explosive-guided-missile.webp",
    "mk_ammo_cannon_t2": "assets/icons/ammunition/重型轨道弹药-heavy-orbital-ammunition.webp",
  };

  // 舰船中文名（去「蓝图」）→ 舰船蓝图图
  const SHIP = {
    "幽冥级": "assets/icons/ship-blueprints/幽冥级蓝图-nether-blueprint.webp",
    "幽构级": "assets/icons/ship-blueprints/幽构级蓝图-spectre-frame-blueprint.webp",
    "恒城级": "assets/icons/ship-blueprints/恒城级蓝图-eternal-fortress-blueprint.webp",
    "拓岩级": "assets/icons/ship-blueprints/拓岩级蓝图-rockbreaker-blueprint.webp",
    "捕云级": "assets/icons/ship-blueprints/捕云级蓝图-cloud-catcher-blueprint.webp",
    "星冕级": "assets/icons/ship-blueprints/星冕级蓝图-starcrown-blueprint.webp",
    "星矛级": "assets/icons/ship-blueprints/星矛级蓝图-star-spear-blueprint.webp",
    "暗影级": "assets/icons/ship-blueprints/暗影级蓝图-umbra-blueprint.webp",
    "猩红级": "assets/icons/ship-blueprints/猩红级蓝图-crimson-blueprint.webp",
    "疾风级": "assets/icons/ship-blueprints/疾风级蓝图-gale-blueprint.webp",
    "破晓级": "assets/icons/ship-blueprints/破晓级蓝图-dawnbreaker-blueprint.webp",
    "血刺级": "assets/icons/ship-blueprints/血刺级蓝图-bloodthorn-blueprint.webp",
    "裁决级": "assets/icons/ship-blueprints/裁决级蓝图-arbiter-blueprint.webp",
    "觅迹级": "assets/icons/ship-blueprints/觅迹级蓝图-tracefinder-blueprint.webp",
    "赤垒级": "assets/icons/ship-blueprints/赤垒级蓝图-crimson-bastion-blueprint.webp",
    "铁卫级": "assets/icons/ship-blueprints/铁卫级蓝图-iron-guard-blueprint.webp",
    "闪刃级": "assets/icons/ship-blueprints/闪刃级蓝图-flash-blade-blueprint.webp",
    "雷霆级": "assets/icons/ship-blueprints/雷霆级蓝图-thunder-blueprint.webp",
  };

  const equipment = typeof window !== "undefined" && window.NSK?.Data?.Equipment;
  const gearIcons = new Map((equipment ? equipment.all() : []).filter(e => e.img).map(e => [e.name, e.img]));
  function lookup(name) {
    if (gearIcons.has(name)) return gearIcons.get(name);
    if (!name) return null;
    if (BY_NAME[name]) return BY_NAME[name];
    for (let i = 0; i < KEYWORD.length; i++) {
      if (name.indexOf(KEYWORD[i][0]) >= 0 && BY_NAME[KEYWORD[i][1]]) return BY_NAME[KEYWORD[i][1]];
    }
    for (let i = 0; i < ALIAS.length; i++) {
      const a = ALIAS[i][0], b = ALIAS[i][1];
      if (name.indexOf(a) === 0) {
        const t = b + name.slice(a.length);
        if (BY_NAME[t]) return BY_NAME[t];
      }
    }
    return null;
  }

  // 装备：名称 → 别名 / 关键词 → cat|slot 兜底
  function forEquipment(eq) {
    if (!eq) return null;
    if (eq.img) return eq.img;
    const byName = lookup(eq.name);
    if (byName) return byName;
    return FALLBACK[(eq.cat || "") + "|" + (eq.slot || "")] || null;
  }

  function forAmmo(recipeId) { return AMMO[recipeId] || null; }

  // 舰船：先查中文名精确命中，未命中按舰级（1 护卫 … 7 泰坦）取表内同级代表图兜底
  function forShip(shipName, shipClass) {
    if (SHIP[shipName]) return SHIP[shipName];
    const pool = ["铁卫级", "疾风级", "闪刃级", "血刺级", "裁决级", "星矛级", "恒城级"];
    return SHIP[pool[Math.max(0, Math.min(6, (shipClass || 1) - 1))]] || SHIP["铁卫级"] || null;
  }

  // 统一 <img> 生成（空格/中文路径交给浏览器编码；懒加载避免一次性拉图）
  function img(p) {
    if (!p) return "";
    return "<img class=\"wb-ic-img\" src=\"" + p + "\" alt=\"\" loading=\"lazy\" decoding=\"async\" draggable=\"false\">";
  }

  return { BY_NAME, AMMO, SHIP, FALLBACK, lookup, forEquipment, forAmmo, forShip, img };
});
