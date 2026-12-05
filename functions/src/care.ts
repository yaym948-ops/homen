import { logger } from "firebase-functions/v2";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { col, db, getCompany, requireMember, requirePlatformAdmin, str } from "./admin";
import { addDays, todayRiyadh, type ISODate } from "./core/dates";
import {
  canRenew,
  careCycleFor,
  careMonthly,
  careState,
  nextCareCycle,
  renewalDue,
  type CareOrder,
  type CareOrderItem,
  type Cleaning,
  type ServiceContract,
  type ServicePlan,
} from "./core/hosting";
import { normalizePhone } from "./core/messages";
import type { Property, Unit } from "./core/types";
import { fetchMoyasarPayment, operatorFor, paymentsKeysRef, staffCleaning, type PlatformKeys } from "./hosting";
import { sendTemplate } from "./whatsapp";

/**
 * Cleaning & maintenance contracts for property companies. An agent books a monthly contract for
 * a unit (with or without maintenance) and pays homeN through Moyasar; homeN schedules the visits
 * with its operators, whose staff carry them out in the ops app with before/after photos.
 * Maintenance requests are unlimited while the paid month includes maintenance; spare parts are
 * quoted by the technician and approved and paid by the company before the job is closed.
 */

const contracts = (cid: string) => col(cid, "serviceContracts");
const jobs = (cid: string) => col(cid, "cleanings");
const orders = (cid: string) => col(cid, "careOrders");
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function optional(v: unknown, field: string, max: number): string {
  if (v === undefined || v === null || v === "") return "";
  if (typeof v !== "string" || v.length > max) throw new HttpsError("invalid-argument", `Invalid ${field}`);
  return v.trim();
}

/** Creates a contract (waiting for its first payment) or changes the settings of an existing one. */
export const companySaveContract = onCall(async (req) => {
  const me = await requireMember(req);
  const cid = me.companyId;
  const includesMaintenance = req.data?.includesMaintenance === true;
  const details = {
    address: optional(req.data?.address, "address", 300),
    mapUrl: optional(req.data?.mapUrl, "mapUrl", 500),
    accessNotes: optional(req.data?.accessNotes, "accessNotes", 500),
    contactName: optional(req.data?.contactName, "contactName", 80) || me.name,
  };
  const phone = normalizePhone(str(req.data?.contactPhone, "contactPhone", 20));
  if (!phone) throw new HttpsError("invalid-argument", "رقم جوال التواصل غير صحيح");
  if (details.mapUrl && !/^https:\/\//i.test(details.mapUrl)) throw new HttpsError("invalid-argument", "رابط الخريطة يجب أن يبدأ بـ https");

  if (typeof req.data?.contractId === "string" && req.data.contractId) {
    const ref = contracts(cid).doc(str(req.data.contractId, "contractId", 64));
    const c = (await ref.get()).data() as ServiceContract | undefined;
    if (!c) throw new HttpsError("not-found", "العقد غير موجود");
    const patch: Partial<ServiceContract> = { ...details, contactPhone: phone, includesMaintenance };
    if (typeof req.data?.stopped === "boolean") patch.stopped = req.data.stopped;
    await ref.update(patch);
    return { contractId: ref.id };
  }

  const unitId = str(req.data?.unitId, "unitId", 64);
  const planId = str(req.data?.planId, "planId", 64);
  const [unitSnap, planSnap, open] = await Promise.all([
    col(cid, "units").doc(unitId).get(),
    db.collection("servicePlans").doc(planId).get(),
    contracts(cid).where("unitId", "==", unitId).get(),
  ]);
  const unit = unitSnap.data() as Unit | undefined;
  const plan = planSnap.data() as ServicePlan | undefined;
  if (!unit) throw new HttpsError("not-found", "الوحدة غير موجودة");
  if (!plan?.active) throw new HttpsError("not-found", "الباقة غير متاحة");
  const today = todayRiyadh();
  if (open.docs.some((d) => careState(d.data() as ServiceContract, today) !== "stopped")) {
    throw new HttpsError("already-exists", "لهذه الوحدة عقد قائم؛ عدّله من صفحته");
  }
  const property = ((await col(cid, "properties").doc(unit.propertyId).get()).data() || {}) as Property;
  const city = property.city || "الرياض";
  const contract: ServiceContract = {
    unitId,
    unitName: unit.name,
    propertyName: property.name || "",
    city,
    ...details,
    contactPhone: phone,
    planId,
    planName: plan.name,
    visitsPerMonth: plan.visitsPerMonth,
    includesMaintenance,
    operatorId: await operatorFor(city),
    cycles: [],
    createdBy: me.uid,
    createdAt: Date.now(),
  };
  const ref = await contracts(cid).add(contract);
  return { contractId: ref.id };
});

/** Builds an order from the company's choice. Amounts come from the plans and the technician's quote only. */
export const companyCareCheckout = onCall(async (req) => {
  const me = await requireMember(req, ["admin", "agent"], { readOnlyOk: true });
  const cid = me.companyId;
  const keys = ((await paymentsKeysRef().get()).data() || {}) as PlatformKeys;
  if (!keys.moyasarPublishableKey) throw new HttpsError("failed-precondition", "الدفع الإلكتروني غير مفعّل بعد");
  const raw = Array.isArray(req.data?.items) ? (req.data.items as Record<string, unknown>[]).slice(0, 30) : [];
  const today = todayRiyadh();
  const items: CareOrderItem[] = [];
  const seen = new Set<string>();
  for (const it of raw) {
    if (it.kind === "contract") {
      const contractId = str(it.contractId, "contractId", 64);
      if (seen.has(contractId)) continue;
      seen.add(contractId);
      const c = (await contracts(cid).doc(contractId).get()).data() as ServiceContract | undefined;
      if (!c) throw new HttpsError("not-found", "العقد غير موجود");
      if (c.stopped) throw new HttpsError("failed-precondition", "العقد موقوف؛ أعد تفعيله أولاً");
      if (!canRenew(c, today)) throw new HttpsError("failed-precondition", `شهر ${c.unitName} الحالي مدفوع؛ التجديد متاح في آخر 10 أيام منه`);
      const plan = (await db.collection("servicePlans").doc(c.planId).get()).data() as ServicePlan | undefined;
      if (!plan?.active) throw new HttpsError("failed-precondition", "الباقة لم تعد متاحة؛ تواصل مع homeN");
      const { start } = nextCareCycle(c, today);
      items.push({
        kind: "contract",
        contractId,
        planId: c.planId,
        maintenance: c.includesMaintenance,
        visits: plan.visitsPerMonth,
        amount: careMonthly(plan, c.includesMaintenance),
        label: `${plan.name}${c.includesMaintenance ? " + صيانة" : ""} — ${c.unitName} (شهر من ${start})`,
      });
    } else if (it.kind === "parts") {
      const jobId = str(it.jobId, "jobId", 160);
      if (seen.has(jobId)) continue;
      seen.add(jobId);
      const j = (await jobs(cid).doc(jobId).get()).data() as Cleaning | undefined;
      if (!j || j.kind !== "maintenance" || j.parts?.status !== "proposed") throw new HttpsError("failed-precondition", "لا توجد قطع بانتظار الموافقة");
      items.push({ kind: "parts", jobId, amount: j.parts.amount, label: `قطع غيار — ${j.unitName}: ${j.title || "صيانة"}` });
    }
  }
  if (!items.length) throw new HttpsError("invalid-argument", "لا يوجد ما يُدفع");
  const amount = items.reduce((a, i) => a + i.amount, 0);
  if (amount < 100) throw new HttpsError("invalid-argument", "المبلغ أقل من الحد الأدنى");
  const order: CareOrder = { items, amount, status: "awaiting_payment", createdBy: me.uid, createdAt: Date.now() };
  const ref = await orders(cid).add(order);
  return { orderId: ref.id, amount, description: `homeN — ${items.length} بند`, publishableKey: keys.moyasarPublishableKey };
});

/** Moyasar sends the agent back here; the payment is verified with homeN's secret key before anything changes. */
export const companyCareConfirm = onCall(async (req) => {
  const me = await requireMember(req, ["admin", "agent"], { readOnlyOk: true });
  const cid = me.companyId;
  const orderId = str(req.data?.orderId, "orderId", 100);
  const p = await fetchMoyasarPayment(str(req.data?.paymentId, "paymentId", 100));
  const orderRef = orders(cid).doc(orderId);
  const today = todayRiyadh();
  const out = await db.runTransaction(async (tx) => {
    const order = (await tx.get(orderRef)).data() as CareOrder | undefined;
    if (!order) throw new HttpsError("not-found", "الطلب غير موجود");
    if (order.status === "paid") return { status: "paid", order };
    const ok = p.status === "paid" && p.amount === order.amount && p.currency === "SAR" && p.metadata?.order_id === orderId;
    if (!ok) {
      tx.update(orderRef, { status: "failed", paymentId: p.id });
      return { status: "failed", order };
    }
    const used = await tx.get(db.collectionGroup("careOrders").where("paymentId", "==", p.id).limit(1));
    if (!used.empty && used.docs[0].ref.path !== orderRef.path) throw new HttpsError("already-exists", "عملية الدفع مستخدمة");
    const cs = new Map<string, ServiceContract>();
    for (const it of order.items) if (it.kind === "contract") cs.set(it.contractId, (await tx.get(contracts(cid).doc(it.contractId))).data() as ServiceContract);
    for (const it of order.items) {
      if (it.kind === "contract") {
        const c = cs.get(it.contractId)!;
        const { start, end } = nextCareCycle(c, today);
        c.cycles = [...(c.cycles || []), { start, end, visits: it.visits, maintenance: it.maintenance, amount: it.amount, orderId, paymentId: p.id }].slice(-24);
        tx.update(contracts(cid).doc(it.contractId), { cycles: c.cycles });
      } else {
        tx.update(jobs(cid).doc(it.jobId), { "parts.status": "paid", "parts.orderId": orderId, "parts.paymentId": p.id });
      }
    }
    tx.update(orderRef, { status: "paid", paymentId: p.id, paidAt: Date.now() });
    return { status: "paid", order };
  });
  return { status: out.status, amount: out.order.amount, items: out.order.items.map((i) => i.label) };
});

/** Unlimited while the running paid month includes maintenance; homeN schedules the visit. */
export const companyRequestMaintenance = onCall(async (req) => {
  const me = await requireMember(req, ["admin", "agent", "operations"]);
  const cid = me.companyId;
  const contractId = str(req.data?.contractId, "contractId", 64);
  const title = str(req.data?.title, "title", 120);
  const description = optional(req.data?.description, "description", 1000);
  const c = (await contracts(cid).doc(contractId).get()).data() as ServiceContract | undefined;
  if (!c) throw new HttpsError("not-found", "العقد غير موجود");
  const cycle = careCycleFor(c, todayRiyadh());
  if (!cycle?.maintenance) throw new HttpsError("failed-precondition", "الشهر الحالي من العقد لا يشمل الصيانة");
  const company = await getCompany(cid);
  const job: Cleaning = {
    ...jobBase(cid, contractId, c, company.displayName || company.name),
    date: "",
    origin: "maintenance",
    kind: "maintenance",
    status: "requested",
    title,
    description,
    requestedBy: me.name,
  };
  const ref = await jobs(cid).add(job);
  return { jobId: ref.id };
});

export const companyRejectParts = onCall(async (req) => {
  const me = await requireMember(req, ["admin", "agent"], { readOnlyOk: true });
  const ref = jobs(me.companyId).doc(str(req.data?.jobId, "jobId", 160));
  const j = (await ref.get()).data() as Cleaning | undefined;
  if (j?.parts?.status !== "proposed") throw new HttpsError("failed-precondition", "لا توجد قطع بانتظار الموافقة");
  await ref.update({ "parts.status": "rejected" });
  return { ok: true };
});

function jobBase(cid: string, contractId: string, c: ServiceContract, companyName: string) {
  return {
    hostId: "",
    hostName: `${companyName} — ${c.contactName}`,
    hostPhone: c.contactPhone,
    unitId: c.unitId,
    unitName: c.propertyName ? `${c.propertyName} · ${c.unitName}` : c.unitName,
    city: c.city,
    address: c.address || "",
    mapUrl: c.mapUrl || "",
    accessNotes: c.accessNotes || "",
    billing: "package" as const,
    price: 0,
    operatorId: c.operatorId,
    before: [],
    after: [],
    createdAt: Date.now(),
    companyId: cid,
    contractId,
  };
}

/* ───────── Operators ───────── */

/** The technician prices the spare parts a maintenance job needs; the company approves and pays. */
export const opQuoteParts = onCall(async (req) => {
  const { ref, c } = await staffCleaning(req);
  if (c.kind !== "maintenance") throw new HttpsError("failed-precondition", "القطع لطلبات الصيانة فقط");
  if (c.status !== "in_progress") throw new HttpsError("failed-precondition", "ابدأ المهمة أولاً");
  if (c.parts?.status === "paid") throw new HttpsError("failed-precondition", "دُفعت قطع هذه المهمة");
  const amount = req.data?.amount;
  if (!Number.isInteger(amount) || amount < 100 || amount > 10_000_000) throw new HttpsError("invalid-argument", "مبلغ القطع غير صحيح");
  await ref.update({ parts: { amount, note: str(req.data?.note, "note", 300), status: "proposed", at: Date.now() } });
  return { ok: true };
});

/* ───────── System admin: scheduling ───────── */

const usedVisits = (list: Cleaning[], cycle: { start: ISODate; end: ISODate }) =>
  list.filter((j) => j.kind === "cleaning" && j.status !== "cancelled" && j.date >= cycle.start && j.date <= cycle.end).length;

export const adminScheduleVisit = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const cid = str(req.data?.companyId, "companyId", 128);
  const contractId = str(req.data?.contractId, "contractId", 64);
  const date = str(req.data?.date, "date", 10);
  if (!DATE.test(date) || date < todayRiyadh()) throw new HttpsError("invalid-argument", "اختر تاريخاً من اليوم فصاعداً");
  const c = (await contracts(cid).doc(contractId).get()).data() as ServiceContract | undefined;
  if (!c) throw new HttpsError("not-found", "العقد غير موجود");
  const cycle = careCycleFor(c, date);
  if (!cycle) throw new HttpsError("failed-precondition", "هذا التاريخ خارج الأشهر المدفوعة من العقد");
  const list = (await jobs(cid).where("contractId", "==", contractId).get()).docs.map((d) => d.data() as Cleaning);
  if (usedVisits(list, cycle) >= cycle.visits) throw new HttpsError("failed-precondition", `اكتملت زيارات هذا الشهر (${cycle.visits})`);
  const company = await getCompany(cid, { allowSuspended: true });
  const job: Cleaning = { ...jobBase(cid, contractId, c, company.displayName || company.name), date, origin: "contract", kind: "cleaning", status: "scheduled" };
  const ref = await jobs(cid).add(job);
  return { jobId: ref.id };
});

/** Sets or moves the date of a maintenance request (or a visit), or cancels it (giving the visit back). */
export const adminUpdateJob = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const ref = jobs(str(req.data?.companyId, "companyId", 128)).doc(str(req.data?.jobId, "jobId", 160));
  const j = (await ref.get()).data() as Cleaning | undefined;
  if (!j) throw new HttpsError("not-found", "المهمة غير موجودة");
  if (j.status === "done" || j.status === "cancelled" || j.status === "in_progress") throw new HttpsError("failed-precondition", "لا يمكن تعديل هذه المهمة");
  if (req.data?.cancel === true) {
    await ref.update({ status: "cancelled", cancelledAt: Date.now() });
    return { ok: true };
  }
  const date = str(req.data?.date, "date", 10);
  if (!DATE.test(date) || date < todayRiyadh()) throw new HttpsError("invalid-argument", "اختر تاريخاً من اليوم فصاعداً");
  await ref.update({ date, status: "scheduled" });
  return { ok: true };
});

/** Every company contract with this month's visits, and the maintenance requests waiting for a date. */
export const adminCareOverview = onCall(async (req) => {
  await requirePlatformAdmin(req);
  const today = todayRiyadh();
  const snap = await db.collectionGroup("serviceContracts").get();
  const names = new Map<string, string>();
  const byCompany = new Map<string, Cleaning[]>();
  const rows = [];
  for (const d of snap.docs) {
    const cid = d.ref.parent.parent!.id;
    if (!names.has(cid)) {
      const comp = (await db.collection("companies").doc(cid).get()).data();
      names.set(cid, comp?.displayName || comp?.name || cid);
      const [recent, waiting] = await Promise.all([
        jobs(cid).where("date", ">=", addDays(today, -40)).get(),
        jobs(cid).where("status", "==", "requested").get(),
      ]);
      byCompany.set(cid, [...recent.docs, ...waiting.docs].map((x) => ({ ...(x.data() as Cleaning), id: x.id }) as Cleaning & { id: string }));
    }
    const c = d.data() as ServiceContract;
    const cycle = careCycleFor(c, today);
    const list = (byCompany.get(cid) || []).filter((j) => j.contractId === d.id);
    rows.push({
      companyId: cid,
      companyName: names.get(cid),
      id: d.id,
      unitName: c.unitName,
      propertyName: c.propertyName,
      city: c.city,
      planName: c.planName,
      state: careState(c, today),
      maintenance: !!cycle?.maintenance,
      cycleEnd: cycle?.end || (c.cycles || []).at(-1)?.end || "",
      visits: cycle?.visits || 0,
      used: cycle ? usedVisits(list, cycle) : 0,
      upcoming: list.filter((j) => j.status === "scheduled" && j.date >= today).map((j) => ({ id: (j as Cleaning & { id: string }).id, date: j.date, kind: j.kind })),
    });
  }
  const requests = [...byCompany.entries()].flatMap(([cid, list]) =>
    list
      .filter((j) => j.kind === "maintenance" && j.status === "requested")
      .map((j) => ({ companyId: cid, companyName: names.get(cid), id: (j as Cleaning & { id: string }).id, unitName: j.unitName, city: j.city, title: j.title || "", description: j.description || "", createdAt: j.createdAt })),
  );
  return { rows, requests };
});

/* ───────── Renewal reminder (runs with the daily rent reminders) ───────── */

/**
 * WhatsApp to the company 5 days before a paid month ends, unless the contract is stopped or
 * already paid ahead. Goes to the company's phone, else the on-site contact.
 */
export async function careRenewalReminders(today: ISODate): Promise<{ sent: number; skipped: number }> {
  const snap = await db.collectionGroup("serviceContracts").get();
  let sent = 0;
  let skipped = 0;
  for (const d of snap.docs) {
    const c = d.data() as ServiceContract;
    const cycle = renewalDue(c, today);
    if (!cycle) continue;
    const cid = d.ref.parent.parent!.id;
    const company = await getCompany(cid, { allowSuspended: true });
    const plan = (await db.collection("servicePlans").doc(c.planId).get()).data() as ServicePlan | undefined;
    const to = company.phone || c.contactPhone;
    if (company.suspended || !plan?.active || !to) {
      skipped++;
      continue;
    }
    await d.ref.update({ renewalReminded: cycle.end });
    await sendTemplate({
      companyId: cid,
      to,
      kind: "care_renewal",
      params: [
        company.displayName || company.name,
        `${plan.name}${c.includesMaintenance ? " مع الصيانة" : ""}`,
        c.propertyName ? `${c.propertyName} · ${c.unitName}` : c.unitName,
        cycle.end,
        (careMonthly(plan, c.includesMaintenance) / 100).toLocaleString("en-US"),
      ],
    }).catch((e) => logger.warn("care_renewal failed", { cid, id: d.id, error: String(e) }));
    sent++;
  }
  return { sent, skipped };
}
