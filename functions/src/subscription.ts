import { logger } from "firebase-functions/v2";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { auth, col, companyRef, db, FieldValue, getCompany, requireMember, requirePlatformAdmin, str } from "./admin";
import { addDays, todayRiyadh, type ISODate } from "./core/dates";
import {
  DEFAULT_SUB_PRICING,
  GRACE_DAYS,
  REFUND_DAYS,
  lockAtFor,
  planFits,
  purchaseFor,
  reminderKey,
  subReminderDue,
  trialFor,
  type BillingPeriod,
  type CompanyPlan,
  type CompanySubscription,
  type SubPricing,
} from "./core/subscription";
import type { Company } from "./core/types";
import { fetchMoyasarPayment, paymentsKeysRef, refundPayment, type PlatformKeys } from "./hosting";
import { sendTemplate } from "./whatsapp";

/**
 * homeN's own subscription for property companies. Plans (companyPlans) and the yearly discount
 * (platform/pricing) are set by the system admin; the company admin pays through homeN's Moyasar
 * account. When the period and its 7-day grace end, Firestore rules and the callables refuse
 * new records (subscription.lockAt) until the company renews.
 */

const orders = (cid: string) => col(cid, "subOrders");
const DATE = /^\d{4}-\d{2}-\d{2}$/;

interface SubOrder {
  planId: string;
  planName: string;
  maxUnits: number | null;
  period: BillingPeriod;
  start: ISODate;
  end: ISODate;
  price: number;
  credit: number;
  amount: number;
  value: number;
  when: "now" | "after";
  status: "awaiting_payment" | "paid" | "failed" | "refunding" | "refunded";
  /** Reported by the payment form before the redirect; verified by the daily check. */
  pendingPaymentId?: string;
  /** Paid after a newer order had already set the subscription. */
  needsReview?: boolean;
  refundedAt?: number;
  paymentId?: string;
  paidAt?: number;
  createdBy: string;
  createdAt: number;
}

export async function subPricing(): Promise<SubPricing> {
  return { ...DEFAULT_SUB_PRICING, ...((await db.collection("platform").doc("pricing").get()).data() || {}) } as SubPricing;
}

async function unitCount(cid: string): Promise<number> {
  return (await col(cid, "units").count().get()).data().count;
}

async function planOf(id: string | null | undefined): Promise<CompanyPlan | null> {
  if (!id) return null;
  return ((await db.collection("companyPlans").doc(id).get()).data() as CompanyPlan | undefined) || null;
}

const PERIOD_LABEL: Record<BillingPeriod, string> = { monthly: "شهري", yearly: "سنوي" };

/** The company admin picks a plan and a period; every amount is computed here. */
export const companySubCheckout = onCall(async (req) => {
  const me = await requireMember(req, ["admin"], { readOnlyOk: true });
  const cid = me.companyId;
  const keys = ((await paymentsKeysRef().get()).data() || {}) as PlatformKeys;
  if (!keys.moyasarPublishableKey) throw new HttpsError("failed-precondition", "الدفع الإلكتروني غير مفعّل بعد؛ تواصل مع homeN");
  const planId = str(req.data?.planId, "planId", 64);
  const period = req.data?.period === "yearly" ? "yearly" : "monthly";
  const plan = await planOf(planId);
  if (!plan?.active) throw new HttpsError("not-found", "الباقة غير متاحة");
  const units = await unitCount(cid);
  if (!planFits(plan, units)) throw new HttpsError("failed-precondition", `لديك ${units} وحدة، وهذه الباقة حتى ${plan.maxUnits} وحدة؛ اختر باقة أكبر`);
  const company = await getCompany(cid);
  const current = company.subscription;
  const p = purchaseFor(current, plan, await planOf(current?.planId), period, todayRiyadh(), await subPricing());
  if (typeof p === "string") throw new HttpsError("failed-precondition", p);
  if (p.amount < 100) throw new HttpsError("invalid-argument", "المبلغ أقل من الحد الأدنى");
  const order: SubOrder = {
    planId, planName: plan.name, maxUnits: plan.maxUnits ?? null, period, ...p,
    status: "awaiting_payment", createdBy: me.uid, createdAt: Date.now(),
  };
  const ref = await orders(cid).add(order);
  return {
    orderId: ref.id,
    amount: p.amount,
    description: `اشتراك homeN — ${plan.name} (${PERIOD_LABEL[period]})`,
    publishableKey: keys.moyasarPublishableKey,
  };
});

type ApplyResult = { status: "paid" | "failed" | "pending"; order: SubOrder; fresh: boolean };

/**
 * Checks a Moyasar payment against a subscription order and, when it is paid in full, activates
 * the subscription in the same transaction. Used when Moyasar sends the admin back, and by the
 * daily check for payments whose page was closed before the redirect.
 */
async function applySubPayment(cid: string, orderId: string, paymentId: string): Promise<ApplyResult> {
  const p = await fetchMoyasarPayment(paymentId);
  const orderRef = orders(cid).doc(orderId);
  const out = await db.runTransaction(async (tx): Promise<ApplyResult> => {
    const order = (await tx.get(orderRef)).data() as SubOrder | undefined;
    if (!order) throw new HttpsError("not-found", "الطلب غير موجود");
    if (order.status !== "awaiting_payment") return { status: order.status === "failed" ? "failed" : "paid", order, fresh: false };
    // 3-D Secure not finished yet: leave the order open for the daily check.
    if (p.status === "initiated") return { status: "pending", order, fresh: false };
    const ok = p.status === "paid" && p.amount === order.amount && p.currency === "SAR" && p.metadata?.order_id === orderId;
    if (!ok) {
      tx.update(orderRef, { status: "failed", paymentId: p.id });
      return { status: "failed", order, fresh: false };
    }
    const used = await tx.get(db.collectionGroup("subOrders").where("paymentId", "==", p.id).limit(1));
    if (!used.empty && used.docs[0].ref.path !== orderRef.path) throw new HttpsError("already-exists", "عملية الدفع مستخدمة");
    const company = (await tx.get(companyRef(cid))).data() as Company;
    const paidAt = Date.now();
    // A later order already set the subscription (e.g. this one is confirmed days afterwards):
    // keep the money recorded, but let the system admin decide instead of overwriting.
    const stale = (company.subscription?.orderAt || 0) > order.createdAt;
    if (!stale) {
      const sub: CompanySubscription = {
        period: order.period,
        planId: order.planId,
        planName: order.planName,
        maxUnits: order.maxUnits,
        start: order.start,
        end: order.end,
        lockAt: lockAtFor(order.end),
        amount: order.value,
        orderAt: order.createdAt,
      };
      tx.update(companyRef(cid), { subscription: sub });
    }
    tx.update(orderRef, { status: "paid", paymentId: p.id, paidAt, ...(stale ? { needsReview: true } : {}) });
    return { status: "paid", order: { ...order, status: "paid", paymentId: p.id, paidAt, needsReview: stale || undefined }, fresh: true };
  });
  if (out.fresh) {
    await notifyAdmins(cid, out.order).catch((e) => logger.warn("payment email failed", { cid, error: String(e) }));
    await emailReceipt(cid, orderId, out.order).catch((e) => logger.warn("receipt email failed", { cid, error: String(e) }));
  }
  return out;
}

/** Moyasar sends the admin back here; the payment is checked with homeN's secret key. */
export const companySubConfirm = onCall(async (req) => {
  const me = await requireMember(req, ["admin"], { readOnlyOk: true });
  const orderId = str(req.data?.orderId, "orderId", 100);
  const out = await applySubPayment(me.companyId, orderId, str(req.data?.paymentId, "paymentId", 100));
  if (out.status === "pending") throw new HttpsError("failed-precondition", "لم تكتمل مصادقة البطاقة بعد. إن خُصم المبلغ سيُفعَّل اشتراكك تلقائياً خلال يوم.");
  const o = out.order;
  return {
    status: out.status,
    amount: o.amount,
    items: [`${o.planName} — ${PERIOD_LABEL[o.period]}`, `حتى ${o.end}`, ...(o.credit ? [`خُصم ${(o.credit / 100).toLocaleString("en-US")} ريال رصيداً من الاشتراك السابق`] : [])],
  };
});

/**
 * The payment form reports the payment id as soon as Moyasar answers, before redirecting. It is
 * only kept on the order (nothing is activated); the daily check verifies it with Moyasar if the
 * admin never comes back to the confirm page.
 */
export const companySubAttach = onCall(async (req) => {
  const me = await requireMember(req, ["admin"], { readOnlyOk: true });
  const ref = orders(me.companyId).doc(str(req.data?.orderId, "orderId", 100));
  const paymentId = str(req.data?.paymentId, "paymentId", 100);
  await db.runTransaction(async (tx) => {
    const o = (await tx.get(ref)).data() as SubOrder | undefined;
    if (o?.status === "awaiting_payment" && !o.pendingPaymentId) tx.update(ref, { pendingPaymentId: paymentId });
  });
  return { ok: true };
});

/** Daily: orders left awaiting payment in the last 7 days whose payment id is known. */
export async function settlePendingSubPayments(): Promise<{ paid: number; failed: number; pending: number }> {
  const since = Date.now() - 7 * 86400000;
  const snap = await db.collectionGroup("subOrders").where("status", "==", "awaiting_payment").get();
  const r = { paid: 0, failed: 0, pending: 0 };
  for (const d of snap.docs) {
    const o = d.data() as SubOrder;
    if (!o.pendingPaymentId || o.createdAt < since) continue;
    const cid = d.ref.parent.parent!.id;
    try {
      const out = await applySubPayment(cid, d.id, o.pendingPaymentId);
      r[out.status]++;
    } catch (e) {
      logger.warn("pending subscription payment", { cid, orderId: d.id, error: String(e) });
    }
  }
  return r;
}

const money = (h: number) => `${(h / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })} ر.س`;

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** Keeps dates and ids left-to-right inside Arabic text. */
const ltr = (t: string) => `\u2066${t}\u2069`;

function mailHtml(title: string, rows: [string, string][], footer = ""): string {
  return (
    `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:14px;color:#0A1F1F">` +
    `<h2 style="color:#19B3AE;margin:0 0 12px">${esc(title)}</h2>` +
    `<table cellpadding="6" style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="color:#64748b">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join("")}</table>` +
    (footer ? `<p style="color:#64748b;font-size:12px;margin-top:16px">${footer}</p>` : "") +
    `</div>`
  );
}

const appUrl = () => process.env.APP_URL || `https://${process.env.GCLOUD_PROJECT || "homen1"}.web.app`;

/** The payment receipt (not a tax invoice) to the company's admins after each subscription payment. */
async function emailReceipt(cid: string, orderId: string, o: SubOrder): Promise<void> {
  const admins = await db.collection("users").where("companyId", "==", cid).where("role", "==", "admin").get();
  const to = (await Promise.all(admins.docs.map((u) => auth.getUser(u.id).then((x) => x.email).catch(() => undefined)))).filter((e): e is string => !!e);
  if (!to.length) return;
  const company = (await companyRef(cid).get()).data() as Company;
  const e = ((await db.collection("platform").doc("public").get()).data() || {}) as { legalName?: string; crNumber?: string; email?: string };
  const seller = `${e.legalName || "homeN"}${e.crNumber ? ` · سجل تجاري ${e.crNumber}` : ""}`;
  const rows: [string, string][] = [
    ["رقم الإيصال", orderId],
    ["تاريخ الدفع", ltr(todayRiyadh())],
    ["العميل", company.name],
    ["الباقة", `${o.planName} — ${PERIOD_LABEL[o.period]}`],
    ["فترة الاشتراك", `من ${ltr(o.start)} إلى ${ltr(o.end)}`],
    ["السعر", money(o.price)],
    ...(o.credit ? ([["رصيد من الاشتراك السابق", `− ${money(o.credit)}`]] as [string, string][]) : []),
    ["المبلغ المدفوع", money(o.amount)],
    ["طريقة الدفع", "إلكتروني عبر ميسّر"],
    ["رقم العملية", o.paymentId || "—"],
  ];
  const link = `${appUrl()}/subscription`;
  const html = mailHtml(`إيصال دفع — ${seller}`, rows,
    `هذا إيصال بدفعة إلكترونية، وليس فاتورة ضريبية. سجل مدفوعاتك وإيصالاتك في <a href="${esc(link)}">صفحة الاشتراك</a>.`);
  await db.collection("mail").add({
    to,
    message: { subject: `إيصال اشتراك homeN — ${o.planName} (${money(o.amount)})`, html, text: rows.map(([k, v]) => `${k}: ${v}`).join("\n") + `\n${link}` },
    companyId: cid, kind: "receipt", createdAt: Date.now(),
  });
}

/**
 * Email to every system admin, written for the Firebase "Trigger Email" extension (collection
 * `mail`). Without the extension the documents simply stay there as a log.
 */
async function notifyAdmins(cid: string, o: SubOrder, kind: "paid" | "refunded" = "paid"): Promise<void> {
  const admins = await db.collection("platformAdmins").get();
  const to = admins.docs.map((a) => a.get("email")).filter((e): e is string => typeof e === "string" && e.includes("@"));
  if (!to.length) return;
  const company = (await companyRef(cid).get()).data() as Company;
  const name = company.displayName || company.name;
  const subject = kind === "paid" ? `اشتراك جديد: ${name} — ${o.planName} (${money(o.amount)})` : `استرداد اشتراك: ${name} — ${money(o.amount)}`;
  const rows: [string, string][] = [
    ["الشركة", name],
    ["الباقة", `${o.planName} — ${PERIOD_LABEL[o.period]}`],
    ["المبلغ", money(o.amount)],
    ...(o.credit ? ([["رصيد مخصوم", money(o.credit)]] as [string, string][]) : []),
    ["الفترة", `${o.start} → ${o.end}`],
    ["رقم عملية ميسّر", o.paymentId || "—"],
    ...(o.needsReview ? ([["تنبيه", "دُفع بعد طلب أحدث؛ لم يُغيَّر الاشتراك — راجعه من «اشتراكات الشركات»"]] as [string, string][]) : []),
  ];
  const html = mailHtml(kind === "paid" ? "دفعة اشتراك جديدة" : "استرداد اشتراك", rows);
  await db.collection("mail").add({ to, message: { subject, html, text: rows.map(([k, v]) => `${k}: ${v}`).join("\n") }, companyId: cid, kind, createdAt: Date.now() });
}

/**
 * Terms §6: the company's first subscription payment is refunded in full within 7 days of paying
 * it, and the subscription ends (read-only) at once. Later payments are not refundable.
 */
export const companySubRefund = onCall(async (req) => {
  const me = await requireMember(req, ["admin"], { readOnlyOk: true });
  const cid = me.companyId;
  const paid = await orders(cid).where("status", "in", ["paid", "refunding", "refunded"]).get();
  if (paid.size !== 1) throw new HttpsError("failed-precondition", "الاسترداد متاح لأول دفعة اشتراك فقط");
  const ref = paid.docs[0].ref;
  const order = await db.runTransaction(async (tx) => {
    const o = (await tx.get(ref)).data() as SubOrder;
    if (o.status !== "paid" || !o.paymentId) throw new HttpsError("failed-precondition", "الدفعة مستردة أو قيد الاسترداد");
    if (Date.now() > (o.paidAt || 0) + REFUND_DAYS * 86400000) throw new HttpsError("failed-precondition", `انتهت مهلة الاسترداد (${REFUND_DAYS} أيام من الدفع)`);
    tx.update(ref, { status: "refunding" });
    return o;
  });
  try {
    await refundPayment(order.paymentId!, order.amount);
  } catch (e) {
    await ref.update({ status: "paid" });
    logger.error("Subscription refund failed", { cid, orderId: ref.id, error: String(e) });
    throw new HttpsError("unavailable", "تعذّر الاسترداد الآن؛ حاول لاحقاً أو تواصل مع homeN");
  }
  const end = addDays(todayRiyadh(), -GRACE_DAYS - 1);
  await db.runTransaction(async (tx) => {
    tx.update(ref, { status: "refunded", refundedAt: Date.now() });
    tx.update(companyRef(cid), { "subscription.end": end, "subscription.lockAt": Math.min(lockAtFor(end), Date.now()), "subscription.amount": 0 });
  });
  await notifyAdmins(cid, order, "refunded").catch((e) => logger.warn("refund email failed", { cid, error: String(e) }));
  return { ok: true, amount: order.amount };
});

/**
 * System admin: start a trial, grant or edit a period by hand (e.g. paid by bank transfer),
 * or remove the subscription (unrestricted, as for accounts from before subscriptions).
 */
export const adminSetSubscription = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const d = (req.data || {}) as Record<string, unknown>;
  const cid = str(d.companyId, "companyId", 128);
  const ref = companyRef(cid);
  if (!(await ref.get()).exists) throw new HttpsError("not-found", "Company not found");
  const today = todayRiyadh();
  if (d.action === "trial") {
    await ref.update({ subscription: trialFor(today) });
  } else if (d.action === "clear") {
    await ref.update({ subscription: FieldValue.delete() });
  } else if (d.action === "set") {
    const end = str(d.end, "end", 10);
    if (!DATE.test(end) || end < addDays(today, -GRACE_DAYS - 1) || end > addDays(today, 800)) throw new HttpsError("invalid-argument", "تاريخ الانتهاء غير صحيح");
    const period = d.period === "yearly" ? "yearly" : d.period === "trial" ? "trial" : "monthly";
    let plan: CompanyPlan | null = null;
    const planId = typeof d.planId === "string" && d.planId ? d.planId : null;
    if (planId) {
      plan = await planOf(planId);
      if (!plan) throw new HttpsError("not-found", "الباقة غير موجودة");
    }
    if (period !== "trial" && !plan) throw new HttpsError("invalid-argument", "اختر الباقة");
    const current = (await getCompany(cid, { allowSuspended: true })).subscription;
    const sub: CompanySubscription = {
      period,
      planId,
      planName: plan?.name || "تجربة مجانية",
      maxUnits: plan ? plan.maxUnits ?? null : null,
      start: current && current.start <= today ? current.start : today,
      end,
      lockAt: lockAtFor(end),
      amount: plan && period !== "trial" ? 0 : undefined,
      manual: true,
    };
    await ref.update({ subscription: JSON.parse(JSON.stringify(sub)) });
  } else {
    throw new HttpsError("invalid-argument", "Unknown action");
  }
  return { ok: true };
});

/** Keeps companies/{cid}.unitCount current; Firestore rules check it against the plan limit. */
export const onUnitWritten = onDocumentWritten("companies/{cid}/units/{id}", async (e) => {
  if (!!e.data?.before.exists === !!e.data?.after.exists) return; // edits don't change the count
  const cid = e.params.cid;
  await companyRef(cid).update({ unitCount: await unitCount(cid) }).catch((err) => logger.warn("unitCount failed", { cid, error: String(err) }));
});

/** Daily: before the period ends, and on the first day of grace. Part of dailyReminders. */
export async function subscriptionReminders(today: ISODate): Promise<{ sent: number }> {
  const snap = await db.collection("companies").where("subscription.end", ">=", addDays(today, -1)).get();
  let sent = 0;
  for (const d of snap.docs) {
    const c = d.data() as Company;
    const s = c.subscription;
    const stage = subReminderDue(s, today);
    if (!s || !stage || c.suspended || !c.phone) continue;
    await d.ref.update({ "subscription.reminded": reminderKey(s, today, stage) });
    const name = c.displayName || c.name;
    const what = s.period === "trial" ? "التجربة المجانية" : `اشتراك ${s.planName}`;
    await sendTemplate(
      stage === "ending"
        ? { companyId: d.id, to: c.phone, kind: "sub_renewal", params: [name, what, s.end] }
        : { companyId: d.id, to: c.phone, kind: "sub_ended", params: [name, what, s.end, addDays(s.end, GRACE_DAYS + 1)] },
    ).catch((err) => logger.warn("subscription reminder failed", { cid: d.id, error: String(err) }));
    sent++;
  }
  return { sent };
}
