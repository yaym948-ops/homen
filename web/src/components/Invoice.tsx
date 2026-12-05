import { doc, getDoc } from "firebase/firestore";
import { FileText, MessageCircle, Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { db } from "../lib/firebase";
import { INSTALLMENT_STATUS, type Contract, type Installment } from "../lib/format";
import { useSession } from "../lib/session";
import { Modal } from "./ui";

/**
 * A rent invoice for one installment, issued by the company to the tenant: printable (or saved as PDF)
 * and shareable on WhatsApp. It is a rent claim/receipt, not a ZATCA tax invoice.
 */

const sar = (h: number) => `${(h / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ر.س`;
/** Keeps Latin numbers and dates in their order inside Arabic text. */
const ltr = (t: string) => `⁦${t}⁩`;

export function invoiceNumber(i: { contractId: string; seq: number }) {
  return `INV-${i.contractId.slice(0, 6).toUpperCase()}-${String(i.seq).padStart(2, "0")}`;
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
  const [c, setC] = useState<Contract | undefined>(contract);
  useEffect(() => {
    if (contract || !cid) return;
    getDoc(doc(db, "companies", cid, "contracts", inst.contractId)).then((s) => s.exists() && setC(s.data() as Contract)).catch(() => {});
  }, [cid, contract, inst.contractId]);

  const paid = inst.status === "paid";
  const no = invoiceNumber(inst);
  const issuer = company?.name || company?.displayName || "";
  const rows: [string, string][] = [
    ["رقم الفاتورة", no],
    ["المستأجر", inst.tenantName],
    ["الجوال", inst.tenantPhone ? `0${inst.tenantPhone.replace(/^966/, "")}` : "—"],
    ["الوحدة", inst.unitName],
    ...(c?.ejarNumber ? ([["رقم عقد إيجار", c.ejarNumber]] as [string, string][]) : []),
    ...(c ? ([["مدة العقد", `من ${ltr(c.startDate)} إلى ${ltr(c.endDate)}`]] as [string, string][]) : []),
    ["الدفعة", `${ltr(`${inst.seq}/${inst.count}`)} من دفعات الإيجار`],
    ["تاريخ الاستحقاق", inst.dueDate],
    ["المبلغ", sar(inst.amount)],
    ["الحالة", paid ? `مسددة${inst.paidAt ? ` بتاريخ ${ltr(new Date(inst.paidAt).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" }))}` : ""}` : INSTALLMENT_STATUS[inst.status].label],
    ...(paid && inst.paidAmount != null && inst.paidAmount !== inst.amount ? ([["المبلغ المسدد", sar(inst.paidAmount)]] as [string, string][]) : []),
  ];
  const title = paid ? "فاتورة إيجار — مسددة" : "فاتورة إيجار";

  function print() {
    const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
    const w = window.open("", "_blank", "width=720,height=900");
    if (!w) return;
    w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(no)}</title>
<style>body{font-family:Tahoma,Arial,sans-serif;color:#0A1F1F;margin:40px}.h{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}
h1{font-size:22px;margin:0;color:#19B3AE}.m{color:#64748b;font-size:13px;margin-top:4px}img{max-height:56px}
table{width:100%;border-collapse:collapse;margin-top:24px}td{padding:10px 4px;border-bottom:1px solid #e2e8f0;font-size:14px}
td:last-child{text-align:left;font-weight:bold;direction:ltr;unicode-bidi:plaintext}.paid{display:inline-block;margin-top:16px;border:2px solid #15803d;color:#15803d;border-radius:8px;padding:4px 14px;font-weight:bold}
.n{margin-top:28px;font-size:12px;color:#64748b}</style></head><body>
<div class="h"><div><h1>${esc(title)}</h1><div class="m">${esc(issuer)}${company?.phone ? " · " + esc(company.phone) : ""}</div></div>${company?.logoUrl ? `<img src="${esc(company.logoUrl)}" alt="">` : ""}</div>
<table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
${paid ? '<div class="paid">مدفوعة</div>' : ""}
<p class="n">فاتورة إيجار صادرة من ${esc(issuer)} عبر homeN.</p><script>window.onload=()=>window.print()</script></body></html>`);
    w.document.close();
  }

  const text = [
    `${title} من ${issuer}`,
    `رقم الفاتورة: ${no}`,
    `الوحدة: ${inst.unitName}`,
    `الدفعة ${ltr(`${inst.seq}/${inst.count}`)} — تستحق ${ltr(inst.dueDate)}`,
    `المبلغ: ${sar(inst.amount)}`,
    paid ? "الحالة: مسددة، شكراً لك." : "نأمل السداد في موعده، شكراً لك.",
  ].join("\n");
  const wa = `https://wa.me/${inst.tenantPhone}?text=${encodeURIComponent(text)}`;

  return (
    <Modal open title={title} onClose={onClose}>
      <div className="text-sm text-slate-500">{issuer}</div>
      <dl className="mt-4 divide-y divide-slate-100 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-slate-500">{k}</dt><dd dir="auto" className="font-semibold">{v}</dd></div>
        ))}
      </dl>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <button className="btn-primary" onClick={print}><Printer className="h-4 w-4" /> طباعة / حفظ PDF</button>
        <a className="btn-ghost" href={wa} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /> إرسال عبر واتساب</a>
      </div>
    </Modal>
  );
}
