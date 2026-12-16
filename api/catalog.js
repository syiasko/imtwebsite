// Public catalog for visitors: GET /api/catalog?v=<version>
// -> { categories, vehicles, company, version } (raw rows, mapped in
// src/lib/api.js). Fetched only when the catalog version changes; see
// server/catalog.mjs. Staff read Supabase directly.
import { catalogHandler } from "../server/catalog.mjs";

export default catalogHandler((catalog) => catalog);
