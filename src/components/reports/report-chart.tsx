"use client";

import * as React from "react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from "recharts";
import { AXIS, BarList, CHART_MARGIN, ChartFrame, ChartTooltip, GRID, LegendRow } from "@/components/charts";
import { money, moneyCompact, percent } from "@/lib/format";
import { useT } from "@/store/hooks";
import type { ChartSpec } from "./build";

const INCOME = "var(--color-series-1)";
const EXPENSES = "var(--color-series-2)";
const PROFIT = "#172b4d";

/** Tooltip heading: the long form of an axis label ("Dec" → "December 2026"). */
const full = (data: { label: string; full: string }[]) => {
  const map = new Map(data.map((d) => [d.label, d.full]));
  return (label: string) => map.get(label) ?? label;
};

const NARROW = "(max-width: 639px)";
/** True on phone-width screens, where axis labels need to be shorter. */
function useNarrow(): boolean {
  return React.useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(NARROW);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
}

/** Draws one chart of a report from its plain-data description. */
export function ReportChart({ spec }: { spec: ChartSpec }) {
  const t = useT();
  const narrow = useNarrow();
  const empty = <p className="py-10 text-center text-sm text-muted">{t("Nothing to chart for these filters.", "Tiada data untuk dicartakan bagi tapisan ini.")}</p>;

  if (spec.type === "barlist") {
    return <BarList items={spec.items} emptyLabel={t("Nothing to chart for these filters.", "Tiada data untuk dicartakan bagi tapisan ini.")} />;
  }

  if (spec.type === "bars") {
    if (!spec.data.some((d) => d.value !== 0)) return empty;
    const fmt = spec.unit === "money" ? (n: number) => money(n) : (n: number) => percent(n, 1);
    const hasNegative = spec.data.some((d) => d.value < 0);
    return (
      <ChartFrame height={260} label={spec.title}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={spec.data} margin={CHART_MARGIN} barCategoryGap={spec.data.length > 16 ? "18%" : "30%"}>
            <CartesianGrid {...GRID} />
            <XAxis dataKey="label" {...AXIS} tickMargin={8} interval="preserveStartEnd" minTickGap={10} />
            <YAxis {...AXIS} width={spec.unit === "money" ? 72 : 44} tickFormatter={(v) => (spec.unit === "money" ? moneyCompact(v) : `${v}%`)} domain={spec.unit === "pct" ? [0, 100] : undefined} />
            {hasNegative && <ReferenceLine y={0} stroke="#c9d1e0" />}
            <RTooltip cursor={{ fill: "rgb(23 43 77 / 0.04)" }} content={<ChartTooltip format={fmt} labelFormat={full(spec.data)} />} />
            <Bar dataKey="value" name={spec.name} fill={spec.color} radius={[4, 4, 0, 0]} maxBarSize={36} animationDuration={900} />
          </BarChart>
        </ResponsiveContainer>
      </ChartFrame>
    );
  }

  if (spec.type === "compare") {
    if (!spec.data.some((d) => d.current !== 0 || d.previous !== 0)) return empty;
    return (
      <>
        <LegendRow
          className="mb-2 px-3"
          items={[
            { label: spec.current, color: INCOME },
            { label: spec.previous, color: PROFIT, dashed: true },
          ]}
        />
        <ChartFrame height={270} label={spec.title}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={spec.data} margin={CHART_MARGIN} barCategoryGap="30%">
              <CartesianGrid {...GRID} />
              <XAxis dataKey="label" {...AXIS} tickMargin={8} interval="preserveStartEnd" minTickGap={10} />
              <YAxis {...AXIS} width={72} tickFormatter={(v) => moneyCompact(v)} />
              <RTooltip cursor={{ fill: "rgb(23 43 77 / 0.04)" }} content={<ChartTooltip format={(n) => money(n)} labelFormat={full(spec.data)} />} />
              <Bar dataKey="current" name={spec.current} fill={INCOME} radius={[4, 4, 0, 0]} maxBarSize={30} animationDuration={900} />
              <Line type="monotone" dataKey="previous" name={spec.previous} stroke={PROFIT} strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }} animationDuration={1100} animationBegin={200} />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartFrame>
      </>
    );
  }

  // grouped
  if (!spec.data.some((d) => d.income !== 0 || d.expenses !== 0)) return empty;
  const max = narrow ? 11 : 18;
  const short = (s: string) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
  return (
    <>
      <LegendRow
        className="mb-2 px-3"
        items={[
          { label: t("Income", "Pendapatan"), color: INCOME },
          { label: t("Expenses", "Perbelanjaan"), color: EXPENSES },
          { label: t("Profit", "Untung"), color: PROFIT },
        ]}
      />
      <ChartFrame height={270} label={spec.title}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={spec.data} margin={CHART_MARGIN} barGap={2} barCategoryGap="26%">
            <CartesianGrid {...GRID} />
            <XAxis dataKey="label" {...AXIS} tickMargin={8} tickFormatter={short} interval={0} />
            <YAxis {...AXIS} width={72} tickFormatter={(v) => moneyCompact(v)} />
            <ReferenceLine y={0} stroke="#c9d1e0" />
            <RTooltip cursor={{ fill: "rgb(23 43 77 / 0.04)" }} content={<ChartTooltip format={(n) => money(n)} />} />
            <Bar dataKey="income" name={t("Income", "Pendapatan")} fill={INCOME} radius={[4, 4, 0, 0]} maxBarSize={34} animationDuration={900} />
            <Bar dataKey="expenses" name={t("Expenses", "Perbelanjaan")} fill={EXPENSES} radius={[4, 4, 0, 0]} maxBarSize={34} animationDuration={900} animationBegin={100} />
            <Bar dataKey="profit" name={t("Profit", "Untung")} fill={PROFIT} radius={[4, 4, 0, 0]} maxBarSize={34} animationDuration={900} animationBegin={200} />
          </BarChart>
        </ResponsiveContainer>
      </ChartFrame>
    </>
  );
}
