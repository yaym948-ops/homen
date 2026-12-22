// Broker client stages and property viewings (المعاينات): book a viewing with a client, send the
// confirmation and reminder on WhatsApp, record what happened, and move the client along.
import { collection, deleteDoc, deleteField, doc, getDocs, query, setDoc, updateDoc, where, writeBatch } from "firebase/firestore";
import { MapText } from "../components/MapLink";
import { BellRing, CalendarCheck, CalendarCheck2, CalendarClock, CalendarPlus, Copy, Smartphone, CheckCircle2, Clock, Phone, ThumbsDown, ThumbsUp, UserX, XCircle, HelpCircle } from "lucide-react";
import { WaIcon } from "../components/BrandIcons";
import { useEffect, useMemo, useState } from "react";
import { buildIcs, googleCalendarUrl, viewingEvent } from "../../../functions/src/core/vcal";
import {
  LOST_REASONS,
  adTitle,
  advanceStage,
  dayText,
  groupViewings,
  leadWhatsAppUrl,
  matchesLead,
  riyadhDay,
  riyadhTime,
  stageAfterViewing,
  timeText,
  viewingMessage,
  viewingReminder,
  type Lead,
  type LeadStatus,
  type Listing,
  type Viewing,
  type ViewingOutcome,
  type ViewingStatus,
} from "../../../functions/src/core/broker";
import { Empty, ErrorNote, Field, Modal } from "../components/ui";
import { db, errorText } from "../lib/firebase";
import { phoneText } from "../lib/format";
import type { WithId } from "../lib/hooks";
import { useSession } from "../lib/session";
import { publicUrl } from "./BrokerPublic";
import { useZoneOverrides } from "./BrokerZones";

export const LEAD_STAGE: Record<LeadStatus, { label: string; tone: string; bar: string }> = {
  new: { label: "جديد", tone: "bg-brand-50 text-brand-800", bar: "bg-brand-400" },
  contacted: { label: "تم التواصل", tone: "bg-sky-50 text-sky-700", bar: "bg-sky-400" },
  viewing: { label: "معاينة", tone: "bg-violet-50 text-violet-700", bar: "bg-violet-400" },
  negotiating: { label: "تفاوض", tone: "bg-orange-50 text-orange-700", bar: "bg-orange-400" },
  closed: { label: "تمت الصفقة", tone: "bg-saudi-50 text-saudi-700", bar: "bg-saudi-400" },
  lost: { label: "لم يكمل", tone: "bg-slate-100 text-slate-500", bar: "bg-slate-300" },
};

const OUTCOME: Record<ViewingOutcome, { label: string; tone: string; icon: typeof ThumbsUp }> = {
  interested: { label: "مهتم", tone: "bg-saudi-50 text-saudi-700", icon: ThumbsUp },
  thinking: { label: "يفكّر", tone: "bg-amber-50 text-amber-800", icon: HelpCircle },
  not: { label: "غير مهتم", tone: "bg-slate-100 text-slate-500", icon: ThumbsDown },
};
const STATUS_LABEL: Record<Exclude<ViewingStatus, "scheduled">, { label: string; tone: string }> = {
  done: { label: "تمت", tone: "bg-saudi-50 text-saudi-700" },
  noshow: { label: "لم يحضر", tone: "bg-red-50 text-red-700" },
  cancelled: { label: "أُلغيت", tone: "bg-slate-100 text-slate-500" },
};

type LeadRow = WithId<Lead>;
type ListingRow = WithId<Listing>;
export type ViewingRow = WithId<Viewing>;

/** The client's next booked viewing, if any. */
export const nextViewingOf = (viewings: ViewingRow[], leadId: string, now = Date.now()) =>
  viewings.filter((v) => v.leadId === leadId && v.status === "scheduled" && riyadhDay(v.at) >= riyadhDay(now)).sort((a, b) => a.at - b.at)[0];

/* ───────── Stage ───────── */

export function StagePicker({ lead, onLost }: { lead: LeadRow; onLost: () => void }) {
  const { cid } = useSession();
  async function pick(s: LeadStatus) {
    if (s === lead.status) return;
    if (s === "lost") return onLost();
    await updateDoc(doc(db, "companies", cid!, "leads", lead.id), {
      status: s,
      lostReason: deleteField(),
      ...(lead.status === "new" && s !== "new" ? { contactedAt: Date.now() } : {}),
    });
  }
  return (
    <label className={`relative inline-flex items-center rounded-full text-xs font-semibold ${LEAD_STAGE[lead.status].tone}`}>
      <span className="sr-only">مرحلة العميل</span>
      <select className="cursor-pointer appearance-none rounded-full bg-transparent py-0.5 pe-6 ps-2.5 outline-none focus-visible:ring-2 focus-visible:ring-brand-400" value={lead.status} onChange={(e) => pick(e.target.value as LeadStatus)} data-lead-stage>
        {(Object.keys(LEAD_STAGE) as LeadStatus[]).map((k) => <option key={k} value={k}>{LEAD_STAGE[k].label}</option>)}
      </select>
      <span className="pointer-events-none absolute end-2 text-[9px] opacity-60" aria-hidden="true">▼</span>
    </label>
  );
}

export function LostModal({ lead, onClose }: { lead: LeadRow; onClose: () => void }) {
  const { cid } = useSession();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    await updateDoc(doc(db, "companies", cid!, "leads", lead.id), { status: "lost", ...(reason.trim() ? { lostReason: reason.trim().slice(0, 200) } : { lostReason: deleteField() }) });
    onClose();
  }
  return (
    <Modal open title={`لم يكمل: ${lead.name}`} onClose={onClose}>
      <div className="space-y-4" data-lost>
        <p className="text-sm text-slate-500">لماذا لم يكمل؟ يساعدك السبب على معرفة أين تخسر عملاءك.</p>
        <div className="flex flex-wrap gap-2">
          {LOST_REASONS.map((r) => (
            <button key={r} type="button" onClick={() => setReason(r)} className={`rounded px-3 py-1.5 text-sm font-semibold ring-1 transition ${reason === r ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-slate-600 ring-slate-200 hover:text-ink-900"}`} data-lost-reason>{r}</button>
          ))}
        </div>
        <Field label="أو اكتب السبب"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} /></Field>
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>إلغاء</button>
          <button className="btn-primary" disabled={busy} onClick={save} data-lost-save>حفظ</button>
        </div>
      </div>
    </Modal>
  );
}

/** Counts per open stage, clickable to filter. */
export function Pipeline({ leads, stage, onStage }: { leads: Lead[]; stage: LeadStatus | null; onStage: (s: LeadStatus | null) => void }) {
  const stages: LeadStatus[] = ["new", "contacted", "viewing", "negotiating", "closed"];
  const counts = useMemo(() => Object.fromEntries(stages.map((s) => [s, leads.filter((x) => x.status === s).length])) as Record<LeadStatus, number>, [leads]);
  const open = counts.new + counts.contacted + counts.viewing + counts.negotiating;
  return (
    <div className="-mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-5 sm:gap-2 sm:overflow-visible sm:px-0 sm:pb-0" data-pipeline>
      {stages.map((s, i) => (
        <button key={s} onClick={() => onStage(stage === s ? null : s)} aria-pressed={stage === s} className={`relative min-w-[86px] shrink-0 overflow-hidden rounded-xl px-2.5 py-2 text-start sm:min-w-0 ring-1 transition sm:px-3 ${stage === s ? "bg-ink-900 text-white ring-ink-900" : "bg-white ring-slate-200 hover:ring-slate-300"}`} data-stage={s}>
          <span className={`absolute inset-x-0 top-0 h-1 ${LEAD_STAGE[s].bar}`} aria-hidden="true" />
          <span className={`block truncate text-[11px] font-medium sm:text-xs ${stage === s ? "text-white/75" : "text-slate-500"}`}>{LEAD_STAGE[s].label}</span>
          <span className="num mt-0.5 block text-lg font-bold leading-tight sm:text-xl">{counts[s]}</span>
          {i < 4 && open > 0 && <span className={`num hidden text-[11px] sm:block ${stage === s ? "text-white/60" : "text-slate-400"}`}>{Math.round((counts[s] / open) * 100)}% من المفتوحين</span>}
        </button>
      ))}
    </div>
  );
}

/* ───────── Booking ───────── */

const tomorrow = () => riyadhDay(Date.now() + 86_400_000);

export function BookViewing({ lead, listings, viewing, onClose }: { lead: LeadRow; listings: ListingRow[]; viewing?: ViewingRow; onClose: () => void }) {
  const ov = useZoneOverrides();
  const { cid, user, profile, company } = useSession();
  const options = useMemo(() => {
    const active = listings.filter((l) => l.status === "active" && l.deal === lead.deal);
    const fit = active.filter((l) => matchesLead(l, lead, ov));
    return [...fit, ...active.filter((l) => !fit.includes(l))].map((l) => ({ l, fit: fit.includes(l) }));
  }, [listings, lead]);
  const sentIds = (lead as LeadRow & { sentListings?: string[] }).sentListings ?? [];
  const [listingId, setListingId] = useState(viewing?.listingId ?? options.find((o) => sentIds.includes(o.l.id))?.l.id ?? options[0]?.l.id ?? "");
  const [day, setDay] = useState(viewing ? riyadhDay(viewing.at) : tomorrow());
  const [time, setTime] = useState(viewing ? new Date(viewing.at + 3 * 3_600_000).toISOString().slice(11, 16) : "17:00");
  const [notes, setNotes] = useState(viewing?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<(Viewing & { id: string }) | null>(null);
  const [cal, setCal] = useState(false);
  const listing = listings.find((l) => l.id === listingId);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!listing) return setErr("اختر العرض الذي سيعاينه العميل.");
    const at = riyadhTime(day, time);
    if (!Number.isFinite(at)) return setErr("التاريخ أو الوقت غير صحيح.");
    if (!viewing && at < Date.now() - 3_600_000) return setErr("الموعد في الماضي. اختر وقتاً قادماً.");
    setBusy(true);
    setErr(null);
    try {
      const data: Viewing = {
        leadId: lead.id, leadName: lead.name, leadPhone: lead.phone, listingId: listing.id, listingTitle: adTitle(listing), at,
        status: "scheduled", ...(notes.trim() ? { notes: notes.trim().slice(0, 1000) } : {}),
        createdAt: viewing?.createdAt ?? Date.now(), createdBy: viewing?.createdBy ?? user!.uid, createdByName: viewing?.createdByName ?? profile?.name ?? "",
      };
      const b = writeBatch(db);
      if (viewing) b.update(doc(db, "companies", cid!, "viewings", viewing.id), { listingId: data.listingId, listingTitle: data.listingTitle, at, notes: notes.trim() ? data.notes : deleteField(), remindedAt: deleteField() });
      const ref = viewing ? doc(db, "companies", cid!, "viewings", viewing.id) : doc(collection(db, "companies", cid!, "viewings"));
      if (!viewing) b.set(ref, data);
      const stage = advanceStage(lead.status, "viewing");
      b.update(doc(db, "companies", cid!, "leads", lead.id), { status: stage, contactedAt: Date.now() });
      await b.commit();
      setSaved({ ...data, id: ref.id });
    } catch (e2) {
      setErr(errorText(e2));
    } finally {
      setBusy(false);
    }
  }

  if (saved && cal) return <AddToCalendar v={saved} listings={listings} onClose={onClose} />;
  if (saved) {
    const link = listing?.published ? publicUrl(cid!, listing.id) : undefined;
    return (
      <Modal open title="تم حجز المعاينة" onClose={onClose}>
        <div className="space-y-4 text-center" data-viewing-booked>
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-md bg-transparent text-violet-700 ring-1 ring-inset ring-slate-200 dark:ring-white/15"><CalendarCheck className="h-7 w-7" /></span>
          <div>
            <div className="font-bold">{saved.listingTitle}</div>
            <div className="mt-1 text-sm text-slate-500">{lead.name} · <span className="num">{dayText(saved.at, Date.now())}</span> الساعة <span className="num">{timeText(saved.at)}</span></div>
          </div>
          <p className="text-sm text-slate-500">أرسل للعميل تأكيد الموعد، وسيظهر لك تذكير يوم المعاينة في تبويب «المعاينات».</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <a className="btn-saudi" href={leadWhatsAppUrl(lead.phone, viewingMessage(saved, company?.displayName, link))} target="_blank" rel="noreferrer" onClick={onClose} data-viewing-confirm><WaIcon className="h-4 w-4" /> إرسال التأكيد على واتساب</a>
            <button className="btn-ghost" onClick={() => setCal(true)} data-viewing-booked-cal><CalendarPlus className="h-4 w-4" /> أضفه لتقويمي</button>
            <button className="btn-ghost" onClick={onClose}>لاحقاً</button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open title={viewing ? "تغيير موعد المعاينة" : `حجز معاينة: ${lead.name}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-4" data-book-form>
        {options.length === 0 ? (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">لا عروض {lead.deal === "sale" ? "بيع" : "إيجار"} معروضة حالياً. أضف العرض أولاً ثم احجز المعاينة.</p>
        ) : (
          <Field label="العرض">
            <select className="input" value={listingId} onChange={(e) => setListingId(e.target.value)} data-viewing-listing>
              {options.some((o) => o.fit) && <optgroup label="تناسب طلبه">{options.filter((o) => o.fit).map(({ l }) => <option key={l.id} value={l.id}>{adTitle(l)}{sentIds.includes(l.id) ? " ✓ أُرسل له" : ""}</option>)}</optgroup>}
              {options.some((o) => !o.fit) && <optgroup label="عروض أخرى">{options.filter((o) => !o.fit).map(({ l }) => <option key={l.id} value={l.id}>{adTitle(l)}</option>)}</optgroup>}
            </select>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="اليوم"><input className="input" type="date" required value={day} onChange={(e) => setDay(e.target.value)} data-viewing-day /></Field>
          <Field label="الوقت"><input className="input" type="time" required value={time} onChange={(e) => setTime(e.target.value)} step={900} data-viewing-time /></Field>
        </div>
        <div className="flex flex-wrap gap-1.5" aria-label="أوقات سريعة">
          {["10:00", "16:00", "17:00", "19:00", "20:00"].map((t) => (
            <button key={t} type="button" onClick={() => setTime(t)} className={`num rounded px-2.5 py-1 text-xs font-semibold ring-1 ${time === t ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-slate-600 ring-slate-200"}`}>{timeText(riyadhTime("2026-01-01", t))}</button>
          ))}
        </div>
        <Field label="ملاحظات (اختياري)" hint="مثل: نقطة اللقاء أو من سيفتح العقار"><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} /></Field>
        <ErrorNote text={err} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>إلغاء</button>
          <button className="btn-primary" disabled={busy || !options.length} data-viewing-save><CalendarPlus className="h-4 w-4" /> {viewing ? "حفظ الموعد" : "حجز المعاينة"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ───────── Recording what happened ───────── */

function OutcomeModal({ v, lead, onClose }: { v: ViewingRow; lead?: LeadRow; onClose: () => void }) {
  const { cid } = useSession();
  const [outcome, setOutcome] = useState<ViewingOutcome | null>(null);
  const [notes, setNotes] = useState(v.notes ?? "");
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!outcome) return;
    setBusy(true);
    const b = writeBatch(db);
    b.update(doc(db, "companies", cid!, "viewings", v.id), { status: "done", outcome, ...(notes.trim() ? { notes: notes.trim().slice(0, 1000) } : {}) });
    if (lead) {
      const s = stageAfterViewing(lead.status, "done", outcome);
      b.update(doc(db, "companies", cid!, "leads", lead.id), { status: s, contactedAt: Date.now() });
    }
    await b.commit();
    onClose();
  }
  return (
    <Modal open title="كيف كانت المعاينة؟" onClose={onClose}>
      <div className="space-y-4" data-outcome-form>
        <p className="text-sm text-slate-500">{v.leadName} · {v.listingTitle}</p>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(OUTCOME) as ViewingOutcome[]).map((k) => {
            const O = OUTCOME[k];
            return (
              <button key={k} type="button" onClick={() => setOutcome(k)} aria-pressed={outcome === k} className={`flex flex-col items-center gap-1.5 rounded-2xl p-3 text-sm font-semibold ring-1 transition ${outcome === k ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-300"}`} data-outcome={k}>
                <O.icon className="h-5 w-5" /> {O.label}
              </button>
            );
          })}
        </div>
        {outcome === "interested" && lead && lead.status !== "negotiating" && lead.status !== "closed" && <p className="rounded-xl bg-saudi-50 px-3 py-2 text-sm text-saudi-700">سينتقل العميل إلى مرحلة «تفاوض».</p>}
        <Field label="ملاحظات (اختياري)" hint="مثل: طلب تخفيض، يريد معاينة ثانية مع العائلة"><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} /></Field>
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>إلغاء</button>
          <button className="btn-primary" disabled={!outcome || busy} onClick={save} data-outcome-save>حفظ</button>
        </div>
      </div>
    </Modal>
  );
}

/* ───────── Viewings tab ───────── */

export function Viewings({ viewings, leads, listings, loading }: { viewings: ViewingRow[]; leads: LeadRow[]; listings: ListingRow[]; loading: boolean }) {
  const { cid, company } = useSession();
  const [now] = useState(() => Date.now());
  const g = useMemo(() => groupViewings(viewings, now), [viewings, now]);
  const [showPast, setShowPast] = useState(false);
  const [outcomeOf, setOutcomeOf] = useState<ViewingRow | null>(null);
  const [moving, setMoving] = useState<ViewingRow | null>(null);
  const [calOf, setCalOf] = useState<ViewingRow | null>(null);
  const leadOf = (v: Viewing) => leads.find((x) => x.id === v.leadId);
  const thumbOf = (v: Viewing) => listings.find((l) => l.id === v.listingId)?.thumb;
  const set = (v: ViewingRow, status: ViewingStatus) => updateDoc(doc(db, "companies", cid!, "viewings", v.id), { status });
  const reminded = (v: ViewingRow) => updateDoc(doc(db, "companies", cid!, "viewings", v.id), { remindedAt: Date.now() });

  const week = g.upcoming.filter((v) => v.at - now < 7 * 86_400_000).length;
  const done30 = viewings.filter((v) => v.status === "done" && now - v.at < 30 * 86_400_000);
  const interested = done30.filter((v) => v.outcome === "interested").length;

  const Row = ({ v, when }: { v: ViewingRow; when: "today" | "upcoming" | "pending" | "past" }) => {
    const thumb = thumbOf(v);
    const lead = leadOf(v);
    const remindedToday = v.remindedAt && riyadhDay(v.remindedAt) === riyadhDay(now);
    return (
      <li className="flex flex-wrap items-center gap-3 py-3" data-viewing={when}>
        <div className={`flex w-16 shrink-0 flex-col items-center rounded-xl py-1.5 text-center ${when === "today" ? "bg-violet-50 text-violet-700" : when === "pending" ? "bg-amber-50 text-amber-800" : "bg-slate-50 text-slate-600"}`}>
          <span className="num text-sm font-bold">{timeText(v.at)}</span>
          {when !== "today" && <span className="text-[10px] leading-tight">{dayText(v.at, now)}</span>}
        </div>
        {thumb ? <img src={thumb} alt="" className="h-11 w-14 shrink-0 rounded-lg object-cover max-sm:hidden" /> : null}
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{v.listingTitle}</div>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
            <span>{v.leadName}</span>
            <a href={`tel:+${v.leadPhone}`} className="tap num inline-flex items-center gap-1 hover:text-brand-700"><Phone className="h-3 w-3" />{phoneText(v.leadPhone)}</a>
            {v.createdByName && <span className="text-slate-400">· {v.createdByName}</span>}
          </div>
          {v.notes && <div className="mt-1 text-xs text-slate-400"><MapText text={v.notes} /></div>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 max-sm:w-full max-sm:justify-end">
          {when === "past" ? (
            <>
              <span className={`rounded px-2.5 py-0.5 text-xs font-semibold ${STATUS_LABEL[v.status as Exclude<ViewingStatus, "scheduled">].tone}`}>{STATUS_LABEL[v.status as Exclude<ViewingStatus, "scheduled">].label}</span>
              {v.outcome && <span className={`rounded px-2.5 py-0.5 text-xs font-semibold ${OUTCOME[v.outcome].tone}`} data-outcome-badge>{OUTCOME[v.outcome].label}</span>}
            </>
          ) : (
            <>
              {when !== "pending" && (
                <a className={remindedToday ? "btn-ghost px-2.5 py-1.5 text-xs" : "btn-saudi px-2.5 py-1.5 text-xs"} href={leadWhatsAppUrl(v.leadPhone, viewingReminder(v, now, company?.displayName))} target="_blank" rel="noreferrer" onClick={() => reminded(v)} data-viewing-remind>
                  <WaIcon className="h-3.5 w-3.5" /> {remindedToday ? "ذُكّر · مجدداً" : "تذكير"}
                </a>
              )}
              {when !== "pending" && <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setCalOf(v)} data-viewing-cal><CalendarPlus className="h-3.5 w-3.5" /> للتقويم</button>}
              <button className="btn-primary px-2.5 py-1.5 text-xs" onClick={() => setOutcomeOf(v)} data-viewing-done><CheckCircle2 className="h-3.5 w-3.5" /> تمت</button>
              <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => set(v, "noshow")} data-viewing-noshow><UserX className="h-3.5 w-3.5" /> لم يحضر</button>
              {lead && <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setMoving(v)} data-viewing-move><Clock className="h-3.5 w-3.5" /> تغيير</button>}
              <button className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600" onClick={() => confirm("إلغاء هذه المعاينة؟") && set(v, "cancelled")} aria-label="إلغاء المعاينة" data-viewing-cancel><XCircle className="h-4 w-4" /></button>
            </>
          )}
        </div>
      </li>
    );
  };

  const Section = ({ title, rows, when, tone, icon: I }: { title: string; rows: ViewingRow[]; when: "today" | "upcoming" | "pending" | "past"; tone: string; icon: typeof Clock }) =>
    rows.length ? (
      <section className="card" data-viewings-section={when}>
        <h2 className={`flex items-center gap-2 font-bold ${tone}`}><I className="h-4 w-4" /> {title} <span className="num text-sm font-normal text-slate-400">({rows.length})</span></h2>
        <ul className="mt-2 divide-y divide-slate-100">{rows.map((v) => <Row key={v.id} v={v} when={when} />)}</ul>
      </section>
    ) : null;

  if (!loading && viewings.length === 0)
    return <Empty>لا معاينات بعد. من تبويب «العملاء المهتمون» اضغط «حجز معاينة» على أي عميل، واختر العرض والموعد، ثم أرسل له التأكيد على واتساب.</Empty>;

  return (
    <div className="space-y-4" data-viewings>
      <CalendarSyncCard />
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        {[
          { label: "اليوم", value: g.today.length, sub: g.today[0] ? `الأولى ${timeText(g.today[0].at)}` : "لا معاينات" },
          { label: "خلال أسبوع", value: week + g.today.length, sub: `${g.upcoming.length} قادمة إجمالاً` },
          { label: "مهتمون بعد المعاينة", value: done30.length ? `${Math.round((interested / done30.length) * 100)}%` : "—", sub: `${interested} من ${done30.length} آخر 30 يوماً` },
        ].map((t) => (
          <div key={t.label} className="card min-w-0 max-sm:p-3" data-viewing-tile>
            <div className="truncate text-xs text-slate-500">{t.label}</div>
            <div className="num mt-1 text-[clamp(18px,5.6vw,24px)] font-bold leading-tight">{t.value}</div>
            <div className="mt-0.5 truncate text-[11px] text-slate-400">{t.sub}</div>
          </div>
        ))}
      </div>
      <Section title="بانتظار النتيجة" rows={g.pending} when="pending" tone="text-amber-700" icon={HelpCircle} />
      <Section title="اليوم" rows={g.today} when="today" tone="text-violet-700" icon={CalendarClock} />
      <Section title="القادمة" rows={g.upcoming} when="upcoming" tone="text-ink-900" icon={CalendarPlus} />
      {g.past.length > 0 && (
        showPast ? <Section title="السابقة" rows={g.past.slice(0, 50)} when="past" tone="text-slate-500" icon={CalendarCheck} /> : (
          <button className="w-full rounded-2xl py-3 text-sm font-semibold text-slate-500 ring-1 ring-slate-200 hover:text-ink-900" onClick={() => setShowPast(true)} data-viewings-past>عرض المعاينات السابقة (<span className="num">{g.past.length}</span>)</button>
        )
      )}
      {!g.today.length && !g.upcoming.length && !g.pending.length && <Empty>لا معاينات قادمة. احجز معاينة من بطاقة أي عميل.</Empty>}
      {outcomeOf && <OutcomeModal v={outcomeOf} lead={leadOf(outcomeOf)} onClose={() => setOutcomeOf(null)} />}
      {calOf && <AddToCalendar v={calOf} listings={listings} onClose={() => setCalOf(null)} />}
      {moving && leadOf(moving) && <BookViewing lead={leadOf(moving)!} listings={listings} viewing={moving} onClose={() => setMoving(null)} />}
    </div>
  );
}

/** One line on a client card about their next viewing. */
export function LeadViewingLine({ v }: { v: ViewingRow }) {
  const now = Date.now();
  return (
    <div className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-lg bg-violet-50 px-2.5 py-1 text-xs text-violet-700" data-lead-viewing>
      <CalendarClock className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">معاينة {dayText(v.at, now)} <span className="num">{timeText(v.at)}</span> · {v.listingTitle}</span>
    </div>
  );
}


/* ───────── Phone calendar ───────── */

const placeOf = (listings: ListingRow[], id: string) => { const l = listings.find((x) => x.id === id); return l ? { district: l.district, city: l.city } : undefined; };

/** Saves one viewing as a .ics file: the phone offers to add it to its calendar, with an alert an hour before. */
function downloadIcs(ics: string, name: string) {
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function AddToCalendar({ v, listings, onClose }: { v: Viewing & { id: string }; listings: ListingRow[]; onClose: () => void }) {
  const { cid } = useSession();
  const l = listings.find((x) => x.id === v.listingId);
  const event = viewingEvent(v, placeOf(listings, v.listingId), { alarmMinutes: 60, ...(l?.published ? { link: publicUrl(cid!, l.id) } : {}) });
  return (
    <Modal open title="إضافة الموعد إلى التقويم" onClose={onClose}>
      <div className="space-y-3" data-add-calendar>
        <div className="rounded-2xl bg-violet-50 p-3.5 text-sm text-violet-900 ring-1 ring-violet-100">
          <div className="font-bold">{v.listingTitle}</div>
          <div className="mt-0.5 text-violet-700">{v.leadName} · {dayText(v.at, Date.now())} الساعة <span className="num">{timeText(v.at)}</span></div>
        </div>
        <button className="flex w-full items-center gap-3 rounded-2xl bg-white p-3.5 text-start ring-1 ring-slate-200 transition hover:ring-brand-300" onClick={() => { downloadIcs(buildIcs([event], { name: "معاينات" }), `homen-viewing-${riyadhDay(v.at)}.ics`); onClose(); }} data-cal-ics>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink-900 text-white"><Smartphone className="h-5 w-5" /></span>
          <span><span className="block font-semibold">تقويم الجوال</span><span className="text-xs text-slate-500">آيفون، سامسونج وغيرها — يفتح الموعد لتضيفه بلمسة</span></span>
        </button>
        <a className="flex w-full items-center gap-3 rounded-2xl bg-white p-3.5 text-start ring-1 ring-slate-200 transition hover:ring-brand-300" href={googleCalendarUrl(event)} target="_blank" rel="noreferrer" onClick={onClose} data-cal-google>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1a73e8] text-white"><CalendarPlus className="h-5 w-5" /></span>
          <span><span className="block font-semibold">تقويم Google</span><span className="text-xs text-slate-500">أندرويد أو حساب Google</span></span>
        </a>
        <p className="flex items-center gap-1.5 text-xs text-slate-500"><BellRing className="h-3.5 w-3.5" /> يتضمن جوال العميل ورابط واتساب، وتنبيهاً قبل الموعد بساعة.</p>
      </div>
    </Modal>
  );
}

const newToken = () => { const a = new Uint8Array(32); crypto.getRandomValues(a); const c = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"; return Array.from(a, (x) => c[x % c.length]).join(""); };

/** A private calendar link: the phone subscribes once and every viewing appears and updates by itself. */
function CalendarSyncCard() {
  const { cid, user } = useSession();
  const [feed, setFeed] = useState<{ token: string; scope: "all" | "mine" } | null | undefined>(undefined);
  const [scope, setScope] = useState<"all" | "mine">("all");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!user) return;
    getDocs(query(collection(db, "calendarFeeds"), where("uid", "==", user.uid)))
      .then((s) => { const d = s.docs.find((x) => x.data().cid === cid); setFeed(d ? { token: d.id, scope: d.data().scope } : null); })
      .catch(() => setFeed(null));
  }, [user, cid]);
  const host = location.hostname === "localhost" || location.hostname === "127.0.0.1" ? "homen1.web.app" : location.host;
  const https = feed ? `https://${host}/cal/${feed.token}.ics` : "";
  const webcal = https.replace(/^https:/, "webcal:");
  async function create() {
    setBusy(true);
    setErr(null);
    try {
      const token = newToken();
      await setDoc(doc(db, "calendarFeeds", token), { cid, uid: user!.uid, scope, createdAt: Date.now() });
      setFeed({ token, scope });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function stop() {
    if (!feed || !confirm("إيقاف رابط التقويم؟ ستختفي المعاينات من التقويم المشترك في الجوال.")) return;
    await deleteDoc(doc(db, "calendarFeeds", feed.token)).catch((e) => setErr(errorText(e)));
    setFeed(null);
  }
  if (feed === undefined) return null;
  return (
    <section className="card relative overflow-hidden" data-cal-sync>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-500 text-white shadow-sm"><CalendarCheck2 className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">{feed ? "المعاينات مربوطة بتقويمك" : "اربط المعاينات بتقويم جوالك"}</h2>
          <p className="text-xs text-slate-500">{feed ? <>كل معاينة تُحجز أو تتغير تظهر في التقويم تلقائياً{feed.scope === "mine" ? " (معايناتك فقط)" : ""}.</> : "اشتراك واحد، وكل موعد جديد أو تغيير يصل إلى تقويم الجوال وحده، مع جوال العميل في تفاصيله."}</p>
        </div>
        {!feed && !open && <button className="btn-primary" onClick={() => setOpen(true)} data-cal-start><CalendarCheck2 className="h-4 w-4" /> ربط التقويم</button>}
        {feed && !open && <button className="btn-ghost" onClick={() => setOpen(true)} data-cal-show>طريقة الإضافة</button>}
      </div>
      {open && !feed && (
        <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 fade-in">
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="أي المعاينات">
            {([["all", "كل معاينات المكتب"], ["mine", "معايناتي فقط"]] as const).map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={scope === k} onClick={() => setScope(k)} className={`rounded-xl px-3 py-2.5 text-sm font-semibold ring-1 transition ${scope === k ? "bg-violet-50 text-violet-800 ring-violet-300" : "bg-white text-slate-600 ring-slate-200"}`} data-cal-scope={k}>{label}</button>
            ))}
          </div>
          <ErrorNote text={err} />
          <button className="btn-primary w-full justify-center" disabled={busy} onClick={create} data-cal-create>إنشاء رابط التقويم</button>
        </div>
      )}
      {open && feed && (
        <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 fade-in" data-cal-links>
          <div className="grid gap-2 sm:grid-cols-2">
            <a className="flex items-center gap-3 rounded-2xl bg-ink-900 p-3.5 text-white transition hover:bg-ink-800" href={webcal} data-cal-webcal>
              <Smartphone className="h-5 w-5 shrink-0" />
              <span><span className="block text-sm font-semibold">آيفون وماك</span><span className="text-xs text-white/70">اضغط ثم «اشتراك»</span></span>
            </a>
            <a className="flex items-center gap-3 rounded-2xl bg-[#1a73e8] p-3.5 text-white transition hover:brightness-110" href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noreferrer" data-cal-gsub>
              <CalendarPlus className="h-5 w-5 shrink-0" />
              <span><span className="block text-sm font-semibold">أندرويد (تقويم Google)</span><span className="text-xs text-white/80">يُضاف لحسابك ويظهر في الجوال</span></span>
            </a>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-2 ring-1 ring-slate-200/70">
            <span className="num min-w-0 flex-1 truncate text-xs text-slate-600" dir="ltr" data-cal-url>{https}</span>
            <button className="btn-ghost px-2.5 py-1 text-xs" onClick={() => { navigator.clipboard?.writeText(https).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }}><Copy className="h-3.5 w-3.5" /> {copied ? "نُسخ" : "نسخ"}</button>
          </div>
          <p className="text-xs text-slate-500">الرابط خاص بك، لا تشاركه. يحدّث الجوال التقويم المشترك كل ساعة تقريباً؛ للموعد العاجل استخدم زر «للتقويم» على المعاينة.</p>
          <div className="flex justify-between">
            <button className="text-xs font-semibold text-red-600 hover:underline" onClick={stop} data-cal-stop>إيقاف الرابط</button>
            <button className="text-xs font-semibold text-slate-500 hover:underline" onClick={() => setOpen(false)}>إخفاء</button>
          </div>
        </div>
      )}
    </section>
  );
}
