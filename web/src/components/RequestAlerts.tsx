import { collection, getDocs, onSnapshot, query, where } from "firebase/firestore";
import { Bell, BellOff, BellRing, Heart, SearchCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { dealLabel, matchesLead, type Lead, type Listing, type PublicListing } from "../../../functions/src/core/broker";
import { clientActionText, type ClientLink } from "../../../functions/src/core/clientlink";
import { db } from "../lib/firebase";
import { useSession } from "../lib/session";

/**
 * A visitor's request from the office page («أبحث عن عقار») alerts the team at once: a note in the app and,
 * when this device allowed it, a system notification saying how many listings on the office page suit it.
 * It works while homeN is open (or running in the background as an installed app); alerts with the app
 * fully closed need the server (push), which comes with the functions deploy.
 */

const WHERE = "/broker";
const notifySupported = () => typeof window !== "undefined" && "Notification" in window;

type Alert = { id: string; title: string; body: string; cta: string; to: string; kind: "request" | "client" };

const requestAlert = (id: string, name: string, want: string, fits: number): Alert => ({
  id, kind: "request", to: WHERE,
  title: fits ? `طلب جديد يطابق ${fits === 1 ? "عرضاً" : `${fits} عروض`} في صفحتك` : "طلب جديد من صفحة المكتب",
  body: `${name} يبحث عن ${want}`,
  cta: fits ? "أرسل له العروض" : "تواصل معه",
});

async function systemNotify(a: Alert) {
  if (!notifySupported() || Notification.permission !== "granted") return;
  const title = a.title;
  const opts: NotificationOptions = { body: a.body, icon: "/icon-192.png", badge: "/icon-192.png", tag: `${a.kind}-${a.id}`, data: { url: a.to } };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) return void (await reg.showNotification(title, opts));
    const n = new Notification(title, opts);
    n.onclick = () => { window.focus(); location.assign(a.to); };
  } catch { /* some browsers only allow notifications from the service worker */ }
}

/** Listens, as admin or agent, for new office-page requests (when the office has a page) and for clients acting on their own pages. */
export function RequestAlerts() {
  const { cid, company, profile } = useSession();
  const nav = useNavigate();
  const [shown, setShown] = useState<Alert[]>([]);
  const seen = useRef(new Set<string>());
  const on = !!cid && (profile?.role === "admin" || profile?.role === "agent");
  // Office-page requests need a page; client pages (/c/…) work without one.
  const pageOn = on && !!company?.officeSlug;

  useEffect(() => {
    if (!on || !cid) return;
    const since = Date.now();
    let page: PublicListing[] | null = null;
    const pageListings = async () => {
      if (!page) page = (await getDocs(query(collection(db, "publicListings"), where("cid", "==", cid), where("status", "==", "active"))).catch(() => null))?.docs.map((d) => d.data() as PublicListing) ?? [];
      return page;
    };
    // A client on their own page (/c/…) liked a listing or asked to view it.
    const offLinks = onSnapshot(query(collection(db, "clientLinks"), where("cid", "==", cid)), async (s) => {
      for (const d of s.docs) {
        const link = d.data() as ClientLink;
        const act = link.lastAction;
        if (!act || act.kind === "pass" || act.at <= since) continue;
        const key = `${d.id}:${act.at}`;
        if (seen.current.has(key)) continue;
        seen.current.add(key);
        const l = (await pageListings()).find((x) => x.listingId === act.listingId);
        const a: Alert = { id: key, kind: "client", to: `${WHERE}?tab=leads`, title: clientActionText(act.kind, link.name || "عميل", l), body: act.kind === "viewing" ? "من صفحته الخاصة · رتّب له موعداً" : "من صفحته الخاصة", cta: act.kind === "viewing" ? "احجز المعاينة" : "تواصل معه" };
        setShown((x) => [a, ...x].slice(0, 3));
        void systemNotify(a);
      }
    }, () => undefined);
    const offLeads = !pageOn ? () => undefined : onSnapshot(query(collection(db, "companies", cid, "leads"), where("createdAt", ">", since)), async (s) => {
      for (const d of s.docs) {
        const lead = d.data() as Lead;
        if (lead.source !== "office" || seen.current.has(d.id)) continue;
        seen.current.add(d.id);
        page = null; // listings may have changed since the last request
        const fits = (await pageListings()).filter((l) => matchesLead({ ...l, status: "active" } as unknown as Listing, lead)).length;
        const a = requestAlert(d.id, lead.name.split(/\s+/)[0] || "عميل", `${lead.categories[0] ?? "عقار"} ${dealLabel(lead.deal)} في ${lead.city}`, fits);
        setShown((x) => [a, ...x].slice(0, 3));
        void systemNotify(a);
      }
    }, () => undefined);
    return () => { offLinks(); offLeads(); };
  }, [on, pageOn, cid]);

  if (!shown.length) return null;
  return (
    <div className="fixed inset-x-3 top-3 z-50 mx-auto flex max-w-md flex-col gap-2 sm:inset-x-auto sm:end-5 sm:start-auto sm:top-5" role="status" aria-live="polite" data-request-toasts>
      {shown.map((a) => (
        <div key={a.id} className="flex items-start gap-3 rounded-2xl bg-ink-950 p-3.5 text-white shadow-2xl ring-1 ring-white/10" data-request-toast data-toast-kind={a.kind}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D4D1CA] text-ink-900">{a.kind === "client" ? <Heart className="h-5 w-5" /> : <SearchCheck className="h-5 w-5" />}</span>
          <button className="min-w-0 flex-1 text-start" onClick={() => { setShown((x) => x.filter((y) => y.id !== a.id)); nav(a.to); }}>
            <span className="block text-sm font-bold">{a.title}</span>
            <span className="block text-xs text-white/70">{a.body}</span>
            <span className="mt-1 block text-xs font-semibold text-[#D4D1CA]">{a.cta} ←</span>
          </button>
          <button className="rounded-lg p-1 text-white/50 hover:bg-white/10 hover:text-white" onClick={() => setShown((x) => x.filter((y) => y.id !== a.id))} aria-label="إغلاق"><X className="h-4 w-4" /></button>
        </div>
      ))}
    </div>
  );
}

/** Lets this device show system notifications for new requests (the browser asks once). */
export function RequestNotifyToggle() {
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">(() => (notifySupported() ? Notification.permission : "unsupported"));
  if (perm === "unsupported") return null;
  if (perm === "granted") return <span className="inline-flex items-center gap-1 text-xs font-semibold text-saudi-700" data-notify-state="on"><BellRing className="h-3.5 w-3.5" /> تنبيه الطلبات مفعّل على هذا الجهاز</span>;
  if (perm === "denied") return <span className="inline-flex items-center gap-1 text-xs text-slate-500" title="اسمح بالإشعارات لهذا الموقع من إعدادات المتصفح" data-notify-state="blocked"><BellOff className="h-3.5 w-3.5" /> الإشعارات محظورة في المتصفح</span>;
  return (
    <button className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline" onClick={() => void Notification.requestPermission().then(setPerm).catch(() => undefined)} data-notify-enable>
      <Bell className="h-3.5 w-3.5" /> نبّهني على هذا الجهاز عند وصول طلب
    </button>
  );
}
