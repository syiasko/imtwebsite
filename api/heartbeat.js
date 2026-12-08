// Keeps the Supabase free-plan project from pausing after a week without
// traffic. Vercel's scheduler calls this privately every few days (see
// "schedules" in vercel.json); it has no public URL.
import { handleSchedule } from "@vercel/schedules";
import { must, supabaseAdmin } from "../server/supabase.mjs";

export const POST = handleSchedule(async (metadata) => {
  must(await supabaseAdmin().from("settings").select("id").limit(1));
  console.log(`Heartbeat ${metadata.executionId}: Supabase OK`);
});
