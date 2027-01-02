  // 深空星疆 —— Engine.AdFree：军团绑定的月卡 / 永久授权，兼容旧设备码
(function (root) {
  "use strict";

  const PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAxCrY9ZUM919r5gpvavaY
zQaC2GsL6F2Uz2h544E3OyRL7kduE31bf+C0ST3WlB0WIwMvsXSS16sj3RF3nC/T
knfZqd/q+vKPDTJeBOuna8twis83DzUBt2UovoMRsodcol+RHpllS+tbY7+1vtFy
zjoCubyD0o0eGiMVdY4SocMqd/wUsFC++HPDFdNHwH1YIfQ4Q8ywRvFjnxqsxcHY
r3zel2kMQzdtmZyddq9Y69Hq3ghes7ti+FW79giLp23KUESYf4DA35vnDzK6nU2i
feLRN2vTC7pOjsKJfs6e+Ru3pZgPG9/d4DR2AYWAx1xSxjR1QJ5KFEq72kPlFT5o
wwIDAQAB
-----END PUBLIC KEY-----`;

  let importedKey = null;
  let activeCode = "";
  let activeBinding = "";
  let activeBindingType = "";
  let activeExpiresAt = 0;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const DAILY_FREE_LIMIT = 130; // 免广授权每日免广次数上限

  function codec() {
    return (root.NSK && root.NSK.Core && root.NSK.Core.Codec) || null;
  }

  function requestCode(state) {
    const C = codec();
    const id = root.NSK.Core.ensureCorpsUid(state);
    if (!C || !id) return "";
    const request = { v: 2, p: "DSF", u: id };
    return "NSK-REQ2." + C.bytesToBase64Url(C.utf8Encode(JSON.stringify(request)));
  }

  function isSupported() {
    return !!(codec() && root.crypto && root.crypto.subtle);
  }

  function decodeLicense(code) {
    const C = codec();
    const parts = String(code || "").replace(/\s+/g, "").split(".");
    if (!C || parts.length !== 3 || !["NSK-AD1","NSK-AD2","NSK-AD3"].includes(parts[0])) return null;
    let payload;
    try { payload = JSON.parse(C.utf8Decode(C.base64UrlToBytes(parts[1]))); }
    catch (_) { return null; }
    if (!payload || parts[0] !== "NSK-AD" + payload.v || ![1,2,3].includes(payload.v) || payload.p !== "DSF" || payload.e !== "adfree"
      || !Number.isFinite(Number(payload.t))) return null;
    if (payload.v === 1 ? typeof payload.i !== "string" || !payload.i
        : payload.v === 2 ? typeof payload.u !== "string" || !/^DSF(?:-[A-F0-9]{4}){4}$/.test(payload.u)
          : !((typeof payload.u === "string" && /^DSF(?:-[A-F0-9]{4}){4}$/.test(payload.u) && !payload.i)
            || (typeof payload.i === "string" && !!payload.i && !payload.u))) return null;
    if (payload.v === 3 && payload.tier !== "monthly" && payload.tier !== "permanent") return null;
    if (payload.v === 3 && payload.tier === "monthly"
        && (!Number.isFinite(Number(payload.x)) || Number(payload.x) <= Number(payload.t)
          || Number(payload.x) - Number(payload.t) > 30 * DAY_MS + 60000)) return null;
    return { payload: payload, signed: parts[1], signature: C.base64UrlToBytes(parts[2]), normalized: parts.join(".") };
  }

  function bindingOf(payload) {
    return (payload.v === 1 || (payload.v === 3 && payload.i)) ? "device" : "corps";
  }
  function tierOf(payload) { return payload && payload.v === 3 ? payload.tier : "permanent"; }
  function expiresAtOf(payload) { return tierOf(payload) === "monthly" ? Number(payload.x) : 0; }

  async function getPublicKey() {
    if (importedKey) return importedKey;
    const C = codec();
    const subtle = root.crypto && root.crypto.subtle;
    if (!C || !subtle) throw new Error("crypto-unavailable");
    const body = PUBLIC_KEY_PEM.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
    const keyBytes = C.base64UrlToBytes(body.replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, ""));
    importedKey = await subtle.importKey("spki", keyBytes, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    return importedKey;
  }

  async function verify(code, installId, state) {
    const C = codec();
    let parsed;
    try { parsed = decodeLicense(code); } catch (_) { return { ok:false, reason:"format" }; }
    const id = String(installId || "").trim();
    if (!parsed) return { ok: false, reason: "format" };
    const bindingType = bindingOf(parsed.payload);
    if (bindingType === "device" && (!id || parsed.payload.i !== id)) return { ok: false, reason: "device" };
    if (bindingType === "corps" && parsed.payload.u !== state?.corpsUid) return { ok: false, reason: "corps" };
    if (!C || !root.crypto || !root.crypto.subtle) return { ok: false, reason: "crypto-unavailable" };
    try {
      const key = await getPublicKey();
      const valid = await root.crypto.subtle.verify(
        { name: "RSASSA-PKCS1-v1_5" }, key, parsed.signature, C.utf8Encode(parsed.signed)
      );
      if (!valid) return { ok: false, reason: "signature" };
      const expiresAt = expiresAtOf(parsed.payload);
      if (expiresAt && Date.now() >= expiresAt) return { ok: false, reason: "expired", expiresAt: expiresAt };
      return { ok: true, code: parsed.normalized, binding: bindingType === "device" ? id : parsed.payload.u,
        bindingType: bindingType, tier: tierOf(parsed.payload), expiresAt: expiresAt };
    } catch (_) {
      return { ok: false, reason: "crypto-unavailable" };
    }
  }

  async function restore(state, installId) {
    activeCode = "";
    activeBinding = "";
    activeBindingType = "";
    activeExpiresAt = 0;
    const code = state && typeof state.adFreeLicense === "string" ? state.adFreeLicense : "";
    if (!code) return false;
    const result = await verify(code, installId, state);
    if (!result.ok) return false;
    activeCode = result.code;
    activeBinding = result.binding;
    activeBindingType = result.bindingType;
    activeExpiresAt = result.expiresAt;
    return true;
  }

  async function redeem(state, code, installId) {
    if (!state || typeof state !== "object") return { ok: false, reason: "state" };
    const result = await verify(code, installId, state);
    if (!result.ok) return result;
    if (state.adFreeLicense) {
      const existing = await verify(state.adFreeLicense, installId, state);
      if (existing.ok && existing.tier === "permanent" && result.tier === "monthly")
        return { ok:false, reason:"already-permanent" };
      if (existing.ok && existing.tier === "monthly" && result.tier === "monthly" && existing.expiresAt >= result.expiresAt)
        return { ok:false, reason:"existing-later", expiresAt: existing.expiresAt };
      if (result.code.startsWith("NSK-AD1.") && state.adFreeLicense.startsWith("NSK-AD2.") && existing.ok)
        return { ok:false, reason:"already-corps" };
    }
    state.adFreeLicense = result.code;
    activeCode = result.code;
    activeBinding = result.binding;
    activeBindingType = result.bindingType;
    activeExpiresAt = result.expiresAt;
    return { ok: true };
  }

  function isActive(state, installId) {
    if (root.NSK && root.NSK.Build && root.NSK.Build.alwaysAdFree) return true;
    const code = state && typeof state.adFreeLicense === "string" ? state.adFreeLicense : "";
    const defaultInstallId = root.NSK && root.NSK.Core && root.NSK.Core.Persistence
      ? root.NSK.Core.Persistence.deviceId : "";
    const binding = activeBindingType === "corps" ? state && state.corpsUid : String(installId || defaultInstallId || "").trim();
    return !!(activeCode && code === activeCode && binding === activeBinding && (!activeExpiresAt || Date.now() < activeExpiresAt));
  }

  function status(state, installId) {
    if (root.NSK && root.NSK.Build && root.NSK.Build.alwaysAdFree)
      return { active: true, tier: "permanent", expiresAt: 0, source: "apk" };
    const code = state && typeof state.adFreeLicense === "string" ? state.adFreeLicense : "";
    const parsed = decodeLicense(code);
    if (!parsed) return { active: false, tier: "none", expiresAt: 0, expired: false };
    const expiresAt = expiresAtOf(parsed.payload);
    const defaultInstallId = root.NSK && root.NSK.Core && root.NSK.Core.Persistence
      ? root.NSK.Core.Persistence.deviceId : "";
    const binding = bindingOf(parsed.payload) === "corps" ? (state && state.corpsUid) : String(installId || defaultInstallId || "").trim();
    const bound = binding === (bindingOf(parsed.payload) === "device" ? parsed.payload.i : parsed.payload.u);
    const expired = !!(expiresAt && Date.now() >= expiresAt);
    const active = !!(activeCode && code === activeCode && binding === activeBinding && bound && !expired);
    return { active: active, tier: tierOf(parsed.payload), expiresAt: expiresAt, expired: expired };
  }

  function perkMultiplier(state, perk, installId) {
    if (!isActive(state, installId)) return 1;
    return perk === "rareDrop" || perk === "npcXp" ? 2 : 1;
  }

  function dayKey(atTime) {
    const t = typeof atTime === "number" && Number.isFinite(atTime) ? atTime : Date.now();
    const d = new Date(t + 8 * 60 * 60 * 1000);
    return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
  }

  function usageOf(state, atTime) {
    const key = dayKey(atTime);
    const usage = state && state.adFreeDailyUsage;
    const used = usage && usage.day === key ? Math.max(0, Math.floor(Number(usage.count) || 0)) : 0;
    return { day: key, used: Math.min(DAILY_FREE_LIMIT, used), remaining: Math.max(0, DAILY_FREE_LIMIT - used), limit: DAILY_FREE_LIMIT };
  }

  function consumeUse(state, purpose, atTime, installId) {
    if (!state || typeof state !== "object") return { ok: false, reason: "state" };
    if (!isActive(state, installId)) return { ok: false, reason: "inactive" };
    const current = usageOf(state, atTime);
    if (current.remaining <= 0) return { ok: false, reason: "daily-cap", ...current };
    const usage = state.adFreeDailyUsage && typeof state.adFreeDailyUsage === "object" && !Array.isArray(state.adFreeDailyUsage)
      ? state.adFreeDailyUsage : (state.adFreeDailyUsage = { day: current.day, count: 0 });
    if (usage.day !== current.day) { usage.day = current.day; usage.count = 0; }
    usage.count = Math.max(0, Math.floor(Number(usage.count) || 0)) + 1;
    if (!usage.purposes || typeof usage.purposes !== "object" || Array.isArray(usage.purposes)) usage.purposes = {};
    const key = String(purpose || "other").slice(0, 32);
    usage.purposes[key] = (Math.max(0, Math.floor(Number(usage.purposes[key]) || 0)) + 1);
    state._dirty = true;
    return { ok: true, day: usage.day, used: usage.count, remaining: Math.max(0, DAILY_FREE_LIMIT - usage.count), limit: DAILY_FREE_LIMIT };
  }

  const api = { DAILY_FREE_LIMIT, requestCode, isSupported, verify, restore, redeem, isActive, status, perkMultiplier, usageOf, consumeUse };
  root.NSK = root.NSK || {};
  root.NSK.Engine = root.NSK.Engine || {};
  root.NSK.Engine.AdFree = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
