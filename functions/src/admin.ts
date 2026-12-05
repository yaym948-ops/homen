import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { setGlobalOptions } from "firebase-functions/v2";
import { HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import type { Company, Role, UserProfile } from "./core/types";
import { DEFAULT_REMINDERS } from "./core/types";
import { isReadOnly } from "./core/subscription";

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

/** Loads a company. Suspended companies (stopped by the system admin) count as not found unless asked for. */
export async function getCompany(cid: string, opts: { allowSuspended?: boolean } = {}): Promise<Company> {
  const snap = await companyRef(cid).get();
  if (!snap.exists) throw new HttpsError("not-found", "Company not found");
  const c = snap.data() as Company;
  if (c.suspended && !opts.allowSuspended) throw new HttpsError("permission-denied", "حساب الشركة موقوف، تواصل مع إدارة النظام");
  return { ...c, reminders: { ...DEFAULT_REMINDERS, ...(c.reminders || {}) } };
}

/** Loads the caller's profile and checks their role. Every callable that touches company data goes through here. */
export async function requireMember(
  req: CallableRequest,
  roles: Role[] = ["admin", "agent"],
  opts: { readOnlyOk?: boolean } = {},
): Promise<UserProfile & { uid: string }> {
  if (!req.auth) throw new HttpsError("unauthenticated", "Sign in first");
  const snap = await db.collection("users").doc(req.auth.uid).get();
  if (!snap.exists) throw new HttpsError("permission-denied", "No company for this account");
  const p = snap.data() as UserProfile;
  if (!roles.includes(p.role)) throw new HttpsError("permission-denied", "Not allowed for your role");
  const company = await getCompany(p.companyId); // throws if the company is suspended
  if (!opts.readOnlyOk) assertWritable(company);
  return { ...p, uid: req.auth.uid };
}

export const READ_ONLY_MESSAGE = "انتهى اشتراك الشركة في homeN؛ الحساب للقراءة فقط حتى التجديد";

/** After the subscription and its grace period end, nothing new is added until the company renews. */
export function assertWritable(company: Company): void {
  if (isReadOnly(company.subscription)) throw new HttpsError("failed-precondition", READ_ONLY_MESSAGE);
}

/** System admins (platformAdmins/{uid}) run the platform: companies and the WhatsApp connection. */
export async function requirePlatformAdmin(req: CallableRequest): Promise<{ uid: string }> {
  if (!req.auth) throw new HttpsError("unauthenticated", "Sign in first");
  const snap = await db.collection("platformAdmins").doc(req.auth.uid).get();
  if (!snap.exists) throw new HttpsError("permission-denied", "لإدارة النظام فقط");
  return { uid: req.auth.uid };
}

export async function isPlatformAdmin(uid: string): Promise<boolean> {
  return (await db.collection("platformAdmins").doc(uid).get()).exists;
}

export function str(v: unknown, field: string, max = 200): string {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new HttpsError("invalid-argument", `Invalid ${field}`);
  return v.trim();
}
