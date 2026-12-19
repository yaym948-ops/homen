import { initializeApp } from "firebase/app";
import { browserLocalPersistence, browserSessionPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth } from "firebase/auth";
import { clearIndexedDbPersistence, connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, terminate } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import { connectStorageEmulator, getStorage } from "firebase/storage";

const env = import.meta.env;
export const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY || "demo-key",
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || "demo-homen.firebaseapp.com",
  projectId: env.VITE_FIREBASE_PROJECT_ID || "demo-homen",
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || "demo-homen.appspot.com",
  appId: env.VITE_FIREBASE_APP_ID || "demo-app",
});

// Email and password only: no popup/redirect helper, so the app does not load Google's extra
// sign-in script and frame (apis.google.com) on every start.
export const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] });
// Kept on the device too: pages open straight from the saved copy and then catch up with the server,
// instead of waiting on the network each time. Falls back to memory where the browser refuses.
export const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

/** On sign-out: drop the saved copy so the next person on this device sees nothing of it. */
export async function clearLocalData() {
  try { await terminate(db); await clearIndexedDbPersistence(db); } catch { /* another tab still has it open */ }
}
export const storage = getStorage(app);
// Must match the functions' region (set from the Firestore location at deploy).
export const functions = getFunctions(app, env.VITE_HOMEN_REGION || "me-central2");

if (env.VITE_USE_EMULATORS === "true") {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);
  connectStorageEmulator(storage, "127.0.0.1", 9199);
}

export function call<I = unknown, O = unknown>(name: string) {
  const fn = httpsCallable<I, O>(functions, name);
  return async (data: I): Promise<O> => (await fn(data)).data;
}

/** Turns Firebase errors into a message for the user. */
const AUTH_ERRORS: Record<string, string> = {
  "auth/invalid-credential": "البريد أو كلمة المرور غير صحيحة",
  "auth/wrong-password": "البريد أو كلمة المرور غير صحيحة",
  "auth/user-not-found": "البريد أو كلمة المرور غير صحيحة",
  "auth/invalid-email": "البريد الإلكتروني غير صحيح",
  "auth/user-disabled": "هذا الحساب موقوف",
  "auth/too-many-requests": "محاولات كثيرة، حاول بعد قليل",
  "auth/network-request-failed": "تعذّر الاتصال، تحقق من الإنترنت",
};

let readOnlyHint = false;
/** Set by the company layout: the subscription ended, so the rules refuse every change. */
export function setReadOnlyHint(v: boolean) { readOnlyHint = v; }

export function errorText(e: unknown): string {
  const err = e as { code?: string; message?: string };
  if (err?.code && AUTH_ERRORS[err.code]) return AUTH_ERRORS[err.code];
  // Server errors written in Arabic are meant for the user as they are.
  if (err?.message && /[\u0600-\u06FF]/.test(err.message)) return err.message;
  if (err?.code === "permission-denied" || err?.code === "functions/permission-denied")
    return readOnlyHint ? "انتهى اشتراك الشركة؛ الحساب للقراءة فقط حتى التجديد من صفحة «الاشتراك»" : "ليست لديك صلاحية لهذا الإجراء";
  return err?.message || "حدث خطأ غير متوقع";
}

