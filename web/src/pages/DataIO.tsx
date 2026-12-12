import { collection, doc, getDocs, writeBatch, type DocumentReference } from "firebase/firestore";
import { AlertTriangle, Building2, CheckCircle2, Clock, Download, FileSignature, FileSpreadsheet, Home, Loader2, Megaphone, PencilLine, Upload, Users, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type ExcelJS from "exceljs";
import { ErrorNote, PageHeader } from "../components/ui";
import { db, errorText } from "../lib/firebase";
import { FREQUENCY_LABEL, INSTALLMENT_STATUS, canAddUnits, todayRiyadh, type Contract, type Installment, type Property, type Tenant, type Unit } from "../lib/format";
import { useSession } from "../lib/session";
import { EXAMPLES, SHEETS, colKey, planImport, type Cell, type ImportPlan, type Row } from "../../../functions/src/core/dataimport";
import type { Expense, OwnerAccount, Payout } from "../../../functions/src/core/statement";
import { BROKER_EXAMPLES, BROKER_SHEETS, planBrokerImport, type BrokerPlan } from "../../../functions/src/core/brokerimport";
import type { Lead, Listing } from "../../../functions/src/core/broker";

/**
 * Excel import and export. Import fills an empty or partly filled account from the template
 * (owners, properties and units, contracts and tenants); nothing that exists is changed. Export
 * takes everything, payments and expenses included, as one workbook.
 */

const excel = async () => (await import("exceljs")).default;
type Snap = Awaited<ReturnType<typeof loadAll>>;

async function loadAll(cid: string) {
  const get = async <T,>(name: string) => (await getDocs(collection(db, "companies", cid, name))).docs.map((d) => ({ ...(d.data() as T), id: d.id }));
  const [owners, properties, units, tenants, contracts] = await Promise.all([
    get<OwnerAccount>("owners"), get<Property>("properties"), get<Unit>("units"), get<Tenant>("tenants"), get<Contract>("contracts"),
  ]);
  return { owners, properties, units, tenants, contracts };
}

function styleSheet(ws: ExcelJS.Worksheet, widths: number[]) {
  ws.views = [{ rightToLeft: true, state: "frozen", ySplit: 1 }];
  ws.columns = widths.map((w) => ({ width: w }));
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF19B3AE" } };
  h.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  h.height = 24;
}

async function download(wb: ExcelJS.Workbook, name: string) {
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const sarN = (h: number | undefined) => (h == null ? null : h / 100);
const phone0 = (p: string | undefined) => (p ? (p.startsWith("966") ? `0${p.slice(3)}` : `+${p}`) : "");
const day = (t: number | undefined) => (t ? new Date(t).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" }) : "");

async function templateBook() {
  const E = await excel();
  const wb = new E.Workbook();
  wb.creator = "homeN";
  for (const k of ["owners", "units", "contracts"] as const) {
    const ws = wb.addWorksheet(SHEETS[k].name);
    ws.addRow([...SHEETS[k].cols]);
    ws.addRow(EXAMPLES[k]);
    ws.getRow(2).font = { italic: true, color: { argb: "FF94A3B8" } };
    styleSheet(ws, SHEETS[k].cols.map((c) => Math.max(14, c.length + 6)));
  }
  const notes = wb.addWorksheet("تعليمات");
  [
    "احذف الصف الرمادي (المثال) في كل ورقة واكتب بياناتك تحته، ولا تغيّر عناوين الأعمدة.",
    "الأعمدة المعلّمة بـ * مطلوبة. الملاك يُطابَقون بالجوال، والعقارات بالاسم، والوحدات باسم العقار + اسم الوحدة.",
    "الموجود مسبقاً لا يُعدّل ولا يتكرر؛ يُتخطى فقط.",
    "التواريخ: 2026-01-31 أو 31/01/2026، ويُقبل الهجري مثل 1447/07/12.",
    "دورية الدفع: شهري، ربع سنوي، نصف سنوي، سنوي.",
    "دفعات مسددة: عدد الدفعات المحصّلة قبل الاستيراد. إن تركته فارغاً تُعدّ كل دفعة استحقت قبل اليوم مسددة، فلا تُرسل تذكيرات عنها.",
    "النوع: طويل (عقد إيجار) أو قصير (إيجار يومي). الفارغ = طويل.",
    "خاضع للضريبة: نعم للعقود التجارية إن كانت شركتك مسجلة في ضريبة القيمة المضافة (القيمة شاملة الضريبة)، وإلا فاتركه فارغاً أو لا.",
  ].forEach((t) => notes.addRow([t]));
  notes.views = [{ rightToLeft: true }];
  notes.getColumn(1).width = 110;
  return wb;
}

/** Plain values out of exceljs cells (rich text, formulas, links). */
function cellValue(v: ExcelJS.CellValue): Cell {
  if (v == null) return null;
  if (v instanceof Date || typeof v !== "object") return v as Cell;
  if ("result" in v) return cellValue(v.result as ExcelJS.CellValue);
  if ("richText" in v) return v.richText.map((r) => r.text).join("");
  if ("text" in v) return String(v.text);
  return null;
}

function readSheet(ws: ExcelJS.Worksheet | undefined): Row[] {
  if (!ws) return [];
  const header = (ws.getRow(1).values as ExcelJS.CellValue[]).map((v) => colKey(String(cellValue(v) ?? "")));
  const rows: Row[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const vals = ws.getRow(r).values as ExcelJS.CellValue[];
    const row: Row = {};
    header.forEach((h, i) => { if (h) row[h] = cellValue(vals[i]); });
    rows.push(row);
  }
  return rows;
}

const isExample = (rows: Row[], k: keyof typeof EXAMPLES) => {
  const first = rows[0];
  return !!first && SHEETS[k].cols.every((c, i) => String(cellValue(first[colKey(c)] as ExcelJS.CellValue) ?? "") === String(EXAMPLES[k][i] ?? ""));
};

const LAST_EXPORT = "homen.lastExport";
const readLast = () => { try { return Number(localStorage.getItem(LAST_EXPORT)) || 0; } catch { return 0; } };

/** Click or drop an .xlsx file. */
function DropZone({ onFile, busy, title, hint, name }: { onFile: (f: File | undefined) => void; busy: boolean; title: string; hint: string; name: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      role="button"
      tabIndex={0}
      data-dropzone={name}
      onClick={() => !busy && input.current?.click()}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.current?.click(); } }}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!busy) onFile(e.dataTransfer.files?.[0]); }}
      className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition ${over ? "border-brand-500 bg-brand-50" : "border-slate-200 bg-slate-50/60 hover:border-brand-300 hover:bg-brand-50/40"}`}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-sm ring-1 ring-slate-200">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}</span>
      <div className="font-bold">{busy ? "جارٍ قراءة الملف…" : title}</div>
      <div className="text-xs text-slate-500">{hint}</div>
      <input ref={input} type="file" accept=".xlsx" className="hidden" aria-label={title} onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}

function Step({ n, title, children, last }: { n: number; title: string; children: React.ReactNode; last?: boolean }) {
  return (
    <li className="relative flex gap-3 pb-6 last:pb-0" data-io-step>
      {!last && <span className="absolute start-[15px] top-9 bottom-0 w-px bg-slate-200" aria-hidden="true" />}
      <span className="num relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-700 ring-1 ring-brand-100">{n}</span>
      <div className="min-w-0 flex-1 pt-1"><div className="font-semibold">{title}</div><div className="mt-2">{children}</div></div>
    </li>
  );
}

export function DataIO() {
  const { cid, company, user } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [plan, setPlan] = useState<{ plan: ImportPlan; snap: Snap; file: string } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [lastExport, setLastExport] = useState(readLast);
  useEffect(() => { loadAll(cid).then((s) => setCounts({ owners: s.owners.length, properties: s.properties.length, units: s.units.length, contracts: s.contracts.filter((c) => c.status === "active").length })).catch(() => setCounts(null)); }, [cid, done]);

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setErr(null);
    try { await fn(); } catch (e) { console.error(e); setErr(errorText(e)); } finally { setBusy(null); }
  }

  const exportAll = () => run("export", async () => {
    const E = await excel();
    const s = await loadAll(cid);
    const get = async <T,>(name: string) => (await getDocs(collection(db, "companies", cid, name))).docs.map((d) => ({ ...(d.data() as T), id: d.id }));
    const [insts, expenses, payouts] = await Promise.all([get<Installment>("installments"), get<Expense>("expenses"), get<Payout>("payouts")]);
    const propName = new Map(s.properties.map((p) => [p.id, p.name]));
    const ownerOf = new Map(s.owners.map((o) => [o.id, o]));
    const unitOf = new Map(s.units.map((u) => [u.id, u]));
    const tenantOf = new Map(s.tenants.map((t) => [t.id, t]));
    const paidBy = new Map<string, number>();
    for (const i of insts) if (i.status === "paid") paidBy.set(i.contractId, (paidBy.get(i.contractId) || 0) + 1);

    const wb = new E.Workbook();
    wb.creator = "homeN";
    const add = (name: string, cols: readonly string[], rows: Cell[][]) => {
      const ws = wb.addWorksheet(name);
      ws.addRow(cols.map(colKey));
      rows.forEach((r) => ws.addRow(r));
      styleSheet(ws, cols.map((c) => Math.max(14, c.length + 6)));
    };
    add(SHEETS.owners.name, SHEETS.owners.cols, s.owners.map((o) => [o.name, phone0(o.phone), o.iban || "", o.managementFeePct ?? ""]));
    const unitRows: Cell[][] = s.units.map((u) => {
      const p = s.properties.find((x) => x.id === u.propertyId);
      return [p?.name || "", p?.city || "", p?.district || "", phone0(p?.ownerId ? ownerOf.get(p.ownerId)?.phone : ""), u.name, u.mode === "short" ? "قصير" : "طويل", u.areaSqm ?? "", u.bedrooms ?? ""];
    });
    for (const p of s.properties) if (!s.units.some((u) => u.propertyId === p.id)) unitRows.push([p.name, p.city || "", p.district || "", phone0(p.ownerId ? ownerOf.get(p.ownerId)?.phone : ""), "", "", "", ""]);
    add(SHEETS.units.name, SHEETS.units.cols, unitRows);
    const STATUS = { active: "ساري", ended: "منتهٍ", terminated: "مفسوخ" } as const;
    add(SHEETS.contracts.name, [...SHEETS.contracts.cols, "الحالة"], s.contracts.map((c) => {
      const u = unitOf.get(c.unitId);
      return [propName.get(u?.propertyId || "") || "", c.unitName, c.tenantName, phone0(c.tenantPhone), tenantOf.get(c.tenantId)?.nationalId || "", c.ejarNumber || "", c.startDate, c.endDate, sarN(c.totalAmount), FREQUENCY_LABEL[c.frequency], paidBy.get(c.id) || 0, c.vat ? "نعم" : "لا", STATUS[c.status]];
    }));
    add("الدفعات", ["المستأجر", "الجوال", "الوحدة", "الدفعة", "تاريخ الاستحقاق", "المبلغ", "الحالة", "تاريخ السداد", "المبلغ المسدد", "ملاحظة"],
      insts.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map((i) => [i.tenantName, phone0(i.tenantPhone), i.unitName, `${i.seq}/${i.count}`, i.dueDate, sarN(i.amount), INSTALLMENT_STATUS[i.status].label, day(i.paidAt), sarN(i.paidAmount), i.paymentNote || ""]));
    add("المصاريف", ["التاريخ", "العقار", "الوحدة", "المالك", "البند", "المبلغ", "الوصف"],
      expenses.sort((a, b) => a.date.localeCompare(b.date)).map((x) => [x.date, x.propertyName, x.unitName || "", ownerOf.get(x.ownerId)?.name || "", x.category, sarN(x.amount), x.description || ""]));
    const METHOD = { transfer: "تحويل", cash: "نقداً", cheque: "شيك" } as const;
    add("التحويلات للملاك", ["التاريخ", "المالك", "المبلغ", "الطريقة", "المرجع", "ملاحظة"],
      payouts.sort((a, b) => a.date.localeCompare(b.date)).map((x) => [x.date, ownerOf.get(x.ownerId)?.name || "", sarN(x.amount), METHOD[x.method], x.reference || "", x.note || ""]));
    await download(wb, `homeN-${company?.displayName || "data"}-${todayRiyadh()}.xlsx`);
    const now = Date.now();
    try { localStorage.setItem(LAST_EXPORT, String(now)); } catch { /* private mode */ }
    setLastExport(now);
  });

  const pick = (file: File | undefined) => file && run("read", async () => {
    setDone(null);
    setPlan(null);
    const E = await excel();
    const wb = new E.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const sheets: Record<"owners" | "units" | "contracts", Row[]> = { owners: [], units: [], contracts: [] };
    for (const k of ["owners", "units", "contracts"] as const) {
      const rows = readSheet(wb.getWorksheet(SHEETS[k].name));
      sheets[k] = isExample(rows, k) ? [{}, ...rows.slice(1)] : rows; // keep row numbers, drop the example
    }
    if (!sheets.owners.length && !sheets.units.length && !sheets.contracts.length) throw new Error("لم نجد أوراق القالب (الملاك، العقارات والوحدات، العقود). نزّل القالب واملأه.");
    const snap = await loadAll(cid);
    const p = planImport(sheets, {
      owners: snap.owners, properties: snap.properties, units: snap.units, tenants: snap.tenants,
      activeUnitIds: snap.contracts.filter((c) => c.status === "active").map((c) => c.unitId),
    }, todayRiyadh());
    setPlan({ plan: p, snap, file: file.name });
    setTimeout(() => document.querySelector("[data-io-review]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  });

  const unitsNow = Math.max(plan?.snap.units.length ?? 0, company?.unitCount ?? 0);
  const overLimit = !!plan && plan.plan.units.length > 0 && !canAddUnits(company?.subscription, unitsNow, plan.plan.units.length);

  const commit = () => plan && run("import", async () => {
    const p = plan.plan;
    const col = (n: string) => collection(db, "companies", cid, n);
    const refs = new Map<string, DocumentReference>();
    const id = (x: { id?: string; ref?: string }) => x.id || refs.get(x.ref!)!.id;
    // Firestore batches; units before contracts so the contract trigger finds its unit.
    const steps: [string, () => [DocumentReference, object][]][] = [
      ["owners", () => p.owners.map((o) => { const r = doc(col("owners")); refs.set(o.ref, r); return [r, { name: o.name, phone: o.phone, iban: o.iban, managementFeePct: o.managementFeePct, createdAt: Date.now() }]; })],
      ["properties", () => p.properties.map((x) => { const r = doc(col("properties")); refs.set(x.ref, r); return [r, { name: x.name, ...(x.city ? { city: x.city } : {}), ...(x.district ? { district: x.district } : {}), ...(x.owner ? { ownerId: id(x.owner) } : {}) }]; })],
      ["units", () => p.units.map((u) => { const r = doc(col("units")); refs.set(u.ref, r); return [r, { propertyId: id(u.property), name: u.name, code: newCode(), mode: u.mode, status: "vacant", ...(u.areaSqm ? { areaSqm: u.areaSqm } : {}), ...(u.bedrooms ? { bedrooms: u.bedrooms } : {}) } as Unit]; })],
      ["tenants", () => p.tenants.map((t) => { const r = doc(col("tenants")); refs.set(t.ref, r); return [r, { name: t.name, phone: t.phone, ...(t.nationalId ? { nationalId: t.nationalId } : {}) } as Tenant]; })],
      ["contracts", () => p.contracts.map((c) => [doc(col("contracts")), {
        unitId: id(c.unit), unitName: c.unitName, tenantId: id(c.tenant), tenantName: c.tenantName, tenantPhone: c.tenantPhone,
        ...(c.ejarNumber ? { ejarNumber: c.ejarNumber } : {}), startDate: c.startDate, endDate: c.endDate, totalAmount: c.totalAmount,
        frequency: c.frequency, status: "active", ...(c.paidCount ? { paidCount: c.paidCount } : {}), ...(c.vat ? { vat: true } : {}), createdAt: Date.now(), createdBy: user!.uid,
      } as Contract])],
    ];
    for (const [, build] of steps) {
      const writes = build();
      for (let i = 0; i < writes.length; i += 100) {
        const b = writeBatch(db);
        writes.slice(i, i + 100).forEach(([r, data]) => b.set(r, data));
        await b.commit();
      }
    }
    setDone(`تم الاستيراد: ${p.owners.length} مالك، ${p.properties.length} عقار، ${p.units.length} وحدة، ${p.contracts.length} عقد. تُنشأ دفعات العقود تلقائياً خلال لحظات.`);
    setPlan(null);
  });

  const p = plan?.plan;
  const total = p ? p.owners.length + p.properties.length + p.units.length + p.contracts.length : 0;

  const daysSince = lastExport ? Math.floor((Date.now() - lastExport) / 864e5) : null;
  const preview: [string, typeof Users, string[]][] = p ? [
    ["الملاك", Users, p.owners.map((o) => o.name)],
    ["العقارات", Building2, p.properties.map((x) => x.name)],
    ["الوحدات", Home, p.units.map((u) => u.name)],
    ["العقود", FileSignature, p.contracts.map((c) => `${c.tenantName} · ${c.unitName}`)],
  ] : [];

  return (
    <div className="space-y-6">
      <PageHeader title="الاستيراد والتصدير" subtitle="انقل بياناتك من Excel أو نزّل نسخة كاملة منها" />

      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 p-5 text-white shadow-[0_20px_40px_-24px_rgba(15,154,150,0.8)] sm:p-7" data-hero data-io-hero>
        <div className="najdi-light pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-sm text-white/75">بياناتك في homeN الآن</div>
            <h2 className="mt-1 text-xl font-bold !text-white sm:text-2xl">{company?.displayName || company?.name}</h2>
          </div>
          <div className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs ring-1 ${daysSince === null || daysSince > 30 ? "bg-amber-400/20 ring-amber-200/40" : "bg-white/10 ring-white/20"}`} data-last-export>
            <Clock className="h-4 w-4" aria-hidden="true" />
            {daysSince === null ? "لم تنزّل نسخة من هذا الجهاز بعد" : daysSince === 0 ? "آخر نسخة: اليوم" : <>آخر نسخة قبل <span className="num">{daysSince}</span> {daysSince === 1 ? "يوم" : "يوماً"}</>}
          </div>
        </div>
        <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3" data-io-counts>
          {([["الملاك", "owners"], ["العقارات", "properties"], ["الوحدات", "units"], ["العقود السارية", "contracts"]] as const).map(([l, k]) => (
            <div key={k} className="rounded-2xl bg-white/10 p-3 ring-1 ring-white/15 backdrop-blur sm:p-4">
              <div className="text-xs text-white/75">{l}</div>
              <div className="num mt-1 text-2xl font-bold">{counts ? counts[k] : "…"}</div>
            </div>
          ))}
        </div>
      </section>

      <ErrorNote text={err} />
      {done && <p className="flex items-start gap-2 rounded-2xl bg-saudi-50 p-4 text-sm text-saudi-700 ring-1 ring-saudi-100" data-io-done><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{done}</p>}

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="card">
          <h2 className="flex items-center gap-2 font-bold"><Upload className="h-4 w-4 text-brand-600" /> استيراد من Excel</h2>
          <p className="mt-1 text-sm text-slate-500">الملاك، العقارات والوحدات، والعقود مع المستأجرين. الموجود مسبقاً لا يُعدّل ولا يتكرر.</p>
          <ol className="mt-5" data-io-steps>
            <Step n={1} title="نزّل القالب">
              <button className="btn-ghost border border-slate-200" disabled={!!busy} onClick={() => run("tpl", async () => download(await templateBook(), "homeN-قالب-الاستيراد.xlsx"))} data-io-template>
                <FileSpreadsheet className="h-4 w-4" /> تنزيل القالب
              </button>
            </Step>
            <Step n={2} title="املأه ببياناتك">
              <p className="flex items-start gap-2 text-sm text-slate-500"><PencilLine className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />احذف الصف الرمادي (المثال) واكتب تحته. التعليمات في ورقة «تعليمات» داخل الملف.</p>
            </Step>
            <Step n={3} title="ارفعه وراجع قبل الحفظ" last>
              <DropZone name="import" onFile={pick} busy={busy === "read"} title="اختر ملف Excel" hint="ملف .xlsx بصيغة القالب · يمكنك سحبه وإفلاته هنا" />
            </Step>
          </ol>
        </div>
        <div className="card flex flex-col">
          <h2 className="flex items-center gap-2 font-bold"><Download className="h-4 w-4 text-brand-600" /> تصدير كل البيانات</h2>
          <p className="mt-1 text-sm text-slate-500">نسخة احتياطية كاملة في ملف Excel واحد. أوراقه الثلاث الأولى بصيغة القالب نفسها.</p>
          <div className="mt-4 flex flex-wrap gap-1.5" data-io-sheets>
            {["الملاك", "العقارات والوحدات", "العقود", "الدفعات", "المصاريف", "التحويلات للملاك"].map((t) => (
              <span key={t} className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200/70"><FileSpreadsheet className="h-3 w-3 text-saudi-600" aria-hidden="true" />{t}</span>
            ))}
          </div>
          <div className="mt-auto pt-5">
            <button className="btn-primary w-full" disabled={!!busy} onClick={exportAll} data-io-export>
              {busy === "export" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} تنزيل ملف Excel
            </button>
          </div>
        </div>
      </div>

      {p && (
        <section className="card scroll-mt-24 space-y-5 ring-2 ring-brand-200" data-io-review>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-bold">مراجعة الملف قبل الحفظ</h2>
              <div className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500"><FileSpreadsheet className="h-4 w-4 text-saudi-600" /><span className="min-w-0 break-all">{plan!.file}</span></div>
            </div>
            <button className="btn-ghost px-2.5" onClick={() => setPlan(null)} aria-label="إلغاء"><X className="h-4 w-4" /></button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {([["ملاك", p.owners.length], ["عقارات", p.properties.length], ["وحدات", p.units.length], ["مستأجرون", p.tenants.length], ["عقود", p.contracts.length]] as const).map(([l, n]) => (
              <div key={l} className={`rounded-xl p-3 text-center ${n ? "bg-brand-50 ring-1 ring-brand-100" : "bg-slate-50"}`}><div className={`num text-2xl font-bold ${n ? "text-brand-700" : "text-slate-400"}`}>{n}</div><div className="text-xs text-slate-500">{l} جديدة</div></div>
            ))}
          </div>
          {preview.some(([, , names]) => names.length) && (
            <div className="grid gap-3 sm:grid-cols-2" data-io-preview>
              {preview.filter(([, , names]) => names.length).map(([label, Icon, names]) => (
                <div key={label} className="rounded-xl border border-slate-100 p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500"><Icon className="h-3.5 w-3.5" />{label}</div>
                  <ul className="space-y-1 text-sm">
                    {names.slice(0, 5).map((n, i) => <li key={i} className="truncate">{n}</li>)}
                    {names.length > 5 && <li className="text-xs text-slate-400">و<span className="num">{names.length - 5}</span> غيرها</li>}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {p.contracts.some((c) => c.paidCount > 0) && (
            <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">في <span className="num">{p.contracts.filter((c) => c.paidCount > 0).length}</span> عقد دفعات استحقت قبل اليوم ستُسجَّل مسددة، فلا تُرسل تذكيرات عنها. عدّل عمود «دفعات مسددة» إن كان غير ذلك.</p>
          )}
          {overLimit && <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />الوحدات الجديدة تتجاوز حد باقتك ({company?.subscription?.maxUnits} وحدة). رقِّ الباقة من صفحة الاشتراك أو قلّل الوحدات.</p>}
          {p.errors.length > 0 && (
            <div data-io-errors>
              <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-red-700"><AlertTriangle className="h-4 w-4" /><span className="num">{p.errors.length}</span> صف فيه خطأ ولن يُستورد. صحّحها في الملف وارفعه من جديد:</div>
              <ul className="max-h-60 space-y-1 overflow-y-auto text-sm">
                {p.errors.map((e, i) => <li key={i} className="rounded-lg bg-red-50 px-3 py-1.5 text-red-800"><span className="font-semibold">{e.sheet} · صف <span className="num">{e.row}</span>:</span> {e.message}</li>)}
              </ul>
            </div>
          )}
          {p.skipped.length > 0 && (
            <details className="text-sm text-slate-500">
              <summary className="cursor-pointer">{p.skipped.length} صف تُخطّي (موجود مسبقاً أو منتهٍ)</summary>
              <ul className="mt-2 space-y-1">{p.skipped.map((e, i) => <li key={i}>{e.sheet} · صف <span className="num">{e.row}</span>: {e.message}</li>)}</ul>
            </details>
          )}
          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <button className="btn-primary max-sm:flex-1" disabled={!!busy || total === 0 || overLimit} onClick={commit} data-io-commit>
              {busy === "import" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} استيراد {total ? <span className="num">{total}</span> : ""} عنصر
            </button>
            <button className="btn-ghost" disabled={!!busy} onClick={() => setPlan(null)}>إلغاء</button>
          </div>
        </section>
      )}

      <BrokerIO />
    </div>
  );
}

/** Same short public code as units added by hand (see Units.tsx). */
function newCode(): string {
  const a = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => a[b % a.length]).join("");
}

/* ───────── Broker: listings and interested clients ───────── */

const brokerRows = (rows: Row[], k: keyof typeof BROKER_SHEETS) => {
  const first = rows[0];
  const example = !!first && BROKER_SHEETS[k].cols.every((c, i) => String(first[colKey(c)] ?? "") === String(BROKER_EXAMPLES[k][i] ?? ""));
  return example ? [{}, ...rows.slice(1)] : rows;
};

function BrokerIO() {
  const { cid, user, profile } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [plan, setPlan] = useState<{ plan: BrokerPlan; file: string } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setErr(null);
    try { await fn(); } catch (e) { console.error(e); setErr(errorText(e)); } finally { setBusy(null); }
  };
  const load = async () => {
    const get = async <T,>(name: string) => (await getDocs(collection(db, "companies", cid, name))).docs.map((d) => d.data() as T);
    return { listings: await get<Listing>("listings"), leads: await get<Lead>("leads") };
  };
  const book = async (data?: Awaited<ReturnType<typeof load>>) => {
    const E = await excel();
    const wb = new E.Workbook();
    wb.creator = "homeN";
    const add = (k: keyof typeof BROKER_SHEETS, rows: Cell[][]) => {
      const ws = wb.addWorksheet(BROKER_SHEETS[k].name);
      ws.addRow(BROKER_SHEETS[k].cols.map((c) => (data ? colKey(c) : c)));
      rows.forEach((r) => ws.addRow(r));
      styleSheet(ws, BROKER_SHEETS[k].cols.map((c) => Math.max(14, c.length + 6)));
    };
    const deal = (d: string, lead = false) => (d === "sale" ? (lead ? "شراء" : "بيع") : lead ? "استئجار" : "إيجار");
    add("listings", data ? data.listings.map((l) => [deal(l.deal), l.category, l.city, l.district, sarN(l.closedPrice ?? l.price), l.areaSqm ?? "", l.rooms ?? "", l.baths ?? "", l.features || "", l.contactPhone || "", l.adLicense || "", l.status === "closed" ? (l.deal === "sale" ? "مباع" : "مؤجر") : "معروض", l.commissionPct ?? (l.deal === "rent" ? 5 : 2.5)]) : [BROKER_EXAMPLES.listings]);
    add("leads", data ? data.leads.map((x) => [x.name, phone0(x.phone), deal(x.deal, true), x.city, x.categories.join("، "), x.districts.join("، "), sarN(x.budgetMin) || "", sarN(x.budgetMax) || "", x.notes || ""]) : [BROKER_EXAMPLES.leads]);
    return wb;
  };
  const pick = (file: File | undefined) => file && run("read", async () => {
    setDone(null);
    setPlan(null);
    const E = await excel();
    const wb = new E.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const sheets = { listings: brokerRows(readSheet(wb.getWorksheet(BROKER_SHEETS.listings.name)), "listings"), leads: brokerRows(readSheet(wb.getWorksheet(BROKER_SHEETS.leads.name)), "leads") };
    if (!sheets.listings.length && !sheets.leads.length) throw new Error("لم نجد ورقتي «العروض» و«العملاء المهتمون». نزّل قالب الوسيط واملأه.");
    setPlan({ plan: planBrokerImport(sheets, await load()), file: file.name });
  });
  const commit = () => plan && run("import", async () => {
    const now = Date.now();
    const writes: [DocumentReference, object][] = [
      ...plan.plan.listings.map((l): [DocumentReference, object] => [doc(collection(db, "companies", cid, "listings")), { ...l, ...(l.status === "closed" ? { closedAt: now } : {}), createdAt: now, createdBy: user!.uid, createdByName: profile?.name ?? "" }]),
      ...plan.plan.leads.map((l): [DocumentReference, object] => [doc(collection(db, "companies", cid, "leads")), { ...l, createdAt: now, createdBy: user!.uid }]),
    ];
    for (let i = 0; i < writes.length; i += 100) {
      const b = writeBatch(db);
      writes.slice(i, i + 100).forEach(([r, d]) => b.set(r, d));
      await b.commit();
    }
    setDone(`تم الاستيراد: ${plan.plan.listings.length} عرض، ${plan.plan.leads.length} عميل.`);
    setPlan(null);
  });
  const p = plan?.plan;
  const total = p ? p.listings.length + p.leads.length : 0;
  return (
    <div className="card space-y-3">
      <h2 className="flex items-center gap-2 font-bold"><Megaphone className="h-4 w-4" /> الوسيط العقاري: العروض والعملاء المهتمون</h2>
      <p className="text-sm text-slate-500">ملف بورقتين: «العروض» و«العملاء المهتمون». العروض والعملاء الموجودون مسبقاً لا يتكررون.</p>
      <ErrorNote text={err} />
      <div className="flex flex-wrap gap-2">
        <button className="btn-ghost" disabled={!!busy} onClick={() => run("tpl", async () => download(await book(), "homeN-قالب-الوسيط.xlsx"))}><FileSpreadsheet className="h-4 w-4" /> تنزيل قالب الوسيط</button>
        <button className="btn-ghost" disabled={!!busy} onClick={() => run("export", async () => download(await book(await load()), `homeN-الوسيط-${todayRiyadh()}.xlsx`))}>{busy === "export" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} تصدير العروض والعملاء</button>
      </div>
      <DropZone name="broker" onFile={pick} busy={busy === "read"} title="ارفع ملف الوسيط" hint="اسحبه هنا أو اضغط للاختيار" />
      {done && <p className="flex items-start gap-2 rounded-xl bg-saudi-50 p-3 text-sm text-saudi-700"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{done}</p>}
      {p && (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="text-sm font-semibold">مراجعة <span className="font-normal text-slate-500">{plan!.file}</span>: <span className="num">{p.listings.length}</span> عرض و<span className="num">{p.leads.length}</span> عميل جديد</div>
          {p.errors.length > 0 && (
            <ul className="max-h-48 space-y-1 overflow-y-auto text-sm">
              {p.errors.map((e, i) => <li key={i} className="rounded-lg bg-red-50 px-3 py-1.5 text-red-800">{e.sheet} · صف <span className="num">{e.row}</span>: {e.message}</li>)}
            </ul>
          )}
          {p.skipped.length > 0 && <p className="text-sm text-slate-500">{p.skipped.length} صف موجود مسبقاً وسيُتخطّى.</p>}
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={!!busy || total === 0} onClick={commit}>{busy === "import" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} استيراد <span className="num">{total}</span></button>
            <button className="btn-ghost" disabled={!!busy} onClick={() => setPlan(null)}>إلغاء</button>
          </div>
        </div>
      )}
    </div>
  );
}
