# 深空星疆免广 Android 版

该工程将 `game/` 的 HTML、JavaScript、CSS 和运行资源装入 Android WebView。Gradle 每次打包会从上级 `game/` 同步资源，排除仅供建模研究的 `assets/ships/concepts/`。

APK 以 `?nskBuild=android-apk` 启动，规则为：

- 广告入口关闭，游戏内免广状态开启。
- 采集、战斗、生产、研究、修理和常规游戏冷却按现实时间的 2 倍推进。
- 团员借用时长、角色码有效期、每日额度重置和招募自然刷新仍按现实时间推进。
- 每个 4 小时招募周期有 10 次免费换批，使用次数随游戏存档保存。
- 月卡 / 永久免广授权每天共用 100 次免广额度（按北京时间零点重置）。
- 考古与战斗的稀有掉落率 ×2；团员技能经验 ×2。
- 存档码沿用 `NSK1.` 格式，可在网页/TapTap 与 APK 间导入导出。

## 打包

在 Windows 上安装 JDK 17 和 Android SDK Platform 35、Build Tools 35.0.0，然后运行：

```powershell
.\build-apk.ps1
```

生成文件位于 `dist/DeepSpaceFrontier-AdFree-0.8.6-debug.apk`。此调试包可以安装体验；面向商店发布时，应使用项目正式签名密钥构建 release 包。
