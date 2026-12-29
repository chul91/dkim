import { createHmac, timingSafeEqual } from "node:crypto";
function secret() { return process.env.AUTH_SECRET || process.env.BLOB_READ_WRITE_TOKEN || ""; }
export function signUser(userId) {
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp: Date.now() + 30 * 24 * 60 * 60 * 1000 })).toString("base64url");
  return payload + "." + createHmac("sha256", secret()).update(payload).digest("base64url");
}
export function verifyUser(req) {
  try {
    const token = String(req.headers.authorization || "").replace(/^Bearer\\s+/i, "");
    const [payload, signature] = token.split(".");
    if (payload && signature && secret()) {
      const expected = createHmac("sha256", secret()).update(payload).digest();
      const actual = Buffer.from(signature, "base64url");
      if (actual.length === expected.length && timingSafeEqual(actual, expected)) {
        const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
        if (data.sub && data.exp > Date.now()) return data.sub;
      }
    }
  } catch {}
  // Login-free anonymous device identity. Data is partitioned per browser installation.
  const clientId = String(req.headers["x-client-id"] || "");
  return /^anon_[a-f0-9]{32}$/.test(clientId) ? clientId : null;
}