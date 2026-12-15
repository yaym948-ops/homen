import { FilePlus2, LayoutGrid, LogOut, Megaphone, Menu, Plus, Search, UserPlus, UserRoundPlus, Wallet, X } from "lucide-react";
import { NajdiSkyline } from "./Najdi";
import { useEffect, useState, Fragment } from "react";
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
  const SIDE = "sidebar text-white";
  const nav = (
    <nav className="flex flex-col gap-0.5">
      {items.map(({ to, label, icon: Icon, group, soon }, i) => (
        <Fragment key={to}>
        {group && group !== items[i - 1]?.group && <div className="mt-4 flex items-center gap-2 px-3 pb-1.5 text-[11px] font-semibold tracking-wide text-white/45" data-nav-group><span className="h-1 w-1 rotate-45 bg-[#D9B45A]" aria-hidden="true" />{group}</div>}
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
            `nav-item group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              isActive ? "nav-active text-white" : "text-white/70 hover:bg-white/[0.06] hover:text-white"
            }`
          }
        >
          {({ isActive }) => (
            <>
              {to === "/" ? (
                <Mark className="h-5 w-5 -translate-y-px" tone={isActive ? "color" : "light"} />
              ) : (
                <Icon className={`h-[18px] w-[18px] ${isActive ? "text-[#E9C873]" : "text-white/55 group-hover:text-white/90"}`} strokeWidth={1.8} />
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
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#E9C873] to-[#B8892E] font-bold text-ink-900">{(who || "؟").trim().charAt(0)}</span>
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
          <div className="flex items-center justify-between gap-2"><Logo size="text-[28px]" tone="light" ar /><ThemeToggle className="rounded-xl p-2 text-white/60 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white" /></div>
          {badge && <span className="mt-2 block w-fit rounded-full bg-[#E9C873]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#E9C873]">{badge}</span>}
          <span className="sadu-gold absolute inset-x-6 bottom-0 h-[6px] opacity-70" aria-hidden="true" />
        </div>
        {company && (
          <div className="px-4 pt-5">
            <button type="button" onClick={openPalette} className="group flex w-full items-center gap-2.5 rounded-xl bg-white/[0.06] px-3 py-2.5 text-sm text-white/55 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white/80" data-search-open>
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
      <header className={`sticky top-0 z-30 flex items-center justify-between px-4 py-3 shadow-[0_6px_18px_-12px_rgba(4,40,39,0.6)] lg:hidden ${SIDE}`}>
        <Logo size="text-xl" tone="light" />
        <span className="flex gap-2">
          {company && <button className="rounded-xl bg-white/15 p-2.5 text-white ring-1 ring-white/25 transition hover:bg-white/25" onClick={openPalette} aria-label="بحث سريع" data-search-open-m><Search className="h-5 w-5" /></button>}
          <ThemeToggle className="rounded-xl bg-white/15 p-2.5 text-white ring-1 ring-white/25 transition hover:bg-white/25" />
          <button className="rounded-xl bg-white/15 p-2.5 text-white ring-1 ring-white/25 transition hover:bg-white/25" onClick={() => setOpen(!open)} aria-label="القائمة">{open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
        </span>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-ink-900/40 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <div className={`no-scrollbar absolute inset-y-0 start-0 flex w-[82%] max-w-xs flex-col overflow-y-auto overscroll-contain shadow-2xl ${SIDE}`}>
            <div className="flex items-center justify-between px-4 py-4">
              <Logo size="text-xl" tone="light" ar />
              <button className="rounded-xl p-2.5 text-white ring-1 ring-white/20 hover:bg-white/10" onClick={() => setOpen(false)} aria-label="إغلاق القائمة"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex flex-1 flex-col justify-between gap-6 p-4">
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
  const tabs = want.map((to) => items.find((i) => i.to === to)).filter((x): x is NavItem => !!x).slice(0, 4);
  const SHORT: Record<string, string> = { "/": "الرئيسية", "/payments": "الدفعات", "/contracts": "العقود", "/units": "العقارات", "/broker": "الوسيط", "/insights": "المؤشرات" };
  const left = tabs.slice(0, 2), right = tabs.slice(2);
  const tab = (t: NavItem) => (
    <NavLink key={t.to} to={t.to} end={t.to === "/"} className={({ isActive }) => `relative flex flex-1 flex-col items-center gap-1 pb-1 pt-2 text-[10.5px] font-semibold transition ${isActive ? "text-brand-700 dark:text-brand-300" : "text-slate-500 dark:text-slate-400"}`} data-tab={t.to}>
      {({ isActive }) => (
        <>
          <span className={`absolute top-0 h-[3px] w-8 rounded-b-full transition ${isActive ? "bg-brand-600" : "bg-transparent"}`} aria-hidden="true" />
          <t.icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.2 : 1.8} />
          {SHORT[t.to] ?? t.label}
        </>
      )}
    </NavLink>
  );
  return (
    <nav className="tabbar fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/90 shadow-[0_-8px_24px_-16px_rgba(10,31,31,0.35)] backdrop-blur-xl lg:hidden dark:border-white/10 dark:bg-ink-950/90" aria-label="التنقل السريع" data-tabbar>
      <div className="mx-auto flex max-w-lg items-end px-2">
        {left.map(tab)}
        {canAct ? (
          <div className="flex flex-1 justify-center">
            <button type="button" onClick={onAdd} className="-mt-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[0_10px_24px_-8px_rgba(15,154,150,0.8)] ring-4 ring-white transition active:scale-95 dark:ring-ink-950" aria-label="إضافة جديد" data-tab-add>
              <Plus className="h-7 w-7" strokeWidth={2.2} />
            </button>
          </div>
        ) : null}
        {right.map(tab)}
        <button type="button" onClick={onMore} className="flex flex-1 flex-col items-center gap-1 pb-1 pt-2 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400" data-tab-more>
          <LayoutGrid className="h-[22px] w-[22px]" strokeWidth={1.8} /> المزيد
        </button>
      </div>
    </nav>
  );
}

const QUICK = [
  { to: "/contracts?new=1", label: "عقد جديد", hint: "يُنشأ جدول الدفعات والتذكير", icon: FilePlus2, tone: "from-brand-500 to-brand-700" },
  { to: "/payments", label: "تسجيل سداد", hint: "من الدفعات غير المسددة", icon: Wallet, tone: "from-saudi-500 to-saudi-700" },
  { to: "/units?new=1", label: "عقار أو أكثر", hint: "مع وحداته دفعة واحدة", icon: Plus, tone: "from-sky-500 to-sky-700" },
  { to: "/broker?new=1", label: "عرض جديد", hint: "بيع أو إيجار", icon: Megaphone, tone: "from-amber-500 to-orange-600" },
  { to: "/broker?tab=leads", label: "عميل يبحث", hint: "طلب شراء أو إيجار", icon: UserRoundPlus, tone: "from-violet-500 to-violet-700" },
  { to: "/owners?new=1", label: "مالك جديد", hint: "وكشف حساب شهري", icon: UserPlus, tone: "from-slate-600 to-ink-900" },
];

function QuickAdd({ onClose }: { onClose: () => void }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="إضافة جديد" data-quick-add>
      <div className="fade-in absolute inset-0 bg-ink-950/45 backdrop-blur-[2px]" onClick={onClose} />
      <div className="sheet-in tabbar absolute inset-x-0 bottom-0 rounded-t-[28px] bg-white px-4 pt-3 shadow-2xl dark:bg-ink-900">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 dark:bg-white/15" aria-hidden="true" />
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">إضافة جديد</h2>
          <button className="rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10" onClick={onClose} aria-label="إغلاق"><X className="h-5 w-5" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2.5 pb-3">
          {QUICK.map((x) => (
            <Link key={x.to + x.label} to={x.to} onClick={onClose} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200/70 transition active:scale-[0.98] dark:bg-white/5 dark:ring-white/10" data-quick={x.label}>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white ${x.tone}`}><x.icon className="h-5 w-5" /></span>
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
