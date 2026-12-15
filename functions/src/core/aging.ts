import { diffDays, type ISODate } from "./dates";
import type { Halalas, Installment } from "./types";

/** Aging buckets for overdue rent, by days past the (possibly extended) due date. */
export const AGING_BUCKETS = [
  { key: "b30", label: "1–30 يوماً", min: 1, max: 30 },
  { key: "b60", label: "31–60 يوماً", min: 31, max: 60 },
  { key: "b90", label: "61–90 يوماً", min: 61, max: 90 },
  { key: "b90p", label: "أكثر من 90 يوماً", min: 91, max: Infinity },
] as const;

export type AgingBucketKey = (typeof AGING_BUCKETS)[number]["key"];

const UNPAID = new Set(["due", "late", "warned", "execution"]);

export interface AgedItem<T> {
  item: T;
  days: number;
  bucket: AgingBucketKey;
  /** What is owed on this installment (the full amount: payments are recorded whole). */
  owed: Halalas;
}

export interface AgingTotals {
  amount: Record<AgingBucketKey, Halalas>;
  count: Record<AgingBucketKey, number>;
  total: Halalas;
  items: number;
  oldestDays: number;
}

export interface AgingGroup<T> extends AgingTotals {
  key: string;
  label: string;
  rows: AgedItem<T>[];
}

export function bucketOf(days: number): AgingBucketKey | null {
  if (days < 1) return null;
  for (const b of AGING_BUCKETS) if (days >= b.min && days <= b.max) return b.key;
  return null;
}

function emptyTotals(): AgingTotals {
  return {
    amount: { b30: 0, b60: 0, b90: 0, b90p: 0 },
    count: { b30: 0, b60: 0, b90: 0, b90p: 0 },
    total: 0,
    items: 0,
    oldestDays: 0,
  };
}

function add(t: AgingTotals, a: AgedItem<unknown>) {
  t.amount[a.bucket] += a.owed;
  t.count[a.bucket] += 1;
  t.total += a.owed;
  t.items += 1;
  t.oldestDays = Math.max(t.oldestDays, a.days);
}

type AgeInput = Pick<Installment, "status" | "dueDate" | "extendedUntil" | "amount">;

/** Unpaid installments past their due date, each with its age and bucket. Oldest first. */
export function ageInstallments<T extends AgeInput>(items: T[], today: ISODate): AgedItem<T>[] {
  const out: AgedItem<T>[] = [];
  for (const item of items) {
    if (!UNPAID.has(item.status)) continue;
    const due = item.extendedUntil || item.dueDate;
    const days = diffDays(due, today);
    const bucket = bucketOf(days);
    if (!bucket) continue;
    if (!(item.amount > 0)) continue;
    out.push({ item, days, bucket, owed: item.amount });
  }
  return out.sort((a, b) => b.days - a.days);
}

export function agingTotals(aged: AgedItem<unknown>[]): AgingTotals {
  const t = emptyTotals();
  for (const a of aged) add(t, a);
  return t;
}

/** Groups aged items by a key; groups are ordered by total owed, largest first. */
export function groupAging<T>(
  aged: AgedItem<T>[],
  keyOf: (item: T) => { key: string; label: string },
): AgingGroup<T>[] {
  const map = new Map<string, AgingGroup<T>>();
  for (const a of aged) {
    const { key, label } = keyOf(a.item);
    let g = map.get(key);
    if (!g) {
      g = { key, label, rows: [], ...emptyTotals() };
      map.set(key, g);
    }
    g.rows.push(a);
    add(g, a);
  }
  return [...map.values()].sort((a, b) => b.total - a.total || b.oldestDays - a.oldestDays);
}
