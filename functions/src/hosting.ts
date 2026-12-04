import { logger } from "firebase-functions/v2";
import { HttpsError, onCall, type CallableRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { auth, db, isPlatformAdmin, requirePlatformAdmin, str } from "./admin";
import { addDays, todayRiyadh, type ISODate } from "./core/dates";
import {
  DEFAULT_PRICING,
  cancelOutcome,
  checkoutCleaningId,
  coverage,
  cycleFor,
  nextCycle,
  oneTimePrice,
  type Cleaning,
  type Host,
  type HostOrder,
  type HostUnit,
  type HostingPricing,
  type Operator,
  type OpStaff,
  type OrderItem,
  type Plan,
  usesQuota,
} from "./core/hosting";
import { isBlock, parseICal } from "./core/ical";
import { normalizePhone } from "./core/messages";
import { email as emailOf, password as passwordOf } from "./company";
import { sendTemplate } from "./whatsapp";

/**
 * homeN Hosting backend. Hosts sign up themselves, add units with their calendar link, and pay
 * for monthly packages or single cleanings with Moyasar (homeN's own account). Cleaners of the
 * unit's operator see the cleanings, upload before/after photos and mark them done.
 */

const LOOKAHEAD_DAYS = 60;
/** Calendars must be https; the local emulator also accepts a plain-http test server. */
const CALENDAR_URL = process.env.FUNCTIONS_EMULATOR === "true" ? /^https?:\/\//i : /^https:\/\//i;
export const PLATFORM_OPERATOR = "homen";

const hostRef = (uid: string) => db.collection("hosts").doc(uid);
const unitsOf = (uid: string) => hostRef(uid).collection("units");
const cleaningsOf = (uid: string) => hostRef(uid).collection("cleanings");
const ordersOf = (uid: string) => hostRef(uid).collection("orders");
export const paymentsKeysRef = () => db.collection("platform").doc("payments");

async function pricing(): Promise<HostingPricing> {
  return { ...DEFAULT_PRICING, ...((await db.collection("platform").doc("hosting").get()).data() || {}) } as HostingPricing;
}

/** homeN's own cleaning team exists from the start. */
async function ensurePlatformOperator() {
  const ref = db.collection("operators").doc(PLATFORM_OPERATOR);
  if (!(await ref.get()).exists) {
    await ref.set({ name: "فريق homeN", cities: [], platform: true, active: true, createdAt: Date.now() } satisfies Operator);
  }
}

/** A partner operator serving the unit's city, else homeN's team. */
export async function operatorFor(city: string): Promise<string> {
  await ensurePlatformOperator();
  const partners = await db.collection("operators").where("active", "==", true).where("cities", "array-contains", city).limit(1).get();
  return partners.empty ? PLATFORM_OPERATOR : partners.docs[0].id;
}

async function requireHost(req: CallableRequest): Promise<{ uid: string; host: Host }> {
  if (!req.auth) throw new HttpsError("unauthenticated", "سجّل الدخول أولاً");
  const snap = await hostRef(req.auth.uid).get();
  if (!snap.exists) throw new HttpsError("permission-denied", "هذا الحساب ليس حساب استضافة");
  return { uid: req.auth.uid, host: snap.data() as Host };
}

async function requireStaff(req: CallableRequest): Promise<OpStaff & { uid: string }> {
  if (!req.auth) throw new HttpsError("unauthenticated", "سجّل الدخول أولاً");
  const snap = await db.collection("opStaff").doc(req.auth.uid).get();
  if (!snap.exists) throw new HttpsError("permission-denied", "لفريق التشغيل فقط");
  return { ...(snap.data() as OpStaff), uid: req.auth.uid };
}

/* ───────────────────────── Hosts ───────────────────────── */

/** Called right after the host creates their sign-in on the hosting page. */
export const hostSignup = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "سجّل الدخول أولاً");
  const uid = req.auth.uid;
  const [company, staff, admin] = await Promise.all([
    db.collection("users").doc(uid).get(),
    db.collection("opStaff").doc(uid).get(),
    isPlatformAdmin(uid),
  ]);
  if (company.exists || staff.exists || admin) throw new HttpsError("already-exists", "هذا البريد مستخدم في حساب آخر");
  const phone = normalizePhone(String(req.data?.phone || ""));
  if (!phone) throw new HttpsError("invalid-argument", "رقم الجوال غير صحيح");
  const host: Host = {
    name: str(req.data?.name, "name", 80),
    email: req.auth.token.email || "",
    phone,
    city: str(req.data?.city, "city", 40),
    createdAt: Date.now(),
  };
  await hostRef(uid).create(host).catch(() => {
    throw new HttpsError("already-exists", "الحساب موجود");
  });
  return { ok: true };
});

/** Adds or edits a unit. Package cycles and the operator are managed by the server. */
export const hostSaveUnit = onCall(async (req) => {
  const { uid } = await requireHost(req);
  const d = (req.data || {}) as Record<string, unknown>;
  const opt = (k: string, max: number) => (typeof d[k] === "string" && (d[k] as string).trim() ? (d[k] as string).trim().slice(0, max) : "");
  const calendarUrl = opt("calendarUrl", 2000);
  if (calendarUrl && !CALENDAR_URL.test(calendarUrl)) throw new HttpsError("invalid-argument", "رابط التقويم يجب أن يبدأ بـ https://");
  const mapUrl = opt("mapUrl", 500);
  if (mapUrl && !/^https:\/\//i.test(mapUrl)) throw new HttpsError("invalid-argument", "رابط الموقع يجب أن يبدأ بـ https://");
  const fields = {
    name: str(d.name, "name", 80),
    city: str(d.city, "city", 40),
    district: opt("district", 60),
    address: opt("address", 200),
    mapUrl,
    accessNotes: opt("accessNotes", 500),
    bedrooms: Math.max(1, Math.min(20, Math.round(Number(d.bedrooms) || 1))),
    calendarUrl,
    calendarSource: opt("calendarSource", 40),
  };
  let unitId = typeof d.unitId === "string" && d.unitId ? d.unitId : "";
  if (unitId) {
    const ref = unitsOf(uid).doc(unitId);
    const cur = (await ref.get()).data() as HostUnit | undefined;
    if (!cur) throw new HttpsError("not-found", "الوحدة غير موجودة");
    const operatorId = cur.city !== fields.city ? await operatorFor(fields.city) : cur.operatorId;
    await ref.update({ ...fields, operatorId });
  } else {
    const count = (await unitsOf(uid).count().get()).data().count;
    if (count >= 200) throw new HttpsError("resource-exhausted", "الحد الأعلى 200 وحدة");
    const ref = unitsOf(uid).doc();
    unitId = ref.id;
    const unit: HostUnit = { ...fields, operatorId: await operatorFor(fields.city), cycles: [], createdAt: Date.now() };
    await ref.set(unit);
  }
  let sync = null;
  if (calendarUrl) sync = await syncHostUnit(uid, unitId).catch((e) => ({ error: String((e as Error).message || e) }));
  return { unitId, sync };
});

export const hostDeleteUnit = onCall(async (req) => {
  const { uid } = await requireHost(req);
  const unitId = str(req.data?.unitId, "unitId", 64);
  const pending = await cleaningsOf(uid).where("unitId", "==", unitId).where("date", ">=", todayRiyadh()).get();
  const batch = db.batch();
  pending.docs.forEach((c) => {
    const s = (c.data() as Cleaning).status;
    if (s === "scheduled" || s === "awaiting_payment") batch.update(c.ref, { status: "cancelled" });
  });
  batch.delete(unitsOf(uid).doc(unitId));
  await batch.commit();
  return { ok: true };
});

/* ───────────────────────── Calendar sync ───────────────────────── */

async function fetchCalendar(url: string): Promise<string> {
  if (!CALENDAR_URL.test(url)) throw new Error("رابط التقويم يجب أن يبدأ بـ https://");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: "text/calendar" } });
    if (!res.ok) throw new Error(`تعذّر قراءة التقويم (HTTP ${res.status})`);
    const text = await res.text();
    if (text.length > 5_000_000) throw new Error("ملف التقويم كبير جداً");
    if (!text.includes("BEGIN:VCALENDAR")) throw new Error("الرابط ليس تقويماً بصيغة iCal");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

/** Package cleanings already counted in each cycle of the unit. */
function usage(cleanings: Cleaning[], unit: HostUnit) {
  return (date: ISODate) => {
    const c = cycleFor(unit, date);
    if (!c) return 0;
    return cleanings.filter((x) => usesQuota(x) && x.date >= c.start && x.date <= c.end).length;
  };
}

/**
 * Reads the unit's calendar and keeps one cleaning per guest check-out in the next 60 days.
 * Bookings that disappear cancel their cleaning (and give the package cleaning back) unless it started.
 */
export async function syncHostUnit(uid: string, unitId: string): Promise<{ created: number; cancelled: number; events: number }> {
  const unitRef = unitsOf(uid).doc(unitId);
  const [unitSnap, hostSnap] = await Promise.all([unitRef.get(), hostRef(uid).get()]);
  const unit = unitSnap.data() as HostUnit | undefined;
  const host = hostSnap.data() as Host | undefined;
  if (!unit || !host || !unit.calendarUrl) return { created: 0, cancelled: 0, events: 0 };
  const today = todayRiyadh();
  try {
    const events = parseICal(await fetchCalendar(unit.calendarUrl)).filter((e) => !isBlock(e) && e.end >= today && e.end <= addDays(today, LOOKAHEAD_DAYS));
    const wanted = new Map(events.map((e) => [checkoutCleaningId(unitId, e.uid, e.end), e]));
    const existingSnap = await cleaningsOf(uid).where("unitId", "==", unitId).where("date", ">=", addDays(today, -40)).get();
    const all = existingSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Cleaning) }));
    let cancelled = 0;
    let freed = false;
    for (const c of all) {
      if (c.origin !== "checkout" || c.date < today || wanted.has(c.id)) continue;
      if (c.status === "scheduled" || c.status === "awaiting_payment") {
        // Same rule as a cancel by the host: free (quota back or refund) until 24h before.
        const r = await cancelCleaning(uid, c.id, "calendar", { recover: false }).catch((e) => {
          logger.warn("Calendar cancel failed", { uid, id: c.id, error: String(e) });
          return null;
        });
        if (!r) continue;
        c.status = "cancelled";
        c.lateCancel = !r.free;
        freed ||= r.effect === "quota_back";
        cancelled++;
      }
    }
    const batch = db.batch();
    const have = new Set(all.map((c) => c.id));
    const price = await pricing();
    let created = 0;
    for (const [id, ev] of [...wanted].sort((a, b) => a[1].end.localeCompare(b[1].end))) {
      if (have.has(id)) continue;
      const cov = coverage(unit, ev.end, usage(all, unit)(ev.end), price);
      const cleaning: Cleaning = {
        hostId: uid,
        hostName: host.name,
        hostPhone: host.phone,
        unitId,
        unitName: unit.name,
        city: unit.city,
        address: unit.address || "",
        mapUrl: unit.mapUrl || "",
        accessNotes: unit.accessNotes || "",
        date: ev.end,
        origin: "checkout",
        eventUid: ev.uid,
        status: cov.billing === "package" ? "scheduled" : "awaiting_payment",
        billing: cov.billing,
        price: cov.price,
        operatorId: unit.operatorId,
        before: [],
        after: [],
        createdAt: Date.now(),
      };
      batch.set(cleaningsOf(uid).doc(id), cleaning);
      all.push({ id, ...cleaning });
      created++;
    }
    batch.update(unitRef, { lastSyncAt: Date.now(), lastError: null });
    await batch.commit();
    if (freed) await recover(uid, unitId);
    return { created, cancelled, events: events.length };
  } catch (e) {
    await unitRef.update({ lastSyncAt: Date.now(), lastError: String((e as Error).message || e) });
    throw e;
  }
}

export const syncHostCalendarsHourly = onSchedule({ schedule: "every 60 minutes", timeZone: "Asia/Riyadh" }, async () => {
  const units = await db.collectionGroup("units").where("calendarUrl", ">", "").get();
  for (const u of units.docs) {
    const hostId = u.ref.parent.parent!.id;
    if (u.ref.parent.parent!.parent.id !== "hosts") continue;
    await syncHostUnit(hostId, u.id).catch((e) => logger.warn("Host calendar sync failed", { hostId, unitId: u.id, error: String(e) }));
  }
});

export const hostSyncNow = onCall(async (req) => {
  const { uid } = await requireHost(req);
  try {
    return await syncHostUnit(uid, str(req.data?.unitId, "unitId", 64));
  } catch (e) {
    throw new HttpsError("failed-precondition", String((e as Error).message || e));
  }
});

/* ───────────────────────── Payment ───────────────────────── */

export interface PlatformKeys {
  moyasarPublishableKey?: string;
  moyasarSecretKey?: string;
}

/** Builds an order from what the host chose. Every amount is computed here, never in the browser. */
export const hostCheckout = onCall(async (req) => {
  const { uid } = await requireHost(req);
  const keys = ((await paymentsKeysRef().get()).data() || {}) as PlatformKeys;
  if (!keys.moyasarPublishableKey) throw new HttpsError("failed-precondition", "الدفع الإلكتروني غير مفعّل بعد");
  const raw = Array.isArray(req.data?.items) ? (req.data.items as Record<string, unknown>[]).slice(0, 50) : [];
  if (!raw.length) throw new HttpsError("invalid-argument", "لا يوجد ما يُدفع");
  const price = await pricing();
  const today = todayRiyadh();
  const items: OrderItem[] = [];
  for (const it of raw) {
    if (it.kind === "subscription") {
      const unitId = str(it.unitId, "unitId", 64);
      const planId = str(it.planId, "planId", 64);
      const [u, p] = await Promise.all([unitsOf(uid).doc(unitId).get(), db.collection("plans").doc(planId).get()]);
      const plan = p.data() as Plan | undefined;
      if (!u.exists || !plan?.active) throw new HttpsError("not-found", "الوحدة أو الباقة غير متاحة");
      items.push({ kind: "subscription", unitId, planId, amount: plan.price, label: `${plan.name} — ${(u.data() as HostUnit).name} (شهر)` });
    } else if (it.kind === "cleaning") {
      const cleaningId = str(it.cleaningId, "cleaningId", 120);
      const c = (await cleaningsOf(uid).doc(cleaningId).get()).data() as Cleaning | undefined;
      if (!c || c.status !== "awaiting_payment") throw new HttpsError("failed-precondition", "هذا التنظيف لا يحتاج دفعاً");
      items.push({ kind: "cleaning", cleaningId, amount: c.price, label: `تنظيف ${c.unitName} — ${c.date}` });
    } else if (it.kind === "one_time") {
      const unitId = str(it.unitId, "unitId", 64);
      const date = str(it.date, "date", 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < addDays(today, 1) || date > addDays(today, 60)) throw new HttpsError("invalid-argument", "اختر تاريخاً من الغد وخلال شهرين");
      const u = (await unitsOf(uid).doc(unitId).get()).data() as HostUnit | undefined;
      if (!u) throw new HttpsError("not-found", "الوحدة غير موجودة");
      items.push({ kind: "one_time", unitId, date, amount: oneTimePrice(price, u.bedrooms), label: `تنظيف لمرة واحدة — ${u.name} — ${date}` });
    }
  }
  if (!items.length) throw new HttpsError("invalid-argument", "لا يوجد ما يُدفع");
  const amount = items.reduce((a, i) => a + i.amount, 0);
  if (amount < 100) throw new HttpsError("invalid-argument", "المبلغ أقل من الحد الأدنى");
  const order: HostOrder = { items, amount, status: "awaiting_payment", createdAt: Date.now() };
  const ref = await ordersOf(uid).add(order);
  return { orderId: ref.id, amount, description: `homeN — ${items.length} بند`, publishableKey: keys.moyasarPublishableKey };
});

/** Re-checks unpaid check-out cleanings of a unit after a package is bought, and covers what fits. */
async function recover(uid: string, unitId: string) {
  const [unitSnap, cl] = await Promise.all([unitsOf(uid).doc(unitId).get(), cleaningsOf(uid).where("unitId", "==", unitId).where("date", ">=", addDays(todayRiyadh(), -40)).get()]);
  const unit = unitSnap.data() as HostUnit;
  const all = cl.docs.map((d) => ({ id: d.id, ...(d.data() as Cleaning) }));
  const batch = db.batch();
  for (const c of all.filter((x) => x.status === "awaiting_payment").sort((a, b) => a.date.localeCompare(b.date))) {
    const cycle = cycleFor(unit, c.date);
    if (!cycle) continue;
    if (usage(all, unit)(c.date) < cycle.quota) {
      batch.update(cleaningsOf(uid).doc(c.id), { billing: "package", price: 0, status: "scheduled" });
      c.billing = "package";
      c.status = "scheduled";
    } else if (c.price !== cycle.extraPrice) {
      // Beyond the quota: the package's extra-cleaning price applies.
      batch.update(cleaningsOf(uid).doc(c.id), { price: cycle.extraPrice });
    }
  }
  await batch.commit();
}

/** Moyasar sends the host back here; the payment is verified with homeN's secret key before anything changes. */
export const hostConfirmPayment = onCall(async (req) => {
  const { uid, host } = await requireHost(req);
  const orderId = str(req.data?.orderId, "orderId", 100);
  const paymentId = str(req.data?.paymentId, "paymentId", 100);
  const keys = ((await paymentsKeysRef().get()).data() || {}) as PlatformKeys;
  if (!keys.moyasarSecretKey) throw new HttpsError("failed-precondition", "الدفع غير مفعّل");
  const base = process.env.MOYASAR_API_BASE || "https://api.moyasar.com";
  const res = await fetch(`${base}/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: "Basic " + Buffer.from(`${keys.moyasarSecretKey}:`).toString("base64") },
  });
  if (!res.ok) throw new HttpsError("not-found", "لم نجد عملية الدفع");
  const p = (await res.json()) as { id: string; status: string; amount: number; currency: string; metadata?: Record<string, string> };
  const orderRef = ordersOf(uid).doc(orderId);
  const today = todayRiyadh();

  const outcome = await db.runTransaction(async (tx) => {
    const order = (await tx.get(orderRef)).data() as HostOrder | undefined;
    if (!order) throw new HttpsError("not-found", "الطلب غير موجود");
    if (order.status === "paid") return { status: "paid", already: true, order };
    const ok = p.status === "paid" && p.amount === order.amount && p.currency === "SAR" && p.metadata?.order_id === orderId;
    if (!ok) {
      tx.update(orderRef, { status: "failed", paymentId: p.id });
      return { status: "failed", already: false, order };
    }
    const used = await tx.get(db.collectionGroup("orders").where("paymentId", "==", p.id).limit(1));
    if (!used.empty && used.docs[0].ref.path !== orderRef.path) throw new HttpsError("already-exists", "عملية الدفع مستخدمة");

    // Reads first (transaction rule), then writes.
    const units = new Map<string, HostUnit>();
    for (const it of order.items) {
      if (it.kind !== "cleaning" && !units.has(it.unitId)) units.set(it.unitId, (await tx.get(unitsOf(uid).doc(it.unitId))).data() as HostUnit);
    }
    const plans = new Map<string, Plan>();
    for (const it of order.items) if (it.kind === "subscription" && !plans.has(it.planId)) plans.set(it.planId, (await tx.get(db.collection("plans").doc(it.planId))).data() as Plan);

    for (const it of order.items) {
      if (it.kind === "subscription") {
        const unit = units.get(it.unitId)!;
        const cycle = nextCycle(unit, { ...plans.get(it.planId)!, id: it.planId }, today);
        unit.cycles = [...(unit.cycles || []), cycle].slice(-12);
        tx.update(unitsOf(uid).doc(it.unitId), { cycles: unit.cycles });
      } else if (it.kind === "cleaning") {
        tx.update(cleaningsOf(uid).doc(it.cleaningId), { status: "scheduled", billing: "paid", orderId, paymentId: p.id });
      } else {
        const unit = units.get(it.unitId)!;
        const cleaning: Cleaning = {
          hostId: uid,
          hostName: host.name,
          hostPhone: host.phone,
          unitId: it.unitId,
          unitName: unit.name,
          city: unit.city,
          address: unit.address || "",
          mapUrl: unit.mapUrl || "",
          accessNotes: unit.accessNotes || "",
          date: it.date,
          origin: "one_time",
          status: "scheduled",
          billing: "paid",
          price: it.amount,
          operatorId: unit.operatorId,
          before: [],
          after: [],
          createdAt: Date.now(),
          orderId,
          paymentId: p.id,
        };
        tx.set(cleaningsOf(uid).doc(`${it.unitId}_once_${orderId}_${it.date}`), cleaning);
      }
    }
    tx.update(orderRef, { status: "paid", paymentId: p.id, paidAt: Date.now() });
    return { status: "paid", already: false, order };
  });

  if (outcome.status === "paid" && !outcome.already) {
    for (const it of outcome.order.items) if (it.kind === "subscription") await recover(uid, it.unitId);
  }
  return { status: outcome.status, amount: outcome.order.amount, items: outcome.order.items.map((i) => i.label) };
});

/* ───────────────────────── Cancelling ───────────────────────── */

/** The Moyasar payment that paid for a cleaning: stored on it since this change, found in the orders for older ones. */
async function paymentOf(uid: string, id: string, c: Cleaning): Promise<string | null> {
  if (c.paymentId) return c.paymentId;
  const orders = await ordersOf(uid).where("status", "==", "paid").get();
  for (const o of orders.docs) {
    const order = o.data() as HostOrder;
    const hit = order.items.some((it) => (it.kind === "cleaning" && it.cleaningId === id) || (it.kind === "one_time" && id === `${it.unitId}_once_${o.id}_${it.date}`));
    if (hit && order.paymentId) return order.paymentId;
  }
  return null;
}

/** Reads a payment from Moyasar with homeN's secret key. */
export async function fetchMoyasarPayment(paymentId: string): Promise<{ id: string; status: string; amount: number; currency: string; metadata?: Record<string, string> }> {
  const keys = ((await paymentsKeysRef().get()).data() || {}) as PlatformKeys;
  if (!keys.moyasarSecretKey) throw new HttpsError("failed-precondition", "الدفع غير مفعّل");
  const base = process.env.MOYASAR_API_BASE || "https://api.moyasar.com";
  const res = await fetch(`${base}/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: "Basic " + Buffer.from(`${keys.moyasarSecretKey}:`).toString("base64") },
  });
  if (!res.ok) throw new HttpsError("not-found", "لم نجد عملية الدفع");
  return (await res.json()) as { id: string; status: string; amount: number; currency: string; metadata?: Record<string, string> };
}

export async function refundPayment(paymentId: string, amount: number): Promise<void> {
  const keys = ((await paymentsKeysRef().get()).data() || {}) as PlatformKeys;
  if (!keys.moyasarSecretKey) throw new Error("مفتاح ميسّر غير مضبوط");
  const base = process.env.MOYASAR_API_BASE || "https://api.moyasar.com";
  const res = await fetch(`${base}/v1/payments/${encodeURIComponent(paymentId)}/refund`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(`${keys.moyasarSecretKey}:`).toString("base64"), "Content-Type": "application/json" },
    body: JSON.stringify({ amount }),
  });
  if (!res.ok) throw new Error(`ميسّر رفض الاسترجاع (${res.status}): ${(await res.text()).slice(0, 200)}`);
}

/**
 * Cancels a cleaning under the terms (§4): until 24h before it is free — the package cleaning is
 * given back, or the paid amount is refunded to the card through Moyasar; later it still counts.
 */
export async function cancelCleaning(uid: string, id: string, by: "host" | "calendar", opts: { recover?: boolean } = {}) {
  const ref = cleaningsOf(uid).doc(id);
  const result = await db.runTransaction(async (tx) => {
    const c = (await tx.get(ref)).data() as Cleaning | undefined;
    if (!c) throw new HttpsError("not-found", "التنظيف غير موجود");
    const out = cancelOutcome(c, Date.now());
    if (!out.allowed) throw new HttpsError("failed-precondition", out.reason);
    const patch: Partial<Cleaning> = { status: "cancelled", cancelledAt: Date.now(), cancelledBy: by, lateCancel: !out.free };
    if (by === "calendar") patch.staffNotes = "أُلغي الحجز أو تغيّر موعد الخروج";
    if (out.effect === "refund" && out.refund > 0) patch.refund = { amount: out.refund, status: "pending", at: Date.now() };
    tx.update(ref, patch);
    return { out, c };
  });
  const { out, c } = result;
  if (out.effect === "refund" && out.refund > 0) {
    // Outside the transaction: a refund can't be rolled back, and a failure leaves it "failed" for the admin to follow up.
    try {
      const paymentId = await paymentOf(uid, id, c);
      if (!paymentId) throw new Error("لم نجد عملية الدفع");
      await refundPayment(paymentId, out.refund);
      await ref.update({ refund: { amount: out.refund, status: "refunded", paymentId, at: Date.now() } });
    } catch (e) {
      logger.error("Cleaning refund failed", { uid, id, error: String(e) });
      await ref.update({ refund: { amount: out.refund, status: "failed", at: Date.now(), error: String((e as Error).message || e).slice(0, 300) } });
    }
  }
  if (out.effect === "quota_back" && opts.recover !== false) await recover(uid, c.unitId);
  return { free: out.free, effect: out.effect, refund: out.refund };
}

export const adminRetryRefund = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const uid = str(req.data?.hostId, "hostId", 128);
  const id = str(req.data?.cleaningId, "cleaningId", 120);
  const ref = cleaningsOf(uid).doc(id);
  const c = (await ref.get()).data() as Cleaning | undefined;
  if (!c?.refund || c.refund.status !== "failed") throw new HttpsError("failed-precondition", "لا يوجد استرجاع متعثر");
  const paymentId = await paymentOf(uid, id, c);
  if (!paymentId) throw new HttpsError("not-found", "لم نجد عملية الدفع");
  try {
    await refundPayment(paymentId, c.refund.amount);
  } catch (e) {
    await ref.update({ "refund.error": String((e as Error).message || e).slice(0, 300), "refund.at": Date.now() });
    throw new HttpsError("unavailable", String((e as Error).message || e));
  }
  await ref.update({ refund: { amount: c.refund.amount, status: "refunded", paymentId, at: Date.now() } });
  return { ok: true };
});

export const hostCancelCleaning = onCall(async (req) => {
  const { uid } = await requireHost(req);
  return cancelCleaning(uid, str(req.data?.cleaningId, "cleaningId", 120), "host");
});

/* ───────────────────────── Operations (cleaners) ───────────────────────── */

/**
 * A job of the caller's operator: a host's cleaning ({hostId}) or a property company's contract
 * visit / maintenance request ({companyId}). Photos live under a matching Storage prefix.
 */
export async function staffCleaning(req: CallableRequest) {
  const me = await requireStaff(req);
  const cleaningId = str(req.data?.cleaningId, "cleaningId", 160);
  const companyId = typeof req.data?.companyId === "string" && req.data.companyId ? str(req.data.companyId, "companyId", 128) : "";
  const hostId = companyId ? "" : str(req.data?.hostId, "hostId", 128);
  const ref = companyId ? db.collection("companies").doc(companyId).collection("cleanings").doc(cleaningId) : cleaningsOf(hostId).doc(cleaningId);
  const c = (await ref.get()).data() as Cleaning | undefined;
  if (!c || c.operatorId !== me.operatorId) throw new HttpsError("not-found", "المهمة غير موجودة");
  const photoPrefix = companyId ? `jobs/${companyId}/${cleaningId}` : `cleanings/${hostId}/${cleaningId}`;
  return { me, ref, c, hostId, companyId, cleaningId, photoPrefix };
}

export const opStartCleaning = onCall(async (req) => {
  const { me, ref, c } = await staffCleaning(req);
  if (c.status !== "scheduled") throw new HttpsError("failed-precondition", c.status === "awaiting_payment" ? "لم يُدفع هذا التنظيف بعد" : "لا يمكن بدء هذه المهمة");
  await ref.update({ status: "in_progress", startedAt: Date.now(), assigneeUid: me.uid, assigneeName: me.name });
  return { ok: true };
});

/** Records photos the cleaner uploaded to Storage (cleanings/{hostId}/{cleaningId}/{phase}/…). */
export const opAddPhotos = onCall(async (req) => {
  const { ref, c, photoPrefix } = await staffCleaning(req);
  const phase = req.data?.phase === "after" ? "after" : "before";
  const paths = (Array.isArray(req.data?.paths) ? req.data.paths : []).filter(
    (p: unknown): p is string => typeof p === "string" && p.startsWith(`${photoPrefix}/${phase}/`) && p.length < 300,
  );
  if (!paths.length) throw new HttpsError("invalid-argument", "لا توجد صور");
  if (c.status === "done" || c.status === "cancelled") throw new HttpsError("failed-precondition", "المهمة مغلقة");
  const list = [...(c[phase] || []), ...paths].slice(0, 30);
  await ref.update({ [phase]: list });
  return { count: list.length };
});

export const opCompleteCleaning = onCall(async (req) => {
  const { ref, c, hostId, companyId } = await staffCleaning(req);
  if (c.status !== "in_progress") throw new HttpsError("failed-precondition", "ابدأ المهمة أولاً");
  if (!c.before.length || !c.after.length) throw new HttpsError("failed-precondition", "أرفق صورة واحدة على الأقل قبل وبعد");
  if (c.parts?.status === "proposed") throw new HttpsError("failed-precondition", "بانتظار موافقة الشركة على قطع الغيار");
  const notes = typeof req.data?.notes === "string" ? req.data.notes.slice(0, 500) : "";
  await ref.update({ status: "done", doneAt: Date.now(), staffNotes: notes });
  if (companyId) return { ok: true }; // the company sees the photos in its contract page
  // Tell the host; the photos are already on their unit page.
  await sendTemplate({
    companyId: "",
    log: hostRef(hostId).collection("messages"),
    to: c.hostPhone,
    kind: "cleaning_done",
    params: [c.unitName, c.date, String(c.after.length + c.before.length)],
  }).catch((e) => logger.warn("cleaning_done message failed", { error: String(e) }));
  return { ok: true };
});

/* ───────────────────────── System admin ───────────────────────── */

export const adminSaveHostingPayments = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const pub = str(req.data?.publishableKey, "publishableKey", 200);
  const sec = str(req.data?.secretKey, "secretKey", 200);
  if (!/^pk_(test|live)_/.test(pub) || !/^sk_(test|live)_/.test(sec)) throw new HttpsError("invalid-argument", "مفاتيح ميسّر غير صحيحة");
  if (pub.startsWith("pk_test_") !== sec.startsWith("sk_test_")) throw new HttpsError("invalid-argument", "المفتاحان من بيئتين مختلفتين");
  await paymentsKeysRef().set({ moyasarPublishableKey: pub, moyasarSecretKey: sec, updatedAt: Date.now() });
  await db.collection("platform").doc("paymentsStatus").set({ enabled: true, mode: pub.startsWith("pk_test_") ? "test" : "live", updatedAt: Date.now() });
  return { ok: true };
});

export const adminSaveOperator = onCall(async (req) => {
  await requirePlatformAdmin(req);
  await ensurePlatformOperator();
  const d = (req.data || {}) as Record<string, unknown>;
  const cities = (Array.isArray(d.cities) ? d.cities : []).filter((c): c is string => typeof c === "string" && !!c.trim()).map((c) => c.trim().slice(0, 40)).slice(0, 30);
  const fields = { name: str(d.name, "name", 80), cities, phone: typeof d.phone === "string" ? d.phone.slice(0, 20) : "", active: d.active !== false };
  if (typeof d.operatorId === "string" && d.operatorId) {
    if (d.operatorId === PLATFORM_OPERATOR) fields.cities = [];
    await db.collection("operators").doc(d.operatorId).update(fields);
    return { operatorId: d.operatorId };
  }
  const ref = await db.collection("operators").add({ ...fields, createdAt: Date.now() });
  return { operatorId: ref.id };
});

/** Creates a cleaner / supervisor account for an operator (email + password). */
export const adminAddOpStaff = onCall(async (req) => {
  await requirePlatformAdmin(req);
  await ensurePlatformOperator();
  const d = (req.data || {}) as Record<string, unknown>;
  const operatorId = str(d.operatorId, "operatorId", 64);
  if (!(await db.collection("operators").doc(operatorId).get()).exists) throw new HttpsError("not-found", "شركة التشغيل غير موجودة");
  const mail = emailOf(d.email);
  const name = str(d.name, "name", 80);
  if (await auth.getUserByEmail(mail).catch(() => null)) throw new HttpsError("already-exists", "هذا البريد مستخدم");
  const user = await auth.createUser({ email: mail, password: passwordOf(d.password), displayName: name });
  const staff: OpStaff = { operatorId, name, email: mail, phone: typeof d.phone === "string" ? d.phone.slice(0, 20) : "", role: d.role === "supervisor" ? "supervisor" : "cleaner" };
  await db.collection("opStaff").doc(user.uid).set(staff);
  return { uid: user.uid };
});

export const adminRemoveOpStaff = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const uid = str(req.data?.uid, "uid", 128);
  await db.collection("opStaff").doc(uid).delete();
  await auth.updateUser(uid, { disabled: true }).catch(() => undefined);
  return { ok: true };
});

/** Hosting at a glance for the system admin: hosts, units, packages, cleanings and revenue. */
export const adminHostingStats = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const today = todayRiyadh();
  const since = addDays(today, -30);
  const monthStart = Date.parse(`${today.slice(0, 7)}-01T00:00:00+03:00`);
  const [hostsSnap, cleanSnap, opsSnap] = await Promise.all([
    db.collection("hosts").orderBy("createdAt", "desc").limit(500).get(),
    db.collectionGroup("cleanings").where("date", ">=", since).get(),
    db.collection("operators").get(),
  ]);
  const cleanings = cleanSnap.docs.map((d) => d.data() as Cleaning).filter((c) => c.date <= addDays(today, 30));
  // Refunds Moyasar refused: the admin retries them or refunds by hand.
  const refundsFailed = cleanSnap.docs
    .filter((d) => (d.data() as Cleaning).refund?.status === "failed")
    .map((d) => {
      const c = d.data() as Cleaning;
      return { hostId: c.hostId, id: d.id, hostName: c.hostName, unitName: c.unitName, date: c.date, amount: c.refund!.amount, error: c.refund!.error || "" };
    });
  // Done in the last 30 days, by when it was finished (a cleaning can be done ahead of its date).
  const doneRecently = (c: Cleaning) => c.status === "done" && (c.doneAt || 0) >= Date.now() - 30 * 86_400_000;
  const rows = await Promise.all(
    hostsSnap.docs.map(async (h) => {
      const host = h.data() as Host;
      const [units, orders] = await Promise.all([unitsOf(h.id).get(), ordersOf(h.id).where("paidAt", ">=", monthStart).get()]);
      const list = units.docs.map((u) => u.data() as HostUnit);
      return {
        id: h.id,
        name: host.name,
        email: host.email,
        phone: host.phone,
        city: host.city,
        createdAt: host.createdAt,
        units: list.length,
        covered: list.filter((u) => cycleFor(u, today)).length,
        linked: list.filter((u) => u.calendarUrl).length,
        revenueMonth: orders.docs.reduce((a, o) => a + ((o.data() as HostOrder).status === "paid" ? (o.data() as HostOrder).amount : 0), 0),
        done30: cleanings.filter((c) => c.hostId === h.id && doneRecently(c)).length,
      };
    }),
  );
  const operators = opsSnap.docs.map((o) => ({
    id: o.id,
    name: (o.data() as Operator).name,
    done30: cleanings.filter((c) => c.operatorId === o.id && doneRecently(c)).length,
    open: cleanings.filter((c) => c.operatorId === o.id && (c.status === "scheduled" || c.status === "in_progress")).length,
  }));
  return {
    rows,
    operators,
    refundsFailed,
    cleanings: {
      done30: cleanings.filter(doneRecently).length,
      upcoming: cleanings.filter((c) => c.date >= today && (c.status === "scheduled" || c.status === "in_progress")).length,
      late: cleanings.filter((c) => c.date < today && (c.status === "scheduled" || c.status === "in_progress")).length,
      awaitingPayment: cleanings.filter((c) => c.status === "awaiting_payment").length,
    },
    generatedAt: Date.now(),
  };
});
