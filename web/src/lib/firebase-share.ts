/*
 * Firebase for the pages visitors open from a link (/l/ listing, /o/ office, /c/ client page), built
 * as their own light entry (share-main.tsx, `HOMEN_ENTRY=share vite build`), which swaps this module in for
 * firebase.ts. The data layer only, kept in memory (no copy saved on the visitor's device), and no
 * sign-in or server functions up front: those load on first use, so the page opens sooner.
 */
import { initializeApp } from "firebase/app";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import type { Auth } from "firebase/auth";
import type { Functions } from "firebase/functions";
import { FIREBASE_CONFIG, FUNCTIONS_REGION, USE_EMULATORS } from "./firebaseConfig";

export { errorText, setReadOnlyHint } from "./errors";

export const app = initializeApp(FIREBASE_CONFIG);
export const db = getFirestore(app);
if (USE_EMULATORS) connectFirestoreEmulator(db, "127.0.0.1", 8080);

let authP: Promise<{ auth: Auth; onAuthStateChanged: typeof import("firebase/auth").onAuthStateChanged }> | null = null;
/** Sign-in, loaded on first use; reads the session saved by the app on this device. */
export function loadAuth() {
  authP ??= import("firebase/auth").then(({ initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, connectAuthEmulator, onAuthStateChanged }) => {
    const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] });
    if (USE_EMULATORS) connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    return { auth, onAuthStateChanged };
  });
  return authP;
}

let fnP: Promise<Functions> | null = null;
export function call<I = unknown, O = unknown>(name: string) {
  return async (data: I): Promise<O> => {
    fnP ??= import("firebase/functions").then(({ getFunctions, connectFunctionsEmulator }) => {
      const f = getFunctions(app, FUNCTIONS_REGION);
      if (USE_EMULATORS) connectFunctionsEmulator(f, "127.0.0.1", 5001);
      return f;
    });
    const { httpsCallable } = await import("firebase/functions");
    return (await httpsCallable<I, O>(await fnP, name)(data)).data;
  };
}

/** Nothing is saved on a visitor's device, so there is nothing to clear. */
export async function clearLocalData() { /* memory only */ }
