// Offline issuer for corps-bound or legacy device-bound ad-free licenses.
// Usage: node tools/issue-adfree-code.mjs NSK-REQ2.<payload> monthly|permanent
// Signing key: .local-secrets/adfree-private.pem (never include in a game package or commit).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const keyPath = path.join(root, ".local-secrets", "adfree-private.pem");
const input = process.argv[2] || "";
const tier = String(process.argv[3] || "").toLowerCase();

function fail(message) {
  process.stderr.write(message + "\n");
  process.exit(1);
}

const parts = input.trim().replace(/\s+/g, "").split(".");
if (parts.length !== 2 || !["NSK-REQ1","NSK-REQ2"].includes(parts[0])) fail("请输入游戏显示的 NSK-REQ2 或旧版 NSK-REQ1 授权申请码。");
let request;
try { request = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")); }
catch (_) { fail("申请码格式无效。"); }
if (!request || ![1,2].includes(request.v) || parts[0] !== "NSK-REQ" + request.v || request.p !== "DSF"
    || (request.v === 1 ? typeof request.i !== "string" || !request.i
        : typeof request.u !== "string" || !/^DSF(?:-[A-F0-9]{4}){4}$/.test(request.u))) {
  fail("申请码内容无效或不属于本游戏。");
}
if (tier !== "monthly" && tier !== "permanent") fail("请指定授权档位：monthly（月卡 30 天）或 permanent（永久）。");
if (!fs.existsSync(keyPath)) fail("本机缺少签发私钥，无法生成兑换码。");

const issuedAt = Date.now();
const license = {
  v: 3, p: "DSF", e: "adfree",
  ...(request.v === 1 ? { i: request.i } : { u: request.u }),
  tier, t: issuedAt,
  ...(tier === "monthly" ? { x: issuedAt + 30 * 24 * 60 * 60 * 1000 } : {}),
};
const payload = Buffer.from(JSON.stringify(license), "utf8").toString("base64url");
const signature = crypto.sign("sha256", Buffer.from(payload, "ascii"), fs.readFileSync(keyPath)).toString("base64url");
process.stdout.write("NSK-AD3." + payload + "." + signature + "\n");
