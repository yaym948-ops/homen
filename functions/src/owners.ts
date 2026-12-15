import { logger } from "firebase-functions/v2";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { col, db, getCompany, requireMember, str } from "./admin";
import { todayRiyadh } from "./core/dates";
import { normalizePhone } from "./core/messages";
import { sar } from "./core/schedule";
import { ownerPortalSnapshot, sameOwnerPortal, type OwnerPortal } from "./core/ownerportal";
import { buildStatement, feeVatPct, monthRange, previousMonth, statementHasActivity, type Expense, type OwnerAccount, type Payout, type Statement } from "./core/statement";
import type { Company, Installment, Property, Unit } from "./core/types";
import { isReadOnly } from "./core/subscription";
import { sendTemplate } from "./whatsapp";
import { appUrl } from "./mail";

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
export const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

/** Everything needed for one owner's statement for a month. */
export async function ownerStatement(cid: string, ownerId: string, month: string, company?: Company): Promise<{ owner: OwnerAccount; statement: Statement }> {
  const ownerSnap = await col(cid, "owners").doc(ownerId).get();
  if (!ownerSnap.exists) throw new HttpsError("not-found", "المالك غير موجود");
  const owner = ownerSnap.data() as OwnerAccount;
  const props = await col(cid, "properties").where("ownerId", "==", ownerId).get();
  const propIds = props.docs.map((p) => p.id);
  const unitIds: string[] = [];
  for (let i = 0; i < propIds.length; i += 30) {
    const u = await col(cid, "units").where("propertyId", "in", propIds.slice(i, i + 30)).get();
    u.docs.forEach((d) => unitIds.push(d.id));
  }
  const installments: Installment[] = [];
  for (let i = 0; i < unitIds.length; i += 30) {
    const s = await col(cid, "installments").where("unitId", "in", unitIds.slice(i, i + 30)).where("status", "==", "paid").get();
    s.docs.forEach((d) => installments.push(d.data() as Installment));
  }
  const [exp, pay] = await Promise.all([col(cid, "expenses").where("ownerId", "==", ownerId).get(), col(cid, "payouts").where("ownerId", "==", ownerId).get()]);
  const statement = buildStatement({
    feePct: owner.managementFeePct || 0,
    vatPct: feeVatPct(company ?? ((await db.collection("companies").doc(cid).get()).data() as Company | undefined)),
    ...monthRange(month),
    installments,
    expenses: exp.docs.map((d) => d.data() as Expense),
    payouts: pay.docs.map((d) => d.data() as Payout),
  });
  return { owner, statement };
}

/** Rewrite the owner's link copy (/ow/{token}) if it changed. Quiet when the owner has no link. */
export async function refreshOwnerPortal(cid: string, ownerId: string | undefined): Promise<void> {
  if (!ownerId) return;
  try {
    const owner = (await col(cid, "owners").doc(ownerId).get()).data() as OwnerAccount | undefined;
    if (!owner?.portalToken) return;
    const company = (await db.collection("companies").doc(cid).get()).data() as Company | undefined;
    const props = await col(cid, "properties").where("ownerId", "==", ownerId).get();
    const properties = props.docs.map((d) => ({ ...(d.data() as Property), id: d.id }));
    const units: (Unit & { id: string })[] = [];
    for (let i = 0; i < properties.length; i += 30) {
      const u = await col(cid, "units").where("propertyId", "in", properties.slice(i, i + 30).map((p) => p.id)).get();
      u.docs.forEach((d) => units.push({ ...(d.data() as Unit), id: d.id }));
    }
    const installments: Installment[] = [];
    for (let i = 0; i < units.length; i += 30) {
      const q = await col(cid, "installments").where("unitId", "in", units.slice(i, i + 30).map((u) => u.id)).where("status", "==", "paid").get();
      q.docs.forEach((d) => installments.push(d.data() as Installment));
    }
    const [exp, pay] = await Promise.all([col(cid, "expenses").where("ownerId", "==", ownerId).get(), col(cid, "payouts").where("ownerId", "==", ownerId).get()]);
    const next = ownerPortalSnapshot({
      cid, ownerId, owner, office: company ?? {}, vatPct: feeVatPct(company), properties, units, installments,
      expenses: exp.docs.map((d) => d.data() as Expense), payouts: pay.docs.map((d) => d.data() as Payout), today: todayRiyadh(), now: Date.now(),
    });
    const ref = db.collection("ownerPortals").doc(owner.portalToken);
    const cur = (await ref.get()).data() as OwnerPortal | undefined;
    if (!sameOwnerPortal(cur, next)) await ref.set(JSON.parse(JSON.stringify(next)));
  } catch (e) {
    logger.warn("owner portal refresh failed", { cid, ownerId, e: String(e) });
  }
}

async function sendStatement(cid: string, company: Company, ownerId: string, month: string, by: "auto" | "manual") {
  const { owner, statement: s } = await ownerStatement(cid, ownerId, month, company);
  const to = normalizePhone(owner.phone || "");
  if (!to) return { status: "skipped" as const, error: "لا يوجد جوال صحيح للمالك" };
  // With a live link, the message points to the full statement (refreshed first) instead of the office's phone.
  if (owner.portalToken) await refreshOwnerPortal(cid, ownerId);
  const contact = company.phone ? `${company.displayName} — ${company.phone}` : company.displayName;
  const r = await sendTemplate({
    companyId: cid,
    to,
    kind: "owner_statement",
    params: [
      owner.name,
      company.displayName,
      monthLabel(month),
      sar(s.collected),
      sar(s.fee + s.feeVat + s.expenses),
      sar(s.net),
      sar(s.closing),
      owner.portalToken ? `${appUrl()}/ow/${owner.portalToken}` : contact,
    ],
  });
  if (r.status === "sent") await col(cid, "owners").doc(ownerId).set({ statementSent: { month, at: Date.now(), by } }, { merge: true });
  return r;
}

/** Sends one owner's monthly summary now (from the owner's statement page). */
export const sendOwnerStatement = onCall(async (req) => {
  const me = await requireMember(req, ["admin", "agent"]);
  const month = str(req.data?.month, "month", 7);
  if (!/^\d{4}-\d{2}$/.test(month)) throw new HttpsError("invalid-argument", "الشهر غير صحيح");
  const company = await getCompany(me.companyId);
  const r = await sendStatement(me.companyId, company, str(req.data?.ownerId, "ownerId", 128), month, "manual");
  if (r.status === "skipped") throw new HttpsError("failed-precondition", r.error || "الواتساب غير مربوط");
  if (r.status === "failed") throw new HttpsError("internal", `تعذّر الإرسال: ${r.error}`);
  return { ok: true };
});

/** On the 1st of each month: last month's summary to every owner with activity. */
export const monthlyOwnerStatements = onSchedule({ schedule: "0 10 1 * *", timeZone: "Asia/Riyadh" }, async () => {
  const month = previousMonth(todayRiyadh());
  const companies = await db.collection("companies").get();
  for (const c of companies.docs) {
    const company = c.data() as Company;
    if (company.suspended || company.ownerStatements === false || isReadOnly(company.subscription)) continue;
    const owners = await col(c.id, "owners").get();
    for (const o of owners.docs) {
      try {
        // Once per owner per month: a statement the office already sent by hand is not sent again.
        if ((o.data() as OwnerAccount).statementSent?.month === month) continue;
        const { statement: s } = await ownerStatement(c.id, o.id, month, company);
        if (!statementHasActivity(s)) continue;
        await sendStatement(c.id, company, o.id, month, "auto");
      } catch (e) {
        logger.warn("Owner statement failed", { cid: c.id, ownerId: o.id, error: String(e) });
      }
    }
  }
});

