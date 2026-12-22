import { Paperclip, Search } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { DOC_KINDS, filterDocs, LINK_LABELS, type DocKind } from "../../../functions/src/core/archive";
import { DocItem, UploadDocModal } from "../components/DocsPanel";
import { Empty, PageHeader } from "../components/ui";
import { docRoute, useDocs } from "../lib/archive";
import { useSession } from "../lib/session";

/** «الأرشيف»: every document the office keeps, each linked to its contract, property or owner. */
export function Archive() {
  const { profile } = useSession();
  const { rows, loading } = useDocs();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<DocKind | "all">("all");
  const [open, setOpen] = useState(false);
  const shown = filterDocs(rows, q, kind);
  const stuck = profile?.role === "admin" ? rows.filter((d) => !d.ready) : [];
  return (
    <div data-archive>
      <PageHeader title="الأرشيف" subtitle="الصكوك والهويات والعقود الموقّعة والفواتير، كلٌّ في سجله."
        actions={<button className="btn-primary" onClick={() => setOpen(true)} data-archive-upload><Paperclip className="h-4 w-4" /> رفع مستند</button>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="flex min-w-0 flex-1 basis-64 items-center gap-2 rounded-2xl bg-white px-3.5 ring-1 ring-slate-200">
          <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <input className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="ابحث باسم المستند أو المستأجر أو العقار…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث في الأرشيف" data-archive-search />
        </label>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="نوع المستند">
          {[{ id: "all" as const, label: "الكل" }, ...DOC_KINDS].map((k) => (
            <button key={k.id} onClick={() => setKind(k.id)} aria-pressed={kind === k.id} data-archive-kind={k.id}
              className={`rounded-full px-3.5 py-1.5 text-sm ring-1 ${kind === k.id ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-slate-700 ring-slate-200"}`}>{k.label}</button>
          ))}
        </div>
      </div>
      {loading ? <p className="text-slate-500">جارٍ التحميل…</p> : shown.length ? (
        <ul className="card divide-y divide-slate-100 py-1" data-archive-list>
          {shown.map((d) => (
            <div key={d.id}>
              <DocItem d={d} />
              <Link className="-mt-2 mb-2 block ps-[3.25rem] text-xs font-semibold text-brand-700 hover:underline" to={docRoute(d)} data-doc-record>{LINK_LABELS[d.link.type]}: {d.link.label}</Link>
            </div>
          ))}
        </ul>
      ) : (
        <Empty>{rows.some((d) => d.ready) ? "لا مستند يطابق البحث." : "الأرشيف فارغ. ارفع أول مستند، أو أرفقه من صفحة العقد أو المالك أو العقار."}</Empty>
      )}
      {stuck.length > 0 && (
        <section className="card mt-6 space-y-1" data-archive-stuck>
          <h2 className="font-bold">لم يكتمل رفعه</h2>
          <p className="text-sm text-slate-500">انقطع رفع هذه الملفات قبل أن تكتمل، ولا تظهر في الأرشيف. احذفها وارفعها من جديد.</p>
          <ul className="divide-y divide-slate-100">{stuck.map((d) => <DocItem key={d.id} d={d} showLink />)}</ul>
        </section>
      )}
      <UploadDocModal open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
