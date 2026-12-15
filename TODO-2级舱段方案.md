# 2 级舱段方案（势力进化 → 制造件）

> 2026-12-12 · 用户指令：「这个势力舱段，不要做成这种升级，也改成制造，现在设计的这些就作为 2 级舱段，
> 在总装船坞制造，按照 1 代的 2 级附属建筑标定」
> 状态：**2026-12-12 已实装**（P0 全做完 + P1 的迁移与断言；实装记录见文末 §十，含 3 处与初稿的偏离）

---

## 一、现状诊断（要拆掉的东西）

现在「势力进化」是挂在**已有舱段实例**上的三级改造，不是制造件：

| 环节 | 位置 | 现状 |
|---|---|---|
| 数据 | `game/js/data/module-evolution.js:35-90` | `MAX_LEVEL=3`；三条路线 study/speed/yield，每条 3 档 `steps[{lp,bp/he_gas/ni_alloy,sec}]` |
| 状态 | `state.base.modules.evolutions = { moduleId: {branch, level} }` | 按**实例 id** 记，不按类型 |
| 开工 | `game/js/engine/module-evolution.js:226` `upgrade()` | 扣 lp/材料 → push 进 `moduleQueue`，项带 `kind:"evolution"` |
| 结算 | `game/js/engine/production.js:701` | 队列完成回调 `finish()`，写回 `evolutions` |
| UI | `game/js/ui/app.js:2218` `evolutionPanel()` | 三张卡片 + 「回退到 Lv.0（不返还资源）」 |
| 效果 | `engine/module-evolution.js:117-174` | `xpMultOfMember` / `refineSpeedMult` / `refineYieldMult`，全部读 `evolutions` |

三条路线原值（`data/module-evolution.js`）：

| 路线 | 适用类型 | 效果/级 | 门禁 | 三档成本 |
|---|---|---|---|---|
| 研习型 `study` | smelt / manufacture / invent / equip / booster / habitat | 对应技能经验 +15% | 崇敬 12600 | lp 50/110/200 + bp 2/4/7 |
| 速炼环 `speed` | smelt | 精炼耗时 ×0.95 | 尊敬 3800 | lp 45/100/180 + he_gas 12/26/44 |
| 富矿精炼环 `yield` | smelt | 矿材产量 +8% | 友善 600 | lp 40/90/160 + ni_alloy 20/50/90 |

---

## 二、目标形态

**2 级舱段 = 独立的舱段类型，在总装船坞造出来，装到同一个格子里就生效。**
拆掉「装上后再升级」这层，也拆掉 lp/蓝图/声望那一套（那是 1 代草稿，不是 Lv2 建筑的成本结构）。

关系是**替代**而不是叠加：2 级舱段占它自己那一格，功能 = 1 级功能 + 势力加成。
场上 1 级与 2 级可以并存（格子够的话），但**同一个加成只取一次**（沿用现有「取最高不连乘」规则）。

### 清单：8 型

内部 id 统一 `<basetype>2_<branch>`（全 ASCII）。显示名沿用原设计。

| # | 内部 id | 显示名 | 基础类型 | 分支 | 效果（见 §四） | 本体档（决定星币） |
|---|---|---|---|---|---|---|
| 1 | `smelt2_study` | 研习精炼环 | smelt | study | 精炼技能经验 +30% | 中型 |
| 2 | `smelt2_speed` | 速炼环 | smelt | speed | 精炼耗时 ×0.90 | 中型 |
| 3 | `smelt2_yield` | 富矿精炼环 | smelt | yield | 矿材产出 +16% | 中型 |
| 4 | `manufacture2_study` | 研习总装船坞 | manufacture | study | 制造技能经验 +30% | 重型 |
| 5 | `invent2_study` | 研习科研舱 | invent | study | 科研技能经验 +30% | 特种 |
| 6 | `equip2_study` | 研习制造车间 | equip | study | 装备制造技能经验 +30% | 中型 |
| 7 | `booster2_study` | 研习反应实验室 | booster | study | 增强剂制造技能经验 +30% | 重型 |
| 8 | `habitat2_study` | 研习演训舱 | habitat | study | 演训技能经验 +30% | 轻型 |

**没有 2 级的三类**：`energy`（能源舱不驻舱、无经验出口）、`dock` / `command`（驻舱不涨技能）。
这条沿用 `data/module-evolution.js:11-15` 的既有铁律，不新增例外。

**电网占用**：能源舱不进 2 级，所以 2 级不贡献发电，只加负载（见 §五 的取舍）。

---

## 三、成本与时间标定（照搬 1 代 Lv2）

1 代真值：`D:/EVE-IDLE/EVEIDLE-WORKBUDDY-FRESH/js/systems/station.js:441-460`

```js
2: { level:2, durationMs: 1800000, isk: 250000,
     materials: { 三钛合金 5000, 类晶体胶矿 410, 同位聚合体 63, 铂 350, 稳定富勒烯 150, 等离子体 25 } }
```

映射到本作（`cargo-bridge.js:35-63` 的 ID_MAP 唯一出口）：

| 1 代 | 数量 | 本作键 | 本作显示名 |
|---|---|---|---|
| 三钛合金 | 5000 | `fe_alloy` | 标准钛材 |
| 类晶体胶矿 | 410 | `mx_alloy` | 晶格聚合物 |
| 同位聚合体 | 63 | `bo_alloy` | 同位复材 |
| 铂 | 350 | `pt_moon` | 铂 |
| 稳定富勒烯 | 150 | `stable_fullerene` | 稳定富勒烯 |
| 等离子体 | 25 | `planet_plasma` | 等离子体 |

**建造时间**：统一 `1800s`（30 分钟），过 `queueDurationMultiplier(state,"manufacture")`。
与 1 代关系自洽：1 代 Lv1 15min → Lv2 30min 正好 ×2，本作 1 级最重档已是 15min（`ships.js:293` 定稿值），
所以 2 级 30min 不破坏「层与层之间 ×2」的直觉。

**星币**：⚠️ 这里**不能**用 1 代 250,000 ÷ 46 = 5,435。理由：本作 1 级舱段星币是自建价
（`ships.js:271-282`，4000/8000/12000/16000，明确不走 `ISK÷46`），5,435 会**低于 1 级重型舱段的 12,000**，
直接倒挂。改用 1 代自身的 Lv1→Lv2 倍率 **×5**（1 代 50,000 → 250,000）：

| 本体档 | 1 级星币 | 2 级星币（×5） |
|---|---|---|
| 轻型 4000 | 4,000 | **20,000** |
| 中型 8000 | 8,000 | **40,000** |
| 重型 12000 | 12,000 | **60,000** |
| 特种 16000 | 16,000 | **80,000** |

材料对全部 8 型**统一一套**（1 代 8 座建筑 Lv2 也是同一张表，本作 1 级同样统一）。

**门禁**：`state.base.bodyLevel >= 1`（星堡）。对应 1 代「建筑等级 ≤ 本体等级」（`station.js:522`），
本作 `BODY_LEVELS` 是 0-based 4 档（`ships.js:411-417`），所以 2 级舱段要求本体升过一次。

**队列槽位**：与 1 级舱段共用一个总装船坞槽位池（`Production.manufactureUsed`），不另开道。

---

## 四、效果取值：按面板原值（原 Lv1 档）

**用户 2026-12-12 明确**：「这些加 +15% 的，直接作为 2 级舱段」——
效果就用面板上显示的原值，**不因为叫「2 级」就把数值翻倍**。
原设计 3 档（Lv1/Lv2/Lv3）只取第 1 档：

| 分支 | **采用值** | 原 Lv2（不采用） | 原 Lv3（不采用） | 说明 |
|---|---|---|---|---|
| study | **+15%** | +30% | +45% | 对应技能经验倍率 |
| speed | **×0.95** | ×0.90 | ×0.857 | 精炼耗时 |
| yield | **+8%** | +16% | +24% | 矿材产量 |

⚠️ 这里有个性价比落差要知悉：2 级舱段在**成本/时间**上照 1 代 Lv2（星币 ×5、30 分钟），
在**效果**上只等于原设计第 1 档。等于「花 5 倍钱买原来第 1 级的收益」。
若实测玩家觉得不划算，最小调整是把三档数值整体提到原 Lv2 档（本文件 §七.2 留有开关），不必改结构。

| 分支 | 原/采用 | 原 Lv2 | 原 Lv3 | 说明 |
|---|---|---|---|---|
| study | **+15%** | +30% | +45% | 对应技能经验倍率 |
| speed | **×0.95** | ×0.90 | ×0.857 | 精炼耗时 |
| yield | **+8%** | +16% | +24% | 矿材产量 |

保留 3 级扩展位：将来「3 级舱段」照 1 代 Lv3（1h、ISK 500,000、本作星币 ×5 再乘），
数据层留 `MAX_TIER = 2` 常量即可。

叠加规则不变，仍然是「取一次、不连乘」：
- study：按**驻舱者当前所站的舱段**判定（沿用 `xpMultOfMember` 的语义，不是按技能全局算）。
- speed / yield：多座同时存在时取最优（speed 取最小、yield 取最大），沿用 `refineMultOf`。

---

## 五、需要改造的代码点

### 5.1 数据层 `game/js/data/ships.js`
- `BASE_MODULES`（`:305-317`）加 8 型，带 `tier: 2`、`baseType: "smelt"`、`branch: "speed"`、`energy` 占用。
- `MODULE_BUILD_COST`（`:271-282`）加 8 条，材料统一 + 星币按 §三。
- `MODULE_BUILD_TIME`（`:293`）目前按 credits 四档查表，2 级会命中同一张表 → 需要加**特判**：
  `tier === 2 ? 1800 : MODULE_BUILD_TIME[credits]`。
- `moduleInstanceCapOf`（`:286-288`）：2 级类型的 cap 要按 **baseType 归组**算，
  否则 `invent2_study` 会和 `invent` 各占 1 个上限，等于科研舱能装 2 座。
- `layout` 不必改：格子是通用的，2 级舱段装到任一空格即可（`hullCells` 已支持）。

### 5.2 引擎 `game/js/engine/module-evolution.js`（大改，砍掉 2/3）
- **删**：`canUpgrade` / `upgrade` / `finish` / `rollback` / `viewOf` / `queuedItemOf` / `blueprintsOf` / `evolutionBlueprints` 相关全部逻辑。
- **改**：`xpMultOfMember` / `refineMultOf` 改为「扫已装舱段里有没有 `<baseType>2_<branch>`」。真源从 `m.evolutions` 换成 `m.installed` + `m.owned` 的类型字段。
- `MAX_LEVEL` 语义改为 `MAX_TIER`。

### 5.3 结算 `game/js/engine/production.js:701`
- 删 `kind:"evolution"` 分支；`processModuleQueue` 只处理造舱段。
- 旧档遗留的 evolution 队列项：加载时丢弃（或迁移，见 §六）。

### 5.4 UI `game/js/ui/app.js:2218`
- 删 `evolutionPanel()` 整块 + `data-act="moduleEvo:"` / `moduleEvoBack:` 的 handle 分支。
- 删 `game/css/main.css` 的 `.mevo*` 样式。
- 舱段详情卡上如果还显示「势力进化」段落，一并删。

### 5.5 UI `game/js/ui/workbench.js`（制造页）
- 舱段页签（`moduleSub`，`:1378-1400` 附近）分两组：**1 级舱段 / 2 级舱段**。
- 2 级卡片未满足本体门禁时显示 `需舰基本体升到「星堡」`。
- 卡片副行加效果说明（如「精炼耗时 ×0.90」），否则玩家看不出 8 型的区别。

### 5.6 存档
- `store.js:134` / `state.js:201` 的 `evolutions` / `evolutionBlueprints` 补字段逻辑改为**一次性迁移或清空**。
- `STATE_VERSION` 不升（沿用项目惯例）。

---

## 六、旧档迁移策略（二选一，待你定）

**A. 折算替换（保留玩家投入）**
`ensure()` 时把 `evolutions[moduleId]` 转成对应 2 级舱段：把 `owned` 里该实例的 `type` 改成 `<baseType>2_<branch>`，
`level` 1/2/3 一律映射成「2 级舱段」（效果取 +30%/×0.90/+16%，多余的两级折成资产退还：按原 steps 的 lp 返还）。
→ 工作量中等（要写返利逻辑），但老玩家不亏。

**B. 直接作废（清零）**
`ensure()` 时 `m.evolutions = {}`、`m.evolutionBlueprints = []`，已付的 lp/材料不退。
→ 一行代码。前提是你认可「这是个还没上线的机制，作废不心疼」。

我倾向 **B**：这套进化本身是 12-05 的草稿，正式版还没发；折算替换要写一套谁都说不清的返利规则，
反而更容易埋坑。

---

## 七、待你拍板的 6 个点

1. **迁移**：A 折算替换 / B 直接作废（我倾向 B）。
2. ~~**效果取值**~~ **已定（2026-12-12）**：按面板原值 +15% / ×0.95 / +8%，不翻倍。
3. **电网占用**：2 级 = 1 级同占用（不增载，最安全）/ ×1.5（更真实，但开局 10 舱余量只有 15，
   精炼环 20→30、科研舱 40→60 大概率棕化）。我倾向**同占用**，把「升级不增载」当设计好处。
4. **星币倍率**：1 级 ×5（20k/40k/60k/80k，我推荐）/ 严格照 1 代 5,435（会倒挂，不建议）/ ×20 对齐材料倍率。
5. **2 级是否占用 1 级的上限**：合计不变（我推荐，总共 3 座精炼环，其中若干座可以是 2 级）/
   独立计数（2 级额外 1 座）。
6. **声望门槛要不要留**：1 代 Lv2 建筑没有声望门槛，只有本体等级。我建议**删掉全部声望/lp/蓝图成本**，
   2 级舱段只花材料 + 星币 + 时间。若你想保留「势力专属感」，可以让 8 型各自绑定一家势力的
   蓝图（一次性购买），但这会增加一层，先不做。

---

## 八、分期

**P0（核心，一次做完才可玩）**
1. `ships.js` 8 型数据 + 成本 + 时间特判 + cap 归组
2. 引擎效果函数改读类型
3. 删进化 UI / handle / CSS
4. 工作台分组 + 门禁 + 效果副行

**P1（收尾）**
5. 旧档迁移（按 §七.1 的决定）
6. `module_queue_selftest` 增补 2 级断言
7. 未来 3 级舱段扩展位（只留常量）

---

## 九、风险清单

| 风险 | 说明 |
|---|---|
| 三钛 5000 可能过重 | 1 代 Lv1→Lv2 三钛是 250→5000（**×20**），本作 1 级照搬了 250，2 级照搬 5000 就是 20 倍。若实测产量撑不住，降到 1250（×5）或按各型 1 级材料的 ×5 重算。这是本方案最可能返工的一条。 |
| 门禁 bodyLevel ≥ 1 会卡新手 | 开局 bodyLevel=0，2 级舱段全部锁死。若希望开局就能造，把门禁降到 0、或改成「造过 3 座 1 级舱段后解锁」。 |
| 格子不够 | 15 格装满后要装 2 级必须先拆 1 级。建议 UI 在「格子已满」时提示可拆卸，否则玩家会以为造了没用。 |
| 性价比落差 | 2 级舱段花 5 倍星币 + 30 分钟，效果却只等于原设计第 1 档（+15% / ×0.95 / +8%）。玩家可能觉得不划算 → 若实测如此，把三档值整体提到原 Lv2（+30% / ×0.90 / +16%），只改数据不动结构。 |

---

## 十、实装记录（2026-12-12）

### 落地清单

| 文件 | 改动 |
|---|---|
| `js/data/ships.js` | 新增 `MODULE_TIER2`（8 型）/ `MODULE_TIER2_COST` / `TIER2_*` 常量；`moduleBuildCost·Time·InstanceCapOf·buildCostLabel` 同时接受 1 级类型名与 2 级配方键；新增 `moduleKeyOf / moduleSpec / moduleSpecOf / isTier2Key / tier2KeysOf` |
| `js/engine/base.js` | `moduleAt` 返回 `moduleSpecOf`（2 级显示名/图标）；`buildModule / finishModuleBuild` 按配方键出入库、2 级实例写 `type+tier+branch`；`resetSlotPos` 增加第二轮回填 2 级（否则一键复位会把已装 2 级丢回库存）；`hasCustomLayout` 跳过 2 级 |
| `js/engine/module-evolution.js` | **整份重写**：只剩 `ensure`（旧档清账）/ `installedTier2` / `skillOfModule` / `xpMultOfMember`（+15%）/ `refineSpeedMult`（×0.95）/ `refineYieldMult`（+8%）；`canUpgrade / upgrade / finish / rollback / viewOf / xpMultOf` 全删 |
| `js/engine/production.js` | `enqueueModule` 加「星堡」门禁 + 按配方键计数；`processModuleQueue` 删 `kind:"evolution"` 分支（改由 `finishModuleBuild` 统一入库） |
| `js/ui/app.js` | 删 `evolutionPanel` 与 `moduleEvo / moduleEvoBack` 两个命令行；舱段库/装配提示改走 `moduleSpecOf` |
| `js/ui/workbench.js` | 舱段页分组「1 级舱段 / 2 级舱段」，2 级卡片带 `2 级` 标签 + 效果副行 + 星堡门禁徽章；`cardState / ownedOf / jobs / recipeOutName / 入队可建造判定` 全部按配方键 |
| `js/css/main.css` | 删 `.mevo*` 全部样式；新增 `.wb-mgroup / .wb-t2 / .wb-r2-eff` |
| `js/data/module-evolution.js` | **删除**（原本只剩三条路线的成本表，随改造一起作废） |
| `sim/_module_evolution_probe.mjs` | **删除**（测的是已删功能，且 require 已删文件会直接崩） |
| `sim/module_queue_selftest.html` | U5 改 17 张卡 + 分组断言；新增 E13–E28 覆盖 8 型数量、成本×5、材料、每型上限、星堡门禁、入库三字段、三条效果、库存不生效、旧档清账 |

### 与初稿的三处偏离（都是有原因的）

1. **实例结构：`type` 保持 1 级类型，另加 `tier`/`branch`**（初稿 §5.1 计划写 `type:"smelt2_study"`）。
   原因：引擎里 `installedTypeCount / queueCap / energyUsed / 驻舱找工位 / 成套组合 / 特化格` 全是按 `m.type` 比较。
   若把 type 改成新键，**装上一座 2 级精炼环会同时导致精炼队列掉 1 个槽位、该格变成「无人驻舱 ×1.4」、电网负载漏算**。
   配方键由 `moduleKeyOf(inst)` 合成（`<type>2_<branch>`），只用于查成本/上限/制造页选中，不写进存档实例。
2. **上限改为「每型 1 座 + 与 1 级分族独立计数」**（初稿推荐「合计不变」，即 §七.5 选项 A）。
   原因：**游戏里没有「销毁舱段」的机制**，`owned` 含库存。合计计数下，只要你已经拥有 3 座 1 级精炼环，
   2 级就**永远造不出来**（拆下来仍在库存里占位）。这是硬死路，故采用 §七.5 的选项 B「独立计数」。
   改回合计只需动 `moduleInstanceCapOf` 一处，但前提是先补一个「拆解舱段」动作。
3. **旧档迁移 = 直接作废**（初稿推荐 B，确认执行）：`ensure()` 清空 `evolutions / evolutionBlueprints` 并剔除队列里遗留的 `kind:"evolution"` 项，不返还已付研究点/材料。

### 数值定稿（全部落库，可直接查）

| 类型 | type | 2 级星币 | 时间 | 材料 |
|---|---|---|---|---|
| 研习精炼环 / 速炼环 / 富矿精炼环 | smelt | 40,000 | 1800s | |
| 研习总装船坞 | manufacture | 60,000 | 1800s | |
| 研习科研舱 | invent | 80,000 | 1800s | 三钛 5000 / 类晶 410 / 同位 63 / 铂 350 / 稳定富勒烯 150 / 等离子 25 |
| 研习制造车间 | equip | 40,000 | 1800s | |
| 研习反应实验室 | booster | 60,000 | 1800s | |
| 研习演训舱 | habitat | 20,000 | 1800s | |

---

## 十一、未做的（留给后续）

- **格子不够的提示**：15 格装满后要先拆 1 级才装得下 2 级，制造页目前没有专门提示（§九 风险 3 未处理）。
- **3 级舱段扩展位**：数据层没加 `MAX_TIER` 常量（当前用 `MODULE_TIER2` 表本身表达"只有 2 级"，加 3 级时再引入）。
- **`sim/module_queue_selftest.html` 未运行**：按项目纪律，测试只在用户明确授权时执行。


---

## 十二、蓝图门禁（2026-12-14 用户决策，已实装）

用户指令：「放到对应的势力的势力商店里 … 研习系列全部给深空研究院，2 级舱全部要求友善门禁，
价格按照 1500lp 500k 星币」，追问确认「**双币同时扣**」。§七.6 里「先不做蓝图」的旧结论作废。

| 项 | 定稿 |
|---|---|
| 归属 | 研习 6 型（smelt / manufacture / invent / equip / booster / habitat）→ **深空研究院**；速炼环 → **拾荒者联合体**；富矿精炼环 → **边陲矿业公会** |
| 价格 | 每张 **1,500 lp + 500,000 星币**（双币同时扣，一次买断、无返还） |
| 声望 | 全部 **友善 600**（不再按本体档分档） |
| 舰基 | **星堡**（`bodyLevel ≥ 1`），与建造门禁同层，避免「买了造不出来」 |
| 键 | `module:<配方键>`（第 4 前缀），只写 `state.ownedBlueprints`，不进 `FREE_BLUEPRINT_KEYS` |
| 判据 | 唯一出口 `Ships.hasTier2Blueprint`；`Production.enqueueModule`、`FactionShop.check/buy`、`workbench.cardState` 三处同源 |

实装落点：

| 文件 | 改动 |
|---|---|
| `js/data/ships.js` | `MODULE_TIER2_BLUEPRINT_DEFS`（8 条：factionId / price 1500 / currency lp / relMin 600 / bodyLevelReq 1 / credits 500000）+ `TIER2_BP_*` 常量 + `tier2BlueprintKey / tier2BlueprintDef / hasTier2Blueprint` |
| `js/engine/faction-shop.js` | `items()` 第三段 `tier2ModuleItems()`（kind `module`）；`catalog()` 加 `module` 桶；`check/buy` 的舰基判定并入 `module`；星币那半走 `reqMat: {key:"credits", qty:500000}` |
| `js/engine/production.js` | `enqueueModule` 最前面加蓝图门禁（顺序照 1 代「蓝图 → 等级 → 船坞 → 材料」） |
| `js/ui/workbench.js` | `cardState` 加 `bpOk`（文案「缺 2 级蓝图（势力商店）」）+ 卡片徽章 `缺 2 级蓝图` + 分组副行「需星堡 + 对应势力蓝图」 |
| `js/ui/app.js` | 商店分组加「2 级舱段蓝图」；空货架提示改按真实归属说明；底部 tips 加双币说明 |
| `index.html` | ships 77 / production 78 / faction-shop 8 / workbench 63 / app 311 |
| `sim/module_queue_selftest.html` | E18 改为 `bodyLevel:0` 夹具（原夹具 bodyLevel=1 与断言自相矛盾）+ 新增 E18a 缺蓝图被拒、E30–E35（8 张上架 / 双币价 / 友善 600 / 归属 / 购买扣双币写键 / 声望 599 锁死） |

⚠️ 未跑套件（跑测试需你当次明确指令）；未 commit / 未 push。

---

## 十三、口径修正：买蓝图的下一步就是「拿到舱段」（2026-12-14 二次定稿，已实装）

用户原话：「什么叫缺2级蓝图，买蓝图就是造舱段，不要出现在舱段里」。
§十二 的「先买蓝图 → 再回船坞排队造 30 分钟」两道工序**作废**，改为**一道工序**：

| 项 | 十二（作废） | 十三（现行） |
|---|---|---|
| 工序 | 商店买蓝图 → 船坞排队 1800s → 造出舱段 | **商店付清即得成品**，直接进 `base.modules.owned` |
| 制造页 | 列出 8 型 + 「缺 2 级蓝图」徽章 | **整组移除**，舱段页只剩 9 种 1 级 |
| 建造代价 | 星币 2 万–8 万 + 6 项材料 + 1800s | **全部删除**（`MODULE_TIER2_COST` / `TIER2_MATERIALS` / `TIER2_BUILD_SEC` 下线） |
| 键 | `module:<配方键>` 写 `ownedBlueprints` | **无键**（成品不是图纸）；归属判据 = `owned` 里同型座数，`Ships.tier2OwnedCount` |
| 价格 / 声望 / 舰基 | 1,500 lp + 500,000 星币 / 友善 600 / 星堡 | **不变** |
| 授予路径 | `enqueueModule` → 队列结算 → `finishModuleBuild` | `Base.grantModule`（与 `finishModuleBuild` 同一实例构造，只多一道每型上限） |
| 回滚 | 无（先扣款再入队，材料不退） | 授予失败**全额回滚双币**（功勋 + 星币 + reqMat） |
| 建造门禁 | `enqueueModule` 最前查蓝图 | `enqueueModule` 见 `tier=2` **直接拒绝**并指路到对应势力商店 |

实例结构不变：`{ id, type:<1 级类型>, tier:2, branch }`（`type` 保持 1 级，电网 / 槽位 / 组合 / `installedTypeCount` 全靠它）。
上限不变：每型 1 座（`TIER2_CAP_PER_KEY`），商店第二座买不动。

实装落点（在 §十二 基础上二次改动）：

| 文件 | 改动 |
|---|---|
| `js/data/ships.js` | 删 `MODULE_TIER2_COST` / `TIER2_MATERIALS` / `TIER2_BUILD_SEC` / `MODULE_TIER2_BLUEPRINT_DEFS` / `tier2BlueprintKey()` / `hasTier2Blueprint()`；新增 `MODULE_TIER2_SHOP_DEFS`（8 条，含 `price/currency/relMin/bodyLevelReq/credits/cap`）+ `tier2ShopDef` + `tier2OwnedCount`；`moduleBuildCost/moduleBuildTime` 回到「只认 1 级」 |
| `js/engine/base.js` | 新增并导出 `grantModule(state, type)`：上限判定 + `finishModuleBuild` |
| `js/engine/faction-shop.js` | `tier2ModuleItems` 的 `key` 改 `null`；`check/buy` 的「已拥有」改走 `tier2OwnedCount`；`buy` 的 kind=module 分支改调 `Base.grantModule` + 失败全额回滚 |
| `js/engine/production.js` | `enqueueModule` 顶部 `tier=2` 直接拒绝（文案点明势力名）；成本表引用随之下线 |
| `js/ui/workbench.js` | `moduleCards()` 只留 1 级；`moduleCard` / `cardState` 删 `bpLocked` 与 `wb-t2` 标签 |
| `js/ui/app.js` | 商店分组名「2 级舱段（成品）」；概览分母扣掉 module 件数；购买播报改「已入库舱段」并写清双币；舱段库提示「新建 1 级 → 船坞 / 2 级 → 势力商店」 |
| `css/main.css` | 删 `.wb-t2`（无引用者） |
| `index.html` | ships 79 / base 27 / production 79 / faction-shop 9 / workbench 65 / app 313 / main.css 219 |
| `sim/module_queue_selftest.html` | E14/E16/E18/E18a/E19–E22/E30–E35 全部改写为成品模型；U5 改「只列 9 种 1 级」；`installT2` 改走商店购买 |

⚠️ 已推送的 `64aa6c9` 是十二版（可制造）。若有玩家在那一天里买过 `module:*` 蓝图，
该键会作为**孤儿串**留在 `ownedBlueprints`（不再有任何判据读取它，无副作用，不阻塞）。
