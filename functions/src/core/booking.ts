// A visitor asking for a viewing from a listing's public page, and the ad licence shown on its badge.
// The request goes to the office on WhatsApp (nothing is stored); the office books it in «المعاينات».

/** The ad licence's digits (Arabic digits turned Latin), or null when there are none. */
export function licenceNumber(raw: string | undefined | null): string | null {
  const d = (raw ?? "").replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/\D/g, "");
  return d || null;
}

export interface BookingDay { iso: string; weekday: string; day: number; month: string }

const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const RIYADH = 3 * 3_600_000;

/** The next four days in Riyadh, starting tomorrow (today is usually too soon to arrange). */
export function bookingDays(now: number, count = 4): BookingDay[] {
  const today = new Date(now + RIYADH);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + i + 1));
    return { iso: d.toISOString().slice(0, 10), weekday: WEEKDAYS[d.getUTCDay()], day: d.getUTCDate(), month: MONTHS[d.getUTCMonth()] };
  });
}

/** Hour-long times from 9 in the morning to 10 at night. */
export function bookingSlots(): { hour: number; label: string }[] {
  const h12 = (h: number) => ((h + 11) % 12) + 1;
  const part = (h: number) => (h < 12 ? "صباحاً" : h < 15 ? "ظهراً" : "مساءً");
  return Array.from({ length: 13 }, (_, i) => 9 + i).map((h) => ({ hour: h, label: `${h12(h)}:00 – ${h12(h + 1)}:00 ${part(h)}` }));
}

/** The WhatsApp message asking the office for a viewing. */
export function bookingMessage(title: string, day: BookingDay, hour: number, url: string): string {
  const slot = bookingSlots().find((s) => s.hour === hour)?.label ?? `${hour}:00`;
  return `السلام عليكم، أرغب بحجز معاينة لـ: ${title}\nاليوم: ${day.weekday} ${day.day} ${day.month}\nالوقت: ${slot}\n${url}`;
}
