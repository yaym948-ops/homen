import { createHash, randomBytes } from "node:crypto";
import { AggregateField } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { auth, companyRef, db, requirePlatformAdmin, str } from "./admin";
import { normalizePhone } from "./core/messages";
import { DEFAULT_REMINDERS, type Company, type PlatformAdmin } from "./core/types";
import { trialFor } from "./core/subscription";
import { appUrl, ltr, mailPlatformAdmins } from "./mail";
import { todayRiyadh } from "./core/dates";
import { createMember, email, password } from "./company";
import { clearConfigCache, configRef, getConfig, graph, statusRef, type WhatsAppConfig, type WhatsAppStatus } from "./whatsapp";

/**
 * System administration ("إدارة النظام"): the people who run homen create companies, edit or
 * suspend them, and connect the platform's WhatsApp number. None of this needs GitHub or the
 * Firebase console after the first deploy.
 */

const setupRef = () => db.collection("platform").doc("setup");

/** Public: tells the login page whether the first system admin still has to be created. */
export const platformStatus = onCall(async () => {
  return { initialized: (await setupRef().get()).exists };
});

/**
 * One time only, on a fresh deploy: creates the first system admin from the login page.
 * After that, system admins add each other from inside the app.
 */
export const setupPlatform = onCall(async (req) => {
  const name = str(req.data?.name, "name", 80);
  const mail = email(req.data?.email);
  const pw = password(req.data?.password);
  if ((await setupRef().get()).exists) throw new HttpsError("already-exists", "تمت تهيئة النظام مسبقاً");
  const user = await auth.createUser({ email: mail, password: pw, displayName: name }).catch(() => {
    throw new HttpsError("already-exists", "هذا البريد مستخدم");
  });
  try {
    await db.runTransaction(async (tx) => {
      if ((await tx.get(setupRef())).exists) throw new HttpsError("already-exists", "تمت تهيئة النظام مسبقاً");
      tx.set(setupRef(), { ownerUid: user.uid, createdAt: Date.now() });
      tx.set(db.collection("platformAdmins").doc(user.uid), { name, email: mail, createdAt: Date.now() } satisfies PlatformAdmin);
    });
  } catch (e) {
    await auth.deleteUser(user.uid); // someone else finished setup first
    throw e;
  }
  return { ok: true };
});

/** Adds another system admin. */
export const addPlatformAdmin = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const name = str(req.data?.name, "name", 80);
  const mail = email(req.data?.email);
  const pw = password(req.data?.password);
  const taken = await auth.getUserByEmail(mail).catch(() => null);
  if (taken) throw new HttpsError("already-exists", "هذا البريد مستخدم");
  const user = await auth.createUser({ email: mail, password: pw, displayName: name });
  await db.collection("platformAdmins").doc(user.uid).set({ name, email: mail, createdAt: Date.now() } satisfies PlatformAdmin);
  return { uid: user.uid };
});

function phoneOrEmpty(v: unknown): string {
  if (typeof v !== "string" || !v.trim()) return "";
  const p = normalizePhone(v);
  if (!p) throw new HttpsError("invalid-argument", "رقم التواصل غير صحيح");
  return `+${p}`;
}

/** Creates a company together with its first admin account (email + password). */
export const adminCreateCompany = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const d = (req.data || {}) as Record<string, unknown>;
  const name = str(d.name, "name", 120);
  const company: Company = {
    name,
    displayName: typeof d.displayName === "string" && d.displayName.trim() ? str(d.displayName, "displayName", 60) : name,
    phone: phoneOrEmpty(d.phone) || undefined,
    plan: typeof d.plan === "string" ? d.plan.slice(0, 120) : undefined,
    reminders: DEFAULT_REMINDERS,
    createdAt: Date.now(),
    // Every new company starts with 14 days of everything, then picks a plan.
    subscription: trialFor(todayRiyadh()),
  };
  const admin = { email: email(d.adminEmail), name: str(d.adminName, "adminName", 80), password: password(d.adminPassword) };
  const ref = db.collection("companies").doc();
  await ref.set(JSON.parse(JSON.stringify(company)));
  try {
    await createMember(ref.id, { ...admin, role: "admin" });
  } catch (e) {
    await ref.delete();
    throw e;
  }
  return { companyId: ref.id };
});

/** Self sign-up limits: per network address per day, and for the whole platform per day. */
export const SIGNUP_PER_IP_DAY = 3;
export const SIGNUP_PER_DAY = 100;

/**
 * Public: a property company signs itself up and starts the free trial. Only brand-new emails
 * are accepted (an existing account is never touched), sign-ups are rate limited, and the system
 * admin can switch this off (platform/signup.enabled = false).
 */
export const signUpCompany = onCall(async (req) => {
  const d = (req.data || {}) as Record<string, unknown>;
  if (d.agree !== true) throw new HttpsError("invalid-argument", "وافق على الشروط وسياسة الخصوصية أولاً");
  const name = str(d.companyName, "companyName", 120);
  const adminName = str(d.adminName, "adminName", 80);
  const mail = email(d.email);
  const pw = password(d.password);
  const phone = normalizePhone(typeof d.phone === "string" ? d.phone : "");
  if (!phone) throw new HttpsError("invalid-argument", "رقم الجوال غير صحيح");
  if ((await db.collection("platform").doc("signup").get()).data()?.enabled === false) {
    throw new HttpsError("failed-precondition", "التسجيل متوقف حالياً؛ تواصل معنا لفتح حساب");
  }
  const today = todayRiyadh();
  const ip = req.rawRequest?.ip || "unknown";
  const ipRef = db.collection("signupLimits").doc(createHash("sha256").update(`${today}|${ip}`).digest("hex").slice(0, 40));
  const dayRef = db.collection("signupLimits").doc(`day-${today}`);
  await db.runTransaction(async (tx) => {
    const [a, b] = await Promise.all([tx.get(ipRef), tx.get(dayRef)]);
    if ((a.data()?.count ?? 0) >= SIGNUP_PER_IP_DAY || (b.data()?.count ?? 0) >= SIGNUP_PER_DAY) {
      throw new HttpsError("resource-exhausted", "عدد التسجيلات اليوم تجاوز الحد؛ حاول غداً أو تواصل معنا");
    }
    const expires = Date.now() + 2 * 864e5;
    tx.set(ipRef, { count: (a.data()?.count ?? 0) + 1, expires });
    tx.set(dayRef, { count: (b.data()?.count ?? 0) + 1, expires });
  });
  const user = await auth.createUser({ email: mail, password: pw, displayName: adminName }).catch(() => {
    throw new HttpsError("already-exists", "هذا البريد مسجّل مسبقاً؛ سجّل الدخول أو استعد كلمة المرور");
  });
  const company: Company = {
    name,
    displayName: name.slice(0, 60),
    phone,
    selfSignup: true,
    // The terms were accepted on the sign-up form, so the admin is not asked again.
    ...(typeof d.termsVersion === "string" && d.termsVersion.length <= 20 ? { termsVersion: d.termsVersion, termsAcceptedAt: Date.now(), termsAcceptedBy: user.uid } : {}),
    reminders: DEFAULT_REMINDERS,
    createdAt: Date.now(),
    subscription: trialFor(today),
  };
  const ref = db.collection("companies").doc();
  try {
    await ref.set(JSON.parse(JSON.stringify(company)));
    await db.collection("users").doc(user.uid).set({ companyId: ref.id, role: "admin", name: adminName, email: mail });
  } catch (e) {
    await Promise.all([ref.delete().catch(() => undefined), auth.deleteUser(user.uid).catch(() => undefined)]);
    throw e;
  }
  // Tell the system admins; a failed email never fails the sign-up.
  await mailPlatformAdmins(
    `شركة جديدة سجّلت بنفسها: ${name}`,
    "تسجيل شركة جديدة (تجربة مجانية)",
    [
      ["الشركة", name],
      ["المدير", adminName],
      ["الجوال", ltr(`0${phone.slice(3)}`)],
      ["البريد", ltr(mail)],
      ["نهاية التجربة", ltr(company.subscription!.end)],
    ],
    { companyId: ref.id, kind: "signup" },
    `تجدها في <a href="${appUrl()}/admin">إدارة النظام ← الشركات</a> بعلامة «تسجيل ذاتي».`,
  ).catch(() => undefined);
  return { companyId: ref.id };
});

/** Edits a company's details, or suspends / resumes it. */
export const adminUpdateCompany = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const d = (req.data || {}) as Record<string, unknown>;
  const cid = str(d.companyId, "companyId", 128);
  const ref = companyRef(cid);
  if (!(await ref.get()).exists) throw new HttpsError("not-found", "Company not found");
  const update: Record<string, unknown> = {};
  if (d.name !== undefined) update.name = str(d.name, "name", 120);
  if (d.displayName !== undefined) update.displayName = str(d.displayName, "displayName", 60);
  if (d.phone !== undefined) update.phone = phoneOrEmpty(d.phone);
  if (d.plan !== undefined) update.plan = typeof d.plan === "string" ? d.plan.slice(0, 120) : "";
  if (d.suspended !== undefined) update.suspended = d.suspended === true;
  await ref.update(update);
  if (update.suspended === true) {
    // Sign everyone in the company out now rather than when their token expires.
    const members = await db.collection("users").where("companyId", "==", cid).get();
    await Promise.all(members.docs.map((m) => auth.revokeRefreshTokens(m.id).catch(() => undefined)));
  }
  return { ok: true };
});

/** Adds a member to any company (e.g. a replacement admin). */
export const adminAddMember = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const d = (req.data || {}) as Record<string, unknown>;
  const cid = str(d.companyId, "companyId", 128);
  if (!(await companyRef(cid).get()).exists) throw new HttpsError("not-found", "Company not found");
  const role = d.role === "agent" || d.role === "operations" || d.role === "owner" ? d.role : "admin";
  const uid = await createMember(cid, { email: email(d.email), name: str(d.name, "name", 80), role, password: password(d.password) });
  return { uid };
});

function publicStatus(cfg: WhatsAppConfig, prev: Partial<WhatsAppStatus>): WhatsAppStatus {
  return {
    ...prev,
    phoneNumberId: cfg.phoneNumberId,
    hasToken: !!cfg.token,
    hasAppSecret: !!cfg.appSecret,
    verifyToken: cfg.verifyToken,
    lang: cfg.lang,
    updatedAt: Date.now(),
  };
}

/**
 * Saves the WhatsApp Cloud API connection. Token and app secret are write-only: leaving them
 * empty keeps the stored ones. The webhook verify token is generated here and shown to the admin.
 */
export const saveWhatsApp = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const d = (req.data || {}) as Record<string, unknown>;
  const current = await getConfig(true);
  const phoneNumberId = str(d.phoneNumberId, "phoneNumberId", 40);
  if (!/^\d{5,25}$/.test(phoneNumberId)) throw new HttpsError("invalid-argument", "Phone number ID أرقام فقط، وليس رقم الجوال");
  const token = typeof d.token === "string" && d.token.trim() ? d.token.trim() : current.token;
  const appSecret = typeof d.appSecret === "string" && d.appSecret.trim() ? d.appSecret.trim() : current.appSecret;
  if (!token) throw new HttpsError("invalid-argument", "أدخل رمز الوصول (Access token)");
  if (!appSecret) throw new HttpsError("invalid-argument", "أدخل App secret");
  const cfg: WhatsAppConfig = {
    phoneNumberId,
    token,
    appSecret,
    verifyToken: current.verifyToken || `homen-${randomBytes(12).toString("hex")}`,
    lang: d.lang === "ar_SA" ? "ar_SA" : "ar",
  };
  await configRef().set(cfg);
  clearConfigCache();
  const prev = ((await statusRef().get()).data() || {}) as Partial<WhatsAppStatus>;
  // A changed number or token invalidates the last test.
  const changed = phoneNumberId !== current.phoneNumberId || token !== current.token;
  await statusRef().set(publicStatus(cfg, changed ? {} : prev));
  return { ok: true };
});

/**
 * Checks the connection with Meta and, if a number is given, sends Meta's ready-made
 * "hello_world" template to it so the admin sees a real message arrive.
 */
export const testWhatsApp = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const cfg = await getConfig(true);
  if (!cfg.phoneNumberId || !cfg.token) throw new HttpsError("failed-precondition", "احفظ بيانات الربط أولاً");
  const prev = ((await statusRef().get()).data() || {}) as Partial<WhatsAppStatus>;
  const info = await graph(cfg, `${cfg.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`);
  const status: WhatsAppStatus = {
    ...publicStatus(cfg, prev),
    connected: info.ok,
    checkedAt: Date.now(),
    displayPhone: info.ok ? String(info.json.display_phone_number || "") : prev.displayPhone,
    verifiedName: info.ok ? String(info.json.verified_name || "") : prev.verifiedName,
    quality: info.ok ? String(info.json.quality_rating || "") : prev.quality,
    error: info.ok ? "" : info.json.error?.message || `HTTP ${info.status}`,
  };
  await statusRef().set(JSON.parse(JSON.stringify(status)));
  if (!info.ok) return { connected: false, error: status.error };

  let sent: boolean | null = null;
  let sendError = "";
  if (typeof req.data?.to === "string" && req.data.to.trim()) {
    const to = normalizePhone(req.data.to);
    if (!to) throw new HttpsError("invalid-argument", "رقم التجربة غير صحيح");
    const r = await graph(cfg, `${cfg.phoneNumberId}/messages`, {
      method: "POST",
      body: { messaging_product: "whatsapp", to, type: "template", template: { name: "hello_world", language: { code: "en_US" } } },
    });
    sent = r.ok;
    sendError = r.ok ? "" : r.json.error?.message || `HTTP ${r.status}`;
  }
  return { connected: true, displayPhone: status.displayPhone, verifiedName: status.verifiedName, sent, sendError };
});

/**
 * Figures for the system admin's dashboard: one row per company, computed with Firestore
 * count/sum aggregations so no documents are downloaded.
 */
export const adminStats = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const now = Date.now();
  const since30 = now - 30 * 86_400_000;
  // Start of this month in Riyadh (UTC+3).
  const r = new Date(now + 3 * 3_600_000);
  const monthStart = Date.UTC(r.getUTCFullYear(), r.getUTCMonth(), 1) - 3 * 3_600_000;
  const companies = await db.collection("companies").get();
  const rows = await Promise.all(
    companies.docs.map(async (c) => {
      const sub = (n: string) => c.ref.collection(n);
      const count = async (q: FirebaseFirestore.Query) => (await q.count().get()).data().count;
      const [units, rented, contracts, late, messages, collectedAgg] = await Promise.all([
        count(sub("units")),
        count(sub("units").where("status", "==", "rented")),
        count(sub("contracts").where("status", "==", "active")),
        count(sub("installments").where("status", "in", ["late", "warned", "execution"])),
        count(sub("messages").where("status", "==", "sent").where("createdAt", ">=", since30)),
        sub("installments").where("status", "==", "paid").where("paidAt", ">=", monthStart).aggregate({ total: AggregateField.sum("paidAmount") }).get(),
      ]);
      const company = c.data() as Company;
      return {
        id: c.id,
        name: company.name,
        suspended: !!company.suspended,
        units,
        rented,
        contracts,
        late,
        messages,
        collected: collectedAgg.data().total || 0,
      };
    }),
  );
  return { rows, generatedAt: now };
});
