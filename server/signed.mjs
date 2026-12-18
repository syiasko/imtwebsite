// Tamper-proof, expiring blobs for OAuth (client ids, codes, refresh tokens)
// and photo upload links, so none of them needs a database table. The HMAC key
// is derived from SUPABASE_SECRET_KEY: rotating that key invalidates them all
// (chat apps then ask the user to connect again).
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { HttpError } from "./http.mjs";

const b64 = (buf) => Buffer.from(buf).toString("base64url");

let key = null;
const signingKey = () => {
  if (!key) {
    const secret = process.env.SUPABASE_SECRET_KEY;
    if (!secret) throw new HttpError(503, "SUPABASE_SECRET_KEY belum di-set di server.");
    key = createHash("sha256").update(`imt-signed-v1:${secret}`).digest();
  }
  return key;
};

const mac = (payload) => createHmac("sha256", signingKey()).update(payload).digest();

// kind keeps one type of blob from being accepted as another.
export const sign = (kind, data, ttlSeconds) => {
  const body = { k: kind, ...data };
  if (ttlSeconds) body.exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = b64(JSON.stringify(body));
  return `${payload}.${b64(mac(payload))}`;
};

// Returns the data, or null when forged, of another kind, or expired.
export const verify = (kind, value) => {
  const [payload, sig, extra] = String(value || "").split(".");
  if (!payload || !sig || extra !== undefined) return null;
  const given = Buffer.from(sig, "base64url");
  const expected = mac(payload);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  let body;
  try {
    body = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (body?.k !== kind) return null;
  if (body.exp && body.exp < Date.now() / 1000) return null;
  return body;
};

export const sha256 = (s) => createHash("sha256").update(s).digest("base64url");

// Origin the client reached this deployment on. OAuth metadata must use it
// (not IMT_SITE_URL), or a client connected to a preview URL would be sent
// to production to log in.
export const requestOrigin = (req) => {
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const proto = req.headers["x-forwarded-proto"] || (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
};
