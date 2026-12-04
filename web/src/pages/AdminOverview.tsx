import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BarList, Hero, SERIES } from "../components/charts";
import { Badge, ErrorNote, Money, PageHeader } from "../components/ui";
import { call, errorText } from "../lib/firebase";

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

/** System admin dashboard: the whole platform at a glance, and each company side by side. */
export function AdminOverview() {
  const [data, setData] = useState<{ rows: Row[]; generatedAt: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="لوحة المؤشرات"
        subtitle={data ? `كل الشركات · آخر تحديث ${new Date(data.generatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : "كل الشركات"}
        actions={<button className="btn-ghost" onClick={load} disabled={busy}><RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> تحديث</button>}
      />
      <ErrorNote text={err} />
      <div className="card grid grid-cols-2 gap-6 sm:grid-cols-3 xl:grid-cols-6">
        <Hero label="شركات فعّالة" value={data ? active : "…"} sub={data ? `من ${rows.length}` : undefined} />
        <Hero label="الوحدات" value={data ? units.toLocaleString("en-US") : "…"} />
        <Hero label="نسبة الإشغال" value={occupancy === null ? "—" : `${occupancy}%`} tone="text-saudi-500" />
        <Hero label="عقود نشطة" value={data ? sum("contracts").toLocaleString("en-US") : "…"} />
        <Hero label="دفعات متأخرة" value={data ? sum("late").toLocaleString("en-US") : "…"} tone={sum("late") ? "text-amber-700" : "text-ink-900"} />
        <Hero label="رسائل واتساب" value={data ? sum("messages").toLocaleString("en-US") : "…"} sub="آخر 30 يوماً" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.6fr]">
        <section className="card">
          <h2 className="font-bold">الوحدات حسب الشركة</h2>
          <p className="mb-5 mt-0.5 text-xs text-slate-400">أكبر 8 شركات</p>
          {top.length ? <BarList rows={top.map((r) => ({ key: r.id, label: r.name, value: r.units }))} /> : <p className="text-sm text-slate-400">لا بيانات بعد</p>}
        </section>
        <section className="card p-0">
          <div className="flex items-center justify-between p-5 pb-3">
            <h2 className="font-bold">الشركات</h2>
            <Link to="/admin/companies" className="text-sm font-semibold text-brand-700">إدارة الشركات ←</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr><th className="th">الشركة</th><th className="th">الوحدات</th><th className="th">الإشغال</th><th className="th">عقود نشطة</th><th className="th">متأخرة</th><th className="th">محصّل الشهر</th><th className="th">رسائل 30 يوماً</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="td">
                      <span className="font-semibold">{r.name}</span>
                      {r.suspended && <span className="ms-2"><Badge tone="bg-slate-100 text-slate-500">موقوفة</Badge></span>}
                    </td>
                    <td className="td num">{r.units}</td>
                    <td className="td">
                      <span className="flex items-center gap-2">
                        <span className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-100"><span className="block h-full" style={{ width: `${r.units ? (r.rented / r.units) * 100 : 0}%`, background: SERIES[1] }} /></span>
                        <span className="num text-xs">{r.units ? Math.round((r.rented / r.units) * 100) : 0}%</span>
                      </span>
                    </td>
                    <td className="td num">{r.contracts}</td>
                    <td className={`td num ${r.late ? "font-semibold text-amber-700" : ""}`}>{r.late}</td>
                    <td className="td"><Money h={r.collected} /></td>
                    <td className="td num">{r.messages}</td>
                  </tr>
                ))}
                {data && rows.length === 0 && <tr><td className="td text-center text-slate-400" colSpan={7}>لا توجد شركات بعد</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
