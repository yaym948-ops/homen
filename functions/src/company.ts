import { randomBytes } from "node:crypto";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { auth, db, requireMember, str } from "./admin";
import { normalizePhone } from "./core/messages";
import { DEFAULT_REMINDERS, type Company, type Role, type UserProfile } from "./core/types";

/** Sign-up: a signed-in user with no company creates one and becomes its admin. */
export const createCompany = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Sign in first");
  const userRef = db.collection("users").doc(req.auth.uid);
  const name = str(req.data?.name, "name", 120);
  const phoneRaw = typeof req.data?.phone === "string" ? req.data.phone : "";
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  return db.runTransaction(async (tx) => {
    if ((await tx.get(userRef)).exists) throw new HttpsError("already-exists", "This account already belongs to a company");
    const ref = db.collection("companies").doc();
    const company: Company = { name, displayName: name, phone: phone ? `+${phone}` : undefined, reminders: DEFAULT_REMINDERS, createdAt: Date.now() };
    tx.set(ref, JSON.parse(JSON.stringify(company)));
    const profile: UserProfile = { companyId: ref.id, role: "admin", name: str(req.data?.userName ?? req.auth?.token.name ?? "المدير", "userName", 80), email: req.auth?.token.email };
    tx.set(userRef, JSON.parse(JSON.stringify(profile)));
    return { companyId: ref.id };
  });
});

const ROLES: Role[] = ["admin", "agent", "operations", "owner"];

/**
 * Admin adds a team member by email. Returns a one-time link to set their password,
 * which the admin forwards to them (no email service needed).
 */
export const addMember = onCall(async (req) => {
  const me = await requireMember(req, ["admin"]);
  const email = str(req.data?.email, "email", 200).toLowerCase();
  const name = str(req.data?.name, "name", 80);
  const role = req.data?.role as Role;
  if (!ROLES.includes(role)) throw new HttpsError("invalid-argument", "Invalid role");
  let user;
  try {
    user = await auth.getUserByEmail(email);
  } catch {
    user = await auth.createUser({ email, displayName: name, password: randomBytes(18).toString("base64url") });
  }
  const ref = db.collection("users").doc(user.uid);
  const existing = await ref.get();
  if (existing.exists && (existing.data() as UserProfile).companyId !== me.companyId) {
    throw new HttpsError("already-exists", "هذا البريد مسجّل لدى شركة أخرى");
  }
  await ref.set({ companyId: me.companyId, role, name, email });
  const link = await auth.generatePasswordResetLink(email);
  return { uid: user.uid, link };
});

export const removeMember = onCall(async (req) => {
  const me = await requireMember(req, ["admin"]);
  const uid = str(req.data?.uid, "uid", 128);
  if (uid === me.uid) throw new HttpsError("failed-precondition", "لا يمكنك حذف حسابك");
  const ref = db.collection("users").doc(uid);
  const snap = await ref.get();
  if (!snap.exists || (snap.data() as UserProfile).companyId !== me.companyId) throw new HttpsError("not-found", "Member not found");
  await ref.delete();
  await auth.revokeRefreshTokens(uid);
  return { ok: true };
});

