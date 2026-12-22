import { Archive, FileSpreadsheet, BarChart3, BedDouble, CreditCard, Crown, Building2, FileText, Gauge, Landmark, MessageCircle, MessagesSquare, Settings, SprayCan, Wallet, Wrench, type LucideIcon } from "lucide-react";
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
}

export const COMPANY_NAV: NavItem[] = [
  { to: "/", label: "الرئيسية", icon: Gauge, roles: ["admin", "agent", "operations", "owner"] },
  { to: "/insights", label: "لوحة المؤشرات", icon: BarChart3, roles: ["admin", "agent", "operations", "owner"] },
  { to: "/contracts", group: "الإيجارات", label: "العقود", icon: FileText, roles: ["admin", "agent"] },
  { to: "/payments", group: "الإيجارات", label: "الدفعات والتحصيل", icon: Wallet, roles: ["admin", "agent", "owner"] },
  { to: "/units", group: "الإيجارات", label: "العقارات والوحدات", icon: Building2, roles: ["admin", "agent"] },
  { to: "/owners", group: "الإيجارات", label: "الملاك والكشوف", icon: Landmark, roles: ["admin", "agent"] },
  { to: "/archive", group: "الإيجارات", label: "الأرشيف", icon: Archive, roles: ["admin", "agent"] },
  { to: "/broker", group: "الوساطة", label: "الوسيط العقاري", icon: ListingSign, roles: ["admin", "agent"] },
  { to: "/care", group: "التشغيل", label: "عقود النظافة والتشغيل", icon: SprayCan, roles: ["admin", "agent"], soon: true },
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

