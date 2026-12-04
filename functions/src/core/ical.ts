import { utcToRiyadhDate, type ISODate } from "./dates";

export interface CalendarEvent {
  uid: string;
  summary: string;
  start: ISODate;
  /** Check-out date: the day cleaning is needed. */
  end: ISODate;
}

/** Joins folded lines (RFC 5545 §3.1: a line starting with a space or tab continues the previous one). */
function unfold(text: string): string[] {
  const raw = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const out: string[] = [];
  for (const line of raw) {
    if ((line.startsWith(" ") || line.startsWith("\t")) && out.length) out[out.length - 1] += line.slice(1);
    else out.push(line);
  }
  return out;
}

/** Parses DTSTART/DTEND values: all-day dates, UTC times (Z) and floating/TZID times (taken as Riyadh). */
export function parseICalDate(params: string, value: string): ISODate | null {
  const v = value.trim();
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(v);
  if (!m) return null;
  if (m[7] === "Z") {
    return utcToRiyadhDate(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])));
  }
  // Floating or TZID-qualified local time: the calendar date as written is what matters.
  void params;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function unescape(s: string): string {
  return s.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1");
}

export function parseICal(text: string): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  let cur: Partial<CalendarEvent> | null = null;
  let status = "";
  for (const line of unfold(text)) {
    if (line === "BEGIN:VEVENT") {
      cur = {};
      status = "";
      continue;
    }
    if (line === "END:VEVENT") {
      if (cur && cur.start && cur.end && status !== "CANCELLED") {
        events.push({ uid: cur.uid || `${cur.start}_${cur.end}`, summary: cur.summary || "", start: cur.start, end: cur.end });
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const left = line.slice(0, idx);
    const value = line.slice(idx + 1);
    const [name, ...params] = left.split(";");
    switch (name.toUpperCase()) {
      case "UID":
        cur.uid = value.trim();
        break;
      case "SUMMARY":
        cur.summary = unescape(value).trim();
        break;
      case "STATUS":
        status = value.trim().toUpperCase();
        break;
      case "DTSTART": {
        const d = parseICalDate(params.join(";"), value);
        if (d) cur.start = d;
        break;
      }
      case "DTEND": {
        const d = parseICalDate(params.join(";"), value);
        if (d) cur.end = d;
        break;
      }
    }
  }
  return events;
}

/** Owner blocks exported by booking platforms are not stays and need no cleaning. */
export function isBlock(ev: CalendarEvent): boolean {
  return /not available|blocked|unavailable|غير متاح|محجوب/i.test(ev.summary);
}

/** A stable id for the checkout cleaning task of one booking, safe for a Firestore doc id. */
export function checkoutTaskId(calendarId: string, ev: CalendarEvent): string {
  const base = `${calendarId}_${ev.uid}_${ev.end}`;
  let h = 5381;
  for (let i = 0; i < base.length; i++) h = ((h << 5) + h + base.charCodeAt(i)) >>> 0;
  return `co_${calendarId.slice(0, 20)}_${ev.end.replace(/-/g, "")}_${h.toString(36)}`;
}
