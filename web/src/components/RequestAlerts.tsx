import { collection, getDocs, onSnapshot, query, where } from "firebase/firestore";
import { Bell, BellOff, BellRing, SearchCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { dealLabel, matchesLead, type Lead, type Listing, type PublicListing } from "../../../functions/src/core/broker";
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

type Alert = { id: string; name: string; want: string; fits: number };

async function systemNotify(a: Alert) {
  if (!notifySupported() || Notification.permission !== "granted") return;
  const title = a.fits ? `طلب جديد يطابق ${a.fits === 1 ? "عرضاً" : `${a.fits} عروض`} في صفحتك` : "طلب جديد من صفحة المكتب";
  const opts: NotificationOptions = { body: `${a.name} يبحث عن ${a.want}`, icon: "/icon-192.png", badge: "/icon-192.png", tag: `request-${a.id}`, data: { url: WHERE } };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) return void (await reg.showNotification(title, opts));
    const n = new Notification(title, opts);
    n.onclick = () => { window.focus(); location.assign(WHERE); };
  } catch { /* some browsers only allow notifications from the service worker */ }
}

/** Listens for new office-page requests while signed in as admin or agent of an office with a public page. */
export function RequestAlerts() {
  const { cid, company, profile } = useSession();
  const nav = useNavigate();
  const [shown, setShown] = useState<Alert[]>([]);
  const seen = useRef(new Set<string>());
  const on = !!cid && !!company?.officeSlug && (profile?.role === "admin" || profile?.role === "agent");

  useEffect(() => {
    if (!on || !cid) return;
    const since = Date.now();
    let page: PublicListing[] | null = null;
    const pageListings = async () => {
      if (!page) page = (await getDocs(query(collection(db, "publicListings"), where("cid", "==", cid), where("status", "==", "active"))).catch(() => null))?.docs.map((d) => d.data() as PublicListing) ?? [];
      return page;
    };
    return onSnapshot(query(collection(db, "companies", cid, "leads"), where("createdAt", ">", since)), async (s) => {
      for (const d of s.docs) {
        const lead = d.data() as Lead;
        if (lead.source !== "office" || seen.current.has(d.id)) continue;
        seen.current.add(d.id);
        page = null; // listings may have changed since the last request
        const fits = (await pageListings()).filter((l) => matchesLead({ ...l, status: "active" } as unknown as Listing, lead)).length;
        const a = { id: d.id, name: lead.name.split(/\s+/)[0] || "عميل", want: `${lead.categories[0] ?? "عقار"} ${dealLabel(lead.deal)} في ${lead.city}`, fits };
        setShown((x) => [a, ...x].slice(0, 3));
        void systemNotify(a);
      }
    }, () => undefined);
  }, [on, cid]);

  if (!shown.length) return null;
  return (
    <div className="fixed inset-x-3 top-3 z-50 mx-auto flex max-w-md flex-col gap-2 sm:inset-x-auto sm:end-5 sm:start-auto sm:top-5" role="status" aria-live="polite" data-request-toasts>
      {shown.map((a) => (
        <div key={a.id} className="flex items-start gap-3 rounded-2xl bg-ink-950 p-3.5 text-white shadow-2xl ring-1 ring-white/10" data-request-toast>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E9C873] text-ink-900"><SearchCheck className="h-5 w-5" /></span>
          <button className="min-w-0 flex-1 text-start" onClick={() => { setShown((x) => x.filter((y) => y.id !== a.id)); nav(WHERE); }}>
            <span className="block text-sm font-bold">{a.fits ? <>طلب جديد يطابق {a.fits === 1 ? "عرضاً" : <><span className="num">{a.fits}</span> عروض</>} في صفحتك</> : "طلب جديد من صفحة المكتب"}</span>
            <span className="block text-xs text-white/70">{a.name} يبحث عن {a.want}</span>
            <span className="mt-1 block text-xs font-semibold text-[#E9C873]">{a.fits ? "أرسل له العروض" : "تواصل معه"} ←</span>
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
