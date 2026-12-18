// ================================================================
// 深空星疆 —— Core.Storage：存储后端抽象（浏览器 localStorage / TapTap 沙盒 / 内存兜底）
// ----------------------------------------------------------------
// 为什么需要这层：
//   · 普通浏览器 / file:// → localStorage 可用，直接读写（旧行为）。
//   · TapTap 小游戏沙盒 → 沙盒里**没有 localStorage**，官方给的是：
//       - 本地缓存：tap.setStorage / tap.getStorage（单 key ≤1MB，总量 ≤10MB，可 encrypt）
//       - 本地文件：tap.getFileSystemManager() + tapfile://usr（tap.env.USER_DATA_PATH）
//       - 云存档：tap.getCloudSaveManager()（createArchive/updateArchive/getArchiveList/
//                 getArchiveData/deleteArchive；单档 ≤10MB、每分钟最多上传 1 次）
//     不接这层 → 沙盒里 hasLocal() 恒 false，每次启动都是新档。
//   · 两者都没有（Node 探针 / 极端环境）→ 内存兜底：本会话内可读写，刷新即丢。
//
// 接口设计（同步 get 的前提）：
//   TapTap 的 getStorage 是异步的，而 Core.load() 是同步的。
//   故启动时先 await preload(key) 把存档读进内存镜像，之后 getItem 直接读镜像（同步）。
//   写入走 write-through：先更新镜像，再异步 tap.setStorage（失败只记录，不阻塞）。
// ================================================================
(function (root, factory) {
  const mod = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = mod;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Core = window.NSK.Core || {};
    window.NSK.Core.Storage = mod;
  } else if (root) {
    root.NSK = root.NSK || {};
    root.NSK.Core = root.NSK.Core || {};
    root.NSK.Core.Storage = mod;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const mem = Object.create(null);   // 内存镜像（tap / memory 后端共用）
  let backendName = null;            // "localStorage" | "tap" | "memory"
  let lastError = null;
  let preloaded = false;
  let preloadState = "not-run";
  let writeChain = Promise.resolve();
  let writePending = 0;
  let lastWriteState = "idle";

  function tapObj() {
    try {
      if (typeof tap !== "undefined" && tap) return tap;
      if (typeof window !== "undefined" && window.tap) return window.tap;
    } catch (e) { /* ignore */ }
    return null;
  }
  function hasLS() {
    try { return typeof localStorage !== "undefined" && !!localStorage.getItem; } catch (e) { return false; }
  }
  function hasTap() {
    const t = tapObj();
    return !!(t && typeof t.setStorage === "function" && typeof t.getStorage === "function");
  }
  function detect() {
    if (hasLS()) return "localStorage";
    if (hasTap()) return "tap";
    return "memory";
  }
  function backend() {
    if (!backendName) backendName = detect();
    return backendName;
  }
  function backendLabel() {
    return backend() === "localStorage" ? "浏览器 localStorage"
      : backend() === "tap" ? "TapTap 本地缓存（tap.setStorage）"
      : "内存（仅本次会话，刷新即丢）";
  }
  function status() {
    return {
      backend: backend(),
      label: backendLabel(),
      preloaded: preloaded,
      lastError: lastError,
      preloadState: preloadState,
      writeState: lastWriteState,
      writePending: writePending,
      bytes: (function () { let n = 0; for (const k in mem) n += String(mem[k] || "").length; return n; })(),
    };
  }

  // 启动预载：把指定 key 读进内存镜像（tap 后端必需；localStorage 直接可用，无需预载）
  function preload(key) {
    backendName = detect();
    if (backendName !== "tap") { preloaded = true; preloadState = "ok"; return Promise.resolve({ backend: backendName, status: "ok" }); }
    return new Promise(function (resolve) {
      let done = false;
      const finish = function (state, error) {
        if (done) return;
        done = true; preloaded = true; preloadState = state;
        if (error) lastError = error;
        resolve({ backend: backendName, status: state, error: error || null });
      };
      try {
        tapObj().getStorage({
          key: key,
          success: function (res) {
            if (res && res.data != null && res.data !== "") { mem[key] = String(res.data); finish("ok"); }
            else finish("none");
          },
          fail: function (e) { finish("error", e || "tap.getStorage fail"); },
        });
      } catch (e) { finish("error", e); }
      setTimeout(function () { finish("error", "tap.getStorage timeout"); }, 3000);
    });
  }

  function getItem(key) {
    const b = backend();
    if (b === "localStorage") {
      try { return localStorage.getItem(key); } catch (e) { lastError = e; return null; }
    }
    return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null;
  }

  function setItem(key, value) {
    const v = String(value == null ? "" : value);
    const b = backend();
    if (b === "localStorage") {
      try { localStorage.setItem(key, v); return true; } catch (e) { lastError = e; return false; }
    }
    mem[key] = v;
    const t = tapObj();
    if (b === "tap" && t && typeof t.setStorage === "function") {
      writePending += 1; lastWriteState = "pending";
      writeChain = writeChain.then(function () {
        const latest = mem[key];
        return new Promise(function (resolve, reject) {
          let settled = false;
          const ok = function () { if (!settled) { settled = true; resolve(); } };
          const fail = function (e) { if (!settled) { settled = true; reject(e || new Error("tap.setStorage fail")); } };
          try {
            const ret = t.setStorage({ key: key, data: latest, success: ok, fail: fail });
            if (ret && typeof ret.then === "function") ret.then(ok, fail);
          } catch (e) { fail(e); }
        }).then(function () {
          return new Promise(function (resolve, reject) {
            let settled = false;
            const ok = function (res) {
              if (settled) return; settled = true;
              const actual = res && res.data != null ? String(res.data) : "";
              if (actual !== String(mem[key])) { reject(new Error("tap.setStorage readback mismatch")); return; }
              resolve();
            };
            const fail = function (e) { if (!settled) { settled = true; reject(e || new Error("tap.getStorage readback fail")); } };
            try {
              const ret = t.getStorage({ key: key, success: ok, fail: fail });
              if (ret && typeof ret.then === "function") ret.then(ok, fail);
            } catch (e) { fail(e); }
          });
        });
      }).then(function () {
        writePending = Math.max(0, writePending - 1); lastWriteState = writePending ? "pending" : "ok"; lastError = null;
      }).catch(function (e) {
        writePending = Math.max(0, writePending - 1); lastWriteState = "error"; lastError = e || "tap storage write failed";
      });
    }
    return true; // 至少内存镜像成功
  }

  function flush() { return writeChain.then(function () { return lastWriteState !== "error"; }); }

  function removeItem(key) {
    const b = backend();
    delete mem[key];
    if (b === "localStorage") {
      try { localStorage.removeItem(key); return true; } catch (e) { lastError = e; return false; }
    }
    const t = tapObj();
    if (b === "tap" && t) {
      writePending += 1; lastWriteState = "pending";
      writeChain = writeChain.then(function () {
        return new Promise(function (resolve, reject) {
          let settled = false;
          const ok = function () { if (!settled) { settled = true; resolve(); } };
          const fail = function (e) { if (!settled) { settled = true; reject(e || new Error("tap.removeStorage fail")); } };
          try {
            if (typeof t.removeStorage === "function") {
              const ret = t.removeStorage({ key: key, success: ok, fail: fail });
              if (ret && typeof ret.then === "function") ret.then(ok, fail);
            } else if (typeof t.setStorage === "function") {
              const ret = t.setStorage({ key: key, data: "", success: ok, fail: fail });
              if (ret && typeof ret.then === "function") ret.then(ok, fail);
            } else fail(new Error("TapTap removeStorage unavailable"));
          } catch (e) { fail(e); }
        });
      }).then(function () {
        writePending = Math.max(0, writePending - 1); lastWriteState = writePending ? "pending" : "ok"; lastError = null;
      }).catch(function (e) {
        writePending = Math.max(0, writePending - 1); lastWriteState = "error"; lastError = e || "tap storage remove failed";
      });
    }
    return true;
  }

  // 仅内存镜像读写（导出/诊断用，不落盘）
  function peek(key) { return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null; }

  // 测试/环境切换用：清空缓存并重新探测后端
  function reset() {
    for (const k in mem) delete mem[k];
    backendName = null;
    preloaded = false;
    preloadState = "not-run";
    writeChain = Promise.resolve(); writePending = 0; lastWriteState = "idle";
    lastError = null;
  }

  return { backend, backendLabel, status, preload, getItem, setItem, removeItem, flush, peek, detect, reset };
});
