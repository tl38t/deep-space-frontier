# 空间站核心（宇宙奇珍）方案

> 2026-12-13 定稿并实装 A 组（工位效率 ×1.5，band3-7）。B 组（排队深度 ×4，band1-3）同日实装，见第三节。C 件待实装。

## 一、口径（用户 12-13 定案）

1. **不做全部产线提速**。1 代 `station.js:1941-1995` 的核心是「产线后勤倍率 +0.10」，本作没有那套 `logisticsMult` 底座，硬造就是全局提速 ⇒ 否决。
2. **单纯强化所有同类舱段**。作用点下沉到「舱段本身」，不是产线乘区。
3. 「队列槽」= **顺序列队的排队位**，不是并行任务槽（用户 12-13 纠正）。B 组据此重做：一个奇珍对应一条产线，见第三节。C（电网 −20%）另立，见第四节。

## 二、A 组已实装：五枚核心 → 驻舱工位效率

| 奇珍 | 资源键 | 强化舱段类型 | 掉落 band |
|---|---|---|---|
| 炉心晶核 | `cosmic_smelt` | 精炼环 `smelt` | band3 低安 |
| 龙骨晶核 | `cosmic_ship_eng` | 总装船坞 `manufacture`（含造船队列 `build`） | band4 深空 |
| 装配晶核 | `cosmic_equip_eng` | 制造车间 `equip` | band5 外环 |
| 反应晶核 | `cosmic_booster` | 反应实验室 `booster` | band6 深域 |
| 先驱晶核 | `cosmic_precursor` | 上述四类全部 | band7 先驱编队 |

- 效果：该类型每一座舱段的驻舱技能系数 ×1.5，即**每级 2% → 3% 耗时缩短**。
- 无人驻舱仍走 `UNMANNED_PENALTY`（×1.4），核心不豁免。
- 专属核心与先驱核心**不叠乘**，同取 1.5。
- 不覆盖 `energy / dock / command / habitat / invent` —— 1 代只有四条自动线有核心语义，扩进去等于自创第五条。

### 数值（唯一出口 `Cores.stationEffMult`）

| 驻舱技能 | 无核心耗时倍率 | 有核心 | 实测提速 |
|---|---|---|---|
| Lv1 | 0.9804 | 0.9709 | +0.98% |
| Lv3 | 0.9434 | 0.9174 | +2.83% |
| Lv5 | 0.9091 | 0.8696 | +4.55% |
| Lv8 | 0.8621 | 0.8065 | +6.90% |
| Lv10 | 0.8333 | 0.7692 | **+8.33%** |
| Lv15 | 0.7692 | 0.6897 | +11.54% |
| Lv20 | 0.7143 | 0.6250 | +14.29% |
| Lv30 | 0.6250 | 0.5263 | +18.75% |

对标 1 代核心（本体满级 +7.4% / 本体 Lv0 +10%）：技能 8–12 级区间与 1 代同量级。

### 掉落

- 首领 **2%** / 精英 **0.2%**（× 精英难度 `dropMult`）。期望 50 次首领击杀出一枚。
- **全游戏唯一**：`state.res[key] > 0` 即不再掉；同一 tick 内多次推进也只记 1 枚。
- 1 代原值 0.0794% / 0.397% 是「可重复掉落」口径，做成唯一后等效 12.6 万只精英一枚 ⇒ 事实上永不出现，故重标定。
- 数值待标定（用户可调）。

### 接线点

| 文件 | 内容 |
|---|---|
| `js/engine/cores.js`（新建） | `STATION_EFF_MULT=1.5`、`TYPE_CORE`、`held/heldAny/coreOfType/stationEffMult/effTextOf` |
| `js/engine/base.js:697` | `stationSpeedMult` 的技能系数改为 `0.02 × Cores.stationEffMult(state, type)` |
| `js/data/resources.js` | `COSMIC` 加 5 键 + `startingResources` 补 0（漏补会被 store.js 按 ALL 清洗掉） |
| `js/engine/combat.js` | `cosmicCoreDropOf` + `drops` 入账 + 预览 `cosmic` 通道 + 导出 |
| `js/ui/app.js` | 预览「其它掉落」加唯一行（已持有显示「已持有 · 不再掉落」）；驻舱面板显示核心生效文案 |
| `index.html` | `cores.js?v=1`（排在 base.js 之前） |

### 验证

`_cores_probe` 44 项断言全绿（资源登记 / 映射 / 工位效率接线 / 五 band 掉落抽样 / 唯一锁 / 预览）。
生产 selftest 未跑（等授权）。

## 三、B 组：排队深度四件（2026-12-13 实装，band1-3）

> ⚠️ 此前本文件写的 B「舱容晶核 `cosmic_slot`｜每座 +1 队列槽 = +50%~+80%」是**错的**：
> 它把排队位当成了并行槽。本作 `production.js:477-489` 已是 1 代 `activeIndex` 单活动项模型
> （一次只推队首、后面的项 `startedAt=cursor` 等前项跑完才起表），且批量控件有「连续 ×9999」，
> 单一项就能跑到原料耗尽 ⇒ **加排队位对产能影响是 0**，只减少玩家回来手动续排的次数。
> 该错论已在 `cores.js` 文件头与本节同时更正，勿再引用旧数值。

### 形态（用户 12-13 定）

**一个奇珍对应一条产线**，不做「一枚管全部」。

| 奇珍 | 内部键 | 产线（队列） | 掉点 | 效果 |
|---|---|---|---|---|
| 凯伯棱晶 | `cosmic_kaiber` | 精炼环 `smelt` | band1 | 排队位 +2 |
| 原序母质 | `cosmic_primordium` | 总装船坞 `manufacture`（部件/造船/舱段共用） | band1 | 排队位 +2 |
| 零素镜阵 | `cosmic_zerofield` | 制造车间 `equip` | band2 | 排队位 +2 |
| 香脉催化 | `cosmic_spice` | 反应实验室 `booster` | band3 | 排队位 +2 |

- 命名走科幻典故（用户否掉古典器物与「核」字堆叠）：凯伯水晶（星战）/ 原分子（苍穹浩瀚）/
  零号元素（质量效应）/ 美琅脂香料（沙丘）。
- **科研 `invent` 不给**（用户 12-13「科研不要」）。
- 掉点按「越早解锁的产线越早掉」铺在低安三档；band1 两枚、band2/band3 各一枚。
- 掉率与 A 组同口径：精英 0.2% / 首领 2%，全游戏唯一（`state.res[key] > 0` 即锁死）。
  同 band 多枚时**各自独立盐**（`nodeNoise` 盐 = `0x51554555 + 序号`），否则一次结算里两枚同步命中。

### 数值（唯一出口 `Cores.queueBonusOf`）

| 队列 | 本体 Lv1/Lv2 | 本体 Lv3 | 本体 Lv4 | 无专属奇珍 | 有奇珍 |
|---|---|---|---|---|---|
| 精炼 `smelt` | 2 | 2 | 2 | 2 +（座数−1） | +2 |
| 总装 `manufacture` | 2 | 2 | 2 | 2 +（座数−1） | +2 |
| 制造 `equip` | 2 | 2 | 2 | 2 +（座数−1） | +2 |
| 反应 `booster` | 1 | 2 | 3 | 1/2/3 +（座数−1） | +2 |

`QUEUE_BONUS = 2` 是**待标定**值：+1 在 2 位底座上只多排一种配方，玩家几乎感知不到；
+3 会让队列长到一屏看不完，且入队即扣料的预压成本翻倍。

### 落地点

| 文件 | 内容 |
|---|---|
| `js/engine/cores.js` | `QUEUE_CORE`（队列类型→奇珍键）、`QUEUE_BONUS=2`、`queueBonusOf`、`queueTextOf` |
| `js/engine/base.js:250` | `queueCap` = 基础位 + (座数−1) + `Cores.queueBonusOf` |
| `js/engine/production.js:130` | **顺带修不一致**：`booster` 入队判定原为 `plan.booster` 硬取值（不吃舱段加成），改走 `_queueCap` |
| `js/engine/combat.js` | `QUEUE_CORE_BY_BAND` + `queueCoreDropOf`（一份表，掉落与预览共用）+ `drops` 入账 + 预览 `qcore` |
| `js/data/resources.js` | `COSMIC` 加 4 键 + `startingResources` 补 0 |
| `js/ui/app.js` | 预览「其它掉落」显示四枚（已持有标「已持有·不再掉落」）；基地页「新排产效率」分母改走 `queueCap` |
| `js/ui/workbench.js:232` | `headStats` 的 `capOf` 把 `booster` 并入 `queueCap`（`invent` 维持本体曲线） |

`_queue_cores_probe` **49 项断言全绿**（登记 / 命名无「核」 / 接线 / 四队列 2→4 与 1→3 / 2 座叠加 /
band1-3 掉落抽样 band4-7 恒 0 / 唯一锁 / 预览四档）。生产 selftest 未跑（等授权）。

## 四、C：能流晶核（未实装，待重新命名）

### 能流晶核 `cosmic_grid`（名字待换，同样避开「核」）

- 效果：**全部舱段电网占用 ×0.8**（`Base.energyUsed` 乘区，向下取整到整数）。
- 强度：10 舱全装 165 负载 → 132，释放 33 电 ≈ 1/3 座能源舱的供能，间接允许再装 2~3 座工业舱。
- 温和、不滚雪球，建议掉点：星图深层一次性事件 / 10/10 某层。

## 五、明确不做

- 不搬 1 代「船坞核心 = 部件制造材料 −2%」—— 按「统一强化同类舱段」口径，manufacture 走工位效率。
- 不把 `stationEffMult` 接进 `effDur` 的任何产线乘区（那就是产线提速）。
- 不给 B 组奇珍任何产能侧效果（那会变回「产线提速」，用户 12-13 已否决）。
- 不在 UI 里另算系数，一律走 `Cores.effTextOf` / `Cores.queueTextOf`。
