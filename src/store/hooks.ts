"use client";

import { useCallback, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { scopeToProperty, type Dataset } from "@/lib/calc/finance";
import type { Bi } from "@/lib/constants";
import { presetPeriod, previousPeriod, today } from "@/lib/dates";
import { can, hasFeature, type Feature, type Permission } from "@/lib/permissions";
import type { Lang, Period, PeriodPreset, Role } from "@/lib/types";
import { useApp } from "./app";
import { useUi } from "./ui";

export function useLang(): Lang {
  return useUi((s) => s.lang);
}

export type TFn = {
  /** Inline pair: t("Save", "Simpan") */
  (en: string, ms: string): string;
  /** Label object from constants: t(BOOKING_STATUS.pending) */
  (label: Bi): string;
};

/** Translator for the two supported languages (English, Bahasa Melayu). */
export function useT(): TFn {
  const lang = useLang();
  return useCallback(
    (a: string | Bi, b?: string) => (typeof a === "string" ? (lang === "ms" ? (b ?? a) : a) : a[lang]),
    [lang],
  ) as TFn;
}

/** The role the interface is rendered for — the real role, or a previewed one in the demo. */
export function useRole(): Role {
  const role = useApp((s) => s.role);
  const mode = useApp((s) => s.mode);
  const viewAs = useUi((s) => s.viewAs);
  return mode === "demo" && viewAs ? viewAs : role;
}

export function useCan(permission: Permission): boolean {
  return can(useRole(), permission);
}

export function useFeature(feature: Feature): boolean {
  const plan = useApp((s) => s.business?.plan ?? "free");
  return hasFeature(plan, feature);
}

export interface ActivePeriod {
  preset: PeriodPreset;
  period: Period;
  previous: Period;
}

/** The globally selected reporting period and the comparison window before it. */
export function usePeriod(): ActivePeriod {
  const preset = useUi((s) => s.preset);
  const custom = useUi((s) => s.custom);
  return useMemo(() => {
    const period = preset === "custom" && custom ? custom : presetPeriod(preset === "custom" ? "month" : preset, today());
    return { preset, period, previous: previousPeriod(period, preset) };
  }, [preset, custom]);
}

/** Everything the finance functions need, for the whole business. */
export function useDataset(): Dataset {
  return useApp(
    useShallow((s) => ({
      properties: s.properties,
      bookings: s.bookings,
      payments: s.payments,
      expenses: s.expenses,
      income_entries: s.income_entries,
      blocked_dates: s.blocked_dates,
    })),
  );
}

/** The dataset narrowed to the property chosen in the top bar. */
export function useScopedDataset(): Dataset {
  const data = useDataset();
  const propertyId = useUi((s) => s.propertyId);
  const exists = data.properties.some((p) => p.id === propertyId);
  return useMemo(() => scopeToProperty(data, exists ? propertyId : "all"), [data, propertyId, exists]);
}

/** Selected property id, falling back to "all" if it no longer exists. */
export function usePropertyFilter(): string {
  const propertyId = useUi((s) => s.propertyId);
  const exists = useApp((s) => s.properties.some((p) => p.id === propertyId));
  return exists ? propertyId : "all";
}
