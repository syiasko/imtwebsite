// Firebase Admin for api/*, the MCP server and scripts: verifies staff ID
// tokens, manages their Auth accounts, and writes the signage greeting.
// Needs FIREBASE_SERVICE_ACCOUNT (service account JSON on one line).
import { HttpError } from "./http.mjs";

export const FIREBASE_PROJECT_ID = "imtwebsite-ddf59";

let appPromise = null;
const firebaseApp = () => {
  if (!appPromise) {
    const emulated = process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST;
    if (!process.env.FIREBASE_SERVICE_ACCOUNT && !emulated) {
      throw new HttpError(503, "FIREBASE_SERVICE_ACCOUNT belum di-set di server.");
    }
    appPromise = (async () => {
      const { cert, getApps, initializeApp } = await import("firebase-admin/app");
      return (
        getApps()[0] ||
        initializeApp(
          emulated
            ? { projectId: FIREBASE_PROJECT_ID }
            : { credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) }
        )
      );
    })().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
};

export const firebaseAuth = async () => {
  const { getAuth } = await import("firebase-admin/auth");
  return getAuth(await firebaseApp());
};

export const firestore = async () => {
  const { getFirestore } = await import("firebase-admin/firestore");
  return getFirestore(await firebaseApp());
};
