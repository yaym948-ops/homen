import { logger } from "firebase-functions/v2";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { col, db, getCompany, requireMember, str } from "./admin";
import { todayRiyadh } from "./core/dates";
import { normalizePhone } from "./core/messages";
import { sar } from "./core/schedule";
import { buildStatement, monthRange, previousMonth, type Expense, type OwnerAccount, type Payout, type Statement } from "./core/statement";
import type { Company, Installment } from "./core/types";
import { isReadOnly } from "./core/subscription";
import { sendTemplate } from "./whatsapp";

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
export const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

/** Everything needed for one owner's statement for a month. */
export async function ownerStatement(cid: string, ownerId: string, month: string): Promise<{ owner: OwnerAccount; statement: Statement }> {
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
    ...monthRange(month),
    installments,
    expenses: exp.docs.map((d) => d.data() as Expense),
    payouts: pay.docs.map((d) => d.data() as Payout),
  });
  return { owner, statement };
}

async function sendStatement(cid: string, company: Company, ownerId: string, month: string) {
  const { owner, statement: s } = await ownerStatement(cid, ownerId, month);
  const to = normalizePhone(owner.phone || "");
  if (!to) return { status: "skipped" as const, error: "لا يوجد جوال صحيح للمالك" };
  return sendTemplate({
    companyId: cid,
    to,
    kind: "owner_statement",
    params: [
      owner.name,
      company.displayName,
      monthLabel(month),
      sar(s.collected),
      sar(s.fee + s.expenses),
      sar(s.net),
      sar(s.closing),
      company.phone ? `${company.displayName} — ${company.phone}` : company.displayName,
    ],
  });
}

/** Sends one owner's monthly summary now (from the owner's statement page). */
export const sendOwnerStatement = onCall(async (req) => {
  const me = await requireMember(req, ["admin", "agent"]);
  const month = str(req.data?.month, "month", 7);
  if (!/^\d{4}-\d{2}$/.test(month)) throw new HttpsError("invalid-argument", "الشهر غير صحيح");
  const company = await getCompany(me.companyId);
  const r = await sendStatement(me.companyId, company, str(req.data?.ownerId, "ownerId", 128), month);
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
        const { statement: s } = await ownerStatement(c.id, o.id, month);
        if (!s.collected && !s.expenses && !s.payouts && !s.closing) continue;
        await sendStatement(c.id, company, o.id, month);
      } catch (e) {
        logger.warn("Owner statement failed", { cid: c.id, ownerId: o.id, error: String(e) });
      }
    }
  }
});

