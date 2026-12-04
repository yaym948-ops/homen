import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { ROLE_LABEL } from "../lib/format";
import { useSession } from "../lib/session";
import { Logo } from "./Logo";
import type { Role } from "../lib/format";

const NAV: { to: string; label: string; roles: Role[] }[] = [
  { to: "/", label: "الرئيسية", roles: ["admin", "agent", "operations", "owner"] },
  { to: "/contracts", label: "العقود", roles: ["admin", "agent"] },
  { to: "/payments", label: "الدفعات والتحصيل", roles: ["admin", "agent", "owner"] },
  { to: "/extensions", label: "طلبات المهلة", roles: ["admin", "agent"] },
  { to: "/units", label: "العقارات والوحدات", roles: ["admin", "agent"] },
  { to: "/short-term", label: "الإيجار القصير", roles: ["admin", "agent", "operations"] },
  { to: "/tasks", label: "مهام التنظيف", roles: ["admin", "agent", "operations"] },
  { to: "/services", label: "الخدمات والطلبات", roles: ["admin", "agent", "operations"] },
  { to: "/messages", label: "سجل الرسائل", roles: ["admin", "agent"] },
  { to: "/settings", label: "الإعدادات", roles: ["admin"] },
];

export function Layout() {
  const { profile, company, logout } = useSession();
  const [open, setOpen] = useState(false);
  const items = NAV.filter((n) => profile && n.roles.includes(profile.role));
  const nav = (
    <nav className="flex flex-col gap-1">
      {items.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.to === "/"}
          onClick={() => setOpen(false)}
          className={({ isActive }) => `rounded-xl px-3 py-2 text-sm font-medium ${isActive ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100"}`}
        >
          {n.label}
        </NavLink>
      ))}
    </nav>
  );
  const footer = (
    <div className="border-t border-slate-200 pt-4 text-sm">
      <div className="font-semibold text-slate-700">{profile?.name}</div>
      <div className="text-xs text-slate-400">{profile && ROLE_LABEL[profile.role]} · {company?.displayName}</div>
      <button className="mt-2 text-xs font-semibold text-slate-500 hover:text-red-600" onClick={logout}>تسجيل الخروج</button>
    </div>
  );
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-l border-slate-200 bg-white p-5 lg:flex lg:sticky lg:top-0 lg:h-screen">
        <div className="space-y-6">
          <Logo size="text-3xl" />
          {nav}
        </div>
        {footer}
      </aside>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <Logo />
        <button className="btn-ghost" onClick={() => setOpen(!open)} aria-label="القائمة">☰</button>
      </header>
      {open && <div className="border-b border-slate-200 bg-white p-4 lg:hidden">{nav}<div className="mt-4">{footer}</div></div>}
      <main className="min-w-0 flex-1 p-4 sm:p-8">
        <Outlet />
      </main>
    </div>
  );
}
