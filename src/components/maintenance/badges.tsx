"use client";

import { ArrowDown, ArrowUp, CheckCircle2, CircleDot, Equal, Flame, Hammer, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/display";
import { ISSUE_PRIORITY, ISSUE_STATUS } from "@/lib/constants";
import type { IssuePriority, IssueStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useT } from "@/store/hooks";

/** Each priority has its own icon as well as a colour, so it never relies on colour alone. */
export const PRIORITY_ICON: Record<IssuePriority, LucideIcon> = {
  low: ArrowDown,
  medium: Equal,
  high: ArrowUp,
  urgent: Flame,
};

export const PRIORITY_RANK: Record<IssuePriority, number> = { urgent: 3, high: 2, medium: 1, low: 0 };

const PRIORITY_TILE: Record<IssuePriority, string> = {
  low: "bg-slate-soft text-ink-2",
  medium: "bg-royal-50 text-royal-700",
  high: "bg-warning-soft text-warning-ink",
  urgent: "bg-danger-soft text-danger-ink",
};

export const STATUS_ICON: Record<IssueStatus, LucideIcon> = {
  open: CircleDot,
  in_progress: Hammer,
  resolved: CheckCircle2,
};

export function PriorityBadge({ priority, className }: { priority: IssuePriority; className?: string }) {
  const t = useT();
  const Icon = PRIORITY_ICON[priority];
  return (
    <Badge tone={ISSUE_PRIORITY[priority].tone} className={cn("gap-1", className)}>
      <Icon className="size-3" strokeWidth={2.5} aria-hidden />
      {t(ISSUE_PRIORITY[priority])}
    </Badge>
  );
}

/** Square icon tile used at the start of an issue row. */
export function PriorityTile({ priority, size = 40 }: { priority: IssuePriority; size?: number }) {
  const t = useT();
  const Icon = PRIORITY_ICON[priority];
  return (
    <span
      role="img"
      aria-label={`${t("Priority", "Keutamaan")}: ${t(ISSUE_PRIORITY[priority])}`}
      style={{ width: size, height: size }}
      className={cn("flex shrink-0 items-center justify-center rounded-[12px]", PRIORITY_TILE[priority])}
    >
      <Icon className="size-[18px]" strokeWidth={2.25} />
    </span>
  );
}

export function IssueStatusBadge({ status, className }: { status: IssueStatus; className?: string }) {
  const t = useT();
  const Icon = STATUS_ICON[status];
  return (
    <Badge tone={ISSUE_STATUS[status].tone} className={cn("gap-1", className)}>
      <Icon className="size-3" strokeWidth={2.5} aria-hidden />
      {t(ISSUE_STATUS[status])}
    </Badge>
  );
}
