import { Archive, FileSpreadsheet, Home, BarChart3, BedDouble, CreditCard, Crown, Building2, FileText, Landmark, MessageCircle, MessagesSquare, Settings, SprayCan, Wallet, Wrench, type LucideIcon } from "lucide-react";
import { ListingSign } from "./AppIcons";
import type { Role } from "../lib/format";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles?: Role[];
  /** Section heading shown above the first item of each group. */
  group?: string;
  /** Not built yet: shown in the menu with «قريباً», not clickable, left out of search and the tab bar. */
  soon?: boolean;
  /** Shown in the account card under the menu (settings and the like), not in the list itself. */
  account?: boolean;
}

export const COMPANY_NAV: NavItem[] = [
  { to: "/", label: "الرئيسية", icon: Home, roles: ["admin", "agent", "operations", "owner"] },
  { to: "/insights", label: "المؤشرات", icon: BarChart3, roles: ["admin", "agent", "operations", "owner"] },
  { to: "/payments", label: "الدفعات", icon: Wallet, roles: ["admin", "agent", "owner"] },
  { to: "/contracts", label: "العقود", icon: FileText, roles: ["admin", "agent"] },
  { to: "/units", label: "العقارات", icon: Building2, roles: ["admin", "agent"] },
  { to: "/owners", label: "الملاك", icon: Landmark, roles: ["admin", "agent"] },
  { to: "/broker", label: "الوسيط العقاري", icon: ListingSign, roles: ["admin", "agent"] },
  { to: "/archive", label: "الأرشيف", icon: Archive, roles: ["admin", "agent"] },
  { to: "/care", label: "عقود النظافة والتشغيل", icon: SprayCan, roles: ["admin", "agent"], soon: true },
  // In the account card at the foot of the menu, not in the list.
  { to: "/settings", label: "الإعدادات", icon: Settings, roles: ["admin"], account: true },
  { to: "/subscription", label: "الاشتراك", icon: Crown, roles: ["admin"], account: true },
  { to: "/messages", label: "سجل الرسائل", icon: MessagesSquare, roles: ["admin", "agent"], account: true },
  { to: "/data", label: "الاستيراد والتصدير", icon: FileSpreadsheet, roles: ["admin", "agent"], account: true },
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

