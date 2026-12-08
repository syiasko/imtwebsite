import { createClient } from "@supabase/supabase-js";
import { getIdToken } from "./firebaseAuth";

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
export const MEDIA_BASE_URL = import.meta.env.VITE_MEDIA_BASE_URL || "";

// Staff sign in with Firebase Auth; Supabase accepts the Firebase ID token
// through Third-Party Auth (supabase.auth.* is unavailable in this mode).
export const supabase = createClient(
  SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  { accessToken: getIdToken }
);
