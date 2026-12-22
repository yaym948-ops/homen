import { connectStorageEmulator, getStorage } from "firebase/storage";
import { app } from "./firebase";

// File storage (contract files, receipts, cleaning photos). Its own module so the app shell doesn't load the
// storage library on every open; only the pages that upload or show files pull it in.
export const storage = getStorage(app);
if (import.meta.env.VITE_USE_EMULATORS === "true") connectStorageEmulator(storage, "127.0.0.1", 9199);
