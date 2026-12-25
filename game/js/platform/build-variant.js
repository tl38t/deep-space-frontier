// 平台变体配置。APK wrapper 通过 ?nskBuild=android-apk 开启独立规则；网页/TapTap 默认不变。
(function (root) {
  "use strict";
  const params = new URLSearchParams((root.location && root.location.search) || "");
  const androidApk = params.get("nskBuild") === "android-apk";
  root.NSK = root.NSK || {};
  if (androidApk && root.document && root.document.documentElement)
    root.document.documentElement.classList.add("nsk-android-apk");
  root.NSK.Build = Object.freeze({
    flavor: androidApk ? "android-apk" : "standard",
    alwaysAdFree: androidApk,
    gameSpeed: androidApk ? 2 : 1,
    freeRecruitRerollsPerCycle: androidApk ? 10 : 0,
  });
})(window);
