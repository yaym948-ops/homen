import { getStorage } from "firebase-admin/storage";
import { logger } from "firebase-functions/v2";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { col, db, getCompany, requireMember, str } from "./admin";
import { readReceipt, isMedia } from "./docread";
import { learnPayer } from "./bank";
import { invoiceNumber } from "./core/invoice";
import { matchReceipt, type OpenInstallment } from "./core/paymatch";
import { sar } from "./core/schedule";
import type { Installment, PaymentClaim } from "./core/types";
import { downloadMedia, sendTemplate, sendText } from "./whatsapp";

/**
 * Tenants who pay outside homeN (bank transfer, Ejar / SADAD, cash deposit) send a photo or PDF of
 * the receipt to the WhatsApp number. The webhook queues it in waInbound/{messageId} (one doc per
 * WhatsApp message, so Meta's retries don't create twice) and answers Meta at once; this trigger
 * downloads it, reads it with Claude, matches it to the tenant's open installment and leaves a
 * pending claim for the agent. A WhatsApp receipt is never marked paid without the agent.
 */

const MAX_BYTES = 7 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf" };

/** A message from a tenant: a media file (taken as a receipt) or plain text. */
export interface InboundMedia {
  from: string;
  mediaId?: string;
  mimeType?: string;
  text?: string;
  caption?: string;
  receivedAt: number;
}

export const inboundRef = (messageId: string) => db.collection("waInbound").doc(messageId);

export const onReceiptReceived = onDocumentCreated({ document: "waInbound/{mid}", memory: "512MiB", timeoutSeconds: 120 }, async (event) => {
  const m = event.data?.data() as InboundMedia | undefined;
  if (!m) return;
  try {
    const outcome = m.mediaId ? await handleReceipt(event.params.mid, m as InboundMedia & { mediaId: string }) : await handleText(m);
    await event.data!.ref.update({ outcome });
  } catch (e) {
    logger.error("Receipt failed", { error: String(e) });
    await event.data!.ref.update({ outcome: "error" });
  }
});

async function tenantInstallments(phone: string) {
  const snap = await db.collectionGroup("installments").where("tenantPhone", "==", phone).get();
  return snap.docs.map((d) => ({ ref: d.ref, cid: d.ref.parent.parent!.id, inst: d.data() as Installment }));
}

const AUTO_REPLY_GAP = 12 * 3600_000;

/**
 * A text from a tenant: logged in the company's message log for the agent, and answered (at most
 * once every 12 hours per tenant) asking for the receipt picture.
 */
async function handleText(m: InboundMedia): Promise<string> {
  const all = await tenantInstallments(m.from);
  if (!all.length) return "unknown-number";
  const unpaid = all.filter((x) => x.inst.status !== "paid").sort((a, b) => a.inst.dueDate.localeCompare(b.inst.dueDate));
  const pick = unpaid[0] || [...all].sort((a, b) => b.inst.dueDate.localeCompare(a.inst.dueDate))[0];
  const cid = pick.cid;
  await col(cid, "messages").add({ to: m.from, direction: "in", kind: "other", body: m.text || "", status: "received", installmentId: pick.ref.id, createdAt: Date.now() });

  const contact = db.collection("waContacts").doc(m.from);
  const due = await db.runTransaction(async (tx) => {
    const last = ((await tx.get(contact)).data()?.lastAutoReplyAt as number) || 0;
    if (Date.now() - last < AUTO_REPLY_GAP) return false;
    tx.set(contact, { lastAutoReplyAt: Date.now() }, { merge: true });
    return true;
  });
  if (!due) return "logged";
  const co = await getCompany(cid, { allowSuspended: true });
  const reach = `${co.displayName}${co.phone ? ` — ${co.phone}` : ""}`;
  const text = unpaid.some((x) => x.inst.claimPending)
    ? `شكراً لرسالتكم. إيصالكم قيد المراجعة وسنؤكد لكم فور اعتماده. للاستفسار: ${reach}`
    : unpaid.length
      ? `شكراً لرسالتكم، وصلت إلى ${co.displayName}. إن سددتم الإيجار فأرسلوا صورة إيصال التحويل هنا ليتم تأكيده. للاستفسار: ${reach}`
      : `شكراً لرسالتكم، وصلت إلى ${co.displayName}. للاستفسار: ${reach}`;
  await sendText(cid, m.from, text, "other", { auto: true });
  return "replied";
}

async function handleReceipt(mid: string, m: InboundMedia & { mediaId: string }): Promise<string> {
  const all = await tenantInstallments(m.from);
  if (!all.length) return "unknown-number";
  const unpaid = all.filter((x) => x.inst.status !== "paid");
  const latestCid = [...all].sort((a, b) => b.inst.dueDate.localeCompare(a.inst.dueDate))[0].cid;
  if (!unpaid.length) {
    const co = await getCompany(latestCid, { allowSuspended: true });
    await sendText(latestCid, m.from, `شكراً لكم، لا توجد دفعات مستحقة عليكم حالياً. للتواصل: ${co.displayName}${co.phone ? ` — ${co.phone}` : ""}`, "other", { auto: true });
    return "nothing-due";
  }
  const open = unpaid.filter((x) => !x.inst.claimPending);
  if (!open.length) {
    await sendText(unpaid[0].cid, m.from, "إيصالكم السابق قيد المراجعة، وسنؤكد لكم فور اعتماده. شكراً لكم.", "other", { auto: true });
    return "already-pending";
  }

  const file = await downloadMedia(m.mediaId, MAX_BYTES);
  if (!file || !isMedia(file.mimeType)) {
    await sendText(open[0].cid, m.from, "تعذّر فتح الملف. أرسلوا صورة الإيصال (JPG أو PNG) أو ملف PDF أصغر من 7 ميجابايت.", "other", { auto: true });
    return "bad-file";
  }

  // Read against the company of the earliest open installment (the daily read cap is per company).
  const byDue = [...open].sort((a, b) => a.inst.dueDate.localeCompare(b.inst.dueDate));
  const read = await readReceipt(byDue[0].cid, file.bytes.toString("base64"), file.mimeType);
  const key = (x: (typeof open)[number]) => `${x.cid}/${x.ref.id}`;
  const match = matchReceipt(
    { amount: read?.amount ?? null, reference: read?.reference, note: `${read?.note || ""} ${m.caption || ""}` },
    open.map((x): OpenInstallment => ({ ...x.inst, id: key(x) })),
    invoiceNumber,
  )!;
  const target = open.find((x) => key(x) === match.installmentId)!;
  const { cid, inst } = target;

  const safeId = mid.replace(/[^\w-]/g, "").slice(0, 120);
  const claimRef = safeId ? col(cid, "paymentClaims").doc(safeId) : col(cid, "paymentClaims").doc();
  const filePath = `companies/${cid}/receipts/${claimRef.id}.${EXT[file.mimeType]}`;
  await getStorage().bucket().file(filePath).save(file.bytes, { contentType: file.mimeType, resumable: false });
  const looksLikeReceipt = read?.isReceipt !== false;
  const claim: PaymentClaim = {
    installmentId: target.ref.id,
    contractId: inst.contractId,
    tenantName: inst.tenantName,
    tenantPhone: inst.tenantPhone,
    unitName: inst.unitName,
    dueDate: inst.dueDate,
    expected: inst.amount,
    read,
    matchedBy: match.by,
    filePath,
    status: "pending",
    createdAt: Date.now(),
    ...(m.caption ? { caption: m.caption.slice(0, 300) } : {}),
  };
  await claimRef.set(claim);
  if (looksLikeReceipt) await target.ref.update({ claimPending: true });

  const co = await getCompany(cid, { allowSuspended: true });
  const amount = read?.amount ? ` بمبلغ ${sar(read.amount)} ريال` : "";
  const text = looksLikeReceipt
    ? `تم استلام إيصال السداد${amount} للوحدة ${inst.unitName} (دفعة ${inst.dueDate}). سنؤكد لكم بعد مطابقته مع الحساب. — ${co.displayName}`
    : `استلمنا الصورة، لكنها لا تبدو إيصال سداد. إن كانت إيصالاً فسيراجعها الموظف، وإلا فأرسلوا صورة إيصال التحويل. — ${co.displayName}`;
  await sendText(cid, m.from, text, "other", { auto: true });
  return looksLikeReceipt ? "claim" : "claim-unclear";
}

/** The agent confirms a receipt (the installment becomes paid and the invoice goes out) or rejects it. */
export const decidePaymentClaim = onCall(async (req) => {
  const me = await requireMember(req, ["admin", "agent"]);
  const id = str(req.data?.claimId, "claimId", 150);
  const approve = req.data?.approve === true;
  const amountIn = req.data?.amount;
  const reason = typeof req.data?.reason === "string" ? req.data.reason.trim().slice(0, 200) : "";
  const claimRef = col(me.companyId, "paymentClaims").doc(id);
  const result = await db.runTransaction(async (tx) => {
    const s = await tx.get(claimRef);
    if (!s.exists) throw new HttpsError("not-found", "الإيصال غير موجود");
    const c = s.data() as PaymentClaim;
    if (c.status !== "pending") throw new HttpsError("failed-precondition", "تمت معالجة هذا الإيصال مسبقاً");
    const instRef = col(me.companyId, "installments").doc(c.installmentId);
    const inst = (await tx.get(instRef)).data() as Installment | undefined;
    if (!inst) throw new HttpsError("not-found", "الدفعة غير موجودة");
    const contract = await tx.get(col(me.companyId, "contracts").doc(inst.contractId));
    if (approve) learnPayer(tx, me.companyId, contract, [c.read?.payerName]);
    const amount = Number.isInteger(amountIn) && amountIn > 0 ? (amountIn as number) : c.read?.amount || c.expected;
    tx.update(claimRef, { status: approve ? "approved" : "rejected", decidedAt: Date.now(), decidedBy: me.uid, ...(approve ? { amount } : { reason }) });
    if (approve && inst.status !== "paid") {
      const ref = [c.read?.bank, c.read?.reference].filter(Boolean).join(" ");
      tx.update(instRef, { status: "paid", paidAt: Date.now(), paidAmount: amount, paymentNote: `إيصال واتساب${ref ? ` — ${ref}` : ""}`, claimPending: false });
    } else tx.update(instRef, { claimPending: false });
    return { c, alreadyPaid: inst.status === "paid" };
  });
  // Approval: the paid trigger sends the receipt with the invoice link. Rejection: an approved
  // template, so it reaches the tenant however long the review took.
  if (!approve) {
    const co = await getCompany(me.companyId);
    await sendTemplate({
      companyId: me.companyId,
      to: result.c.tenantPhone,
      kind: "receipt_rejected",
      params: [result.c.unitName, reason || "لم نجد الحوالة في الحساب بعد", co.phone ? `${co.displayName} — ${co.phone}` : co.displayName],
      installmentId: result.c.installmentId,
    });
  }
  return { ok: true, alreadyPaid: result.alreadyPaid };
});
