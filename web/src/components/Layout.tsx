import { LogOut, Menu, X } from "lucide-react";
import { useState, Fragment } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { ROLE_LABEL, isReadOnly } from "../lib/format";
import { setReadOnlyHint } from "../lib/firebase";
import { SubscriptionBanner } from "../pages/Subscription";
import { useSession } from "../lib/session";
import { Logo, Mark } from "./Logo";
import { ThemeToggle } from "./ui";
import { ADMIN_NAV, COMPANY_NAV, type NavItem } from "./nav";
export { ADMIN_NAV, type NavItem };

export function Shell({ items, who, sub, badge, banner }: { items: NavItem[]; who?: string; sub?: string; badge?: string; banner?: React.ReactNode }) {
  const { logout } = useSession();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const SIDE = "sidebar text-white";
  const nav = (
    <nav className="flex flex-col gap-0.5">
      {items.map(({ to, label, icon: Icon, group }, i) => (
        <Fragment key={to}>
        {group && group !== items[i - 1]?.group && <div className="mt-4 flex items-center gap-2 px-3 pb-1.5 text-[11px] font-semibold tracking-wide text-white/45" data-nav-group><span className="h-1 w-1 rotate-45 bg-[#D9B45A]" aria-hidden="true" />{group}</div>}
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
        <div className="flex min-h-0 flex-1 flex-col justify-between gap-6 px-4 py-6">
          <div className="min-h-0 overflow-y-auto">{nav}</div>
          {footer}
        </div>
      </aside>
      <header className={`sticky top-0 z-30 flex items-center justify-between px-4 py-3 shadow-[0_6px_18px_-12px_rgba(4,40,39,0.6)] lg:hidden ${SIDE}`}>
        <Logo size="text-xl" tone="light" />
        <span className="flex gap-2">
          <ThemeToggle className="rounded-xl bg-white/15 p-2.5 text-white ring-1 ring-white/25 transition hover:bg-white/25" />
          <button className="rounded-xl bg-white/15 p-2.5 text-white ring-1 ring-white/25 transition hover:bg-white/25" onClick={() => setOpen(!open)} aria-label="القائمة">{open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
        </span>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-ink-900/40 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <div className={`absolute inset-y-0 start-0 flex w-[82%] max-w-xs flex-col overflow-y-auto shadow-2xl ${SIDE}`}>
            <div className="flex items-center justify-between px-4 py-4">
              <Logo size="text-xl" tone="light" ar />
              <button className="rounded-xl p-2.5 text-white ring-1 ring-white/20 hover:bg-white/10" onClick={() => setOpen(false)} aria-label="إغلاق القائمة"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex flex-1 flex-col justify-between gap-6 p-4">
              {nav}
              {footer}
            </div>
          </div>
        </div>
      )}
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
  return <Shell items={items} who={profile?.name} sub={`${profile ? ROLE_LABEL[profile.role] : ""} · ${company?.displayName || ""}`} banner={<SubscriptionBanner />} />;
}

export function AdminLayout() {
  const { platformAdmin } = useSession();
  return <Shell items={ADMIN_NAV} who={platformAdmin?.name} sub={platformAdmin?.email} badge="إدارة النظام" />;
}
