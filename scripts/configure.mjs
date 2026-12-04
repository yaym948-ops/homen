// Prepares a deploy for one Firebase project, so nothing project-specific is committed:
//  - picks the Cloud Functions region from the Firestore database location (they must match),
//  - writes web/.env.production with the web app settings (creating the web app the first time),
//  - writes the region into functions/.env.<project> and the Hosting rewrite in firebase.json.
// Web app settings are public by design: they ship to every browser.
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const project = process.argv[2];
if (!project) throw new Error("usage: node scripts/configure.mjs <projectId>");

const firebase = (...args) =>
  JSON.parse(execFileSync("npx", ["firebase", ...args, "--project", project, "--json", "--non-interactive"], { encoding: "utf8" })).result;

// 1. Region: same as Firestore. Multi-region databases map to a region inside them.
let location;
try {
  location = firebase("firestore:databases:get", "(default)").locationId;
} catch (e) {
  const detail = `${e.stdout || ""}${e.stderr || ""}` || String(e);
  console.error(detail);
  if (/not.?found|does not exist/i.test(detail)) {
    try {
      const dbs = firebase("firestore:databases:list");
      console.error("Databases in this project:", JSON.stringify(dbs));
    } catch {}
    throw new Error("No (default) Firestore database in this project. Create it in the Firebase console (Firestore Database → Create database), then run again.");
  }
  throw new Error("Could not read the Firestore database (see the error above).");
}
const MULTI = { nam5: "us-central1", nam7: "us-east1", eur3: "europe-west1" };
const region = MULTI[location] || location;
console.log(`Firestore is in ${location}; functions will run in ${region}`);

// 2. Web app settings.
const apps = firebase("apps:list", "WEB") || [];
let appId = apps.find((a) => a.displayName === "homen")?.appId || apps[0]?.appId;
if (!appId) {
  appId = firebase("apps:create", "WEB", "homen").appId;
  console.log("Created web app", appId);
}
const raw = firebase("apps:sdkconfig", "WEB", appId);
const cfg = raw.sdkConfig || raw;
const env = {
  VITE_FIREBASE_API_KEY: cfg.apiKey,
  VITE_FIREBASE_AUTH_DOMAIN: cfg.authDomain,
  VITE_FIREBASE_PROJECT_ID: cfg.projectId,
  VITE_FIREBASE_STORAGE_BUCKET: cfg.storageBucket,
  VITE_FIREBASE_APP_ID: cfg.appId,
  VITE_HOMEN_REGION: region,
};
for (const [k, v] of Object.entries(env)) if (!v) throw new Error(`Missing ${k}. Is Storage enabled (Storage → Get started)?`);
writeFileSync("web/.env.production", Object.entries(env).map(([k, v]) => `${k}=${v}`).join("\n") + "\n");

// 3. Functions region and the Hosting rewrite to the WhatsApp webhook.
appendFileSync(`functions/.env.${project}`, `HOMEN_REGION=${region}\n`);
const fb = JSON.parse(readFileSync("firebase.json", "utf8"));
for (const r of fb.hosting.rewrites) if (r.function) r.function.region = region;
writeFileSync("firebase.json", JSON.stringify(fb, null, 2) + "\n");
console.log("Configured", project);
