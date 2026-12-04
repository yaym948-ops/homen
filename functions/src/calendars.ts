import { logger } from "firebase-functions/v2";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { col, db, requireMember, str } from "./admin";
import { addDays, todayRiyadh } from "./core/dates";
import { checkoutTaskId, isBlock, parseICal } from "./core/ical";
import type { CalendarFeed, CleaningTask } from "./core/types";

/**
 * Short-term rentals: homen never books or extends stays. It only reads each unit's calendar
 * export (iCal) from the booking platform and schedules a cleaning on every check-out day.
 */

const LOOKAHEAD_DAYS = 60;

async function fetchCalendar(url: string): Promise<string> {
  if (!/^https:\/\//i.test(url)) throw new Error("Calendar link must start with https://");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: "text/calendar" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (text.length > 5_000_000) throw new Error("Calendar file too large");
    if (!text.includes("BEGIN:VCALENDAR")) throw new Error("Not a calendar (iCal) file");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export async function syncCalendar(cid: string, calendarId: string): Promise<{ created: number; cancelled: number; events: number }> {
  const calRef = col(cid, "calendars").doc(calendarId);
  const cal = (await calRef.get()).data() as CalendarFeed | undefined;
  if (!cal) throw new Error("Calendar not found");
  const today = todayRiyadh();
  const until = addDays(today, LOOKAHEAD_DAYS);
  try {
    const events = parseICal(await fetchCalendar(cal.url)).filter((e) => !isBlock(e) && e.end >= today && e.end <= until);
    const wanted = new Map(events.map((e) => [checkoutTaskId(calendarId, e), e]));

    const existing = await col(cid, "tasks").where("calendarId", "==", calendarId).where("date", ">=", today).get();
    const batch = db.batch();
    let created = 0;
    let cancelled = 0;
    const have = new Set<string>();
    for (const doc of existing.docs) {
      have.add(doc.id);
      const t = doc.data() as CleaningTask;
      // A booking that disappeared or moved: cancel its cleaning if nobody started it yet.
      if (!wanted.has(doc.id) && t.status === "pending") {
        batch.update(doc.ref, { status: "cancelled", notes: "أُلغي الحجز أو تغيّر موعد الخروج" });
        cancelled++;
      }
    }
    for (const [id, ev] of wanted) {
      if (have.has(id)) continue;
      const task: CleaningTask = {
        unitId: cal.unitId,
        unitName: cal.unitName,
        date: ev.end,
        origin: "checkout",
        calendarId,
        eventUid: ev.uid,
        title: `تنظيف بعد خروج النزيل — ${cal.source}`,
        status: "pending",
        createdAt: Date.now(),
      };
      batch.set(col(cid, "tasks").doc(id), task);
      created++;
    }
    batch.update(calRef, { lastSyncAt: Date.now(), lastError: null, lastEventCount: events.length });
    await batch.commit();
    return { created, cancelled, events: events.length };
  } catch (e) {
    await calRef.update({ lastSyncAt: Date.now(), lastError: String((e as Error).message || e) });
    throw e;
  }
}

export const syncCalendarsHourly = onSchedule({ schedule: "every 60 minutes", timeZone: "Asia/Riyadh" }, async () => {
  const cals = await db.collectionGroup("calendars").get();
  const suspended = new Set((await db.collection("companies").where("suspended", "==", true).select().get()).docs.map((d) => d.id));
  for (const doc of cals.docs) {
    const cid = doc.ref.parent.parent!.id;
    if (suspended.has(cid)) continue;
    try {
      await syncCalendar(cid, doc.id);
    } catch (e) {
      logger.warn("Calendar sync failed", { cid, calendarId: doc.id, error: String(e) });
    }
  }
});

export const syncCalendarNow = onCall(async (req) => {
  const me = await requireMember(req, ["admin", "agent", "operations"]);
  const id = str(req.data?.calendarId, "calendarId", 100);
  try {
    return await syncCalendar(me.companyId, id);
  } catch (e) {
    throw new HttpsError("failed-precondition", String((e as Error).message || e));
  }
});
