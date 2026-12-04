import { orderBy, where } from "firebase/firestore";
import { AlertTriangle, ArrowLeft, CalendarClock, CreditCard, Home, KeyRound, LayoutDashboard, MapPin, Pencil, Plus, RefreshCw, SprayCan, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Shell, type NavItem } from "../components/Layout";
import { BarList, SERIES } from "../components/charts";
import { Empty, ErrorNote, Field, Modal, PageHeader } from "../components/ui";
import { call, errorText } from "../lib/firebase";
import { addDays, cancelOutcome, cycleFor, todayRiyadh, type Cleaning, type HostUnit } from "../lib/format";
import { useSession } from "../lib/session";
import { CITIES } from "./Auth";
import { riyal, useHostCollection, type WithId } from "./data";
import { BILLING_LABEL, BeforeAfter, CleaningBadge, KpiBand, weekday } from "./ui";

const HOST_NAV: NavItem[] = [
  { to: "/host", label: "الرئيسية", icon: LayoutDashboard },
  { to: "/host/units", label: "وحداتي", icon: Home },
  { to: "/host/cleanings", label: "التنظيفات والصور", icon: SprayCan },
  { to: "/host/billing", label: "الباقات والدفع", icon: CreditCard },
];

export function HostLayout() {
  const { host } = useSession();
  return <Shell items={HOST_NAV} who={host?.name} sub={host?.email} badge="homeN استضافة" />;
}

/** Package cleanings already used in the cycle that covers `date`. */
export function usedIn(unit: Pick<HostUnit, "cycles">, cleanings: Cleaning[], unitId: string, date: string) {
  const c = cycleFor(unit, date);
  if (!c) return 0;
  return cleanings.filter((x) => x.unitId === unitId && x.billing === "package" && x.status !== "cancelled" && x.date >= c.start && x.date <= c.end).length;
}

/* ───────── Overview ───────── */

export function HostOverview() {
  const { host } = useSession();
  const today = todayRiyadh();
  const { rows: units, loading } = useHostCollection<HostUnit>("units");
  const { rows: cleanings } = useHostCollection<Cleaning>("cleanings", [where("date", ">=", addDays(today, -60)), orderBy("date")]);
  const live = cleanings.filter((c) => c.status !== "cancelled");
  const month = today.slice(0, 7);
  const doneDay = (c: Cleaning) => (c.doneAt ? new Date(c.doneAt + 3 * 3_600_000).toISOString().slice(0, 10) : c.date);
  const doneMonth = live.filter((c) => c.status === "done" && doneDay(c).startsWith(month));
  const next7 = live.filter((c) => c.date >= today && c.date <= addDays(today, 7) && c.status !== "done");
  const unpaid = live.filter((c) => c.status === "awaiting_payment");
  const unpaidSum = unpaid.reduce((a, c) => a + c.price, 0);
  const covered = units.filter((u) => cycleFor(u, today)).length;
  const recent = [...live].filter((c) => c.status === "done").sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 3);
  const noCalendar = units.filter((u) => !u.calendarUrl);
  const syncErrors = units.filter((u) => u.lastError);

  // Cleanings per week, last 8 weeks.
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(today, -7 * (7 - i) - 6)).reverse();
  const perWeek = weeks.map((start) => ({ key: start, label: `أسبوع ${start.slice(5).replace("-", "/")}`, value: live.filter((c) => c.status === "done" && doneDay(c) >= start && doneDay(c) <= addDays(start, 6)).length }));

  if (!loading && units.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title={`أهلاً ${host?.name?.split(" ")[0] || ""}`} subtitle="لنبدأ بإضافة وحدتك الأولى" />
        <div className="card najdi relative overflow-hidden bg-ink-900 text-white">
          <h2 className="text-xl font-bold">ثلاث خطوات وتشتغل</h2>
          <ol className="mt-4 space-y-2 text-sm text-slate-300">
            <li>١. أضف الوحدة وعنوانها وطريقة الدخول.</li>
            <li>٢. الصق رابط تقويم الوحدة (iCal) من Airbnb أو جاذر إن أو Booking.</li>
            <li>٣. اختر باقة شهرية أو ادفع لكل تنظيف — ونحن نكمل الباقي.</li>
          </ol>
          <Link to="/host/units?new=1" className="btn-brand mt-6"><Plus className="h-4 w-4" /> أضف وحدة</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title={`أهلاً ${host?.name?.split(" ")[0] || ""}`} subtitle="ملخص وحداتك وتنظيفاتها" actions={<Link to="/host/units?new=1" className="btn-primary"><Plus className="h-4 w-4" /> وحدة جديدة</Link>} />
      <KpiBand
        items={[
          { label: "الوحدات", value: units.length, sub: `${covered} ضمن باقة` },
          { label: "تنظيفات هذا الشهر", value: doneMonth.length, accent: "text-brand-300", sub: "منجزة" },
          { label: "خلال 7 أيام", value: next7.length, sub: "تنظيف قادم" },
          { label: "بانتظار الدفع", value: riyal(unpaidSum), accent: unpaidSum ? "text-amber-300" : "text-white", sub: `${unpaid.length} تنظيف` },
        ]}
      />

      {(unpaid.length > 0 || noCalendar.length > 0 || syncErrors.length > 0) && (
        <div className="space-y-2">
          {unpaid.length > 0 && (
            <Link to="/host/billing" className="flex items-center justify-between rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
              <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4" /> {unpaid.length} تنظيف لن يُنفّذ قبل الدفع أو الاشتراك في باقة</span>
              <span className="font-semibold">ادفع الآن ←</span>
            </Link>
          )}
          {noCalendar.length > 0 && <Link to="/host/units" className="block rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600 ring-1 ring-slate-200">{noCalendar.length} وحدة بلا تقويم مربوط — لن تُجدول تنظيفاتها تلقائياً.</Link>}
          {syncErrors.length > 0 && <Link to="/host/units" className="block rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">تعذّرت مزامنة تقويم {syncErrors.map((u) => u.name).join("، ")}.</Link>}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <section className="card">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold">التنظيفات القادمة</h2>
            <Link to="/host/cleanings" className="text-sm font-semibold text-brand-700">الكل ←</Link>
          </div>
          <ul className="divide-y divide-slate-100">
            {next7.slice(0, 8).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                <span className="flex items-center gap-3">
                  <span className="w-14 shrink-0 rounded-xl bg-sand-100 py-1.5 text-center">
                    <span className="block text-[10px] text-slate-500">{weekday(c.date)}</span>
                    <span className="num block text-sm font-bold">{c.date.slice(5).replace("-", "/")}</span>
                  </span>
                  <span>
                    <span className="block font-semibold">{c.unitName}</span>
                    <span className="block text-xs text-slate-400">{c.origin === "checkout" ? "بعد خروج الضيف" : "تنظيف لمرة واحدة"} · {BILLING_LABEL[c.billing]}</span>
                  </span>
                </span>
                <CleaningBadge status={c.status} />
              </li>
            ))}
            {next7.length === 0 && <li className="py-3 text-sm text-slate-400">لا تنظيفات خلال الأسبوع القادم</li>}
          </ul>
        </section>
        <section className="card">
          <h2 className="font-bold">التنظيفات المنجزة أسبوعياً</h2>
          <p className="mb-5 mt-0.5 text-xs text-slate-400">آخر 8 أسابيع</p>
          <BarList rows={perWeek} color={SERIES[1]} />
        </section>
      </div>

      <section className="card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-bold">آخر التنظيفات المنجزة</h2>
          <Link to="/host/cleanings?status=done" className="text-sm font-semibold text-brand-700">كل الصور ←</Link>
        </div>
        <div className="space-y-6">
          {recent.map((c) => (
            <div key={c.id}>
              <div className="mb-3 flex items-center justify-between text-sm">
                <span className="font-semibold">{c.unitName} <span className="font-normal text-slate-400">· <span className="num">{c.date}</span></span></span>
                {c.assigneeName && <span className="text-xs text-slate-400">نفّذه {c.assigneeName}</span>}
              </div>
              <BeforeAfter before={c.before} after={c.after} compact />
            </div>
          ))}
          {recent.length === 0 && <p className="text-sm text-slate-400">ستظهر هنا صور قبل وبعد لكل تنظيف منجز.</p>}
        </div>
      </section>
    </div>
  );
}

/* ───────── Units ───────── */

const SOURCES = ["Airbnb", "جاذر إن", "Booking.com", "VRBO", "أخرى"];

export function HostUnits() {
  const today = todayRiyadh();
  const { rows: units, loading } = useHostCollection<HostUnit>("units", [orderBy("createdAt")]);
  const { rows: cleanings } = useHostCollection<Cleaning>("cleanings", [where("date", ">=", addDays(today, -40)), orderBy("date")]);
  const [edit, setEdit] = useState<WithId<HostUnit> | "new" | null>(() => (new URLSearchParams(location.search).get("new") ? "new" : null));

  return (
    <div>
      <PageHeader title="وحداتي" subtitle="اربط تقويم كل وحدة، وتابع باقتها وتنظيفاتها" actions={<button className="btn-primary" onClick={() => setEdit("new")}><Plus className="h-4 w-4" /> وحدة جديدة</button>} />
      {!loading && units.length === 0 && <Empty>لا وحدات بعد. أضف وحدتك الأولى واربط تقويمها.</Empty>}
      <div className="grid gap-4 md:grid-cols-2">
        {units.map((u) => {
          const cyc = cycleFor(u, today);
          const used = usedIn(u, cleanings, u.id, today);
          const next = cleanings.filter((c) => c.unitId === u.id && c.date >= today && c.status !== "cancelled" && c.status !== "done")[0];
          return (
            <div key={u.id} className="card flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link to={`/host/units/${u.id}`} className="block truncate text-lg font-bold hover:text-brand-700">{u.name}</Link>
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-400"><MapPin className="h-3.5 w-3.5" /> {u.city}{u.district ? ` · ${u.district}` : ""} · <span className="num">{u.bedrooms}</span> غرف</div>
                </div>
                <button className="btn-ghost px-2.5" onClick={() => setEdit(u)} aria-label="تعديل"><Pencil className="h-4 w-4" /></button>
              </div>
              <div className="rounded-xl bg-sand-50 p-3 ring-1 ring-sand-100">
                {cyc ? (
                  <>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-saudi-600">{cyc.planName}</span>
                      <span className="text-xs text-slate-500">حتى <span className="num">{cyc.end}</span></span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-saudi-500" style={{ width: `${Math.min(100, (used / Math.max(1, cyc.quota)) * 100)}%` }} /></div>
                    <div className="mt-1.5 text-xs text-slate-500"><span className="num">{used}</span> من <span className="num">{cyc.quota}</span> تنظيفات مستخدمة</div>
                  </>
                ) : (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-500">بدون باقة — الدفع لكل تنظيف</span>
                    <Link to={`/host/billing?unit=${u.id}`} className="font-semibold text-brand-700">اشترك ←</Link>
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className={`flex items-center gap-1.5 ${u.lastError ? "text-red-600" : u.calendarUrl ? "text-saudi-600" : "text-slate-400"}`}>
                  <CalendarClock className="h-3.5 w-3.5" />
                  {u.lastError ? "خطأ في مزامنة التقويم" : u.calendarUrl ? `مربوط${u.calendarSource ? ` · ${u.calendarSource}` : ""}` : "التقويم غير مربوط"}
                </span>
                <span className="text-slate-500">{next ? <>التنظيف القادم <span className="num">{next.date}</span></> : "لا تنظيف قادم"}</span>
              </div>
            </div>
          );
        })}
      </div>
      {edit && <UnitForm unit={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function UnitForm({ unit, onClose }: { unit: WithId<HostUnit> | null; onClose: () => void }) {
  const { host } = useSession();
  const [f, setF] = useState({
    name: unit?.name || "",
    city: unit?.city || host?.city || "الرياض",
    district: unit?.district || "",
    address: unit?.address || "",
    mapUrl: unit?.mapUrl || "",
    accessNotes: unit?.accessNotes || "",
    bedrooms: String(unit?.bedrooms || 1),
    calendarUrl: unit?.calendarUrl || "",
    calendarSource: unit?.calendarSource || "Airbnb",
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const r = await call<unknown, { sync: { error?: string } | null }>("hostSaveUnit")({ ...f, unitId: unit?.id, bedrooms: Number(f.bedrooms) });
      if (r.sync?.error) setErr(`حُفظت الوحدة، لكن تعذّرت قراءة التقويم: ${r.sync.error}`);
      else onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!unit || !confirm(`حذف ${unit.name}؟ تُلغى تنظيفاتها القادمة.`)) return;
    setBusy(true);
    try {
      await call("hostDeleteUnit")({ unitId: unit.id });
      onClose();
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Modal open title={unit ? `تعديل ${unit.name}` : "وحدة جديدة"} onClose={onClose} wide>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2"><Field label="اسم الوحدة"><input className="input" value={f.name} onChange={set("name")} required maxLength={80} placeholder="شقة الملقا ٣" /></Field></div>
          <Field label="غرف النوم"><input className="input num" type="number" min={1} max={20} value={f.bedrooms} onChange={set("bedrooms")} /></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="المدينة"><select className="input" value={f.city} onChange={set("city")}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="الحي"><input className="input" value={f.district} onChange={set("district")} maxLength={60} /></Field>
          <Field label="رابط الموقع (خرائط)"><input className="input num text-start" value={f.mapUrl} onChange={set("mapUrl")} placeholder="https://maps.app.goo.gl/…" /></Field>
        </div>
        <Field label="العنوان التفصيلي"><input className="input" value={f.address} onChange={set("address")} maxLength={200} placeholder="المبنى، الدور، رقم الشقة" /></Field>
        <Field label="طريقة الدخول" hint="رمز الباب أو صندوق المفاتيح — يظهر لعامل التنظيف المكلّف فقط">
          <textarea className="input min-h-[70px]" value={f.accessNotes} onChange={set("accessNotes")} maxLength={500} />
        </Field>
        <div className="rounded-2xl bg-brand-50/60 p-4 ring-1 ring-brand-100">
          <div className="mb-3 flex items-center gap-2 font-semibold text-brand-800"><CalendarClock className="h-4 w-4" /> ربط التقويم</div>
          <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
            <Field label="المنصة"><select className="input" value={f.calendarSource} onChange={set("calendarSource")}>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select></Field>
            <Field label="رابط تصدير التقويم (iCal)" hint="من إعدادات التقويم في المنصة: تصدير التقويم ← نسخ الرابط. ينتهي غالباً بـ .ics">
              <input className="input num text-start" value={f.calendarUrl} onChange={set("calendarUrl")} placeholder="https://www.airbnb.com/calendar/ical/….ics" />
            </Field>
          </div>
        </div>
        <ErrorNote text={err} />
        <div className="flex items-center justify-between gap-2">
          {unit ? <button type="button" className="btn-ghost text-red-600" onClick={remove} disabled={busy}><Trash2 className="h-4 w-4" /> حذف</button> : <span />}
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>إلغاء</button>
            <button className="btn-primary" disabled={busy}>{busy ? "جارٍ الحفظ…" : "حفظ"}</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

export function HostUnitDetail() {
  const { id = "" } = useParams();
  const today = todayRiyadh();
  const { rows: units } = useHostCollection<HostUnit>("units");
  const { rows: cleanings } = useHostCollection<Cleaning>("cleanings", [where("unitId", "==", id), orderBy("date", "desc")], [id]);
  const unit = units.find((u) => u.id === id);
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  if (!unit) return <div className="text-sm text-slate-400">…</div>;
  const cyc = cycleFor(unit, today);
  const used = usedIn(unit, cleanings, id, today);

  async function sync() {
    setSyncing(true);
    setMsg(null);
    try {
      const r = await call<unknown, { created: number; events: number }>("hostSyncNow")({ unitId: id });
      setMsg(`تمت المزامنة: ${r.events} حجز، ${r.created} تنظيف جديد`);
    } catch (e) {
      setMsg(errorText(e));
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-6">
      <Link to="/host/units" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-ink-900"><ArrowLeft className="h-4 w-4 rotate-180" /> وحداتي</Link>
      <PageHeader
        title={unit.name}
        subtitle={`${unit.city}${unit.district ? ` · ${unit.district}` : ""} · ${unit.bedrooms} غرف`}
        actions={<>
          {unit.calendarUrl && <button className="btn-ghost" onClick={sync} disabled={syncing}><RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} /> مزامنة التقويم</button>}
          <button className="btn-ghost" onClick={() => setEdit(true)}><Pencil className="h-4 w-4" /> تعديل</button>
          <Link to={`/host/billing?unit=${id}&once=1`} className="btn-primary">اطلب تنظيفاً</Link>
        </>}
      />
      {msg && <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">{msg}</p>}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card">
          <div className="text-xs text-slate-500">الباقة الحالية</div>
          <div className="mt-1 text-lg font-bold">{cyc ? cyc.planName : "بدون باقة"}</div>
          <div className="mt-1 text-xs text-slate-400">{cyc ? <><span className="num">{used}/{cyc.quota}</span> · حتى <span className="num">{cyc.end}</span></> : <Link to={`/host/billing?unit=${id}`} className="font-semibold text-brand-700">اشترك في باقة ←</Link>}</div>
        </div>
        <div className="card">
          <div className="text-xs text-slate-500">التقويم</div>
          <div className={`mt-1 text-lg font-bold ${unit.lastError ? "text-red-600" : ""}`}>{unit.calendarUrl ? unit.calendarSource || "مربوط" : "غير مربوط"}</div>
          <div className="mt-1 text-xs text-slate-400">{unit.lastError ? unit.lastError : unit.lastSyncAt ? <>آخر مزامنة <span className="num">{new Date(unit.lastSyncAt).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}</span></> : "—"}</div>
        </div>
        <div className="card">
          <div className="flex items-center gap-1.5 text-xs text-slate-500"><KeyRound className="h-3.5 w-3.5" /> الدخول والعنوان</div>
          <div className="mt-1 truncate text-sm">{unit.address || "—"}</div>
          <div className="mt-1 truncate text-xs text-slate-400">{unit.accessNotes || "لا تعليمات دخول"}</div>
        </div>
      </div>
      <section className="space-y-4">
        <h2 className="font-bold">سجل التنظيف</h2>
        {cleanings.length === 0 && <Empty>لا تنظيفات بعد. اربط التقويم أو اطلب تنظيفاً لمرة واحدة.</Empty>}
        {cleanings.map((c) => <CleaningCard key={c.id} c={c} />)}
      </section>
      {edit && <UnitForm unit={unit} onClose={() => setEdit(false)} />}
    </div>
  );
}

export function CleaningCard({ c, showUnit }: { c: WithId<Cleaning>; showUnit?: boolean }) {
  const [open, setOpen] = useState(c.status === "done" || c.status === "in_progress");
  const photos = c.before.length + c.after.length;
  return (
    <div className="card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-14 shrink-0 rounded-xl bg-sand-100 py-1.5 text-center">
            <span className="block text-[10px] text-slate-500">{weekday(c.date)}</span>
            <span className="num block text-sm font-bold">{c.date.slice(5).replace("-", "/")}</span>
          </span>
          <div>
            <div className="font-semibold">{showUnit ? c.unitName : c.origin === "checkout" ? "بعد خروج الضيف" : "تنظيف لمرة واحدة"}</div>
            <div className="text-xs text-slate-400">
              {showUnit && (c.origin === "checkout" ? "بعد خروج الضيف · " : "لمرة واحدة · ")}
              {BILLING_LABEL[c.billing]}{c.price ? <> · <span className="num">{riyal(c.price)}</span></> : null}
              {c.assigneeName ? ` · ${c.assigneeName}` : ""}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <CleaningBadge status={c.status} />
          {c.status === "awaiting_payment" && <Link to={`/host/billing?cleaning=${c.id}`} className="btn-brand px-3 py-1.5 text-xs">ادفع</Link>}
          {(c.status === "scheduled" || c.status === "awaiting_payment") && cancelOutcome(c, Date.now()).allowed && <CancelCleaning c={c} />}
          {photos > 0 && <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setOpen(!open)}>{open ? "إخفاء الصور" : `الصور (${photos})`}</button>}
        </div>
      </div>
      {open && photos > 0 && <div className="mt-4 border-t border-slate-100 pt-4"><BeforeAfter before={c.before} after={c.after} /></div>}
      {c.status === "cancelled" && <CancelNote c={c} />}
      {c.staffNotes && c.cancelledBy !== "calendar" && <p className="mt-3 rounded-xl bg-sand-50 px-3 py-2 text-sm text-slate-600">ملاحظة الفريق: {c.staffNotes}</p>}
    </div>
  );
}

const deadlineText = (ms: number) =>
  new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { timeZone: "Asia/Riyadh", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(ms);

/** Cancel with the outcome spelled out first (terms §4: free until 24 hours before). */
function CancelCleaning({ c }: { c: WithId<Cleaning> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const out = cancelOutcome(c, Date.now());
  if (!out.allowed) return null;
  const text = {
    nothing_due: "لم يُدفع هذا التنظيف بعد، فلن يُحتسب عليك شيء.",
    quota_back: "الإلغاء مجاني: يعود هذا التنظيف إلى رصيد باقتك لهذا الشهر.",
    refund: <>الإلغاء مجاني: يُسترجع <b className="num">{riyal(out.refund)}</b> إلى وسيلة الدفع نفسها خلال 5–14 يوم عمل.</>,
    counts: "مضى موعد الإلغاء المجاني، فسيُحتسب هذا التنظيف من باقتك.",
    no_refund: <>مضى موعد الإلغاء المجاني، فلن يُسترجع مبلغ التنظيف (<span className="num">{riyal(c.price)}</span>).</>,
  }[out.effect];
  async function go() {
    setBusy(true);
    setErr(null);
    try { await call("hostCancelCleaning")({ cleaningId: c.id }); setOpen(false); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <>
      <button className="btn-ghost px-3 py-1.5 text-xs text-red-600" onClick={() => setOpen(true)}>إلغاء</button>
      <Modal open={open} title="إلغاء التنظيف" onClose={() => setOpen(false)}>
        <div className="space-y-4">
          <p className="text-sm text-slate-600">{c.unitName} · <span className="num">{c.date}</span></p>
          <p className={`rounded-xl px-4 py-3 text-sm leading-7 ${out.free ? "bg-saudi-50 text-saudi-700" : "bg-amber-50 text-amber-800"}`}>{text}</p>
          {out.free && out.effect !== "nothing_due" && <p className="text-xs text-slate-500">الإلغاء المجاني متاح حتى {deadlineText(out.deadline)}.</p>}
          {c.origin === "checkout" && <p className="text-xs text-slate-500">إن بقي الحجز في التقويم فلن يُنشأ التنظيف مرة أخرى؛ احجز تنظيفاً لمرة واحدة إن احتجته.</p>}
          <ErrorNote text={err} />
          <div className="flex gap-2">
            <button className="btn-primary bg-red-600 hover:bg-red-700" disabled={busy} onClick={go}>تأكيد الإلغاء</button>
            <button className="btn-ghost" onClick={() => setOpen(false)}>تراجع</button>
          </div>
        </div>
      </Modal>
    </>
  );
}

function CancelNote({ c }: { c: WithId<Cleaning> }) {
  const r = c.refund;
  let t: React.ReactNode = c.cancelledBy === "calendar" ? "أُلغي لأن الحجز أُلغي أو تغيّر في التقويم" : "ألغيته أنت";
  if (r?.status === "refunded") t = <>{t} · استُرجع <span className="num">{riyal(r.amount)}</span> إلى وسيلة الدفع</>;
  else if (r) t = <>{t} · استرجاع <span className="num">{riyal(r.amount)}</span> قيد المعالجة</>;
  else if (c.lateCancel && c.billing === "package") t = <>{t} · بعد موعد الإلغاء المجاني، فاحتُسب من الباقة</>;
  else if (c.lateCancel && c.billing === "paid") t = <>{t} · بعد موعد الإلغاء المجاني، فلا استرجاع</>;
  else if (c.billing === "package") t = <>{t} · عاد إلى رصيد الباقة</>;
  return <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">{t}</p>;
}

export function HostCleanings() {
  const params = new URLSearchParams(location.search);
  const [status, setStatus] = useState(params.get("status") || "all");
  const [unitId, setUnitId] = useState("all");
  const { rows: units } = useHostCollection<HostUnit>("units");
  const { rows } = useHostCollection<Cleaning>("cleanings", [orderBy("date", "desc")]);
  const list = useMemo(() => rows.filter((c) => (status === "all" || c.status === status) && (unitId === "all" || c.unitId === unitId)).slice(0, 100), [rows, status, unitId]);
  return (
    <div className="space-y-4">
      <PageHeader title="التنظيفات والصور" subtitle="كل تنظيف مع صوره قبل وبعد" />
      <div className="flex flex-wrap gap-2">
        <select className="input w-auto" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
          <option value="all">كل الوحدات</option>
          {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">كل الحالات</option>
          <option value="scheduled">مجدول</option>
          <option value="in_progress">قيد التنفيذ</option>
          <option value="done">منجز</option>
          <option value="awaiting_payment">بانتظار الدفع</option>
          <option value="cancelled">ملغى</option>
        </select>
      </div>
      {list.length === 0 && <Empty>لا تنظيفات مطابقة</Empty>}
      {list.map((c) => <CleaningCard key={c.id} c={c} showUnit />)}
    </div>
  );
}
