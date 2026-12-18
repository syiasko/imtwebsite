// The signage TV app reads settings/greeting from Firestore, so the greeting
// is written there with the Firebase Admin SDK (FIREBASE_SERVICE_ACCOUNT).
import { HttpError } from "./http.mjs";
import { firestore } from "./firebase.mjs";

export const GREETING_FIELDS = {
  isActive: "boolean",
  text: "string",
  guestGender: "string",
  guestName: "string",
  guestTitle: "string",
  guestCompany: "string",
};
const GENDERS = ["Bapak", "Ibu", "Bapak/Ibu"];

export const cleanGreetingPatch = (patch) => {
  const out = {};
  for (const [k, type] of Object.entries(GREETING_FIELDS)) {
    if (patch?.[k] === undefined) continue;
    if (typeof patch[k] !== type) throw new HttpError(400, `Field ${k} harus ${type}.`);
    out[k] = type === "string" ? patch[k].trim().slice(0, 500) : patch[k];
  }
  if (out.guestGender && !GENDERS.includes(out.guestGender)) {
    throw new HttpError(400, "guestGender harus Bapak, Ibu, atau Bapak/Ibu.");
  }
  if (!Object.keys(out).length) throw new HttpError(400, "Tidak ada field greeting yang diubah.");
  return out;
};

export const readGreeting = async () => {
  const snap = await (await firestore()).collection("settings").doc("greeting").get();
  return snap.exists ? snap.data() : {};
};

export const writeGreeting = async (patch) => {
  const clean = cleanGreetingPatch(patch);
  await (await firestore()).collection("settings").doc("greeting").set(clean, { merge: true });
  return clean;
};
