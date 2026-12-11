import { AlertTriangle, Building2, Clock, CreditCard, FileText, MessageCircle, RefreshCw, Search, Sparkles, Wallet } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BarList, SERIES, SplitBar, riyals } from "../components/charts";
import { Badge, ErrorNote, Money, PageHeader, Ring } from "../components/ui";
import { call, errorText } from "../lib/firebase";
import { SUB_STATE_LABEL, addDays, daysLeft, subState, todayRiyadh, type SubState } from "../lib/format";
import { useCompanies } from "./Admin";
import { STATE_TONE } from "./Subscription";

interface Row {
  id: string;
  name: string;
  suspended: boolean;
  units: number;
  rented: number;
  contracts: number;
  late: number;
  messages: number;
  collected: number;
}

type SortKey = "units" | "late" | "collected" | "messages";

/** System admin dashboard: the whole platform at a glance, subscriptions to follow up, and each company side by side. */
export function AdminOverview() {
  const [data, setData] = useState<{ rows: Row[]; generatedAt: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("units");
  const companies = useCompanies();
  const today = todayRiyadh();
  async function load() {
    setBusy(true);
    setErr(null);
    try {
      setData(await call<unknown, { rows: Row[]; generatedAt: number }>("adminStats")({}));
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => { load(); }, []);

  const rows = data?.rows || [];
  const sum = (k: keyof Row) => rows.reduce((a, r) => a + (r[k] as number), 0);
  const active = rows.filter((r) => !r.suspended).length;
  const units = sum("units");
  const occupancy = units ? Math.round((sum("rented") / units) * 100) : null;
  const top = [...rows].sort((a, b) => b.units - a.units).slice(0, 8);
  const subOf = useMemo(() => new Map((companies || []).map((c) => [c.id, c.subscription])), [companies]);
  const term = q.trim();
  const list = [...rows].filter((r) => !term || r.name.includes(term)).sort((a, b) => b[sort] - a[sort]);
  const dash = (v: string | number) => (data ? v : "…");

  const tiles = [
    { label: "شركات فعّالة", icon: Building2, value: dash(active), sub: data ? `من ${rows.length} شركة` : "" },
    { label: "عقود نشطة", icon: FileText, value: dash(sum("contracts").toLocaleString("en-US")), sub: data ? `${units.toLocaleString("en-US")} وحدة` : "" },
    { label: "محصّل الشهر", icon: Wallet, value: data ? riyals(sum("collected")) : "…", sub: "كل الشركات" },
    { label: "دفعات متأخرة", icon: AlertTriangle, value: dash(sum("late").toLocaleString("en-US")), warn: sum("late") > 0, sub: "لدى كل الشركات" },
    { label: "رسائل واتساب", icon: MessageCircle, value: dash(sum("messages").toLocaleString("en-US")), sub: "آخر 30 يوماً" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="لوحة المؤشرات"
        subtitle={data ? `كل الشركات · آخر تحديث ${new Date(data.generatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : "كل الشركات"}
        actions={<button className="btn-ghost" onClick={load} disabled={busy}><RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> تحديث</button>}
      />
      <ErrorNote text={err} />

      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 p-5 text-white shadow-[0_20px_40px_-24px_rgba(15,154,150,0.8)] sm:p-8" data-hero data-admin-hero>
        <div className="najdi-light pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative grid gap-5 lg:grid-cols-[auto_1fr] lg:items-center lg:gap-8">
          <div className="flex items-center gap-4">
            <div className="relative">
              <Ring pct={occupancy ?? 0} className="h-24 w-24 sm:h-28 sm:w-28" track="rgba(255,255,255,0.2)" color="#fff" width={9} label={`نسبة الإشغال ${occupancy ?? 0}%`} />
              <span className="absolute inset-0 flex items-center justify-center text-2xl font-bold"><span className="num">{occupancy === null ? "—" : `${occupancy}%`}</span></span>
            </div>
            <div>
              <div className="text-sm font-semibold">نسبة الإشغال</div>
              <div className="mt-1 max-w-[12rem] text-xs leading-relaxed text-white/70">الوحدات المؤجرة من كل وحدات المنصة</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-5">
            {tiles.map((k) => (
              <div key={k.label} className="min-w-0 rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/15 backdrop-blur sm:p-4">
                <div className="flex items-center gap-1.5 text-xs font-medium text-white/75"><k.icon className="h-3.5 w-3.5" aria-hidden="true" /> {k.label}</div>
                <div className={`mt-1.5 text-[clamp(15px,5.2vw,20px)] font-bold leading-tight sm:text-2xl ${k.warn ? "text-amber-200" : "text-white"}`}><span className="num">{k.value}</span></div>
                {k.sub && <div className="mt-0.5 truncate text-xs text-white/65">{k.sub}</div>}
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <Subscriptions companies={companies} today={today} />
        <NewCompanies companies={companies} today={today} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.8fr]">
        <section className="card">
          <h2 className="font-bold">الوحدات حسب الشركة</h2>
          <p className="mb-5 mt-0.5 text-xs text-slate-400">أكبر 8 شركات</p>
          {top.length ? <BarList rows={top.map((r) => ({ key: r.id, label: r.name, value: r.units }))} /> : <p className="text-sm text-slate-400">لا بيانات بعد</p>}
        </section>
        <section className="card p-0" data-admin-companies>
          <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-3">
            <h2 className="font-bold">الشركات</h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input className="input w-44 py-2 ps-9 text-sm" type="search" placeholder="بحث بالاسم" value={q} onChange={(e) => setQ(e.target.value)} data-admin-search />
              </div>
              <select className="input w-auto py-2 text-sm" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="ترتيب الشركات" data-admin-sort>
                <option value="units">الأكثر وحدات</option>
                <option value="late">الأكثر تأخراً</option>
                <option value="collected">الأعلى تحصيلاً</option>
                <option value="messages">الأكثر رسائل</option>
              </select>
              <Link to="/admin/companies" className="text-sm font-semibold text-brand-700">إدارة ←</Link>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="stack w-full">
              <thead>
                <tr><th className="th">الشركة</th><th className="th">الاشتراك</th><th className="th">الوحدات</th><th className="th">الإشغال</th><th className="th">متأخرة</th><th className="th">محصّل الشهر</th><th className="th">رسائل 30 يوماً</th></tr>
              </thead>
              <tbody>
                {list.map((r) => {
                  const st = subState(subOf.get(r.id), today);
                  return (
                    <tr key={r.id} className="border-t border-slate-100" data-admin-row>
                      <td className="td">
                        <span className="font-semibold">{r.name}</span>
                        {r.suspended && <span className="ms-2"><Badge tone="bg-slate-100 text-slate-500">موقوفة</Badge></span>}
                      </td>
                      <td className="td whitespace-nowrap" data-label="الاشتراك"><Badge tone={STATE_TONE[st]}>{SUB_STATE_LABEL[st]}</Badge></td>
                      <td className="td num" data-label="الوحدات">{r.units}</td>
                      <td className="td" data-label="الإشغال">
                        <span className="flex items-center gap-2">
                          <span className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-100"><span className="block h-full" style={{ width: `${r.units ? (r.rented / r.units) * 100 : 0}%`, background: SERIES[1] }} /></span>
                          <span className="num text-xs">{r.units ? Math.round((r.rented / r.units) * 100) : 0}%</span>
                        </span>
                      </td>
                      <td className={`td num ${r.late ? "font-semibold text-amber-700" : ""}`} data-label="متأخرة">{r.late}</td>
                      <td className="td" data-label="محصّل الشهر"><Money h={r.collected} /></td>
                      <td className="td num" data-label="رسائل 30 يوماً">{r.messages}</td>
                    </tr>
                  );
                })}
                {data && list.length === 0 && <tr><td className="td text-center text-slate-400" colSpan={7}>{term ? `لا شركة باسم «${term}»` : "لا توجد شركات بعد"}</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

type Companies = ReturnType<typeof useCompanies>;

/** Subscription mix, and the companies to contact: trials and paid periods ending within 7 days, grace, read-only. */
function Subscriptions({ companies, today }: { companies: Companies; today: string }) {
  const all = companies || [];
  const count = (s: SubState) => all.filter((c) => subState(c.subscription, today) === s).length;
  const soon = all
    .map((c) => ({ c, st: subState(c.subscription, today), left: c.subscription ? daysLeft(c.subscription, today) : null }))
    .filter(({ st, left }) => st === "grace" || st === "readonly" || ((st === "trial" || st === "active") && left !== null && left <= 7))
    .sort((a, b) => (a.left ?? -99) - (b.left ?? -99))
    .slice(0, 6);
  return (
    <section className="card" data-admin-subs>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-bold"><CreditCard className="h-4 w-4 text-brand-600" aria-hidden="true" /> الاشتراكات</h2>
        <Link to="/admin/subscriptions" className="text-sm font-semibold text-brand-700">اشتراكات الشركات ←</Link>
      </div>
      <div className="mb-4 grid grid-cols-4 gap-2 text-center">
        {(["trial", "active", "grace", "readonly"] as const).map((s) => (
          <div key={s} className="rounded-xl border border-slate-200/70 bg-slate-50/70 px-1 py-2.5">
            <div className={`num text-xl font-bold ${s === "readonly" && count(s) ? "text-red-600" : s === "grace" && count(s) ? "text-amber-700" : ""}`}>{companies ? count(s) : "…"}</div>
            <div className="truncate text-[11px] text-slate-500">{SUB_STATE_LABEL[s]}</div>
          </div>
        ))}
      </div>
      <SplitBar parts={[
        { name: SUB_STATE_LABEL.trial, value: count("trial"), color: SERIES[0] },
        { name: SUB_STATE_LABEL.active, value: count("active"), color: SERIES[1] },
        { name: `${SUB_STATE_LABEL.grace} / ${SUB_STATE_LABEL.readonly}`, value: count("grace") + count("readonly"), color: SERIES[2] },
      ]} />
      <div className="mb-2 mt-5 flex items-center gap-1.5 text-sm font-semibold text-slate-600"><Clock className="h-4 w-4" aria-hidden="true" /> تحتاج متابعة</div>
      <ul className="divide-y divide-slate-100 text-sm" data-admin-followup>
        {soon.map(({ c, st, left }) => (
          <li key={c.id} className="flex items-center justify-between gap-2 py-2">
            <span className="min-w-0 truncate font-semibold">{c.displayName || c.name} <span className="font-normal text-slate-400">· {c.subscription?.planName}</span></span>
            <span className="flex shrink-0 items-center gap-2">
              <Badge tone={STATE_TONE[st]}>{SUB_STATE_LABEL[st]}</Badge>
              <span className={`text-xs ${left !== null && left < 0 ? "text-red-600" : "text-slate-500"}`}>{left === null ? "" : left < 0 ? <>انتهى منذ <span className="num">{-left}</span> يوماً</> : left === 0 ? "ينتهي اليوم" : <>باقٍ <span className="num">{left}</span> يوماً</>}</span>
            </span>
          </li>
        ))}
        {companies && soon.length === 0 && <li className="py-2 text-slate-400">لا اشتراكات تنتهي خلال أسبوع</li>}
      </ul>
    </section>
  );
}

/** Companies that joined in the last 30 days. */
function NewCompanies({ companies, today }: { companies: Companies; today: string }) {
  const since = Date.parse(addDays(today, -30) + "T00:00:00+03:00");
  const recent = (companies || []).filter((c) => (c.createdAt || 0) >= since);
  return (
    <section className="card" data-admin-new>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-bold"><Sparkles className="h-4 w-4 text-brand-600" aria-hidden="true" /> شركات جديدة</h2>
        <span className="text-xs text-slate-400">آخر 30 يوماً</span>
      </div>
      <div className="mb-4 flex items-baseline gap-2"><span className="num text-3xl font-bold">{companies ? recent.length : "…"}</span><span className="text-sm text-slate-500">شركة انضمت</span></div>
      <ul className="divide-y divide-slate-100 text-sm">
        {recent.slice(0, 6).map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-2 py-2">
            <span className="flex min-w-0 items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-xs font-bold text-brand-700">{(c.displayName || c.name || "؟").trim().charAt(0)}</span>
              <span className="min-w-0 truncate font-semibold">{c.displayName || c.name}</span>
            </span>
            <span className="num shrink-0 text-xs text-slate-500">{new Date(c.createdAt).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" })}</span>
          </li>
        ))}
        {companies && recent.length === 0 && <li className="py-2 text-slate-400">لا شركات جديدة هذا الشهر</li>}
      </ul>
    </section>
  );
}
