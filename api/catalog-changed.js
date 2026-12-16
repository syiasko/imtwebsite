// Called by the Supabase trigger (migration 20261217000000) after any change
// to categories, vehicles or settings. Bumps signals/catalog in Firestore,
// which tells open websites and signage TVs to fetch the new version.
// Auth: "Authorization: Bearer <CATALOG_WEBHOOK_SECRET>".
import { timingSafeEqual } from "node:crypto";
import { HttpError, bearer, jsonHandler } from "../server/http.mjs";
import { bumpCatalogVersion } from "../server/catalog.mjs";

const sameSecret = (a, b) => {
  const x = Buffer.from(a || "");
  const y = Buffer.from(b || "");
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
};

export default jsonHandler(async (req) => {
  const secret = process.env.CATALOG_WEBHOOK_SECRET;
  if (!secret) throw new HttpError(503, "CATALOG_WEBHOOK_SECRET belum di-set di server.");
  if (!sameSecret(bearer(req), secret)) throw new HttpError(401, "Unauthorized");
  return { version: await bumpCatalogVersion() };
});
