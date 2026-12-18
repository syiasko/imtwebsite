// One-off: remove everything the Firebase-only site left in Firestore, so only
// settings/greeting (the signage greeting) remains.
//
//   node --env-file=.env.local scripts/cleanup-firestore-legacy.mjs [--apply] [--catalog]
//
// Dry run unless --apply. Always removes users (unsalted SHA-256 password
// hashes), contact_messages and messages (already in Supabase).
// --catalog also removes categories, vehicles and settings/company: pass it
// only once the signage TV reads its products from /api/signage, because the
// old TV build still reads those collections.
import { firestore } from "../server/firebase.mjs";

const apply = process.argv.includes("--apply");
const catalog = process.argv.includes("--catalog");
const log = (...a) => console.log(apply ? "" : "[dry run]", ...a);
const db = await firestore();

const collections = ["users", "contact_messages", "messages"];
if (catalog) collections.push("categories", "vehicles");

for (const name of collections) {
  const snap = await db.collection(name).get();
  log(`DELETE ${name}: ${snap.size} dokumen`);
  if (apply) await Promise.all(snap.docs.map((d) => d.ref.delete()));
}

const company = await db.doc("settings/company").get();
if (company.exists) {
  if (catalog) {
    log("DELETE settings/company");
    if (apply) await company.ref.delete();
  } else if ("passwordHash" in company.data()) {
    const { FieldValue } = await import("firebase-admin/firestore");
    log("DELETE settings/company.passwordHash");
    if (apply) await company.ref.update({ passwordHash: FieldValue.delete() });
  }
}

const left = (await db.collection("settings").listDocuments())
  .map((d) => d.id)
  .filter((id) => apply || !(catalog && id === "company"));
log(`settings tersisa: ${left.join(", ") || "-"}`);
