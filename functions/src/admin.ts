import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { setGlobalOptions } from "firebase-functions/v2";
import { HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import type { Company, Role, UserProfile } from "./core/types";
import { DEFAULT_REMINDERS } from "./core/types";

/**
 * Functions must run in the Firestore database's region. The deploy (scripts/configure.mjs)
 * sets HOMEN_REGION from the database location; me-central2 (Dammam) keeps tenants'
 * personal data in Saudi Arabia (PDPL) where the project has access to it.
 */
export const REGION = process.env.HOMEN_REGION || "me-central2";
setGlobalOptions({ region: REGION, maxInstances: 10 });

initializeApp();
export const db = getFirestore();
export const auth = getAuth();
export { FieldValue };

export const companyRef = (cid: string) => db.collection("companies").doc(cid);
export const col = (cid: string, name: string) => companyRef(cid).collection(name);

export async function getCompany(cid: string): Promise<Company> {
  const snap = await companyRef(cid).get();
  if (!snap.exists) throw new HttpsError("not-found", "Company not found");
  const c = snap.data() as Company;
  return { ...c, reminders: { ...DEFAULT_REMINDERS, ...(c.reminders || {}) } };
}

/** Loads the caller's profile and checks their role. Every callable that touches company data goes through here. */
export async function requireMember(req: CallableRequest, roles: Role[] = ["admin", "agent"]): Promise<UserProfile & { uid: string }> {
  if (!req.auth) throw new HttpsError("unauthenticated", "Sign in first");
  const snap = await db.collection("users").doc(req.auth.uid).get();
  if (!snap.exists) throw new HttpsError("permission-denied", "No company for this account");
  const p = snap.data() as UserProfile;
  if (!roles.includes(p.role)) throw new HttpsError("permission-denied", "Not allowed for your role");
  return { ...p, uid: req.auth.uid };
}

export function str(v: unknown, field: string, max = 200): string {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new HttpsError("invalid-argument", `Invalid ${field}`);
  return v.trim();
}
