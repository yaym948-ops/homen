import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, updateProfile } from "firebase/auth";
import { useState } from "react";
import { Logo } from "../components/Logo";
import { ErrorNote, Field } from "../components/ui";
import { auth, call, errorText } from "../lib/firebase";
import { useSession } from "../lib/session";

export function Login() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      if (mode === "in") await signInWithEmailAndPassword(auth, email, password);
      else {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(cred.user, { displayName: name });
      }
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (!email) return setErr("اكتب بريدك أولاً");
    try {
      await sendPasswordResetEmail(auth, email);
      setNote("أرسلنا رابط تعيين كلمة المرور إلى بريدك");
    } catch (e) {
      setErr(errorText(e));
    }
  }

  return (
    <Shell>
      <form onSubmit={submit} className="space-y-4">
        <h1 className="text-xl font-bold">{mode === "in" ? "تسجيل الدخول" : "حساب جديد لشركتك"}</h1>
        {mode === "up" && (
          <Field label="اسمك">
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
        )}
        <Field label="البريد الإلكتروني">
          <input className="input num text-start" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </Field>
        <Field label="كلمة المرور">
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} autoComplete={mode === "in" ? "current-password" : "new-password"} />
        </Field>
        <ErrorNote text={err} />
        {note && <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">{note}</p>}
        <button className="btn-primary w-full" disabled={busy}>{mode === "in" ? "دخول" : "إنشاء الحساب"}</button>
        <div className="flex justify-between text-sm">
          <button type="button" className="font-semibold text-brand-700" onClick={() => { setMode(mode === "in" ? "up" : "in"); setErr(null); }}>
            {mode === "in" ? "شركة جديدة؟ أنشئ حساباً" : "لديك حساب؟ سجّل الدخول"}
          </button>
          {mode === "in" && <button type="button" className="text-slate-500" onClick={reset}>نسيت كلمة المرور</button>}
        </div>
      </form>
    </Shell>
  );
}

export function Onboarding() {
  const { user, logout } = useSession();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await call("createCompany")({ name, phone, userName: user?.displayName || undefined });
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }
  return (
    <Shell>
      <form onSubmit={submit} className="space-y-4">
        <h1 className="text-xl font-bold">بيانات شركتك</h1>
        <p className="text-sm text-slate-500">يظهر اسم الشركة في رسائل الواتساب للمستأجرين وفي صفحة الخدمات.</p>
        <Field label="اسم شركة إدارة الأملاك">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
        </Field>
        <Field label="رقم التواصل" hint="يظهر في رسائل التذكير">
          <input className="input num text-start" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="05XXXXXXXX" />
        </Field>
        <ErrorNote text={err} />
        <button className="btn-primary w-full" disabled={busy}>ابدأ</button>
        <button type="button" className="w-full text-sm text-slate-500" onClick={logout}>تسجيل الخروج</button>
      </form>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 via-white to-olive-50 p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <Logo size="text-5xl" />
          <p className="mt-2 text-sm text-slate-500">إدارة الأملاك، والتحصيل، والتشغيل في مكان واحد</p>
        </div>
        <div className="card">{children}</div>
      </div>
    </div>
  );
}
