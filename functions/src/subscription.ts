import { logger } from "firebase-functions/v2";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { col, companyRef, db, FieldValue, getCompany, requireMember, requirePlatformAdmin, str } from "./admin";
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

/** Moyasar sends the admin back here; the payment is checked with homeN's secret key. */
export const companySubConfirm = onCall(async (req) => {
  const me = await requireMember(req, ["admin"], { readOnlyOk: true });
  const cid = me.companyId;
  const orderId = str(req.data?.orderId, "orderId", 100);
  const p = await fetchMoyasarPayment(str(req.data?.paymentId, "paymentId", 100));
  const orderRef = orders(cid).doc(orderId);
  const out = await db.runTransaction(async (tx) => {
    const order = (await tx.get(orderRef)).data() as SubOrder | undefined;
    if (!order) throw new HttpsError("not-found", "الطلب غير موجود");
    if (order.status === "paid") return { status: "paid", order };
    const ok = p.status === "paid" && p.amount === order.amount && p.currency === "SAR" && p.metadata?.order_id === orderId;
    if (!ok) {
      tx.update(orderRef, { status: "failed", paymentId: p.id });
      return { status: "failed", order };
    }
    const used = await tx.get(db.collectionGroup("subOrders").where("paymentId", "==", p.id).limit(1));
    if (!used.empty && used.docs[0].ref.path !== orderRef.path) throw new HttpsError("already-exists", "عملية الدفع مستخدمة");
    const sub: CompanySubscription = {
      period: order.period,
      planId: order.planId,
      planName: order.planName,
      maxUnits: order.maxUnits,
      start: order.start,
      end: order.end,
      lockAt: lockAtFor(order.end),
      amount: order.value,
    };
    tx.update(companyRef(cid), { subscription: sub });
    tx.update(orderRef, { status: "paid", paymentId: p.id, paidAt: Date.now() });
    return { status: "paid", order };
  });
  const o = out.order;
  return {
    status: out.status,
    amount: o.amount,
    items: [`${o.planName} — ${PERIOD_LABEL[o.period]}`, `حتى ${o.end}`, ...(o.credit ? [`خُصم ${(o.credit / 100).toLocaleString("en-US")} ريال رصيداً من الاشتراك السابق`] : [])],
  };
});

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
