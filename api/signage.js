// Product list for the signage TV, from the same Supabase catalog as the
// website. Same camelCase shapes the TV used to read from Firestore, with
// photo URLs resolved. The greeting stays in Firestore (settings/greeting).
//
// GET https://www.imtindonesia.com/api/signage?v=<version>
//  -> { categories: [{ id, name, slug, description, icon }],
//       vehicles:   [{ id, slug, name, categoryId, tagline, description,
//                      youtubeUrl, images, thumbs, specs, features }],
//       company:    { ...settings company },
//       version }
//
// The TV listens to signals/catalog in Firestore and fetches only when its
// version changes (see server/catalog.mjs). CORS is open because the TV runs
// on its own origin (signage.imtindonesia.com) and the data is public.
import { catalogHandler } from "../server/catalog.mjs";
import { mediaUrl } from "../src/lib/media.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

export default catalogHandler(({ categories, vehicles, company }) => {
  const base = process.env.MEDIA_BASE_URL || "";
  return {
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
  };
}, CORS);
