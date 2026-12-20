import { doc, getDoc } from "firebase/firestore";
import { FileText, Loader2, Printer } from "lucide-react";
import { WaIcon } from "./BrandIcons";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { call, db, errorText } from "../lib/firebase";
import { INSTALLMENT_STATUS, type Contract, type Installment, type InstallmentStatus } from "../lib/format";
import { useSession } from "../lib/session";
import { VAT_RATE, invoiceNumber, isVatNumber, vatSplit, zatcaQr } from "../../../functions/src/core/invoice";
import { Logo } from "./Logo";
import { Modal } from "./ui";

/**
 * A rent invoice for one installment, issued by the company to the tenant. For a contract marked as
 * subject to VAT, and a company with a VAT number, it is a simplified tax invoice with the ZATCA QR.
 * Shown to staff in a modal and to the tenant on a public page reached from the WhatsApp receipt.
 */

export { invoiceNumber };

export interface InvoiceData {
  company: { name: string; displayName?: string; phone?: string | null; logoUrl?: string | null; vatNumber?: string | null; iban?: string | null };
  contract: { ejarNumber?: string | null; startDate: string; endDate: string; vat?: boolean } | null;
  inst: {
    id: string; contractId: string; seq: number; count: number; dueDate: string; amount: number; status: InstallmentStatus;
    paidAt?: number | null; paidAmount?: number | null; tenantName: string; tenantPhone: string; unitName: string;
  };
}

const sar = (h: number) => `${(h / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ر.س`;
/** Keeps Latin numbers and dates in their order inside Arabic text. */
const ltr = (t: string) => `⁦${t}⁩`;
const day = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });

function build(d: InvoiceData) {
  const { company: co, contract: c, inst } = d;
  const paid = inst.status === "paid";
  const total = paid && inst.paidAmount != null ? inst.paidAmount : inst.amount;
  const tax = !!(c?.vat && co.vatNumber && isVatNumber(co.vatNumber));
  // Issued when paid; before that, dated on the due day.
  const issued = paid && inst.paidAt ? new Date(inst.paidAt) : new Date(`${inst.dueDate}T09:00:00+03:00`);
  const split = vatSplit(total);
  const seller = co.name || co.displayName || "";
  const rows: [string, string][] = [
    ["رقم الفاتورة", invoiceNumber(inst)],
    ["تاريخ الفاتورة", day(issued.getTime())],
    ...(tax ? ([["الرقم الضريبي للمؤجر", co.vatNumber!]] as [string, string][]) : []),
    ["المستأجر", inst.tenantName],
    ["الجوال", inst.tenantPhone ? `0${inst.tenantPhone.replace(/^966/, "")}` : "—"],
    ["الوحدة", inst.unitName],
    ...(c?.ejarNumber ? ([["رقم عقد إيجار", c.ejarNumber]] as [string, string][]) : []),
    ...(c ? ([["مدة العقد", `من ${ltr(c.startDate)} إلى ${ltr(c.endDate)}`]] as [string, string][]) : []),
    ["البيان", `إيجار الدفعة ${ltr(`${inst.seq}/${inst.count}`)} — تستحق ${ltr(inst.dueDate)}`],
    ...(tax
      ? ([["المبلغ قبل الضريبة", sar(split.net)], [`ضريبة القيمة المضافة ${VAT_RATE}%`, sar(split.vat)], ["الإجمالي شامل الضريبة", sar(total)]] as [string, string][])
      : ([["المبلغ", sar(total)]] as [string, string][])),
    ...(!paid && co.iban ? ([["الآيبان للتحويل", co.iban.replace(/(.{4})/g, "$1 ").trim()]] as [string, string][]) : []),
    ["الحالة", paid ? `مسددة${inst.paidAt ? ` بتاريخ ${ltr(day(inst.paidAt))}` : ""}` : INSTALLMENT_STATUS[inst.status].label],
  ];
  const title = tax ? "فاتورة ضريبية مبسطة" : paid ? "فاتورة إيجار — مسددة" : "فاتورة إيجار";
  const qr = tax ? zatcaQr({ seller, vatNumber: co.vatNumber!, time: issued, total, vat: split.vat }) : null;
  return { rows, title, qr, seller, paid, total };
}

function useQr(payload: string | null) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!payload) return setSrc(null);
    import("qrcode").then((q) => q.toDataURL(payload, { margin: 1, width: 220 })).then(setSrc).catch(() => setSrc(null));
  }, [payload]);
  return src;
}

function printInvoice(d: InvoiceData, inv: ReturnType<typeof build>, qrSrc: string | null) {
  const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
  const w = window.open("", "_blank", "width=720,height=900");
  if (!w) return;
  const co = d.company;
  w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(invoiceNumber(d.inst))}</title>
<style>body{font-family:Tahoma,Arial,sans-serif;color:#0A1F1F;margin:40px}.h{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}
h1{font-size:22px;margin:0;color:#15803D}.m{color:#64748b;font-size:13px;margin-top:4px}img.l{max-height:56px}
table{width:100%;border-collapse:collapse;margin-top:24px}td{padding:10px 4px;border-bottom:1px solid #e2e8f0;font-size:14px}
td:last-child{text-align:left;font-weight:bold;direction:ltr;unicode-bidi:plaintext}.paid{display:inline-block;margin-top:16px;border:2px solid #15803d;color:#15803d;border-radius:8px;padding:4px 14px;font-weight:bold}
.q{margin-top:20px;width:150px;height:150px}.n{margin-top:28px;font-size:12px;color:#64748b}</style></head><body>
<div class="h"><div><h1>${esc(inv.title)}</h1><div class="m">${esc(inv.seller)}${co.phone ? " · " + esc(co.phone) : ""}</div></div>${co.logoUrl ? `<img class="l" src="${esc(co.logoUrl)}" alt="">` : ""}</div>
<table>${inv.rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
${inv.paid ? '<div class="paid">مدفوعة</div>' : ""}${qrSrc ? `<div><img class="q" src="${qrSrc}" alt="QR"></div>` : ""}
<p class="n">صادرة من ${esc(inv.seller)} عبر homeN.</p><script>window.onload=()=>window.print()</script></body></html>`);
  w.document.close();
}

function InvoiceBody({ d, share }: { d: InvoiceData; share?: boolean }) {
  const inv = build(d);
  const qrSrc = useQr(inv.qr);
  const text = [
    `${inv.title} من ${inv.seller}`,
    `رقم الفاتورة: ${invoiceNumber(d.inst)}`,
    `الوحدة: ${d.inst.unitName}`,
    `الدفعة ${ltr(`${d.inst.seq}/${d.inst.count}`)} — تستحق ${ltr(d.inst.dueDate)}`,
    `المبلغ: ${sar(inv.total)}`,
    ...(!inv.paid && d.company.iban ? [`الآيبان للتحويل: ${d.company.iban}`, "بعد التحويل أرسل صورة الإيصال على واتساب."] : []),
    inv.paid ? "الحالة: مسددة، شكراً لك." : "نأمل السداد في موعده، شكراً لك.",
  ].join("\n");
  return (
    <>
      <dl className="divide-y divide-slate-100 text-sm">
        {inv.rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-slate-500">{k}</dt><dd dir="auto" className="text-end font-semibold">{v}</dd></div>
        ))}
      </dl>
      {qrSrc && <img src={qrSrc} alt="رمز الفاتورة الضريبية" className="mx-auto mt-4 h-36 w-36" />}
      <div className={`mt-4 grid gap-2 ${share ? "sm:grid-cols-2" : ""}`}>
        <button className="btn-primary" onClick={() => printInvoice(d, inv, qrSrc)}><Printer className="h-4 w-4" /> طباعة / حفظ PDF</button>
        {share && <a className="btn-ghost" href={`https://wa.me/${d.inst.tenantPhone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><WaIcon className="h-4 w-4" /> إرسال عبر واتساب</a>}
      </div>
    </>
  );
}

export function InvoiceButton({ inst, contract }: { inst: Installment & { id: string }; contract?: Contract }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="text-sm font-semibold text-brand-700" onClick={() => setOpen(true)} title="فاتورة الدفعة">
        <FileText className="inline h-4 w-4" /> فاتورة
      </button>
      {open && <InvoiceModal inst={inst} contract={contract} onClose={() => setOpen(false)} />}
    </>
  );
}

function InvoiceModal({ inst, contract, onClose }: { inst: Installment & { id: string }; contract?: Contract; onClose: () => void }) {
  const { cid, company } = useSession();
  const [c, setC] = useState<Contract | null | undefined>(contract);
  useEffect(() => {
    if (contract || !cid) return;
    getDoc(doc(db, "companies", cid, "contracts", inst.contractId)).then((s) => setC(s.exists() ? (s.data() as Contract) : null)).catch(() => setC(null));
  }, [cid, contract, inst.contractId]);
  if (!company) return null;
  const d: InvoiceData = { company, contract: c ?? null, inst };
  return (
    <Modal open title={build(d).title} onClose={onClose}>
      <div className="mb-3 flex items-center justify-between gap-3 text-sm text-slate-500"><span>{company.name || company.displayName}</span>{company.logoUrl && <img src={company.logoUrl} alt="" className="h-10 max-w-[110px] object-contain" data-invoice-logo />}</div>
      {c === undefined ? <Loader2 className="mx-auto h-5 w-5 animate-spin text-slate-400" /> : <InvoiceBody d={d} share />}
    </Modal>
  );
}

/** /invoice/:cid/:id/:token — the link in the tenant's WhatsApp receipt. */
export function PublicInvoice() {
  const { cid = "", id = "", token = "" } = useParams();
  const [d, setD] = useState<InvoiceData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    call<unknown, InvoiceData>("getInvoice")({ cid, id, token }).then(setD).catch((e) => setErr(errorText(e)));
  }, [cid, id, token]);
  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-lg">
        <div className="card">
          {err ? <p className="text-center text-sm text-red-700">{err}</p> : !d ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-400" /> : (
            <>
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h1 className="text-lg font-bold">{build(d).title}</h1>
                  <div className="text-sm text-slate-500">{d.company.name || d.company.displayName}{d.company.phone ? <> · <span className="num">{d.company.phone}</span></> : null}</div>
                </div>
                {d.company.logoUrl && <img src={d.company.logoUrl} alt="" className="h-12 max-w-[120px] object-contain" />}
              </div>
              <InvoiceBody d={d} />
            </>
          )}
        </div>
        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-400">عبر <Logo size="text-sm" /></div>
      </div>
    </div>
  );
}
