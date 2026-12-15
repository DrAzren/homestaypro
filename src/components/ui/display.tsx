"use client";

import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import * as React from "react";
import type { Tone } from "@/lib/constants";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

/* ───────────────────────────── Badge ───────────────────────────── */

const TONES: Record<Tone, string> = {
  neutral: "bg-navy/5 text-ink-2",
  royal: "bg-royal-50 text-royal-700",
  success: "bg-success-soft text-success-ink",
  warning: "bg-warning-soft text-warning-ink",
  danger: "bg-danger-soft text-danger-ink",
  slate: "bg-slate-soft text-ink-2",
  navy: "bg-navy/8 text-navy",
};
const DOTS: Record<Tone, string> = {
  neutral: "bg-muted",
  royal: "bg-royal",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  slate: "bg-slate",
  navy: "bg-navy",
};

export function Badge({
  tone = "neutral",
  dot,
  className,
  children,
}: {
  tone?: Tone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
        TONES[tone],
        className,
      )}
    >
      {dot && <span className={cn("size-1.5 rounded-full", DOTS[tone])} />}
      {children}
    </span>
  );
}

/* ───────────────────────────── Card ───────────────────────────── */

export function Card({
  className,
  hover,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { hover?: boolean }) {
  return <div className={cn("card", hover && "card-hover", className)} {...props} />;
}

export function CardHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-3 px-5 pt-5 sm:px-6", className)}>
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold tracking-tight text-ink">{title}</h3>
        {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ─────────────────────────── Page header ─────────────────────────── */

export function PageHeader({
  title,
  subtitle,
  actions,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ───────────────────────────── Skeleton ───────────────────────────── */

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton h-4", className)} />;
}

/* ─────────────────────────── Empty state ─────────────────────────── */

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
      <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-royal-50 text-royal">
        <Icon className="size-6" strokeWidth={1.75} />
      </div>
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ───────────────────────────── Avatar ───────────────────────────── */

const AVATAR_TINTS = [
  "bg-royal-50 text-royal-700",
  "bg-success-soft text-success-ink",
  "bg-warning-soft text-warning-ink",
  "bg-[#f3edff] text-[#5b3fc4]",
  "bg-[#fdecf3] text-[#b83a72]",
  "bg-navy/8 text-navy",
];

export function Avatar({ name, size = 36, className }: { name: string; size?: number; className?: string }) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.36) }}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold",
        AVATAR_TINTS[hash % AVATAR_TINTS.length],
        className,
      )}
    >
      {initials(name) || "?"}
    </span>
  );
}

/* ─────────────────── Segmented control / tabs (animated) ─────────────────── */

export function Segmented<V extends string>({
  value,
  onChange,
  options,
  size = "md",
  className,
  id,
}: {
  value: V;
  onChange: (value: V) => void;
  options: { value: V; label: React.ReactNode; icon?: LucideIcon }[];
  size?: "sm" | "md";
  className?: string;
  /** Unique id so several controls on one page animate independently */
  id: string;
}) {
  return (
    <div
      role="tablist"
      className={cn("inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[12px] bg-navy/[0.06] p-1", className)}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] font-medium transition-colors duration-200",
              size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-[13px]",
              active ? "text-ink" : "text-muted hover:text-ink-2",
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 rounded-[9px] bg-surface shadow-[0_1px_3px_rgb(23_43_77/0.12)]"
                transition={{ type: "tween", duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {o.icon && <o.icon className="size-3.5" />}
              {o.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Underlined tabs for page sections. */
export function Tabs<V extends string>({
  value,
  onChange,
  tabs,
  id,
  className,
}: {
  value: V;
  onChange: (value: V) => void;
  tabs: { value: V; label: React.ReactNode; count?: number }[];
  id: string;
  className?: string;
}) {
  return (
    <div role="tablist" className={cn("scroll-thin flex gap-1 overflow-x-auto border-b border-line", className)}>
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cn(
              "relative shrink-0 whitespace-nowrap px-3 pb-3 pt-2 text-sm font-medium transition-colors duration-200",
              active ? "text-ink" : "text-muted hover:text-ink-2",
            )}
          >
            {t.label}
            {typeof t.count === "number" && (
              <span className={cn("ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] tabular", active ? "bg-royal-50 text-royal-700" : "bg-navy/5 text-muted")}>
                {t.count}
              </span>
            )}
            {active && (
              <motion.span
                layoutId={`tab-${id}`}
                className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-royal"
                transition={{ type: "tween", duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ───────────────────────────── Table ───────────────────────────── */

export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="scroll-thin relative w-full overflow-x-auto">
      <table className={cn("w-full border-collapse text-left text-sm", className)} {...props} />
    </div>
  );
}
export function Th({ className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn(
        "whitespace-nowrap border-b border-line bg-canvas/70 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6",
        className,
      )}
      {...props}
    />
  );
}
export function Td({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn("border-b border-line-soft px-4 py-3 align-middle text-ink first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6", className)}
      {...props}
    />
  );
}
export function Tr({ className, clickable, ...props }: React.HTMLAttributes<HTMLTableRowElement> & { clickable?: boolean }) {
  return (
    <tr
      className={cn("transition-colors duration-150 last:[&>td]:border-b-0", clickable && "cursor-pointer hover:bg-royal-50/50", className)}
      {...props}
    />
  );
}

/* ───────────────────────── Definition rows ───────────────────────── */

export function DataRow({ label, children, className }: { label: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 py-2 text-sm", className)}>
      <span className="shrink-0 text-muted">{label}</span>
      <span className="min-w-0 text-right font-medium text-ink">{children}</span>
    </div>
  );
}

/** "Demo data" marker so sample records are never mistaken for real ones. */
export function DemoTag({ className, children = "Demo data" }: { className?: string; children?: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-dashed border-warning/60 bg-warning-soft px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-warning-ink",
        className,
      )}
    >
      {children}
    </span>
  );
}
