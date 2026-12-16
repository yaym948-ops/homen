import { FilePlus2, LayoutGrid, LogOut, Megaphone, Menu, Plus, Search, UserPlus, UserRoundPlus, Wallet, X } from "lucide-react";
import { NajdiSkyline } from "./Najdi";
import { useEffect, useRef, useState, Fragment, type CSSProperties } from "react";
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
  useEffect(() => {
    if (!open && !adding) return;
    const html = document.documentElement, prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { html.style.overflow = prev; };
  }, [open, adding]);
  const drag = useDrawerSwipe(open, setOpen, !!company && !adding);
  const SIDE = "sidebar text-white";
  const nav = (
    <nav className="flex flex-col gap-0.5">
      {items.map(({ to, label, icon: Icon, group, soon }, i) => (
        <Fragment key={to}>
        {group && group !== items[i - 1]?.group && <div className="mt-5 flex items-center gap-2 border-t border-white/10 px-3 pb-1.5 pt-3 text-[11px] font-semibold tracking-wide text-white/40" data-nav-group>{group}</div>}
        {soon ? (
          <div className="flex cursor-default items-center gap-3 rounded-xl px-3 py-1.5 text-sm font-medium text-white/45" aria-disabled="true" title="قريباً" data-nav-soon={to}>
            <Icon className="h-[18px] w-[18px] text-white/35" strokeWidth={1.8} />
            <span className="flex flex-col leading-tight">
              <span className="text-[10px] font-semibold text-[#E9C873]/85">قريباً</span>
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
            `nav-item group relative flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition max-lg:py-3 max-lg:text-[15px] ${
              isActive ? "nav-active text-white" : "text-white/70 hover:bg-white/[0.06] hover:text-white"
            }`
          }
        >
          {({ isActive }) => (
            <>
              {to === "/" ? (
                <Mark className="h-5 w-5 -translate-y-px" tone={isActive ? "color" : "light"} />
              ) : (
                <Icon className={`h-[18px] w-[18px] ${isActive ? "text-brand-400" : "text-white/50 group-hover:text-white/90"}`} strokeWidth={1.8} />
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
    <div className="glass-card rounded-2xl p-3 text-sm">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center bg-[#E9C873] font-bold text-ink-950">{(who || "؟").trim().charAt(0)}</span>
        <span className="min-w-0">
          <span className="block truncate font-semibold text-white">{who}</span>
          <span className="block truncate text-xs text-white/70">{sub}</span>
        </span>
      </div>
      <button className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg py-1.5 text-xs font-semibold text-white/70 transition hover:bg-white/10 hover:text-white" onClick={logout}>
        <LogOut className="h-3.5 w-3.5" /> تسجيل الخروج
      </button>
    </div>
  );
  return (
    <div className="min-h-screen lg:flex">
      <aside className={`hidden w-[264px] shrink-0 flex-col lg:sticky lg:top-0 lg:flex lg:h-screen ${SIDE}`}>
        <div className="relative px-6 pb-5 pt-7">
          <div className="flex items-center justify-between gap-2"><Logo size="text-[28px]" tone="light" ar /><ThemeToggle className="rounded-md p-2 text-white/60 ring-1 ring-white/15 transition hover:bg-white/10 hover:text-white" /></div>
          {badge && <span className="mt-2 block w-fit rounded-sm bg-[#E9C873]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#E9C873]">{badge}</span>}
          <span className="absolute inset-x-6 bottom-0 h-px bg-white/15" aria-hidden="true" />
        </div>
        {company && (
          <div className="px-4 pt-5">
            <button type="button" onClick={openPalette} className="group flex w-full items-center gap-2.5 rounded-md bg-white/[0.06] px-3 py-2.5 text-sm text-white/55 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white/80" data-search-open>
              <Search className="h-4 w-4" /> <span className="flex-1 text-start">بحث سريع…</span>
              <kbd className="rounded-md bg-white/10 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-white/50 ring-1 ring-white/10">Ctrl K</kbd>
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
      <header className="fixed inset-x-0 top-0 z-50 flex h-14 items-stretch border-b border-ink-950 bg-sand-50/95 backdrop-blur lg:hidden dark:border-white/15 dark:bg-[#0a0a0b]/95" data-m-header>
        <button className="flex w-14 shrink-0 items-center justify-center bg-ink-950 text-white transition active:bg-ink-700 dark:bg-[#F2F1EE] dark:text-[#0a0a0b]" onClick={() => setOpen(!open)} aria-label={open ? "إغلاق القائمة" : "القائمة"} aria-expanded={open} data-menu-btn>{open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}</button>
        <Link to={company ? "/" : "#"} className="flex min-w-0 flex-1 items-center px-3.5" aria-label="الرئيسية"><Logo size="text-[21px]" tone="color" /></Link>
        <span className="flex items-center gap-0.5 pe-1.5">
          {company && <button className="flex h-11 w-11 items-center justify-center rounded-md text-ink-900 transition active:bg-slate-200 dark:text-white" onClick={openPalette} aria-label="بحث سريع" data-search-open-m><Search className="h-[22px] w-[22px]" /></button>}
          <ThemeToggle className="flex h-11 w-11 items-center justify-center rounded-md text-ink-900 transition active:bg-slate-200 dark:text-white" />
        </span>
      </header>
      {(open || drag.shown !== null) && (
        <div className="fixed inset-x-0 bottom-0 top-14 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="القائمة" data-drawer-wrap>
          <div className={`absolute inset-0 bg-ink-950/50 ${drag.shown === null ? "fade-in" : ""}`} style={drag.shown !== null ? { opacity: drag.shown } : undefined} onClick={() => setOpen(false)} />
          <div ref={drag.ref} className={`no-scrollbar absolute inset-y-0 start-0 flex w-[86%] max-w-sm flex-col overflow-y-auto overscroll-contain border-t border-white/10 ${SIDE}`} style={drag.style} data-drawer>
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
        <div className="mx-auto max-w-6xl">{banner}<div key={pathname} className="page-enter"><Outlet /></div></div>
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

/** Phones: the four most used pages a thumb away, with «+» for new records in the middle. */
function TabBar({ items, canAct, onMore, onAdd }: { items: NavItem[]; canAct: boolean; onMore: () => void; onAdd: () => void }) {
  const want = ["/", "/payments", "/contracts", "/units", "/broker", "/insights"];
  const tabs = want.map((to) => items.find((i) => i.to === to)).filter((x): x is NavItem => !!x).slice(0, 5);
  const SHORT: Record<string, string> = { "/": "الرئيسية", "/payments": "الدفعات", "/contracts": "العقود", "/units": "العقارات", "/broker": "الوسيط", "/insights": "المؤشرات" };
  const left = tabs.slice(0, Math.ceil(tabs.length / 2)), right = tabs.slice(Math.ceil(tabs.length / 2));
  const tab = (t: NavItem) => (
    <NavLink key={t.to} to={t.to} end={t.to === "/"} className={({ isActive }) => `relative flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-1 pt-1 text-[10.5px] font-semibold transition ${isActive ? "text-ink-950 dark:text-white" : "text-slate-500 dark:text-slate-400"}`} data-tab={t.to}>
      {({ isActive }) => (
        <>
          <span className={`absolute -top-px h-[3px] w-8 transition ${isActive ? "bg-ink-950 dark:bg-[#F2F1EE]" : "bg-transparent"}`} aria-hidden="true" />
          <t.icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.2 : 1.8} />
          {SHORT[t.to] ?? t.label}
        </>
      )}
    </NavLink>
  );
  return (
    <nav className="tabbar fixed inset-x-0 bottom-0 z-30 border-t border-ink-950 bg-sand-50/95 backdrop-blur lg:hidden dark:border-white/15 dark:bg-[#0a0a0b]/95" aria-label="التنقل السريع" data-tabbar>
      <div className="mx-auto flex max-w-lg items-stretch px-0.5">
        {left.map(tab)}
        {canAct ? (
          <div className="flex min-w-0 flex-1 items-center justify-center">
            <button type="button" onClick={onAdd} className="flex h-11 w-11 items-center justify-center rounded-md bg-ink-950 text-white transition active:scale-95 dark:bg-[#F2F1EE] dark:text-[#0a0a0b]" aria-label="إضافة جديد" data-tab-add>
              <Plus className="h-6 w-6" strokeWidth={2.2} />
            </button>
          </div>
        ) : null}
        {right.map(tab)}
        <button type="button" onClick={onMore} className="flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-1 pt-1 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400" data-tab-more>
          <LayoutGrid className="h-[22px] w-[22px]" strokeWidth={1.8} /> المزيد
        </button>
      </div>
    </nav>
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
      <div className="fade-in absolute inset-0 bg-ink-950/45 backdrop-blur-[2px]" onClick={onClose} />
      <div className="sheet-in tabbar absolute inset-x-0 bottom-0 border-t-2 border-ink-950 bg-sand-50 px-4 pt-3 dark:border-white/20 dark:bg-[#111113]">
        <div className="mx-auto mb-3 h-1 w-10 bg-slate-300 dark:bg-white/20" aria-hidden="true" />
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">إضافة جديد</h2>
          <button className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" onClick={onClose} aria-label="إغلاق"><X className="h-5 w-5" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2 pb-3">
          {QUICK.map((x) => (
            <Link key={x.to + x.label} to={x.to} onClick={onClose} className="flex min-h-[64px] items-center gap-3 rounded-md border border-slate-300 bg-white p-3 transition active:border-ink-950 dark:border-white/15 dark:bg-white/5" data-quick={x.label}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-ink-950 text-white dark:bg-[#F2F1EE] dark:text-[#0a0a0b]"><x.icon className="h-5 w-5" /></span>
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
        if (edge > 28 || t.clientY < 56) return;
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
      e.preventDefault();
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
    window.addEventListener("touchmove", move, { passive: false });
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
