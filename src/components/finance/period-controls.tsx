"use client";

import { PRESET_LABEL } from "@/components/shell/topbar";
import { DateRangePicker } from "@/components/ui/date-picker";
import { Segmented } from "@/components/ui/display";
import { fmtRange } from "@/lib/format";
import type { PeriodPreset } from "@/lib/types";
import { cn } from "@/lib/utils";
import { usePeriod, useT } from "@/store/hooks";
import { useUi } from "@/store/ui";

/** Today | This Week | This Month | This Year | Custom — bound to the app-wide reporting period. */
export function PeriodControls({ id, className }: { id: string; className?: string }) {
  const t = useT();
  const { preset, period } = usePeriod();
  const custom = useUi((s) => s.custom);
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Segmented<PeriodPreset>
        id={id}
        value={preset}
        onChange={(p) => {
          if (p !== "custom") useUi.setState({ preset: p });
        }}
        options={(["today", "week", "month", "year"] as PeriodPreset[]).map((p) => ({ value: p, label: t(PRESET_LABEL[p]) }))}
      />
      <DateRangePicker value={preset === "custom" ? custom : null} onChange={(range) => useUi.setState({ preset: "custom", custom: range })}>
        <button
          type="button"
          className={cn(
            "tabular inline-flex h-10 items-center rounded-[12px] border px-3 text-[13px] font-medium transition-colors",
            preset === "custom" ? "border-royal bg-royal-50 text-royal-700" : "border-line bg-surface text-ink-2 hover:bg-canvas",
          )}
        >
          {preset === "custom" ? fmtRange(period.from, period.to) : t("Custom", "Tersuai")}
        </button>
      </DateRangePicker>
    </div>
  );
}

/** "vs last month" style caption for the comparison chip. */
export function useVsLabel(): string {
  const t = useT();
  const { preset } = usePeriod();
  return preset === "today"
    ? t("vs yesterday", "berbanding semalam")
    : preset === "week"
      ? t("vs last week", "berbanding minggu lepas")
      : preset === "month"
        ? t("vs last month", "berbanding bulan lepas")
        : preset === "year"
          ? t("vs last year", "berbanding tahun lepas")
          : t("vs previous period", "berbanding tempoh sebelum");
}

/** Human label for the active period: "This Month" or a DD/MM/YYYY range. */
export function usePeriodLabel(): string {
  const t = useT();
  const { preset, period } = usePeriod();
  return preset === "custom" ? fmtRange(period.from, period.to) : t(PRESET_LABEL[preset]);
}
