import { collection, doc, getDoc, onSnapshot, orderBy, query, setDoc, where } from "firebase/firestore";
import { Building2, Check, Clock, Copy, KeyRound, Plus, Search, Settings2, ShieldAlert, Sparkles, UserPlus, Users, Wifi, WifiOff } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { TEMPLATES } from "../../../functions/src/core/messages";
import { Badge, Empty, ErrorNote, Field, Modal, PageHeader, Stat } from "../components/ui";
import { call, db, errorText } from "../lib/firebase";
import { ROLE_LABEL, SUB_STATE_LABEL, daysLeft, normalizePhone, subState, todayRiyadh, type Company, type PlatformAdmin, type Role, type UserProfile } from "../lib/format";
import { STATE_TONE } from "./Subscription";
import { ExportButton, QuickExtend } from "../components/CompanyTools";

export type CompanyRow = Company & { id: string };
type Member = UserProfile & { id: string };

export function useCompanies() {
  const [rows, setRows] = useState<CompanyRow[] | null>(null);
  useEffect(() => onSnapshot(query(collection(db, "companies"), orderBy("createdAt", "desc")), (s) => setRows(s.docs.map((d) => ({ ...(d.data() as Company), id: d.id })))), []);
  return rows;
}

function CopyButton({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className="btn-ghost shrink-0 px-2.5 py-1.5 text-xs"
      onClick={() => navigator.clipboard.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); })}
    >
      {ok ? <Check className="h-3.5 w-3.5 text-saudi-500" /> : <Copy className="h-3.5 w-3.5" />} {ok ? "نُسخ" : "نسخ"}
    </button>
  );
}

const fmtDate = (ms?: number) => (ms ? new Date(ms).toLocaleDateString("en-CA") : "—");

/* ───────────────────────── Companies ───────────────────────── */

type CompanyFilter = "all" | "active" | "suspended" | "self" | "trial" | "ending";

export function AdminCompanies() {
  const rows = useCompanies();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<CompanyFilter>("all");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<CompanyRow | null>(null);
  const today = todayRiyadh();
  const all = rows || [];
  const st = (c: CompanyRow) => subState(c.subscription, today);
  const ending = (c: CompanyRow) => st(c) === "grace" || st(c) === "readonly" || ((st(c) === "trial" || st(c) === "active") && !!c.subscription && daysLeft(c.subscription, today) <= 7);
  const match: Record<CompanyFilter, (c: CompanyRow) => boolean> = {
    all: () => true,
    active: (c) => !c.suspended,
    suspended: (c) => !!c.suspended,
    self: (c) => !!c.selfSignup,
    trial: (c) => st(c) === "trial",
    ending,
  };
  const term = q.trim();
  const list = useMemo(() => all.filter((c) => match[filter](c) && (!term || `${c.name} ${c.displayName} ${c.phone || ""}`.includes(term))), [rows, term, filter, today]);
  const active = all.filter((c) => !c.suspended).length;
  const n = (k: CompanyFilter) => all.filter(match[k]).length;
  const FILTERS: [CompanyFilter, string][] = [["all", "الكل"], ["active", "فعّالة"], ["trial", "في التجربة"], ["ending", "تنتهي قريباً"], ["self", "تسجيل ذاتي"], ["suspended", "موقوفة"]];
  return (
    <div>
      <PageHeader
        title="الشركات"
        subtitle="شركات إدارة الأملاك المشتركة في homen. كل شركة تُنشأ مع حساب مديرها (بريد وكلمة مرور)."
        actions={<><ExportButton rows={rows ? list : null} /><button className="btn-primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> شركة جديدة</button></>}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" data-company-stats>
        <Stat label="كل الشركات" icon={Building2} value={<span className="num">{rows?.length ?? "…"}</span>} hint={rows ? `${active} فعّالة` : undefined} />
        <Stat label="في التجربة المجانية" icon={Sparkles} accent="slate" value={<span className="num">{rows ? n("trial") : "…"}</span>} />
        <Stat label="تنتهي خلال أسبوع أو انتهت" icon={Clock} accent={n("ending") ? "amber" : "slate"} value={<span className="num">{rows ? n("ending") : "…"}</span>} tone={n("ending") ? "text-amber-700" : "text-slate-900"} hint="تحتاج متابعة التجديد" />
        <Stat label="تسجيل ذاتي" icon={UserPlus} accent="saudi" value={<span className="num">{rows ? n("self") : "…"}</span>} tone="text-saudi-600" hint="فتحت حسابها بنفسها" />
      </div>
      <SignupSwitch />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="chips flex rounded-xl bg-white p-1 text-sm font-semibold ring-1 ring-slate-200" data-company-filters>
          {FILTERS.map(([k, label]) => (
            <button key={k} data-filter={k} onClick={() => setFilter(k)} className={`whitespace-nowrap rounded-lg px-3 py-1.5 transition ${filter === k ? "bg-ink-900 text-white" : k === "ending" && n(k) ? "text-amber-700 hover:text-ink-900" : "text-slate-500 hover:text-ink-900"}`}>
              {label} <span className="num">({rows ? n(k) : "…"})</span>
            </button>
          ))}
        </div>
        <div className="relative min-w-[14rem] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className="input ps-9" type="search" placeholder="بحث بالاسم أو الرقم" value={q} onChange={(e) => setQ(e.target.value)} data-company-search />
        </div>
      </div>
      {rows && list.length === 0 ? (
        <Empty>{rows.length ? (term ? `لا شركة تطابق «${term}».` : "لا شركات هنا.") : "لا توجد شركات بعد. أضف أول شركة."}</Empty>
      ) : (
        <div className="card overflow-hidden p-0">
          <table className="stack w-full" data-company-table>
            <thead><tr><th className="th">الشركة</th><th className="th">الاشتراك</th><th className="th">الوحدات</th><th className="th">رقم التواصل</th><th className="th">منذ</th><th className="th" /></tr></thead>
            <tbody>
              {list.map((c) => {
                const s = st(c);
                const left = c.subscription ? daysLeft(c.subscription, today) : null;
                return (
                  <tr key={c.id} className={`border-t border-slate-100 transition hover:bg-slate-50/70 ${c.suspended ? "opacity-70" : ""}`} data-company-row>
                    <td className="td">
                      <div className="flex items-center gap-3">
                        {c.logoUrl ? <img src={c.logoUrl} alt="" className="h-10 w-10 shrink-0 rounded-xl bg-white object-contain ring-1 ring-slate-200" /> : <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white bg-gradient-to-br ${c.suspended ? "from-slate-300 to-slate-400" : "from-brand-400 to-brand-600"}`} aria-hidden="true">{(c.displayName || c.name || "؟").trim().charAt(0)}</span>}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold">{c.name}
                            {c.selfSignup && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700" data-self-signup>تسجيل ذاتي</span>}
                            {c.suspended && <Badge tone="bg-slate-100 text-slate-500">موقوفة</Badge>}
                          </div>
                          {c.displayName !== c.name && <div className="text-xs text-slate-400">{c.displayName}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="td" data-label="الاشتراك">
                      <div className="flex flex-col items-start gap-0.5">
                        <span className="whitespace-nowrap"><Badge tone={STATE_TONE[s]}>{SUB_STATE_LABEL[s]}</Badge></span>
                        {c.subscription && <span className={`whitespace-nowrap text-[11px] ${left !== null && left < 0 ? "text-red-600" : left !== null && left <= 7 ? "text-amber-700" : "text-slate-400"}`}>{c.subscription.planName} · {left === null ? "" : left < 0 ? <>انتهى منذ <span className="num">{-left}</span> يوماً</> : <>باقٍ <span className="num">{left}</span> يوماً</>}</span>}
                      </div>
                    </td>
                    <td className="td num" data-label="الوحدات">{c.unitCount ?? 0}{c.subscription?.maxUnits ? <span className="text-xs text-slate-400"> / {c.subscription.maxUnits}</span> : null}</td>
                    <td className="td" data-label="رقم التواصل"><span className="num">{c.phone || "—"}</span></td>
                    <td className="td" data-label="منذ"><span className="num text-slate-500">{fmtDate(c.createdAt)}</span></td>
                    <td className="td text-end"><div className="flex items-center justify-end gap-1"><QuickExtend row={c} /><button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setEditing(c)} data-manage><Settings2 className="h-3.5 w-3.5" /> إدارة</button></div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={creating} title="شركة جديدة" onClose={() => setCreating(false)} wide>
        <CreateCompany onDone={() => setCreating(false)} />
      </Modal>
      <Modal open={!!editing} title={editing?.name || ""} onClose={() => setEditing(null)} wide>
        {editing && <EditCompany company={editing} onDone={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}

/** Whether companies may open their own trial account from the sign-in page. */
function SignupSwitch() {
  const [on, setOn] = useState<boolean | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => onSnapshot(doc(db, "platform", "signup"), (d) => setOn(d.data()?.enabled !== false)), []);
  async function toggle() {
    setErr(null);
    try { await setDoc(doc(db, "platform", "signup"), { enabled: !on, updatedAt: Date.now() }); }
    catch (e) { setErr(errorText(e)); }
  }
  return (
    <div className="card mb-6 flex flex-wrap items-center justify-between gap-3" data-signup-switch>
      <div>
        <div className="font-bold">التسجيل الذاتي للشركات</div>
        <p className="mt-0.5 text-sm text-slate-500">{on === false ? "متوقف: الشركات الجديدة تُضاف من هنا فقط." : "مفتوح: أي شركة تفتح حسابها من صفحة الدخول بتجربة مجانية، بحد 3 تسجيلات يومياً لكل شبكة."}</p>
        <ErrorNote text={err} />
      </div>
      <button type="button" role="switch" aria-checked={!!on} disabled={on === null} onClick={toggle} className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-brand-500" : "bg-slate-300"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "start-6" : "start-1"}`} />
      </button>
    </div>
  );
}

function CreateCompany({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ name: "", displayName: "", phone: "", plan: "", adminName: "", adminEmail: "", adminPassword: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<typeof f | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await call("adminCreateCompany")(f);
      setDone(f);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  if (done) {
    const text = `مرحباً ${done.adminName}،\nتم تفعيل حساب ${done.name} في homen.\nالرابط: ${location.origin}\nالبريد: ${done.adminEmail}\nكلمة المرور: ${done.adminPassword}`;
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-2xl bg-saudi-50 p-4 text-saudi-700"><Check className="h-5 w-5" /> تم إنشاء الشركة وحساب مديرها.</div>
        <p className="text-sm text-slate-600">أرسل بيانات الدخول لمدير الشركة:</p>
        <pre className="whitespace-pre-wrap rounded-xl bg-sand-100 p-4 text-sm leading-7">{text}</pre>
        <div className="flex gap-2"><CopyButton text={text} /><button className="btn-primary" onClick={onDone}>تم</button></div>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="eyebrow mb-2">بيانات الشركة</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="اسم الشركة"><input className="input" value={f.name} onChange={set("name")} required maxLength={120} /></Field>
          <Field label="الاسم في رسائل الواتساب" hint="اختياري، قصير. الافتراضي اسم الشركة"><input className="input" value={f.displayName} onChange={set("displayName")} maxLength={60} /></Field>
          <Field label="رقم التواصل" hint="يظهر للمستأجرين في الرسائل"><input className="input num text-start" value={f.phone} onChange={set("phone")} placeholder="05XXXXXXXX" /></Field>
          <Field label="ملاحظة داخلية" hint="لا تؤثر على الاشتراك"><input className="input" value={f.plan} onChange={set("plan")} placeholder="مثال: سنوية — 50 وحدة" maxLength={120} /></Field>
        </div>
      </fieldset>
      <fieldset className="space-y-3">
        <legend className="eyebrow mb-2">حساب مدير الشركة</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="الاسم"><input className="input" value={f.adminName} onChange={set("adminName")} required maxLength={80} /></Field>
          <Field label="البريد الإلكتروني"><input className="input num text-start" type="email" value={f.adminEmail} onChange={set("adminEmail")} required /></Field>
          <Field label="كلمة المرور" hint="8 أحرف على الأقل"><input className="input num text-start" value={f.adminPassword} onChange={set("adminPassword")} required minLength={8} autoComplete="off" /></Field>
        </div>
      </fieldset>
      <ErrorNote text={err} />
      <button className="btn-primary" disabled={busy}>{busy ? "جارٍ الإنشاء…" : "إنشاء الشركة"}</button>
    </form>
  );
}

function EditCompany({ company, onDone }: { company: CompanyRow; onDone: () => void }) {
  const [f, setF] = useState({ name: company.name, displayName: company.displayName, phone: company.phone || "", plan: company.plan || "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  useEffect(
    () => onSnapshot(query(collection(db, "users"), where("companyId", "==", company.id)), (s) => setMembers(s.docs.map((d) => ({ ...(d.data() as UserProfile), id: d.id })))),
    [company.id],
  );
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await call("adminUpdateCompany")({ companyId: company.id, ...f });
      onDone();
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }
  async function toggleSuspend() {
    const next = !company.suspended;
    if (next && !confirm(`إيقاف ${company.name}؟ يُمنع فريقها من الدخول، وتتوقف رسائل التذكير وصفحة الخدمات.`)) return;
    try {
      await call("adminUpdateCompany")({ companyId: company.id, suspended: next });
      onDone();
    } catch (e) {
      setErr(errorText(e));
    }
  }
  const today = todayRiyadh();
  const sub = company.subscription;
  const state = subState(sub, today);
  const left = sub ? daysLeft(sub, today) : null;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4" data-company-summary>
        {[
          ["الاشتراك", <span key="s" className="whitespace-nowrap"><Badge tone={STATE_TONE[state]}>{SUB_STATE_LABEL[state]}</Badge></span>, sub ? <>{sub.planName}{left !== null && <> · {left < 0 ? <>انتهى منذ <span className="num">{-left}</span> يوماً</> : <>حتى <span className="num">{sub.end}</span></>}</>}</> : "بلا اشتراك"],
          ["الوحدات", <span key="u" className="num">{company.unitCount ?? 0}</span>, sub?.maxUnits ? <>من <span className="num">{sub.maxUnits}</span> في الباقة</> : "بلا حد"],
          ["الفريق", <span key="m" className="num">{members.length}</span>, `${members.filter((m) => m.role === "admin").length} مدير`],
          ["منذ", <span key="d" className="num text-base">{fmtDate(company.createdAt)}</span>, company.selfSignup ? "تسجيل ذاتي" : "أنشأتها الإدارة"],
        ].map(([label, value, sub2]) => (
          <div key={label as string} className="min-w-0 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
            <div className="text-[11px] font-medium text-slate-500">{label}</div>
            <div className="mt-1 truncate text-lg font-bold">{value}</div>
            <div className="mt-0.5 truncate text-[11px] text-slate-400">{sub2}</div>
          </div>
        ))}
      </div>
      <form onSubmit={save} className="space-y-3">
        <h3 className="flex items-center gap-2 font-bold"><Building2 className="h-4 w-4 text-brand-600" aria-hidden="true" /> بيانات الشركة</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="اسم الشركة"><input className="input" value={f.name} onChange={set("name")} required /></Field>
          <Field label="الاسم في رسائل الواتساب"><input className="input" value={f.displayName} onChange={set("displayName")} required maxLength={60} /></Field>
          <Field label="رقم التواصل"><input className="input num text-start" value={f.phone} onChange={set("phone")} /></Field>
          <Field label="ملاحظة داخلية" hint="لا تؤثر على الاشتراك"><input className="input" value={f.plan} onChange={set("plan")} /></Field>
        </div>
        <ErrorNote text={err} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button className="btn-primary" disabled={busy}>حفظ</button>
          <button type="button" className={company.suspended ? "btn-saudi" : "btn-danger"} onClick={toggleSuspend}>
            {company.suspended ? "إعادة تفعيل الشركة" : <><ShieldAlert className="h-4 w-4" /> إيقاف الشركة</>}
          </button>
        </div>
      </form>
      <div className="border-t border-slate-100 pt-5">
        <h3 className="mb-3 flex items-center gap-2 font-bold"><Users className="h-4 w-4 text-brand-600" aria-hidden="true" /> فريق الشركة</h3>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
          {members.map((m) => <MemberRow key={m.id} m={m} />)}
          {members.length === 0 && <li className="p-3 text-sm text-slate-400">لا يوجد أعضاء</li>}
        </ul>
        <AddMember companyId={company.id} />
      </div>
    </div>
  );
}

export function MemberRow({ m, actions }: { m: Member; actions?: React.ReactNode }) {
  const [pw, setPw] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  async function savePw(e: React.FormEvent) {
    e.preventDefault();
    try {
      await call("setMemberPassword")({ uid: m.id, password: pw });
      setPw(null);
      setMsg("تم تغيير كلمة المرور");
    } catch (e) {
      setMsg(errorText(e));
    }
  }
  return (
    <li className="p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span><span className="font-semibold">{m.name}</span> <span className="num text-slate-400">{m.email}</span></span>
        <span className="flex items-center gap-3">
          <Badge tone="bg-slate-100 text-slate-600">{ROLE_LABEL[m.role]}</Badge>
          <button className="flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-ink-900" onClick={() => { setPw(pw === null ? "" : null); setMsg(null); }}>
            <KeyRound className="h-3.5 w-3.5" /> كلمة المرور
          </button>
          {actions}
        </span>
      </div>
      {pw !== null && (
        <form onSubmit={savePw} className="mt-2 flex gap-2">
          <input className="input num text-start" placeholder="كلمة مرور جديدة (8 أحرف على الأقل)" value={pw} onChange={(e) => setPw(e.target.value)} minLength={8} required autoComplete="off" />
          <button className="btn-primary shrink-0">تعيين</button>
        </form>
      )}
      {msg && <p className="mt-1 text-xs text-slate-500">{msg}</p>}
    </li>
  );
}

function AddMember({ companyId }: { companyId: string }) {
  const [f, setF] = useState<{ name: string; email: string; role: Role; password: string }>({ name: "", email: "", role: "admin", password: "" });
  const [err, setErr] = useState<string | null>(null);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      await call("adminAddMember")({ companyId, ...f });
      setF({ name: "", email: "", role: f.role, password: "" });
    } catch (e) {
      setErr(errorText(e));
    }
  }
  return (
    <form onSubmit={add} className="mt-3 space-y-2">
      <div className="grid gap-2 sm:grid-cols-5">
        <input className="input" placeholder="الاسم" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        <input className="input num text-start sm:col-span-2" type="email" placeholder="البريد" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
        <input className="input num text-start" placeholder="كلمة المرور" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} minLength={8} required autoComplete="off" />
        <select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
          {(["admin", "agent", "operations"] as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>
      </div>
      <ErrorNote text={err} />
      <button className="btn-ghost"><Plus className="h-4 w-4" /> إضافة عضو</button>
    </form>
  );
}

/* ───────────────────────── WhatsApp ───────────────────────── */

interface WaStatus {
  phoneNumberId?: string;
  hasToken?: boolean;
  hasAppSecret?: boolean;
  verifyToken?: string;
  lang?: string;
  connected?: boolean;
  displayPhone?: string;
  verifiedName?: string;
  quality?: string;
  checkedAt?: number;
  error?: string;
}

export function AdminWhatsApp() {
  const [st, setSt] = useState<WaStatus | null>(null);
  useEffect(() => onSnapshot(doc(db, "platform", "whatsappStatus"), (s) => setSt((s.data() as WaStatus) || {})), []);
  const webhook = `${location.origin}/api/whatsapp`;
  const configured = !!(st?.phoneNumberId && st.hasToken && st.hasAppSecret);
  return (
    <div className="space-y-6">
      <PageHeader title="ربط الواتساب" subtitle="رقم واتساب واحد للمنصة ترسل منه كل الشركات، وكل رسالة تحمل اسم الشركة. البيانات تُحفظ في الخادم فقط." />

      <div className={`card flex flex-wrap items-center justify-between gap-4 ${st?.connected ? "border-saudi-200 bg-saudi-50/40" : ""}`}>
        <div className="flex items-center gap-4">
          <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${st?.connected ? "bg-saudi-500 text-white" : "bg-slate-100 text-slate-400"}`}>
            {st?.connected ? <Wifi className="h-6 w-6" /> : <WifiOff className="h-6 w-6" />}
          </span>
          <div>
            <div className="font-bold">{st?.connected ? "متصل" : configured ? "محفوظ — لم يُختبر بنجاح بعد" : "غير مربوط"}</div>
            <div className="text-sm text-slate-500">
              {st?.connected ? <><span className="num">{st.displayPhone}</span> · {st.verifiedName}{st.quality ? ` · الجودة ${st.quality}` : ""}</> : st?.error || "أدخل بيانات الربط من Meta بالأسفل"}
            </div>
          </div>
        </div>
        {st?.checkedAt && <span className="text-xs text-slate-400">آخر فحص <span className="num">{new Date(st.checkedAt).toLocaleString("en-GB")}</span></span>}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ConnectionForm st={st} />
        <div className="space-y-6">
          <div className="card space-y-3">
            <h2 className="font-bold">الـ Webhook في Meta</h2>
            <p className="text-sm text-slate-500">في تطبيق Meta: WhatsApp ← Configuration ← Webhook ← Edit، ثم اشترك في <span className="num font-semibold">messages</span>.</p>
            <Field label="Callback URL"><div className="flex gap-2"><input className="input num text-start" readOnly value={webhook} /><CopyButton text={webhook} /></div></Field>
            <Field label="Verify token">
              <div className="flex gap-2"><input className="input num text-start" readOnly value={st?.verifyToken || "يظهر بعد حفظ بيانات الربط"} />{st?.verifyToken && <CopyButton text={st.verifyToken} />}</div>
            </Field>
          </div>
          <TestCard disabled={!configured} />
        </div>
      </div>
      <TemplatesCard />
    </div>
  );
}

function ConnectionForm({ st }: { st: WaStatus | null }) {
  const [f, setF] = useState({ phoneNumberId: "", token: "", appSecret: "", lang: "ar" });
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (st) setF((x) => ({ ...x, phoneNumberId: x.phoneNumberId || st.phoneNumberId || "", lang: st.lang || "ar" })); }, [st]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await call("saveWhatsApp")(f);
      setF({ ...f, token: "", appSecret: "" });
      setOk(true);
      setTimeout(() => setOk(false), 2500);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const kept = "محفوظ — اتركه فارغاً للإبقاء عليه";
  return (
    <form onSubmit={save} className="card space-y-4">
      <h2 className="font-bold">بيانات الربط</h2>
      <Field label="Phone number ID" hint="من WhatsApp ← API Setup. رقم طويل، وليس رقم الجوال.">
        <input className="input num text-start" value={f.phoneNumberId} onChange={(e) => setF({ ...f, phoneNumberId: e.target.value.trim() })} required inputMode="numeric" />
      </Field>
      <Field label="Access token (دائم)" hint="من Business settings ← System users ← Generate token، بصلاحيتي whatsapp_business_messaging و whatsapp_business_management">
        <input className="input num text-start" type="password" value={f.token} onChange={(e) => setF({ ...f, token: e.target.value })} placeholder={st?.hasToken ? kept : ""} autoComplete="off" />
      </Field>
      <Field label="App secret" hint="من صفحة التطبيق ← App settings ← Basic">
        <input className="input num text-start" type="password" value={f.appSecret} onChange={(e) => setF({ ...f, appSecret: e.target.value })} placeholder={st?.hasAppSecret ? kept : ""} autoComplete="off" />
      </Field>
      <Field label="لغة القوالب في Meta">
        <select className="input" value={f.lang} onChange={(e) => setF({ ...f, lang: e.target.value })}>
          <option value="ar">Arabic (ar)</option>
          <option value="ar_SA">Arabic — Saudi Arabia (ar_SA)</option>
        </select>
      </Field>
      <ErrorNote text={err} />
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={busy}>حفظ</button>
        {ok && <span className="text-sm font-semibold text-saudi-500">تم الحفظ ✓</span>}
      </div>
    </form>
  );
}

function TestCard({ disabled }: { disabled: boolean }) {
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ ok: boolean; text: string } | null>(null);
  async function test(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setRes(null);
    try {
      const r = await call<unknown, { connected: boolean; error?: string; displayPhone?: string; sent: boolean | null; sendError?: string }>("testWhatsApp")({ to });
      if (!r.connected) setRes({ ok: false, text: `فشل الاتصال: ${r.error}` });
      else if (r.sent === false) setRes({ ok: false, text: `الاتصال سليم، لكن لم تُرسل رسالة التجربة: ${r.sendError}` });
      else setRes({ ok: true, text: r.sent ? "الاتصال سليم، وأُرسلت رسالة تجربة (hello_world) إلى الرقم." : "الاتصال سليم." });
    } catch (e) {
      setRes({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={test} className="card space-y-3">
      <h2 className="font-bold">اختبار الربط</h2>
      <Field label="رقم لاستقبال رسالة تجربة (اختياري)" hint="يرسل قالب Meta الجاهز hello_world">
        <input className="input num text-start" value={to} onChange={(e) => setTo(e.target.value)} placeholder="05XXXXXXXX" />
      </Field>
      <button className="btn-saudi" disabled={disabled || busy}>{busy ? "جارٍ الفحص…" : "اختبار"}</button>
      {res && <p className={`rounded-xl px-3 py-2 text-sm ${res.ok ? "bg-saudi-50 text-saudi-700" : "bg-red-50 text-red-700"}`}>{res.text}</p>}
    </form>
  );
}

function TemplatesCard() {
  return (
    <div className="card space-y-4">
      <div>
        <h2 className="font-bold">القوالب المطلوب اعتمادها في Meta</h2>
        <p className="text-sm text-slate-500">WhatsApp Manager ← Message templates ← Create. التصنيف Utility، واللغة نفس لغة القوالب أعلاه. انسخ الاسم والنص كما هما.</p>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {Object.values(TEMPLATES).map((t) => (
          <div key={t.name} className="min-w-0 rounded-xl border border-slate-100 bg-sand-50 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="num min-w-0 break-all text-sm font-semibold">{t.name}</span>
              <CopyButton text={t.name} />
            </div>
            <p className="mt-2 text-sm leading-7 text-slate-700">{t.body}</p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-500">{t.buttons ? `أزرار Quick reply: ${t.buttons.join(" · ")}` : "بدون أزرار"}</span>
              <CopyButton text={t.body} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ───────────────────────── System admins ───────────────────────── */

export function AdminTeam() {
  const [rows, setRows] = useState<(PlatformAdmin & { id: string })[]>([]);
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => onSnapshot(collection(db, "platformAdmins"), (s) => setRows(s.docs.map((d) => ({ ...(d.data() as PlatformAdmin), id: d.id })))), []);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      await call("addPlatformAdmin")(f);
      setF({ name: "", email: "", password: "" });
    } catch (e) {
      setErr(errorText(e));
    }
  }
  return (
    <div className="space-y-6">
      <PageHeader title="مدراء النظام" subtitle="من يستطيع إضافة الشركات وإيقافها وربط الواتساب." />
      <div className="card">
        <ul className="divide-y divide-slate-100">
          {rows.map((a) => (
            <li key={a.id} className="flex items-center justify-between py-2.5 text-sm">
              <span className="font-semibold">{a.name}</span>
              <span className="num text-slate-500">{a.email}</span>
            </li>
          ))}
        </ul>
      </div>
      <form onSubmit={add} className="card space-y-3">
        <h2 className="font-bold">إضافة مدير نظام</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="الاسم"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
          <Field label="البريد"><input className="input num text-start" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></Field>
          <Field label="كلمة المرور"><input className="input num text-start" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} minLength={8} required autoComplete="off" /></Field>
        </div>
        <ErrorNote text={err} />
        <button className="btn-primary"><Plus className="h-4 w-4" /> إضافة</button>
      </form>
      <PublicContact />
    </div>
  );
}

/** Contact shown on the public homepage (the "request a demo" buttons). */
function PublicContact() {
  const [f, setF] = useState({ phone: "", email: "", legalName: "", crNumber: "" });
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { getDoc(doc(db, "platform", "public")).then((s) => s.exists() && setF({ phone: "", email: "", legalName: "", crNumber: "", ...(s.data() as { phone?: string; email?: string; legalName?: string; crNumber?: string }) })); }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const phone = f.phone ? normalizePhone(f.phone) : "";
    if (f.phone && !phone) return setMsg("رقم الجوال غير صحيح");
    try {
      await setDoc(doc(db, "platform", "public"), { phone, email: f.email.trim(), legalName: f.legalName.trim(), crNumber: f.crNumber.trim(), updatedAt: Date.now() });
      setF({ ...f, phone: phone || "" });
      setMsg("حُفظ، ويظهر الآن في الصفحة الرئيسية");
    } catch (e) {
      setMsg(errorText(e));
    }
  }
  return (
    <form onSubmit={save} className="card space-y-3">
      <h2 className="font-bold">التواصل والجهة القانونية</h2>
      <p className="text-sm text-slate-500">زر «اطلب عرضاً تجريبياً» يفتح واتساب على هذا الرقم، أو البريد إن لم يوجد رقم.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="واتساب المبيعات"><input className="input num text-start" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="05xxxxxxxx" /></Field>
        <Field label="البريد"><input className="input num text-start" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="الاسم القانوني للمنشأة" hint="يظهر في الخصوصية والشروط"><input className="input" value={f.legalName} onChange={(e) => setF({ ...f, legalName: e.target.value })} /></Field>
        <Field label="رقم السجل التجاري"><input className="input num text-start" value={f.crNumber} onChange={(e) => setF({ ...f, crNumber: e.target.value })} /></Field>
      </div>
      {msg && <p className="text-sm text-saudi-600">{msg}</p>}
      <button className="btn-primary">حفظ</button>
    </form>
  );
}
