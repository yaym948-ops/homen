// Calendar files (iCalendar, RFC 5545) for property viewings: one event to add to the phone's
// calendar, or a whole feed the phone subscribes to and keeps in step.
import type { Viewing } from "./broker";

export interface CalEvent {
  /** Stable id: the same viewing updates the same event instead of adding a copy. */
  uid: string;
  /** Start, ms. */
  start: number;
  minutes: number;
  title: string;
  description?: string;
  location?: string;
  url?: string;
  cancelled?: boolean;
  /** A phone alert this many minutes before; unset = none. */
  alarmMinutes?: number;
  /** Last change, ms (lets calendars notice an updated time). */
  updated?: number;
}

/** 20261214T173000Z */
export const icsTime = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Escapes text values: backslash, semicolon, comma and line breaks. */
export const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Folds a content line at 75 octets without splitting a UTF-8 character (Arabic is 2 bytes a letter). */
export function foldLine(line: string): string {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (bytes + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export function buildIcs(events: CalEvent[], opts: { name: string; now?: number; feed?: boolean }): string {
  const stamp = icsTime(opts.now ?? Date.now());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//homeN//Viewings//AR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsText(opts.name)}`,
    "X-WR-TIMEZONE:Asia/Riyadh",
    ...(opts.feed ? ["REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"] : []),
  ];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${stamp}`,
      ...(e.updated ? [`LAST-MODIFIED:${icsTime(e.updated)}`] : []),
      `DTSTART:${icsTime(e.start)}`,
      `DTEND:${icsTime(e.start + e.minutes * 60_000)}`,
      `SUMMARY:${icsText(e.title)}`,
      ...(e.description ? [`DESCRIPTION:${icsText(e.description)}`] : []),
      ...(e.location ? [`LOCATION:${icsText(e.location)}`] : []),
      ...(e.url ? [`URL:${e.url}`] : []),
      `STATUS:${e.cancelled ? "CANCELLED" : "CONFIRMED"}`,
      ...(e.alarmMinutes && !e.cancelled
        ? ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(e.title)}`, `TRIGGER:-PT${e.alarmMinutes}M`, "END:VALARM"]
        : []),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** Saudi mobiles as people dial them (05…). */
const localPhone = (p: string) => (p.startsWith("9665") ? `0${p.slice(3)}` : p.startsWith("+") ? p : `+${p}`);

export const VIEWING_MINUTES = 45;

/** A viewing as a calendar event: listing and client in the title, how to reach the client inside. */
export function viewingEvent(
  v: Pick<Viewing, "leadName" | "leadPhone" | "listingTitle" | "at" | "status" | "notes"> & { id: string },
  place?: { district?: string; city?: string; mapUrl?: string },
  opts?: { link?: string; alarmMinutes?: number; updated?: number },
): CalEvent {
  const where = [place?.district, place?.city].filter(Boolean).join("، ");
  return {
    uid: `viewing-${v.id}@homen1.web.app`,
    start: v.at,
    minutes: VIEWING_MINUTES,
    title: `معاينة: ${v.listingTitle} — ${v.leadName}`,
    description: [
      `العميل: ${v.leadName}`,
      `الجوال: ${localPhone(v.leadPhone)}`,
      `واتساب: https://wa.me/${v.leadPhone.replace(/\D/g, "")}`,
      ...(v.notes ? [`ملاحظات: ${v.notes}`] : []),
      ...(place?.mapUrl ? [`الموقع: ${place.mapUrl}`] : []),
      ...(opts?.link ? [`العرض: ${opts.link}`] : []),
    ].join("\n"),
    ...(where ? { location: where } : {}),
    ...(opts?.link ? { url: opts.link } : {}),
    cancelled: v.status === "cancelled",
    alarmMinutes: opts?.alarmMinutes,
    updated: opts?.updated,
  };
}

/** Google Calendar "add event" link (Android phones and the web). */
export function googleCalendarUrl(e: CalEvent): string {
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    dates: `${icsTime(e.start)}/${icsTime(e.start + e.minutes * 60_000)}`,
    ctz: "Asia/Riyadh",
    ...(e.description ? { details: e.description } : {}),
    ...(e.location ? { location: e.location } : {}),
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

/** Calendar feed tokens: 32 letters and digits. */
export const isFeedToken = (t: string) => /^[A-Za-z0-9]{32}$/.test(t);
