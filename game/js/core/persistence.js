/* ================================================================
   存档管理器（SaveManager）—— 深空星疆

   仿 EVE-IDLE 的 persistence 层（去 EVE 字面），作为「单一存档入口」统管：
   - 本地存档：Core.Store（NSK2 轻混淆 + 摘要）。
   - 云存档：CloudSaveService + Provider（TapTap / 未来 Steam 契约位）。
   - 存档码：NSK1.（混淆）/ NSK1P.（明文）自校验信封，可复制粘贴互传。
   - 文件导出 / 导入：信封 JSON（含 checksum，自校验）。
   - 启动三方冲突决策（本地 / 云端 / lastCloud 基线），冲突交 UI 手动选。

   设计纪律（与 EVE-IDLE 对齐）：
   - 任何云错误绝不清空本地档；fail-closed。
   - 冲突检测只用摘要判等，绝不靠时间戳猜测「谁更新」。
   - 上传频控 / 并发锁在 CloudSaveService 内部，本层只负责触发 markDirty + maybeUpload。
   - revision 仅在真实保存成功后由 CloudSaveService 内部递增；本层信封 revision 仅作快照序号。
   ================================================================ */
(function (root) {
  "use strict";

  const Core = (typeof window !== "undefined" && window.NSK && window.NSK.Core) ? window.NSK.Core : (root.NSK && root.NSK.Core) || {};
  const Store = Core; // 别名：Core.Store 的 save/load/normalize/decodeLocalSave
  const Envelope = (typeof SaveEnvelope !== "undefined") ? SaveEnvelope
    : (root.SaveEnvelope || (Core && Core.SaveEnvelope) || null);
  const CloudSaveService = (typeof window !== "undefined" && window.CloudSaveService) ? window.CloudSaveService
    : (root.CloudSaveService || (Core && Core.CloudSaveService) || null);
  const Contract = (typeof CloudSaveContract !== "undefined") ? CloudSaveContract
    : (root.CloudSaveContract || (Core && Core.CloudSaveContract) || null);
  const Codec = (Core && Core.Codec) ? Core.Codec
    : ((typeof window !== "undefined" && window.NSK && window.NSK.Core && window.NSK.Core.Codec) ? window.NSK.Core.Codec : null);
  const createCloudProvider = (Core && Core.createCloudProvider) ? Core.createCloudProvider
    : ((root.NSK && root.NSK.Core && root.NSK.Core.createCloudProvider) || null);

  const LOCAL_SAVE_PREFIX = (Store && Store.LOCAL_SAVE_PREFIX) || "NSK2.";
  const SAVE_CODE_PREFIX = "NSK1.";
  const SAVE_CODE_PLAIN_PREFIX = "NSK1P.";
  // 存档码混淆掩码（与 NSK2 不同前缀/掩码，互不串用）
  const SAVE_CODE_MASK = "shenkong-xingjiang-share-v1";
  const SYNC_META_KEY = "nsk_sync_meta_v1";
  const DEVICE_ID_KEY = "nsk_device_id";

  // 同步元数据必须和主档使用同一持久通道。TapTap 小游戏可能没有 localStorage，
  // 此时复用 Core.Storage 的内存镜像 + tap.setStorage 适配，避免每次启动生成新设备号。
  function platformStorage() {
    try { return Core && Core.Storage && typeof Core.Storage.getItem === "function" ? Core.Storage : null; }
    catch (e) { return null; }
  }
  function metaGet(key) {
    const S = platformStorage();
    if (S) return S.getItem(key);
    try { return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null; } catch (e) { return null; }
  }
  function metaSet(key, value) {
    const S = platformStorage();
    if (S) return S.setItem(key, value);
    try { if (typeof localStorage !== "undefined") { localStorage.setItem(key, value); return true; } } catch (e) {}
    return false;
  }

  // ---------- 设备 ID（顶层，绝不进入 gameState） ----------
  function getDeviceId() {
    try {
      if (platformStorage() || (typeof localStorage !== "undefined" && localStorage.getItem)) {
        let id = metaGet(DEVICE_ID_KEY);
        if (!id) {
          id = "dev-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
          metaSet(DEVICE_ID_KEY, id);
        }
        return id;
      }
    } catch (e) { /* 忽略 */ }
    return "dev-fallback-" + Math.random().toString(36).slice(2);
  }

  // ---------- 同步元数据存储器（localStorage 适配） ----------
  const metaStore = {
    load: function () {
      try {
        const raw = metaGet(SYNC_META_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    },
    save: function (obj) {
      try {
        return metaSet(SYNC_META_KEY, JSON.stringify(obj));
      } catch (e) { /* 非致命 */ }
      return false;
    }
  };

  /* ── 对外载荷瘦身（2026-12-05）──────────────────────────────────────────
     本地档由 Store.encodeLocalSave/decodeLocalSave 统一瘦身；但存档码、文件导出
     原先直接把 live state 塞进信封，仍是整张公共星图（约 540KB 文本）。这里在
     「出信封前 slim / 拆信封后 expand」，与本地档同一套差异算法。
     · Slim 未加载时原样放行（老页面 / 自检页少了那个 script 也能用）。
     · expand 失败必须抛错：slim 载荷缺整张图，静默放行会让导入档没有星系。 */
  function _slimPayload(state) {
    const Slim = Core && Core.StarMapSlim;
    if (!state || !Slim || typeof Slim.slim !== "function") return state;
    try { return Slim.slim(state); } catch (e) { return state; }
  }
  function _expandPayload(state) {
    const Slim = Core && Core.StarMapSlim;
    if (!state || !Slim || typeof Slim.expand !== "function") return state;
    return Slim.expand(state);
  }

  // ---------- 存档码编解码 ----------
  function _xorBytes(bytes, mask) {
    const out = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ mask.charCodeAt(i % mask.length) ^ (i & 0xff);
    return out;
  }

  function encodeSaveCode(state, plain) {
    if (!Envelope) throw new Error("存档信封模块未加载");
    const env = Envelope.create({
      payload: _slimPayload(state),
      revision: Math.max(1, Persistence._rev || 1),
      deviceId: Persistence.deviceId || "",
      savedAt: Date.now(),
      gameSaveVersion: (Envelope.GAME_SAVE_SCHEMA_VERSION || 1)
    });
    const json = JSON.stringify(env);
    const bytes = Codec.utf8Encode(json);
    if (plain) {
      return SAVE_CODE_PLAIN_PREFIX + Codec.bytesToBase64Url(bytes);
    }
    return SAVE_CODE_PREFIX + Codec.bytesToBase64Url(_xorBytes(bytes, SAVE_CODE_MASK));
  }

  function decodeSaveCode(text, plain) {
    const prefix = plain ? SAVE_CODE_PLAIN_PREFIX : SAVE_CODE_PREFIX;
    const body = String(text || "").trim().slice(prefix.length);
    if (!body) throw new Error("存档码内容为空");
    let bytes = Codec.base64UrlToBytes(body);
    if (!plain) bytes = _xorBytes(bytes, SAVE_CODE_MASK);
    const json = Codec.utf8Decode(bytes);
    return _expandPayload(Envelope.decode(json).payload); // 信封自校验，失败抛错
  }

  // 统一解析外部存档文本：NSK1. / NSK1P. / NSK2. / 信封JSON / 裸 state JSON
  function importFromText(text) {
    text = String(text || "").trim();
    if (!text) throw new Error("存档内容为空");
    try {
      if (text.indexOf(SAVE_CODE_PREFIX) === 0) return decodeSaveCode(text, false);       // 已 expand
      if (text.indexOf(SAVE_CODE_PLAIN_PREFIX) === 0) return decodeSaveCode(text, true);  // 已 expand
      if (text.indexOf(LOCAL_SAVE_PREFIX) === 0) return Store.decodeLocalSave(text);     // 本地档已 expand；旧明文走这里兼容
      const obj = JSON.parse(text);
      if (Envelope && Envelope.isEnvelope(obj)) return _expandPayload(Envelope.decode(text).payload);
      return _expandPayload(obj); // 裸 state（可能是瘦身档）
    } catch (e) {
      // 兜底：试着当旧版明文 JSON 直接解析（不带任何前缀）
      try {
        if (text.charAt(0) === "{" || text.charAt(0) === "[") {
          const obj = JSON.parse(text);
          if (Envelope && Envelope.isEnvelope(obj)) return _expandPayload(Envelope.decode(text).payload);
          return _expandPayload(obj);
        }
      } catch (e2) { /* 忽略 */ }
      throw new Error("存档格式无法识别或已损坏：" + (e && e.message ? e.message : e));
    }
  }

  // 文件导出文本（信封 JSON，自校验）
  function exportFileText(state) {
    if (!Envelope) throw new Error("存档信封模块未加载");
    const env = Envelope.create({
      payload: _slimPayload(state),
      revision: Math.max(1, Persistence._rev || 1),
      deviceId: Persistence.deviceId || "",
      savedAt: Date.now(),
      gameSaveVersion: (Envelope.GAME_SAVE_SCHEMA_VERSION || 1)
    });
    return JSON.stringify(env, null, 2);
  }

  // ---------- 冲突暂存 ----------
  const Pending = { payload: null, meta: null };

  // ---------- 主管理器 ----------
  const key=Store.SAVE_KEY;
  function checked(st) {
    if(!st?.base || !st.res || !Array.isArray(st.members) || !Number.isInteger(st.version) ||
       st.version>Store.STATE_VERSION || !st.starMap?.regions?.length ||
       st.starMap.regions.some(r=>r.ring==null)) throw Error("无效或不兼容的存档");
    return st;
  }
  function valid(raw) {
    try { return !!checked(Store.decodeLocalSave(raw)); } catch (_) { return false; }
  }
  const Persistence = {
    async diagnose() {
      const report=await platformStorage().scan(key,valid);
      const cloud=this.getCloudStatus();
      return report+"\n云端="+(cloud.available?"可用":"未连接")+" 状态="+cloud.state+
        " 上传="+(this.uploadBlocked?"暂停":"允许");
    },
    backups() {
      const S=platformStorage();
      return [[key+".recent","最近备份"],[key+".history","历史备份"],["nsk_save_rescue_v1","抢救副本"]]
        .map(([k,label])=>({label,raw:S.getItem(k)})).filter(b=>valid(b.raw));
    },
    async recover(raw) {
      const S=platformStorage();
      const st=Core.normalize(checked(Store.decodeLocalSave(raw)));
      S.lock(false);
      try {
        if(!await this._commitLocal(st)) throw Error("未能确认写入，请重试");
        this.tempReadOnly = false;
        if(S.backend()==="tap") {
          try {
            const old=window.localStorage?.getItem(key);
            if(old) window.localStorage.setItem(key+".migrated",old);
          } catch(_) {}
        }
      } finally { S.lock(true); }
    },
    state: null,
    cloud: null,
    deviceId: "",
    // ★ 2026-12-23 只读临时模式：本地写入全部失败时允许用云档先进游戏，
    //   但禁止自动保存与云上传，避免「有完好云档却进不去」或误覆盖云档。
    tempReadOnly: false,
    enterReadOnly: function (cloudRaw) {
      if (!cloudRaw || typeof Store.decodeLocalSave !== "function") return null;
      const st = Core.normalize(checked(Store.decodeLocalSave(cloudRaw)));
      this.state = st;
      this.tempReadOnly = true;
      this.uploadBlocked = true;
      return st;
    },
    _rev: 1,
    _pending: Pending,

    _afterLocalSave: function (state, callback) {
      const S = platformStorage();
      if (!S || typeof S.flush !== "function") { callback(true); return; }
      Promise.resolve(S.flush(Store.SAVE_KEY)).then(function (ok) { if (ok) callback(true); else callback(false); });
    },

    _commitLocal: function (state) {
      if (this.tempReadOnly) return Promise.resolve(false);
      let ok = false;
      try { ok = !!Store.save(state); } catch (e) { return Promise.resolve(false); }
      if (!ok) return Promise.resolve(false);
      const S = platformStorage();
      return S && typeof S.flush === "function" ? Promise.resolve(S.flush(Store.SAVE_KEY)).then(function (done) { return !!done; }) : Promise.resolve(true);
    },

    // 启动：本地加载 → 云初始化 → 三方决策 → 返回结果（可能含冲突待选）
    bootstrap: async function (opts) {
      opts = opts || {};
      const self = this;
      const S=platformStorage();
      S.protect(key,valid);
      self.uploadBlocked=true;
      const keys=[key,key+".recent",key+".history","nsk_save_rescue_v1",DEVICE_ID_KEY,SYNC_META_KEY];
      const reads=[];
      for(const k of keys) {
        const read=await S.preload(k);
        reads.push(read);
        if(k===key && read.status==="error") break;
      }
      function diagnostic(read) {
        const e=read.error;
        const reason=String(e?.errMsg||e?.message||e||"unknown").replace(/NSK2\..*/g,"…").slice(0,90);
        return "（"+read.backend+" · "+reason+"）";
      }
      const raw=S.getItem(key);
      if(raw===null && reads[0].status==="ok") return {blocked:true,reason:"本机存档读取异常"};
      const blocked=reason=>({blocked:true,reason,state:null});
      if(reads[0].status==="error") return blocked("本机存档读取失败，请重试"+diagnostic(reads[0]));
      if(reads.slice(1,3).some(x=>x.status==="error")) return blocked("无法确认备份状态，请重试"+diagnostic(reads.slice(1,3).find(x=>x.status==="error")));
      if(S.backend()==="tap" || (S.backend()==="tapfile" && !raw)) {
        let legacy;
        try {
          legacy=window.localStorage?.getItem(key);
          if(legacy===window.localStorage?.getItem(key+".migrated")) legacy=null;
        } catch(_) { if(!raw) return blocked("无法确认浏览器旧档"); }
        if(legacy && legacy!==raw) return {...blocked("发现浏览器旧档，请选择进度"),legacy,current:raw};
      }
      const damaged=raw!=null && !valid(raw);
      const recovery=damaged || (!raw && self.backups().length>0);
      if(reads.slice(4).some(x=>x.status==="error")) {
        if(!raw || damaged) return blocked("同步记录读取失败，请重试");
        const state=Store.load();
        if(!state) return blocked("无法读取存档");
        S.lock(false);self.state=state;
        return {state,localOnly:true};
      }
      self.deviceId = getDeviceId();
      return Promise.resolve().then(function () {
        let local = null;
        try { if(!damaged) local = Store.load(); } catch (e) { local = null; }

        if(raw && !damaged && !local) return blocked("存档加载失败");
        const provider = (typeof createCloudProvider === "function") ? createCloudProvider() : null;
        self.cloud = (typeof CloudSaveService === "function")
          ? new CloudSaveService({
              provider: provider,
              deviceId: self.deviceId,
              metaStore: metaStore,
              gameSaveVersion: (Envelope && Envelope.GAME_SAVE_SCHEMA_VERSION) || 1
            })
          : null;

        let cloudAvail = false;

        const finish = function (avail) {
          cloudAvail = avail;
          const result = { state: local, needsChoice: false, cloudAvailable: cloudAvail, cloudState: self.cloud ? self.cloud.status() : { available: false }, conflict: null };

          const offline=()=>{
            self.uploadBlocked=true;
            if(!local) return {...blocked("云存档暂时无法确认，请检查 TapTap 登录和网络后重新读取"),cloudUnconfirmed:true};
            result.localOnly=true;
            return finalize(result);
          };
          if(!cloudAvail && (opts.requireCloud || typeof window.tap?.getCloudSaveManager==="function" || self.cloud?.getSyncMeta()?.lastCloudChecksum)) return offline();
          if (cloudAvail && self.cloud) {
            return Promise.resolve(self.cloud.fetchCloudEnvelope({ timeoutMs: 15000 })).then(function (c) {
              if(c.status!=="ok" && c.status!=="none") return offline();
              if(recovery) {
                const result=blocked("请选择可恢复的进度");
                if(c.status==="ok") result.cloudRaw=Store.encodeLocalSave(checked(_expandPayload(c.envelope.payload)));
                return result;
              }
              self.uploadBlocked=false;
              const hasLocal = !!local;
              const hasCloud = c.status === "ok";
              const localChecksum = hasLocal ? Envelope.checksum(local) : "";
              const cloudChecksum = (c.status === "ok") ? c.envelope.checksum : "";
              const lastCloud = self.cloud.getSyncMeta().lastCloudChecksum;
              const decision = self.cloud.decideResolution({
                hasLocal: hasLocal, hasCloud: hasCloud,
                localChecksum: localChecksum, cloudChecksum: cloudChecksum, lastCloudChecksum: lastCloud
              });

              if (decision.decision === "use-cloud") {
                const cloudPayload = _expandPayload(c.envelope.payload); // 兼容将来云端也存瘦身档
                const cloudRaw=Store.encodeLocalSave(checked(cloudPayload));
                const selected=Core.normalize(checked(cloudPayload));
                S.lock(false);
                return self._commitLocal(selected).then(function (committed) {
                  if (!committed) {
                    S.lock(true);
                    self.uploadBlocked=true;
                    const err=S.status().lastError;
                    const msg=String(err?.errMsg || err?.message || err || "");
                    const hint=/quota|exceed|space|limit|容量|空间/i.test(msg) ? "本机存储空间不足"
                      : /timeout/i.test(msg) ? "本机存储超时" : /readback/i.test(msg) ? "本机回读不一致" : "未能确认本机写入";
                    return {...blocked("已读取云存档，"+hint+"。请先备份存档码，再点云端重试"),
                      cloudRaw,current:raw,cloudWriteFailed:true};
                  }
                  local=selected;
                  self.cloud.recordLocal(cloudChecksum, Date.now());
                  self.cloud.recordCloudBaseline(c.envelope.checksum, c.meta.archiveId);
                  result.state = local;
                  return finalize(result);
                });
              } else if (decision.decision === "conflict") {
                const conflictPayload = _expandPayload(c.envelope.payload);
                self._pending.payload = Core.normalize(checked(conflictPayload));
                self._pending.meta = {
                  checksum: c.envelope.checksum,
                  archiveId: c.meta.archiveId,
                  savedAt: c.envelope.savedAt
                };
                result.needsChoice = true;
                result.conflict = {
                  localSavedAt: local && typeof local.lastSeen === "number" ? local.lastSeen : 0,
                  cloudSavedAt: c.envelope.savedAt || 0
                };
                result.state = local; // 暂保留本地
              } else {
                // new / use-local / identical → 保留本地
                result.state = local;
              }
              result.cloudState = self.cloud.status();
              return finalize(result);
            }).catch(offline);
          }
          return finalize(result);
        };

        async function finalize(result) {
          if(recovery) return blocked("主档异常，请选择备份或导入进度");
          S.lock(false);
          if (!result.state) {
            const Engine = (typeof window !== "undefined" && window.NSK && window.NSK.Engine) ? window.NSK.Engine : null;
            const Data = (typeof window !== "undefined" && window.NSK && window.NSK.Data) ? window.NSK.Data : null;
            if (Engine && Engine.State && Engine.State.defaultState) {
              result.state = Engine.State.defaultState(opts.now || Date.now(), Data);
              const created = result.state;
              if(!await self._commitLocal(created)){ S.lock(true); return blocked("新档写入失败，请检查剩余空间"); }
              if (cloudAvail && self.cloud) {
                self._afterLocalSave(created, function (committed) {
                  if (!committed) return;
                  self.cloud.recordLocal(Envelope.checksum(created), Date.now());
                  self.cloud.markDirty();
                  self.cloud.maybeUpload(created);
                });
              }
            }
          }
          self.state = result.state;
          self.tempReadOnly = false;
          self._rev = Math.max(1, (self.cloud && self.cloud.getSyncMeta && self.cloud.getSyncMeta().localRevision) || 1);
          return result;
        }

        // init 可能是异步（TapTap）或同步（Noop 返回 Promise.resolve(false)）
        if (self.cloud && self.cloud.init) {
          let timer;
          const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(false),15000);});
          return Promise.race([self.cloud.init(),timeout]).finally(()=>clearTimeout(timer)).then(finish,()=>finish(false));
        }
        return finish(cloudAvail);
      });
    },

    // 冲突解决：choice = 'local' | 'cloud'
    resolveConflict: async function (choice) {
      const self = this;
      if (!self._pending.payload) return self.state;
      self.switching=true;
      try {
      if (choice === "cloud" && self._pending.payload) {
        const st = self._pending.payload;
        return await self._commitLocal(st).then(function (committed) {
          if (!committed) throw Error("云存档未能写入本机");
          self.state = st;
          if (self.cloud && self.cloud.isAvailable()) {
            const cs = Envelope.checksum(st);
            self.cloud.recordLocal(cs, Date.now());
            if (self._pending.meta) self.cloud.recordCloudBaseline(self._pending.meta.checksum, self._pending.meta.archiveId);

          }
          self._pending.payload = null; self._pending.meta = null;
          return st;
        });
      }
      // 'local'：保留当前本地，并把本地推上云以建立基线
      if (self.cloud && self.cloud.isAvailable() && self._pending.payload) {
        if(!await self._commitLocal(self.state)) throw Error("本机写入失败");
        const cs = Envelope.checksum(self.state);
        self.cloud.recordLocal(cs, Date.now());
        self.cloud.markDirty();
        self.cloud.maybeUpload(self.state);
      }
      self._pending.payload = null; self._pending.meta = null;
      return self.state;
      } finally { self.switching=false; }
    },

    // 常规保存：写本地 NSK2 + 标记云脏
    save: function (state) {
      if(this.tempReadOnly) return false;   // 只读临时模式：绝不写本机、绝不标脏云档
      if(this.switching || this.deleting) return false;
      this.state = state || this.state;
      if (!this.state) return false;
      let ok = false;
      try { ok = Store.save(this.state); } catch (e) { return false; }
      // 本地没写进去就别把云标脏，也别把失败当成功（#59）：
      //   调用点大多不看返回值，真正的播报由 UI 的存档体检读 Store.saveStats().ok 做。
      if (!ok) return false;
      this._rev += 1;
      if (!this.uploadBlocked && !this._pending.payload && this.cloud && this.cloud.isAvailable()) {
        const cloud = this.cloud, saved = JSON.parse(JSON.stringify(this.state));
        this._afterLocalSave(saved, function (committed) {
          if (!committed) return;
          try {
            const cs = Envelope.checksum(saved);
            cloud.recordLocal(cs, Date.now());
            cloud.markDirty();
            cloud.maybeUpload(saved);
          } catch (e) { /* 云失败不影响本地 */ }
        });
      }
      return true;
    },

    load: function () { return Store.load(); },
    wipe: function () { return Store.wipe(); },

    // 删除：清本地全端副本 + 删云端；任何失败必须透出，绝不谎报成功（2026-12-25 方案 A + 本地全端清除）
    deleteSave: async function () {
      const self = this;
      self.deleting=true;
      const S=platformStorage();
      let wiped = false;
      if (S && typeof S.purge === "function") {
        wiped = await S.purge(key, [SYNC_META_KEY]);
      } else {
        Store.wipe();
        for(const k of [key+".recent",key+".history",key+".migrated",key+".pendingFile","nsk_save_rescue_v1",SYNC_META_KEY]) if(S.getItem(k)!=null) S.removeItem(k);
        wiped = await S.flush(key);
      }
      if (!wiped || S.getItem(key)!=null) {
        self.deleting=false;
        throw Error("本机存档删除失败：仍有残留副本，请重试");
      }
      self.state = null;
      self._pending.payload = null; self._pending.meta = null;
      const tapCloud = (typeof window !== "undefined" && window.tap && typeof window.tap.getCloudSaveManager === "function");
      if (!self.cloud || !self.cloud.isAvailable()) {
        if (tapCloud) {
          const e = new Error("本机存档已删除，但云端连接不可用，无法确认云端存档已删除；请联网后重试删除存档");
          e.localDeleted = true;
          throw e;
        }
        return true; // 纯本地模式，无云端
      }
      if (typeof self.cloud.deleteCloud !== "function") return true;
      try {
        await self.cloud.deleteCloud();
        return true;
      } catch (e) {
        const err = new Error("本机存档已删除，但云端存档删除失败：" + ((e && e.message) || String(e)) + "（请联网后重试删除存档）");
        err.localDeleted = true;
        err.cloudError = e;
        throw err;
      }
    },

    getCloudStatus: function () {
      return this.cloud ? this.cloud.status() : { available: false, state: "local-only" };
    },

    recoveryCode(raw) { return encodeSaveCode(checked(Store.decodeLocalSave(raw)), false); },
    exportCode: function (plain) { return encodeSaveCode(this.state, !!plain); },
    exportFileText: function () { return exportFileText(this.state); },
    importFromText: function (text) {
      const st = checked(importFromText(text));
      return Core.normalize ? Core.normalize(st) : st;
    }
  };

  const api = Persistence;
  if (typeof window !== "undefined") window.Persistence = api;
  if (typeof window !== "undefined") {
    window.NSK = window.NSK || {};
    window.NSK.Core = window.NSK.Core || {};
    window.NSK.Core.Persistence = api;
  }
  root.NSK = root.NSK || {};
  root.NSK.Core = root.NSK.Core || {};
  root.NSK.Core.Persistence = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
