// One-off: give each Firebase Auth staff account the password its user has on
// the live (Firebase-only) site, so nobody needs a new password after the move.
//
//   node --env-file=.env.local scripts/use-live-passwords.mjs [--apply]
//
// The live site keeps users in Firestore `users` with an unsalted SHA-256 hex
// passwordHash; Firebase Auth imports that directly (SHA256, 1 round). Only
// usernames that already have a Firebase account and a profiles row change.
// Dry run unless --apply. Hashes are never printed.
import { must, supabaseAdmin } from "../server/supabase.mjs";
import { firebaseAuth, firestore } from "../server/firebase.mjs";
import { SUPABASE_CLAIMS } from "../server/users.mjs";
import { staffEmail } from "../src/lib/staff.js";

const apply = process.argv.includes("--apply");
const log = (...a) => console.log(apply ? "" : "[dry run]", ...a);

const auth = await firebaseAuth();
const profiles = new Map(
  must(await supabaseAdmin().from("profiles").select("id, username")).map((p) => [p.username, p])
);
const snap = await (await firestore()).collection("users").get();

let changed = 0;
for (const doc of snap.docs) {
  const { username: raw, passwordHash } = doc.data();
  const username = String(raw || "").trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(passwordHash || "")) {
    log(`SKIP ${username || doc.id}: tidak ada hash SHA-256 di live`);
    continue;
  }
  if (!profiles.has(username)) {
    log(`SKIP ${username}: tidak ada di webdev (profiles)`);
    continue;
  }
  const user = await auth.getUserByEmail(staffEmail(username)).catch(() => null);
  if (!user) {
    log(`SKIP ${username}: belum ada akun Firebase`);
    continue;
  }
  log(`PASSWORD ${username}: pakai password live`);
  if (!apply) continue;
  // importUsers overwrites the whole record, so carry the existing fields over.
  const result = await auth.importUsers(
    [
      {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        disabled: user.disabled,
        customClaims: { ...user.customClaims, ...SUPABASE_CLAIMS },
        passwordHash: Buffer.from(passwordHash, "hex"),
      },
    ],
    { hash: { algorithm: "SHA256", rounds: 1 } }
  );
  if (result.failureCount) throw result.errors[0].error;
  changed++;
}

for (const username of profiles.keys()) {
  if (!snap.docs.some((d) => String(d.data().username || "").trim().toLowerCase() === username)) {
    log(`TETAP ${username}: tidak ada di live, password webdev tidak berubah`);
  }
}
log(`Selesai: ${changed} password diganti.`);
