import { deleteField, doc, updateDoc } from "firebase/firestore";
import { CalendarCheck, Copy, ExternalLink, Eye, Heart, Link2, Trash2 } from "lucide-react";
import { WaIcon } from "./BrandIcons";
import { useMemo, useState } from "react";
import type { Lead, Listing } from "../../../functions/src/core/broker";
import { clientLinkMessage, wantChips, type ClientLink } from "../../../functions/src/core/clientlink";
import { clientLinkUrl, newClientToken, openClientLink, removeClientLink } from "../lib/clientLink";
import { db } from "../lib/firebase";
import { useSession } from "../lib/session";
import { Modal } from "./ui";

type Row<T> = T & { id: string };
export type LinkRow = ClientLink & { token: string };

const ago = (ms: number) => {
  const d = Math.floor((Date.now() - ms) / 86_400_000);
  return d <= 0 ? "اليوم" : d === 1 ? "أمس" : d === 2 ? "قبل يومين" : d <= 10 ? `قبل ${d} أيام` : `قبل ${d} يوماً`;
};
const wa = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

/** True when the client did something on their page since the office last reached them. */
export const clientActed = (lead: Pick<Lead, "contactedAt">, link?: ClientLink) =>
  !!link?.lastAction && link.lastAction.kind !== "pass" && link.lastAction.at > (lead.contactedAt ?? 0);

/** One line on the client's card: what they liked, asked to view, and when they last looked. */
export function ClientLinkLine({ lead, link, listings }: { lead: Lead; link?: LinkRow; listings: Row<Listing>[] }) {
  if (!link) return null;
  const liked = link.liked?.length ?? 0, viewing = link.viewing ?? [];
  const fresh = clientActed(lead, link);
  const name = (id: string) => { const l = listings.find((x) => x.id === id); return l ? `${l.category} في ${l.district}` : "عرض"; };
  return (
    <div className={`mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-2.5 py-1.5 text-xs ${fresh ? "bg-rose-50 text-rose-900 ring-1 ring-rose-200" : "bg-slate-50 text-slate-500"}`} data-client-line data-client-fresh={fresh ? "1" : "0"}>
      <span className="inline-flex items-center gap-1 font-semibold"><Link2 className="h-3.5 w-3.5" /> صفحته</span>
      {link.seenAt ? <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" /> زارها {ago(link.seenAt)}</span> : <span>لم يفتحها بعد</span>}
      {liked > 0 && <span className="inline-flex items-center gap-1" data-client-liked><Heart className="h-3.5 w-3.5 fill-rose-400 text-rose-400" /><span className="num">{liked}</span> أعجبه</span>}
      {viewing.length > 0 && <span className="inline-flex items-center gap-1 font-semibold text-saudi-700" data-client-viewing-asks><CalendarCheck className="h-3.5 w-3.5" /> يطلب معاينة {viewing.slice(-2).map(name).join("، ")}</span>}
      {fresh && <span className="rounded bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">جديد</span>}
    </div>
  );
}

/** The client's own page: make it, send it on WhatsApp, see what they did, or cancel it. */
export function ClientLinkModal({ lead, link, fits, listings, onClose }: { lead: Row<Lead>; link?: LinkRow; fits: number; listings: Row<Listing>[]; onClose: () => void }) {
  const { cid, company } = useSession();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  // The token is picked now, so the WhatsApp link opens in the same tap that creates the page.
  const token = useMemo(() => link?.token || lead.linkToken || newClientToken(), [link?.token, lead.linkToken]);
  const url = clientLinkUrl(token);
  const text = clientLinkMessage(lead, url, fits, company?.displayName || company?.name);
  const ensure = () => (link ? Promise.resolve(token) : openClientLink(cid!, lead.id, lead, company, token));
  const touched = () => updateDoc(doc(db, "companies", cid!, "leads", lead.id), { contactedAt: Date.now(), ...(lead.status === "new" ? { status: "contacted" } : {}) }).catch(() => undefined);
  const name = (id: string) => { const l = listings.find((x) => x.id === id); return l ? `${l.category} في ${l.district}` : "عرض لم يعد متاحاً"; };

  return (
    <Modal open title={`صفحة ${lead.name.split(/\s+/)[0]} الخاصة`} onClose={onClose}>
      <div className="space-y-4" data-client-link-modal>
        <p className="text-sm leading-7 text-slate-500">رابط واحد للعميل تظهر فيه العروض المنشورة التي تطابق طلبه، ويتحدّث وحده كلما نزل عرض جديد. يضغط «يعجبني» أو «أبغى أعاينه» فيصلك تنبيه. لا يظهر فيه رقم جواله.</p>
        <ul className="flex flex-wrap gap-1.5">{wantChips(lead).map((c) => <li key={c} className="rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-600">{c}</li>)}</ul>
        <p className="text-xs text-slate-500" data-client-fits>{fits ? <>يظهر له الآن <span className="num font-semibold text-ink-900">{fits}</span> {fits === 1 ? "عرض منشور" : "عروض منشورة"}.</> : "لا يوجد له الآن عرض منشور مطابق، وسيظهر أول ما تنشر عرضاً يناسبه."}</p>
        {link && <input className="input num text-start text-xs" dir="ltr" readOnly value={url} onFocus={(e) => e.target.select()} data-client-url />}
        <div className="flex flex-wrap gap-2">
          <a className="btn-saudi" href={wa(lead.phone, text)} target="_blank" rel="noreferrer" onClick={() => { void ensure().then(touched); }} data-client-send>
            <WaIcon className="h-4 w-4" /> {link ? "أرسل الرابط على واتساب" : "أنشئ الرابط وأرسله على واتساب"}
          </a>
          <button className="btn-ghost" disabled={busy} onClick={async () => { setBusy(true); await ensure().catch(() => undefined); await navigator.clipboard?.writeText(url).catch(() => undefined); setCopied(true); setBusy(false); setTimeout(() => setCopied(false), 1500); }} data-client-copy>
            <Copy className="h-4 w-4" /> {copied ? "نُسخ" : link ? "نسخ الرابط" : "أنشئ وانسخ الرابط"}
          </button>
          {link && <a className="btn-ghost" href={url} target="_blank" rel="noreferrer" data-client-open><ExternalLink className="h-4 w-4" /> فتح</a>}
        </div>
        {link && (
          <div className="rounded-xl bg-slate-50 p-3 text-sm" data-client-activity>
            <div className="mb-1.5 text-xs font-semibold text-slate-500">ما فعله في صفحته</div>
            <ul className="space-y-1 text-xs text-slate-600">
              <li>{link.seenAt ? `آخر زيارة ${ago(link.seenAt)}` : "لم يفتح الصفحة بعد"}</li>
              {(link.viewing ?? []).map((id) => <li key={`v${id}`} className="font-semibold text-saudi-700">📅 يطلب معاينة {name(id)}</li>)}
              {(link.liked ?? []).filter((id) => !link.viewing?.includes(id)).map((id) => <li key={`l${id}`}>❤️ أعجبه {name(id)}</li>)}
              {(link.passed ?? []).map((id) => <li key={`p${id}`} className="text-slate-400">✕ لا يناسبه {name(id)}</li>)}
            </ul>
          </div>
        )}
        {link && (
          <button className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-red-600" onClick={async () => {
            if (!confirm("إلغاء الرابط؟ لن يفتح للعميل بعد الآن.")) return;
            await removeClientLink(link.token);
            await updateDoc(doc(db, "companies", cid!, "leads", lead.id), { linkToken: deleteField() }).catch(() => undefined);
            onClose();
          }} data-client-revoke><Trash2 className="h-3.5 w-3.5" /> إلغاء الرابط</button>
        )}
      </div>
    </Modal>
  );
}
