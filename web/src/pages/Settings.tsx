import { isVatNumber } from "../../../functions/src/core/invoice";
import { DEFAULT_BRAND_COLOR, cardThemeOf, isHexColor, publicKey, staleDaysOf, type CardTheme, type Listing } from "../../../functions/src/core/broker";
import { logoColor } from "../lib/cardThemes";
import { collection, deleteField, doc, getDocs, onSnapshot, query, updateDoc, where, writeBatch } from "firebase/firestore";
import { ThemePicker } from "../components/ListingCard";
import { useEffect, useState, type ReactNode } from "react";
import { BellRing, Building2, ImagePlus, Loader2, Trash2, Users, type LucideIcon } from "lucide-react";
import { ListingSign } from "../components/AppIcons";
import { logoDataUrl } from "../lib/image";
import { ErrorNote, Field, PageHeader } from "../components/ui";
import { call, db, errorText } from "../lib/firebase";
import { ROLE_LABEL, normalizePhone, phoneText, type ReminderSettings, type Role, type UserProfile } from "../lib/format";
import { useSession } from "../lib/session";
import { MemberRow } from "./Admin";

const SECTIONS: readonly (readonly [string, string, LucideIcon, string])[] = [
  ["company", "بيانات الشركة", Building2, "بيانات الشركة"],
  ["reminders", "التذكير والإنذار", BellRing, "مراحل التذكير والإنذار"],
  ["broker", "الوسيط", ListingSign, "الوسيط العقاري"],
  ["team", "فريق العمل", Users, "فريق العمل"],
];

export function Settings() {
  const [active, setActive] = useState("company");
  useEffect(() => {
    const io = new IntersectionObserver((es) => {
      const v = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (v) setActive(v.target.id);
    }, { rootMargin: "-20% 0px -60% 0px" });
    SECTIONS.forEach(([id]) => { const el = document.getElementById(id); if (el) io.observe(el); });
    return () => io.disconnect();
  }, []);
  return (
    <div>
      <PageHeader title="الإعدادات" subtitle="بيانات شركتك، ومواعيد التذكير، والوسيط، وفريق العمل" />
      <div className="lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <nav className="chips mb-5 lg:sticky lg:top-6 lg:mb-0 lg:flex lg:flex-col lg:gap-1 lg:overflow-visible lg:rounded-2xl lg:bg-white lg:p-2 lg:shadow-sm lg:ring-1 lg:ring-slate-200/70" aria-label="أقسام الإعدادات" data-settings-nav>
          {SECTIONS.map(([id, label, Icon]) => (
            <a key={id} href={`#${id}`} onClick={() => setActive(id)} aria-current={active === id ? "true" : undefined}
              className={`flex shrink-0 items-center gap-2 rounded px-4 py-1.5 text-sm font-semibold ring-1 transition lg:rounded-xl lg:px-3 lg:py-2.5 lg:ring-0 ${active === id ? "bg-ink-950 text-white ring-ink-950 lg:bg-ink-950 lg:text-white" : "bg-white text-slate-600 ring-slate-200 hover:text-brand-700 lg:hover:bg-slate-50"}`}>
              <Icon className="hidden h-4 w-4 lg:block" aria-hidden="true" />{label}
            </a>
          ))}
        </nav>
        <div className="space-y-6">
          <div id="company" className="scroll-mt-24"><CompanySettings /></div>
          <div id="reminders" className="scroll-mt-24"><ReminderSettingsCard /></div>
          <div id="broker" className="scroll-mt-24"><BrokerSettings /></div>
          <div id="team" className="scroll-mt-24"><Team /></div>
        </div>
      </div>
    </div>
  );
}

/** Each section: its id, its name in the menu, its icon, and its card title. */
/** A settings card's heading: its icon, title, a line on what it does, and an optional status on the end side. */
function SectionHead({ id, desc, aside }: { id: string; desc?: ReactNode; aside?: ReactNode }) {
  const [, , Icon, title] = SECTIONS.find((x) => x[0] === id)!;
  return (
    <div className="mb-1 flex items-start gap-3 border-b border-slate-100 pb-4" data-section-head>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink-950 text-white shadow-sm" aria-hidden="true"><Icon className="h-5 w-5" strokeWidth={1.9} /></span>
      <div className="min-w-0 flex-1">
        <h2 className="font-bold">{title}</h2>
        {desc && <p className="mt-0.5 text-sm text-slate-500">{desc}</p>}
      </div>
      {aside && <div className="shrink-0">{aside}</div>}
    </div>
  );
}

function Saved({ ok, text = "تم الحفظ" }: { ok: boolean; text?: string }) {
  return ok ? <span className="text-sm font-semibold text-saudi-600" data-saved>{text} ✓</span> : null;
}

/** Published listing cards carry copies of the office logo and colour; keep them in step when those change. */
async function syncPublicCards(cid: string, patch: Record<string, unknown>) {
  const docs = (await getDocs(query(collection(db, "publicListings"), where("cid", "==", cid)))).docs;
  for (let i = 0; i < docs.length; i += 200) {
    const b = writeBatch(db);
    for (const x of docs.slice(i, i + 200)) b.update(x.ref, patch);
    await b.commit();
  }
}
const syncCardLogos = (cid: string, logo: string) => syncPublicCards(cid, { companyLogo: logo && logo.length < 120_000 ? logo : deleteField() });

/** The company logo: saved as soon as it is picked; shown on invoices, owner statements, listing cards and the home page. */
function LogoField() {
  const { company, cid } = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const logo = company?.logoUrl;
  async function pick(file?: File) {
    if (!file) return;
    setErr(null);
    setBusy(true);
    try {
      const url = await logoDataUrl(file);
      await updateDoc(doc(db, "companies", cid), { logoUrl: url });
      await syncCardLogos(cid, url).catch(() => null);
    } catch (e) {
      setErr(e instanceof Error && !("code" in e) ? e.message : errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/70" data-logo-field>
      <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
        {logo ? <img src={logo} alt="شعار الشركة" className="max-h-16 max-w-16 object-contain" data-logo-preview /> : <ImagePlus className="h-7 w-7 text-slate-300" aria-hidden="true" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">شعار الشركة</div>
        <p className="text-xs text-slate-500">يظهر في الفواتير وكشوف الملاك وبطاقات العروض وصورها. PNG بخلفية شفافة أفضل.</p>
        {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <label className={`btn-ghost cursor-pointer px-3 py-1.5 text-sm ${busy ? "pointer-events-none opacity-60" : ""}`}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} {logo ? "تغيير الشعار" : "رفع الشعار"}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} data-logo-input />
          </label>
          {logo && <button type="button" className="btn-ghost px-3 py-1.5 text-sm text-red-600" onClick={() => confirm("حذف الشعار؟") && updateDoc(doc(db, "companies", cid), { logoUrl: "" }).then(() => syncCardLogos(cid, "")).catch(() => null)} data-logo-remove><Trash2 className="h-4 w-4" /> حذف</button>}
        </div>
      </div>
    </div>
  );
}

function CompanySettings() {
  const { company, cid } = useSession();
  const [f, setF] = useState({ displayName: company?.displayName || "", phone: phoneText(company?.phone?.replace(/^\+/, "")), vatNumber: company?.vatNumber || "", iban: company?.iban || "", receipts: company?.paymentReceipts !== false, feeVat: !!company?.feeVat });
  const [ok, setOk] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const p = f.phone ? normalizePhone(f.phone) : "";
    if (p === null) return setErr("رقم التواصل غير صحيح");
    const vatNumber = f.vatNumber.replace(/\s/g, "");
    if (vatNumber && !isVatNumber(vatNumber)) return setErr("الرقم الضريبي 15 رقماً يبدأ وينتهي بالرقم 3");
    const iban = f.iban.replace(/[\s-]/g, "").toUpperCase();
    if (iban && !/^SA\d{22}$/.test(iban)) return setErr("الآيبان يبدأ بـ SA ويتكون من 24 خانة");
    try {
      await updateDoc(doc(db, "companies", cid), { displayName: f.displayName, phone: p ? `+${p}` : "", vatNumber, iban, paymentReceipts: f.receipts, feeVat: !!vatNumber && f.feeVat });
      setOk(true);
      setTimeout(() => setOk(false), 2000);
    } catch (e) {
      setErr(errorText(e));
    }
  }
  return (
    <form onSubmit={save} className="card space-y-3">
      <SectionHead id="company" desc="تظهر في الفواتير والرسائل التي تصل المستأجرين." />
      <LogoField />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="الاسم في الرسائل وصفحة الخدمات"><input className="input" value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} required /></Field>
        <Field label="رقم التواصل"><input className="input num text-start" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="الرقم الضريبي (اختياري)" hint="للشركات المسجلة في ضريبة القيمة المضافة: تصدر فواتير العقود التجارية ضريبية">
          <input className="input num text-start" value={f.vatNumber} onChange={(e) => setF({ ...f, vatNumber: e.target.value })} placeholder="3XXXXXXXXXXXXX3" inputMode="numeric" />
        </Field>
        <Field label="آيبان استلام الإيجارات (اختياري)" hint="يظهر في فواتير المستأجرين غير المسددة ليحوّلوا إليه">
          <input className="input num text-start" value={f.iban} onChange={(e) => setF({ ...f, iban: e.target.value })} placeholder="SA0000000000000000000000" dir="ltr" />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={f.receipts} onChange={(e) => setF({ ...f, receipts: e.target.checked })} />
        إرسال إيصال واتساب للمستأجر مع رابط الفاتورة عند تسجيل السداد
      </label>
      {f.vatNumber.replace(/\s/g, "") && (
        <label className="flex items-center gap-2 text-sm" data-fee-vat>
          <input type="checkbox" checked={f.feeVat} onChange={(e) => setF({ ...f, feeVat: e.target.checked })} />
          إضافة ضريبة القيمة المضافة <span className="num">15%</span> على عمولة الإدارة في كشوف الملاك
        </label>
      )}
      <ErrorNote text={err} />
      <div className="flex items-center gap-3"><button className="btn-primary">حفظ</button><Saved ok={ok} /></div>
    </form>
  );
}

function ReminderSettingsCard() {
  const { company, cid } = useSession();
  const [r, setR] = useState<ReminderSettings>(company!.reminders);
  const [ok, setOk] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const num = (k: keyof ReminderSettings) => (e: React.ChangeEvent<HTMLInputElement>) => setR({ ...r, [k]: Math.max(0, Math.min(90, Number(e.target.value) || 0)) });
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (r.lateNoticeDays < 1 || r.warningDays <= r.lateNoticeDays) return setErr("الإنذار النهائي يجب أن يأتي بعد إشعار التأخر");
    if (r.warningGraceDays < 1) return setErr("مهلة الإنذار يوم واحد على الأقل");
    try {
      await updateDoc(doc(db, "companies", cid), { reminders: r });
      setOk(true);
      setTimeout(() => setOk(false), 2000);
    } catch (e) {
      setErr(errorText(e));
    }
  }
  return (
    <form onSubmit={save} className="card space-y-4">
      <SectionHead id="reminders" desc={<>كل رسالة تُرسل مرة واحدة على الواتساب الساعة 9 صباحاً. رسائل التذكير فيها زر «طلب مهلة» (7 أو 14 يوماً).</>} />
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <li className="rounded-xl bg-brand-50 p-3"><Field label="١. تذكير قبل الاستحقاق بـ (أيام)"><input className="input num" type="number" value={r.beforeDays} onChange={num("beforeDays")} /></Field></li>
        <li className="rounded-xl bg-brand-50 p-3"><div className="label">٢. تذكير يوم الاستحقاق</div><p className="text-sm text-slate-500">تلقائي</p></li>
        <li className="rounded-xl bg-amber-50 p-3"><Field label="٣. إشعار تأخر بعد (أيام)"><input className="input num" type="number" value={r.lateNoticeDays} onChange={num("lateNoticeDays")} /></Field></li>
        <li className="rounded-xl bg-red-50 p-3">
          <Field label="٤. إنذار نهائي بعد (أيام)"><input className="input num" type="number" value={r.warningDays} onChange={num("warningDays")} /></Field>
          <div className="mt-2"><Field label="مهلة السداد في الإنذار (أيام)"><input className="input num" type="number" value={r.warningGraceDays} onChange={num("warningGraceDays")} /></Field></div>
        </li>
      </ol>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={r.warningNeedsApproval} onChange={(e) => setR({ ...r, warningNeedsApproval: e.target.checked })} />
        <span>لا تُرسل الإنذار النهائي تلقائياً، انتظر اعتمادي له من صفحة الدفعات.</span>
      </label>
      <p className="rounded-xl bg-slate-50 p-3 text-xs leading-6 text-slate-600">
        نص الإنذار: «في حال عدم السداد قبل [التاريخ] سيتم رفع طلب تنفيذ عبر منصة ناجز استناداً إلى عقد الإيجار الموثّق في منصة إيجار بصفته سنداً تنفيذياً.»
        بعد انتهاء مهلة الإنذار دون سداد، تظهر الدفعة في تبويب «طلب تنفيذ».
      </p>
      <ErrorNote text={err} />
      <div className="flex items-center gap-3"><button className="btn-primary">حفظ</button><Saved ok={ok} /></div>
    </form>
  );
}

function BrokerSettings() {
  const { company, cid } = useSession();
  const d = staleDaysOf(company);
  const [f, setF] = useState({ sale: String(d.sale), rent: String(d.rent) });
  const [theme, setTheme] = useState<CardTheme>(cardThemeOf(company?.brokerCardTheme));
  const [color, setColor] = useState(isHexColor(company?.brokerBrandColor) ? company!.brokerBrandColor! : DEFAULT_BRAND_COLOR);
  const [fromLogo, setFromLogo] = useState<string | null>(null);
  const [applyAll, setApplyAll] = useState(false);
  async function colorFromLogo() {
    const c = company?.logoUrl ? await logoColor(company.logoUrl) : null;
    if (c) { setColor(c); setFromLogo(null); } else setFromLogo("لم نجد لوناً واضحاً في الشعار؛ اختر اللون بنفسك.");
  }
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState<string | false>(false);
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const sale = Number(f.sale), rent = Number(f.rent);
    if (![sale, rent].every((n) => Number.isInteger(n) && n >= 7 && n <= 365)) return setErr("أدخل عدد أيام بين 7 و365");
    setBusy(true);
    try {
      const v = theme === "classic" ? deleteField() : theme;
      const colorChanged = color.toLowerCase() !== (company?.brokerBrandColor || "").toLowerCase();
      await updateDoc(doc(db, "companies", cid), { brokerStaleDays: { sale, rent }, brokerCardTheme: v, ...(colorChanged ? { brokerBrandColor: color } : {}) });
      if (colorChanged) await syncPublicCards(cid, { brandColor: color });
      // The office page (/o/…) follows the office template and colour.
      if (company?.officeSlug) await updateDoc(doc(db, "offices", company.officeSlug), { theme, ...(isHexColor(color) ? { brandColor: color } : {}), updatedAt: Date.now() });
      let n = 0;
      if (applyAll) {
        // Existing listings (and their public cards) take the office template too.
        const docs = (await getDocs(collection(db, "companies", cid, "listings"))).docs.filter((x) => cardThemeOf((x.data() as Listing).cardTheme) !== theme);
        for (let i = 0; i < docs.length; i += 200) {
          const b = writeBatch(db);
          for (const x of docs.slice(i, i + 200)) {
            b.update(x.ref, { cardTheme: v });
            if ((x.data() as Listing).published) b.update(doc(db, "publicListings", publicKey(cid, x.id)), { cardTheme: v });
          }
          await b.commit();
        }
        n = docs.length;
        setApplyAll(false);
      }
      setOk(applyAll ? (n ? `حُدّث ${n} عرض` : "كل العروض على هذا القالب") : "تم الحفظ");
      setTimeout(() => setOk(false), applyAll ? 6000 : 2500);
    } catch (e) {
      setErr(errorText(e));
    }
    setBusy(false);
  }
  return (
    <form onSubmit={save} className="card space-y-3" data-broker-settings>
      <SectionHead id="broker" desc="متى يُعدّ العرض «قديماً» فيظهر له تنبيه لتخفيض السعر أو إغلاقه." />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="عروض البيع بعد (أيام)"><input className="input num" type="number" min={7} max={365} value={f.sale} onChange={(e) => setF({ ...f, sale: e.target.value })} /></Field>
        <Field label="عروض الإيجار بعد (أيام)"><input className="input num" type="number" min={7} max={365} value={f.rent} onChange={(e) => setF({ ...f, rent: e.target.value })} /></Field>
      </div>
      <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-white/10" data-office-theme>
        <div>
          <div className="label mb-0.5">قالب بطاقة المكتب</div>
          <p className="text-xs text-slate-500">يبدأ به كل عرض جديد تلقائياً، ويمكن تغييره لأي عرض بمفرده.</p>
        </div>
        <ThemePicker value={theme} onChange={setTheme} busy={busy} brand={color} />
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200/70 dark:bg-white/[0.04] dark:ring-white/10" data-brand-color>
          <label className="relative h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-full ring-2 ring-white shadow" style={{ background: color }}>
            <input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={color} onChange={(e) => { setColor(e.target.value.toUpperCase()); setFromLogo(null); }} aria-label="لون المكتب" data-brand-color-input />
          </label>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">لون المكتب</div>
            <p className="text-xs text-slate-500">لقالب «لون المكتب»، تتغيّر به البطاقات المنشورة أيضاً. <span className="num" dir="ltr">{color}</span></p>
            {fromLogo && <p className="text-xs text-saudi-700">{fromLogo}</p>}
          </div>
          {company?.logoUrl && <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={colorFromLogo} data-brand-from-logo>من الشعار</button>}
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={applyAll} onChange={(e) => setApplyAll(e.target.checked)} data-office-theme-all />
          طبّقه أيضاً على العروض الحالية وبطاقاتها المنشورة
        </label>
      </div>
      <ErrorNote text={err} />
      <div className="flex items-center gap-3"><button className="btn-primary" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}حفظ</button><Saved ok={!!ok} text={ok || undefined} /></div>
    </form>
  );
}

function Team() {
  const { cid } = useSession();
  const [members, setMembers] = useState<(UserProfile & { id: string })[]>([]);
  const [f, setF] = useState<{ name: string; email: string; role: Role; password: string }>({ name: "", email: "", role: "agent", password: "" });
  const [added, setAdded] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(
    () => onSnapshot(query(collection(db, "users"), where("companyId", "==", cid)), (s) => setMembers(s.docs.map((d) => ({ ...(d.data() as UserProfile), id: d.id })))),
    [cid],
  );
  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setAdded(null);
    try {
      await call("addMember")(f);
      setAdded(`البريد: ${f.email}\nكلمة المرور: ${f.password}\nالرابط: ${location.origin}`);
      setF({ name: "", email: "", role: f.role, password: "" });
    } catch (e) {
      setErr(errorText(e));
    }
  }
  return (
    <div className="card space-y-4">
      <SectionHead id="team" desc="كل عضو يدخل ببريده وكلمة المرور التي تضعها له، ويمكنك تغييرها في أي وقت." aside={<span className="num rounded bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">{members.length}</span>} />
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
        {members.map((m) => <MemberLine key={m.id} m={m} />)}
      </ul>
      <form onSubmit={add} className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-5">
          <input className="input" placeholder="الاسم" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          <input className="input num text-start sm:col-span-2" type="email" placeholder="البريد" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
          <input className="input num text-start" placeholder="كلمة المرور" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} minLength={8} required autoComplete="off" />
          <select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
            {(["agent", "operations", "admin"] as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
        </div>
        <ErrorNote text={err} />
        <button className="btn-ghost">إضافة عضو</button>
      </form>
      {added && (
        <div className="rounded-xl bg-saudi-50 p-3 text-sm">
          تمت الإضافة. أرسل له بيانات الدخول:
          <pre className="num mt-2 whitespace-pre-wrap text-start text-xs">{added}</pre>
          <button className="mt-2 text-xs font-semibold text-saudi-600" onClick={() => navigator.clipboard.writeText(added)}>نسخ</button>
        </div>
      )}
    </div>
  );
}

function MemberLine({ m }: { m: UserProfile & { id: string } }) {
  const { profile } = useSession();
  async function remove() {
    if (!confirm("إزالة هذا العضو؟")) return;
    try {
      await call("removeMember")({ uid: m.id });
    } catch (e) {
      alert(errorText(e));
    }
  }
  return <MemberRow m={m} actions={m.id !== profile?.uid && <button className="text-xs text-slate-400 hover:text-red-600" onClick={remove}>إزالة</button>} />;
}
