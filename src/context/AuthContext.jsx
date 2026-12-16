import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { fetchProfile } from "../lib/api";
import { hasStoredSession, loadAuth } from "../lib/firebaseAuth";
import { ADMIN_BASE_PATH, staffEmail } from "../lib/staff";

const AuthContext = createContext(null);

// Firebase Auth errors → messages for the login and password forms.
export const authErrorMessage = (err) => {
  switch (err?.code) {
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-email":
      return "Username atau password salah.";
    case "wrong_current_password":
      return "Password lama salah.";
    case "auth/too-many-requests":
      return "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.";
    case "auth/network-request-failed":
      return "Tidak ada koneksi ke server. Periksa internet lalu coba lagi.";
    case "auth/operation-not-allowed":
      return "Login username/password belum diaktifkan di Firebase Console (Authentication, Sign-in method, Email/Password).";
    case "auth/weak-password":
      return "Password minimal 6 karakter.";
    case "auth/requires-recent-login":
      return "Sesi sudah lama. Logout lalu login lagi sebelum mengganti password.";
    default:
      return err?.message || "Terjadi kesalahan.";
  }
};

// status: "loading" | "signedOut" | "signedIn" | "noAccess"
// A signed-in user only gets into the panel when profiles has a row with a
// known role; the database policies enforce the same check server-side.
// Firebase Auth loads only on the admin pages or for a tab that is still
// signed in, so visitors never download it.
export function AuthProvider({ children }) {
  const { pathname } = useLocation();
  // Lowercased like React Router's matching, so /dapurnyaIMT also loads auth;
  // otherwise the panel renders but a successful login never registers.
  const path = pathname.toLowerCase();
  const needsAuth =
    path.startsWith(ADMIN_BASE_PATH) || path.startsWith("/oauth/") || hasStoredSession();
  const [user, setUser] = useState(undefined);
  const [profile, setProfile] = useState(undefined);

  useEffect(() => {
    if (!needsAuth) {
      setUser((u) => (u === undefined ? null : u));
      return undefined;
    }
    let unsub = () => {};
    let cancelled = false;
    loadAuth().then(({ sdk, auth }) => {
      if (!cancelled) unsub = sdk.onAuthStateChanged(auth, setUser);
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [needsAuth]);

  const uid = user?.uid || null;

  useEffect(() => {
    if (!uid) {
      setProfile(null);
      return undefined;
    }
    let cancelled = false;
    setProfile(undefined);
    const load = () =>
      fetchProfile(uid)
        .then((p) => !cancelled && setProfile(p))
        .catch(() => !cancelled && setProfile(null));
    load();
    // Role changes or removal by an admin apply without a reload.
    const channel = supabase
      .channel(`profile-${uid}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles", filter: `id=eq.${uid}` },
        load
      )
      .subscribe();
    const poll = setInterval(load, 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [uid]);

  const role = profile?.role;
  const hasRole = role === "admin" || role === "editor";
  const status =
    user === undefined || (uid && profile === undefined)
      ? "loading"
      : !uid
        ? "signedOut"
        : hasRole
          ? "signedIn"
          : "noAccess";

  const signIn = useCallback(async (username, password) => {
    const { sdk, auth } = await loadAuth();
    await sdk.signInWithEmailAndPassword(auth, staffEmail(username), password);
  }, []);

  const signOut = useCallback(async () => {
    const { sdk, auth } = await loadAuth();
    await sdk.signOut(auth);
  }, []);

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    const { sdk, auth } = await loadAuth();
    const current = auth.currentUser;
    if (!current?.email) throw new Error("Belum login.");
    try {
      await sdk.reauthenticateWithCredential(
        current,
        sdk.EmailAuthProvider.credential(current.email, currentPassword)
      );
    } catch (err) {
      if (err?.code === "auth/too-many-requests") throw err;
      throw Object.assign(new Error("Password lama salah."), { code: "wrong_current_password" });
    }
    await sdk.updatePassword(current, newPassword);
  }, []);

  const value = useMemo(
    () => ({
      status,
      uid,
      username: profile?.username || "",
      role: hasRole ? role : null,
      isStaff: status === "signedIn",
      isAdmin: status === "signedIn" && role === "admin",
      signIn,
      signOut,
      changePassword,
    }),
    [status, uid, profile, role, hasRole, signIn, signOut, changePassword]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
