import { browserLocalPersistence, browserSessionPersistence, sendPasswordResetEmail, setPersistence, signInWithEmailAndPassword } from "firebase/auth";
import { ArrowRight, Bell, Check, CheckCircle2, Eye, EyeOff, Lock, Mail, Megaphone, ReceiptText, ShieldCheck, TriangleAlert } from "lucide-react";
import { doc, getDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Logo, Mark } from "../components/Logo";
import { ErrorNote, Field, Ring, ThemeToggle } from "../components/ui";
import { auth, call, db, errorText } from "../lib/firebase";
import { TRIAL_DAYS, normalizePhone } from "../lib/format";
import { useSession } from "../lib/session";
import { LEGAL_VERSION, LegalLinks } from "./Legal";

/** Sign-in is email + password only. Accounts are created by the system admin or a company admin. */
export function Login() {
  const [initialized, setInitialized] = useState<boolean | null>(null);
  // Sign-up runs on the server; until the server functions are deployed it stays hidden.
  const [serverUp, setServerUp] = useState(false);
  useEffect(() => {
    call<unknown, { initialized: boolean }>("platformStatus")({})
      .then((r) => { setInitialized(r.initialized); setServerUp(true); })
      .catch(() => setInitialized(true)); // if the check fails, show the normal sign-in
  }, []);
  // Self sign-up is on unless the system admin switched it off (platform/signup.enabled = false).
  const [open, setOpen] = useState(true);
  useEffect(() => { getDoc(doc(db, "platform", "signup")).then((d) => setOpen(d.data()?.enabled !== false)).catch(() => null); }, []);
  const [params, setParams] = useSearchParams();
  const can = open && serverUp;
  const signup = can && params.get("signup") === "1";
  const go = (v: boolean) => setParams(v ? { signup: "1" } : {}, { replace: true });
  return (
    <Shell>
      {initialized !== false && can && (
        <div className="mb-8 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold" role="tablist" data-auth-toggle>
          {([[false, "تسجيل الدخول"], [true, "حساب شركة جديد"]] as const).map(([v, label]) => (
            <button key={label} type="button" role="tab" aria-selected={signup === v} onClick={() => go(v)} className={`rounded-lg px-3 py-2 transition ${signup === v ? "bg-white text-ink-900 shadow-sm" : "text-slate-500 hover:text-ink-900"}`}>{label}</button>
          ))}
        </div>
      )}
      {initialized === false ? <Setup onDone={() => setInitialized(true)} /> : signup ? <SignUp onSignIn={() => go(false)} /> : <SignIn closed={!can} />}
    </Shell>
  );
}

/** Password input with show/hide and a Caps Lock warning. */
function PasswordInput({ value, onChange, autoComplete, minLength, height = "h-12", data }: { value: string; onChange: (v: string) => void; autoComplete: string; minLength?: number; height?: string; data?: string }) {
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const key = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.("CapsLock") ?? false);
  return (
    <>
      <span className="relative block">
        <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
        <input className={`input ${height} pe-11 ps-10`} type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={key} onKeyUp={key} onBlur={() => setCaps(false)} required minLength={minLength} autoComplete={autoComplete} data-password={data} />
        <button type="button" className="absolute end-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-ink-900" onClick={() => setShow(!show)} aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} data-show-password>
          {show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
        </button>
      </span>
      {caps && <span className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-amber-700" data-caps><TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" /> زر الأحرف الكبيرة (Caps Lock) مفعّل</span>}
    </>
  );
}

/** 0–3: length, mixed letters and digits, symbols or length 12+. */
function strength(pw: string): number {
  if (pw.length < 8) return 0;
  let n = 1;
  if (/[A-Za-z\u0600-\u06FF]/.test(pw) && /\d/.test(pw)) n++;
  if (/[^A-Za-z0-9\u0600-\u06FF]/.test(pw) || pw.length >= 12) n++;
  return n;
}
const STRENGTH = [
  { label: "8 أحرف على الأقل", tone: "text-slate-400", bar: "bg-slate-200" },
  { label: "ضعيفة: أضف أرقاماً ورموزاً", tone: "text-amber-700", bar: "bg-amber-400" },
  { label: "متوسطة", tone: "text-brand-700", bar: "bg-brand-400" },
  { label: "قوية", tone: "text-saudi-600", bar: "bg-saudi-500" },
];

/** A property company opens its own account and starts the free trial. */
function SignUp({ onSignIn }: { onSignIn: () => void }) {
  const [f, setF] = useState({ companyName: "", adminName: "", phone: "", email: "", password: "" });
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!normalizePhone(f.phone)) return setErr("رقم الجوال غير صحيح");
    if (f.password.length < 8) return setErr("كلمة المرور 8 أحرف على الأقل");
    if (!agree) return setErr("وافق على الشروط وسياسة الخصوصية أولاً");
    setBusy(true);
    try {
      await call("signUpCompany")({ ...f, email: f.email.trim(), companyName: f.companyName.trim(), adminName: f.adminName.trim(), agree, termsVersion: LEGAL_VERSION });
      await signInWithEmailAndPassword(auth, f.email.trim(), f.password);
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4" data-signup>
      <div>
        <span className="eyebrow">تجربة مجانية <span className="num">{TRIAL_DAYS}</span> يوماً · بلا بطاقة</span>
        <h1 className="mt-1.5 text-[28px] font-bold tracking-tight">افتح حساب شركتك</h1>
        <p className="mt-1.5 text-sm text-slate-500">كل المزايا مفتوحة خلال التجربة، وتختار باقتك بعدها.</p>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-semibold text-slate-600" data-signup-benefits>
          {["بلا بطاقة دفع", "كل المزايا", "بياناتك داخل المملكة"].map((t) => (
            <li key={t} className="flex items-center gap-1"><Check className="h-3.5 w-3.5 text-saudi-500" aria-hidden="true" />{t}</li>
          ))}
        </ul>
      </div>
      <Field label="اسم الشركة أو المكتب"><input className="input h-11" value={f.companyName} onChange={set("companyName")} required maxLength={120} autoFocus autoComplete="organization" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="اسمك"><input className="input h-11" value={f.adminName} onChange={set("adminName")} required maxLength={80} autoComplete="name" /></Field>
        <Field label="الجوال"><input className="input num h-11" inputMode="tel" placeholder="05XXXXXXXX" value={f.phone} onChange={set("phone")} required autoComplete="tel" /></Field>
      </div>
      <Field label="البريد الإلكتروني">
        <span className="relative block">
          <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
          <input className="input num h-11 ps-10 text-start" type="email" value={f.email} onChange={set("email")} required autoComplete="email" />
        </span>
      </Field>
      <Field label="كلمة المرور">
        <PasswordInput value={f.password} onChange={(v) => setF({ ...f, password: v })} autoComplete="new-password" minLength={8} height="h-11" data="new" />
        {(() => { const n = strength(f.password); return (
          <span className="mt-2 block" data-pw-strength={n}>
            <span className="grid grid-cols-3 gap-1" aria-hidden="true">{[1, 2, 3].map((i) => <span key={i} className={`h-1 rounded-full transition ${n >= i ? STRENGTH[n].bar : "bg-slate-200"}`} />)}</span>
            <span className={`mt-1 block text-xs ${STRENGTH[n].tone}`}>{STRENGTH[n].label}</span>
          </span>
        ); })()}
      </Field>
      <label className="flex items-start gap-2.5 text-sm text-slate-600">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-600" checked={agree} onChange={(e) => setAgree(e.target.checked)} data-agree />
        <span>أوافق على <Link to="/terms" target="_blank" className="font-semibold text-brand-700">الشروط والأحكام</Link> و<Link to="/privacy" target="_blank" className="font-semibold text-brand-700">سياسة الخصوصية</Link></span>
      </label>
      <ErrorNote text={err} />
      <button className="btn-primary h-12 w-full text-base shadow-[0_10px_24px_-12px_rgba(10,31,31,0.6)]" disabled={busy}>{busy ? "جارٍ إنشاء الحساب…" : "ابدأ التجربة المجانية"}</button>
      <p className="text-center text-sm text-slate-500" data-to-signin>لديك حساب؟ <button type="button" className="font-semibold text-brand-700 hover:text-brand-800" onClick={onSignIn}>تسجيل الدخول</button></p>
    </form>
  );
}

function SignIn({ closed }: { closed: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Remembered across visits by default; unchecked keeps the session only until the browser closes.
  const [remember, setRemember] = useState(() => { try { return localStorage.getItem("homen.remember") !== "0"; } catch { return true; } });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      try { localStorage.setItem("homen.remember", remember ? "1" : "0"); } catch { /* private mode */ }
      await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }

  async function reset() {
    setErr(null);
    if (!email) return setErr("اكتب بريدك أولاً");
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNote("إن كان البريد مسجّلاً فسيصلك رابط تعيين كلمة المرور");
    } catch (e) {
      setErr(errorText(e));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <span className="eyebrow">مرحباً بعودتك</span>
        <h1 className="mt-1.5 text-[28px] font-bold tracking-tight">تسجيل الدخول</h1>
        <p className="mt-1.5 text-sm text-slate-500">أدخل البريد الإلكتروني وكلمة المرور الخاصة بحسابك.</p>
      </div>
      <Field label="البريد الإلكتروني">
        <span className="relative block">
          <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
          <input className="input num h-12 ps-10 text-start" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" autoFocus placeholder="name@company.sa" />
        </span>
      </Field>
      <Field label="كلمة المرور">
        <PasswordInput value={password} onChange={setPassword} autoComplete="current-password" data="current" />
      </Field>
      <ErrorNote text={err} />
      {note && <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">{note}</p>}
      <button className="btn-primary h-12 w-full text-base shadow-[0_10px_24px_-12px_rgba(10,31,31,0.6)]" disabled={busy}>{busy ? "جارٍ الدخول…" : "دخول"}</button>
      <div className="flex items-center justify-between gap-3 text-sm">
        <label className="flex items-center gap-2 text-slate-600">
          <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={remember} onChange={(e) => setRemember(e.target.checked)} data-remember />
          تذكرني على هذا الجهاز
        </label>
        <button type="button" className="font-semibold text-brand-700 hover:text-brand-800" onClick={reset}>نسيت كلمة المرور؟</button>
      </div>
      {closed && <p className="text-center text-xs text-slate-400">الحسابات تُنشأ من إدارة النظام</p>}
    </form>
  );
}

/** First visit after a fresh deploy: create the system admin account. Shown only until it exists. */
function Setup({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ name: "", email: "", password: "", confirm: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (f.password !== f.confirm) return setErr("كلمتا المرور غير متطابقتين");
    setBusy(true);
    try {
      await call("setupPlatform")({ name: f.name, email: f.email.trim(), password: f.password });
      await signInWithEmailAndPassword(auth, f.email.trim(), f.password);
      onDone();
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <span className="eyebrow">الإعداد الأول</span>
        <h1 className="mt-1 text-2xl font-bold">حساب مدير النظام</h1>
        <p className="mt-1 text-sm text-slate-500">هذا الحساب يدير homen: يضيف الشركات ويربط الواتساب. يظهر هذا النموذج مرة واحدة فقط.</p>
      </div>
      <Field label="الاسم"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={80} /></Field>
      <Field label="البريد الإلكتروني"><input className="input num text-start" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required autoComplete="email" /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="كلمة المرور" hint="8 أحرف على الأقل"><input className="input" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required minLength={8} autoComplete="new-password" /></Field>
        <Field label="تأكيد كلمة المرور"><input className="input" type="password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} required minLength={8} autoComplete="new-password" /></Field>
      </div>
      <ErrorNote text={err} />
      <button className="btn-primary w-full py-3 text-base" disabled={busy}>إنشاء الحساب والدخول</button>
    </form>
  );
}

/** Signed in, but the account is not linked to a company (or the company is suspended). */
export function NoAccess({ suspended, owner }: { suspended?: boolean; owner?: boolean }) {
  const { logout, user } = useSession();
  return (
    <Shell>
      <div className="space-y-4 text-center">
        <h1 className="text-xl font-bold">{owner ? "دخول الملاك غير متاح حالياً" : suspended ? "حساب الشركة موقوف" : "الحساب غير مرتبط بشركة"}</h1>
        <p className="text-sm text-slate-500">
          {owner ? "يصلك كشف حساب أملاكك شهرياً على الواتساب، ويمكنك طلبه بصيغة PDF من شركة الإدارة." : suspended ? "تواصل مع إدارة homen لإعادة التفعيل." : <>الحساب <span className="num">{user?.email}</span> لا يتبع أي شركة. تواصل مع مدير شركتك أو مع إدارة homen.</>}
        </p>
        <button className="btn-ghost w-full" onClick={logout}>تسجيل الخروج</button>
      </div>
    </Shell>
  );
}

const FEATURES = [
  { icon: Bell, title: "تحصيل يعمل وحده", text: "تذكير المستأجرين على الواتساب، وطلب المهلة، والإنذار." },
  { icon: ReceiptText, title: "مطابقة تلقائية", text: "إيصالات التحويل وكشف البنك تُطابق مع الدفعات." },
  { icon: Megaphone, title: "وسيط عقاري ذكي", text: "إعلانات جاهزة، وعملاء تُقترح عليهم العروض المناسبة." },
  { icon: ShieldCheck, title: "بياناتك في المملكة", text: "الخوادم في الدمام، وكل شركة معزولة عن غيرها." },
];

/** A small, decorative glimpse of the app on the brand panel. */
function Glimpse() {
  return (
    <div className="pointer-events-none relative h-44 select-none" aria-hidden="true">
      <div className="absolute end-0 top-0 flex w-60 items-center gap-3 rounded-2xl bg-white/15 p-3.5 ring-1 ring-white/20 backdrop-blur-md [transform:rotate(-2deg)]">
        <Ring pct={92} className="h-14 w-14" track="rgba(255,255,255,0.2)" color="#fff" width={10} label="" />
        <div>
          <div className="text-xl font-bold text-white"><span className="num">92%</span></div>
          <div className="text-xs text-white/75">تحصيل هذا الشهر</div>
        </div>
      </div>
      <div className="absolute bottom-0 start-0 flex w-72 items-center gap-3 rounded-2xl bg-white p-3.5 shadow-[0_24px_48px_-20px_rgba(0,0,0,0.5)] [transform:rotate(1.5deg)]" data-glimpse-toast>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-saudi-50 text-saudi-600"><CheckCircle2 className="h-5 w-5" /></span>
        <div className="min-w-0 text-[#0A1F1F]">
          <div className="text-sm font-bold">وصلت دفعة ومُطابقة تلقائياً</div>
          <div className="truncate text-xs text-[#5b6b6b]">شقة 101 · <span className="num">12,000</span> ر.س · عبر الواتساب</div>
        </div>
      </div>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <main className="relative flex flex-col items-center bg-white lg:justify-center lg:px-8 lg:py-10">
        <ThemeToggle className="absolute end-4 top-4 z-10 rounded-xl p-2.5 text-slate-500 transition hover:bg-slate-100 max-lg:text-white/80 max-lg:hover:bg-white/10" />
        <Link to="/" className="absolute start-4 top-4 z-10 hidden items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-ink-900 lg:flex" data-back-home><ArrowRight className="h-4 w-4" aria-hidden="true" /> الرئيسية</Link>
        <div className="relative w-full overflow-hidden rounded-b-[2rem] bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 px-6 pb-10 pt-12 lg:hidden" data-hero>
          <div className="najdi-light absolute inset-0" aria-hidden="true" />
          <Mark variant="line" tone="light" className="pointer-events-none absolute -bottom-8 -start-6 h-40 w-40 opacity-15" />
          <div className="relative">
            <Link to="/" aria-label="الصفحة الرئيسية" className="inline-block"><Logo size="text-3xl" tone="onBrand" ar /></Link>
            <p className="mt-4 text-lg font-bold leading-relaxed text-white">أملاكك تُدار بهدوء، والتحصيل يجري في وقته.</p>
          </div>
        </div>
        <div className="w-full max-w-sm px-5 py-10 lg:px-0 lg:py-0">
          {children}
          <p className="mt-10 text-center text-xs text-slate-400">
            مضيف إيجار قصير؟ <Link to="/host" className="font-semibold text-brand-700">homeN استضافة</Link>
          </p>
          <LegalLinks className="mt-3 justify-center text-xs text-slate-400" />
        </div>
      </main>
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-500 via-brand-600 to-brand-900 lg:flex lg:flex-col lg:justify-between lg:p-14" data-hero>
        <div className="najdi-light absolute inset-0" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-28 -left-24 opacity-[0.12]"><Mark className="h-[520px] w-[520px]" tone="light" variant="line" /></div>
        <div className="relative"><Link to="/" aria-label="الصفحة الرئيسية" className="inline-block"><Logo size="text-4xl" tone="onBrand" ar /></Link></div>
        <div className="relative max-w-lg">
          <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white ring-1 ring-white/25">منصة إدارة الأملاك والوساطة</span>
          <h2 className="mt-4 text-4xl font-bold leading-[1.35] text-white">أملاكك تُدار <span className="underline decoration-white/40 decoration-[6px] underline-offset-[10px]">بهدوء</span>،<br />والتحصيل يجري في وقته.</h2>
          <div className="mt-10"><Glimpse /></div>
          <ul className="mt-10 grid grid-cols-2 gap-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur">
                <Icon className="h-5 w-5 text-white" strokeWidth={1.75} />
                <span className="mt-2.5 block text-sm font-semibold text-white">{title}</span>
                <span className="mt-1 block text-xs leading-5 text-white/70">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <span />
      </aside>
    </div>
  );
}
