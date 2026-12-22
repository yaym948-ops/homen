import { doc, onSnapshot, orderBy, where } from "firebase/firestore";
import { ref, uploadBytes } from "firebase/storage";
import { ArrowRight, Camera, CheckCircle2, KeyRound, Loader2, LogOut, MapPin, Phone, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Outlet, useParams } from "react-router-dom";
import { Logo } from "../components/Logo";
import { ErrorNote } from "../components/ui";
import { call, db, errorText } from "../lib/firebase";
import { storage } from "../lib/storage";
import { addDays, todayRiyadh, type Cleaning, phoneText } from "../lib/format";
import { useSession } from "../lib/session";
import { safeHref } from "../../../functions/src/core/safeurl";
import { useGroup, type WithId } from "./data";
import { BeforeAfter, CleaningBadge, weekday } from "./ui";

/** The cleaners' app: phone-first, one task at a time. */
export function OpsLayout() {
  const { opStaff, logout } = useSession();
  return (
    <div className="min-h-screen bg-sand-50">
      <header className="sticky top-0 z-30 flex items-center justify-between bg-ink-900 px-4 py-3 text-white">
        <Link to="/ops" className="flex items-center gap-2"><Logo size="text-xl" tone="light" /><span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-bold text-brand-200">التشغيل</span></Link>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-slate-300 sm:inline">{opStaff?.name}</span>
          <button onClick={logout} className="rounded-lg p-2 text-slate-300 hover:bg-white/10" aria-label="تسجيل الخروج"><LogOut className="h-4 w-4" /></button>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-5"><Outlet /></main>
    </div>
  );
}

/** hosts/{hostId}/cleanings/{id} → /ops/{hostId}/{id}; companies/{cid}/cleanings/{id} → /ops/c/{cid}/{id} */
const linkOf = (c: { path: string }) => {
  const [root, owner, , id] = c.path.split("/");
  return root === "companies" ? `/ops/c/${owner}/${id}` : `/ops/${owner}/${id}`;
};
const originLabel = (c: Cleaning) =>
  c.kind === "maintenance" ? `صيانة: ${c.title || ""}` : c.origin === "contract" ? "زيارة عقد شهري" : c.origin === "checkout" ? "بعد خروج ضيف" : "طلب مباشر";

export function OpsList() {
  const { opStaff } = useSession();
  const today = todayRiyadh();
  const [tab, setTab] = useState<"today" | "next" | "done">("today");
  const { rows, loading, error } = useGroup<Cleaning>("cleanings", [where("operatorId", "==", opStaff?.operatorId || "-"), where("date", ">=", addDays(today, -7)), orderBy("date")], [opStaff?.operatorId]);
  const live = rows.filter((c) => c.status !== "cancelled" && c.status !== "awaiting_payment");
  const lists = {
    today: live.filter((c) => (c.date <= today && c.status !== "done") || (c.date === today && c.status === "done")),
    next: live.filter((c) => c.date > today && c.status !== "done"),
    done: live.filter((c) => c.status === "done").reverse(),
  };
  const list = lists[tab];
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">المهام</h1>
        <p className="text-sm text-slate-500">{weekday(today)} <span className="num">{today}</span></p>
      </div>
      <div className="grid grid-cols-3 rounded-xl bg-white p-1 text-sm font-semibold shadow-soft">
        {([["today", "اليوم"], ["next", "القادمة"], ["done", "المنجزة"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-lg py-2 ${tab === k ? "bg-ink-900 text-white" : "text-slate-500"}`}>
            {l} <span className="num text-xs opacity-70">{lists[k].length}</span>
          </button>
        ))}
      </div>
      <ErrorNote text={error} />
      {loading && <div className="py-10 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-400" /></div>}
      {!loading && list.length === 0 && <p className="rounded-2xl bg-white p-8 text-center text-sm text-slate-400">لا مهام هنا</p>}
      <ul className="space-y-3">
        {list.map((c) => {
          return (
            <li key={c.path}>
              <Link to={linkOf(c)} className="block rounded-2xl bg-white p-4 shadow-soft ring-1 ring-slate-100 transition active:scale-[0.99]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-bold">{c.unitName}</div>
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3.5 w-3.5" /> {c.city}{c.address ? ` · ${c.address}` : ""}</div>
                  </div>
                  <CleaningBadge status={c.status} />
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                  <span className={c.kind === "maintenance" ? "font-semibold text-violet-700" : ""}>{weekday(c.date)} <span className="num">{c.date}</span> · {originLabel(c)}</span>
                  <span className="num">📷 {c.before.length + c.after.length}</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Phone photos are large; resize to 1600px JPEG before upload. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return await new Promise((res) => canvas.toBlob((b) => res(b || file), "image/jpeg", 0.82));
  } catch {
    return file;
  }
}

export function OpsTask() {
  const { hostId = "", companyId = "", id = "" } = useParams();
  const scope = companyId ? { companyId } : { hostId };
  const prefix = companyId ? `jobs/${companyId}/${id}` : `cleanings/${hostId}/${id}`;
  const maintenance = (c0: Cleaning | null) => c0?.kind === "maintenance";
  const [parts, setParts] = useState({ amount: "", note: "" });
  const [c, setC] = useState<WithId<Cleaning> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  useEffect(
    () => onSnapshot(companyId ? doc(db, "companies", companyId, "cleanings", id) : doc(db, "hosts", hostId, "cleanings", id), (s) => setC(s.exists() ? { ...(s.data() as Cleaning), id: s.id } : null), (e) => setErr(e.message)),
    [hostId, companyId, id],
  );

  async function act(name: string, fn: () => Promise<unknown>) {
    setErr(null);
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(null);
    }
  }
  const upload = (phase: "before" | "after") => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 10);
    e.target.value = "";
    if (!files.length) return;
    await act(phase, async () => {
      const paths: string[] = [];
      for (const [i, f] of files.entries()) {
        const p = `${prefix}/${phase}/${Date.now()}-${i}.jpg`;
        await uploadBytes(ref(storage, p), await shrink(f), { contentType: "image/jpeg" });
        paths.push(p);
      }
      await call("opAddPhotos")({ ...scope, cleaningId: id, phase, paths });
    });
  };

  if (!c) return <div className="py-10 text-center">{err ? <ErrorNote text={err} /> : <Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-400" />}</div>;
  const working = c.status === "in_progress";
  const PhotoButton = ({ phase, label }: { phase: "before" | "after"; label: string }) => (
    <label className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed py-5 font-semibold ${phase === "after" ? "border-saudi-300 text-saudi-600" : "border-brand-300 text-brand-700"} ${busy ? "pointer-events-none opacity-50" : ""}`}>
      {busy === phase ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />} {label}
      <input type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={upload(phase)} />
    </label>
  );

  return (
    <div className="space-y-4">
      <Link to="/ops" className="inline-flex items-center gap-1 text-sm text-slate-500"><ArrowRight className="h-4 w-4" /> المهام</Link>
      <div className="rounded-2xl bg-white p-5 shadow-soft">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">{c.unitName}</h1>
            <p className="text-sm text-slate-500">{weekday(c.date)} <span className="num">{c.date}</span> · {originLabel(c)}</p>
          </div>
          <CleaningBadge status={c.status} />
        </div>
        <div className="mt-4 space-y-2 text-sm">
          <div className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> <span>{c.city}{c.address ? ` · ${c.address}` : ""}{safeHref(c.mapUrl) && <> · <a href={safeHref(c.mapUrl)} target="_blank" rel="noreferrer" className="font-semibold text-brand-700">افتح الخريطة</a></>}</span></div>
          {c.accessNotes && <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-amber-900"><KeyRound className="mt-0.5 h-4 w-4 shrink-0" /> <span className="whitespace-pre-line">{c.accessNotes}</span></div>}
          {c.description && <p className="rounded-xl bg-violet-50 p-3 leading-6 text-violet-900">{c.description}</p>}
          <div className="flex items-center gap-2"><Phone className="h-4 w-4 text-slate-400" /> {c.hostName} · <a href={`tel:+${c.hostPhone}`} className="tap num font-semibold text-brand-700" dir="ltr">{phoneText(c.hostPhone)}</a></div>
        </div>
      </div>

      <ErrorNote text={err} />

      {c.status === "scheduled" && (
        <button className="btn-primary w-full py-4 text-base" disabled={!!busy} onClick={() => act("start", () => call("opStartCleaning")({ ...scope, cleaningId: id }))}>
          {busy === "start" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Play className="h-5 w-5" />} {maintenance(c) ? "ابدأ الصيانة" : "ابدأ التنظيف"}
        </button>
      )}

      {(working || c.status === "done") && (
        <div className="space-y-4 rounded-2xl bg-white p-5 shadow-soft">
          {working && (
            <div className="grid grid-cols-2 gap-3">
              <PhotoButton phase="before" label="صور قبل" />
              <PhotoButton phase="after" label="صور بعد" />
            </div>
          )}
          <BeforeAfter before={c.before} after={c.after} compact />
        </div>
      )}

      {working && maintenance(c) && (
        <div className="space-y-3 rounded-2xl bg-white p-5 shadow-soft">
          <h2 className="font-bold">قطع الغيار</h2>
          {c.parts && (
            <p className={`rounded-xl p-3 text-sm ${c.parts.status === "proposed" ? "bg-amber-50 text-amber-900" : c.parts.status === "paid" ? "bg-saudi-50 text-saudi-700" : "bg-slate-50 text-slate-600"}`}>
              {c.parts.note} — <span className="num font-bold">{(c.parts.amount / 100).toLocaleString("en")} ر.س</span> · {{ proposed: "بانتظار موافقة الشركة", paid: "وافقت الشركة ودفعت — ركّبها", rejected: "رفضتها الشركة" }[c.parts.status]}
            </p>
          )}
          {c.parts?.status !== "paid" && c.parts?.status !== "proposed" && (
            <div className="space-y-2">
              <input className="input" placeholder="القطع المطلوبة (مثلاً: خلاط مغسلة + وصلة)" value={parts.note} onChange={(e) => setParts({ ...parts, note: e.target.value })} maxLength={300} />
              <div className="flex gap-2">
                <input className="input num text-start" inputMode="decimal" placeholder="السعر بالريال" value={parts.amount} onChange={(e) => setParts({ ...parts, amount: e.target.value })} />
                <button className="btn-ghost shrink-0" disabled={!!busy || !parts.note || !(Number(parts.amount) > 0)} onClick={() => act("parts", () => call("opQuoteParts")({ ...scope, cleaningId: id, amount: Math.round(Number(parts.amount) * 100), note: parts.note }))}>أرسل للموافقة</button>
              </div>
              <p className="text-xs text-slate-400">لا تركّب القطع قبل أن تظهر «وافقت الشركة ودفعت».</p>
            </div>
          )}
        </div>
      )}

      {working && (
        <div className="space-y-3 rounded-2xl bg-white p-5 shadow-soft">
          <textarea className="input min-h-[80px]" placeholder={companyId ? "ملاحظات للشركة (اختياري): ما أُنجز، ملاحظات على الوحدة…" : "ملاحظات للمضيف (اختياري): أغراض ناقصة، أعطال…"} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
          <button className="btn-saudi w-full py-4 text-base" disabled={!!busy || !c.before.length || !c.after.length || c.parts?.status === "proposed"} onClick={() => act("done", () => call("opCompleteCleaning")({ ...scope, cleaningId: id, notes }))}>
            {busy === "done" ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />} {companyId ? "تمت المهمة — أرسل الصور للشركة" : "تم التنظيف — أرسل الصور للمضيف"}
          </button>
          {(!c.before.length || !c.after.length) && <p className="text-center text-xs text-slate-400">أرفق صورة واحدة على الأقل قبل وبعد</p>}
        </div>
      )}

      {c.status === "done" && <p className="rounded-2xl bg-saudi-50 p-4 text-center text-sm font-semibold text-saudi-600">{companyId ? "أُنجزت المهمة ووصلت الصور للشركة ✓" : "أُنجزت المهمة ووصلت الصور للمضيف ✓"}</p>}
    </div>
  );
}
