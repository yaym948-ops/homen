/** The web app's Firebase settings, shared by the app and the light visitor pages (see firebase-share.ts). */
const env = import.meta.env;
export const FIREBASE_CONFIG = {
  apiKey: env.VITE_FIREBASE_API_KEY || "demo-key",
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || "demo-homen.firebaseapp.com",
  projectId: env.VITE_FIREBASE_PROJECT_ID || "demo-homen",
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || "demo-homen.appspot.com",
  appId: env.VITE_FIREBASE_APP_ID || "demo-app",
};
// Must match the functions' region (set from the Firestore location at deploy).
export const FUNCTIONS_REGION: string = env.VITE_HOMEN_REGION || "me-central2";
export const USE_EMULATORS = env.VITE_USE_EMULATORS === "true";
