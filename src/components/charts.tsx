"use client";

import { motion } from "framer-motion";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Shared chart styling so every chart reads as one system:
 * thin marks, recessive grid, text in text colours (never the series colour),
 * a legend whenever there are two or more series, and a tooltip on hover.
 */

export const AXIS = {
  tick: { fill: "#6b778c", fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const;

export const GRID = { stroke: "#e9edf4", strokeDasharray: "0", vertical: false } as const;

export const CHART_MARGIN = { top: 8, right: 8, bottom: 0, left: 0 };

interface TooltipEntry {
  name?: string | number;
  value?: number | string | (number | string)[];
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

/** Tooltip body for Recharts: `<Tooltip content={<ChartTooltip format={money} />} />` */
export function ChartTooltip({
  active,
  payload,
  label,
  format = (n) => String(n),
  labelFormat,
  total,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  format?: (value: number, key: string) => string;
  labelFormat?: (label: string) => string;
  /** Show a total row with this label */
  total?: string;
}) {
  if (!active || !payload?.length) return null;
  const sum = payload.reduce((s, p) => s + (typeof p.value === "number" ? p.value : 0), 0);
  return (
    <div className="min-w-36 rounded-[12px] border border-line bg-surface px-3 py-2.5 shadow-[var(--shadow-lift)]">
      {label !== undefined && label !== "" && (
        <p className="mb-1.5 text-xs font-semibold text-ink">{labelFormat ? labelFormat(String(label)) : label}</p>
      )}
      <ul className="space-y-1">
        {payload.map((p, i) => (
          <li key={i} className="flex items-center justify-between gap-5 text-xs">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="size-2 rounded-full" style={{ background: p.color }} />
              {p.name}
            </span>
            <span className="tabular font-semibold text-ink">{format(Number(p.value), String(p.dataKey ?? ""))}</span>
          </li>
        ))}
        {total && payload.length > 1 && (
          <li className="flex items-center justify-between gap-5 border-t border-line-soft pt-1 text-xs">
            <span className="text-muted">{total}</span>
            <span className="tabular font-semibold text-ink">{format(sum, "total")}</span>
          </li>
        )}
      </ul>
    </div>
  );
}

/** Legend row: a coloured key beside a label in text ink. */
export function LegendRow({ items, className }: { items: { label: string; color: string; dashed?: boolean }[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2", className)}>
      {items.map((it) => (
        <li key={it.label} className="flex items-center gap-1.5">
          <span
            className="h-0.5 w-3.5 rounded-full"
            style={it.dashed ? { backgroundImage: `repeating-linear-gradient(90deg, ${it.color} 0 4px, transparent 4px 7px)` } : { background: it.color }}
          />
          {it.label}
        </li>
      ))}
    </ul>
  );
}

/** Tiny trend line for KPI cards; draws itself on entry. */
export function Sparkline({
  values,
  color = "var(--color-royal)",
  width = 88,
  height = 32,
  className,
}: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
  className?: string;
}) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = width / (values.length - 1);
  const pts = values.map((v, i) => [i * step, height - 3 - ((v - min) / span) * (height - 6)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={cn("overflow-visible", className)} aria-hidden>
      <motion.path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 1, ease: [0.4, 0, 0.2, 1], delay: 0.25 }}
      />
      <motion.circle cx={lx} cy={ly} r={3} fill={color} stroke="#fff" strokeWidth={1.5} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.1, duration: 0.25 }} />
    </svg>
  );
}

export interface BarListItem {
  key: string;
  label: React.ReactNode;
  value: number;
  /** Text shown at the right; defaults to the value */
  display?: React.ReactNode;
  color?: string;
  hint?: React.ReactNode;
}

/** Ranked horizontal bars with labels — the right form for comparing a handful of categories. */
export function BarList({ items, className, emptyLabel }: { items: BarListItem[]; className?: string; emptyLabel?: string }) {
  const max = Math.max(...items.map((i) => Math.abs(i.value)), 0);
  if (!items.length || max === 0) return <p className="py-8 text-center text-sm text-muted">{emptyLabel ?? "No data for this period."}</p>;
  return (
    <ul className={cn("space-y-3.5", className)}>
      {items.map((it, i) => (
        <li key={it.key}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="flex min-w-0 items-center gap-2 text-ink-2">
              <span className="size-2 shrink-0 rounded-full" style={{ background: it.color ?? "var(--color-royal)" }} />
              <span className="truncate">{it.label}</span>
            </span>
            <span className="tabular shrink-0 font-semibold text-ink">
              {it.display ?? it.value}
              {it.hint && <span className="ml-1.5 font-normal text-muted">{it.hint}</span>}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-navy/[0.06]">
            <motion.div
              className="h-full rounded-full"
              style={{ background: it.color ?? "var(--color-royal)", width: 0 }}
              initial={{ width: 0 }}
              whileInView={{ width: `${Math.max(1.5, (Math.abs(it.value) / max) * 100)}%` }}
              viewport={{ once: true }}
              transition={{ duration: 0.7, ease: [0.4, 0, 0.2, 1], delay: 0.08 * i }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Fixed-height wrapper Recharts needs, with an accessible label. */
export function ChartFrame({ height = 280, label, children, className }: { height?: number; label: string; children: React.ReactNode; className?: string }) {
  return (
    <div role="img" aria-label={label} className={cn("w-full", className)} style={{ height }}>
      {children}
    </div>
  );
}
