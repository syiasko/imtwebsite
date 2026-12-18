// Contact form submissions. Visitors can't insert into contact_messages
// directly; this endpoint checks BotID first so scripted spam never reaches
// the database. The client lists this route in initBotId (src/main.jsx).
// POST { name, email, phone, company, subject, message } -> { ok: true }
import { checkBotId } from "botid/server";
import { HttpError, jsonHandler } from "../server/http.mjs";
import { must, supabaseAdmin } from "../server/supabase.mjs";

const LIMITS = { name: 200, email: 200, phone: 50, company: 200, subject: 300, message: 5000 };

export default jsonHandler(async (req, body) => {
  const { isBot } = await checkBotId({ advancedOptions: { headers: req.headers } });
  if (isBot) throw new HttpError(403, "Permintaan ditolak.");

  const row = {};
  for (const [key, max] of Object.entries(LIMITS)) {
    const value = typeof body[key] === "string" ? body[key].trim() : "";
    if (value.length > max) throw new HttpError(400, `${key} terlalu panjang.`);
    row[key] = value;
  }
  if (!row.name || !row.message) throw new HttpError(400, "Nama dan pesan wajib diisi.");

  must(await supabaseAdmin().from("contact_messages").insert(row));
});
