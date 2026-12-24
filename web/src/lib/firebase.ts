import { initializeApp } from "firebase/app";
import { browserLocalPersistence, browserSessionPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth } from "firebase/auth";
import { clearIndexedDbPersistence, connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, terminate } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";

import { FIREBASE_CONFIG, FUNCTIONS_REGION, USE_EMULATORS } from "./firebaseConfig";

export const app = initializeApp(FIREBASE_CONFIG);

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
// Must match the functions' region (set from the Firestore location at deploy).
export const functions = getFunctions(app, FUNCTIONS_REGION);

if (USE_EMULATORS) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);
}

export function call<I = unknown, O = unknown>(name: string) {
  const fn = httpsCallable<I, O>(functions, name);
  return async (data: I): Promise<O> => (await fn(data)).data;
}

export { errorText, setReadOnlyHint } from "./errors";
