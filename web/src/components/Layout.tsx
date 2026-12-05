import {
  FileSpreadsheet,
  BarChart3,
  BedDouble,
  CreditCard,
  Crown,
  Building2,
  FileText,
  Gauge,
  Hourglass,
  Landmark,
  LogOut,
  Menu,
  MessageCircle,
  MessagesSquare,
  Settings,
  Sparkles,
  SprayCan,
  Wallet,
  X,
  type LucideIcon,
  Wrench,
} from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { ROLE_LABEL, isReadOnly } from "../lib/format";
import { setReadOnlyHint } from "../lib/firebase";
import { SubscriptionBanner } from "../pages/Subscription";
import { useSession } from "../lib/session";
import { Logo } from "./Logo";
import type { Role } from "../lib/format";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles?: Role[];
}

const COMPANY_NAV: NavItem[] = [
  { to: "/", label: "الرئيسية", icon: Gauge, roles: ["admin", "agent", "operations", "owner"] },
  { to: "/insights", label: "لوحة المؤشرات", icon: BarChart3, roles: ["admin", "agent", "operations", "owner"] },
  { to: "/contracts", label: "العقود", icon: FileText, roles: ["admin", "agent"] },
  { to: "/payments", label: "الدفعات والتحصيل", icon: Wallet, roles: ["admin", "agent", "owner"] },
  { to: "/extensions", label: "طلبات المهلة", icon: Hourglass, roles: ["admin", "agent"] },
  { to: "/units", label: "العقارات والوحدات", icon: Building2, roles: ["admin", "agent"] },
  { to: "/owners", label: "الملاك والكشوف", icon: Landmark, roles: ["admin", "agent"] },
  { to: "/care", label: "عقود النظافة والصيانة", icon: Wrench, roles: ["admin", "agent", "operations"] },
  { to: "/tasks", label: "مهام التنظيف", icon: SprayCan, roles: ["admin", "agent", "operations"] },
  { to: "/services", label: "الخدمات والطلبات", icon: Sparkles, roles: ["admin", "agent", "operations"] },
  { to: "/messages", label: "سجل الرسائل", icon: MessagesSquare, roles: ["admin", "agent"] },
  { to: "/data", label: "الاستيراد والتصدير", icon: FileSpreadsheet, roles: ["admin", "agent"] },
  { to: "/subscription", label: "الاشتراك", icon: Crown, roles: ["admin"] },
  { to: "/settings", label: "الإعدادات", icon: Settings, roles: ["admin"] },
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
  const nav = (
    <nav className="flex flex-col gap-0.5">
      {items.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/" || to === "/admin" || to === "/host" || to === "/ops"}
          onClick={() => setOpen(false)}
          className={({ isActive }) =>
            `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              isActive ? "bg-ink-900 text-white shadow-soft" : "text-slate-600 hover:bg-slate-100 hover:text-ink-900"
            }`
          }
        >
          {({ isActive }) => (
            <>
              <Icon className={`h-[18px] w-[18px] ${isActive ? "text-brand-300" : "text-slate-400 group-hover:text-ink-700"}`} strokeWidth={1.8} />
              {label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
  const footer = (
    <div className="rounded-2xl bg-sand-100 p-3 text-sm">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink-900 font-bold text-brand-300">{(who || "؟").trim().charAt(0)}</span>
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink-900">{who}</span>
          <span className="block truncate text-xs text-slate-500">{sub}</span>
        </span>
      </div>
      <button className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg py-1.5 text-xs font-semibold text-slate-500 hover:bg-white hover:text-red-600" onClick={logout}>
        <LogOut className="h-3.5 w-3.5" /> تسجيل الخروج
      </button>
    </div>
  );
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-[264px] shrink-0 flex-col justify-between border-l border-slate-200/70 bg-white px-4 py-6 lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="space-y-8 overflow-y-auto">
          <div className="px-2">
            <Logo size="text-[28px]" />
            {badge && <span className="mt-2 block w-fit rounded-full bg-saudi-50 px-2.5 py-0.5 text-[11px] font-semibold text-saudi-600">{badge}</span>}
          </div>
          {nav}
        </div>
        {footer}
      </aside>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/70 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo size="text-xl" />
        <button className="btn-ghost px-2.5" onClick={() => setOpen(!open)} aria-label="القائمة">{open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
      </header>
      {open && <div className="space-y-4 border-b border-slate-200 bg-white p-4 lg:hidden">{nav}{footer}</div>}
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-10">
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
