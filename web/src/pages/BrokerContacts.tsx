import { collection, doc, writeBatch } from "firebase/firestore";
import { BookUser, Check, FileUp, Loader2, Smartphone } from "lucide-react";
import { useMemo, useState } from "react";
import { LISTING_CATEGORIES, SAUDI_CITIES, type Lead, type ListingDeal } from "../../../functions/src/core/broker";
import { cleanContacts, parseVcf, type PhoneContact } from "../../../functions/src/core/contacts";
import { ErrorNote, Field, Modal } from "../components/ui";
import { db, errorText } from "../lib/firebase";
import { phoneText } from "../lib/format";
import { useSession } from "../lib/session";

type Picker = { select: (props: string[], opts: { multiple: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]> };
const picker = (): Picker | null => {
  const n = navigator as unknown as { contacts?: Picker };
  return n.contacts && "ContactsManager" in window ? n.contacts : null;
};

/** Bring clients in from the phone: the contact picker where the browser has one, or a .vcf file. */
export function ContactsImport({ known, onClose, onDone }: { known: string[]; onClose: () => void; onDone: (n: number) => void }) {
  const { cid, user } = useSession();
  const [found, setFound] = useState<PhoneContact[] | null>(null);
  const [skipped, setSkipped] = useState(0);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [deal, setDeal] = useState<ListingDeal>("rent");
  const [city, setCity] = useState("الرياض");
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canPick = useMemo(() => !!picker(), []);

  function take(list: { name?: string; phone?: string }[]) {
    const clean = cleanContacts(list, known);
    setFound(clean);
    setSkipped(list.length - clean.length);
    setOff(new Set());
    if (!clean.length) setError(list.length ? "كل الأرقام موجودة عندك أو غير صحيحة." : "لم نجد أرقاماً.");
    else setError("");
  }

  async function pick() {
    try {
      const r = await picker()!.select(["name", "tel"], { multiple: true });
      take(r.flatMap((c) => (c.tel ?? []).map((t) => ({ name: c.name?.[0], phone: t }))));
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError(errorText(e));
    }
  }

  async function file(f: File | undefined) {
    if (!f) return;
    if (f.size > 5_000_000) return setError("الملف كبير جداً (أكثر من ٥ ميجا).");
    const all = parseVcf(await f.text());
    take(all);
  }

  async function save() {
    if (!cid || !user || !found) return;
    const rows = found.filter((c) => !off.has(c.phone));
    setBusy(true);
    try {
      const now = Date.now();
      for (let i = 0; i < rows.length; i += 400) {
        const b = writeBatch(db);
        rows.slice(i, i + 400).forEach((c, j) => {
          const lead: Lead = { name: c.name, phone: c.phone, deal, city, categories: category ? [category] : [], districts: [], budgetMin: 0, budgetMax: 0, notes: "من جهات الجوال", status: "new", createdAt: now + i + j, createdBy: user.uid };
          b.set(doc(collection(db, "companies", cid, "leads")), lead);
        });
        await b.commit();
      }
      onDone(rows.length);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  const chosen = found ? found.length - off.size : 0;
  return (
    <Modal open title="استيراد العملاء من الجوال" onClose={onClose} wide>
      <div className="space-y-4" data-contacts>
        {!found && (
          <div className="grid gap-3 sm:grid-cols-2">
            <button className="card card-hover flex items-start gap-3 p-4 text-start disabled:opacity-50" disabled={!canPick} onClick={pick} data-contacts-pick>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F3DC97] to-[#D9B45A] text-ink-900"><BookUser className="h-5 w-5" /></span>
              <span><span className="block font-bold">اختر من جهات الاتصال</span><span className="block text-xs text-slate-500">{canPick ? "حدد من تريد، ولا يُقرأ غيرهم." : "متاح في Chrome على أندرويد. على الآيفون استخدم الملف."}</span></span>
            </button>
            <label className="card card-hover flex cursor-pointer items-start gap-3 p-4" data-contacts-file>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink-900 text-[#F1D78C]"><FileUp className="h-5 w-5" /></span>
              <span><span className="block font-bold">ملف جهات (vcf)</span><span className="block text-xs text-slate-500">آيفون: جهات الاتصال ← القوائم ← اضغط مطولاً ← تصدير. أندرويد: جهات الاتصال ← تصدير.</span></span>
              <input type="file" accept=".vcf,text/vcard,text/x-vcard" className="hidden" onChange={(e) => void file(e.target.files?.[0])} data-contacts-input />
            </label>
          </div>
        )}
        {found && found.length > 0 && (
          <>
            <p className="text-sm text-slate-600" data-contacts-summary>
              <span className="num font-bold">{found.length}</span> رقم جديد{skipped > 0 && <> · تجاهلنا <span className="num">{skipped}</span> (مكرر أو موجود أو غير صحيح)</>}
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="يبحث عن">
                <div className="flex rounded-xl bg-sand-100 p-1 text-sm font-semibold">
                  {(["rent", "sale"] as const).map((d) => <button key={d} type="button" className={`flex-1 rounded-lg px-3 py-1.5 ${deal === d ? "bg-ink-900 text-white" : "text-slate-500"}`} onClick={() => setDeal(d)} data-contacts-deal={d}>{d === "rent" ? "إيجار" : "شراء"}</button>)}
                </div>
              </Field>
              <Field label="المدينة"><select className="input" value={city} onChange={(e) => setCity(e.target.value)} data-contacts-city>{SAUDI_CITIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
              <Field label="النوع"><select className="input" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">أي نوع</option>{LISTING_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">يمكنك تعديل طلب كل عميل لاحقاً.</span>
              <span className="flex gap-3 font-semibold text-brand-700"><button onClick={() => setOff(new Set())}>تحديد الكل</button><button onClick={() => setOff(new Set(found.map((c) => c.phone)))}>إلغاء الكل</button></span>
            </div>
            <ul className="max-h-72 divide-y divide-slate-100 overflow-auto rounded-2xl ring-1 ring-slate-200" data-contacts-list>
              {found.map((c) => {
                const on = !off.has(c.phone);
                return (
                  <li key={c.phone}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-sand-50" data-contact={c.phone}>
                      <input type="checkbox" checked={on} onChange={() => { const s = new Set(off); if (on) s.add(c.phone); else s.delete(c.phone); setOff(s); }} />
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">{c.name.charAt(0)}</span>
                      <span className="flex-1 font-semibold">{c.name}</span>
                      <span className="num text-sm text-slate-500" dir="ltr">{phoneText(c.phone)}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {error && <ErrorNote text={error} />}
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1 text-xs text-slate-400"><Smartphone className="h-3.5 w-3.5" /> لا يُرفع إلا من تختارهم، ولا يُرسل لهم شيء تلقائياً.</p>
          <div className="flex gap-2">
            {found && <button className="btn-ghost" onClick={() => { setFound(null); setError(""); }}>رجوع</button>}
            <button className="btn-gold" disabled={!chosen || busy} onClick={save} data-contacts-save>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} أضف <span className="num">{chosen || ""}</span> عميلاً</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
