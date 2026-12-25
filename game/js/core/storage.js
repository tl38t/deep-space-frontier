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
//   主档写入串行执行，平台回读一致后更新镜像。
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
  let backendName = null;            // "localStorage" | "tap" | "tapfile" | "memory"
  let fallbackUsed = null;           // 降级写入时实际落盘的备用后端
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
  function hasTapAsync() {
    const t = tapObj();
    return !!(t && typeof t.setStorage === "function" && typeof t.getStorage === "function");
  }
  function hasTapSync() {
    const t = tapObj();
    return !!(t && typeof t.setStorageSync === "function" && typeof t.getStorageSync === "function");
  }
  function hasTap() { return hasTapAsync() || hasTapSync(); }
  function fsObj() {
    try {
      const t = tapObj();
      return t && typeof t.getFileSystemManager === "function" ? t.getFileSystemManager() : null;
    } catch (e) { return null; }
  }
  function hasTapFs() {
    const t = tapObj(), fs = fsObj();
    return !!(t && t.env && typeof t.env.USER_DATA_PATH === "string"
      && fs && typeof fs.writeFile === "function" && typeof fs.readFile === "function");
  }
  function detect() {
    // ★ 2026-12-23 彻底方案：主存档优先走 TapTap 本地文件系统（单文件上限 100MB，
    //   且正是官方云存档链路的落盘位置）；缓存接口（1MB/10MB）作次选或降级备用。
    if (hasTapFs()) return "tapfile";
    if (hasTap()) return "tap";
    // TapTap 只注入了一半存储接口 → 用内存兜底，绝不落 localStorage（避免配额误判）
    const t = tapObj();
    if (t && (t.getStorage || t.setStorage || t.getStorageSync || t.setStorageSync)) return "memory";
    if (hasLS()) return "localStorage";
    return "memory";
  }
  function candidateBackends() {
    const out = [];
    if (hasTapFs()) out.push("tapfile");
    if (hasTap()) out.push("tap");
    if (hasLS()) out.push("localStorage");
    return out;
  }
  function isQuotaError(e) {
    return /quota|storage limit|exceed|no space|disk full|空间不足|容量超限/i.test(String(e?.errMsg || e?.message || e));
  }
  function backend() {
    if (!backendName) backendName = detect();
    // ★ 2026-12-23：TapTap 运行时注入 window.tap 的时机可能晚于游戏脚本初始化。
    //   一旦补全了 tap 本地存储接口就切过去，不再永久钉死在 localStorage；
    //   前提是尚未 preload，避免把旧后端的存档与 tap 存档混用。
    else if (backendName !== "tap" && backendName !== "tapfile" && !preloaded && (hasTap() || hasTapFs()))
      backendName = detect();
    return backendName;
  }
  function fsPath(key) {
    const t = tapObj();
    const base = (t && t.env && t.env.USER_DATA_PATH) || "tapfile://usr";
    return base + "/nsk_" + String(key).replace(/[^a-zA-Z0-9_.-]/g, "_") + ".dat";
  }
  function fsCall(method, args) {
    const fs = fsObj();
    if (!fs) return Promise.reject(Error("tap fs unavailable"));
    if (typeof fs[method] === "function") {
      return new Promise((resolve, reject) => {
        try {
          const timer = setTimeout(() => reject(Error(method + " timeout")), 8000);
          fs[method](Object.assign({}, args, {
            success: v => { clearTimeout(timer); resolve(v); },
            fail: e => { clearTimeout(timer); reject(e); }
          }));
        } catch (e) { reject(e); }
      });
    }
    const sync = method + "Sync";
    if (typeof fs[sync] === "function") {
      try { return Promise.resolve(fs[sync](args)); } catch (e) { return Promise.reject(e); }
    }
    return Promise.reject(Error(method + " unavailable"));
  }
  // 统一原始读写：tapfile 文件 / tap 缓存 / 无（b 可指定后端，供降级写入）
  function rawSet(key, value, b) {
    b = b || backend();
    if (b === "tap") return tapCall("setStorage", { key, data: value });
    if (b === "tapfile") return fsCall("writeFile", { filePath: fsPath(key), data: value, encoding: "utf8" });
    if (b === "localStorage") {
      try { localStorage.setItem(key, value); return Promise.resolve(true); }
      catch (e) { return Promise.reject(e); }
    }
    return Promise.reject(Error("no raw backend"));
  }
  function rawGet(key, b) {
    b = b || backend();
    if (b === "tap") return tapCall("getStorage", { key });
    if (b === "tapfile") return fsCall("readFile", { filePath: fsPath(key), encoding: "utf8" });
    if (b === "localStorage") {
      try { return Promise.resolve(localStorage.getItem(key)); }
      catch (e) { return Promise.reject(e); }
    }
    return Promise.reject(Error("no raw backend"));
  }
  function rawRemove(key, b) {
    b = b || backend();
    if (b === "tap") return tapCall("removeStorage", { key });
    if (b === "tapfile") return fsCall("unlink", { filePath: fsPath(key) });
    if (b === "localStorage") {
      try { localStorage.removeItem(key); return Promise.resolve(true); }
      catch (e) { return Promise.reject(e); }
    }
    return Promise.reject(Error("no raw backend"));
  }
  function rawData(res) { return typeof res === "string" ? res : res?.data; }
  const trace = [];
  function missingFile(e) {
    return /no such file|not found|ENOENT|not exist/i.test(String(e?.errMsg||e?.message||e));
  }
  function fault(e) {
    const msg=String(e?.errMsg||e?.message||e);
    const code=Number(e?.errCode??e?.errno??e?.code);
    const type=isQuotaError(e)?"容量不足":/timeout|超时/i.test(msg)?"超时":
      /permission|denied|security/i.test(msg)?"权限拒绝":
      missingFile(e)?"未找到":
      /mismatch/i.test(msg)?"回读不一致":/unavailable|not a function/i.test(msg)?"接口不可用":"接口异常";
    return type+(Number.isInteger(code)?"("+code+")":"");
  }
  function record(s) { trace.push(s); if(trace.length>12) trace.shift(); }
  async function scan(key,check) {
    const lines=["DSF-D4 当前="+backend()+" 降级="+(fallbackUsed||"无")+" 写入="+(writes.get(key)?.status||"未尝试"),
      ...trace];
    const t=tapObj();
    if(t) {
      try {
        const info=typeof t.getStorageInfoSync==="function"?t.getStorageInfoSync():await request("getStorageInfo",{});
        lines.push("缓存用量/限额 KB "+[info.currentSize,info.limitSize].map(x=>Number.isFinite(x)?x:"?").join("/"));
      } catch(e){lines.push("缓存信息 "+fault(e));}
    }
    const stores=[...new Set([...candidateBackends(),...(t?.getStorage||t?.getStorageSync?["tap"]:[])])];
    if(!stores.length) lines.push("无可用持久存储");
    const rows=await Promise.all(stores.map(async b=>{
      const cells=await Promise.all([key,key+".recent",key+".history","nsk_save_rescue_v1"].map(async k=>{
        try {
          const v=b==="tap"?await readTap(k):rawData(await rawGet(k,b));
          if(v==null)return "无";
          if(typeof v!=="string")return "格式异常";
          return (check(v)?"有效":"损坏")+"("+v.length+")";
        }catch(e){return fault(e);}
      }));
      return b+" "+cells.join(" / ");
    }));
    return lines.concat("主档 / 最近 / 历史 / 抢救（字符数）",rows).join("\n");
  }
  // 从 tap 缓存迁移旧档到文件系统（一次性，保留原缓存作回滚余地）
  async function migrateFromCache(key) {
    if (!hasTap()) return null;
    try {
      const data = key===primary ? await readTap(key) : rawData(await tapCall("getStorage", { key }));
      if (typeof data !== "string" || !data) return null;
      if(key===primary && valid && !valid(data)) return data;
      try { await fsCall("writeFile", { filePath: fsPath(key), data, encoding: "utf8" }); }
      catch(e) { record("缓存转文件失败 "+fault(e)); }
      return data;
    } catch (e) {
      record("迁移读缓存 "+fault(e));
      if(key===primary) throw e;
      return null;
    }
  }
  // 统一调用 tap 存储接口：异步优先，只有同步版时直接走 Sync（官方文档 tap.setStorageSync/getStorageSync）
  function tapCall(method, args) {
    const t = tapObj();
    if (!t) return Promise.reject(Error("tap unavailable"));
    if (typeof t[method] === "function") return request(method, args);
    const sync = method.replace(/Storage$/, "StorageSync");
    if (typeof t[sync] === "function") {
      try {
        const a = args || {};
        return Promise.resolve(/^(?:set|remove)Storage$/.test(method) ? t[sync](a.key, a.data) : t[sync](a.key));
      } catch (e) { return Promise.reject(e); }
    }
    return Promise.reject(Error(method + " unavailable"));
  }
  function backendLabel() {
    return backend() === "localStorage" ? "浏览器 localStorage"
      : backend() === "tap" ? "TapTap 本地缓存（tap.setStorage）"
      : backend() === "tapfile" ? "TapTap 本地文件（tapfile://usr）"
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
      fallbackUsed: fallbackUsed,
      tapApi: (function () {
        const t = tapObj(); if (!t) return null;
        return Object.keys(t).filter(k => /^(?:get|set|remove)Storage|^(?:getCloudSaveManager|getFileSystemManager)$/.test(k));
      })(),
      bytes: (function () { let n = 0; for (const k in mem) n += String(mem[k] || "").length; return n; })(),
    };
  }

  // 读取失败时只有平台键列表确认缺失才可视为无档。
  const reads = new Map(), writes = new Map();
  function request(method,args) {
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error(method+" timeout")),4000);
      const success=v=>{clearTimeout(timer);resolve(v)};
      const fail=e=>{clearTimeout(timer);reject(e)};
      try { tapObj()[method]({...args,success,fail})?.then?.(success,fail); }
      catch(e){ fail(e); }
    });
  }
  async function readTap(key) {
    const t=tapObj();
    let failure;
    try {
      const res=await request("getStorage",{key});
      const value=typeof res==="string"?res:res?.data;
      if(typeof value==="string" && value) return value;
      failure=Error("empty response");
    } catch(e){failure=e;}
    try {
      const value=t.getStorageSync?.(key);
      if(typeof value==="string" && value) return value;
    } catch(_) {}
    if(/timeout|timed out|超时/i.test(String(failure?.errMsg||failure?.message||failure))) throw failure;
    for(const method of ["getStorageInfo","getStorageInfoSync"]) {
      if(typeof t[method]!=="function") continue;
      let info;
      try { info=method==="getStorageInfo"?await request(method,{}):t[method](); }
      catch(_){continue;}
      if(Array.isArray(info?.keys)) {
        if(info.keys.includes(key)) throw failure;
        if(!info.keys.every(k=>typeof k==="string")) continue;
        return null;
      }
    }
    const reason=String(failure?.errMsg||failure?.message||failure);
    if(/^(?:getStorage:fail\s*)?(?:data|key) not (?:found|exist)$/i.test(reason.trim())) return null;
    throw failure;
  }
  let browserSource=false;
  // 仅在文件缺失或上次写入明确降级时使用浏览器副本。先标记再写，防止半写文件遮住旧档。
  async function migrateBrowser(key,old) {
    const marker=key+".pendingFile";
    browserSource=true;
    try {
      localStorage.setItem(marker,"1");
      await rawSet(key,old,"tapfile");
      if(rawData(await rawGet(key,"tapfile"))!==old) throw Error("readback mismatch");
      localStorage.removeItem(marker);
      mem[key]=old;
      record("浏览器主档已迁移，回读一致");
    } catch(e) {
      backendName=fallbackUsed="localStorage";
      record("浏览器主档迁移失败 "+fault(e));
    }
    return backendName;
  }
  async function preload(key) {
    let b=backend();
    let status="none", error=null;
    try {
      if(b==="memory") throw Error("No persistent storage");
      if(b==="localStorage") status=localStorage.getItem(key)==null?"none":"ok";
      else if(b==="tapfile") {
        let data;
        try { data=rawData(await rawGet(key)); }
        catch(e) { if(!missingFile(e)) throw e; }
        let pending=false;
        if(key===primary && hasLS()) {
          try { pending=localStorage.getItem(key+".pendingFile")==="1"; } catch(e){if(!data)throw e;}
        }
        if(!data && !pending) data=await migrateFromCache(key);
        if(key===primary && (!data || pending) && hasLS()) {
          const old=localStorage.getItem(key);
          if(old && valid(old) && (pending || old!==localStorage.getItem(key+".migrated"))) {
            b=await migrateBrowser(key,old);
            data=old;
          } else if(pending) throw Error("pending browser save unavailable");
        }
        if(!data && browserSource && key!==primary && hasLS()) {
          const old=localStorage.getItem(key);
          if(old && (!key.startsWith(primary+".") || valid(old))) {
            data=old;
            try { await rawSet(key,old,"tapfile"); }
            catch(e){record("辅助档迁移失败 "+fault(e));}
          }
        }
        if(data!=null && data!==""){mem[key]=String(data);status="ok";}
        else delete mem[key];
      }
      else {
        const data=await readTap(key);
        if(data!=null && data!==""){mem[key]=String(data);status="ok";}
        else delete mem[key];
      }
    } catch(e){status="error";lastError=error=e;record(b+" 读取 "+(key===primary?"主档":"辅助档")+" "+fault(e));}
    reads.set(key,status);preloaded=true;preloadState=status;
    return {backend:b,status,error};
  }

  function getItem(key) {
    const b = backend();
    if (b === "localStorage") {
      try { return localStorage.getItem(key); } catch (e) { lastError = e; return null; }
    }
    return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null;
  }

  let primary, valid, locked=false, backupAt=0;
  function protect(key,check) { primary=key;valid=check;locked=true; }
  function backups(key,v) {
    if(key!==primary) return [];
    const old=getItem(key), recent=getItem(key+".recent");
    if(!old||old===v||old===recent||!valid(old)) return [];
    const out=[];
    if(recent && (!getItem(key+".history")||Date.now()-backupAt>300000) && valid(recent))
      out.push([key+".history",recent]);
    out.push([key+".recent",old]);
    return out;
  }
  // ★ 2026-12-23 配额自救：按「最旧 → 最新」清备份腾空间，绝不碰主存档。
  function canFreeHistory(key, error) {
    return key === primary && !!getItem(primary) && valid(getItem(primary)) &&
      /quota|storage limit|no space|disk full|空间不足|容量超限/i.test(String(error?.errMsg || error?.name + " " + error?.message));
  }
  async function clearBackups() {
    const b = backend();
    const keys = [primary ? primary + ".history" : ""]
      .filter(Boolean);
    for (const k of keys) {
      try {
        if (b === "tap" || b === "tapfile") await rawRemove(k);
        else if (b === "localStorage") localStorage.removeItem(k);
        delete mem[k];
      } catch (_) { /* 清一条失败不影响其余 */ }
    }
  }
  function enqueue(key,value) {
    const job={status:"pending"};
    writes.set(key,job);
    writePending++; lastWriteState="pending";
    job.done=writeChain.then(async()=>{
      if(value===null) {
        await rawRemove(key);
        delete mem[key];
      } else {
        const bks = backups(key,value);
        // ★ 主档优先写 + 跨后端降级：先当前后端（仅配额错且主档有效才清 history 重试），
        //   失败则按 tapfile → tap → localStorage 依次尝试备用后端，全部失败才抛错，
        //   此时原有主档保持不变，供存档保护流程抢救。
        let saved = false, lastErr = null;
        const cur = backend();
        const order = [cur, ...candidateBackends().filter(x => x !== cur)];
        for (const b of order) {
          for (let attempt = 0; attempt < 2 && !saved; attempt++) {
            let stage="写入";
            try {
              await rawSet(key, value, b);
              stage="回读";
              const read = rawData(await rawGet(key, b));
              if (read !== value) throw Error(b + " readback mismatch");
              if(key===primary) {
                if(b==="localStorage" && hasTapFs()) localStorage.setItem(key+".pendingFile","1");
                if (b !== cur) fallbackUsed = b;
                backendName = b;
              }
              mem[key] = value;
              saved = true;
            } catch(e) {
              if(key===primary) record(b+" "+stage+" "+fault(e));
              lastErr = e;
              if (attempt === 0 && b === cur && canFreeHistory(key,e)) await clearBackups();
            }
          }
          if (saved) break;
        }
        if (!saved) throw lastErr;
        // 备份尽力而为：逐项独立捕获，失败只丢备份，主档已安全落盘
        for(const [k,v] of bks) {
          try {
            await rawSet(k,v);
            const read = await rawGet(k);
            if((typeof read==="string"?read:read?.data)!==v) continue;
            mem[k]=v;
            if(k===primary+".history") backupAt=Date.now();
          } catch(_) { /* 备份失败不影响主档 */ }
        }
      }
      reads.set(key,value===null?"none":"ok");
      job.status="ok";
      return true;
    }).catch(e=>{lastError=e;job.status="error";return false;}).finally(()=>{
      writePending--;
      lastWriteState=writePending?"pending":job.status;
    });
    writeChain=job.done;
    return true;
  }
  function setItem(key,value) {
    if(key===primary && locked) return false;
    const v=String(value??"");
    const b = backend();
    if(b==="tap"||b==="tapfile") return enqueue(key,v);
    if(b==="memory"){mem[key]=v;return true;}
    const bks = backups(key,v);
    // ★ 主档优先 + 配额满清备份重试（localStorage 分支同步执行，clearBackups 在此分支无 await）
    let saved = false;
    for (let attempt = 0; attempt < 2 && !saved; attempt++) {
      try {
        localStorage.setItem(key,v);
        if(localStorage.getItem(key)!==v) throw Error("localStorage readback mismatch");
        mem[key]=v;
        saved = true;
      } catch(e) {
        lastError=e;
        if(key===primary) record("localStorage 写入核对 "+fault(e));
        if (attempt === 0 && canFreeHistory(key,e)) clearBackups();
      }
    }
    if (!saved) {
      // localStorage 也写不进 → 降级到 tapfile / tap 异步队列（flush 等待核对）
      return candidateBackends().some(x => x === "tapfile" || x === "tap") ? enqueue(key, v) : false;
    }
    // 备份尽力而为，失败不拖累主档
    for(const [k,data] of bks) {
      try {
        localStorage.setItem(k,data);
        if(localStorage.getItem(k)!==data) continue;
        mem[k]=data;
        if(k===primary+".history") backupAt=Date.now();
      } catch(e) { lastError=e; }
    }
    return true;
  }
  function flush(key) {
    if(key) return writes.get(key)?.done || Promise.resolve(true);
    return Promise.all(Array.from(writes.values(),j=>j.done)).then(results=>results.every(Boolean));
  }
  function removeItem(key) {
    if(backend()==="tap"||backend()==="tapfile") return enqueue(key,null);
    try { if(backend()==="localStorage") localStorage.removeItem(key);delete mem[key];return true; }
    catch(e){lastError=e;return false;}
  }

  // ★ 2026-12-25：删档专用「全端清除」。
  //   普通 removeItem 只删当前 backend（tapfile）的一个物理文件；tap.setStorage 缓存与
  //   localStorage 副本仍在 ⇒ 重启 preload() 会从缓存迁移复活旧档（玩家 20:11 录屏实证）。
  //   purge 按全部候选后端逐个删除主档/备份/迁移标记，并回读确认所有后端均已为空。
  async function purge(key, extraKeys) {
    await flush(); // 等在途写入结束，避免删完又被旧写队列写回
    const targets = [key, key + ".recent", key + ".history", key + ".migrated", key + ".pendingFile", "nsk_save_rescue_v1"]
      .concat(Array.isArray(extraKeys) ? extraKeys : []);
    const backs = Array.from(new Set([...candidateBackends(), "localStorage"]));
    const gone = e => missingFile(e) || /not (?:found|exist)|no such key/i.test(String(e?.errMsg || e?.message || e));
    for (const b of backs) {
      if (b === "localStorage" && !hasLS()) continue;
      for (const k of targets) {
        try { await rawRemove(k, b); }
        catch (e) { if (!gone(e)) { record("purge " + b + " " + k + " " + fault(e)); return false; } }
      }
    }
    for (const b of backs) {
      try {
        const v = b === "localStorage"
          ? (hasLS() ? localStorage.getItem(key) : null)
          : rawData(await rawGet(key, b));
        if (v != null && v !== "") { record("purge 回读仍有 " + b + " 主档"); return false; }
      } catch (e) {
        if (!gone(e)) { record("purge 回读 " + b + " " + fault(e)); return false; }
      }
    }
    for (const k of targets) { delete mem[k]; reads.set(k, "none"); }
    return true;
  }

  function peek(key) { return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null; }

  // 测试/环境切换用：清空缓存并重新探测后端
  function reset() {
    for (const k in mem) delete mem[k];
    backendName = null;
    browserSource=false;
    trace.length=0;
    fallbackUsed = null;
    reads.clear(); writes.clear();
    preloaded = false;
    preloadState = "not-run";
    writeChain = Promise.resolve(); writePending = 0; lastWriteState = "idle";
    lastError = null;
  }

  return { scan, protect, lock:on=>{locked=on}, readStatus:k=>reads.get(k), writeStatus:k=>writes.get(k)?.status, backend, backendLabel, status, preload, getItem, setItem, removeItem, purge, flush, peek, detect, reset };
});
