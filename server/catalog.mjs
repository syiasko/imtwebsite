// The catalog as stored in Supabase, read with the service client. Shared by
// api/catalog.js (website visitors) and api/signage.js (the signage TV).
import { must, supabaseAdmin } from "./supabase.mjs";

export const loadCatalog = async () => {
  const sb = supabaseAdmin();
  const [categories, vehicles, company] = await Promise.all([
    sb.from("categories").select("id, name, slug, description, icon").order("id").then(must),
    sb.from("vehicles").select("*").order("id").then(must),
    sb.from("settings").select("data").eq("id", "company").maybeSingle().then(must),
  ]);
  return { categories, vehicles, company: company?.data || null };
};
