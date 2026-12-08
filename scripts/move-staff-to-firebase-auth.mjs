// One-off: move panel logins from Supabase Auth to Firebase Auth after
// supabase/migrations/20261208000100_firebase_auth.sql is applied.
//
//   node --env-file=.env.local scripts/move-staff-to-firebase-auth.mjs [--apply]
//
// Dry run unless --apply. For each profiles row:
// - no Firebase account for the username yet: import one with the same uid and
//   the Supabase bcrypt password hash, so the user keeps their password;
// - a Firebase account already exists (e.g. made by the live site's login):
//   keep it and its password, and re-key the profile (and AI tokens) to its uid.
// Every account gets the role: "authenticated" claim Supabase requires.
// Then the old Supabase Auth users are deleted. Re-running is safe.
// Needs SUPABASE_DB_URL (to read password hashes) and FIREBASE_SERVICE_ACCOUNT.
import pg from "pg";
import { must, supabaseAdmin } from "../server/supabase.mjs";
import { firebaseAuth } from "../server/firebase.mjs";
import { SUPABASE_CLAIMS } from "../server/users.mjs";
import { staffEmail } from "../src/lib/staff.js";

const apply = process.argv.includes("--apply");
const log = (...a) => console.log(apply ? "" : "[dry run]", ...a);

const db = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
await db.connect();
const sb = supabaseAdmin();
const auth = await firebaseAuth();

const findFirebaseUser = (email) =>
  auth.getUserByEmail(email).catch((err) => {
    if (err.code === "auth/user-not-found") return null;
    throw err;
  });

const profiles = must(await sb.from("profiles").select("id, username, name, role"));
const moved = [];
for (const p of profiles) {
  const email = staffEmail(p.username);
  let fb = await findFirebaseUser(email);
  if (!fb) {
    const { rows } = await db.query("select encrypted_password from auth.users where id::text = $1", [p.id]);
    const hash = rows[0]?.encrypted_password;
    if (!hash) {
      log(`SKIP ${p.username}: tidak ada akun Firebase maupun password Supabase; buat ulang dari panel.`);
      continue;
    }
    log(`IMPORT ${p.username} (${p.role}) ke Firebase Auth, password tetap`);
    if (apply) {
      const result = await auth.importUsers(
        [
          {
            uid: p.id,
            email,
            displayName: p.name || p.username,
            passwordHash: Buffer.from(hash),
            customClaims: SUPABASE_CLAIMS,
          },
        ],
        { hash: { algorithm: "BCRYPT" } }
      );
      if (result.failureCount) throw result.errors[0].error;
      fb = await auth.getUser(p.id);
    }
  } else {
    log(`KEEP ${p.username}: akun Firebase sudah ada (${fb.uid}), password Firebase yang dipakai`);
    if (apply) await auth.setCustomUserClaims(fb.uid, { ...fb.customClaims, ...SUPABASE_CLAIMS });
  }
  if (fb && fb.uid !== p.id) {
    log(`  profiles.id ${p.id} -> ${fb.uid}`);
    if (apply) must(await sb.from("profiles").update({ id: fb.uid }).eq("id", p.id));
  }
  moved.push(p.id);
}

// The Supabase Auth users are no longer used once everyone is on Firebase.
const { rows: leftovers } = await db.query("select id, email from auth.users");
for (const u of leftovers) {
  log(`DELETE Supabase Auth user ${u.email}`);
  if (apply) {
    const { error } = await sb.auth.admin.deleteUser(u.id);
    if (error) throw error;
  }
}
await db.end();
log(`Selesai: ${moved.length} dari ${profiles.length} akun.`);
