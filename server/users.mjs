// Panel accounts live in Firebase Auth (login) with a Supabase profiles row
// (username, name, role) keyed by the Firebase uid; both change together here.
// Used by api/admin-users.js, the MCP tools and the scripts.
import { HttpError } from "./http.mjs";
import { must, supabaseAdmin } from "./supabase.mjs";
import { firebaseAuth } from "./firebase.mjs";
import { USERNAME_RE, staffEmail } from "../src/lib/staff.js";

export const ROLES = ["admin", "editor"];

// Supabase Third-Party Auth only accepts Firebase ID tokens that carry
// role: "authenticated"; the claim shows up from the user's next sign-in.
export const SUPABASE_CLAIMS = { role: "authenticated" };

const checkPassword = (password) => {
  if (typeof password !== "string" || password.length < 6) {
    throw new HttpError(400, "Password minimal 6 karakter.");
  }
};

export const createStaffUser = async ({ username, password, name, role }) => {
  const clean = String(username || "").trim().toLowerCase();
  if (!USERNAME_RE.test(clean)) {
    throw new HttpError(400, "Username hanya boleh huruf kecil, angka, titik, garis bawah, dan tanda hubung.");
  }
  if (!ROLES.includes(role)) throw new HttpError(400, "Role harus admin atau editor.");
  checkPassword(password);
  const sb = supabaseAdmin();
  const taken = must(await sb.from("profiles").select("id").eq("username", clean).maybeSingle());
  if (taken) throw new HttpError(409, `Username "${clean}" sudah dipakai.`);

  const auth = await firebaseAuth();
  const user = await auth
    .createUser({ email: staffEmail(clean), password, displayName: String(name || "").trim() || clean })
    .catch((err) => {
      throw new HttpError(
        err.code === "auth/email-already-exists" ? 409 : 400,
        err.code === "auth/email-already-exists" ? `Username "${clean}" sudah terdaftar.` : err.message
      );
    });
  try {
    await auth.setCustomUserClaims(user.uid, SUPABASE_CLAIMS);
    must(
      await sb.from("profiles").insert({
        id: user.uid,
        username: clean,
        name: String(name || "").trim() || clean,
        role,
      })
    );
  } catch (err) {
    await auth.deleteUser(user.uid).catch(() => {});
    throw err;
  }
  return { id: user.uid, username: clean, role };
};

export const resetStaffPassword = async (uid, password) => {
  checkPassword(password);
  await (await firebaseAuth()).updateUser(uid, { password }).catch((err) => {
    throw new HttpError(400, err.message);
  });
};

// Removes the Firebase login and the profile; the user's AI tokens cascade.
export const deleteStaffUser = async (uid) => {
  await (await firebaseAuth()).deleteUser(uid).catch((err) => {
    if (err.code !== "auth/user-not-found") throw new HttpError(400, err.message);
  });
  must(await supabaseAdmin().from("profiles").delete().eq("id", uid));
};
