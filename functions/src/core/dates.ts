// All business dates are plain "YYYY-MM-DD" strings in Riyadh time.
// Keeping them as strings avoids time-zone drift between server and browser.

export const TZ = "Asia/Riyadh";

export type ISODate = string; // YYYY-MM-DD

export function parseISO(d: ISODate): { y: number; m: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) throw new Error(`Invalid date: ${d}`);
  return { y: +m[1], m: +m[2], day: +m[3] };
}

export function fmt(y: number, m: number, d: number): ISODate {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Adds months, clamping to the month end (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(d: ISODate, months: number, anchorDay?: number): ISODate {
  const { y, m, day } = parseISO(d);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const want = anchorDay ?? day;
  return fmt(ny, nm, Math.min(want, daysInMonth(ny, nm)));
}

export function addDays(d: ISODate, days: number): ISODate {
  const { y, m, day } = parseISO(d);
  const t = new Date(Date.UTC(y, m - 1, day + days));
  return fmt(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** b - a in whole days. */
export function diffDays(a: ISODate, b: ISODate): number {
  const pa = parseISO(a);
  const pb = parseISO(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.day) - Date.UTC(pa.y, pa.m - 1, pa.day)) / 86400000);
}

/** Today's date in Riyadh. */
export function todayRiyadh(now: Date = new Date()): ISODate {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return parts; // en-CA formats as YYYY-MM-DD
}

/** Riyadh has no DST: UTC+3. Converts a UTC Date to the Riyadh calendar date. */
export function utcToRiyadhDate(d: Date): ISODate {
  const t = new Date(d.getTime() + 3 * 3600 * 1000);
  return fmt(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** The same length of contract, starting the day after this one ends (whole years stay whole years). */
export function renewalDates(c: { startDate: string; endDate: string }): { startDate: string; endDate: string } {
  const start = addDays(c.endDate, 1);
  const years = Number(c.endDate.slice(0, 4)) - Number(c.startDate.slice(0, 4));
  const shift = (d: string, n: number) => `${Number(d.slice(0, 4)) + n}${d.slice(4)}`;
  for (const n of [years, years + 1]) if (n > 0 && addDays(shift(c.startDate, n), -1) === c.endDate) return { startDate: start, endDate: addDays(shift(start, n), -1) };
  return { startDate: start, endDate: addDays(start, diffDays(c.startDate, c.endDate)) };
}
