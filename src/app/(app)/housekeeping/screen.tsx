"use client";

import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, CircleDashed, Info, Loader, Plus, SprayCan, type LucideIcon } from "lucide-react";
import * as React from "react";
import { TASK_DRAG_TYPE, TaskCard } from "@/components/housekeeping/task-card";
import { TaskFormDialog } from "@/components/housekeeping/task-form";
import { TaskSheet } from "@/components/housekeeping/task-sheet";
import { UNASSIGNED, completedOn, isOverdue } from "@/components/housekeeping/shared";
import { useTaskActions } from "@/components/housekeeping/use-task-actions";
import { CountUp, EASE, FadeIn, Stagger, StaggerItem } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { DemoTag, EmptyState, PageHeader, Segmented } from "@/components/ui/display";
import { Select } from "@/components/ui/form";
import { TASK_STATUS, TASK_STATUSES } from "@/lib/constants";
import { today } from "@/lib/dates";
import type { HousekeepingTask, ID, TaskStatus } from "@/lib/types";
import { byId, cn } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useCan, usePropertyFilter, useRole, useT } from "@/store/hooks";

type DateFilter = "all" | "today" | "upcoming" | "overdue";

const COLUMN: Record<TaskStatus, { dot: string; ring: string; icon: LucideIcon }> = {
  pending: { dot: "bg-warning", ring: "ring-warning/50 bg-warning-soft/50", icon: CircleDashed },
  in_progress: { dot: "bg-royal", ring: "ring-royal/50 bg-royal-50/70", icon: Loader },
  completed: { dot: "bg-success", ring: "ring-success/50 bg-success-soft/50", icon: CheckCircle2 },
};

const COMPLETED_PAGE = 6;

export function HousekeepingScreen() {
  const t = useT();
  const role = useRole();
  const isDemo = useApp((s) => s.mode === "demo");
  const profile = useApp((s) => s.profile);
  const tasks = useApp((s) => s.housekeeping_tasks);
  const properties = useApp((s) => s.properties);
  const staff = useApp((s) => s.staff);
  const bookings = useApp((s) => s.bookings);
  const guests = useApp((s) => s.guests);
  const propertyFilter = usePropertyFilter();
  const canManage = useCan("housekeeping.manage");
  const canWork = useCan("housekeeping.work");
  const canSeeGuests = useCan("bookings.view");
  const { busyId, move, patch, remove } = useTaskActions();

  const [cleanerFilter, setCleanerFilter] = React.useState<string>("all");
  const [dateFilter, setDateFilter] = React.useState<DateFilter>("all");
  const [column, setColumn] = React.useState<TaskStatus>("pending");
  const [openId, setOpenId] = React.useState<ID | null>(null);
  const [formOpen, setFormOpen] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);
  const [dragOver, setDragOver] = React.useState<TaskStatus | null>(null);
  const [completedLimit, setCompletedLimit] = React.useState(COMPLETED_PAGE);
  const [previewCleaner, setPreviewCleaner] = React.useState<ID | null>(null);

  const now = today();
  const propMap = React.useMemo(() => byId(properties), [properties]);
  const staffMap = React.useMemo(() => byId(staff), [staff]);
  const bookingMap = React.useMemo(() => byId(bookings), [bookings]);
  const guestMap = React.useMemo(() => byId(guests), [guests]);
  const cleaners = React.useMemo(() => staff.filter((s) => s.active && s.role === "cleaner"), [staff]);

  // Who "I" am when working as a cleaner: the linked staff record, or a chosen cleaner in the demo preview.
  const isCleaner = role === "cleaner";
  const me: ID | null = !isCleaner
    ? null
    : isDemo
      ? (previewCleaner && staffMap.has(previewCleaner) ? previewCleaner : (cleaners[0]?.id ?? null))
      : (staff.find((s) => s.user_id && s.user_id === profile?.id)?.id ?? null);

  const canEdit = React.useCallback(
    (task: HousekeepingTask) => canWork && (!isCleaner || !me || task.assignee_id === me),
    [canWork, isCleaner, me],
  );

  /** Everything this viewer may see, for the property chosen in the top bar. */
  const scoped = React.useMemo(
    () =>
      tasks.filter(
        (x) => (propertyFilter === "all" || x.property_id === propertyFilter) && (!isCleaner || !me || x.assignee_id === me),
      ),
    [tasks, propertyFilter, isCleaner, me],
  );

  const visible = React.useMemo(
    () =>
      scoped.filter((x) => {
        if (cleanerFilter === UNASSIGNED ? x.assignee_id !== null : cleanerFilter !== "all" && x.assignee_id !== cleanerFilter) return false;
        if (dateFilter === "today") return x.due_date === now;
        if (dateFilter === "upcoming") return x.due_date > now;
        if (dateFilter === "overdue") return isOverdue(x, now);
        return true;
      }),
    [scoped, cleanerFilter, dateFilter, now],
  );

  const columns = React.useMemo(() => {
    const out: Record<TaskStatus, HousekeepingTask[]> = { pending: [], in_progress: [], completed: [] };
    for (const x of visible) out[x.status].push(x);
    out.pending.sort((a, b) => a.due_date.localeCompare(b.due_date));
    out.in_progress.sort((a, b) => a.due_date.localeCompare(b.due_date));
    out.completed.sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
    return out;
  }, [visible]);

  const stats = [
    { key: "pending", label: t("Pending", "Belum mula"), value: scoped.filter((x) => x.status === "pending").length, icon: CircleDashed, tint: "bg-warning-soft text-warning-ink" },
    { key: "progress", label: t("In progress", "Sedang dibuat"), value: scoped.filter((x) => x.status === "in_progress").length, icon: Loader, tint: "bg-royal-50 text-royal" },
    { key: "done", label: t("Completed today", "Selesai hari ini"), value: scoped.filter((x) => completedOn(x, now)).length, icon: CheckCircle2, tint: "bg-success-soft text-success" },
    { key: "overdue", label: t("Overdue", "Lewat"), value: scoped.filter((x) => isOverdue(x, now)).length, icon: AlertCircle, tint: "bg-danger-soft text-danger" },
  ];

  const filtersActive = cleanerFilter !== "all" || dateFilter !== "all";

  const onDrop = (status: TaskStatus, e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    setDragging(false);
    const id = e.dataTransfer.getData(TASK_DRAG_TYPE) || e.dataTransfer.getData("text/plain");
    const task = tasks.find((x) => x.id === id);
    if (task && canEdit(task)) move(task, status);
  };

  return (
    <div>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {t("Housekeeping", "Pembersihan")}
            {isDemo && <DemoTag>{t("Demo data", "Data demo")}</DemoTag>}
          </span>
        }
        subtitle={
          isCleaner
            ? t("Your cleaning tasks. Tick the checklist as you go and add photos when you finish.", "Tugasan pembersihan anda. Tandakan senarai semak dan tambah gambar apabila siap.")
            : t("Every turnover in one board — assign cleaners and follow progress.", "Semua pembersihan dalam satu papan — agih pembersih dan pantau kemajuan.")
        }
        actions={
          canManage && (
            <Button onClick={() => setFormOpen(true)}>
              <Plus /> {t("New task", "Tugasan baharu")}
            </Button>
          )
        }
      />

      {/* Demo: choose which cleaner the preview represents */}
      {isCleaner && isDemo && cleaners.length > 0 && (
        <FadeIn className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-warning/60 bg-warning-soft/60 px-4 py-3 text-[13px] text-warning-ink">
          <Info className="size-4 shrink-0" />
          <span>{t("Demo preview — showing the tasks assigned to", "Pratonton demo — memaparkan tugasan yang diagih kepada")}</span>
          <Select
            size="sm"
            className="w-56 bg-surface"
            aria-label={t("Cleaner to preview", "Pembersih untuk pratonton")}
            value={me ?? undefined}
            onValueChange={setPreviewCleaner}
            options={cleaners.map((s) => ({ value: s.id, label: s.full_name }))}
          />
        </FadeIn>
      )}
      {isCleaner && !isDemo && !me && (
        <FadeIn className="mb-4 flex items-start gap-2.5 rounded-2xl bg-royal-50 px-4 py-3 text-[13px] text-royal-700">
          <Info className="mt-0.5 size-4 shrink-0" />
          {t(
            "Your login isn't linked to a staff record yet, so every task you are allowed to see is listed. Ask the owner to link your account in Settings → Staff.",
            "Log masuk anda belum dipautkan kepada rekod pekerja, jadi semua tugasan yang anda dibenarkan lihat disenaraikan. Minta pemilik memautkan akaun anda di Tetapan → Pekerja.",
          )}
        </FadeIn>
      )}

      {/* Summary */}
      <Stagger className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stats.map((s) => (
          <StaggerItem key={s.key}>
            <div className="card flex items-center gap-3.5 p-4">
              <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-[12px]", s.tint)}>
                <s.icon className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="text-[22px] font-semibold leading-none tracking-tight text-ink">
                  <CountUp value={s.value} />
                </p>
                <p className="mt-1 text-xs font-medium leading-tight text-muted">{s.label}</p>
              </div>
            </div>
          </StaggerItem>
        ))}
      </Stagger>

      {/* Filters */}
      <FadeIn delay={0.1} className="mt-5 flex flex-wrap items-center gap-2.5">
        <Segmented<DateFilter>
          id="hk-date"
          value={dateFilter}
          onChange={setDateFilter}
          options={[
            { value: "all", label: t("All dates", "Semua tarikh") },
            { value: "today", label: t("Today", "Hari ini") },
            { value: "upcoming", label: t("Upcoming", "Akan datang") },
            { value: "overdue", label: t("Overdue", "Lewat") },
          ]}
        />
        {!isCleaner && (
          <Select
            className="w-52"
            aria-label={t("Filter by cleaner", "Tapis mengikut pembersih")}
            value={cleanerFilter}
            onValueChange={setCleanerFilter}
            options={[
              { value: "all", label: t("All cleaners", "Semua pembersih") },
              { value: UNASSIGNED, label: t("Unassigned", "Belum diagih") },
              ...staff.filter((s) => s.role === "cleaner" || tasks.some((x) => x.assignee_id === s.id)).map((s) => ({ value: s.id, label: s.full_name })),
            ]}
          />
        )}
        {filtersActive && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setCleanerFilter("all");
              setDateFilter("all");
            }}
          >
            {t("Clear filters", "Kosongkan tapisan")}
          </Button>
        )}
      </FadeIn>

      <p className="mt-4 flex items-start gap-2 text-[13px] leading-relaxed text-muted">
        <Info className="mt-0.5 size-4 shrink-0 text-royal" />
        {t(
          "A cleaning task is created automatically whenever a booking is checked out.",
          "Tugasan pembersihan dicipta secara automatik setiap kali tempahan didaftar keluar.",
        )}
        {canWork && <span className="hidden lg:inline">{t("Drag a card to another column to change its status.", "Seret kad ke lajur lain untuk menukar statusnya.")}</span>}
      </p>

      {scoped.length === 0 ? (
        <div className="card mt-4">
          <EmptyState
            icon={SprayCan}
            title={isCleaner ? t("No tasks assigned to you", "Tiada tugasan diagih kepada anda") : t("No cleaning tasks yet", "Belum ada tugasan pembersihan")}
            description={t(
              "Tasks appear here automatically after a guest checks out. You can also add one by hand.",
              "Tugasan akan muncul di sini secara automatik selepas tetamu daftar keluar. Anda juga boleh menambahnya sendiri.",
            )}
            action={
              canManage && (
                <Button onClick={() => setFormOpen(true)}>
                  <Plus /> {t("New task", "Tugasan baharu")}
                </Button>
              )
            }
          />
        </div>
      ) : (
        <>
          {/* Mobile column switch */}
          <div className="mt-4 lg:hidden">
            <Segmented<TaskStatus>
              id="hk-column"
              className="flex w-full [&>button]:flex-1 [&>button]:justify-center"
              value={column}
              onChange={setColumn}
              options={TASK_STATUSES.map((s) => ({
                value: s,
                label: (
                  <>
                    {t(TASK_STATUS[s])}
                    <span className="tabular rounded-full bg-navy/[0.07] px-1.5 text-[11px]">{columns[s].length}</span>
                  </>
                ),
              }))}
            />
          </div>

          {/* Board */}
          <LayoutGroup>
            <div className="mt-4 grid gap-4 lg:grid-cols-3 lg:items-start">
              {TASK_STATUSES.map((status, ci) => {
                const all = columns[status];
                const list = status === "completed" ? all.slice(0, completedLimit) : all;
                const meta = COLUMN[status];
                const isTarget = dragOver === status;
                return (
                  <motion.section
                    key={status}
                    aria-label={t(TASK_STATUS[status])}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, ease: EASE, delay: 0.12 + ci * 0.07 }}
                    onDragOver={(e) => {
                      if (!dragging) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (dragOver !== status) setDragOver(status);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver((d) => (d === status ? null : d));
                    }}
                    onDrop={(e) => onDrop(status, e)}
                    className={cn(
                      "flex-col rounded-[20px] border border-line/70 bg-navy/[0.025] p-3 ring-2 ring-transparent transition-[box-shadow,background-color] duration-200",
                      column === status ? "flex" : "hidden lg:flex",
                      isTarget && meta.ring,
                    )}
                  >
                    <header className="mb-3 flex items-center gap-2 px-1.5 pt-1">
                      <span className={cn("size-2 rounded-full", meta.dot)} />
                      <h2 className="text-sm font-semibold text-ink">{t(TASK_STATUS[status])}</h2>
                      <span className="tabular rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-muted shadow-[0_0_0_1px_var(--color-line)]">{all.length}</span>
                    </header>

                    <div className="flex min-h-24 flex-col gap-2.5">
                      <AnimatePresence mode="popLayout">
                        {list.map((task) => {
                          const booking = task.booking_id ? bookingMap.get(task.booking_id) : undefined;
                          return (
                            <motion.div
                              key={task.id}
                              layout
                              layoutId={`hk-${task.id}`}
                              initial={{ opacity: 0, scale: 0.97 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.97 }}
                              transition={{ duration: 0.3, ease: EASE }}
                            >
                              <TaskCard
                                task={task}
                                property={propMap.get(task.property_id)}
                                assignee={task.assignee_id ? staffMap.get(task.assignee_id) : undefined}
                                booking={booking}
                                guest={booking && canSeeGuests ? guestMap.get(booking.guest_id) : undefined}
                                showGuest={canSeeGuests}
                                canWork={canEdit(task)}
                                busy={busyId === task.id}
                                onOpen={() => setOpenId(task.id)}
                                onMove={(s) => move(task, s)}
                                onDragState={(d) => {
                                  setDragging(d);
                                  if (!d) setDragOver(null);
                                }}
                              />
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>

                      {all.length === 0 && (
                        <div
                          className={cn(
                            "flex flex-1 flex-col items-center justify-center rounded-[14px] border border-dashed border-[#c9d1e0] px-4 py-8 text-center text-[13px] text-muted transition-colors",
                            isTarget && "border-royal text-royal",
                          )}
                        >
                          <meta.icon className="mb-2 size-5 text-faint" />
                          {dragging ? t("Drop here", "Lepaskan di sini") : filtersActive ? t("Nothing matches the filters", "Tiada yang sepadan dengan tapisan") : t("No tasks", "Tiada tugasan")}
                        </div>
                      )}

                      {status === "completed" && all.length > completedLimit && (
                        <Button variant="ghost" size="sm" className="self-center" onClick={() => setCompletedLimit((n) => n + COMPLETED_PAGE * 2)}>
                          {t(`Show ${Math.min(COMPLETED_PAGE * 2, all.length - completedLimit)} more`, `Papar ${Math.min(COMPLETED_PAGE * 2, all.length - completedLimit)} lagi`)}
                        </Button>
                      )}
                    </div>
                  </motion.section>
                );
              })}
            </div>
          </LayoutGroup>
        </>
      )}

      <TaskSheet
        taskId={openId}
        onClose={() => setOpenId(null)}
        canEdit={canEdit}
        busy={!!openId && busyId === openId}
        onMove={move}
        onPatch={patch}
        onDelete={(task) => remove(task, propMap.get(task.property_id)?.name ?? "", () => setOpenId(null))}
      />
      <TaskFormDialog open={formOpen} onOpenChange={setFormOpen} onCreated={(task) => setColumn(task.status)} />
    </div>
  );
}
