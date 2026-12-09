import {
  FileSpreadsheet,
  BarChart3,
  BedDouble,
  CreditCard,
  Crown,
  Building2,
  FileText,
  Gauge,
  Landmark,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  MessagesSquare,
  Settings,
  SprayCan,
  Wallet,
  X,
  type LucideIcon,
  Wrench,
} from "lucide-react";
import { useState, Fragment } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { ROLE_LABEL, isReadOnly } from "../lib/format";
import { setReadOnlyHint } from "../lib/firebase";
import { SubscriptionBanner } from "../pages/Subscription";
import { useSession } from "../lib/session";
import { Logo, Mark } from "./Logo";
import { ThemeToggle } from "./ui";
import type { Role } from "../lib/format";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles?: Role[];
  /** Section heading shown above the first item of each group. */
  group?: string;
}

const COMPANY_NAV: NavItem[] = [
  { to: "/", label: "الرئيسية", icon: Gauge, roles: ["admin", "agent", "operations", "owner"] },
  { to: "/insights", label: "لوحة المؤشرات", icon: BarChart3, roles: ["admin", "agent", "operations", "owner"] },
  { to: "/contracts", group: "الإيجارات", label: "العقود", icon: FileText, roles: ["admin", "agent"] },
  { to: "/payments", group: "الإيجارات", label: "الدفعات والتحصيل", icon: Wallet, roles: ["admin", "agent", "owner"] },
  { to: "/units", group: "الإيجارات", label: "العقارات والوحدات", icon: Building2, roles: ["admin", "agent"] },
  { to: "/owners", group: "الإيجارات", label: "الملاك والكشوف", icon: Landmark, roles: ["admin", "agent"] },
  { to: "/broker", group: "الوساطة", label: "الوسيط العقاري", icon: Megaphone, roles: ["admin", "agent"] },
  { to: "/messages", group: "الإدارة", label: "سجل الرسائل", icon: MessagesSquare, roles: ["admin", "agent"] },
  { to: "/data", group: "الإدارة", label: "الاستيراد والتصدير", icon: FileSpreadsheet, roles: ["admin", "agent"] },
  { to: "/subscription", group: "الإدارة", label: "الاشتراك", icon: Crown, roles: ["admin"] },
  { to: "/settings", group: "الإدارة", label: "الإعدادات", icon: Settings, roles: ["admin"] },
];

export const ADMIN_NAV: NavItem[] = [
  { to: "/admin", label: "لوحة المؤشرات", icon: BarChart3 },
  { to: "/admin/companies", label: "الشركات", icon: Building2 },
  { to: "/admin/hosts", label: "الاستضافة", icon: BedDouble },
  { to: "/admin/subscriptions", label: "اشتراكات الشركات", icon: Crown },
  { to: "/admin/care", label: "عقود الشركات", icon: Wrench },
  { to: "/admin/operators", label: "فرق التشغيل", icon: SprayCan },
  { to: "/admin/plans", label: "الباقات والدفع", icon: CreditCard },
  { to: "/admin/whatsapp", label: "ربط الواتساب", icon: MessageCircle },
  { to: "/admin/team", label: "مدراء النظام", icon: Settings },
];

export function Shell({ items, who, sub, badge, banner }: { items: NavItem[]; who?: string; sub?: string; badge?: string; banner?: React.ReactNode }) {
  const { logout } = useSession();
  const [open, setOpen] = useState(false);
  const themeButton = <ThemeToggle />;
  const SIDE = "sidebar bg-gradient-to-b from-brand-500 to-brand-600 text-white dark:from-[#0A3F3E] dark:to-[#072D2C]";
  const nav = (
    <nav className="flex flex-col gap-0.5">
      {items.map(({ to, label, icon: Icon, group }, i) => (
        <Fragment key={to}>
        {group && group !== items[i - 1]?.group && <div className="mt-3 px-3 pb-1 text-[11px] font-semibold tracking-wide text-white/55" data-nav-group>{group}</div>}
        <NavLink
          key={to}
          to={to}
          end={to === "/" || to === "/admin" || to === "/host" || to === "/ops"}
          onClick={() => setOpen(false)}
          className={({ isActive }) =>
            `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              isActive ? "bg-white text-brand-800 shadow-[0_8px_20px_-10px_rgba(4,40,39,0.55)] dark:bg-white/15 dark:text-white" : "text-white/85 hover:bg-white/10 hover:text-white"
            }`
          }
        >
          {({ isActive }) => (
            <>
              {to === "/" ? (
                <Mark className="h-5 w-5 -translate-y-px" tone={isActive ? "color" : "onBrand"} />
              ) : (
                <Icon className={`h-[18px] w-[18px] ${isActive ? "text-brand-600 dark:text-brand-200" : "text-white/80 group-hover:text-white"}`} strokeWidth={1.8} />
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
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white font-bold text-brand-700 dark:text-white">{(who || "؟").trim().charAt(0)}</span>
        <span className="min-w-0">
          <span className="block truncate font-semibold text-white">{who}</span>
          <span className="block truncate text-xs text-white/70">{sub}</span>
        </span>
      </div>
      <button className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg py-1.5 text-xs font-semibold text-white/80 hover:bg-white hover:text-red-600" onClick={logout}>
        <LogOut className="h-3.5 w-3.5" /> تسجيل الخروج
      </button>
    </div>
  );
  return (
    <div className="min-h-screen lg:flex">
      <aside className={`hidden w-[264px] shrink-0 flex-col lg:sticky lg:top-0 lg:flex lg:h-screen ${SIDE}`}>
        <div className="logo-panel bg-white px-6 pb-5 pt-6 shadow-[0_6px_18px_-12px_rgba(4,40,39,0.45)]">
          <div className="flex items-center justify-between gap-2"><Logo size="text-[28px]" ar />{themeButton}</div>
          {badge && <span className="mt-2 block w-fit rounded-full bg-saudi-50 px-2.5 py-0.5 text-[11px] font-semibold text-saudi-600">{badge}</span>}
        </div>
        <div className="flex min-h-0 flex-1 flex-col justify-between gap-6 px-4 py-6">
          <div className="min-h-0 overflow-y-auto">{nav}</div>
          {footer}
        </div>
      </aside>
      <header className={`sticky top-0 z-30 flex items-center justify-between px-4 py-3 shadow-[0_6px_18px_-12px_rgba(4,40,39,0.6)] lg:hidden ${SIDE}`}>
        <Logo size="text-xl" tone="onBrand" />
        <span className="flex gap-2">
          <ThemeToggle className="rounded-xl bg-white/15 p-2.5 text-white ring-1 ring-white/25 transition hover:bg-white/25" />
          <button className="rounded-xl bg-white/15 p-2.5 text-white ring-1 ring-white/25 transition hover:bg-white/25" onClick={() => setOpen(!open)} aria-label="القائمة">{open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
        </span>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-ink-900/40 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <div className={`absolute inset-y-0 start-0 flex w-[82%] max-w-xs flex-col overflow-y-auto shadow-2xl ${SIDE}`}>
            <div className="logo-panel flex items-center justify-between bg-white px-4 py-4">
              <Logo size="text-xl" ar />
              <button className="btn-ghost px-2.5" onClick={() => setOpen(false)} aria-label="إغلاق القائمة"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex flex-1 flex-col justify-between gap-6 p-4">
              {nav}
              {footer}
            </div>
          </div>
        </div>
      )}
      <main className="min-w-0 flex-1 bg-[radial-gradient(ellipse_at_top,rgba(25,179,174,0.06),transparent_55%)] px-4 py-6 sm:px-10 sm:py-10">
        <div className="mx-auto max-w-6xl">{banner}<Outlet /></div>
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
