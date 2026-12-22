import { orderBy, where } from "firebase/firestore";
import { getDownloadURL, ref } from "firebase/storage";
import { Check, FileText, Loader2, Receipt, X } from "lucide-react";
import { useEffect, useState } from "react";
import { call, errorText } from "../lib/firebase";
import { storage } from "../lib/storage";
import { toHalalas, type PaymentClaim } from "../lib/format";
import { useCompanyCollection, type WithId } from "../lib/hooks";
import { Badge, Money } from "./ui";

/**
 * Transfer receipts tenants sent on WhatsApp, waiting for the agent. Confirming marks the
 * installment paid, which sends the tenant the receipt with the invoice link.
 */
export function PaymentClaims() {
  const { rows } = useCompanyCollection<PaymentClaim>("paymentClaims", [where("status", "==", "pending"), orderBy("createdAt")]);
  if (!rows.length) return null;
  return (
    <section className="mb-6">
      <h2 className="mb-1 flex items-center gap-2 font-bold"><Receipt className="h-5 w-5 text-brand-600" /> إيصالات تحويل بانتظار التأكيد <span className="num text-sm text-slate-400">({rows.length})</span></h2>
      <p className="mb-3 text-sm text-slate-500">أرسلها المستأجرون عبر واتساب. طابق المبلغ مع كشف الحساب ثم أكّد؛ يُرسل للمستأجر إيصال السداد والفاتورة تلقائياً.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {rows.map((c) => <ClaimCard key={c.id} c={c} />)}
      </div>
    </section>
  );
}

const MATCHED_BY: Record<PaymentClaim["matchedBy"], string> = {
  invoice: "برقم الفاتورة المكتوب في التحويل",
  amount: "بمطابقة المبلغ",
  oldest: "أقدم دفعة غير مسددة (تحقق منها)",
};

function ClaimCard({ c }: { c: WithId<PaymentClaim> }) {
  const [url, setUrl] = useState<string | null>(null);
  const [amount, setAmount] = useState(String(((c.read?.amount ?? c.expected) / 100).toFixed(2)).replace(/\.00$/, ""));
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const pdf = c.filePath.endsWith(".pdf");
  useEffect(() => {
    getDownloadURL(ref(storage, c.filePath)).then(setUrl).catch(() => setUrl(null));
  }, [c.filePath]);
  const read = c.read;
  const diff = read?.amount != null && read.amount !== c.expected;

  async function decide(approve: boolean) {
    let reason = "";
    if (!approve) {
      const r = prompt("سبب الرفض (يُرسل للمستأجر، اختياري):");
      if (r === null) return;
      reason = r;
    }
    const h = toHalalas(amount);
    if (approve && !(h > 0)) return setErr("أدخل المبلغ المستلم");
    setBusy(approve ? "approve" : "reject");
    setErr(null);
    try {
      await call("decidePaymentClaim")({ claimId: c.id, approve, amount: approve ? h : undefined, reason });
    } catch (e) {
      setErr(errorText(e));
      setBusy(null);
    }
  }

  return (
    <div className="card flex gap-3">
      <a href={url || undefined} target="_blank" rel="noreferrer" className="flex h-32 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200" title="فتح الإيصال">
        {!url ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : pdf ? <FileText className="h-8 w-8 text-slate-500" /> : <img src={url} alt="إيصال التحويل" className="h-full w-full object-cover" />}
      </a>
      <div className="min-w-0 flex-1 space-y-1 text-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-semibold">{c.tenantName}</div>
            <div className="text-slate-500">{c.unitName} · دفعة <span className="num">{c.dueDate}</span></div>
          </div>
          {read && !read.isReceipt && <Badge tone="bg-amber-100 text-amber-800">لا يبدو إيصالاً</Badge>}
        </div>
        <div className="text-slate-600">المستحق: <Money h={c.expected} />{read?.amount != null && <> · في الإيصال: <span className={diff ? "font-semibold text-amber-700" : "font-semibold text-saudi-600"}><Money h={read.amount} /></span></>}</div>
        {read ? (
          <div className="text-xs text-slate-500">
            {[read.bank, read.payerName && `من ${read.payerName}`, read.date && <span key="d" className="num">{read.date}</span>, read.reference && <span key="r" className="num">مرجع {read.reference}</span>]
              .filter(Boolean)
              .map((x, i) => <span key={i}>{i > 0 && " · "}{x}</span>)}
          </div>
        ) : (
          <div className="text-xs text-slate-400">لم تُقرأ بيانات الإيصال آلياً؛ افتح الصورة وتحقق.</div>
        )}
        {c.caption && <div className="text-xs text-slate-500">رسالة المستأجر: «{c.caption}»</div>}
        <div className="text-xs text-slate-400">رُبط {MATCHED_BY[c.matchedBy]}</div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input className="input num w-28 py-1" type="number" step="0.01" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="المبلغ المستلم" />
          <button className="btn-primary px-3 py-1.5" disabled={!!busy} onClick={() => decide(true)}>{busy === "approve" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} تأكيد السداد</button>
          <button className="btn-ghost px-3 py-1.5 text-red-700" disabled={!!busy} onClick={() => decide(false)}>{busy === "reject" ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />} رفض</button>
        </div>
        {err && <p className="text-xs text-red-700">{err}</p>}
      </div>
    </div>
  );
}
