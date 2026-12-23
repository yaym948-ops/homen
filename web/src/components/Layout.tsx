import { StarLattice } from "./Pattern";
import { Check, ChevronDown, ChevronUp, FilePlus2, LayoutGrid, LogOut, Menu, Pencil, Plus, Search, UserPlus, UserRoundPlus, Wallet, X } from "lucide-react";
import { ListingSign } from "./AppIcons";
import { RequestAlerts } from "./RequestAlerts";
import { Suspense, useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { CommandPalette, openPalette } from "./CommandPalette";
import { isReadOnly } from "../lib/format";
import { db, setReadOnlyHint } from "../lib/firebase";
import { doc, updateDoc } from "firebase/firestore";
import { SubscriptionBanner } from "./SubscriptionBanner";
import { useSession } from "../lib/session";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ui";
import { ADMIN_NAV, COMPANY_NAV, type NavItem } from "./nav";
export { ADMIN_NAV, type NavItem };

/** Short names for the account card's small buttons. */
const SHORT_ACCOUNT: Record<string, string> = { "/messages": "الرسائل", "/data": "البيانات" };

export function Shell({ items, who, sub, badge, banner, company, onRename }: { items: NavItem[]; who?: string; sub?: string; badge?: string; banner?: React.ReactNode; company?: { canAct: boolean }; onRename?: (name: string) => Promise<void> }) {
  const { logout } = useSession();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); setAdding(false); window.scrollTo(0, 0); }, [pathname]);
  // While the phone menu or the add sheet is open the page behind it stays still.
  // iOS Safari ignores overflow:hidden for touch scrolling, so the body is pinned in place and put back after.
  useEffect(() => {
    if (!open && !adding) return;
    const y = window.scrollY, path = window.location.pathname, b = document.body.style, html = document.documentElement.style;
    const prev = { position: b.position, top: b.top, width: b.width, overflow: html.overflow };
    b.position = "fixed"; b.top = `-${y}px`; b.width = "100%"; html.overflow = "hidden";
    return () => { b.position = prev.position; b.top = prev.top; b.width = prev.width; html.overflow = prev.overflow; if (window.location.pathname === path) window.scrollTo(0, y); };
  }, [open, adding]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [open]);
  const drag = useDrawerSwipe(open, setOpen, !!company && !adding);
  // A floating white panel (night colours in dark mode): the main pages as a short list, the rest in the account card.
  const main = items.filter((x) => !x.soon && !x.account);
  const extra = items.filter((x) => x.account);
  const nav = (
    <nav className="flex flex-col gap-1" aria-label="القائمة">
      {main.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/" || to === "/admin" || to === "/host" || to === "/ops"}
          onClick={() => setOpen(false)}
          className={({ isActive }) => `nav-item flex h-[46px] shrink-0 items-center gap-3 rounded-2xl px-3.5 text-[15px] ${isActive ? "nav-active font-semibold" : "font-medium text-ink-700 dark:text-white/75"}`}
          data-nav={to}
        >
          {({ isActive }) => (<><Icon className="h-5 w-5 shrink-0 text-brand-700 dark:text-brand-300" strokeWidth={isActive ? 2.1 : 1.8} />{label}</>)}
        </NavLink>
      ))}
    </nav>
  );
  const footer = (
    <div className="account-card rounded-[22px] p-3 text-sm" data-account>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-700 text-[15px] font-bold text-white">{(who || sub || "؟").trim().charAt(0)}</span>
        <AccountName who={who} sub={sub} onRename={onRename} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-1.5" data-account-menu>
        {extra.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} onClick={() => setOpen(false)} className={({ isActive }) => `flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-2xl px-2 text-[13px] font-medium transition ${isActive ? "bg-brand-50 text-brand-800 dark:bg-white/10 dark:text-white" : "bg-white text-ink-700 hover:text-brand-700 dark:bg-white/[0.06] dark:text-white/80"}`} data-account-link={to}>
            <Icon className="h-4 w-4 shrink-0" /><span className="truncate">{SHORT_ACCOUNT[to] ?? label}</span>
          </NavLink>
        ))}
        <button className={`flex h-10 items-center justify-center gap-1.5 rounded-2xl bg-white px-2 text-[13px] font-medium text-rose-700 transition hover:bg-rose-50 dark:bg-white/[0.06] dark:text-rose-300 ${extra.length % 2 ? "" : "col-span-2"}`} onClick={logout} data-logout>
          <LogOut className="h-4 w-4" /> خروج
        </button>
      </div>
    </div>
  );
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-[288px] shrink-0 p-4 lg:sticky lg:top-0 lg:flex lg:h-screen" data-sidebar>
        <div className="sidebar relative flex min-h-0 w-full flex-col rounded-[28px] px-3.5 pb-3.5 pt-5">
          {/* The lavender lattice in the top end corner, fading into the menu. */}
          <div className="pointer-events-none absolute end-0 top-0 h-40 w-48 overflow-hidden rounded-se-[28px] text-lavender-300 [mask-image:radial-gradient(ellipse_at_top_left,black_10%,transparent_72%)] dark:text-lavender-400/35" aria-hidden="true">
            <StarLattice className="h-full w-full" />
          </div>
          <div className="relative flex items-center justify-between gap-2 px-2"><Logo size="text-[26px]" tone="color" /><ThemeToggle className="rounded-full p-2.5 text-slate-500 transition hover:bg-slate-100 hover:text-ink-900 dark:hover:bg-white/10 dark:hover:text-white" /></div>
          {badge && <span className="mx-2 mt-2 block w-fit rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">{badge}</span>}
          {company && (
            <button type="button" onClick={openPalette} className="mt-4 flex h-11 w-full shrink-0 items-center gap-2.5 rounded-2xl bg-slate-100 px-3.5 text-sm text-slate-500 transition hover:bg-slate-200/70 dark:bg-white/[0.07] dark:hover:bg-white/10" data-search-open>
              <Search className="h-4 w-4" /> <span className="flex-1 text-start">بحث</span>
            </button>
          )}
          <div className="no-scrollbar relative mt-4 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain" data-menu-scroll>
            {nav}
            <MenuScrollHint />
          </div>
          <div className="relative mt-3">{footer}</div>
        </div>
      </aside>
      {/* Phones: a paper header ruled off from the page. The menu sits in the right-hand corner (the start in Arabic), under the thumb. */}
      <div className="h-14 lg:hidden" aria-hidden="true" />
      <header className="fixed inset-x-0 top-0 z-50 flex h-14 items-center gap-1 border-b border-black/[0.06] bg-sand-50 px-2 lg:hidden dark:border-white/10" style={{ transform: "translateZ(0)" }} data-m-header>
        <button className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${open ? "bg-ink-900 text-white dark:bg-white dark:text-ink-900" : "text-ink-900 active:bg-black/[0.06] dark:text-white"}`} onClick={() => setOpen(!open)} aria-label={open ? "إغلاق القائمة" : "القائمة"} aria-expanded={open} data-menu-btn>{open ? <X className="h-[22px] w-[22px]" /> : <Menu className="h-[23px] w-[23px]" />}</button>
        <Link to={company ? "/" : "#"} className="flex min-w-0 flex-1 items-center px-1.5" aria-label="الرئيسية"><Logo size="text-[21px]" tone="color" /></Link>
        <span className="flex items-center gap-0.5">
          {company && <button className="flex h-11 w-11 items-center justify-center rounded-full text-ink-900 transition active:bg-black/[0.06] dark:text-white" onClick={openPalette} aria-label="بحث سريع" data-search-open-m><Search className="h-[21px] w-[21px]" /></button>}
          <ThemeToggle className="flex h-11 w-11 items-center justify-center rounded-full text-ink-900 transition active:bg-black/[0.06] dark:text-white" />
        </span>
      </header>
      {/* The right-hand edge where a swipe pulls the menu out; vertical scrolling still passes through. */}
      {company && !open && <div className="fixed bottom-24 start-0 top-14 z-20 w-7 lg:hidden" style={{ touchAction: "pan-y" }} aria-hidden="true" data-drawer-edge />}
      {(open || drag.shown !== null) && (
        <div className="fixed inset-x-0 bottom-0 top-14 z-40 lg:hidden" style={{ touchAction: "pan-y" }} role="dialog" aria-modal="true" aria-label="القائمة" data-drawer-wrap>
          <div className={`absolute inset-0 bg-black/40 ${drag.shown === null ? "fade-in" : ""}`} style={drag.shown !== null ? { opacity: drag.shown } : undefined} onClick={() => setOpen(false)} />
          <div ref={drag.ref} className="sidebar no-scrollbar absolute bottom-3 start-3 top-3 flex w-[min(296px,calc(100%-3.5rem))] flex-col overflow-y-auto overscroll-contain rounded-[32px] shadow-2xl" style={drag.style} data-drawer>
            <div className="flex flex-1 flex-col justify-between gap-5 px-3 py-4">
              {nav}
              <div className="relative">{footer}</div>
              <MenuScrollHint />
            </div>
          </div>
        </div>
      )}
      {company && <TabBar items={items.filter((x) => !x.soon)} canAct={company.canAct} onMore={() => setOpen(true)} onAdd={() => setAdding(true)} />}
      {company && adding && <QuickAdd onClose={() => setAdding(false)} />}
      {company && <CommandPalette pages={items.filter((x) => !x.soon)} canAct={company.canAct} />}
      <main className="app-main min-w-0 flex-1 px-4 py-6 sm:px-10 sm:py-10">
        {/* A page's code loads here, under the header and tab bar, which stay where they are. */}
        <div className="mx-auto max-w-6xl">{banner}<Suspense fallback={<PageLoading />}><div key={pathname} className="page-enter"><Outlet /></div></Suspense></div>
      </main>
    </div>
  );
}

export function Layout() {
  const { profile, company } = useSession();
  const items = COMPANY_NAV.filter((n) => profile && n.roles!.includes(profile.role));
  // Permission errors while the subscription is over are explained as such.
  setReadOnlyHint(isReadOnly(company?.subscription));
  const canAct = profile?.role === "admin" || profile?.role === "agent";
  const rename = async (name: string) => { if (profile) await updateDoc(doc(db, "users", profile.uid), { name }); };
  return <Shell items={items} who={profile?.name} sub={company?.displayName || ""} banner={<><SubscriptionBanner /><RequestAlerts /></>} company={{ canAct }} onRename={rename} />;
}

export function AdminLayout() {
  const { platformAdmin } = useSession();
  return <Shell items={ADMIN_NAV} who={platformAdmin?.name} sub={platformAdmin?.email} badge="إدارة النظام" />;
}

/** Phones: the most used pages a thumb away, with «+» for new records in the middle. */
function TabBar({ items, canAct, onMore, onAdd }: { items: NavItem[]; canAct: boolean; onMore: () => void; onAdd: () => void }) {
  const want = ["/", "/payments", "/contracts", "/units", "/broker", "/insights"];
  const tabs = want.map((to) => items.find((i) => i.to === to)).filter((x): x is NavItem => !!x).slice(0, 5);
  const SHORT: Record<string, string> = { "/": "الرئيسية", "/payments": "الدفعات", "/contracts": "العقود", "/units": "العقارات", "/broker": "الوسيط", "/insights": "المؤشرات" };
  const left = tabs.slice(0, Math.ceil(tabs.length / 2)), right = tabs.slice(Math.ceil(tabs.length / 2));
  // A floating capsule: the current tab sits in its own lighter capsule, tinted in the brand colour;
  // the others stay a clear dark grey. «+» floats beside it as a round button of its own.
  const cell = (on: boolean) => `flex min-w-0 flex-1 flex-col items-center justify-center gap-[3px] rounded-[24px] transition-colors duration-200 ${on ? "bg-[#E3F0EA] dark:bg-white/10" : "active:bg-black/[0.04] dark:active:bg-white/[0.06]"}`;
  const icon = (on: boolean) => `flex items-center justify-center ${on ? "text-brand-700 dark:text-[#8FD1AE]" : "text-ink-700 dark:text-white/70"}`;
  const label = (on: boolean) => `max-w-full truncate px-0.5 text-[10.5px] leading-tight ${on ? "font-bold text-brand-800 dark:text-[#CFEBDD]" : "font-medium text-ink-700/80 dark:text-white/65"}`;
  const tab = (t: NavItem) => (
    <NavLink key={t.to} to={t.to} end={t.to === "/"} className={({ isActive }) => cell(isActive)} data-tab={t.to}>
      {({ isActive }) => (
        <>
          <span className={icon(isActive)} data-tab-pill={isActive ? "on" : undefined}><t.icon className="h-[23px] w-[23px]" strokeWidth={isActive ? 2.2 : 1.8} /></span>
          <span className={label(isActive)}>{SHORT[t.to] ?? t.label}</span>
        </>
      )}
    </NavLink>
  );
  return (
    <nav className="tabbar pointer-events-none fixed inset-x-0 bottom-0 z-30 px-2 lg:hidden min-[390px]:px-3" style={{ transform: "translateZ(0)" }} aria-label="التنقل السريع" data-tabbar>
      <div className="mx-auto flex max-w-lg items-center gap-1.5 min-[390px]:gap-2">
        <div className="pointer-events-auto flex h-[62px] min-w-0 flex-1 items-stretch rounded-[31px] border border-lavender-200 bg-white/95 p-[5px] shadow-[0_14px_34px_-12px_rgba(22,33,27,0.3)] backdrop-blur-xl dark:border-lavender-200/20 dark:bg-[#0F1F16]/95" data-tabbar-glass>
          {[...left, ...right].map(tab)}
          <button type="button" onClick={onMore} className={cell(false)} data-tab-more>
            <span className={icon(false)}><LayoutGrid className="h-[23px] w-[23px]" strokeWidth={1.8} /></span>
            <span className={label(false)}>المزيد</span>
          </button>
        </div>
        {canAct ? (
          <button type="button" onClick={onAdd} className="pointer-events-auto flex h-[54px] w-[54px] shrink-0 min-[390px]:h-[58px] min-[390px]:w-[58px] items-center justify-center rounded-full bg-brand-700 text-white shadow-[0_12px_28px_-8px_rgba(0,85,53,0.6)] ring-4 ring-white/70 transition active:scale-95 dark:ring-black/30" aria-label="إضافة جديد" data-tab-add>
            <Plus className="h-7 w-7" strokeWidth={2.4} />
          </button>
        ) : null}
      </div>
    </nav>
  );
}

function PageLoading() {
  return (
    <div className="flex justify-center py-24" data-page-loading>
      <span className="h-1 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"><span className="block h-full w-1/2 rounded-full animate-[page-load_0.9s_ease-in-out_infinite] bg-brand-500" /></span>
    </div>
  );
}

const QUICK = [
  { to: "/contracts?new=1", label: "عقد جديد", hint: "يُنشأ جدول الدفعات والتذكير", icon: FilePlus2 },
  { to: "/payments", label: "تسجيل سداد", hint: "من الدفعات غير المسددة", icon: Wallet },
  { to: "/units?new=1", label: "عقار أو أكثر", hint: "مع وحداته دفعة واحدة", icon: Plus },
  { to: "/broker?new=1", label: "عرض جديد", hint: "بيع أو إيجار", icon: ListingSign },
  { to: "/broker?tab=leads", label: "عميل يبحث", hint: "طلب شراء أو إيجار", icon: UserRoundPlus },
  { to: "/owners?new=1", label: "مالك جديد", hint: "وكشف حساب شهري", icon: UserPlus },
];

function QuickAdd({ onClose }: { onClose: () => void }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="إضافة جديد" data-quick-add>
      <div className="fade-in absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="sheet-in tabbar absolute inset-x-0 bottom-0 rounded-t-[30px] bg-white px-4 pt-2.5 shadow-2xl dark:bg-[#1C1C1E]">
        <div className="mx-auto mb-3 h-[5px] w-10 rounded-full bg-slate-300 dark:bg-white/20" aria-hidden="true" />
        <div className="mb-3 flex items-center justify-between">
          <h2 className="no-rule text-xl font-bold">إضافة جديد</h2>
          <button className="rounded-full bg-black/[0.05] p-2 text-slate-500 dark:bg-white/10" onClick={onClose} aria-label="إغلاق"><X className="h-5 w-5" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2 pb-3">
          {QUICK.map((x) => (
            <Link key={x.to + x.label} to={x.to} onClick={onClose} className="flex min-h-[68px] items-center gap-3 rounded-[18px] bg-black/[0.04] p-3 transition active:scale-[0.98] active:bg-black/[0.07] dark:bg-white/[0.06]" data-quick={x.label}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-gradient-to-br from-brand-400 to-brand-700 text-white"><x.icon className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="block text-sm font-bold">{x.label}</span>
                <span className="block truncate text-[11px] text-slate-500">{x.hint}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Phones: the side menu follows a finger. Drag in from the right-hand edge of the screen to pull it out;
 * drag it back to the right to put it away. Let go past a third of the way and it settles open.
 */
function useDrawerSwipe(open: boolean, setOpen: (v: boolean) => void, enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<number | null>(null); // 0 hidden … 1 fully out, while a finger is down
  const st = useRef({ open, enabled });
  st.current = { open, enabled };
  useEffect(() => {
    const rtl = () => document.documentElement.dir !== "ltr";
    let g: { x0: number; y0: number; w: number; from: number; axis: "x" | "y" | null; f: number } | null = null;
    const width = () => Math.min(Math.max(window.innerWidth * 0.74, 244), 288);
    const start = (e: TouchEvent) => {
      if (window.innerWidth >= 1024 || e.touches.length !== 1) return;
      const t = e.touches[0];
      const { open, enabled } = st.current;
      if (!open) {
        if (!enabled || document.querySelector("[data-modal],[data-quick-add],[data-palette]")) return;
        const edge = rtl() ? window.innerWidth - t.clientX : t.clientX;
        if (edge > 28 || t.clientY < 56 || !(e.target as Element).closest?.("[data-drawer-edge]")) return;
        g = { x0: t.clientX, y0: t.clientY, w: width(), from: 0, axis: null, f: 0 };
      } else {
        if (!(e.target as Element).closest?.("[data-drawer-wrap]")) return;
        g = { x0: t.clientX, y0: t.clientY, w: width(), from: 1, axis: null, f: 1 };
      }
    };
    const move = (e: TouchEvent) => {
      if (!g) return;
      const t = e.touches[0];
      const dx = t.clientX - g.x0, dy = t.clientY - g.y0;
      if (!g.axis) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        g.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        if (g.axis === "y") { g = null; return; }
      }
      const inward = (rtl() ? -dx : dx) / g.w; // toward the middle of the screen
      g.f = Math.max(0, Math.min(1, g.from + inward));
      setShown(g.f);
    };
    const end = () => {
      if (!g) return;
      const was = g;
      g = null;
      if (!was.axis) return;
      setOpen(was.from === 0 ? was.f > 0.33 : was.f > 0.67);
      setShown(null);
    };
    window.addEventListener("touchstart", start, { passive: true });
    // Passive: page scrolling never waits for this. Horizontal panning is switched off with
    // touch-action on the edge strip and the open menu, so nothing needs cancelling.
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
    };
  }, [setOpen]);
  const style: CSSProperties | undefined = shown === null ? undefined : { transform: `translateX(${(document.documentElement.dir === "ltr" ? -1 : 1) * (1 - shown) * 100}%)` };
  return { ref, shown, style };
}

/** The account's name, with a pencil to set or change it (users name themselves; the role is not shown). */
function AccountName({ who, sub, onRename }: { who?: string; sub?: string; onRename?: (name: string) => Promise<void> }) {
  const [edit, setEdit] = useState(false);
  const [value, setValue] = useState(who ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const name = value.trim().replace(/\s+/g, " ");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (name.length < 2) return setErr("اكتب اسمك");
    setBusy(true); setErr("");
    try { await onRename!(name.slice(0, 60)); setEdit(false); } catch { setErr("تعذّر الحفظ، حاول مرة أخرى"); } finally { setBusy(false); }
  }
  if (edit && onRename)
    return (
      <form onSubmit={save} className="min-w-0 flex-1" data-name-form>
        <div className="flex items-center gap-1.5">
          <input autoFocus className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-sm text-white outline-none placeholder:text-white/40 focus:border-brand-400" maxLength={60} placeholder="اسمك الكامل" value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setEdit(false); }} data-name-input />
          <button type="submit" disabled={busy} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-500 text-forest-950 disabled:opacity-50" aria-label="حفظ الاسم" data-name-save><Check className="h-4 w-4" /></button>
        </div>
        {err ? <span className="mt-1 block text-[11px] text-amber-300">{err}</span> : <span className="mt-1 block truncate text-xs text-slate-500">{sub}</span>}
      </form>
    );
  return (
    <span className="min-w-0 flex-1">
      {who ? (
        <span className="flex items-center gap-1">
          <span className="truncate font-semibold" data-account-name>{who}</span>
          {onRename && <button type="button" onClick={() => { setValue(who); setEdit(true); }} className="shrink-0 rounded-full p-1 text-slate-500 transition hover:bg-white/10 hover:text-white" aria-label="تعديل الاسم" data-name-edit><Pencil className="h-3 w-3" /></button>}
        </span>
      ) : onRename ? (
        <button type="button" onClick={() => { setValue(""); setEdit(true); }} className="flex items-center gap-1 font-semibold text-brand-400 hover:underline" data-name-add><Pencil className="h-3 w-3" /> أضف اسمك</button>
      ) : null}
      <span className="block truncate text-xs text-slate-500">{sub}</span>
    </span>
  );
}

/**
 * The menu's scroll helpers, at its foot where the thumb is: a fade and a bouncing arrow while more of it is
 * below (a tap scrolls down), and once it has been scrolled, a button in the corner back to the top.
 */
function MenuScrollHint() {
  const ref = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLElement | null>(null);
  const [more, setMore] = useState(false);
  const [up, setUp] = useState(false);
  useEffect(() => {
    let el: HTMLElement | null = ref.current?.parentElement ?? null;
    while (el && !(el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
    el = el ?? ref.current?.closest<HTMLElement>("[data-menu-scroll], [data-drawer]") ?? null;
    if (!el) return;
    const sc = el;
    box.current = sc;
    const check = () => { setMore(sc.scrollHeight - sc.scrollTop - sc.clientHeight > 12); setUp(sc.scrollTop > 60); };
    check();
    sc.addEventListener("scroll", check, { passive: true });
    const ro = new ResizeObserver(check); ro.observe(sc);
    window.addEventListener("resize", check);
    return () => { sc.removeEventListener("scroll", check); ro.disconnect(); window.removeEventListener("resize", check); };
  }, []);
  const reduce = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const down = () => { const el = box.current; el?.scrollBy({ top: el.clientHeight * 0.7, behavior: reduce() ? "auto" : "smooth" }); };
  const top = () => box.current?.scrollTo({ top: 0, behavior: reduce() ? "auto" : "smooth" });
  const round = "flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/80 backdrop-blur transition hover:bg-brand-500 hover:text-forest-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-400";
  return (
    <div ref={ref} className="pointer-events-none sticky bottom-0 z-10 -mt-14 flex h-14 shrink-0 items-end justify-center" data-menu-more={more ? "on" : "off"} data-menu-up={up ? "on" : "off"}>
      <div className={`absolute inset-0 bg-gradient-to-t from-[#0B1A12] via-[#0B1A12]/80 to-transparent transition-opacity duration-300 ${more ? "opacity-100" : "opacity-0"}`} />
      <button type="button" tabIndex={more ? 0 : -1} aria-hidden={!more} onClick={down} className={`${round} relative mb-1.5 transition-opacity duration-300 ${more ? "pointer-events-auto opacity-100" : "opacity-0"}`} aria-label="المزيد في القائمة" data-menu-down><ChevronDown className="menu-bounce h-4 w-4" /></button>
      <button type="button" tabIndex={up ? 0 : -1} aria-hidden={!up} onClick={top} className={`${round} absolute bottom-1.5 end-0 shadow-lg shadow-black/30 transition duration-300 ${up ? "pointer-events-auto translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`} aria-label="إلى أعلى القائمة" title="إلى أعلى القائمة" data-menu-top><ChevronUp className="h-4 w-4" /></button>
    </div>
  );
}
