"use client";

import { AlertCircle, ArrowRight, Camera, Check, GripVertical, Link2, Play, RotateCcw, StickyNote, UserRound } from "lucide-react";
import { motion } from "framer-motion";
import * as React from "react";
import { EASE } from "@/components/motion";
import { Avatar, Badge } from "@/components/ui/display";
import { Tooltip } from "@/components/ui/overlay";
import { diffDays, today } from "@/lib/dates";
import { fmtDate } from "@/lib/format";
import type { Booking, Guest, HousekeepingTask, Property, Staff, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useT } from "@/store/hooks";
import { checklistProgress, isOverdue } from "./shared";

export const TASK_DRAG_TYPE = "application/x-homestaypro-task";

/** One cleaning task on the board. Draggable on desktop, with explicit buttons everywhere. */
export function TaskCard({
  task,
  property,
  assignee,
  booking,
  guest,
  canWork,
  showGuest,
  busy,
  onOpen,
  onMove,
  onDragState,
}: {
  task: HousekeepingTask;
  property: Property | undefined;
  assignee: Staff | undefined;
  booking: Booking | undefined;
  /** Only passed when the viewer may see guest names */
  guest: Guest | undefined;
  canWork: boolean;
  showGuest: boolean;
  busy: boolean;
  onOpen: () => void;
  onMove: (status: TaskStatus) => void;
  onDragState: (dragging: boolean) => void;
}) {
  const t = useT();
  const now = today();
  const progress = checklistProgress(task);
  const overdue = isOverdue(task, now);
  const photos = task.photos_before.length + task.photos_after.length;
  const delta = diffDays(now, task.due_date);
  const dueLabel =
    delta === 0
      ? t("Today", "Hari ini")
      : delta === 1
        ? t("Tomorrow", "Esok")
        : delta === -1
          ? t("Yesterday", "Semalam")
          : fmtDate(task.due_date);
  const cover = property?.photos[0];
  const barColor = task.status === "completed" ? "var(--color-success)" : "var(--color-royal)";

  return (
    <div
      draggable={canWork}
      onDragStart={(e) => {
        e.dataTransfer.setData(TASK_DRAG_TYPE, task.id);
        e.dataTransfer.setData("text/plain", task.id);
        e.dataTransfer.effectAllowed = "move";
        onDragState(true);
      }}
      onDragEnd={() => onDragState(false)}
      role="button"
      tabIndex={0}
      aria-label={`${property?.name ?? ""} · ${fmtDate(task.due_date)}`}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      className={cn(
        "group relative cursor-pointer rounded-[16px] border border-line bg-surface p-3.5 text-left shadow-[0_1px_2px_rgb(23_43_77/0.04)] outline-none transition-[box-shadow,border-color,transform] duration-200 ease-[var(--ease-smooth)] hover:-translate-y-0.5 hover:border-[#d5dcea] hover:shadow-[var(--shadow-lift)] focus-visible:border-royal focus-visible:ring-4 focus-visible:ring-royal/12",
        canWork && "lg:active:cursor-grabbing",
        busy && "pointer-events-none opacity-60",
      )}
    >
      <div className="flex items-start gap-3">
        <div className="relative size-12 shrink-0 overflow-hidden rounded-[12px] bg-royal-50">
          {cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="size-full object-cover" draggable={false} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink">{property?.name ?? t("Unknown property", "Hartanah tidak diketahui")}</p>
          <p className={cn("mt-0.5 flex items-center gap-1 text-xs", overdue ? "font-medium text-danger-ink" : "text-muted")}>
            {overdue && <AlertCircle className="size-3.5" />}
            <span className="tabular">
              {task.booking_id ? t("Check-out", "Daftar keluar") : t("Due", "Tarikh")} · {dueLabel}
            </span>
            {overdue && <span>· {t("Overdue", "Lewat")}</span>}
          </p>
        </div>
        {canWork && (
          <GripVertical aria-hidden className="mt-0.5 hidden size-4 shrink-0 text-faint opacity-0 transition-opacity group-hover:opacity-100 lg:block" />
        )}
      </div>

      {/* Checklist progress */}
      <div className="mt-3.5">
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-muted">
          <span>{t("Checklist", "Senarai semak")}</span>
          <span className="tabular text-ink-2">
            {progress.done}/{progress.total}
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={Math.round(progress.pct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={t("Checklist progress", "Kemajuan senarai semak")}
          className="h-1.5 w-full overflow-hidden rounded-full bg-navy/[0.07]"
        >
          {/* Fills on first appearance, then glides to the new value as items are ticked. */}
          <motion.div
            className="h-full rounded-full"
            style={{ background: barColor }}
            initial={{ width: "0%" }}
            animate={{ width: `${progress.pct}%` }}
            transition={{ duration: 0.6, ease: EASE }}
          />
        </div>
      </div>

      {/* Linked booking */}
      {booking && (
        <p className="mt-3 flex items-center gap-1.5 truncate text-xs text-muted">
          <Link2 className="size-3.5 shrink-0" />
          <span className="tabular font-medium text-ink-2">{booking.reference}</span>
          {showGuest && guest && <span className="truncate">· {guest.full_name}</span>}
        </p>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line-soft pt-3">
        <div className="flex min-w-0 items-center gap-2">
          {assignee ? (
            <>
              <Avatar name={assignee.full_name} size={24} />
              <span className="truncate text-xs font-medium text-ink-2">{assignee.full_name}</span>
            </>
          ) : (
            <Badge tone="warning" className="gap-1">
              <UserRound className="size-3" />
              {t("Unassigned", "Belum diagih")}
            </Badge>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2 text-muted">
          {task.notes.trim() && (
            <Tooltip content={t("Has notes", "Ada nota")}>
              <span className="inline-flex" aria-label={t("Has notes", "Ada nota")}>
                <StickyNote className="size-3.5" />
              </span>
            </Tooltip>
          )}
          {photos > 0 && (
            <Tooltip content={t(`${photos} photo${photos === 1 ? "" : "s"}`, `${photos} gambar`)}>
              <span className="tabular inline-flex items-center gap-1 text-[11px] font-medium">
                <Camera className="size-3.5" />
                {photos}
              </span>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Explicit move buttons — the keyboard / touch alternative to dragging */}
      {canWork && (
        <div className="mt-3 flex gap-2" onClick={(e) => e.stopPropagation()}>
          {task.status === "pending" && (
            <MoveButton tone="royal" onClick={() => onMove("in_progress")} icon={Play} label={t("Start", "Mula")} />
          )}
          {task.status === "in_progress" && (
            <>
              <MoveButton tone="success" onClick={() => onMove("completed")} icon={Check} label={t("Complete", "Selesai")} />
              <MoveButton tone="ghost" onClick={() => onMove("pending")} icon={RotateCcw} label={t("Not started", "Belum mula")} />
            </>
          )}
          {task.status === "completed" && (
            <MoveButton tone="ghost" onClick={() => onMove("in_progress")} icon={RotateCcw} label={t("Reopen", "Buka semula")} />
          )}
          <span className="ml-auto hidden items-center gap-1 self-center text-[11px] font-medium text-royal opacity-0 transition-opacity group-hover:opacity-100 sm:inline-flex">
            {t("Details", "Butiran")} <ArrowRight className="size-3" />
          </span>
        </div>
      )}
    </div>
  );
}

function MoveButton({
  tone,
  onClick,
  icon: Icon,
  label,
}: {
  tone: "royal" | "success" | "ghost";
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-xs font-semibold transition-[background-color,transform] duration-200 active:scale-[0.97]",
        tone === "royal" && "bg-royal-50 text-royal-700 hover:bg-sky",
        tone === "success" && "bg-success-soft text-success-ink hover:bg-[#d3f0e2]",
        tone === "ghost" && "text-ink-2 hover:bg-navy/5",
      )}
    >
      <Icon className="size-3.5" />
      {label}
    </button>
  );
}
