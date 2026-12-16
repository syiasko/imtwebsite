// Product list for the signage TV, from the same Supabase catalog as the
// website. The TV used to read categories / vehicles / settings/company from
// Firestore; this returns the same camelCase shapes, with photo URLs resolved,
// so the TV only swaps those reads for one fetch. The greeting stays in
// Firestore (settings/greeting), which the TV keeps listening to for realtime.
//
// GET https://www.imtindonesia.com/api/signage
//  -> { categories: [{ id, name, slug, description, icon }],
//       vehicles:   [{ id, slug, name, categoryId, tagline, description,
//                      youtubeUrl, images, thumbs, specs, features }],
//       company:    { ...settings company },
//       updatedAt:  ISO time of this copy }
//
// Cached on Vercel's CDN, so polling TVs don't query Supabase: changes from the
// panel reach the TV within CACHE_SECONDS. CORS is open because the TV app runs
// on its own origin and the data is public anyway.
import { sendJson } from "../server/http.mjs";
import { loadCatalog } from "../server/catalog.mjs";
import { mediaUrl } from "../src/lib/media.js";

const CACHE_SECONDS = 60;
// If Supabase is down or paused, keep serving the last good copy for a week.
const STALE_SECONDS = 7 * 24 * 60 * 60;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS);
    return res.end();
  }
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Method not allowed" }, { ...CORS, Allow: "GET, OPTIONS" });
  }
  try {
    const base = process.env.MEDIA_BASE_URL || "";
    const { categories, vehicles, company } = await loadCatalog();
    const body = {
      categories,
      vehicles: vehicles.map((r) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        categoryId: r.category_id,
        tagline: r.tagline,
        description: r.description,
        youtubeUrl: r.youtube_url,
        images: (r.images || []).map((k) => mediaUrl(base, k)),
        thumbs: (r.images || []).map((k) => mediaUrl(base, k, "sm")),
        specs: r.specs || {},
        features: r.features || [],
      })),
      company,
      updatedAt: new Date().toISOString(),
    };
    sendJson(res, 200, body, {
      ...CORS,
      "Cache-Control": `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=${STALE_SECONDS}`,
    });
  } catch (err) {
    console.error(err);
    sendJson(res, 503, { error: "Katalog sedang tidak tersedia." }, { ...CORS, "Cache-Control": "no-store" });
  }
}
