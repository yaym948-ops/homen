// Creates the first system admin without the setupPlatform function (which needs the Blaze plan).
// Run by .github/workflows/setup-admin.yml with the deploy key. The account gets no password: its
// owner sets one with "نسيت كلمة المرور؟" on the login page, so no password passes through here.
// Usage: node scripts/setup-admin.mjs <project> <email> <name>

import { createRequire } from "node:module";
const require = createRequire(new URL("../functions/package.json", import.meta.url));
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { GoogleAuth } = require("google-auth-library");

const [project, email, name] = process.argv.slice(2);
if (!project || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || "") || !name) {
  console.error("Usage: setup-admin.mjs <project> <email> <name>");
  process.exit(1);
}

// Email/password sign-in must be on for the login page and the password reset email.
const client = await new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/cloud-platform"] }).getClient();
const cfgUrl = `https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config`;
const headers = { "x-goog-user-project": project };
try {
  await client.request({ url: cfgUrl, headers }).catch(async (e) => {
    // A project that never used Authentication has no config yet: initialize it.
    if (e.response?.status !== 404 && e.response?.status !== 400) throw e;
    await client.request({ url: `https://identitytoolkit.googleapis.com/v2/projects/${project}/identityPlatform:initializeAuth`, method: "POST", headers });
  });
  await client.request({ url: `${cfgUrl}?updateMask=signIn.email.enabled,signIn.email.passwordRequired`, method: "PATCH", headers, data: { signIn: { email: { enabled: true, passwordRequired: true } } } });
  console.log("Email/password sign-in: enabled");
} catch (e) {
  console.log(`::warning::Could not turn on email/password sign-in (${e.response?.status || ""} ${e.message}). Turn it on in Firebase Console → Authentication → Sign-in method.`);
}

initializeApp({ projectId: project });
const auth = getAuth();
const db = getFirestore();

let user = await auth.getUserByEmail(email).catch(() => null);
if (user) console.log("Account already exists: reusing it");
else {
  user = await auth.createUser({ email, displayName: name, emailVerified: false });
  console.log("Account created");
}

const setup = db.collection("platform").doc("setup");
const result = await db.runTransaction(async (tx) => {
  const s = await tx.get(setup);
  if (s.exists && s.data().ownerUid !== user.uid) return "other";
  tx.set(db.collection("platformAdmins").doc(user.uid), { name, email, createdAt: Date.now() }, { merge: true });
  if (!s.exists) tx.set(setup, { ownerUid: user.uid, createdAt: Date.now() });
  return "ok";
});
if (result === "other") {
  console.log("::error::The platform already has a first system admin with another account. Ask that admin to add you from System admin → Admins.");
  process.exit(1);
}
console.log("System admin ready. Next: open the login page, choose «نسيت كلمة المرور؟», and set a password from the email.");
