// Creates a property company and its admin without Cloud Functions (adminCreateCompany / addMember
// need the Blaze plan). If exactly one company already has this name, the account joins it as an
// admin instead. Run by .github/workflows/setup-company.yml with the deploy key. The admin gets
// no password: they set one with «نسيت كلمة المرور؟» on the login page.
// Usage: node scripts/setup-company.mjs <project> <adminEmail> <companyName> [adminName]

import { createRequire } from "node:module";
const require = createRequire(new URL("../functions/package.json", import.meta.url));
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

const [project, email, companyName, adminName = "مدير الشركة"] = process.argv.slice(2);
if (!project || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || "") || !companyName) {
  console.error("Usage: setup-company.mjs <project> <adminEmail> <companyName> [adminName]");
  process.exit(1);
}

initializeApp({ projectId: project });
const auth = getAuth();
const db = getFirestore();

const day = (t) => new Date(t + 3 * 3600_000).toISOString().slice(0, 10); // Riyadh date
const addDays = (d, n) => day(Date.parse(`${d}T12:00:00+03:00`) + n * 86400_000 - 3 * 3600_000);
// Same as trialFor(): 14 days of everything, read-only 7 days after it ends.
const start = day(Date.now());
const end = addDays(start, 13);
const subscription = { period: "trial", planId: null, planName: "تجربة مجانية", maxUnits: null, start, end, lockAt: Date.parse(`${addDays(end, 8)}T00:00:00+03:00`) };

let user = await auth.getUserByEmail(email).catch(() => null);
if (user) {
  if ((await db.collection("platformAdmins").doc(user.uid).get()).exists) {
    console.log("::error::This email is a system admin account. Use another email for the company.");
    process.exit(1);
  }
  const profile = await db.collection("users").doc(user.uid).get();
  if (profile.exists) {
    console.log("This account already belongs to a company: nothing to do.");
    process.exit(0);
  }
} else user = await auth.createUser({ email, displayName: adminName });

const same = await db.collection("companies").where("name", "==", companyName).get();
if (same.size > 1) {
  console.log("::error::Several companies have this name. Rename one first.");
  process.exit(1);
}
if (same.size === 1) {
  await db.collection("users").doc(user.uid).set({ companyId: same.docs[0].id, role: "admin", name: adminName, email });
  console.log("Joined the existing company as its admin. Next: open the login page, choose «نسيت كلمة المرور؟», and set a password from the email.");
  process.exit(0);
}
const ref = db.collection("companies").doc();
await ref.set({
  name: companyName,
  displayName: companyName,
  reminders: { beforeDays: 7, lateNoticeDays: 3, warningDays: 10, warningGraceDays: 5, warningNeedsApproval: false },
  createdAt: Date.now(),
  subscription,
});
await db.collection("users").doc(user.uid).set({ companyId: ref.id, role: "admin", name: adminName, email });
console.log(`Company created with a trial until ${end}. Next: open the login page, choose «نسيت كلمة المرور؟», and set a password from the email.`);
