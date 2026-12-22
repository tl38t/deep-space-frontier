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
    if (hasTap()) return "tap";
    if (tapObj()?.getStorage || tapObj()?.setStorage) return "memory";
    if (hasLS()) return "localStorage";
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
  async function preload(key) {
    const b=backend();
    let status="none", error=null;
    try {
      if(b==="memory") throw Error("No persistent storage");
      if(b==="localStorage") status=localStorage.getItem(key)==null?"none":"ok";
      else {
        const data=await readTap(key);
        if(data!=null && data!==""){mem[key]=String(data);status="ok";}
        else delete mem[key];
      }
    } catch(e){status="error";lastError=error=e;}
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
  function enqueue(key,value) {
    const job={status:"pending"};
    writes.set(key,job);
    writePending++; lastWriteState="pending";
    job.done=writeChain.then(async()=>{
      if(value===null) {
        await request("removeStorage",{key});
        delete mem[key];
      } else {
        for(const [k,v] of [...backups(key,value),[key,value]]) {
          await request("setStorage",{key:k,data:v});
          const read=await request("getStorage",{key:k});
          if((typeof read==="string"?read:read?.data)!==v) throw Error("TapTap readback mismatch");
          mem[k]=v;
          if(k===primary+".history") backupAt=Date.now();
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
    if(backend()==="tap") return enqueue(key,v);
    if(backend()==="memory"){mem[key]=v;return true;}
    try {
      for(const [k,data] of [...backups(key,v),[key,v]]) {
        localStorage.setItem(k,data);
        if(localStorage.getItem(k)!==data) return false;
        if(k===primary+".history") backupAt=Date.now();
      }
      return true;
    }
    catch(e){lastError=e;return false;}
  }
  function flush(key) {
    if(key) return writes.get(key)?.done || Promise.resolve(true);
    return Promise.all(Array.from(writes.values(),j=>j.done)).then(results=>results.every(Boolean));
  }
  function removeItem(key) {
    if(backend()==="tap") return enqueue(key,null);
    try { if(backend()==="localStorage") localStorage.removeItem(key);delete mem[key];return true; }
    catch(e){lastError=e;return false;}
  }

  function peek(key) { return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null; }

  // 测试/环境切换用：清空缓存并重新探测后端
  function reset() {
    for (const k in mem) delete mem[k];
    backendName = null;
    reads.clear(); writes.clear();
    preloaded = false;
    preloadState = "not-run";
    writeChain = Promise.resolve(); writePending = 0; lastWriteState = "idle";
    lastError = null;
  }

  return { protect, lock:on=>{locked=on}, readStatus:k=>reads.get(k), writeStatus:k=>writes.get(k)?.status, backend, backendLabel, status, preload, getItem, setItem, removeItem, flush, peek, detect, reset };
});
