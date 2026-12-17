// OAuth 2.1 for the MCP endpoint, so chat apps (ChatGPT, Claude, Gemini and
// other MCP clients that only support OAuth) can connect with a panel login
// instead of a pasted token. One function serves every step:
//
//   GET  /.well-known/oauth-protected-resource   -> op=protected-resource
//   GET  /.well-known/oauth-authorization-server -> op=authorization-server
//   POST /api/oauth/register  dynamic client registration (RFC 7591)
//   POST /api/oauth/describe  consent page: is this client + redirect valid?
//   POST /api/oauth/approve   consent page, with the staff Firebase ID token
//   POST /api/oauth/token     authorization_code (PKCE S256) / refresh_token
//
// The login and consent screen is the SPA page /oauth/authorize. Client ids,
// codes and refresh tokens are signed blobs (server/signed.mjs). Access tokens
// are ordinary ai_tokens rows, so they show up in the panel's Akses AI list
// and revoking one there cuts the chat app off (refresh stops working too).
import { HttpError, readJson, sendJson } from "../../server/http.mjs";
import { requestOrigin, sha256, sign, verify } from "../../server/signed.mjs";
import { must, requireStaff, supabaseAdmin } from "../../server/supabase.mjs";
import { generateToken } from "../../src/utils/aiToken.js";

const CODE_TTL = 5 * 60;
const ACCESS_TTL = 30 * 24 * 60 * 60;
const REFRESH_TTL = 180 * 24 * 60 * 60;
const SCOPE = "mcp";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, MCP-Protocol-Version",
};

class OAuthError extends Error {
  constructor(error, description, status = 400) {
    super(description);
    this.error = error;
    this.status = status;
  }
}

// https anywhere, http only on loopback, or an app's own scheme (cursor://).
const allowedRedirect = (value) => {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.hash || value.length > 2000) return false;
  const scheme = url.protocol.slice(0, -1);
  if (scheme === "https") return true;
  if (scheme === "http") return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  return /^[a-z][a-z0-9+.-]*$/.test(scheme) && !["javascript", "data", "file", "vbscript", "blob"].includes(scheme);
};

const readClient = (clientId) => {
  const client = verify("client", clientId);
  if (!client) throw new OAuthError("invalid_client", "Client tidak dikenal. Hubungkan ulang aplikasinya.", 401);
  return client;
};

const checkRedirect = (client, redirectUri) => {
  if (!client.r.includes(redirectUri)) {
    throw new OAuthError("invalid_request", "redirect_uri tidak terdaftar untuk client ini.");
  }
};

// Token requests are form-encoded; Vercel usually parses them already.
const readParams = async (req) => {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    return req.headers["content-type"]?.includes("json")
      ? JSON.parse(req.body || "{}")
      : Object.fromEntries(new URLSearchParams(req.body));
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString("utf8");
  return req.headers["content-type"]?.includes("json")
    ? JSON.parse(raw || "{}")
    : Object.fromEntries(new URLSearchParams(raw));
};

const staffProfile = async (uid) => {
  const profile = must(
    await supabaseAdmin().from("profiles").select("id, username, role").eq("id", uid).maybeSingle()
  );
  if (!profile || !["admin", "editor"].includes(profile.role)) {
    throw new OAuthError("invalid_grant", "Akun ini sudah tidak punya akses ke panel admin.");
  }
  return profile;
};

// Creates the ai_tokens row and the refresh token that can replace it.
const issueTokens = async ({ uid, name, clientHash, codeHash = null, carry = {} }) => {
  const { id, token, prefix, tokenHash } = await generateToken();
  const { error } = await supabaseAdmin()
    .from("ai_tokens")
    .insert({
      id,
      user_id: uid,
      name: name.slice(0, 80),
      prefix,
      token_hash: tokenHash,
      expires_at: new Date(Date.now() + ACCESS_TTL * 1000).toISOString(),
      last_used_at: carry.last_used_at ?? null,
      last_client: carry.last_client ?? "",
      code_hash: carry.code_hash ?? codeHash,
    });
  // 23505: this code already made a token (codes are single use).
  if (error?.code === "23505") throw new OAuthError("invalid_grant", "Kode otorisasi sudah dipakai.");
  if (error) throw error;
  return {
    access_token: token,
    token_type: "Bearer",
    expires_in: ACCESS_TTL,
    refresh_token: sign("refresh", { t: id, u: uid, n: name, c: clientHash }, REFRESH_TTL),
    scope: SCOPE,
  };
};

const ops = {
  "protected-resource": (req) => {
    const origin = requestOrigin(req);
    return {
      resource: `${origin}/api/mcp`,
      authorization_servers: [origin],
      scopes_supported: [SCOPE],
      bearer_methods_supported: ["header"],
      resource_name: "IMT Karoseri: kelola konten website",
    };
  },

  "authorization-server": (req) => {
    const origin = requestOrigin(req);
    return {
      issuer: origin,
      authorization_endpoint: `${origin}/oauth/authorize`,
      token_endpoint: `${origin}/api/oauth/token`,
      registration_endpoint: `${origin}/api/oauth/register`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      scopes_supported: [SCOPE],
    };
  },

  register: async (req, res) => {
    const body = (await readParams(req)) || {};
    const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
    if (!uris.length || uris.length > 10 || !uris.every((u) => typeof u === "string" && allowedRedirect(u))) {
      throw new OAuthError("invalid_redirect_uri", "redirect_uris wajib diisi dengan URL https (atau http://localhost).");
    }
    const name = String(body.client_name || "Aplikasi AI").trim().slice(0, 60) || "Aplikasi AI";
    const clientId = sign("client", { n: name, r: uris });
    sendJson(
      res,
      201,
      {
        client_id: clientId,
        client_id_issued_at: Math.floor(Date.now() / 1000),
        client_name: name,
        redirect_uris: uris,
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        scope: SCOPE,
      },
      CORS
    );
  },

  describe: async (req) => {
    const body = (await readJson(req)) || {};
    const client = readClient(body.client_id);
    checkRedirect(client, body.redirect_uri);
    return { clientName: client.n };
  },

  approve: async (req) => {
    const user = await requireStaff(req);
    const body = (await readJson(req)) || {};
    const client = readClient(body.client_id);
    checkRedirect(client, body.redirect_uri);
    if (body.code_challenge_method !== "S256" || !/^[\w-]{43,128}$/.test(body.code_challenge || "")) {
      throw new OAuthError("invalid_request", "Aplikasi ini harus memakai PKCE (S256).");
    }
    const origin = requestOrigin(req);
    if (body.resource && !String(body.resource).startsWith(origin)) {
      throw new OAuthError("invalid_target", "resource bukan server MCP website ini.");
    }
    const code = sign(
      "code",
      { c: sha256(body.client_id), u: user.uid, r: body.redirect_uri, cc: body.code_challenge, n: client.n },
      CODE_TTL
    );
    const redirect = new URL(body.redirect_uri);
    redirect.searchParams.set("code", code);
    if (body.state) redirect.searchParams.set("state", body.state);
    redirect.searchParams.set("iss", origin);
    return { redirect: redirect.toString() };
  },

  token: async (req, res) => {
    const p = await readParams(req);
    let result;
    if (p.grant_type === "authorization_code") {
      const code = verify("code", p.code);
      if (!code) throw new OAuthError("invalid_grant", "Kode otorisasi tidak valid atau kedaluwarsa.");
      if (!p.client_id || sha256(p.client_id) !== code.c) throw new OAuthError("invalid_grant", "Kode ini untuk client lain.");
      if (p.redirect_uri !== code.r) throw new OAuthError("invalid_grant", "redirect_uri tidak cocok.");
      if (!p.code_verifier || sha256(p.code_verifier) !== code.cc) {
        throw new OAuthError("invalid_grant", "code_verifier tidak cocok (PKCE).");
      }
      await staffProfile(code.u);
      result = await issueTokens({ uid: code.u, name: code.n, clientHash: code.c, codeHash: sha256(p.code) });
    } else if (p.grant_type === "refresh_token") {
      const rt = verify("refresh", p.refresh_token);
      if (!rt) throw new OAuthError("invalid_grant", "Refresh token tidak valid atau kedaluwarsa.");
      if (p.client_id && sha256(p.client_id) !== rt.c) throw new OAuthError("invalid_grant", "Refresh token ini untuk client lain.");
      await staffProfile(rt.u);
      // Delete-and-return claims the row: of two concurrent refreshes only one
      // gets it. No row: revoked in the panel or already rotated.
      const [old] = must(
        await supabaseAdmin()
          .from("ai_tokens")
          .delete()
          .eq("id", rt.t)
          .eq("user_id", rt.u)
          .select("last_used_at, last_client, code_hash")
      );
      if (!old) throw new OAuthError("invalid_grant", "Akses sudah dicabut. Hubungkan ulang aplikasinya.");
      result = await issueTokens({ uid: rt.u, name: rt.n, clientHash: rt.c, carry: old });
    } else {
      throw new OAuthError("unsupported_grant_type", "grant_type harus authorization_code atau refresh_token.");
    }
    sendJson(res, 200, result, { ...CORS, "Cache-Control": "no-store", Pragma: "no-cache" });
  },
};

const GET_OPS = new Set(["protected-resource", "authorization-server"]);

export default async function handler(req, res) {
  const op = req.query?.op;
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS);
    return res.end();
  }
  const fn = ops[op];
  if (!fn) return sendJson(res, 404, { error: "not_found" }, CORS);
  const method = GET_OPS.has(op) ? "GET" : "POST";
  if (req.method !== method) {
    return sendJson(res, 405, { error: "method_not_allowed" }, { ...CORS, Allow: method });
  }
  try {
    const result = await fn(req, res);
    if (result !== undefined) {
      const cache = GET_OPS.has(op) ? "public, max-age=3600" : "no-store";
      sendJson(res, 200, result, { ...CORS, "Cache-Control": cache });
    }
  } catch (err) {
    if (err instanceof OAuthError) {
      return sendJson(res, err.status, { error: err.error, error_description: err.message }, { ...CORS, "Cache-Control": "no-store" });
    }
    if (err instanceof HttpError) {
      return sendJson(res, err.status, { error: "access_denied", error_description: err.message }, CORS);
    }
    console.error(err);
    sendJson(res, 500, { error: "server_error", error_description: "Terjadi kesalahan di server." }, CORS);
  }
}
