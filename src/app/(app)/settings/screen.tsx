"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Bell, Building2, CreditCard, Home, type LucideIcon, ShieldCheck, UserRound, Users } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { EASE } from "@/components/motion";
import { BusinessTab } from "@/components/settings/business-tab";
import { NotificationsTab } from "@/components/settings/notifications-tab";
import { ProfileTab } from "@/components/settings/profile-tab";
import { PropertySettingsTab } from "@/components/settings/property-settings-tab";
import { SecurityTab } from "@/components/settings/security-tab";
import { StaffTab } from "@/components/settings/staff-tab";
import { SubscriptionTab } from "@/components/settings/subscription-tab";
import { PageHeader } from "@/components/ui/display";
import type { Permission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useCan, useT } from "@/store/hooks";

type TabId = "profile" | "business" | "properties" | "staff" | "notifications" | "subscription" | "security";

const TABS: { id: TabId; en: string; ms: string; icon: LucideIcon; permission: Permission | null; view: React.ComponentType }[] = [
  { id: "profile", en: "Profile & language", ms: "Profil & bahasa", icon: UserRound, permission: null, view: ProfileTab },
  { id: "business", en: "Business profile", ms: "Profil perniagaan", icon: Building2, permission: "settings.business", view: BusinessTab },
  { id: "properties", en: "Property settings", ms: "Tetapan hartanah", icon: Home, permission: "properties.manage", view: PropertySettingsTab },
  { id: "staff", en: "Staff & roles", ms: "Pekerja & peranan", icon: Users, permission: "settings.staff", view: StaffTab },
  { id: "notifications", en: "Notifications", ms: "Pemberitahuan", icon: Bell, permission: "settings.business", view: NotificationsTab },
  { id: "subscription", en: "Subscription", ms: "Langganan", icon: CreditCard, permission: "settings.billing", view: SubscriptionTab },
  { id: "security", en: "Security", ms: "Keselamatan", icon: ShieldCheck, permission: null, view: SecurityTab },
];

function useAllowedTabs() {
  // Hooks must run in a fixed order, so every permission is read up front.
  const allowed: Record<string, boolean> = {
    "settings.business": useCan("settings.business"),
    "properties.manage": useCan("properties.manage"),
    "settings.staff": useCan("settings.staff"),
    "settings.billing": useCan("settings.billing"),
  };
  return TABS.filter((tab) => tab.permission === null || allowed[tab.permission]);
}

export function SettingsScreen() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tabs = useAllowedTabs();
  const requested = params.get("tab") as TabId | null;
  const active = tabs.find((x) => x.id === requested) ?? tabs[0];
  const View = active.view;

  const select = (id: TabId) => router.replace(`${pathname}?tab=${id}`, { scroll: false });

  return (
    <div>
      <PageHeader title={t("Settings", "Tetapan")} subtitle={t("Your account, your business and how HomestayPro works for you.", "Akaun anda, perniagaan anda dan cara HomestayPro berfungsi untuk anda.")} />
      <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav aria-label={t("Settings sections", "Bahagian tetapan")} className="scroll-thin -mx-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 lg:sticky lg:top-24 lg:flex-col lg:self-start lg:overflow-visible lg:pb-0">
          {tabs.map((tab) => {
            const on = tab.id === active.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => select(tab.id)}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative flex shrink-0 items-center gap-2.5 rounded-[12px] px-3 py-2.5 text-left text-sm font-medium transition-colors duration-200",
                  on ? "text-royal-700" : "text-ink-2 hover:bg-navy/[0.04]",
                )}
              >
                {on && <motion.span layoutId="settings-tab" className="absolute inset-0 rounded-[12px] bg-royal-50" transition={{ duration: 0.3, ease: EASE }} />}
                <tab.icon className="relative size-[18px] shrink-0" />
                <span className="relative whitespace-nowrap">{t(tab.en, tab.ms)}</span>
              </button>
            );
          })}
        </nav>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={active.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25, ease: EASE }} className="min-w-0 space-y-5">
            <View />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
