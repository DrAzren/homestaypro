import { Info } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

/** A titled settings card. */
export function Section({
  title,
  description,
  action,
  children,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("card", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-soft px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{description}</p>}
        </div>
        {action}
      </div>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </section>
  );
}

/** Plain-language notice — used wherever something is not connected or is demo-only. */
export function Notice({ tone = "info", children, className }: { tone?: "info" | "warning"; children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-[13px] leading-relaxed",
        tone === "warning" ? "border-warning/40 bg-warning-soft text-warning-ink" : "border-royal/15 bg-royal-50/60 text-ink-2",
        className,
      )}
    >
      <Info className={cn("mt-0.5 size-4 shrink-0", tone === "warning" ? "text-warning-ink" : "text-royal")} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
