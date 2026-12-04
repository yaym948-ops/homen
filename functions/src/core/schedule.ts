import { addMonths, diffDays, parseISO, type ISODate } from "./dates";
import type { Frequency, Halalas } from "./types";

export interface ScheduleInput {
  startDate: ISODate;
  endDate: ISODate;
  totalAmount: Halalas;
  frequency: Frequency;
}

export interface ScheduledInstallment {
  seq: number;
  count: number;
  dueDate: ISODate;
  amount: Halalas;
}

/** Number of whole months between two dates (end exclusive, rounded to the nearest month). */
export function contractMonths(startDate: ISODate, endDate: ISODate): number {
  const s = parseISO(startDate);
  const e = parseISO(endDate);
  let months = (e.y - s.y) * 12 + (e.m - s.m);
  // An end date of 2026-12-31 for a start of 2026-01-01 is 12 months, not 11.
  const anchor = addMonths(startDate, months);
  if (diffDays(anchor, endDate) >= 15) months += 1;
  else if (diffDays(anchor, endDate) <= -15) months -= 1;
  return Math.max(1, months);
}

/**
 * Splits a contract into installments due at the start of each period, as in Ejar contracts.
 * Any rounding remainder goes on the first installment so the sum equals the total exactly.
 */
export function generateSchedule(input: ScheduleInput): ScheduledInstallment[] {
  const { startDate, endDate, totalAmount, frequency } = input;
  if (!Number.isInteger(totalAmount) || totalAmount <= 0) throw new Error("Total amount must be a positive integer in halalas");
  if (diffDays(startDate, endDate) <= 0) throw new Error("End date must be after start date");
  const months = contractMonths(startDate, endDate);
  const count = Math.max(1, Math.ceil(months / frequency));
  const base = Math.floor(totalAmount / count);
  const remainder = totalAmount - base * count;
  const anchorDay = parseISO(startDate).day;
  const out: ScheduledInstallment[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      seq: i + 1,
      count,
      dueDate: addMonths(startDate, i * frequency, anchorDay),
      amount: base + (i === 0 ? remainder : 0),
    });
  }
  return out;
}

export function sar(h: Halalas): string {
  const v = h / 100;
  return v.toLocaleString("en-US", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
}
