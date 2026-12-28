// 深空星疆 —— BGM 与界面音效
(function (root) {
  "use strict";

  const STORE_KEY = "nsk_audio_prefs_v1";
  const DEFAULTS = { bgmEnabled: true, bgmVolume: 60, sfxEnabled: true, sfxVolume: 55 };
  let prefs = Object.assign({}, DEFAULTS);
  let initialized = false;
  let bgm = null;
  let audioCtx = null;
  let unlockBound = false;
  let lastSfxAt = Object.create(null);
  let lastAnySfxAt = 0;

  function clampVolume(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fallback;
  }
  function storage() {
    try { return root.NSK && root.NSK.Core && root.NSK.Core.Storage; } catch (_) { return null; }
  }
  function readPrefs() {
    const S = storage();
    try {
      const raw = S && S.getItem(STORE_KEY);
      const saved = raw ? JSON.parse(raw) : null;
      if (saved && typeof saved === "object") {
        prefs = {
          bgmEnabled: saved.bgmEnabled !== false,
          bgmVolume: clampVolume(saved.bgmVolume, DEFAULTS.bgmVolume),
          sfxEnabled: saved.sfxEnabled !== false,
          sfxVolume: clampVolume(saved.sfxVolume, DEFAULTS.sfxVolume),
        };
      }
    } catch (_) { prefs = Object.assign({}, DEFAULTS); }
  }
  function savePrefs() {
    const S = storage();
    try { return !!(S && S.setItem && S.setItem(STORE_KEY, JSON.stringify(prefs))); }
    catch (_) { return false; }
  }
  // 平台、页面、窗口可以分别进入后台。只解除对应的暂停原因。
  const blocked = new Set();
  function background() {
    return blocked.size > 0 || !!root.document?.hidden;
  }
  function lifecycle(reason, inactive) {
    const wasBlocked = blocked.size > 0;
    if (inactive) blocked.add(reason);
    else blocked.delete(reason);
    if (background()) {
      pauseBgm();
      if (audioCtx?.state === "running") {
        try { audioCtx.suspend().catch(function () {}); } catch (_) {}
      }
    } else if (wasBlocked && prefs.bgmEnabled) {
      startBgm();
    }
  }
  let tapBound = false;
  function bindPlatform() {
    const tap = root.tap;
    if (tapBound || typeof tap?.onHide !== "function" || typeof tap?.onShow !== "function") return;
    try {
      tap.onShow(() => lifecycle("tap", false));
      tap.onHide(() => lifecycle("tap", true));
      tapBound = true;
    } catch (_) {}
  }
  function bindLifecycle() {
    const doc = root.document;
    if (!doc) return;
    doc.addEventListener("visibilitychange", () => lifecycle("visibility", doc.hidden));
    doc.addEventListener("freeze", () => lifecycle("freeze", true));
    doc.addEventListener("resume", () => lifecycle("freeze", false));
    root.addEventListener("pagehide", () => lifecycle("page", true));
    root.addEventListener("pageshow", () => lifecycle("page", false));
    root.addEventListener("blur", () => lifecycle("focus", true));
    root.addEventListener("focus", () => lifecycle("focus", false));
    if (doc.hidden) blocked.add("visibility");
    bindPlatform();
    if (!tapBound && root.setTimeout) {
      for (const delay of [500, 2000, 5000]) root.setTimeout(bindPlatform, delay);
    }
  }
  function ensureBgm() {
    if (bgm || !root.document) return bgm;
    bgm = root.document.createElement("audio");
    bgm.src = "assets/audio/deep_space_voyage_gameloop_v7.m4a";
    bgm.loop = true;
    bgm.addEventListener("playing", () => {
      if (background() || !prefs.bgmEnabled) pauseBgm();
    });
    bgm.preload = "none";
    bgm.setAttribute("aria-hidden", "true");
    bgm.volume = prefs.bgmVolume / 100;
    return bgm;
  }
  function startBgm() {
    const el = ensureBgm();
    if (!el || background() || !prefs.bgmEnabled) return Promise.resolve(false);
    el.muted = false;
    el.volume = prefs.bgmVolume / 100;
    if (!el.paused) return Promise.resolve(true);
    try {
      const result = el.play();
      return result && typeof result.then === "function" ? result.then(function () {
        if (background() || !prefs.bgmEnabled) { pauseBgm(); return false; }
        return true;
      }, function () { return false; }) : Promise.resolve(true);
    } catch (_) { return Promise.resolve(false); }
  }
  function pauseBgm() {
    if (bgm) { try { bgm.muted = true; bgm.pause(); } catch (_) {} }
  }
  function unlockAudio() {
    bindPlatform();
    if (background()) return;
    startBgm();
    if (audioCtx && audioCtx.state === "suspended") {
      try { audioCtx.resume().catch(function () {}); } catch (_) {}
    }
  }
  function bindUnlock() {
    if (unlockBound || !root.document) return;
    unlockBound = true;
    ["pointerdown", "touchstart", "keydown"].forEach(function (name) {
      root.document.addEventListener(name, unlockAudio, { capture: true, passive: true });
    });
  }
  function bindUiSounds() {
    if (!root.document) return;
    root.document.addEventListener("click", function (event) {
      const target = event.target && event.target.closest
        ? event.target.closest('button, [role="button"], a[href], input[type="button"], input[type="submit"]') : null;
      if (!target || target.disabled || target.getAttribute("aria-disabled") === "true" || target.closest("[data-no-sfx]")) return;
      playSfx("ui");
    }, true);
  }
  function ensureContext() {
    if (audioCtx) return audioCtx;
    const Ctx = root.AudioContext || root.webkitAudioContext;
    if (!Ctx) return null;
    try { audioCtx = new Ctx(); } catch (_) { audioCtx = null; }
    return audioCtx;
  }
  function tone(ctx, at, from, to, dur, shape, amp) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = shape || "sine";
    osc.frequency.setValueAtTime(Math.max(1, from), at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), at + dur);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp), at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(at); osc.stop(at + dur + 0.025);
  }
  function noise(ctx, at, dur, amp, cutoff) {
    const length = Math.max(1, Math.ceil(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = buffer; filter.type = "lowpass"; filter.frequency.setValueAtTime(cutoff || 2400, at);
    filter.frequency.exponentialRampToValueAtTime(180, at + dur);
    gain.gain.setValueAtTime(Math.max(0.0002, amp), at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
    src.start(at); src.stop(at + dur + 0.02);
  }
  function synth(kind, ctx, volume) {
    const t = ctx.currentTime + 0.012;
    const v = Math.max(0, Math.min(1, volume));
    if (kind === "ui") tone(ctx, t, 760, 520, 0.055, "sine", 0.045 * v);
    else if (kind === "laser") tone(ctx, t, 1120, 170, 0.13, "sawtooth", 0.11 * v);
    else if (kind === "cannon") { tone(ctx, t, 145, 52, 0.17, "square", 0.14 * v); noise(ctx, t, 0.13, 0.08 * v, 1300); }
    else if (kind === "missile") { tone(ctx, t, 260, 690, 0.30, "sawtooth", 0.075 * v); noise(ctx, t, 0.28, 0.065 * v, 1700); }
    else if (kind === "shield") { tone(ctx, t, 680, 310, 0.20, "sine", 0.12 * v); tone(ctx, t + 0.035, 1020, 480, 0.12, "triangle", 0.055 * v); }
    else if (kind === "destroy") { tone(ctx, t, 95, 29, 0.36, "sawtooth", 0.13 * v); noise(ctx, t, 0.32, 0.075 * v, 780); }
    else { tone(ctx, t, 260, 78, 0.12, "triangle", 0.10 * v); noise(ctx, t, 0.10, 0.055 * v, 2100); }
  }
  function playSfx(kind) {
    if (background() || !prefs.sfxEnabled || prefs.sfxVolume <= 0) return false;
    const now = Date.now();
    const id = String(kind || "hit");
    const perKind = id === "destroy" ? 200 : id === "ui" ? 70 : 95;
    if (now - (lastSfxAt[id] || 0) < perKind || now - lastAnySfxAt < 58) return false;
    lastSfxAt[id] = lastAnySfxAt = now;
    const ctx = ensureContext();
    if (!ctx) return false;
    const run = function () { if (!background() && prefs.sfxEnabled) synth(id, ctx, prefs.sfxVolume / 100); };
    if (ctx.state === "suspended") { try { ctx.resume().then(run).catch(function () {}); } catch (_) {} }
    else run();
    return true;
  }
  function getSettings() { return Object.assign({}, prefs); }
  function setSettings(patch, persist) {
    patch = patch || {};
    if (Object.prototype.hasOwnProperty.call(patch, "bgmEnabled")) prefs.bgmEnabled = !!patch.bgmEnabled;
    if (Object.prototype.hasOwnProperty.call(patch, "sfxEnabled")) prefs.sfxEnabled = !!patch.sfxEnabled;
    if (Object.prototype.hasOwnProperty.call(patch, "bgmVolume")) prefs.bgmVolume = clampVolume(patch.bgmVolume, prefs.bgmVolume);
    if (Object.prototype.hasOwnProperty.call(patch, "sfxVolume")) prefs.sfxVolume = clampVolume(patch.sfxVolume, prefs.sfxVolume);
    const el = ensureBgm();
    if (el) el.volume = prefs.bgmVolume / 100;
    if (prefs.bgmEnabled) startBgm(); else pauseBgm();
    if (persist !== false) savePrefs();
    return getSettings();
  }
  function init() {
    if (initialized) return;
    initialized = true;
    readPrefs();
    bindLifecycle();
    bindUnlock();
    bindUiSounds();
    ensureBgm();
    if (prefs.bgmEnabled) startBgm();
  }

  root.NSK = root.NSK || {};
  root.NSK.Core = root.NSK.Core || {};
  root.NSK.Core.Audio = { init: init, getSettings: getSettings, setSettings: setSettings, saveSettings: savePrefs, playSfx: playSfx };
})(typeof window !== "undefined" ? window : this);
