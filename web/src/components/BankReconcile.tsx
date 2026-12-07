import type ExcelJS from "exceljs";
import { CheckCircle2, Landmark, Loader2, Upload } from "lucide-react";
import { useState } from "react";
import { parseStatement, type BankLine } from "../../../functions/src/core/bankrec";
import type { Cell } from "../../../functions/src/core/dataimport";
import { call, errorText } from "../lib/firebase";
import { Money, Modal } from "./ui";

/**
 * Upload a bank statement (Excel or CSV). Incoming transfers that surely belong to a tenant's
 * installment are recorded as paid at once; the rest are listed for the agent to pick or skip.
 */

interface InstInfo { id: string; tenantName: string; unitName: string; dueDate: string; amount: number; invoice: string }
interface Result { key: string; status: "auto" | "suggest" | "none"; reason?: string; installment?: InstInfo; candidates?: InstInfo[] }
interface Response { duplicates: number; results: Result[] }

function cellValue(v: ExcelJS.CellValue): Cell {
  if (v == null) return null;
  if (v instanceof Date || typeof v !== "object") return v as Cell;
  if ("result" in v) return cellValue(v.result as ExcelJS.CellValue);
  if ("richText" in v) return v.richText.map((r) => r.text).join("");
  if ("text" in v) return String(v.text);
  return null;
}

/** CSV with "," or ";" and quoted fields. */
function parseCsv(t: string): Cell[][] {
  const first = t.split(/\r?\n/, 1)[0] || "";
  const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
  const rows: Cell[][] = [];
  let row: string[] = [], cur = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"' && t[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      row.push(cur); rows.push(row); row = []; cur = "";
    } else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

async function readRows(file: File): Promise<Cell[][]> {
  if (/\.csv$/i.test(file.name)) return parseCsv((await file.text()).replace(/^﻿/, ""));
  if (!/\.xlsx$/i.test(file.name)) throw new Error("ارفع الكشف بصيغة Excel (xlsx) أو CSV. إن كان بصيغة xls القديمة فاحفظه من Excel بصيغة xlsx.");
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.worksheets[0];
  const rows: Cell[][] = [];
  for (let r = 1; r <= (ws?.rowCount || 0); r++) rows.push(((ws.getRow(r).values as ExcelJS.CellValue[]) || []).slice(1).map(cellValue));
  return rows;
}

export function BankReconcileButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn-ghost" onClick={() => setOpen(true)}><Landmark className="h-4 w-4" /> مطابقة كشف البنك</button>
      {open && <BankReconcile onClose={() => setOpen(false)} />}
    </>
  );
}

function BankReconcile({ onClose }: { onClose: () => void }) {
  const [lines, setLines] = useState<BankLine[] | null>(null);
  const [res, setRes] = useState<Response | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setErr(null); setRes(null); setLines(null);
    try {
      const p = parseStatement(await readRows(file));
      if (p.error) return setErr(p.error);
      if (!p.lines.length) return setErr("لا توجد حوالات واردة (دائنة) في الكشف");
      setLines(p.lines);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }
  async function run() {
    if (!lines) return;
    setBusy(true); setErr(null);
    try {
      setRes((await call<unknown, Response>("reconcileBank")({ lines })) as Response);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const byKey = new Map((lines || []).map((l) => [l.key, l]));
  const auto = res?.results.filter((r) => r.status === "auto") || [];
  const suggest = res?.results.filter((r) => r.status === "suggest" && r.candidates?.length) || [];
  const none = res?.results.filter((r) => r.status === "none" || (r.status === "suggest" && !r.candidates?.length)) || [];
  const range = lines?.length ? [lines.reduce((a, l) => (l.date < a ? l.date : a), lines[0].date), lines.reduce((a, l) => (l.date > a ? l.date : a), lines[0].date)] : null;

  return (
    <Modal open wide title="مطابقة كشف الحساب البنكي" onClose={onClose}>
      {!res ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            نزّل كشف الحساب من بنكك بصيغة Excel أو CSV وارفعه هنا. نطابق كل حوالة واردة مع دفعات المستأجرين: المؤكد منها (رقم مرجع إيصال واتساب، أو رقم الفاتورة، أو اسم المستأجر مع نفس المبلغ) يُسجَّل مسدداً فوراً ويصل المستأجر إيصاله، والباقي تختار له الدفعة بنفسك. رفع نفس الكشف مرتين لا يكرر شيئاً.
          </p>
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 p-6 text-sm text-slate-500 hover:border-brand-300">
            <Upload className="h-6 w-6" />
            اختر ملف الكشف (xlsx أو csv)
            <input type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          {lines && range && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm">
              <span>وُجدت <b className="num">{lines.length}</b> حوالة واردة من <span className="num">{range[0]}</span> إلى <span className="num">{range[1]}</span></span>
              <button className="btn-primary" disabled={busy} onClick={run}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} مطابقة واعتماد</button>
            </div>
          )}
          {err && <p className="text-sm text-red-700">{err}</p>}
        </div>
      ) : (
        <div className="space-y-5 text-sm">
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat n={auto.length} label="اعتُمدت تلقائياً" tone="text-saudi-600" />
            <Stat n={suggest.length} label="تحتاج اختيارك" tone="text-amber-700" />
            <Stat n={none.length + res.duplicates} label="لا تطابق / مسجلة سابقاً" tone="text-slate-500" />
          </div>
          {auto.length > 0 && (
            <section>
              <h3 className="mb-2 font-bold">اعتُمدت وأُرسل الإيصال للمستأجر</h3>
              <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-100">
                {auto.map((r) => {
                  const l = byKey.get(r.key)!;
                  return (
                    <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 p-2">
                      <span><CheckCircle2 className="inline h-4 w-4 text-saudi-600" /> {r.installment!.tenantName} · {r.installment!.unitName} · دفعة <span className="num">{r.installment!.dueDate}</span></span>
                      <span className="text-xs text-slate-500"><Money h={l.amount} /> · <span className="num">{l.date}</span> · {r.reason}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {suggest.length > 0 && (
            <section>
              <h3 className="mb-2 font-bold">اختر الدفعة لكل حوالة</h3>
              <div className="space-y-2">{suggest.map((r) => <Suggestion key={r.key} r={r} line={byKey.get(r.key)!} />)}</div>
            </section>
          )}
          {none.length > 0 && (
            <details>
              <summary className="cursor-pointer font-bold text-slate-600">حوالات لا تطابق أي دفعة مفتوحة ({none.length})</summary>
              <ul className="mt-2 space-y-1 text-xs text-slate-500">
                {none.map((r) => { const l = byKey.get(r.key)!; return <li key={r.key}><span className="num">{l.date}</span> · <Money h={l.amount} /> · {l.description || "—"}</li>; })}
              </ul>
              <p className="mt-2 text-xs text-slate-400">إن كانت إحداها إيجاراً بمبلغ مختلف فسجّلها من «تسجيل سداد».</p>
            </details>
          )}
          <button className="btn-ghost" onClick={onClose}>إغلاق</button>
        </div>
      )}
    </Modal>
  );
}

function Stat({ n, label, tone }: { n: number; label: string; tone: string }) {
  return <div className="rounded-xl bg-slate-50 p-3"><div className={`num text-2xl font-bold ${tone}`}>{n}</div><div className="text-xs text-slate-500">{label}</div></div>;
}

function Suggestion({ r, line }: { r: Result; line: BankLine }) {
  const [id, setId] = useState(r.candidates![0].id);
  const [state, setState] = useState<"idle" | "busy" | "done" | "skipped">("idle");
  const [err, setErr] = useState<string | null>(null);
  async function confirm() {
    setState("busy"); setErr(null);
    try {
      await call("confirmBankLine")({ line, installmentId: id });
      setState("done");
    } catch (e) {
      setErr(errorText(e)); setState("idle");
    }
  }
  if (state === "skipped") return null;
  return (
    <div className="rounded-xl p-3 ring-1 ring-slate-200">
      <div className="mb-2 flex flex-wrap justify-between gap-2">
        <span className="font-semibold"><Money h={line.amount} /> · <span className="num">{line.date}</span></span>
        <span className="text-xs text-slate-500">{line.description || "بلا وصف"}</span>
      </div>
      {state === "done" ? (
        <p className="text-saudi-600"><CheckCircle2 className="inline h-4 w-4" /> اعتُمدت وأُرسل الإيصال للمستأجر</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <select className="input min-w-0 flex-1 py-1.5" value={id} onChange={(e) => setId(e.target.value)} aria-label="الدفعة">
            {r.candidates!.map((c) => <option key={c.id} value={c.id}>{c.tenantName} · {c.unitName} · {c.dueDate} · {(c.amount / 100).toLocaleString("en-US")} ر.س</option>)}
          </select>
          <button className="btn-primary px-3 py-1.5" disabled={state === "busy"} onClick={confirm}>{state === "busy" && <Loader2 className="h-4 w-4 animate-spin" />} اعتماد</button>
          <button className="btn-ghost px-3 py-1.5" onClick={() => setState("skipped")}>تجاهل</button>
        </div>
      )}
      {err && <p className="mt-1 text-xs text-red-700">{err}</p>}
    </div>
  );
}
