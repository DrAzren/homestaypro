"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronsLeft, Lock } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand";
import { ProgressBar } from "@/components/motion";
import { Tooltip } from "@/components/ui/overlay";
import { can, hasFeature, PLANS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useRole, useT } from "@/store/hooks";
import { useUi } from "@/store/ui";
import { NAV, type NavItem } from "./nav";

function NavLink({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const t = useT();
  const plan = useApp((s) => s.business?.plan ?? "free");
  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
  const locked = item.feature ? !hasFeature(plan, item.feature) : false;
  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-10 items-center gap-3 rounded-[12px] px-3 text-sm font-medium outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-white/60",
        active ? "text-white" : "text-white/65 hover:bg-white/[0.06] hover:text-white",
        collapsed && "justify-center px-0",
      )}
    >
      {active && (
        <motion.span
          layoutId={onNavigate ? "nav-active-mobile" : "nav-active"}
          className="absolute inset-0 rounded-[12px] bg-gradient-to-r from-royal to-[#5578ea] shadow-[0_6px_18px_-6px_rgb(65_105_225/0.8)]"
          transition={{ type: "tween", duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
        />
      )}
      <item.icon
        className={cn("relative z-10 size-[18px] shrink-0 transition-transform duration-300", active ? "scale-110" : "group-hover:scale-110")}
        strokeWidth={active ? 2.2 : 1.9}
      />
      {!collapsed && <span className="relative z-10 truncate">{t(item)}</span>}
      {!collapsed && locked && <Lock className="relative z-10 ml-auto size-3.5 text-white/45" aria-label={t("Not in your plan", "Tiada dalam pelan anda")} />}
      {!collapsed && item.href === "/homa" && !locked && (
        <span className="relative z-10 ml-auto rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white/90">AI</span>
      )}
    </Link>
  );
  return collapsed ? (
    <Tooltip content={t(item)} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}

/** Shared navigation body for the desktop sidebar and the mobile drawer. */
export function SidebarBody({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const t = useT();
  const role = useRole();
  const business = useApp((s) => s.business);
  const propertyCount = useApp((s) => s.properties.length);
  const plan = PLANS[business?.plan ?? "free"];
  const items = NAV.filter((n) => !n.permission || can(role, n.permission));
  const groups: NavItem["group"][] = ["main", "money", "care", "insight", "system"];

  return (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-16 shrink-0 items-center px-5", collapsed && "justify-center px-0")}>
        <Link href="/overview" onClick={onNavigate} aria-label="HomestayPro" className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white/60">
          <Logo light compact={collapsed} />
        </Link>
      </div>

      <nav aria-label={t("Main navigation", "Navigasi utama")} className="scroll-thin flex-1 overflow-y-auto px-3 pb-3">
        {groups.map((g, gi) => {
          const list = items.filter((n) => n.group === g);
          if (!list.length) return null;
          return (
            <div key={g} className={cn(gi > 0 && "mt-3 border-t border-white/[0.07] pt-3")}>
              <div className="flex flex-col gap-0.5">
                {list.map((item) => (
                  <NavLink key={item.href} item={item} collapsed={collapsed} onNavigate={onNavigate} />
                ))}
              </div>
            </div>
          );
        })}
      </nav>

      <AnimatePresence initial={false}>
        {!collapsed && can(role, "settings.billing") && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden px-3"
          >
            <Link
              href="/settings?tab=subscription"
              onClick={onNavigate}
              className="mb-3 block rounded-2xl border border-white/10 bg-white/[0.05] p-3.5 transition-colors hover:bg-white/[0.08]"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">
                  {plan.name} {t("plan", "pelan")}
                </span>
                <span className="tabular text-white/60">
                  {propertyCount}/{plan.maxProperties} {t("properties", "hartanah")}
                </span>
              </div>
              <ProgressBar
                value={(propertyCount / plan.maxProperties) * 100}
                color="#8fa9ff"
                trackClassName="bg-white/10"
                className="mt-2.5 h-1.5"
                label={t("Property usage", "Penggunaan hartanah")}
              />
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Sidebar() {
  const collapsed = useUi((s) => s.sidebarCollapsed);
  const t = useT();
  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 76 : 256 }}
      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
      className="no-print fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden bg-[linear-gradient(180deg,#172b4d_0%,#10203d_100%)] lg:flex"
    >
      <div className="min-h-0 flex-1">
        <SidebarBody collapsed={collapsed} />
      </div>
      <div className={cn("flex shrink-0 border-t border-white/[0.07] p-3", collapsed ? "justify-center" : "justify-end")}>
        <Tooltip content={collapsed ? t("Expand sidebar", "Kembangkan bar sisi") : t("Collapse sidebar", "Kecilkan bar sisi")} side="right">
          <button
            type="button"
            onClick={() => useUi.setState({ sidebarCollapsed: !collapsed })}
            aria-label={collapsed ? t("Expand sidebar", "Kembangkan bar sisi") : t("Collapse sidebar", "Kecilkan bar sisi")}
            aria-expanded={!collapsed}
            className="flex size-9 items-center justify-center rounded-[10px] text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          >
            <motion.span animate={{ rotate: collapsed ? 180 : 0 }} transition={{ duration: 0.3 }}>
              <ChevronsLeft className="size-[18px]" />
            </motion.span>
          </button>
        </Tooltip>
      </div>
    </motion.aside>
  );
}
