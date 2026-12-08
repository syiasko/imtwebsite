// Public catalog for visitors, cached on Vercel's CDN so traffic spikes (bots
// included) are served from the edge instead of querying Supabase per visit.
// Staff read Supabase directly, so the panel always sees fresh data; visitors
// see changes within CACHE_SECONDS.
// GET -> { categories, vehicles, company } (raw rows, mapped in src/lib/api.js)
import { sendJson } from "../server/http.mjs";
import { must, supabaseAdmin } from "../server/supabase.mjs";

const CACHE_SECONDS = 300;
// If Supabase is down or paused, keep serving the last good copy for a week.
const STALE_SECONDS = 7 * 24 * 60 * 60;

export default async function handler(req, res) {
  if (req.method !== "GET") return sendJson(res, 405, { error: "Method not allowed" }, { Allow: "GET" });
  try {
    const sb = supabaseAdmin();
    const [categories, vehicles, company] = await Promise.all([
      sb.from("categories").select("id, name, slug, description, icon").order("id").then(must),
      sb.from("vehicles").select("*").order("id").then(must),
      sb.from("settings").select("data").eq("id", "company").maybeSingle().then(must),
    ]);
    sendJson(
      res,
      200,
      { categories, vehicles, company: company?.data || null },
      { "Cache-Control": `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=${STALE_SECONDS}` }
    );
  } catch (err) {
    console.error(err);
    sendJson(res, 503, { error: "Katalog sedang tidak tersedia." }, { "Cache-Control": "no-store" });
  }
}
