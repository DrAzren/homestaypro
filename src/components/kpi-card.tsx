"use client";

import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Sparkline } from "./charts";
import { CountUp, StaggerItem } from "./motion";
import { Tooltip } from "./ui/overlay";

const TINTS = {
  royal: "bg-royal-50 text-royal",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning-ink",
  danger: "bg-danger-soft text-danger",
  navy: "bg-navy/8 text-navy",
  violet: "bg-[#f3edff] text-[#6a4ce2]",
};

/** Change chip. `goodWhenUp=false` flips the colours for costs and debts. */
export function Delta({ value, goodWhenUp = true, className }: { value: number | null; goodWhenUp?: boolean; className?: string }) {
  if (value === null || !Number.isFinite(value)) {
    return <span className={cn("inline-flex items-center gap-0.5 rounded-full bg-navy/5 px-1.5 py-0.5 text-[11px] font-medium text-muted", className)}>—</span>;
  }
  const flat = Math.abs(value) < 0.05;
  const up = value > 0;
  const good = flat ? null : up === goodWhenUp;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "tabular inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
        good === null ? "bg-navy/5 text-muted" : good ? "bg-success-soft text-success-ink" : "bg-danger-soft text-danger-ink",
        className,
      )}
    >
      <Icon className="size-3" strokeWidth={2.5} />
      {Math.abs(value) >= 1000 ? ">999" : Math.abs(value).toFixed(1)}%
    </span>
  );
}

export interface KpiCardProps {
  label: string;
  value: number;
  format: (n: number) => string;
  icon: LucideIcon;
  tint?: keyof typeof TINTS;
  /** % change against the comparison period; undefined hides the chip */
  delta?: number | null;
  goodWhenUp?: boolean;
  /** Text after the chip, e.g. "vs last month" */
  caption?: string;
  /** Explains how the figure is calculated */
  info?: string;
  spark?: number[];
  sparkColor?: string;
  onClick?: () => void;
}

/** Headline metric: icon, animated number, comparison chip and an optional trend line. */
export function KpiCard({ label, value, format, icon: Icon, tint = "royal", delta, goodWhenUp, caption, info, spark, sparkColor, onClick }: KpiCardProps) {
  const body = (
    <div
      className={cn("card card-hover h-full p-4 text-left sm:p-5", onClick && "cursor-pointer")}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => (e.key === "Enter" || e.key === " ") && onClick() : undefined}
    >
      <div className="flex items-start justify-between gap-3">
        <span className={cn("flex size-10 items-center justify-center rounded-[12px]", TINTS[tint])}>
          <Icon className="size-[18px]" strokeWidth={2} />
        </span>
        {spark && spark.length > 1 && <Sparkline values={spark} color={sparkColor} />}
      </div>
      <p className="mt-4 text-[13px] font-medium text-muted">{label}</p>
      <p className="mt-1 text-[21px] font-semibold sm:text-[26px] leading-tight tracking-tight text-ink">
        <CountUp value={value} format={format} />
      </p>
      <div className="mt-2 flex min-h-5 items-center gap-2 text-xs text-muted">
        {delta !== undefined && <Delta value={delta} goodWhenUp={goodWhenUp} />}
        {caption && <span className="truncate">{caption}</span>}
      </div>
    </div>
  );
  return <StaggerItem className="h-full">{info ? <Tooltip content={info}>{body}</Tooltip> : body}</StaggerItem>;
}
