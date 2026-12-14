import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { logger } from "firebase-functions/v2";
import { onDocumentCreated, onDocumentUpdated } from "firebase-functions/v2/firestore";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { col, db, getCompany, requireMember, str } from "./admin";
import { addDays, todayRiyadh, type ISODate } from "./core/dates";
import { EXTENSION_OPTIONS, RENEWAL_OFFER_DAYS, extensionPayload, parseExtensionPayload, parseRenewalPayload, renewalPayload, rentParams } from "./core/messages";
import { decide, effectiveDue, warningDeadline } from "./core/reminders";
import { generateSchedule, sar } from "./core/schedule";
import type { Company, Contract, ExtensionRequest, Installment } from "./core/types";
import { careRenewalReminders } from "./care";
import { settlePendingSubPayments, subscriptionReminders } from "./subscription";
import { isReadOnly } from "./core/subscription";
import { getConfig, sendTemplate, sendText } from "./whatsapp";
import { inboundRef, type InboundMedia } from "./receipts";
import { portalSnapshot, samePortal, type TenantPortal } from "./core/portal";
import { refreshOwnerPortal } from "./owners";


// ---------------------------------------------------------------- contracts

/** When an agent uploads a contract, its installments are generated and the unit is marked rented. */
export const onContractCreated = onDocumentCreated("companies/{cid}/contracts/{contractId}", async (event) => {
  const snap = event.data;
  if (!snap) return;
  const c = snap.data() as Contract;
  const { cid, contractId } = event.params;
  const schedule = generateSchedule(c);
  const batch = db.batch();
  for (const s of schedule) {
    const inst: Installment = {
      contractId,
      unitId: c.unitId,
      tenantName: c.tenantName,
      tenantPhone: c.tenantPhone,
      unitName: c.unitName,
      seq: s.seq,
      count: s.count,
      dueDate: s.dueDate,
      amount: s.amount,
      status: "upcoming",
      sent: [],
    };
    if (c.paidCount && s.seq <= c.paidCount) Object.assign(inst, { status: "paid", paidAt: c.createdAt, paidAmount: s.amount, paymentNote: "مسددة قبل الاستيراد" });
    batch.set(col(cid, "installments").doc(`${contractId}_${String(s.seq).padStart(3, "0")}`), inst);
  }
  batch.update(col(cid, "units").doc(c.unitId), { status: "rented" });
  await batch.commit();
  logger.info("Installments generated", { cid, contractId, count: schedule.length });
});

/** Ending a contract frees its unit. */
export const onContractUpdated = onDocumentUpdated("companies/{cid}/contracts/{contractId}", async (event) => {
  const before = event.data?.before.data() as Contract | undefined;
  const after = event.data?.after.data() as Contract | undefined;
  if (!before || !after || before.status !== "active" || after.status === "active") return;
  await col(event.params.cid, "units").doc(after.unitId).update({ status: "vacant" });
  if (after.portalToken) await refreshPortal(event.params.cid, event.params.contractId);
});

/** Rewrite the tenant's portal copy from the contract and its installments (only if something changed). */
export async function refreshPortal(cid: string, contractId: string): Promise<void> {
  try {
    const cSnap = await col(cid, "contracts").doc(contractId).get();
    const contract = cSnap.data() as Contract | undefined;
    if (!contract?.portalToken) return;
    const [insts, companySnap] = await Promise.all([
      col(cid, "installments").where("contractId", "==", contractId).get(),
      db.collection("companies").doc(cid).get(),
    ]);
    const company = (companySnap.data() ?? {}) as Company;
    const next = portalSnapshot(cid, contractId, contract, insts.docs.map((d) => ({ id: d.id, ...(d.data() as Installment) })), company, todayRiyadh(), Date.now());
    const ref = db.collection("tenantPortals").doc(contract.portalToken);
    const cur = (await ref.get()).data() as TenantPortal | undefined;
    if (!samePortal(cur, next)) await ref.set(JSON.parse(JSON.stringify(next)));
  } catch (e) {
    logger.warn("portal refresh failed", { cid, contractId, e: String(e) });
  }
}

// ---------------------------------------------------------------- receipts and invoices

const appUrl = () => process.env.APP_URL || `https://${process.env.GCLOUD_PROJECT || "homen1"}.web.app`;
export const invoiceLink = (cid: string, id: string, token: string) => `${appUrl()}/invoice/${cid}/${id}/${token}`;

/**
 * When an agent records a payment, the tenant gets a WhatsApp receipt with a link to the paid invoice
 * (unless the company turned receipts off). The link carries a random token, so only the tenant has it.
 */
export const onInstallmentPaid = onDocumentUpdated("companies/{cid}/installments/{id}", async (event) => {
  const before = event.data?.before.data() as Installment | undefined;
  const after = event.data?.after.data() as Installment | undefined;
  if (!before || !after || before.status === "paid" || after.status !== "paid") return;
  const { cid, id } = event.params;
  const token = after.invoiceToken || randomBytes(12).toString("base64url");
  if (!after.invoiceToken) await event.data!.after.ref.update({ invoiceToken: token });
  await refreshPortal(cid, after.contractId);
  const unit = (await col(cid, "units").doc(after.unitId).get()).data() as { propertyId?: string } | undefined;
  if (unit?.propertyId) await refreshOwnerPortal(cid, ((await col(cid, "properties").doc(unit.propertyId).get()).data() as { ownerId?: string } | undefined)?.ownerId);
  const snap = await db.collection("companies").doc(cid).get();
  const company = snap.data() as Company | undefined;
  if (!company || company.suspended || isReadOnly(company.subscription) || company.paymentReceipts === false) return;
  const paidOn = new Date(after.paidAt || Date.now()).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
  await sendTemplate({
    companyId: cid,
    to: after.tenantPhone,
    kind: "rent_receipt",
    params: [after.tenantName, after.unitName, sar(after.paidAmount ?? after.amount), paidOn, invoiceLink(cid, id, token), company.displayName],
    installmentId: id,
  });
});

/** The tenant's invoice page (no sign-in): everything the invoice shows, if the token matches. */
export const getInvoice = onCall(async (req) => {
  const cid = str(req.data?.cid, "cid", 64);
  const id = str(req.data?.id, "id", 100);
  const token = str(req.data?.token, "token", 64);
  const snap = await col(cid, "installments").doc(id).get();
  const inst = snap.data() as Installment | undefined;
  const a = Buffer.from(inst?.invoiceToken || "");
  const b = Buffer.from(token);
  if (!inst || a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpsError("not-found", "الفاتورة غير موجودة");
  const company = (await db.collection("companies").doc(cid).get()).data() as Company;
  const contract = (await col(cid, "contracts").doc(inst.contractId).get()).data() as Contract | undefined;
  return {
    company: { name: company.name, displayName: company.displayName, phone: company.phone || null, logoUrl: company.logoUrl || null, vatNumber: company.vatNumber || null, iban: company.iban || null },
    contract: contract ? { ejarNumber: contract.ejarNumber || null, startDate: contract.startDate, endDate: contract.endDate, vat: !!contract.vat } : null,
    inst: {
      id, contractId: inst.contractId, seq: inst.seq, count: inst.count, dueDate: inst.dueDate, amount: inst.amount, status: inst.status,
      paidAt: inst.paidAt || null, paidAmount: inst.paidAmount ?? null, tenantName: inst.tenantName, tenantPhone: inst.tenantPhone, unitName: inst.unitName,
    },
  };
});

// ---------------------------------------------------------------- reminders

function contactLine(company: Company): string {
  return company.phone ? `${company.displayName} — ${company.phone}` : company.displayName;
}

/** Runs the reminder decision for one installment and performs it. Returns what was done. */
async function processInstallment(cid: string, company: Company, id: string, inst: Installment, today: ISODate): Promise<string | null> {
  const d = decide(inst, company.reminders, today);
  const ref = col(cid, "installments").doc(id);
  if (!d.stage || !d.key) {
    if (d.status !== inst.status) await ref.update({ status: d.status });
    return null;
  }

  // While the tenant's extension request or transfer receipt waits for the agent, no late notice or warning goes out.
  if ((inst.extensionPending || inst.claimPending) && d.stage !== "before" && d.stage !== "due") return "held";

  if (d.stage === "execution") {
    // No message: the agent now files the execution request on Najiz. The dashboard lists these.
    await ref.update({ status: "execution", sent: [...inst.sent, d.key] });
    return "execution";
  }

  if (d.kind === "final_warning" && d.needsApproval) {
    if (!inst.warningPending || inst.status !== d.status) await ref.update({ warningPending: true, status: d.status });
    return "warning_pending";
  }

  const isWarning = d.kind === "final_warning";
  const params = rentParams(d.kind!, {
    tenantName: inst.tenantName,
    unitName: inst.unitName,
    amount: inst.amount,
    date: d.effectiveDue,
    company: company.displayName,
    extra: isWarning ? warningDeadline(today, company.reminders) : contactLine(company),
  });
  // The approved templates always show the buttons; a second press after an extension gets a
  // "already handled" reply from handleExtension. The final warning has no buttons.
  const offerExtension = !isWarning;
  const result = await sendTemplate({
    companyId: cid,
    to: inst.tenantPhone,
    kind: d.kind!,
    params,
    installmentId: id,
    buttonPayloads: offerExtension ? EXTENSION_OPTIONS.map((days) => extensionPayload(cid, id, days)) : undefined,
  });
  // Not sent (failed, or WhatsApp not connected yet): the stage stays open and is retried next run.
  if (result.status !== "sent") return result.status;
  const update: Partial<Installment> = { status: isWarning ? "warned" : d.status, sent: [...inst.sent, d.key], warningPending: false };
  if (isWarning) update.warnedOn = today;
  await ref.update(update);
  return d.stage;
}

/**
 * Asks tenants whose contract ends within RENEWAL_OFFER_DAYS whether they want to renew: once per
 * contract, and not when a renewal for the same unit already exists. Not sent: retried next run.
 */
async function renewalOffers(cid: string, company: Company, today: ISODate) {
  const snap = await col(cid, "contracts").where("status", "==", "active").get();
  const all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Contract) }));
  let sent = 0;
  for (const c of all) {
    if (c.renewalAskedAt || c.endDate <= today || c.endDate > addDays(today, RENEWAL_OFFER_DAYS)) continue;
    if (all.some((o) => o.id !== c.id && o.unitId === c.unitId && o.startDate > c.endDate)) continue;
    try {
      const r = await sendTemplate({
        companyId: cid,
        to: c.tenantPhone,
        kind: "renewal_offer",
        params: [c.tenantName, c.unitName, c.endDate, contactLine(company)],
        buttonPayloads: [renewalPayload(cid, c.id, true), renewalPayload(cid, c.id, false)],
      });
      if (r.status === "sent") {
        await col(cid, "contracts").doc(c.id).update({ renewalAskedAt: Date.now() });
        sent++;
      }
    } catch (e) {
      logger.error("Renewal offer failed", { cid, id: c.id, error: String(e) });
    }
  }
  return sent;
}

async function runCompany(cid: string, today: ISODate) {
  const company = await getCompany(cid);
  const horizon = addDays(today, company.reminders.beforeDays + 1);
  // Unpaid installments due up to the reminder horizon (extended ones are re-checked by decide()).
  const snap = await col(cid, "installments").where("status", "in", ["upcoming", "due", "late", "warned"]).where("dueDate", "<=", horizon).get();
  // Ended or terminated contracts get no more reminders.
  const active = new Set((await col(cid, "contracts").where("status", "==", "active").select().get()).docs.map((d) => d.id));
  const counts: Record<string, number> = {};
  for (const doc of snap.docs) {
    if (!active.has((doc.data() as Installment).contractId)) continue;
    try {
      const r = await processInstallment(cid, company, doc.id, doc.data() as Installment, today);
      if (r) counts[r] = (counts[r] || 0) + 1;
    } catch (e) {
      logger.error("Reminder failed", { cid, id: doc.id, error: String(e) });
    }
  }
  const offers = await renewalOffers(cid, company, today).catch((e) => (logger.error("Renewal offers failed", { cid, error: String(e) }), 0));
  if (offers) counts.renewal_offer = offers;
  return counts;
}

export const dailyReminders = onSchedule({ schedule: "0 9 * * *", timeZone: "Asia/Riyadh" }, async () => {
  const today = todayRiyadh();
  const companies = await db.collection("companies").select("suspended", "subscription").get();
  for (const c of companies.docs) {
    // Suspended, or read-only after the subscription and its grace ended: no reminders.
    if (c.get("suspended") || isReadOnly(c.get("subscription"))) continue;
    const counts = await runCompany(c.id, today);
    logger.info("Reminders run", { cid: c.id, today, ...counts });
  }
  // Cleaning contracts ending in 5 days: one renewal reminder each.
  const care = await careRenewalReminders(today).catch((e) => (logger.error("Care renewal reminders failed", { error: String(e) }), null));
  logger.info("Care renewal reminders", { today, ...care });
  const subs = await subscriptionReminders(today).catch((e) => (logger.error("Subscription reminders failed", { error: String(e) }), null));
  logger.info("Subscription reminders", { today, ...subs });
  // Subscription payments whose page was closed before Moyasar redirected back.
  const settled = await settlePendingSubPayments().catch((e) => (logger.error("Pending payments check failed", { error: String(e) }), null));
  logger.info("Pending subscription payments", { ...settled });
});

/** Lets an agent run today's reminders now (e.g. right after uploading contracts). */
export const runRemindersNow = onCall(async (req) => {
  const me = await requireMember(req);
  return runCompany(me.companyId, todayRiyadh());
});

/** Sends a final warning that was held for the agent's approval. */
export const approveWarning = onCall(async (req) => {
  const me = await requireMember(req);
  const id = str(req.data?.installmentId, "installmentId", 100);
  const company = await getCompany(me.companyId);
  const ref = col(me.companyId, "installments").doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Installment not found");
  const inst = snap.data() as Installment;
  if (!inst.warningPending) throw new HttpsError("failed-precondition", "No warning is waiting");
  const r = await processInstallment(me.companyId, { ...company, reminders: { ...company.reminders, warningNeedsApproval: false } }, id, inst, todayRiyadh());
  return { result: r };
});

// ---------------------------------------------------------------- extensions

/** Agent approves or rejects a tenant's extension request; the tenant is told on WhatsApp. */
export const decideExtension = onCall(async (req) => {
  const me = await requireMember(req);
  const id = str(req.data?.requestId, "requestId", 100);
  const approve = req.data?.approve === true;
  const reqRef = col(me.companyId, "extensions").doc(id);
  const outcome = await db.runTransaction(async (tx) => {
    const s = await tx.get(reqRef);
    if (!s.exists) throw new HttpsError("not-found", "Request not found");
    const er = s.data() as ExtensionRequest;
    if (er.status !== "pending") throw new HttpsError("failed-precondition", "Already decided");
    const instRef = col(me.companyId, "installments").doc(er.installmentId);
    const inst = (await tx.get(instRef)).data() as Installment | undefined;
    if (!inst) throw new HttpsError("not-found", "Installment not found");
    tx.update(reqRef, { status: approve ? "approved" : "rejected", decidedAt: Date.now(), decidedBy: me.uid });
    tx.update(instRef, approve ? { extendedUntil: er.requestedUntil, status: "due", warningPending: false, extensionPending: false } : { extensionPending: false });
    return { er, inst };
  });
  const { er, inst } = outcome;
  await sendTemplate({
    companyId: me.companyId,
    to: er.tenantPhone,
    kind: approve ? "extension_approved" : "extension_rejected",
    params: [er.unitName, approve ? er.requestedUntil : effectiveDue(inst)],
    installmentId: er.installmentId,
  });
  return { ok: true };
});

/** Records the tenant's answer to the renewal question (template buttons). */
async function handleRenewal(from: string, payload: string): Promise<void> {
  const p = parseRenewalPayload(payload);
  if (!p) return;
  const ref = col(p.companyId, "contracts").doc(p.contractId);
  const snap = await ref.get();
  if (!snap.exists) return;
  const c = snap.data() as Contract;
  if (c.tenantPhone !== from) {
    logger.warn("Renewal answer from a different number ignored", { companyId: p.companyId, contractId: p.contractId });
    return;
  }
  const company = await getCompany(p.companyId);
  if (c.renewalAnswer) {
    await sendText(p.companyId, from, `سجّلنا ردكم على تجديد عقد الوحدة ${c.unitName} مسبقاً. للتواصل: ${contactLine(company)}`, "other", { auto: true });
    return;
  }
  await ref.update({ renewalAnswer: p.yes ? "yes" : "no", renewalAnsweredAt: Date.now() });
  const msg = p.yes
    ? `شكراً لكم، سجّلنا رغبتكم في تجديد عقد الوحدة ${c.unitName}، وسنتواصل معكم لإتمام التجديد. — ${company.displayName}`
    : `شكراً لكم، سجّلنا عدم رغبتكم في تجديد عقد الوحدة ${c.unitName} الذي ينتهي ${c.endDate}. للتواصل: ${contactLine(company)}`;
  await sendText(p.companyId, from, msg, "other", { auto: true });
}

/** Creates an extension request from a tenant's WhatsApp button press. */
async function handleExtension(from: string, payload: string): Promise<void> {
  const p = parseExtensionPayload(payload);
  if (!p) return;
  const instRef = col(p.companyId, "installments").doc(p.installmentId);
  const snap = await instRef.get();
  if (!snap.exists) return;
  const inst = snap.data() as Installment;
  // Only the tenant on the contract can ask, and only once per installment.
  if (inst.tenantPhone !== from) {
    logger.warn("Extension from a different number ignored", { companyId: p.companyId, installmentId: p.installmentId });
    return;
  }
  const company = await getCompany(p.companyId);
  if (inst.status === "paid") {
    await sendText(p.companyId, from, `هذه الدفعة مسددة بالفعل. شكراً لكم — ${company.displayName}`, "other", { auto: true });
    return;
  }
  const reqRef = col(p.companyId, "extensions").doc(p.installmentId);
  const existing = await reqRef.get();
  if (existing.exists) {
    const st = (existing.data() as ExtensionRequest).status;
    const msg = st === "pending" ? "طلب المهلة السابق قيد المراجعة، وسيتم الرد عليكم قريباً." : "تمت معالجة طلب مهلة لهذه الدفعة مسبقاً. للتواصل: " + contactLine(company);
    await sendText(p.companyId, from, msg, "other", { auto: true });
    return;
  }
  const until = addDays(inst.dueDate, p.days);
  const er: ExtensionRequest = {
    installmentId: p.installmentId,
    contractId: inst.contractId,
    tenantName: inst.tenantName,
    tenantPhone: inst.tenantPhone,
    unitName: inst.unitName,
    dueDate: inst.dueDate,
    amount: inst.amount,
    days: p.days,
    requestedUntil: until,
    status: "pending",
    createdAt: Date.now(),
  };
  await reqRef.set(er);
  await instRef.update({ extensionPending: true });
  // The tenant just wrote to us, so a free-text reply is allowed (24-hour window).
  await sendText(p.companyId, from, `تم استلام طلب المهلة حتى ${until} للوحدة ${inst.unitName}، وسيتم الرد عليكم قريباً. — ${company.displayName}`, "extension_received", { auto: true });
}

async function validSignature(raw: Buffer, header: string | undefined): Promise<boolean> {
  const secret = (await getConfig()).appSecret;
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  const got = header.slice(7);
  return got.length === expected.length && timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

interface WaWebhook {
  entry?: { changes?: { value?: { messages?: WaMessage[] } }[] }[];
}
interface WaMessage {
  id?: string;
  from: string;
  type: string;
  image?: { id?: string; mime_type?: string; caption?: string };
  document?: { id?: string; mime_type?: string; caption?: string };
  text?: { body?: string };
  button?: { payload?: string; text?: string };
  interactive?: { button_reply?: { id?: string } };
}

/** A photo or PDF from a tenant is taken as a payment receipt; text is logged and answered. Handled by onReceiptReceived. */
async function queueInbound(m: WaMessage): Promise<void> {
  if (!m.id || !/^\d{8,15}$/.test(m.from)) return;
  const media = m.image || m.document;
  const text = m.type === "text" ? (m.text?.body || "").trim().slice(0, 1000) : "";
  if (!media?.id && !text) return;
  const doc: InboundMedia = media?.id
    ? { from: m.from, mediaId: media.id, mimeType: media.mime_type || "", receivedAt: Date.now(), ...(media.caption ? { caption: media.caption.slice(0, 300) } : {}) }
    : { from: m.from, text, receivedAt: Date.now() };
  // create() fails if Meta re-delivers the same message: nothing is done twice.
  await inboundRef(m.id.slice(0, 200).replace(/\//g, "_")).create(doc).catch((e) => {
    if (e?.code !== 6) throw e;
  });
}

/** WhatsApp Cloud API webhook: verification (GET) and incoming messages (POST). */
export const whatsappWebhook = onRequest(async (req, res) => {
  if (req.method === "GET") {
    const verify = (await getConfig(true)).verifyToken;
    const ok = req.query["hub.mode"] === "subscribe" && !!verify && req.query["hub.verify_token"] === verify;
    if (ok) res.status(200).send(String(req.query["hub.challenge"] ?? ""));
    else res.sendStatus(403);
    return;
  }
  if (req.method !== "POST") {
    res.sendStatus(405);
    return;
  }
  if (!(await validSignature(req.rawBody, req.get("x-hub-signature-256")))) {
    res.sendStatus(401);
    return;
  }
  const body = req.body as WaWebhook;
  const messages = (body.entry || []).flatMap((e) => (e.changes || []).flatMap((c) => c.value?.messages || []));
  for (const m of messages) {
    const payload = m.button?.payload || m.interactive?.button_reply?.id;
    try {
      if (payload?.startsWith("REN|")) await handleRenewal(m.from, payload);
      else if (payload) await handleExtension(m.from, payload);
      else await queueInbound(m);
    } catch (e) {
      logger.error("Webhook message failed", { error: String(e) });
    }
  }
  res.sendStatus(200);
});
