// «التقرير الذكي»: a few plain sentences on what changed in the office's (or one owner's) portfolio, worked out from
// records already kept: collection against the 30 days before, overdue amounts, expenses against their average,
// units left empty, contracts about to end, occupancy, and the property whose expenses weigh most. No AI and no
// server: pure rules over the data, so every sentence can be traced back to the records behind it.

import { addDays, diffDays, utcToRiyadhDate, type ISODate } from "./dates";
import { sar } from "./schedule";
import type { ContractStatus, Halalas, InstallmentStatus, RentalMode, UnitStatus } from "./types";
import { yearlyRentOf } from "./vacancy";

export interface BriefInput {
  today: ISODate;
  properties: { id: string; name: string }[];
  units: { id: string; name: string; propertyId: string; status: UnitStatus; mode: RentalMode }[];
  contracts: { unitId: string; startDate: ISODate; endDate: ISODate; status: ContractStatus; totalAmount: Halalas }[];
  installments: { unitId: string; dueDate: ISODate; amount: Halalas; status: InstallmentStatus; paidAt?: number; paidAmount?: Halalas; extendedUntil?: ISODate }[];
  expenses: { date: ISODate; amount: Halalas; category: string; propertyId: string; propertyName: string }[];
}

/** watch: worth a look; good: an improvement; info: where things stand. */
export type BriefTone = "watch" | "good" | "info";
/** Where the records behind a note live, for a link. */
export type BriefArea = "payments" | "expenses" | "units" | "contracts";
export interface BriefNote { key: string; tone: BriefTone; text: string; area: BriefArea }
/** Who reads it: the office («حصّلت») or the owner, on their own link («حُصّل»). */
export type BriefVoice = "office" | "owner";

const WINDOW = 30;
const MAX_NOTES = 6;
const money = (h: Halalas) => `${sar(h)} ريال`;
const pct = (part: number, whole: number) => Math.round((part / whole) * 100);
const inWindow = (d: ISODate, from: ISODate, to: ISODate) => d > from && d <= to;
const paidOn = (i: { paidAt?: number }) => (i.paidAt ? utcToRiyadhDate(new Date(i.paidAt)) : null);
const isPaidBy = (i: BriefInput["installments"][number], day: ISODate) => i.status === "paid" && (paidOn(i) ?? "9999") <= day;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Arabic counted nouns: 1, 2, 3–10, 11+. */
function count(n: number, one: string, two: string, few: string, many: string) {
  return n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`;
}

/** «مصروفات الصيانة» from «صيانة»; categories the office typed itself are quoted. */
function expenseLabel(category: string) {
  const c = category.trim();
  if (c === "أخرى") return "المصروفات الأخرى";
  if (c === "رسوم حكومية") return "مصروفات الرسوم الحكومية";
  if (c.startsWith("ال")) return `مصروفات ${c}`;
  return /\s/.test(c) ? `مصروفات «${c}»` : `مصروفات ال${c}`;
}

function collection(i: BriefInput, voice: BriefVoice): BriefNote | null {
  const t = i.today, mid = addDays(t, -WINDOW), start = addDays(t, -2 * WINDOW);
  const rate = (from: ISODate, to: ISODate) => {
    const due = i.installments.filter((x) => inWindow(x.dueDate, from, to));
    const total = sum(due.map((x) => x.amount));
    return total ? pct(sum(due.filter((x) => isPaidBy(x, to)).map((x) => x.paidAmount ?? x.amount)), total) : null;
  };
  const now = rate(mid, t), before = rate(start, mid);
  if (now === null || before === null) return null;
  const tone: BriefTone = now - before <= -5 ? "watch" : now - before >= 5 ? "good" : "info";
  return { key: "collection", tone, area: "payments", text: `${voice === "owner" ? "حُصّل" : "حصّلت"} ${now}% من الدفعات المستحقة خلال آخر 30 يوماً، مقابل ${before}% في الثلاثين يوماً قبلها.` };
}

function overdue(i: BriefInput): BriefNote | null {
  const t = i.today, then = addDays(t, -WINDOW);
  const now = sum(i.installments.filter((x) => x.status !== "paid" && (x.extendedUntil ?? x.dueDate) < t).map((x) => x.amount));
  const past = sum(i.installments.filter((x) => (x.extendedUntil ?? x.dueDate) < then && !isPaidBy(x, then)).map((x) => x.amount));
  if (!now && !past) return null;
  if (!now) return { key: "overdue", tone: "good", area: "payments", text: `لا متأخرات الآن، وكانت ${money(past)} قبل 30 يوماً.` };
  if (!past) return { key: "overdue", tone: "watch", area: "payments", text: `المتأخرات ${money(now)}، ولم تكن هناك متأخرات قبل 30 يوماً.` };
  if (now > past * 1.1 && now - past >= 100_000) return { key: "overdue", tone: "watch", area: "payments", text: `المتأخرات ${money(now)}، ارتفعت من ${money(past)} قبل 30 يوماً.` };
  if (now < past * 0.9 && past - now >= 100_000) return { key: "overdue", tone: "good", area: "payments", text: `المتأخرات ${money(now)}، انخفضت من ${money(past)} قبل 30 يوماً.` };
  return { key: "overdue", tone: "info", area: "payments", text: `المتأخرات ${money(now)}.` };
}

function expenses(i: BriefInput): BriefNote | null {
  const t = i.today, mid = addDays(t, -WINDOW), start = addDays(t, -4 * WINDOW);
  let best: { c: string; now: number; avg: number; rise: number } | null = null;
  for (const c of new Set(i.expenses.map((e) => e.category))) {
    const of = i.expenses.filter((e) => e.category === c);
    const now = sum(of.filter((e) => inWindow(e.date, mid, t)).map((e) => e.amount));
    const avg = sum(of.filter((e) => inWindow(e.date, start, mid)).map((e) => e.amount)) / 3;
    if (!avg) continue;
    const rise = now / avg - 1;
    if (rise >= 0.15 && now - avg >= 50_000 && (!best || rise > best.rise)) best = { c, now, avg, rise };
  }
  if (!best) return null;
  return {
    key: "expenses", tone: "watch", area: "expenses",
    text: `ارتفعت ${expenseLabel(best.c)} ${Math.round(best.rise * 100)}% عن متوسط الأشهر الثلاثة السابقة (${sar(best.now)} مقابل ${sar(Math.round(best.avg))} ريال).`,
  };
}

function vacancy(i: BriefInput): BriefNote | null {
  const names = new Map(i.properties.map((p) => [p.id, p.name]));
  const empty = i.units
    .filter((u) => u.mode === "long" && u.status === "vacant")
    .map((u) => {
      const ends = i.contracts.filter((c) => c.unitId === u.id).map((c) => c.endDate).sort();
      return { u, days: ends.length ? diffDays(ends[ends.length - 1], i.today) : -1 };
    })
    .filter((x) => x.days > WINDOW)
    .sort((a, b) => b.days - a.days);
  if (!empty.length) return null;
  const top = empty[0];
  const where = `${top.u.name}${names.get(top.u.propertyId) ? ` في ${names.get(top.u.propertyId)}` : ""} (${top.days} يوماً)`;
  const text = empty.length === 1
    ? `وحدة شاغرة منذ أكثر من 30 يوماً: ${where}.`
    : `${count(empty.length, "", "وحدتان شاغرتان", "وحدات شاغرة", "وحدة شاغرة")} منذ أكثر من 30 يوماً، أطولها ${where}.`;
  return { key: "vacancy", tone: "watch", area: "units", text };
}

function expiring(i: BriefInput): BriefNote | null {
  const soon = i.contracts.filter((c) => c.status === "active" && c.endDate >= i.today && diffDays(i.today, c.endDate) <= 60);
  if (!soon.length) return null;
  const rent = money(sum(soon.map((c) => yearlyRentOf(c))));
  const n = soon.length;
  const text = n === 1 ? `عقد ينتهي خلال 60 يوماً، إيجاره السنوي ${rent}.`
    : n === 2 ? `عقدان ينتهيان خلال 60 يوماً، إيجارهما السنوي ${rent}.`
    : `${n} ${n <= 10 ? "عقود" : "عقداً"} تنتهي خلال 60 يوماً، إيجارها السنوي ${rent}.`;
  return { key: "expiring", tone: "info", area: "contracts", text };
}

function occupancy(i: BriefInput): BriefNote | null {
  const units = i.units.filter((u) => u.mode === "long");
  if (!units.length) return null;
  const held = (d: ISODate) => units.filter((u) => i.contracts.some((c) => c.unitId === u.id && c.status !== "terminated" && c.startDate <= d && d <= c.endDate)).length;
  const n = units.length, occ = held(i.today), now = pct(occ, n), before = pct(held(addDays(i.today, -WINDOW)), n);
  const base = `الإشغال ${now}% (${occ} من ${n} ${n >= 3 && n <= 10 ? "وحدات" : "وحدة"})`;
  if (now - before >= 5) return { key: "occupancy", tone: "good", area: "units", text: `${base}، ارتفع من ${before}% قبل 30 يوماً.` };
  if (now - before <= -5) return { key: "occupancy", tone: "watch", area: "units", text: `${base}، انخفض من ${before}% قبل 30 يوماً.` };
  return { key: "occupancy", tone: "info", area: "units", text: `${base}.` };
}

function expenseShare(i: BriefInput, voice: BriefVoice): BriefNote | null {
  const from = addDays(i.today, -3 * WINDOW);
  const unitProp = new Map(i.units.map((u) => [u.id, u.propertyId]));
  const rows = i.properties.map((p) => {
    const got = sum(i.installments.filter((x) => unitProp.get(x.unitId) === p.id && x.status === "paid" && inWindow(paidOn(x) ?? "", from, i.today)).map((x) => x.paidAmount ?? x.amount));
    const spent = sum(i.expenses.filter((e) => e.propertyId === p.id && inWindow(e.date, from, i.today)).map((e) => e.amount));
    return { p, share: got ? spent / got : 0 };
  }).filter((r) => r.share > 0).sort((a, b) => b.share - a.share);
  const top = rows[0];
  if (!top || top.share < 0.3) return null;
  const tail = i.properties.length > 1 ? "، وهي الأعلى بين العقارات" : "";
  return { key: "expenseShare", tone: "watch", area: "expenses", text: `مصروفات ${top.p.name} ${Math.round(top.share * 100)}% مما ${voice === "owner" ? "حُصّل" : "حصّلته"} خلال 90 يوماً${tail}.` };
}

const ORDER: Record<BriefTone, number> = { watch: 0, good: 1, info: 2 };

/** The notes worth reading, what needs a look first, at most six. Empty when there is nothing to say. */
export function smartBrief(i: BriefInput, voice: BriefVoice = "office"): BriefNote[] {
  return [collection(i, voice), overdue(i), expenses(i), expenseShare(i, voice), vacancy(i), occupancy(i), expiring(i)]
    .filter((n): n is BriefNote => !!n)
    .sort((a, b) => ORDER[a.tone] - ORDER[b.tone])
    .slice(0, MAX_NOTES);
}
