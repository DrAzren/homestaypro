import {
  BarChart3,
  BedDouble,
  Building2,
  CalendarDays,
  CreditCard,
  LayoutDashboard,
  Receipt,
  Settings,
  Sparkles,
  SprayCan,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { Bi } from "@/lib/constants";
import type { Feature, Permission } from "@/lib/permissions";

export interface NavItem extends Bi {
  href: string;
  icon: LucideIcon;
  /** Permission needed to see the page */
  permission: Permission | null;
  /** Plan feature needed to use the page */
  feature?: Feature;
  group: "main" | "money" | "care" | "insight" | "system";
}

export const NAV: NavItem[] = [
  { href: "/overview", en: "Overview", ms: "Ringkasan", icon: LayoutDashboard, permission: "overview.view", group: "main" },
  { href: "/properties", en: "Properties", ms: "Hartanah", icon: Building2, permission: "properties.view", group: "main" },
  { href: "/bookings", en: "Bookings", ms: "Tempahan", icon: BedDouble, permission: "bookings.view", group: "main" },
  { href: "/calendar", en: "Calendar", ms: "Kalendar", icon: CalendarDays, permission: "bookings.view", group: "main" },
  { href: "/guests", en: "Guests", ms: "Tetamu", icon: Users, permission: "guests.view", group: "main" },
  { href: "/payments", en: "Payments", ms: "Bayaran", icon: CreditCard, permission: "payments.view", group: "money" },
  { href: "/expenses", en: "Expenses", ms: "Perbelanjaan", icon: Receipt, permission: "finance.view", group: "money" },
  { href: "/housekeeping", en: "Housekeeping", ms: "Pembersihan", icon: SprayCan, permission: "housekeeping.view", feature: "housekeeping", group: "care" },
  { href: "/maintenance", en: "Maintenance", ms: "Penyelenggaraan", icon: Wrench, permission: "maintenance.view", feature: "maintenance", group: "care" },
  { href: "/reports", en: "Reports & Analytics", ms: "Laporan & Analitik", icon: BarChart3, permission: "reports.view", group: "insight" },
  { href: "/homa", en: "Homa AI", ms: "Homa AI", icon: Sparkles, permission: "homa.use", feature: "homa", group: "insight" },
  { href: "/settings", en: "Settings", ms: "Tetapan", icon: Settings, permission: null, group: "system" },
];

export function navFor(pathname: string): NavItem | undefined {
  return NAV.find((n) => pathname === n.href || pathname.startsWith(`${n.href}/`));
}
