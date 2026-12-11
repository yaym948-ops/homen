import { CalendarPlus, Download } from "lucide-react";
import { useState } from "react";
import { call, errorText } from "../lib/firebase";
import { SUB_STATE_LABEL, addDays, daysLeft, subState, todayRiyadh, type Company } from "../lib/format";

/** System-admin helpers shared by the companies and subscriptions pages. */

type Row = Company & { id: string };

export const EXTEND_DAYS = 30;

/** New end date when adding `days`: from the current end, or from today if it already passed. */
export function extendedEnd(end: string, days: number, today = todayRiyadh()): string {
  return addDays(end >= today ? end : addDays(today, -1), days);
}

/** "+30 يوماً" on a company row: keeps the plan and period, moves the end date. */
export function QuickExtend({ row, days = EXTEND_DAYS }: { row: Row; days?: number }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const s = row.subscription;
  if (!s) return null;
  async function go() {
    const end = extendedEnd(s!.end, days);
    if (!confirm(`تمديد اشتراك ${row.displayName || row.name} ${days} يوماً؟\nالباقة: ${s!.planName}\nينتهي حالياً: ${s!.end}\nسينتهي في: ${end}`)) return;
    setBusy(true);
    try {
      await call("adminSetSubscription")({ companyId: row.id, action: "set", planId: s!.planId || "", period: s!.planId ? s!.period : "trial", end });
      setDone(true);
      setTimeout(() => setDone(false), 2500);
    } catch (e) {
      alert(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" className="btn-ghost whitespace-nowrap px-2.5 py-1.5 text-xs text-saudi-700" onClick={go} disabled={busy} data-extend title={`تمديد ${days} يوماً`}>
      <CalendarPlus className="h-3.5 w-3.5" /> {done ? "تم التمديد" : busy ? "…" : <><span className="num" dir="ltr">+{days}</span> يوماً</>}
    </button>
  );
}

const PERIOD_LABEL: Record<string, string> = { trial: "تجربة", monthly: "شهري", yearly: "سنوي" };

/** Excel file with every company and its subscription. */
export async function exportCompanies(rows: Row[], name = "homen-companies") {
  const E = (await import("exceljs")).default;
  const today = todayRiyadh();
  const wb = new E.Workbook();
  const ws = wb.addWorksheet("الشركات", { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
  ws.columns = [
    { header: "الشركة", key: "name", width: 30 },
    { header: "الاسم في الرسائل", key: "displayName", width: 22 },
    { header: "رقم التواصل", key: "phone", width: 15 },
    { header: "الحالة", key: "status", width: 12 },
    { header: "حالة الاشتراك", key: "state", width: 14 },
    { header: "الباقة", key: "plan", width: 16 },
    { header: "الفترة", key: "period", width: 10 },
    { header: "بداية الفترة", key: "start", width: 13 },
    { header: "نهاية الفترة", key: "end", width: 13 },
    { header: "الأيام المتبقية", key: "left", width: 14 },
    { header: "الوحدات", key: "units", width: 10 },
    { header: "حد الباقة", key: "max", width: 10 },
    { header: "تسجيل ذاتي", key: "self", width: 11 },
    { header: "تاريخ الإنشاء", key: "created", width: 13 },
  ];
  for (const r of rows) {
    const s = r.subscription;
    ws.addRow({
      name: r.name,
      displayName: r.displayName,
      phone: r.phone || "",
      status: r.suspended ? "موقوفة" : "فعّالة",
      state: SUB_STATE_LABEL[subState(s, today)],
      plan: s?.planName || "",
      period: s ? PERIOD_LABEL[s.period] || s.period : "",
      start: s?.start || "",
      end: s?.end || "",
      left: s ? daysLeft(s, today) : "",
      units: r.unitCount ?? 0,
      max: s ? (s.maxUnits ?? "بلا حد") : "",
      self: r.selfSignup ? "نعم" : "",
      created: r.createdAt ? new Date(r.createdAt).toLocaleDateString("en-CA") : "",
    });
  }
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F9A96" } };
  ws.autoFilter = { from: "A1", to: { row: 1, column: ws.columns.length } };
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}-${today}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportButton({ rows, name }: { rows: Row[] | null; name?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="btn-ghost border border-slate-200"
      disabled={!rows?.length || busy}
      data-export
      onClick={async () => { setBusy(true); try { await exportCompanies(rows!, name); } catch (e) { alert(errorText(e)); } finally { setBusy(false); } }}
    >
      <Download className="h-4 w-4" /> {busy ? "جارٍ التصدير…" : "تصدير Excel"}
    </button>
  );
}
