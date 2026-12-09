import { sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";
import { Bell, CalendarCheck, ReceiptText, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Logo, Mark } from "../components/Logo";
import { ErrorNote, Field, ThemeToggle } from "../components/ui";
import { auth, call, errorText } from "../lib/firebase";
import { useSession } from "../lib/session";
import { LegalLinks } from "./Legal";

/** Sign-in is email + password only. Accounts are created by the system admin or a company admin. */
export function Login() {
  const [initialized, setInitialized] = useState<boolean | null>(null);
  useEffect(() => {
    call<unknown, { initialized: boolean }>("platformStatus")({})
      .then((r) => setInitialized(r.initialized))
      .catch(() => setInitialized(true)); // if the check fails, show the normal sign-in
  }, []);
  return <Shell>{initialized === false ? <Setup onDone={() => setInitialized(true)} /> : <SignIn />}</Shell>;
}

function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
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
        <input className="input num h-12 text-start" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" autoFocus />
      </Field>
      <Field label="كلمة المرور">
        <input className="input h-12" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
      </Field>
      <ErrorNote text={err} />
      {note && <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">{note}</p>}
      <button className="btn-primary h-12 w-full text-base" disabled={busy}>{busy ? "جارٍ الدخول…" : "دخول"}</button>
      <div className="flex items-center justify-between text-sm">
        <button type="button" className="font-semibold text-brand-700 hover:text-brand-800" onClick={reset}>نسيت كلمة المرور؟</button>
        <span className="text-xs text-slate-400">الحسابات تُنشأ من إدارة النظام</span>
      </div>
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
  { icon: Bell, title: "تحصيل يعمل وحده", text: "تذكير المستأجرين على الواتساب، وطلب المهلة، والإنذار النهائي." },
  { icon: CalendarCheck, title: "عقود ودفعات منظّمة", text: "جدول دفعات لكل عقد، ومتابعة المتأخرات والمهل في مكان واحد." },
  { icon: ReceiptText, title: "مطابقة تلقائية للدفعات", text: "إيصالات التحويل على الواتساب وكشف البنك تُطابق مع الدفعات تلقائياً." },
  { icon: ShieldCheck, title: "بياناتك في المملكة", text: "الخوادم في الدمام، وكل شركة معزولة عن غيرها." },
];

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <main className="relative flex flex-col items-center bg-white lg:justify-center lg:px-8 lg:py-10">
        <ThemeToggle className="absolute end-4 top-4 z-10 rounded-xl p-2.5 text-slate-500 transition hover:bg-slate-100 max-lg:text-white/80 max-lg:hover:bg-white/10" />
        <div className="najdi relative w-full overflow-hidden rounded-b-[2rem] bg-ink-900 px-6 pb-10 pt-12 lg:hidden">
          <Logo size="text-3xl" tone="light" ar />
          <p className="mt-4 text-lg font-bold leading-relaxed text-white">أملاكك تُدار <span className="text-brand-300">بهدوء</span>، والتحصيل يجري <span className="text-saudi-300">في وقته</span>.</p>
        </div>
        <div className="w-full max-w-sm px-5 py-10 lg:px-0 lg:py-0">
          {children}
          <p className="mt-10 text-center text-xs text-slate-400">
            مضيف إيجار قصير؟ <Link to="/host" className="font-semibold text-brand-700">homeN استضافة</Link>
          </p>
          <LegalLinks className="mt-3 justify-center text-xs text-slate-400" />
        </div>
      </main>
      <aside className="najdi relative hidden overflow-hidden bg-ink-900 lg:flex lg:flex-col lg:justify-between lg:p-14">
        <div className="pointer-events-none absolute -bottom-24 -left-24 opacity-[0.07]"><Mark className="h-[520px] w-[520px]" tone="light" variant="line" /></div>
        <Logo size="text-4xl" tone="light" ar />
        <div className="relative max-w-md">
          <span className="text-sm font-semibold text-saudi-300">منصة إدارة الأملاك</span>
          <h2 className="mt-3 text-4xl font-bold leading-[1.3] text-white">أملاكك تُدار <span className="text-brand-300">بهدوء</span>،<br />والتحصيل يجري <span className="text-saudi-300">في وقته</span>.</h2>
          <ul className="mt-10 space-y-5">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5 ring-1 ring-white/10"><Icon className="h-5 w-5 text-brand-300" strokeWidth={1.75} /></span>
                <span>
                  <span className="block font-semibold text-white">{title}</span>
                  <span className="block text-sm leading-6 text-slate-400">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <span />
      </aside>
    </div>
  );
}
