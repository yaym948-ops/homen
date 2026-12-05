import { HttpsError, onCall } from "firebase-functions/v2/https";
import { auth, db, isPlatformAdmin, requireMember, str } from "./admin";
import type { Role, UserProfile } from "./core/types";

/**
 * Accounts sign in with email and password only. Nobody signs up on their own: the system admin
 * creates each company with its first admin, and a company admin adds the rest of the team.
 */

export const ROLES: Role[] = ["admin", "agent", "operations", "owner"];

export function password(v: unknown): string {
  if (typeof v !== "string" || v.length < 8 || v.length > 128) throw new HttpsError("invalid-argument", "كلمة المرور 8 أحرف على الأقل");
  return v;
}

export function email(v: unknown): string {
  const e = str(v, "email", 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new HttpsError("invalid-argument", "البريد الإلكتروني غير صحيح");
  return e;
}

/**
 * Creates the sign-in account (or reuses one that belongs to nobody) and links it to the company.
 * An email already used by another company or by a system admin is refused.
 */
export async function createMember(companyId: string, m: { email: string; name: string; role: Role; password: string }) {
  // Owner sign-in is paused until owners can be limited to their own properties; they get statements by WhatsApp / PDF.
  if (m.role === "owner") throw new HttpsError("invalid-argument", "حسابات الملاك موقوفة مؤقتاً؛ يصل المالك كشفه عبر الواتساب أو PDF");
  let user;
  try {
    user = await auth.getUserByEmail(m.email);
  } catch {
    user = null;
  }
  if (user) {
    const existing = await db.collection("users").doc(user.uid).get();
    if (existing.exists && (existing.data() as UserProfile).companyId !== companyId) throw new HttpsError("already-exists", "هذا البريد مسجّل لدى شركة أخرى");
    if (await isPlatformAdmin(user.uid)) throw new HttpsError("already-exists", "هذا البريد لحساب إدارة النظام");
    await auth.updateUser(user.uid, { password: m.password, displayName: m.name, disabled: false });
  } else {
    user = await auth.createUser({ email: m.email, password: m.password, displayName: m.name });
  }
  const profile: UserProfile = { companyId, role: m.role, name: m.name, email: m.email };
  await db.collection("users").doc(user.uid).set(profile);
  return user.uid;
}

/** Company admin adds a team member with a password they hand over themselves. */
export const addMember = onCall(async (req) => {
  const me = await requireMember(req, ["admin"]);
  const role = req.data?.role as Role;
  if (!ROLES.includes(role)) throw new HttpsError("invalid-argument", "Invalid role");
  const uid = await createMember(me.companyId, {
    email: email(req.data?.email),
    name: str(req.data?.name, "name", 80),
    role,
    password: password(req.data?.password),
  });
  return { uid };
});

export const removeMember = onCall(async (req) => {
  const me = await requireMember(req, ["admin"], { readOnlyOk: true });
  const uid = str(req.data?.uid, "uid", 128);
  if (uid === me.uid) throw new HttpsError("failed-precondition", "لا يمكنك حذف حسابك");
  const ref = db.collection("users").doc(uid);
  const snap = await ref.get();
  if (!snap.exists || (snap.data() as UserProfile).companyId !== me.companyId) throw new HttpsError("not-found", "Member not found");
  await ref.delete();
  await auth.revokeRefreshTokens(uid);
  return { ok: true };
});

/** Sets a member's password: a company admin for their own team, or a system admin for anyone in a company. */
export const setMemberPassword = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Sign in first");
  const uid = str(req.data?.uid, "uid", 128);
  const pw = password(req.data?.password);
  const target = await db.collection("users").doc(uid).get();
  if (!target.exists) throw new HttpsError("not-found", "Member not found");
  if (!(await isPlatformAdmin(req.auth.uid))) {
    const me = await requireMember(req, ["admin"], { readOnlyOk: true });
    if ((target.data() as UserProfile).companyId !== me.companyId) throw new HttpsError("not-found", "Member not found");
  }
  await auth.updateUser(uid, { password: pw });
  await auth.revokeRefreshTokens(uid);
  return { ok: true };
});
