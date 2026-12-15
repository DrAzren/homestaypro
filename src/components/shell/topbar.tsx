"use client";

import { Building2, CalendarRange, Check, ChevronDown, Eye, Languages, LogOut, Menu, RotateCcw, Search, Settings, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { LogoMark } from "@/components/brand";
import { Avatar, Badge } from "@/components/ui/display";
import { DateRangePicker } from "@/components/ui/date-picker";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlay";
import { ROLE, ROLES } from "@/lib/constants";
import { fmtRange } from "@/lib/format";
import { setDemoBrowser } from "@/lib/supabase/client";
import type { PeriodPreset } from "@/lib/types";
import { cn } from "@/lib/utils";
import { getAdapter, resetDemo, teardownApp, useApp } from "@/store/app";
import { usePeriod, usePropertyFilter, useRole, useT } from "@/store/hooks";
import { ui, useUi } from "@/store/ui";
import { NotificationsButton } from "./notifications";

const pill =
  "inline-flex h-10 shrink-0 items-center gap-2 rounded-[12px] border border-line bg-surface px-3 text-sm font-medium text-ink transition-[border-color,background-color] duration-200 hover:border-[#cfd7e6] hover:bg-canvas";

export const PRESET_LABEL: Record<PeriodPreset, { en: string; ms: string }> = {
  today: { en: "Today", ms: "Hari Ini" },
  week: { en: "This Week", ms: "Minggu Ini" },
  month: { en: "This Month", ms: "Bulan Ini" },
  year: { en: "This Year", ms: "Tahun Ini" },
  custom: { en: "Custom", ms: "Tersuai" },
};

export function PropertySelector({ className }: { className?: string }) {
  const t = useT();
  const properties = useApp((s) => s.properties);
  const selected = usePropertyFilter();
  const current = properties.find((p) => p.id === selected);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(pill, "max-w-[220px]", className)} aria-label={t("Filter by property", "Tapis mengikut hartanah")}>
        <Building2 className="size-4 shrink-0 text-muted" />
        <span className="truncate">{current?.name ?? t("All properties", "Semua hartanah")}</span>
        <ChevronDown className="size-4 shrink-0 text-muted" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>{t("Show data for", "Papar data untuk")}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => useUi.setState({ propertyId: "all" })}>
          <span className="flex-1">{t("All properties", "Semua hartanah")}</span>
          {selected === "all" && <Check className="!text-royal" />}
        </DropdownMenuItem>
        {properties.map((p) => (
          <DropdownMenuItem key={p.id} onSelect={() => useUi.setState({ propertyId: p.id })}>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{p.name}</span>
              <span className="block truncate text-xs text-muted">
                {p.city}, {p.state}
              </span>
            </span>
            {selected === p.id && <Check className="!text-royal" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function PeriodSelector({ className }: { className?: string }) {
  const t = useT();
  const { preset, period } = usePeriod();
  const custom = useUi((s) => s.custom);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(pill, className)} aria-label={t("Reporting period", "Tempoh laporan")}>
        <CalendarRange className="size-4 shrink-0 text-muted" />
        <span className="tabular whitespace-nowrap">{preset === "custom" ? fmtRange(period.from, period.to) : t(PRESET_LABEL[preset])}</span>
        <ChevronDown className="size-4 shrink-0 text-muted" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>{t("Reporting period", "Tempoh laporan")}</DropdownMenuLabel>
        {(["today", "week", "month", "year"] as PeriodPreset[]).map((p) => (
          <DropdownMenuItem key={p} onSelect={() => useUi.setState({ preset: p })}>
            <span className="flex-1">{t(PRESET_LABEL[p])}</span>
            {preset === p && <Check className="!text-royal" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <div className="px-1 pb-1">
          <DateRangePicker value={preset === "custom" ? custom : null} onChange={(range) => useUi.setState({ preset: "custom", custom: range })}>
            <button type="button" className="flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-sm text-ink transition-colors hover:bg-royal-50">
              <CalendarRange className="size-4 text-muted" />
              <span className="flex-1">{t("Custom range…", "Julat tersuai…")}</span>
              {preset === "custom" && <Check className="size-4 text-royal" />}
            </button>
          </DateRangePicker>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function LanguageSwitch() {
  const lang = useUi((s) => s.lang);
  const t = useT();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("Change language", "Tukar bahasa")}
        className="flex h-10 items-center gap-1.5 rounded-[12px] px-2.5 text-sm font-medium text-ink-2 transition-colors hover:bg-navy/5 hover:text-ink"
      >
        <Languages className="size-[18px]" />
        <span className="uppercase">{lang === "ms" ? "BM" : "EN"}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-48">
        {(
          [
            ["en", "English"],
            ["ms", "Bahasa Melayu"],
          ] as const
        ).map(([code, label]) => (
          <DropdownMenuItem key={code} onSelect={() => useUi.setState({ lang: code })}>
            <span className="flex-1">{label}</span>
            {lang === code && <Check className="!text-royal" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** End the session (or leave the demo) and return to the sign-in screen. */
export async function leaveApp() {
  try {
    await getAdapter().signOut();
  } catch {
    /* already signed out */
  }
  setDemoBrowser(false);
  useUi.setState({ viewAs: null, propertyId: "all" });
  teardownApp();
  // A full reload on purpose: it drops every in-memory record of the account.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/login");
}

function ProfileMenu() {
  const t = useT();
  const router = useRouter();
  const profile = useApp((s) => s.profile);
  const mode = useApp((s) => s.mode);
  const realRole = useApp((s) => s.role);
  const role = useRole();
  const name = profile?.full_name || profile?.email || "—";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("Account menu", "Menu akaun")}
        className="flex items-center gap-2.5 rounded-[14px] p-1 pr-2 outline-none transition-colors hover:bg-navy/5 focus-visible:ring-2 focus-visible:ring-royal"
      >
        <Avatar name={name} size={34} />
        <span className="hidden min-w-0 text-left xl:block">
          <span className="block max-w-32 truncate text-[13px] font-semibold leading-tight text-ink">{name}</span>
          <span className="block text-[11px] leading-tight text-muted">{t(ROLE[role])}</span>
        </span>
        <ChevronDown className="hidden size-4 text-muted xl:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64">
        <div className="flex items-center gap-3 px-2.5 py-2">
          <Avatar name={name} size={38} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">{name}</p>
            <p className="truncate text-xs text-muted">{profile?.email}</p>
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push("/settings?tab=profile")}>
          <UserRound /> {t("My profile", "Profil saya")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push("/settings")}>
          <Settings /> {t("Settings", "Tetapan")}
        </DropdownMenuItem>
        {mode === "demo" && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="flex items-center gap-1.5">
              <Eye className="size-3.5" /> {t("Preview as role (demo)", "Pratonton sebagai peranan (demo)")}
            </DropdownMenuLabel>
            {ROLES.map((r) => (
              <DropdownMenuItem
                key={r}
                onSelect={() => {
                  useUi.setState({ viewAs: r === realRole ? null : r });
                  if (r === "cleaner") router.push("/housekeeping");
                }}
              >
                <span className="flex-1">{t(ROLE[r])}</span>
                {role === r && <Check className="!text-royal" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() =>
                ui.confirm({
                  title: t("Reset the demo data?", "Set semula data demo?"),
                  description: t(
                    "Everything you changed in the demo will be replaced with fresh sample data.",
                    "Semua perubahan anda dalam demo akan diganti dengan data contoh yang baharu.",
                  ),
                  confirmLabel: t("Reset demo", "Set semula demo"),
                  onConfirm: async () => {
                    await resetDemo();
                    toast.success(t("Demo data reset", "Data demo telah diset semula"));
                  },
                })
              }
            >
              <RotateCcw /> {t("Reset demo data", "Set semula data demo")}
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem tone="danger" onSelect={() => void leaveApp()}>
          <LogOut /> {mode === "demo" ? t("Exit demo", "Keluar demo") : t("Sign out", "Log keluar")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Topbar() {
  const t = useT();
  const role = useRole();
  const isCleaner = role === "cleaner";
  return (
    <header className="no-print glass sticky top-0 z-30 border-b border-line/80">
      <div className="flex h-16 items-center gap-2 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          aria-label={t("Open menu", "Buka menu")}
          onClick={() => useUi.setState({ mobileNavOpen: true })}
          className="-ml-1.5 flex size-10 items-center justify-center rounded-[12px] text-ink-2 transition-colors hover:bg-navy/5 lg:hidden"
        >
          <Menu className="size-5" />
        </button>
        <Link href={isCleaner ? "/housekeeping" : "/overview"} className="mr-1 lg:hidden" aria-label="HomestayPro">
          <LogoMark size={30} />
        </Link>

        {!isCleaner && (
          <button
            type="button"
            onClick={() => useUi.setState({ searchOpen: true })}
            className="group hidden h-10 w-full max-w-sm items-center gap-2.5 rounded-[12px] border border-line bg-surface/80 px-3 text-left text-sm text-faint transition-[border-color,box-shadow] duration-200 hover:border-[#cfd7e6] hover:shadow-[var(--shadow-card)] md:flex lg:hidden xl:flex"
          >
            <Search className="size-4 text-muted" />
            <span className="flex-1 truncate">{t("Search bookings, guests, properties…", "Cari tempahan, tetamu, hartanah…")}</span>
            <kbd className="rounded-md border border-line bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-muted">⌘K</kbd>
          </button>
        )}

        <div className="ml-auto flex items-center gap-1.5">
          {!isCleaner && (
            <button
              type="button"
              aria-label={t("Search", "Cari")}
              onClick={() => useUi.setState({ searchOpen: true })}
              className="flex size-10 items-center justify-center rounded-[12px] text-ink-2 transition-colors hover:bg-navy/5 md:hidden lg:flex xl:hidden"
            >
              <Search className="size-[18px]" />
            </button>
          )}
          <div className="hidden items-center gap-2 lg:flex">
            <PropertySelector />
            {!isCleaner && <PeriodSelector />}
          </div>
          <NotificationsButton />
          <LanguageSwitch />
          <ProfileMenu />
        </div>
      </div>
      {/* Phones and tablets: filters sit on their own scrollable row */}
      <div className="scroll-thin flex items-center gap-2 overflow-x-auto px-4 pb-3 sm:px-6 lg:hidden">
        <PropertySelector />
        {!isCleaner && <PeriodSelector />}
      </div>
    </header>
  );
}

export function RoleBadge() {
  const t = useT();
  const role = useRole();
  return <Badge tone="royal">{t(ROLE[role])}</Badge>;
}
