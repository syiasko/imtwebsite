// The public catalog (Supabase) and its version signal (Firestore).
//
// Clients keep the catalog in localStorage and listen to signals/catalog in
// Firestore. They fetch only when its version changes, from a URL that carries
// the version (?v=). Each version's URL is cached for good on the CDN and in
// the browser, so Supabase is queried once per change. A Supabase trigger
// (migration 20261217000000) calls api/catalog-changed.js, which bumps the
// version.
import { sendJson } from "./http.mjs";
import { firestore } from "./firebase.mjs";
import { must, supabaseAdmin } from "./supabase.mjs";

const signal = async () => (await firestore()).collection("signals").doc("catalog");

export const readCatalogVersion = async () => (await (await signal()).get()).data()?.version || 0;

export const bumpCatalogVersion = async () => {
  const version = Date.now();
  await (await signal()).set({ version });
  return version;
};

export const loadCatalog = async () => {
  const sb = supabaseAdmin();
  const [categories, vehicles, company] = await Promise.all([
    sb.from("categories").select("id, name, slug, description, icon").order("id").then(must),
    sb.from("vehicles").select("*").order("id").then(must),
    sb.from("settings").select("data").eq("id", "company").maybeSingle().then(must),
  ]);
  return { categories, vehicles, company: company?.data || null };
};

// Without ?v= (first visit, old clients): cached for UNVERSIONED_SECONDS.
const UNVERSIONED_SECONDS = 300;
// If Supabase is down or paused, keep serving the last good copy for a week.
const STALE_SECONDS = 7 * 24 * 60 * 60;
const FOREVER = 365 * 24 * 60 * 60;

// GET handler for api/catalog.js and api/signage.js. shape() turns the raw
// rows into the endpoint's body; `version` is added to it.
export const catalogHandler = (shape, extraHeaders = {}) => async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, extraHeaders);
    return res.end();
  }
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Method not allowed" }, { ...extraHeaders, Allow: "GET" });
  }
  try {
    const url = new URL(req.url, "http://localhost");
    const asked = url.searchParams.get("v");
    // Read the version before the data: a change that lands in between then
    // only makes the body newer than its version, never older.
    const version = await readCatalogVersion();

    if (asked !== null && asked !== String(version)) {
      // Unknown or outdated version: point at the current one instead of
      // querying Supabase, so made-up versions can't get past the cache.
      url.searchParams.set("v", String(version));
      res.writeHead(302, {
        ...extraHeaders,
        Location: url.pathname + url.search,
        "Cache-Control": "public, s-maxage=10",
      });
      return res.end();
    }

    const body = { ...shape(await loadCatalog()), version };
    const cache =
      asked !== null
        ? `public, max-age=${FOREVER}, s-maxage=${FOREVER}, immutable`
        : `public, s-maxage=${UNVERSIONED_SECONDS}, stale-while-revalidate=${STALE_SECONDS}`;
    sendJson(res, 200, body, { ...extraHeaders, "Cache-Control": cache });
  } catch (err) {
    console.error(err);
    sendJson(res, 503, { error: "Katalog sedang tidak tersedia." }, { ...extraHeaders, "Cache-Control": "no-store" });
  }
};
