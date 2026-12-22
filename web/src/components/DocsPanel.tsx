import { Download, Eye, FileText, Image as ImageIcon, Loader2, Paperclip, Trash2 } from "lucide-react";
import { useState } from "react";
import { DOC_KINDS, LINK_LABELS, type ArchiveDoc, type DocKind, type DocLinkType } from "../../../functions/src/core/archive";
import type { Contract, Owner, Property } from "../../../functions/src/core/types";
import { downloadDoc, openDoc, removeDoc, uploadDoc, useDocs, type DocRow } from "../lib/archive";
import { useCompanyCollection } from "../lib/hooks";
import { useSession } from "../lib/session";
import { ErrorNote, Field, Modal } from "./ui";

export const kindLabel = (k: DocKind) => DOC_KINDS.find((x) => x.id === k)?.label ?? "أخرى";
const sizeText = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} م.ب` : `${Math.max(1, Math.round(n / 1024))} ك.ب`);
const dateText = (t: number) => new Date(t).toLocaleDateString("ar-SA-u-nu-latn", { day: "numeric", month: "short", year: "numeric" });

/** One document row: name, kind, size, date; open, download, and delete for admins. */
export function DocItem({ d, showLink }: { d: DocRow; showLink?: boolean }) {
  const { cid, profile } = useSession();
  const [busy, setBusy] = useState<"" | "open" | "down" | "del">("");
  const [err, setErr] = useState<string | null>(null);
  const run = (k: typeof busy, f: () => Promise<unknown>) => async () => {
    setBusy(k); setErr(null);
    try { await f(); } catch (e) { setErr(e instanceof Error ? e.message : "تعذّر تنفيذ الطلب."); } finally { setBusy(""); }
  };
  const Icon = d.mime === "application/pdf" ? FileText : ImageIcon;
  return (
    <li className="flex flex-wrap items-center gap-3 py-3" data-doc={d.id}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700" aria-hidden="true"><Icon className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{d.name}</p>
        <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-slate-500">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{kindLabel(d.kind)}</span>
          {showLink && <span>{LINK_LABELS[d.link.type]}: {d.link.label}</span>}
          <span className="num">{sizeText(d.size)}</span>
          <span className="num">{dateText(d.createdAt)}</span>
        </p>
        <ErrorNote text={err} />
      </div>
      <div className="flex gap-1">
        {d.ready && <button className="btn-ghost px-2.5" aria-label={`فتح ${d.name}`} onClick={run("open", () => openDoc(cid, d))} data-doc-open>{busy === "open" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}</button>}
        {d.ready && <button className="btn-ghost px-2.5" aria-label={`تنزيل ${d.name}`} onClick={run("down", () => downloadDoc(cid, d))} data-doc-download>{busy === "down" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}</button>}
        {profile?.role === "admin" && (
          <button className="btn-ghost px-2.5 text-rose-600" aria-label={`حذف ${d.name}`} data-doc-delete
            onClick={() => confirm(`حذف «${d.name}» نهائياً؟`) && run("del", () => removeDoc(cid, d))()}>
            {busy === "del" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          </button>
        )}
      </div>
    </li>
  );
}

type Link = ArchiveDoc["link"];

/** Picks a file, its name and kind; and the record, when not opened from one. */
export function UploadDocModal({ open, onClose, link }: { open: boolean; onClose: () => void; link?: Link }) {
  const { cid, user } = useSession();
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<DocKind>("other");
  const [picked, setPicked] = useState<Link | undefined>();
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const chosen = link ?? picked;
  const close = () => { setFile(null); setName(""); setKind("other"); setPicked(undefined); setProgress(null); setErr(null); onClose(); };
  const save = async () => {
    if (!file || !chosen || !user) return;
    setErr(null); setProgress([0, 1]);
    try {
      await uploadDoc(cid, user.uid, file, { name, kind, link: chosen }, (a, b) => setProgress([a, b]));
      close();
    } catch (e) { setErr(e instanceof Error ? e.message : "تعذّر رفع المستند."); setProgress(null); }
  };
  return (
    <Modal open={open} title="إرفاق مستند" onClose={() => !progress && close()}>
      <div className="space-y-4" data-doc-modal>
        <Field label="الملف" hint="PDF أو صورة، حتى 10 ميغابايت. الصور تُصغَّر تلقائياً.">
          <input className="input" type="file" accept="application/pdf,image/*" data-doc-file
            onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); setErr(null); if (f && !name) setName(f.name.replace(/\.[^.]+$/, "")); if (f?.type.startsWith("image/") && kind === "other") setKind("photo"); }} />
        </Field>
        <Field label="اسم المستند"><input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} data-doc-name /></Field>
        <Field label="النوع">
          <div className="flex flex-wrap gap-2">
            {DOC_KINDS.map((k) => (
              <button key={k.id} type="button" onClick={() => setKind(k.id)} aria-pressed={kind === k.id}
                className={`rounded-full px-3.5 py-1.5 text-sm ring-1 ${kind === k.id ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-slate-700 ring-slate-200"}`} data-doc-kind={k.id}>{k.label}</button>
            ))}
          </div>
        </Field>
        {link ? (
          <p className="text-sm text-slate-500">يُحفظ في: <span className="font-semibold text-slate-700">{LINK_LABELS[link.type]} {link.label}</span></p>
        ) : (
          <RecordPicker onChange={setPicked} />
        )}
        <ErrorNote text={err} />
        <div className="flex items-center justify-end gap-2">
          {progress && <span className="me-auto text-sm text-slate-500" data-doc-progress>جارٍ الرفع… <span className="num">{progress[0]}/{progress[1]}</span></span>}
          <button className="btn-ghost" onClick={close} disabled={!!progress}>إلغاء</button>
          <button className="btn-primary" onClick={save} disabled={!file || !chosen || !!progress} data-doc-save>
            {progress ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />} حفظ
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Which record a document from the archive page belongs to: a contract, property or owner. */
function RecordPicker({ onChange }: { onChange: (l: Link | undefined) => void }) {
  const [type, setType] = useState<DocLinkType>("contract");
  const [target, setTarget] = useState("");
  const { rows: contracts } = useCompanyCollection<Contract>("contracts");
  const { rows: properties } = useCompanyCollection<Property>("properties");
  const { rows: owners } = useCompanyCollection<Owner>("owners");
  const options: { id: string; label: string }[] =
    type === "contract" ? contracts.map((c) => ({ id: c.id, label: `${c.tenantName} · ${c.unitName}` }))
      : type === "property" ? properties.map((p) => ({ id: p.id, label: p.name }))
        : owners.map((o) => ({ id: o.id, label: o.name }));
  const pick = (t: DocLinkType, id: string) => {
    setType(t); setTarget(id);
    const o = (t === type ? options : []).find((x) => x.id === id);
    onChange(o ? { type: t, id, label: o.label } : undefined);
  };
  return (
    <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
      <Field label="يخص">
        <select className="input" value={type} onChange={(e) => pick(e.target.value as DocLinkType, "")} data-doc-link-type>
          <option value="contract">عقد</option><option value="property">عقار</option><option value="owner">مالك</option>
        </select>
      </Field>
      <Field label={LINK_LABELS[type]}>
        <select className="input" value={target} onChange={(e) => pick(type, e.target.value)} data-doc-link>
          <option value="">اختر…</option>
          {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </Field>
    </div>
  );
}

/** A record's documents (contract, property, owner) with «إرفاق مستند». */
export function DocsPanel({ link, flat }: { link: Link; flat?: boolean }) {
  const { profile } = useSession();
  const { rows } = useDocs(link.id);
  const [open, setOpen] = useState(false);
  if (profile?.role !== "admin" && profile?.role !== "agent") return null;
  const docs = rows.filter((d) => d.ready && d.link.type === link.type).sort((a, b) => b.createdAt - a.createdAt);
  return (
    <section className={flat ? "space-y-2" : "card space-y-2"} data-docs-panel>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">المستندات</h2>
        <button className="btn-ghost text-sm" onClick={() => setOpen(true)} data-doc-upload><Paperclip className="h-4 w-4" /> إرفاق مستند</button>
      </div>
      {docs.length ? <ul className="divide-y divide-slate-100">{docs.map((d) => <DocItem key={d.id} d={d} />)}</ul>
        : <p className="text-sm text-slate-500">لا مستندات بعد. أرفق الصك أو الهوية أو العقد الموقّع ليبقى هنا.</p>}
      <UploadDocModal open={open} onClose={() => setOpen(false)} link={link} />
    </section>
  );
}
