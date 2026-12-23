import { DocsPanel } from "../components/DocsPanel";
import { addDoc, collection, doc, orderBy, updateDoc, writeBatch, type DocumentReference } from "firebase/firestore";
import { digitsOnly, shortAddress } from "../../../functions/src/core/ejarsheet";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Building, Building2, Check, ClipboardPaste, Layers, ListOrdered, Loader2, MapPin, Minus, Plus, Trash2 } from "lucide-react";
import { ErrorNote, Field, Modal } from "../components/ui";
import { db, errorText } from "../lib/firebase";
import { canAddUnits, normalizePhone, type Property, type Unit } from "../lib/format";
import type { OwnerAccount } from "../../../functions/src/core/statement";
import { cleanMapUrl } from "../../../functions/src/core/maplink";
import { syncOwnerPortal } from "../lib/ownerPortal";
import { useSession } from "../lib/session";
import { useCompanyCollection } from "../lib/hooks";
import { MAX_BULK_PROPERTIES, MAX_BULK_UNITS, MAX_CUSTOM_KINDS, allKinds, cleanKind, isBuiltInKind, kindOfName, layoutCount, parsePropertyLines, unitNames, type PropertyRow, type UnitLayout } from "../../../functions/src/core/bulk";
import { SAUDI_CITIES } from "../../../functions/src/core/broker";

/** Short code for the landing page URL: easy to type, no look-alike letters. */
export function newCode(): string {
  const a = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => a[b % a.length]).join("");
}

// ---------------------------------------------------------------- shared bits

/** Who owns the property: an owner from the list, a new one typed in place, or none (the office's own). */
export interface OwnerChoice { id: string; name: string; phone: string }
export const NO_OWNER: OwnerChoice = { id: "", name: "", phone: "" };

export function OwnerPicker({ value, onChange }: { value: OwnerChoice; onChange: (v: OwnerChoice) => void }) {
  const { rows, loading } = useCompanyCollection<OwnerAccount>("owners");
  const owners = [...rows].sort((a, b) => a.name.localeCompare(b.name, "ar"));
  // No owners yet: start with the new-owner fields, since the owner comes before the property.
  const [primed, setPrimed] = useState(false);
  useEffect(() => {
    if (loading || primed) return;
    setPrimed(true);
    if (!owners.length && !value.id) onChange({ ...value, id: "new" });
  }, [loading, primed, owners.length, value, onChange]);
  return (
    <div className="space-y-3" data-owner-picker>
      <Field label="المالك" hint={owners.length ? "يصله كشف شهري بإيجارات هذا العقار" : "لا يوجد ملاك بعد: أضفه هنا مباشرة"}>
        <select className="input" value={value.id} onChange={(e) => onChange({ ...value, id: e.target.value })} data-prop-owner>
          <option value="">بدون مالك (عقار المكتب)</option>
          {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          <option value="new">+ مالك جديد…</option>
        </select>
      </Field>
      {value.id === "new" && (
        <div className="grid grid-cols-1 gap-3 border-s-2 border-ink-950 ps-3 sm:grid-cols-2 dark:border-white/60" data-new-owner>
          <Field label="اسم المالك"><input className="input" value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} required maxLength={100} data-new-owner-name /></Field>
          <Field label="جواله (واتساب)"><input className="input num text-start" inputMode="tel" value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value })} required placeholder="05xxxxxxxx" data-new-owner-phone /></Field>
        </div>
      )}
    </div>
  );
}

/** The owner id to store; creates the owner first when one was typed in. Throws a readable error. */
export async function resolveOwner(cid: string, c: OwnerChoice): Promise<string> {
  if (c.id !== "new") return c.id;
  const phone = normalizePhone(c.phone);
  if (!c.name.trim()) throw new Error("اكتب اسم المالك");
  if (!phone) throw new Error("رقم جوال المالك غير صحيح");
  const data: OwnerAccount = { name: c.name.trim().slice(0, 100), phone, iban: "", managementFeePct: 5, createdAt: Date.now() };
  return (await addDoc(collection(db, "companies", cid, "owners"), data)).id;
}

/** A maps link for the building: pasted link, a shared «Dropped pin» message, or coordinates. */
export function MapLinkField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const clean = cleanMapUrl(value);
  async function paste() {
    try { const t = await navigator.clipboard.readText(); if (t) onChange(t.trim()); } catch { /* the field still takes a paste */ }
  }
  return (
    <Field label="رابط الموقع (اختياري)" hint={clean === null ? "لم نجد رابطاً في النص. انسخ رابط المشاركة من خرائط Google أو Apple، أو الإحداثيات." : "من «مشاركة» في خرائط Google أو Apple، أو الإحداثيات مثل 24.71, 46.67"}>
      <div className="flex gap-2">
        <input className={`input num min-w-0 flex-1 text-start ${clean === null ? "border-red-400" : ""}`} inputMode="url" value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://maps.app.goo.gl/…" data-prop-map />
        <button type="button" className="btn-ghost shrink-0 px-3" onClick={paste} aria-label="لصق الرابط" data-prop-map-paste><ClipboardPaste className="h-4 w-4" /> لصق</button>
        {clean ? <a href={clean} target="_blank" rel="noreferrer" className="btn-ghost shrink-0 px-3" aria-label="تجربة الرابط" data-prop-map-try><MapPin className="h-4 w-4" /></a> : null}
      </div>
    </Field>
  );
}

/**
 * Unit kinds: the built-in ones plus any the office has used (معرض، شاليه، ورشة…). A kind that
 * isn't known yet is saved the first time units of it are added, and offered from then on.
 */
export function useUnitKinds() {
  const { cid } = useSession();
  const { rows } = useCompanyCollection<{ name: string; createdAt: number }>("unitKinds", [orderBy("createdAt")]);
  const custom = rows.map((r) => r.name);
  const kinds = allKinds(custom);
  async function remember(list: string[]) {
    const fresh = [...new Set(list.map(cleanKind))].filter((k) => k && !isBuiltInKind(k) && !kinds.includes(k));
    for (const name of fresh.slice(0, Math.max(0, MAX_CUSTOM_KINDS - custom.length))) {
      await addDoc(collection(db, "companies", cid, "unitKinds"), { name, createdAt: Date.now() }).catch(() => undefined);
    }
  }
  return { kinds, custom, remember };
}

/** The kind chips, plus «نوع آخر» to type one the system doesn't have. */
function KindPicker({ value, onChange, kinds }: { value: string; onChange: (k: string) => void; kinds: string[] }) {
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const isNew = !!value && !kinds.includes(value);
  const take = () => { const k = cleanKind(text); if (k) { onChange(k); setTyping(false); setText(""); } };
  const chip = (on: boolean) => `rounded px-3.5 py-1.5 text-sm font-semibold ring-1 transition ${on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-300"}`;
  return (
    <div className="flex flex-wrap gap-1.5" data-kind-picker>
      {kinds.map((k) => (
        <button key={k} type="button" onClick={() => onChange(k)} data-unit-kind={k} className={chip(value === k)}>{k}</button>
      ))}
      {isNew && <button type="button" className={chip(true)} data-unit-kind={value}>{value} <span className="ms-1 rounded-full bg-white/15 px-1.5 text-[10px]">جديد</span></button>}
      {typing ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-white py-0.5 pe-0.5 ps-3 ring-1 ring-brand-300">
          <input autoFocus className="w-28 bg-transparent text-sm outline-none" value={text} onChange={(e) => setText(e.target.value)} maxLength={20} placeholder="مثل: معرض" aria-label="نوع جديد"
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); take(); } if (e.key === "Escape") setTyping(false); }} data-unit-kind-input />
          <button type="button" className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-white disabled:opacity-40" disabled={!cleanKind(text)} onClick={take} aria-label="اعتماد النوع" data-unit-kind-ok><Check className="h-4 w-4" /></button>
        </span>
      ) : (
        <button type="button" onClick={() => setTyping(true)} className="inline-flex items-center gap-1 rounded border border-dashed border-brand-300 px-3 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-50" data-unit-kind-new><Plus className="h-3.5 w-3.5" /> نوع آخر</button>
      )}
    </div>
  );
}

interface UnitSpec { kind: string; by: "seq" | "floor"; count: number; start: number; floors: number; perFloor: number; ground: boolean; mode: Unit["mode"]; area: string; bedrooms: string }
const SPEC0: UnitSpec = { kind: "شقة", by: "seq", count: 4, start: 1, floors: 3, perFloor: 2, ground: false, mode: "long", area: "", bedrooms: "" };
const layoutOf = (s: UnitSpec): UnitLayout => (s.by === "seq" ? { by: "seq", count: s.count, start: s.start } : { by: "floor", floors: s.floors, perFloor: s.perFloor, ground: s.ground });

function unitDoc(propertyId: string, name: string, s: Pick<UnitSpec, "mode" | "area" | "bedrooms">): Unit {
  return {
    propertyId, name, code: newCode(), mode: s.mode, status: "vacant",
    ...(Number(s.area) > 0 ? { areaSqm: Number(s.area) } : {}),
    ...(Number(s.bedrooms) > 0 ? { bedrooms: Number(s.bedrooms) } : {}),
  };
}

/** Writes in Firestore batches of 400 (the limit is 500 writes). Units go after their property. */
async function writeAll(writes: [DocumentReference, object][], onProgress: (done: number) => void) {
  for (let i = 0; i < writes.length; i += 400) {
    const b = writeBatch(db);
    for (const [ref, data] of writes.slice(i, i + 400)) b.set(ref, data);
    await b.commit();
    onProgress(Math.min(writes.length, i + 400));
  }
}

/** Units on the page now: the company counter is kept by a function and can lag behind. */
let knownUnits = 0;
function useUnitRoom(adding: number) {
  const { company, profile } = useSession();
  const sub = company?.subscription;
  const have = Math.max(knownUnits, company?.unitCount ?? 0);
  const room = sub?.maxUnits == null ? Infinity : Math.max(0, sub.maxUnits - have);
  return { ok: adding === 0 || canAddUnits(sub, have, adding), room, plan: sub?.planName, admin: profile?.role === "admin" };
}

function PlanNote({ adding }: { adding: number }) {
  const r = useUnitRoom(adding);
  if (r.ok) return null;
  return (
    <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800" data-bulk-limit>
      باقتك ({r.plan}) تتسع لـ <span className="num">{r.room}</span> وحدة إضافية فقط، وأنت تضيف <span className="num">{adding}</span>.{" "}
      {r.admin ? <Link to="/subscription" className="font-bold underline">رقِّ الباقة</Link> : "اطلب من مدير الحساب ترقية الباقة."}
    </div>
  );
}

function Stepper({ label, value, onChange, min = 0, max = 999, testid }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; testid?: string }) {
  const set = (n: number) => onChange(Math.min(max, Math.max(min, Number.isFinite(n) ? Math.round(n) : min)));
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="flex items-center rounded-xl border border-slate-200 bg-white">
        <button type="button" className="p-2.5 text-slate-500 hover:text-brand-700 disabled:opacity-30" onClick={() => set(value + 1)} disabled={value >= max} aria-label={`زيادة ${label}`}><Plus className="h-4 w-4" /></button>
        <input className="num w-full min-w-0 bg-transparent text-center text-base font-bold outline-none" inputMode="numeric" value={value} onChange={(e) => set(Number(e.target.value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))))} data-step={testid} />
        <button type="button" className="p-2.5 text-slate-500 hover:text-brand-700 disabled:opacity-30" onClick={() => set(value - 1)} disabled={value <= min} aria-label={`إنقاص ${label}`}><Minus className="h-4 w-4" /></button>
      </div>
    </label>
  );
}

function Segmented<T extends string>({ value, onChange, options, name }: { value: T; onChange: (v: T) => void; options: [T, string, React.ReactNode?][]; name: string }) {
  return (
    <div className="grid rounded-2xl bg-slate-100 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="radiogroup">
      {options.map(([v, l, icon]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} data-seg={`${name}:${v}`}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-sm font-semibold transition ${value === v ? "bg-white text-ink-900 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
          {icon}{l}
        </button>
      ))}
    </div>
  );
}

/** Kind, numbering and shared details for many units, with a drawing of what will be made. */
function UnitsBuilder({ spec, set, taken = [], kinds }: { spec: UnitSpec; set: (s: UnitSpec) => void; taken?: string[]; kinds: string[] }) {
  const names = useMemo(() => unitNames(spec.kind, layoutOf(spec), taken), [spec, taken]);
  return (
    <div className="space-y-3" data-units-builder>
      <div>
        <span className="label">نوع الوحدات</span>
        <KindPicker value={spec.kind} onChange={(kind) => set({ ...spec, kind })} kinds={kinds} />
      </div>
      <Segmented name="by" value={spec.by} onChange={(by) => set({ ...spec, by })} options={[["seq", "ترقيم متسلسل", <ListOrdered key="i" className="h-4 w-4" />], ["floor", "حسب الأدوار", <Layers key="i" className="h-4 w-4" />]]} />
      {spec.by === "seq" ? (
        <div className="grid grid-cols-2 gap-3">
          <Stepper label="عدد الوحدات" value={spec.count} onChange={(count) => set({ ...spec, count })} min={1} max={MAX_BULK_UNITS} testid="count" />
          <Stepper label="يبدأ الترقيم من" value={spec.start} onChange={(start) => set({ ...spec, start })} max={9999} testid="start" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Stepper label="عدد الأدوار" value={spec.floors} onChange={(floors) => set({ ...spec, floors })} min={1} max={60} testid="floors" />
            <Stepper label="وحدات كل دور" value={spec.perFloor} onChange={(perFloor) => set({ ...spec, perFloor })} min={1} max={30} testid="per-floor" />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={spec.ground} onChange={(e) => set({ ...spec, ground: e.target.checked })} data-ground /> فيه دور أرضي (G1، G2…)</label>
        </>
      )}
      <Preview spec={spec} names={names} skipped={layoutCount(layoutOf(spec)) - names.length} />
      <details className="rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200/70">
        <summary className="cursor-pointer text-sm font-semibold text-slate-600">تفاصيل مشتركة لكل الوحدات (اختياري)</summary>
        <div className="mt-3 grid grid-cols-3 gap-3 pb-1">
          <Field label="الإيجار">
            <select className="input" value={spec.mode} onChange={(e) => set({ ...spec, mode: e.target.value as Unit["mode"] })} data-unit-mode>
              <option value="long">طويل</option><option value="short">يومي</option>
            </select>
          </Field>
          <Field label="المساحة م²"><input className="input num" type="number" min={0} value={spec.area} onChange={(e) => set({ ...spec, area: e.target.value })} /></Field>
          <Field label="غرف النوم"><input className="input num" type="number" min={0} value={spec.bedrooms} onChange={(e) => set({ ...spec, bedrooms: e.target.value })} /></Field>
        </div>
      </details>
    </div>
  );
}

/** By floor: a little building, top floor on top. In sequence: the names as tiles. */
function Preview({ spec, names, skipped }: { spec: UnitSpec; names: string[]; skipped: number }) {
  const short = (n: string) => n.replace(spec.kind + " ", "");
  const floors = useMemo(() => {
    if (spec.by !== "floor") return [];
    const m = new Map<string, string[]>();
    for (const n of names) { const s = short(n); const f = s.startsWith("G") ? "G" : String(Math.floor(Number(s) / 100)); m.set(f, [...(m.get(f) ?? []), s]); }
    return [...m.entries()].sort((a, b) => (b[0] === "G" ? -1 : a[0] === "G" ? 1 : Number(b[0]) - Number(a[0])));
  }, [names, spec.by]);
  const SHOW = 8;
  return (
    <div className="rounded-2xl bg-sky-50 p-3 ring-1 ring-sky-100 dark:from-white/5 dark:to-transparent dark:ring-white/10" data-units-preview={names.length}>
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-600">سيُضاف <span className="num text-sm font-bold text-ink-900 dark:text-white">{names.length}</span> وحدة</span>
        {skipped > 0 && <span className="text-amber-700" data-units-skipped>تخطّينا <span className="num">{skipped}</span> اسماً موجوداً</span>}
      </div>
      {spec.by === "floor" ? (
        <div className="mx-auto max-w-xs">
          <div className="mx-auto h-2 w-1/2 rounded-t-lg bg-slate-300/70" aria-hidden="true" />
          <div className="space-y-1 rounded-t-md border-x-4 border-t-4 border-slate-300/70 bg-white p-1.5 dark:bg-ink-900">
            {floors.slice(0, SHOW).map(([f, us]) => (
              <div key={f} className="flex items-center gap-1.5">
                <span className="num w-5 shrink-0 text-center text-[10px] font-bold text-slate-400">{f}</span>
                <div className="grid flex-1 gap-1" style={{ gridTemplateColumns: `repeat(${Math.min(us.length, 10)}, minmax(0, 1fr))` }}>
                  {us.slice(0, 10).map((u) => <span key={u} className="num truncate rounded bg-sky-100 py-1 text-center text-[10px] font-semibold text-sky-900 dark:bg-sky-900/40 dark:text-sky-100">{u}</span>)}
                </div>
              </div>
            ))}
            {floors.length > SHOW && <p className="text-center text-[10px] text-slate-400">… و<span className="num">{floors.length - SHOW}</span> أدوار أخرى</p>}
          </div>
          <div className="h-1.5 rounded-b bg-slate-400/60" aria-hidden="true" />
        </div>
      ) : (
        <div className="flex flex-wrap gap-1">
          {names.slice(0, 24).map((n) => <span key={n} className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-ink-900 dark:text-slate-200">{n}</span>)}
          {names.length > 24 && <span className="px-2 py-1 text-xs text-slate-500">+<span className="num">{names.length - 24}</span></span>}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- new property / properties

export function NewPropertyModal({ open, onClose, unitTotal, ownerId = "" }: { open: boolean; onClose: () => void; unitTotal: number; ownerId?: string }) {
  knownUnits = unitTotal;
  const [tab, setTab] = useState<"one" | "many">("one");
  useEffect(() => { if (open) setTab("one"); }, [open]);
  return (
    <Modal open={open} title={tab === "one" ? "عقار جديد" : "إضافة عدة عقارات"} onClose={onClose} wide>
      <div className="space-y-4">
        <Segmented name="tab" value={tab} onChange={setTab} options={[["one", "عقار واحد", <Building key="i" className="h-4 w-4" />], ["many", "عدة عقارات", <Building2 key="i" className="h-4 w-4" />]]} />
        {tab === "one" ? <OneProperty onDone={onClose} ownerId={ownerId} /> : <ManyProperties onDone={onClose} ownerId={ownerId} />}
      </div>
    </Modal>
  );
}

export function CityInput({ value, onChange, id = "bulk-cities", ...rest }: { value: string; onChange: (v: string) => void; id?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  return (
    <>
      <input className="input" list={id} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
      <datalist id={id}>{SAUDI_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
    </>
  );
}

function OneProperty({ onDone, ownerId: owner0 }: { onDone: () => void; ownerId: string }) {
  const { cid } = useSession();
  const { kinds, remember } = useUnitKinds();
  const { company } = useSession();
  const [f, setF] = useState({ name: "", city: "", district: "", map: "", deed: "", addr: "" });
  const [owner, setOwner] = useState<OwnerChoice>({ ...NO_OWNER, id: owner0 });
  const [withUnits, setWithUnits] = useState(true);
  const [spec, setSpec] = useState(SPEC0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const names = withUnits ? unitNames(spec.kind, layoutOf(spec)) : [];
  const room = useUnitRoom(names.length);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!room.ok || busy) return;
    setBusy(true); setErr(null);
    try {
      const mapUrl = cleanMapUrl(f.map);
      if (mapUrl === null) throw new Error("رابط الموقع غير صحيح");
      const addr = shortAddress(f.addr);
      if (addr === null) throw new Error("العنوان المختصر 4 حروف إنجليزية ثم 4 أرقام، مثل RRRD2929");
      const ownerId = await resolveOwner(cid, owner);
      if (owner.id === "new") setOwner({ ...NO_OWNER, id: ownerId });
      const pRef = doc(collection(db, "companies", cid, "properties"));
      const prop: Property = { name: f.name.trim(), city: f.city.trim(), district: f.district.trim().replace(/^حي\s+/, ""), ...(ownerId ? { ownerId } : {}), ...(mapUrl ? { mapUrl } : {}), ...(digitsOnly(f.deed) ? { deedNumber: digitsOnly(f.deed) } : {}), ...(addr ? { shortAddress: addr } : {}) };
      await writeAll([[pRef, prop], ...names.map((n) => [doc(collection(db, "companies", cid, "units")), unitDoc(pRef.id, n, spec)] as [DocumentReference, object])], () => {});
      if (names.length) await remember([spec.kind]);
      if (ownerId && company) syncOwnerPortal(cid, ownerId, company).catch(() => {});
      setF({ name: "", city: f.city, district: "", map: "", deed: "", addr: "" });
      onDone();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={save} className="space-y-3" data-one-property>
      <OwnerPicker value={owner} onChange={setOwner} />
      <Field label="اسم العقار أو المجمع"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="عمارة النخيل" required data-prop-name /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="المدينة"><CityInput value={f.city} onChange={(city) => setF({ ...f, city })} id="one-cities" /></Field>
        <Field label="الحي"><input className="input" value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
          <Field label="رقم الصك" hint="اختياري، لـ«نسخ إلى إيجار»"><input className="input num text-start" inputMode="numeric" value={f.deed} onChange={(e) => setF({ ...f, deed: e.target.value })} maxLength={24} data-prop-deed /></Field>
          <Field label="العنوان المختصر" hint="من «سبل»، مثل RRRD2929"><input className="input num text-start uppercase" dir="ltr" value={f.addr} onChange={(e) => setF({ ...f, addr: e.target.value })} maxLength={12} placeholder="RRRD2929" data-prop-addr /></Field>
        </div>
      <MapLinkField value={f.map} onChange={(map) => setF({ ...f, map })} />
      <label className="flex items-center justify-between gap-3 rounded-xl bg-brand-50/60 px-3 py-2.5 ring-1 ring-brand-100">
        <span className="text-sm font-semibold text-brand-900">أضف وحداته الآن</span>
        <input type="checkbox" className="h-4 w-4" checked={withUnits} onChange={(e) => setWithUnits(e.target.checked)} data-with-units />
      </label>
      {withUnits && <UnitsBuilder spec={spec} set={setSpec} kinds={kinds} />}
      <PlanNote adding={names.length} />
      <ErrorNote text={err} />
      <button className="btn-primary w-full" disabled={busy || !room.ok} data-prop-save>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} حفظ العقار{names.length ? <> و<span className="num">{names.length}</span> وحدة</> : ""}
      </button>
    </form>
  );
}

interface Row extends PropertyRow { key: number }
let rowKey = 0;
const blankRow = (city: string): Row => ({ key: ++rowKey, name: "", city, district: "", units: 0, kind: "شقة" });

function ManyProperties({ onDone, ownerId: owner0 }: { onDone: () => void; ownerId: string }) {
  const { cid } = useSession();
  const { kinds, custom, remember } = useUnitKinds();
  const { company } = useSession();
  const [city, setCity] = useState("");
  const [owner, setOwner] = useState<OwnerChoice>({ ...NO_OWNER, id: owner0 });
  const [rows, setRows] = useState<Row[]>(() => [blankRow(""), blankRow(""), blankRow("")]);
  const [paste, setPaste] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const filled = rows.filter((r) => r.name.trim());
  const totalUnits = filled.reduce((s, r) => s + r.units, 0);
  const room = useUnitRoom(totalUnits);
  const upd = (key: number, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  function readPaste() {
    const got = parsePropertyLines(paste, SAUDI_CITIES, { city }, custom);
    if (!got.length) { setErr("لم نجد أسماء عقارات في النص. ضع كل عقار في سطر."); return; }
    setErr(null);
    setRows((rs) => [...rs.filter((r) => r.name.trim()), ...got.map((g) => ({ ...g, key: ++rowKey }))].slice(0, MAX_BULK_PROPERTIES));
    setPaste(""); setShowPaste(false);
  }

  async function save() {
    if (!filled.length || !room.ok || busy) return;
    setErr(null);
    let ownerId = "";
    try { ownerId = await resolveOwner(cid, owner); } catch (e) { setErr(errorText(e)); return; }
    if (owner.id === "new") setOwner({ ...NO_OWNER, id: ownerId });
    const writes: [DocumentReference, object][] = [];
    for (const r of filled) {
      const pRef = doc(collection(db, "companies", cid, "properties"));
      writes.push([pRef, { name: r.name.trim().slice(0, 100), city: (r.city || city).trim(), district: r.district.trim().replace(/^حي\s+/, ""), ...(ownerId ? { ownerId } : {}) } satisfies Property]);
      for (const n of unitNames(r.kind, { by: "seq", count: r.units, start: 1 })) writes.push([doc(collection(db, "companies", cid, "units")), unitDoc(pRef.id, n, { mode: "long", area: "", bedrooms: "" })]);
    }
    setBusy(`0 / ${writes.length}`);
    try {
      await writeAll(writes, (d) => setBusy(`${d} / ${writes.length}`));
      await remember(filled.filter((r) => r.units > 0).map((r) => r.kind));
      if (ownerId && company) syncOwnerPortal(cid, ownerId, company).catch(() => {});
      onDone();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(null); }
  }

  return (
    <div className="space-y-3" data-many-properties>
      <OwnerPicker value={owner} onChange={setOwner} />
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label="المدينة لكل العقارات" hint="ويمكنك تغييرها لعقار بعينه في جدوله"><CityInput value={city} onChange={(c) => { setCity(c); setRows((rs) => rs.map((r) => (r.city && r.city !== city ? r : { ...r, city: c }))); }} placeholder="الرياض" data-many-city /></Field>
        <button type="button" className="btn-ghost" onClick={() => setShowPaste((v) => !v)} data-paste-toggle><ClipboardPaste className="h-4 w-4" /> لصق من إكسل</button>
      </div>
      {showPaste && (
        <div className="space-y-2 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
          <p className="text-xs leading-6 text-slate-500">كل عقار في سطر: <b>الاسم، المدينة، الحي، عدد الوحدات</b>. يكفي الاسم، والترتيب مرن، ويُقبل النسخ من أعمدة إكسل مباشرة. مثال: <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-slate-200">عمارة النخيل، الرياض، النرجس، 12 شقة</span></p>
          <textarea className="input min-h-[7rem] text-sm" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"عمارة النخيل\tالرياض\tالنرجس\t12\nمجمع الورود، جدة، الروضة، 8 محلات"} data-paste-text />
          <button type="button" className="btn-primary w-full" onClick={readPaste} disabled={!paste.trim()} data-paste-read>أضفها للجدول</button>
        </div>
      )}
      <div className="overflow-hidden rounded-2xl ring-1 ring-slate-200/80">
        <div className="hidden grid-cols-[1.4fr_1fr_1fr_5.5rem_6rem_2rem] gap-2 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 sm:grid">
          <span>اسم العقار</span><span>المدينة</span><span>الحي</span><span>الوحدات</span><span>النوع</span><span />
        </div>
        <datalist id="unit-kinds">{kinds.map((k) => <option key={k} value={k} />)}</datalist>
        <ul className="divide-y divide-slate-100" data-many-rows>
          {rows.map((r, i) => (
            <li key={r.key} className="grid grid-cols-6 gap-2 p-3 sm:grid-cols-[1.4fr_1fr_1fr_5.5rem_6rem_2rem] sm:items-center sm:py-2" data-many-row>
              <input className="input col-span-5 sm:col-span-1" value={r.name} onChange={(e) => upd(r.key, { name: e.target.value })} placeholder={`عقار ${i + 1}`} aria-label="اسم العقار" data-row-name />
              <input className="input col-span-3 sm:col-span-1" list="bulk-cities" value={r.city} onChange={(e) => upd(r.key, { city: e.target.value })} placeholder={city || "المدينة"} aria-label="المدينة" />
              <input className="input col-span-3 sm:col-span-1" value={r.district} onChange={(e) => upd(r.key, { district: e.target.value })} placeholder="الحي" aria-label="الحي" data-row-district />
              <input className="input num col-span-2 sm:col-span-1" inputMode="numeric" value={r.units || ""} onChange={(e) => upd(r.key, { units: Math.min(MAX_BULK_UNITS, Math.max(0, Number(e.target.value.replace(/\D/g, "")) || 0)) })} placeholder="0" aria-label="عدد الوحدات" data-row-units />
              <input className="input col-span-4 sm:col-span-1" list="unit-kinds" value={r.kind} onChange={(e) => upd(r.key, { kind: e.target.value.slice(0, 20) })} onBlur={(e) => upd(r.key, { kind: cleanKind(e.target.value) || "شقة" })} placeholder="شقة" aria-label="نوع الوحدات" data-row-kind />
              <button type="button" className="col-start-6 row-start-1 self-center justify-self-center rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 sm:col-start-auto sm:row-start-auto" onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [blankRow(city)]))} aria-label="حذف الصف"><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
        {rows.length < MAX_BULK_PROPERTIES && (
          <button type="button" className="flex w-full items-center justify-center gap-1.5 border-t border-dashed border-slate-200 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50/50" onClick={() => setRows((rs) => [...rs, blankRow(city)])} data-row-add><Plus className="h-4 w-4" /> صف آخر</button>
        )}
      </div>
      <PlanNote adding={totalUnits} />
      <ErrorNote text={err} />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink-900 px-4 py-3 text-white" data-many-summary>
        <p className="text-sm"><span className="num text-lg font-bold">{filled.length}</span> عقار · <span className="num text-lg font-bold">{totalUnits}</span> وحدة</p>
        <button type="button" className="btn bg-white text-ink-900 hover:bg-slate-100 disabled:opacity-50" disabled={!filled.length || !room.ok || !!busy} onClick={save} data-many-save>
          {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> <span className="num">{busy}</span></> : "حفظ الكل"}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- add units to a property

export function AddUnitsModal({ propertyId, propertyName, taken, unitTotal, onClose }: { propertyId: string | null; propertyName?: string; taken: string[]; unitTotal: number; onClose: () => void }) {
  knownUnits = unitTotal;
  const { cid } = useSession();
  const { kinds, remember } = useUnitKinds();
  const [tab, setTab] = useState<"one" | "many">("one");
  const [one, setOne] = useState({ name: "", mode: "long" as Unit["mode"], area: "", bedrooms: "" });
  const [spec, setSpec] = useState(SPEC0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const names = tab === "one" ? (one.name.trim() ? [one.name.trim()] : []) : unitNames(spec.kind, layoutOf(spec), taken);
  const room = useUnitRoom(Math.max(1, names.length));
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!propertyId || !names.length || !room.ok || busy) return;
    setBusy(true); setErr(null);
    try {
      const s = tab === "one" ? one : spec;
      await writeAll(names.map((n) => [doc(collection(db, "companies", cid, "units")), unitDoc(propertyId, n, s)]), () => {});
      // A single unit teaches its kind from its name: «معرض 3» → معرض.
      await remember([tab === "one" ? kindOfName(names[0]) : spec.kind]);
      setOne({ ...one, name: "", area: "", bedrooms: "" });
      onClose();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <Modal open={!!propertyId} title={propertyName ? `وحدات ${propertyName}` : "وحدة جديدة"} onClose={onClose} wide={tab === "many"}>
      <form onSubmit={save} className="space-y-3" data-add-units>
        <Segmented name="units" value={tab} onChange={setTab} options={[["one", "وحدة واحدة"], ["many", "عدة وحدات"]]} />
        {tab === "one" ? (
          <>
            <Field label="اسم الوحدة"><input className="input" value={one.name} onChange={(e) => setOne({ ...one, name: e.target.value })} placeholder="شقة 12" required data-unit-name /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="المساحة م²" hint="تُستخدم في تسعير التنظيف"><input className="input num" type="number" min={0} value={one.area} onChange={(e) => setOne({ ...one, area: e.target.value })} /></Field>
              <Field label="غرف النوم"><input className="input num" type="number" min={0} value={one.bedrooms} onChange={(e) => setOne({ ...one, bedrooms: e.target.value })} /></Field>
            </div>
          </>
        ) : (
          <UnitsBuilder spec={spec} set={setSpec} taken={taken} kinds={kinds} />
        )}
        <PlanNote adding={Math.max(1, names.length)} />
        <ErrorNote text={err} />
        <button className="btn-primary w-full" disabled={busy || !room.ok || !names.length} data-units-save>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {tab === "one" ? "حفظ" : <>إضافة <span className="num">{names.length}</span> وحدة</>}
        </button>
      </form>
    </Modal>
  );
}

/** Edit a property's name, place, owner and location link. */
export function EditPropertyModal({ property, onClose }: { property: (Property & { id: string }) | null; onClose: () => void }) {
  const { cid, company } = useSession();
  const [f, setF] = useState({ name: "", city: "", district: "", map: "", deed: "", addr: "" });
  const [owner, setOwner] = useState<OwnerChoice>(NO_OWNER);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!property) return;
    setF({ name: property.name, city: property.city || "", district: property.district || "", map: property.mapUrl || "", deed: property.deedNumber || "", addr: property.shortAddress || "" });
    setOwner({ ...NO_OWNER, id: property.ownerId || "" });
    setErr(null);
  }, [property]);
  if (!property) return null;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!property || busy) return;
    setBusy(true); setErr(null);
    try {
      const mapUrl = cleanMapUrl(f.map);
      if (mapUrl === null) throw new Error("رابط الموقع غير صحيح");
      const addr = shortAddress(f.addr);
      if (addr === null) throw new Error("العنوان المختصر 4 حروف إنجليزية ثم 4 أرقام، مثل RRRD2929");
      const ownerId = await resolveOwner(cid, owner);
      await updateDoc(doc(db, "companies", cid, "properties", property.id), {
        name: f.name.trim().slice(0, 100), city: f.city.trim(), district: f.district.trim().replace(/^حي\s+/, ""), ownerId, mapUrl, deedNumber: digitsOnly(f.deed), shortAddress: addr,
      });
      if (company) new Set([property.ownerId, ownerId].filter(Boolean)).forEach((o) => syncOwnerPortal(cid, o, company).catch(() => {}));
      onClose();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <Modal open title={`تعديل ${property.name}`} onClose={onClose}>
      <form onSubmit={save} className="space-y-3" data-edit-property>
        <OwnerPicker value={owner} onChange={setOwner} />
        <Field label="اسم العقار أو المجمع"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={100} data-edit-prop-name /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="المدينة"><CityInput value={f.city} onChange={(city) => setF({ ...f, city })} id="edit-cities" /></Field>
          <Field label="الحي"><input className="input" value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="رقم الصك" hint="اختياري، لـ«نسخ إلى إيجار»"><input className="input num text-start" inputMode="numeric" value={f.deed} onChange={(e) => setF({ ...f, deed: e.target.value })} maxLength={24} data-prop-deed /></Field>
          <Field label="العنوان المختصر" hint="من «سبل»، مثل RRRD2929"><input className="input num text-start uppercase" dir="ltr" value={f.addr} onChange={(e) => setF({ ...f, addr: e.target.value })} maxLength={12} placeholder="RRRD2929" data-prop-addr /></Field>
        </div>
        <MapLinkField value={f.map} onChange={(map) => setF({ ...f, map })} />
        <ErrorNote text={err} />
        <button className="btn-primary w-full" disabled={busy} data-edit-prop-save>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} حفظ</button>
      </form>
      <div className="mt-5 border-t border-slate-100 pt-4"><DocsPanel flat link={{ type: "property", id: property.id, label: property.name }} /></div>
    </Modal>
  );
}
