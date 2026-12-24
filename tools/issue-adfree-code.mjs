// Offline issuer for device-bound ad-free licenses.
// Usage: node tools/issue-adfree-code.mjs NSK-REQ1.<payload>
// Signing key: .local-secrets/adfree-private.pem (never include in a game package or commit).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const keyPath = path.join(root, ".local-secrets", "adfree-private.pem");
const input = process.argv[2] || "";

function fail(message) {
  process.stderr.write(message + "\n");
  process.exit(1);
}

const parts = input.trim().replace(/\s+/g, "").split(".");
if (parts.length !== 2 || parts[0] !== "NSK-REQ1") fail("请输入游戏显示的 NSK-REQ1 授权申请码。");
let request;
try { request = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")); }
catch (_) { fail("申请码格式无效。"); }
if (!request || request.v !== 1 || request.p !== "DSF" || typeof request.i !== "string" || !request.i) {
  fail("申请码内容无效或不属于本游戏。");
}
if (!fs.existsSync(keyPath)) fail("本机缺少签发私钥，无法生成兑换码。");

const license = { v: 1, p: "DSF", e: "adfree", i: request.i, t: Date.now() };
const payload = Buffer.from(JSON.stringify(license), "utf8").toString("base64url");
const signature = crypto.sign("sha256", Buffer.from(payload, "ascii"), fs.readFileSync(keyPath)).toString("base64url");
process.stdout.write("NSK-AD1." + payload + "." + signature + "\n");
