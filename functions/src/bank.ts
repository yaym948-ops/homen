import { HttpsError, onCall } from "firebase-functions/v2/https";
import { col, db, FieldValue, requireMember } from "./admin";
import { payerFromDescription, reconcile, type BankLine, type LineResult, type RecClaim, type RecInstallment } from "./core/bankrec";
import { invoiceNumber } from "./core/invoice";
import type { Contract, Installment, PaymentClaim } from "./core/types";

/**
 * Bank statement reconciliation. The browser reads the statement; here the credits are matched to
 * unpaid installments, confident matches are recorded as paid at once (which sends each tenant the
 * receipt and invoice), and the rest come back as suggestions for the agent. Every line applied is
 * kept in bankLines/{key}, so uploading the same statement again changes nothing.
 */

const OPEN = ["upcoming", "due", "late", "warned", "execution"];

function lines(v: unknown): BankLine[] {
  if (!Array.isArray(v) || v.length > 3000) throw new HttpsError("invalid-argument", "الكشف كبير جداً (الحد 3000 حوالة)");
  return v.map((l) => {
    const x = l as Partial<BankLine>;
    if (typeof x.key !== "string" || !/^[a-z0-9]{4,40}$/.test(x.key) || typeof x.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x.date) || !Number.isInteger(x.amount) || x.amount! <= 0)
      throw new HttpsError("invalid-argument", "سطر غير صالح في الكشف");
    return { key: x.key, date: x.date, amount: x.amount!, description: String(x.description || "").slice(0, 300) };
  });
}

/**
 * Remembers the names a tenant pays under (from the transfer and from their WhatsApp receipt), so
 * the next transfer matches by name. Call after the transaction's reads.
 */
export function learnPayer(tx: FirebaseFirestore.Transaction, cid: string, contract: FirebaseFirestore.DocumentSnapshot, names: (string | null | undefined)[]) {
  if (!contract.exists) return;
  const known = new Set(((contract.data() as Contract).payerNames || []).map((n) => n.toUpperCase()));
  const add = [...new Set(names.map((n) => (n || "").trim().replace(/\s+/g, " ").slice(0, 60)).filter((n) => n.split(" ").length >= 2 && !known.has(n.toUpperCase())))];
  if (add.length && known.size < 8) tx.update(contract.ref, { payerNames: FieldValue.arrayUnion(...add.slice(0, 8 - known.size)) });
}

/** Marks one installment paid from a statement line, closing its pending WhatsApp receipt. */
function apply(tx: FirebaseFirestore.Transaction, cid: string, uid: string, l: BankLine, inst: RecInstallment, mode: "auto" | "manual", reason: string, claimIds: string[], contract: FirebaseFirestore.DocumentSnapshot, claimPayers: string[]) {
  learnPayer(tx, cid, contract, [payerFromDescription(l.description), ...claimPayers]);
  tx.update(col(cid, "installments").doc(inst.id), {
    status: "paid",
    paidAt: Date.parse(`${l.date}T12:00:00+03:00`),
    paidAmount: l.amount,
    paymentNote: `كشف البنك ${l.date}${l.description ? ` — ${l.description.slice(0, 80)}` : ""}`,
    claimPending: false,
  });
  for (const id of claimIds) tx.update(col(cid, "paymentClaims").doc(id), { status: "approved", amount: l.amount, decidedAt: Date.now(), decidedBy: uid, bankLine: l.key });
  tx.set(col(cid, "bankLines").doc(l.key), { ...l, installmentId: inst.id, tenantName: inst.tenantName, unitName: inst.unitName, mode, reason, at: Date.now(), by: uid });
}

async function openState(cid: string) {
  const [insts, claims] = await Promise.all([
    col(cid, "installments").where("status", "in", OPEN).get(),
    col(cid, "paymentClaims").where("status", "==", "pending").get(),
  ]);
  const ids = [...new Set(insts.docs.map((d) => (d.data() as Installment).contractId))];
  const aliases = new Map<string, string[]>();
  for (let i = 0; i < ids.length; i += 300) {
    const refs = ids.slice(i, i + 300).map((id) => col(cid, "contracts").doc(id));
    if (refs.length) (await db.getAll(...refs)).forEach((c) => {
      const x = c.data() as Contract | undefined;
      if (x) aliases.set(c.id, [x.tenantNameEn || "", ...(x.payerNames || [])].filter(Boolean));
    });
  }
  const open: RecInstallment[] = insts.docs.map((d) => {
    const i = d.data() as Installment;
    return { id: d.id, contractId: i.contractId, seq: i.seq, dueDate: i.dueDate, amount: i.amount, tenantName: i.tenantName, unitName: i.unitName, aliases: aliases.get(i.contractId) || [] };
  });
  const pending: RecClaim[] = claims.docs.map((d) => {
    const c = d.data() as PaymentClaim;
    return { id: d.id, installmentId: c.installmentId, amount: c.read?.amount ?? null, date: c.read?.date || "", reference: c.read?.reference || "", payerName: c.read?.payerName || "" };
  });
  return { open, pending };
}

export const reconcileBank = onCall({ memory: "512MiB", timeoutSeconds: 120 }, async (req) => {
  const me = await requireMember(req, ["admin", "agent"]);
  const all = lines(req.data?.lines);
  const done = new Set<string>();
  for (let i = 0; i < all.length; i += 300) {
    const refs = all.slice(i, i + 300).map((l) => col(me.companyId, "bankLines").doc(l.key));
    if (refs.length) (await db.getAll(...refs)).forEach((s) => s.exists && done.add(s.id));
  }
  const fresh = all.filter((l) => !done.has(l.key));
  const { open, pending } = await openState(me.companyId);
  const results = reconcile(fresh, open, pending, invoiceNumber);
  const byKey = new Map(fresh.map((l) => [l.key, l]));
  const instById = new Map(open.map((i) => [i.id, i]));

  // Apply the confident matches, each in its own transaction that re-checks the installment is unpaid.
  const applied: LineResult[] = [];
  for (const r of results.filter((x) => x.status === "auto")) {
    const l = byKey.get(r.key)!;
    const inst = instById.get(r.installmentId!)!;
    const ok = await db.runTransaction(async (tx) => {
      const [s, line, contract] = await Promise.all([tx.get(col(me.companyId, "installments").doc(inst.id)), tx.get(col(me.companyId, "bankLines").doc(l.key)), tx.get(col(me.companyId, "contracts").doc(inst.contractId))]);
      if (line.exists || !s.exists || (s.data() as Installment).status === "paid") return false;
      const claims = pending.filter((c) => c.installmentId === inst.id);
      apply(tx, me.companyId, me.uid, l, inst, "auto", r.reason || "", claims.map((c) => c.id), contract, claims.map((c) => c.payerName));
      return true;
    });
    if (ok) applied.push(r);
    else Object.assign(r, { status: "suggest", candidates: [], installmentId: undefined, reason: undefined });
  }
  const used = new Set(applied.map((r) => r.installmentId));
  const info = (id: string) => {
    const i = instById.get(id)!;
    return { id, tenantName: i.tenantName, unitName: i.unitName, dueDate: i.dueDate, amount: i.amount, invoice: invoiceNumber(i) };
  };
  return {
    duplicates: done.size,
    results: results.map((r) => ({
      ...r,
      ...(r.installmentId ? { installment: info(r.installmentId) } : {}),
      ...(r.candidates ? { candidates: r.candidates.filter((id) => !used.has(id)).map(info) } : {}),
    })),
  };
});

/** The agent picks the installment for a suggested statement line. */
export const confirmBankLine = onCall(async (req) => {
  const me = await requireMember(req, ["admin", "agent"]);
  const [l] = lines([req.data?.line]);
  const id = typeof req.data?.installmentId === "string" ? req.data.installmentId : "";
  if (!/^[\w-]{1,100}$/.test(id)) throw new HttpsError("invalid-argument", "اختر الدفعة");
  const claims = await col(me.companyId, "paymentClaims").where("status", "==", "pending").where("installmentId", "==", id).get();
  await db.runTransaction(async (tx) => {
    const [s, line] = await Promise.all([tx.get(col(me.companyId, "installments").doc(id)), tx.get(col(me.companyId, "bankLines").doc(l.key))]);
    if (line.exists) throw new HttpsError("already-exists", "سُجّلت هذه الحوالة مسبقاً");
    if (!s.exists) throw new HttpsError("not-found", "الدفعة غير موجودة");
    const i = s.data() as Installment;
    if (i.status === "paid") throw new HttpsError("failed-precondition", "هذه الدفعة مسددة بالفعل");
    const contract = await tx.get(col(me.companyId, "contracts").doc(i.contractId));
    const payers = claims.docs.map((d) => (d.data() as PaymentClaim).read?.payerName || "");
    apply(tx, me.companyId, me.uid, l, { id, contractId: i.contractId, seq: i.seq, dueDate: i.dueDate, amount: i.amount, tenantName: i.tenantName, unitName: i.unitName }, "manual", "اختيار الموظف", claims.docs.map((d) => d.id), contract, payers);
  });
  return { ok: true };
});
