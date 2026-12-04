import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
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

export const auth = getAuth(app);
export const db = getFirestore(app);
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
export function errorText(e: unknown): string {
  const err = e as { code?: string; message?: string };
  if (err?.code === "permission-denied" || err?.code === "functions/permission-denied") return "ليست لديك صلاحية لهذا الإجراء";
  if (err?.code === "auth/invalid-credential" || err?.code === "auth/wrong-password") return "البريد أو كلمة المرور غير صحيحة";
  if (err?.code === "auth/email-already-in-use") return "البريد مسجّل مسبقاً، سجّل الدخول";
  if (err?.code === "auth/weak-password") return "كلمة المرور قصيرة (6 أحرف على الأقل)";
  return err?.message || "حدث خطأ غير متوقع";
}
