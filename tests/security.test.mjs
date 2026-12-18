// Security-critical paths: signed blobs (OAuth codes, refresh tokens, upload
// links), the versioned catalog handler, and the catalog webhook secret.
// Firestore and Supabase are replaced by in-memory stand-ins; nothing here
// touches a real service.  Run: npm test
import { before, describe, mock, test } from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_SECRET_KEY = "test-signing-secret";

let version = 1700000000000;
let supabaseQueries = 0;
let bumps = 0;

mock.module("../server/firebase.mjs", {
  namedExports: {
    firestore: async () => ({
      collection: () => ({
        doc: () => ({
          get: async () => ({ data: () => ({ version }) }),
          set: async (data) => {
            version = data.version;
            bumps += 1;
          },
        }),
      }),
    }),
    firebaseAuth: async () => ({}),
  },
});

mock.module("../server/supabase.mjs", {
  namedExports: {
    must: ({ data, error }) => {
      if (error) throw error;
      return data;
    },
    supabaseAdmin: () => {
      const query = {
        select: () => query,
        order: () => query,
        eq: () => query,
        maybeSingle: () => query,
        then: (resolve) => {
          supabaseQueries += 1;
          return resolve({ data: [], error: null });
        },
      };
      return { from: () => query };
    },
  },
});

let signed;
let catalog;
let webhook;
before(async () => {
  signed = await import("../server/signed.mjs");
  catalog = (await import("../api/catalog.js")).default;
  webhook = (await import("../api/catalog-changed.js")).default;
});

// Minimal stand-in for Vercel's req/res.
const call = (handler, { method = "GET", url = "/", headers = {}, body } = {}) =>
  new Promise((resolve) => {
    const res = {
      writeHead(status, h) {
        this.status = status;
        this.headers = h;
      },
      end(b) {
        resolve({ status: this.status, headers: this.headers, body: b ? JSON.parse(b) : null });
      },
    };
    handler({ method, url, headers, body }, res);
  });

describe("signed blobs", () => {
  test("round trip", () => {
    const blob = signed.sign("code", { u: "uid-1" }, 60);
    assert.equal(signed.verify("code", blob).u, "uid-1");
  });

  test("a changed payload is refused", () => {
    const [, sig] = signed.sign("code", { u: "uid-1" }, 60).split(".");
    const forged = Buffer.from(JSON.stringify({ k: "code", u: "admin" })).toString("base64url");
    assert.equal(signed.verify("code", `${forged}.${sig}`), null);
  });

  test("a blob of another kind is refused", () => {
    const uploadLink = signed.sign("upload", { v: "veh-1", u: "uid-1" }, 60);
    assert.equal(signed.verify("refresh", uploadLink), null);
  });

  test("an expired blob is refused", () => {
    assert.equal(signed.verify("code", signed.sign("code", { u: "uid-1" }, -10)), null);
  });

  test("junk is refused", () => {
    for (const junk of [undefined, "", "a", "a.b.c", "....", "x.y"]) {
      assert.equal(signed.verify("code", junk), null);
    }
  });
});

describe("versioned catalog", () => {
  test("the current version is served and cached for good", async () => {
    const r = await call(catalog, { url: `/api/catalog?v=${version}` });
    assert.equal(r.status, 200);
    assert.equal(r.body.version, version);
    assert.match(r.headers["Cache-Control"], /immutable/);
  });

  test("a made-up version redirects without querying Supabase", async () => {
    const before = supabaseQueries;
    const r = await call(catalog, { url: "/api/catalog?v=123" });
    assert.equal(r.status, 302);
    assert.equal(r.headers.Location, `/api/catalog?v=${version}`);
    assert.equal(supabaseQueries, before);
  });

  test("without a version the copy is cached briefly", async () => {
    const r = await call(catalog, { url: "/api/catalog" });
    assert.equal(r.status, 200);
    assert.match(r.headers["Cache-Control"], /s-maxage=300/);
  });

  test("only GET is allowed", async () => {
    assert.equal((await call(catalog, { method: "POST", url: "/api/catalog" })).status, 405);
  });
});

describe("catalog webhook", () => {
  const post = (authorization) =>
    call(webhook, { method: "POST", headers: authorization ? { authorization } : {}, body: {} });

  test("refuses when the server has no secret", async () => {
    delete process.env.CATALOG_WEBHOOK_SECRET;
    assert.equal((await post("Bearer anything")).status, 503);
  });

  test("refuses a missing, wrong or empty secret", async () => {
    process.env.CATALOG_WEBHOOK_SECRET = "right-secret";
    const before = bumps;
    for (const header of [undefined, "Bearer wrong-secret", "Bearer ", "right-secret"]) {
      assert.equal((await post(header)).status, 401, String(header));
    }
    assert.equal(bumps, before);
  });

  test("the right secret bumps the version", async () => {
    process.env.CATALOG_WEBHOOK_SECRET = "right-secret";
    const r = await post("Bearer right-secret");
    assert.equal(r.status, 200);
    assert.equal(r.body.version, version);
  });
});
