import { HttpsError, onCall } from "firebase-functions/v2/https";
import { assertWritable, col, db, getCompany, requireMember, str } from "./admin";
import { addDays, todayRiyadh } from "./core/dates";
import { normalizePhone } from "./core/messages";
import { sar } from "./core/schedule";
import type { CleaningTask, Service, ServiceOrder, Unit } from "./core/types";
import { sendTemplate } from "./whatsapp";

/**
 * Public services landing page: /s/{companyId}/{unitCode}. The QR code in each unit and the
 * WhatsApp links point here. Prices are always computed on the server, and an order counts as
 * paid only after the server confirms the payment with Moyasar using the company's secret key.
 */

interface PaymentKeys {
  moyasarPublishableKey?: string;
  moyasarSecretKey?: string;
}

const paymentKeysRef = (cid: string) => col(cid, "private").doc("payments");

async function findUnit(cid: string, code: string): Promise<{ id: string; unit: Unit }> {
  const snap = await col(cid, "units").where("code", "==", code).limit(1).get();
  if (snap.empty) throw new HttpsError("not-found", "Unit not found");
  return { id: snap.docs[0].id, unit: snap.docs[0].data() as Unit };
}

export function servicePrice(s: Service, unit: Unit): number {
  return s.price + (s.pricePerSqm && unit.areaSqm ? Math.round(s.pricePerSqm * unit.areaSqm) : 0);
}

function ids(data: unknown) {
  const d = (data || {}) as Record<string, unknown>;
  const companyId = str(d.companyId, "companyId", 64);
  if (!/^[A-Za-z0-9_-]+$/.test(companyId)) throw new HttpsError("invalid-argument", "Invalid companyId");
  return { d, companyId };
}

export const getLanding = onCall(async (req) => {
  const { d, companyId } = ids(req.data);
  const code = str(d.unitCode, "unitCode", 40);
  const company = await getCompany(companyId);
  assertWritable(company);
  const { unit } = await findUnit(companyId, code);
  const services = await col(companyId, "services").where("active", "==", true).get();
  const keys = ((await paymentKeysRef(companyId).get()).data() || {}) as PaymentKeys;
  return {
    company: { name: company.displayName, phone: company.phone || null, logoUrl: company.logoUrl || null },
    unit: { name: unit.name, code: unit.code },
    services: services.docs
      .map((s) => {
        const sv = s.data() as Service;
        return { id: s.id, name: sv.name, description: sv.description || "", durationHours: sv.durationHours || null, price: servicePrice(sv, unit), sort: sv.sort ?? 0 };
      })
      .sort((a, b) => a.sort - b.sort),
    paymentsEnabled: !!keys.moyasarPublishableKey && !!keys.moyasarSecretKey,
    earliestDate: addDays(todayRiyadh(), 1),
  };
});

export const createServiceOrder = onCall(async (req) => {
  const { d, companyId } = ids(req.data);
  const { id: unitId, unit } = await findUnit(companyId, str(d.unitCode, "unitCode", 40));
  const sSnap = await col(companyId, "services").doc(str(d.serviceId, "serviceId", 100)).get();
  const service = sSnap.data() as Service | undefined;
  if (!service || !service.active) throw new HttpsError("not-found", "Service not available");
  const phone = normalizePhone(str(d.phone, "phone", 20));
  if (!phone) throw new HttpsError("invalid-argument", "رقم الجوال غير صحيح");
  const date = str(d.date, "date", 10);
  const earliest = addDays(todayRiyadh(), 1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < earliest || date > addDays(earliest, 60)) throw new HttpsError("invalid-argument", "اختر تاريخاً من الغد وخلال شهرين");
  const keys = ((await paymentKeysRef(companyId).get()).data() || {}) as PaymentKeys;
  if (!keys.moyasarPublishableKey || !keys.moyasarSecretKey) throw new HttpsError("failed-precondition", "الدفع غير مفعّل لهذه الشركة بعد");

  const company = await getCompany(companyId);
  assertWritable(company);
  const order: ServiceOrder = {
    serviceId: sSnap.id,
    serviceName: service.name,
    unitId,
    unitName: unit.name,
    customerName: str(d.name, "name", 80),
    customerPhone: phone,
    date,
    notes: typeof d.notes === "string" ? d.notes.slice(0, 500) : "",
    amount: servicePrice(service, unit),
    status: "awaiting_payment",
    createdAt: Date.now(),
  };
  const ref = await col(companyId, "orders").add(order);
  return {
    orderId: ref.id,
    amount: order.amount,
    description: `${service.name} — ${unit.name} — ${company.displayName}`,
    publishableKey: keys.moyasarPublishableKey,
  };
});

interface MoyasarPayment {
  id: string;
  status: string;
  amount: number;
  currency: string;
  metadata?: Record<string, string>;
}

/** Called by the landing page after Moyasar redirects back. Verifies the payment server-side. */
export const confirmServicePayment = onCall(async (req) => {
  const { d, companyId } = ids(req.data);
  const orderId = str(d.orderId, "orderId", 100);
  const paymentId = str(d.paymentId, "paymentId", 100);
  const keys = ((await paymentKeysRef(companyId).get()).data() || {}) as PaymentKeys;
  if (!keys.moyasarSecretKey) throw new HttpsError("failed-precondition", "Payments not configured");

  const res = await fetch(`https://api.moyasar.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: "Basic " + Buffer.from(`${keys.moyasarSecretKey}:`).toString("base64") },
  });
  if (!res.ok) throw new HttpsError("not-found", "Payment not found");
  const p = (await res.json()) as MoyasarPayment;

  const orderRef = col(companyId, "orders").doc(orderId);
  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    const order = snap.data() as ServiceOrder | undefined;
    if (!order) throw new HttpsError("not-found", "Order not found");
    if (order.status !== "awaiting_payment" && order.status !== "failed") return { order, already: true };
    const ok = p.status === "paid" && p.amount === order.amount && p.currency === "SAR" && p.metadata?.order_id === orderId;
    if (!ok) {
      tx.update(orderRef, { status: "failed", paymentId: p.id });
      return { order: { ...order, status: "failed" as const }, already: false };
    }
    // A payment id can only ever pay one order.
    const used = await tx.get(col(companyId, "orders").where("paymentId", "==", p.id).limit(1));
    if (!used.empty && used.docs[0].id !== orderId) throw new HttpsError("already-exists", "Payment already used");
    tx.update(orderRef, { status: "paid", paymentId: p.id, paidAt: Date.now() });
    const task: CleaningTask = {
      unitId: order.unitId,
      unitName: order.unitName,
      date: order.date,
      origin: "service",
      serviceOrderId: orderId,
      title: `${order.serviceName} — طلب ${order.customerName}`,
      status: "pending",
      notes: order.notes || "",
      createdAt: Date.now(),
    };
    tx.set(col(companyId, "tasks").doc(`svc_${orderId}`), task);
    return { order: { ...order, status: "paid" as const }, already: false };
  });

  if (result.order.status === "paid" && !result.already) {
    await sendTemplate({
      companyId,
      to: result.order.customerPhone,
      kind: "service_paid",
      params: [result.order.serviceName, result.order.unitName, result.order.date, sar(result.order.amount)],
    });
  }
  return { status: result.order.status, serviceName: result.order.serviceName, date: result.order.date, amount: result.order.amount };
});

/** Admin saves the company's Moyasar keys. The secret key is never readable from the browser. */
export const savePaymentKeys = onCall(async (req) => {
  const me = await requireMember(req, ["admin"], { readOnlyOk: true });
  const d = (req.data || {}) as Record<string, unknown>;
  const pub = str(d.publishableKey, "publishableKey", 200);
  const sec = str(d.secretKey, "secretKey", 200);
  if (!/^pk_(test|live)_/.test(pub) || !/^sk_(test|live)_/.test(sec)) throw new HttpsError("invalid-argument", "مفاتيح ميسّر غير صحيحة");
  if (pub.startsWith("pk_test_") !== sec.startsWith("sk_test_")) throw new HttpsError("invalid-argument", "المفتاحان من بيئتين مختلفتين");
  await paymentKeysRef(me.companyId).set({ moyasarPublishableKey: pub, moyasarSecretKey: sec, updatedAt: Date.now() });
  await col(me.companyId, "settings").doc("payments").set({ enabled: true, mode: pub.startsWith("pk_test_") ? "test" : "live", updatedAt: Date.now() });
  return { ok: true };
});
