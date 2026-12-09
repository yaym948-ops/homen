import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";
import { Camera, CalendarClock, CreditCard, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Logo, Mark } from "../components/Logo";
import { ErrorNote, Field } from "../components/ui";
import { auth, call, errorText } from "../lib/firebase";
import { useSession } from "../lib/session";
import { LegalLinks } from "../pages/Legal";

export const CITIES = ["الرياض", "جدة", "مكة المكرمة", "المدينة المنورة", "الدمام", "الخبر", "الطائف", "أبها", "العلا", "تبوك", "القصيم", "حائل", "جازان", "نجران", "الباحة", "الجبيل", "ينبع"];

/*
 * Sign-up spans a re-render of the whole route (the new user signs in before their hosting
 * profile exists), so its progress lives outside the component.
 */
const signup = { busy: false, err: null as string | null };
const listeners = new Set<() => void>();
function setSignup(v: Partial<typeof signup>) {
  Object.assign(signup, v);
  listeners.forEach((f) => f());
}
function useSignup() {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((x) => x + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  return signup;
}

/**
 * homeN Hosting sign-in: separate from property management. Hosts sign up themselves;
 * cleaners sign in here with the account the system admin made for them.
 */
export function HostAuth() {
  const { user, logout } = useSession();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [f, setF] = useState({ name: "", phone: "", city: "الرياض", email: "", password: "" });
  const s = useSignup();
  const [localErr, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [localBusy, setBusy] = useState(false);
  const busy = localBusy || s.busy;
  const err = localErr || s.err;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (user || mode === "up") {
      setSignup({ busy: true, err: null });
      try {
        if (!user) await createUserWithEmailAndPassword(auth, f.email.trim(), f.password);
        await call("hostSignup")({ name: f.name, phone: f.phone, city: f.city });
      } catch (e) {
        setSignup({ err: errorText(e) });
      } finally {
        setSignup({ busy: false });
      }
      return;
    }
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, f.email.trim(), f.password);
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }

  async function reset() {
    setErr(null);
    if (!f.email) return setErr("اكتب بريدك أولاً");
    await sendPasswordResetEmail(auth, f.email.trim()).catch(() => undefined);
    setNote("إن كان البريد مسجّلاً فسيصلك رابط تعيين كلمة المرور");
  }

  // Signed in (e.g. sign-up was interrupted) but no hosting profile yet: finish it.
  const finishing = !!user;
  if (user && s.busy) {
    return <HostShell><p className="py-10 text-center text-slate-500">نجهّز حسابك…</p></HostShell>;
  }
  const profileFields = (
    <>
      <Field label="الاسم"><input className="input" value={f.name} onChange={set("name")} required maxLength={80} autoComplete="name" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="الجوال (واتساب)"><input className="input num text-start" inputMode="tel" placeholder="05xxxxxxxx" value={f.phone} onChange={set("phone")} required /></Field>
        <Field label="المدينة">
          <select className="input" value={f.city} onChange={set("city")}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
      </div>
    </>
  );

  return (
    <HostShell>
      {finishing ? (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <h1 className="text-2xl font-bold">أكمل بيانات حسابك</h1>
            <p className="mt-1 text-sm text-slate-500">الحساب <span className="num">{user.email}</span> ليس حساب استضافة بعد.</p>
          </div>
          {profileFields}
          <ErrorNote text={err} />
          <button className="btn-brand w-full py-3 text-base" disabled={busy}>إنشاء حساب الاستضافة</button>
          <button type="button" className="btn-ghost w-full" onClick={logout}>تسجيل الخروج</button>
        </form>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
            {(["in", "up"] as const).map((m) => (
              <button key={m} type="button" onClick={() => { setMode(m); setErr(null); setSignup({ err: null }); }} className={`rounded-lg py-2 transition ${mode === m ? "bg-white text-ink-900 shadow-sm" : "text-slate-500"}`}>
                {m === "in" ? "تسجيل الدخول" : "حساب جديد"}
              </button>
            ))}
          </div>
          <div>
            <h1 className="text-2xl font-bold">{mode === "in" ? "أهلاً بعودتك" : "سجّل وحداتك في دقيقتين"}</h1>
            <p className="mt-1 text-sm text-slate-500">{mode === "in" ? "للمضيفين وفرق التنظيف." : "اربط تقويم وحدتك، وسننظفها بعد خروج كل ضيف."}</p>
          </div>
          {mode === "up" && profileFields}
          <Field label="البريد الإلكتروني"><input className="input num text-start" type="email" value={f.email} onChange={set("email")} required autoComplete="email" /></Field>
          <Field label="كلمة المرور" hint={mode === "up" ? "8 أحرف على الأقل" : undefined}>
            <input className="input" type="password" value={f.password} onChange={set("password")} required minLength={mode === "up" ? 8 : undefined} autoComplete={mode === "up" ? "new-password" : "current-password"} />
          </Field>
          <ErrorNote text={err} />
          {note && <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">{note}</p>}
          <button className="btn-brand w-full py-3 text-base" disabled={busy}>{busy ? "لحظة…" : mode === "in" ? "دخول" : "إنشاء الحساب"}</button>
          {mode === "in" && <button type="button" className="text-sm text-slate-500 hover:text-ink-900" onClick={reset}>نسيت كلمة المرور؟</button>}
        </form>
      )}
    </HostShell>
  );
}

/** Signed in with an account that belongs to another homeN product. */
export function WrongProduct({ to, label }: { to: string; label: string }) {
  const { logout, user } = useSession();
  return (
    <HostShell>
      <div className="space-y-4 text-center">
        <h1 className="text-xl font-bold">هذا الحساب لا يتبع homeN استضافة</h1>
        <p className="text-sm text-slate-500">الحساب <span className="num">{user?.email}</span> مسجّل في {label}.</p>
        <Link to={to} className="btn-primary w-full">الانتقال إلى {label}</Link>
        <button className="btn-ghost w-full" onClick={logout}>تسجيل الخروج</button>
      </div>
    </HostShell>
  );
}

const FEATURES = [
  { icon: CalendarClock, title: "اربط التقويم مرة واحدة", text: "Airbnb وجاذر إن وBooking: كل خروج ضيف يصبح موعد تنظيف تلقائياً." },
  { icon: Camera, title: "صور قبل وبعد", text: "يرفعها فريق التنظيف من الوحدة وتظهر في حسابك فوراً، مع إشعار واتساب." },
  { icon: CreditCard, title: "باقة شهرية أو مرة واحدة", text: "عدد تنظيفات لكل وحدة شهرياً، أو ادفع للتنظيف وقت ما تحتاجه." },
  { icon: Sparkles, title: "فريق homeN وشركاء معتمدون", text: "فريقنا في كل مدينة، وشركاء تشغيل موثوقون حيث يتوفرون." },
];

export function HostShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <main className="flex items-center justify-center bg-white px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-10 flex items-center gap-2 lg:hidden"><Logo size="text-3xl" /><HostingTag /></div>
          {children}
          <p className="mt-10 text-center text-xs text-slate-400">
            تدير شركة أملاك؟ <Link to="/login" className="font-semibold text-brand-700">دخول إدارة الأملاك</Link>
          </p>
          <LegalLinks className="mt-3 justify-center text-xs text-slate-400" />
        </div>
      </main>
      <aside className="najdi relative hidden overflow-hidden bg-ink-900 lg:flex lg:flex-col lg:justify-between lg:p-14">
        <div className="pointer-events-none absolute -bottom-24 -left-24 opacity-[0.07]"><Mark className="h-[520px] w-[520px]" tone="light" variant="line" /></div>
        <div className="flex items-center gap-3"><Logo size="text-4xl" tone="light" /><HostingTag light /></div>
        <div className="relative max-w-md">
          <span className="text-sm font-semibold text-saudi-300">للإيجار القصير</span>
          <h2 className="mt-3 text-4xl font-bold leading-[1.3] text-white">ضيفك يخرج،<br />ووحدتك <span className="text-brand-300">تجهز</span> قبل الضيف <span className="text-saudi-300">التالي</span>.</h2>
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

export function HostingTag({ light }: { light?: boolean }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${light ? "bg-white/10 text-brand-200" : "bg-brand-50 text-brand-800"}`}>استضافة</span>;
}
