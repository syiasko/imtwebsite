// Firebase Auth for staff logins, loaded on demand so visitors never download
// it. The ID token authorizes Supabase (Third-Party Auth) and api/* calls.
import { app } from "../firebase/config";

let authPromise = null;

// The session ends with the tab, like the panel always has.
export const loadAuth = () =>
  (authPromise ??= import("firebase/auth").then((sdk) => ({
    sdk,
    auth: sdk.initializeAuth(app, { persistence: sdk.browserSessionPersistence }),
  })));

// Whether this tab still holds a signed-in Firebase session from earlier.
export const hasStoredSession = () => {
  try {
    return Object.keys(sessionStorage).some((k) => k.startsWith("firebase:authUser:"));
  } catch {
    return false;
  }
};

// Current user's ID token, or null for visitors (Supabase then uses the
// publishable key). The SDK refreshes it before it expires.
export const getIdToken = async () => {
  if (!authPromise) return null;
  const { auth } = await authPromise;
  return (await auth.currentUser?.getIdToken()) ?? null;
};
