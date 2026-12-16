import { FilePlus2, LayoutGrid, LogOut, Megaphone, Menu, Plus, Search, UserPlus, UserRoundPlus, Wallet, X } from "lucide-react";
import { NajdiSkyline } from "./Najdi";
import { Suspense, useEffect, useRef, useState, Fragment, type CSSProperties } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { CommandPalette, openPalette } from "./CommandPalette";
import { ROLE_LABEL, isReadOnly } from "../lib/format";
import { setReadOnlyHint } from "../lib/firebase";
import { SubscriptionBanner } from "../pages/Subscription";
import { useSession } from "../lib/session";
import { Logo, Mark } from "./Logo";
import { ThemeToggle } from "./ui";
import { ADMIN_NAV, COMPANY_NAV, type NavItem } from "./nav";
export { ADMIN_NAV, type NavItem };

export function Shell({ items, who, sub, badge, banner, company }: { items: NavItem[]; who?: string; sub?: string; badge?: string; banner?: React.ReactNode; company?: { canAct: boolean } }) {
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
  const SIDE = "sidebar";
  const nav = (
    <nav className="flex flex-col gap-0.5">
      {items.map(({ to, label, icon: Icon, group, soon }, i) => (
        <Fragment key={to}>
        {group && group !== items[i - 1]?.group && <div className="mt-5 flex items-center gap-2 px-3 pb-1.5 text-[12px] font-semibold text-slate-400" data-nav-group>{group}</div>}
        {soon ? (
          <div className="flex cursor-default items-center gap-3 rounded-[10px] px-3 py-1.5 text-sm font-medium text-slate-400" aria-disabled="true" title="قريباً" data-nav-soon={to}>
            <Icon className="h-[18px] w-[18px] text-slate-300" strokeWidth={1.8} />
            <span className="flex flex-col leading-tight">
              <span className="text-[10px] font-semibold text-amber-600">قريباً</span>
              {label}
            </span>
          </div>
        ) : (
        <NavLink
          key={to}
          to={to}
          end={to === "/" || to === "/admin" || to === "/host" || to === "/ops"}
          onClick={() => setOpen(false)}
          className={({ isActive }) =>
            `nav-item group relative flex items-center gap-3 rounded-[11px] px-3 py-2 text-[14px] font-medium transition max-lg:py-3 max-lg:text-[16px] ${
              isActive ? "nav-active font-semibold text-brand-800 dark:text-brand-300" : "text-ink-900/80 hover:bg-black/[0.04] dark:text-white/75 dark:hover:bg-white/[0.06]"
            }`
          }
        >
          {({ isActive }) => (
            <>
              {to === "/" ? (
                <Mark className="h-5 w-5 -translate-y-px" tone="color" />
              ) : (
                <Icon className={`h-[19px] w-[19px] ${isActive ? "text-brand-600 dark:text-brand-300" : "text-slate-500 group-hover:text-ink-900 dark:group-hover:text-white"}`} strokeWidth={isActive ? 2.1 : 1.8} />
              )}
              {label}
            </>
          )}
        </NavLink>
        )}
        </Fragment>
      ))}
    </nav>
  );
  const footer = (
    <div className="rounded-[18px] bg-black/[0.035] p-3 text-sm dark:bg-white/[0.05]" data-account>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-saudi-500 text-[15px] font-bold text-white">{(who || "؟").trim().charAt(0)}</span>
        <span className="min-w-0">
          <span className="block truncate font-semibold">{who}</span>
          <span className="block truncate text-xs text-slate-500">{sub}</span>
        </span>
      </div>
      <button className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-full py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-black/[0.05] hover:text-ink-900 dark:hover:bg-white/10 dark:hover:text-white" onClick={logout}>
        <LogOut className="h-3.5 w-3.5" /> تسجيل الخروج
      </button>
    </div>
  );
  return (
    <div className="min-h-screen lg:flex">
      <aside className={`hidden w-[264px] shrink-0 flex-col lg:sticky lg:top-0 lg:flex lg:h-screen ${SIDE}`}>
        <div className="relative px-6 pb-5 pt-7">
          <div className="flex items-center justify-between gap-2"><Logo size="text-[28px]" tone="color" ar /><ThemeToggle className="rounded-full p-2.5 text-slate-500 transition hover:bg-black/[0.05] hover:text-ink-900 dark:hover:bg-white/10 dark:hover:text-white" /></div>
          {badge && <span className="mt-2 block w-fit rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">{badge}</span>}
        </div>
        {company && (
          <div className="px-4 pt-1">
            <button type="button" onClick={openPalette} className="group flex w-full items-center gap-2.5 rounded-[11px] bg-black/[0.05] px-3 py-2 text-sm text-slate-500 transition hover:bg-black/[0.08] dark:bg-white/[0.07] dark:hover:bg-white/10" data-search-open>
              <Search className="h-4 w-4" /> <span className="flex-1 text-start">بحث</span>
              <kbd className="rounded-md bg-white px-1.5 py-0.5 font-sans text-[10px] font-semibold text-slate-400 shadow-sm dark:bg-white/10">Ctrl K</kbd>
            </button>
          </div>
        )}
        <div className={`flex min-h-0 flex-1 flex-col px-4 ${company ? "pb-6 pt-3" : "py-6"}`}>
          <div className="no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
            {nav}
            {/* A Najdi skyline after the last item: just above the account card when there is room, scrolled to when not. */}
            <NajdiSkyline className="pointer-events-none -mx-4 mt-auto h-[84px] w-[calc(100%+2rem)] shrink-0 pt-4" />
          </div>
          <div className="relative mt-2">{footer}</div>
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
          <div ref={drag.ref} className={`no-scrollbar absolute inset-y-0 start-0 flex w-[86%] max-w-sm flex-col overflow-y-auto overscroll-contain rounded-e-[28px] shadow-2xl ${SIDE}`} style={drag.style} data-drawer>
            <div className="flex flex-1 flex-col justify-between gap-6 px-3 py-4">
              {nav}
              <div>
                <NajdiSkyline className="pointer-events-none -mx-4 h-[80px] w-[calc(100%+2rem)]" />
                <div className="relative mt-2">{footer}</div>
              </div>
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
  return <Shell items={items} who={profile?.name} sub={`${profile ? ROLE_LABEL[profile.role] : ""} · ${company?.displayName || ""}`} banner={<SubscriptionBanner />} company={{ canAct }} />;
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
  const cell = (on: boolean) => `flex min-w-0 flex-1 flex-col items-center justify-center gap-[3px] rounded-[24px] transition-colors duration-200 ${on ? "bg-black/[0.06] dark:bg-white/[0.12]" : "active:bg-black/[0.04]"}`;
  const icon = (on: boolean) => `flex items-center justify-center ${on ? "text-brand-700 dark:text-brand-300" : "text-ink-700 dark:text-white/80"}`;
  const label = (on: boolean) => `max-w-full truncate px-0.5 text-[10.5px] leading-tight ${on ? "font-bold text-brand-800 dark:text-brand-300" : "font-medium text-ink-700 dark:text-white/75"}`;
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
        <div className="pointer-events-auto flex h-[62px] min-w-0 flex-1 items-stretch rounded-[31px] border border-black/[0.06] bg-white p-[5px] shadow-[0_12px_32px_-10px_rgba(0,0,0,0.28)] dark:border-white/10 dark:bg-[#1C1C1E]">
          {[...left, ...right].map(tab)}
          <button type="button" onClick={onMore} className={cell(false)} data-tab-more>
            <span className={icon(false)}><LayoutGrid className="h-[23px] w-[23px]" strokeWidth={1.8} /></span>
            <span className={label(false)}>المزيد</span>
          </button>
        </div>
        {canAct ? (
          <button type="button" onClick={onAdd} className="pointer-events-auto flex h-[54px] w-[54px] shrink-0 min-[390px]:h-[58px] min-[390px]:w-[58px] items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-white shadow-[0_12px_28px_-8px_rgba(11,123,120,0.6)] transition active:scale-95" aria-label="إضافة جديد" data-tab-add>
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
  { to: "/broker?new=1", label: "عرض جديد", hint: "بيع أو إيجار", icon: Megaphone },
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
    const width = () => Math.min(window.innerWidth * 0.86, 384);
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
