// 深空星疆 —— Engine.AdFree：设备绑定的离线免广授权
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
  let activeInstallId = "";

  function codec() {
    return (root.NSK && root.NSK.Core && root.NSK.Core.Codec) || null;
  }

  function requestCode(installId) {
    const C = codec();
    const id = String(installId || "").trim();
    if (!C || !id) return "";
    const request = { v: 1, p: "DSF", i: id };
    return "NSK-REQ1." + C.bytesToBase64Url(C.utf8Encode(JSON.stringify(request)));
  }

  function isSupported() {
    return !!(codec() && root.crypto && root.crypto.subtle);
  }

  function decodeLicense(code) {
    const C = codec();
    const parts = String(code || "").replace(/\s+/g, "").split(".");
    if (!C || parts.length !== 3 || parts[0] !== "NSK-AD1") return null;
    let payload;
    try { payload = JSON.parse(C.utf8Decode(C.base64UrlToBytes(parts[1]))); }
    catch (_) { return null; }
    if (!payload || payload.v !== 1 || payload.p !== "DSF" || payload.e !== "adfree"
      || typeof payload.i !== "string" || !payload.i || !Number.isFinite(Number(payload.t))) return null;
    return { payload: payload, signed: parts[1], signature: C.base64UrlToBytes(parts[2]), normalized: parts.join(".") };
  }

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

  async function verify(code, installId) {
    const C = codec();
    const parsed = decodeLicense(code);
    const id = String(installId || "").trim();
    if (!parsed) return { ok: false, reason: "format" };
    if (!id || parsed.payload.i !== id) return { ok: false, reason: "device" };
    if (!C || !root.crypto || !root.crypto.subtle) return { ok: false, reason: "crypto-unavailable" };
    try {
      const key = await getPublicKey();
      const valid = await root.crypto.subtle.verify(
        { name: "RSASSA-PKCS1-v1_5" }, key, parsed.signature, C.utf8Encode(parsed.signed)
      );
      if (!valid) return { ok: false, reason: "signature" };
      return { ok: true, code: parsed.normalized, installId: id };
    } catch (_) {
      return { ok: false, reason: "crypto-unavailable" };
    }
  }

  async function restore(state, installId) {
    activeCode = "";
    activeInstallId = "";
    const code = state && typeof state.adFreeLicense === "string" ? state.adFreeLicense : "";
    if (!code) return false;
    const result = await verify(code, installId);
    if (!result.ok) return false;
    activeCode = result.code;
    activeInstallId = result.installId;
    return true;
  }

  async function redeem(state, code, installId) {
    if (!state || typeof state !== "object") return { ok: false, reason: "state" };
    const result = await verify(code, installId);
    if (!result.ok) return result;
    state.adFreeLicense = result.code;
    activeCode = result.code;
    activeInstallId = result.installId;
    return { ok: true };
  }

  function isActive(state, installId) {
    if (root.NSK && root.NSK.Build && root.NSK.Build.alwaysAdFree) return true;
    const code = state && typeof state.adFreeLicense === "string" ? state.adFreeLicense : "";
    return !!(activeCode && code === activeCode && String(installId || "").trim() === activeInstallId);
  }

  const api = { requestCode, isSupported, verify, restore, redeem, isActive };
  root.NSK = root.NSK || {};
  root.NSK.Engine = root.NSK.Engine || {};
  root.NSK.Engine.AdFree = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
