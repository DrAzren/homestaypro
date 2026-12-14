"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, Check, ExternalLink, Link2, Play, Plus, RotateCcw, Trash2, X } from "lucide-react";
import * as React from "react";
import { useLast } from "@/components/housekeeping/use-last";
import { EASE, SuccessCheck } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Avatar, Badge } from "@/components/ui/display";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Sheet } from "@/components/ui/overlay";
import { PhotoUploader } from "@/components/ui/photo-uploader";
import { TASK_STATUS } from "@/lib/constants";
import { fmtDate, fmtDateTime } from "@/lib/format";
import type { HousekeepingTask, ID, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useCan, useT } from "@/store/hooks";
import { ui } from "@/store/ui";
import { UNASSIGNED, checklistProgress, isOverdue, newChecklistItem } from "./shared";

/** Full detail of one cleaning task: who, when, checklist, notes and photographs. */
export function TaskSheet({
  taskId,
  onClose,
  canEdit,
  busy,
  onMove,
  onPatch,
  onDelete,
}: {
  taskId: ID | null;
  onClose: () => void;
  /** Viewer may update this particular task (status, checklist, notes, photos) */
  canEdit: (task: HousekeepingTask) => boolean;
  busy: boolean;
  onMove: (task: HousekeepingTask, status: TaskStatus) => void;
  onPatch: (id: ID, changes: Partial<HousekeepingTask>, message?: string) => Promise<boolean>;
  onDelete: (task: HousekeepingTask) => void;
}) {
  const t = useT();
  const live = useApp((s) => (taskId ? s.housekeeping_tasks.find((x) => x.id === taskId) : undefined));
  const properties = useApp((s) => s.properties);
  const staff = useApp((s) => s.staff);
  const bookings = useApp((s) => s.bookings);
  const guests = useApp((s) => s.guests);
  const canManage = useCan("housekeeping.manage");
  const canSeeBookings = useCan("bookings.view");

  // Keep the record on screen while the overlay animates out.
  const task = useLast(live);

  const [notes, setNotes] = React.useState("");
  const [newItem, setNewItem] = React.useState("");
  const [savingNotes, setSavingNotes] = React.useState(false);
  const loadedFor = React.useRef<ID | null>(null);
  React.useEffect(() => {
    if (live && loadedFor.current !== live.id) {
      loadedFor.current = live.id;
      setNotes(live.notes);
      setNewItem("");
    }
    if (!taskId) loadedFor.current = null;
  }, [live, taskId]);

  if (!task) return null;

  const property = properties.find((p) => p.id === task.property_id);
  const assignee = staff.find((s) => s.id === task.assignee_id);
  const booking = task.booking_id ? bookings.find((b) => b.id === task.booking_id) : undefined;
  const guest = booking ? guests.find((g) => g.id === booking.guest_id) : undefined;
  const editable = canEdit(task);
  const done = task.status === "completed";
  const progress = checklistProgress(task);
  const overdue = isOverdue(task);
  const cleaners = staff.filter((s) => s.active && (s.role === "cleaner" || s.id === task.assignee_id));
  const others = staff.filter((s) => s.active && s.role !== "cleaner" && s.id !== task.assignee_id);
  const notesDirty = notes !== task.notes;

  const toggle = (id: string, checked: boolean) =>
    void onPatch(task.id, { checklist: task.checklist.map((c) => (c.id === id ? { ...c, done: checked } : c)) });

  const addItem = async () => {
    const label = newItem.trim();
    if (!label) return;
    if (await onPatch(task.id, { checklist: [...task.checklist, newChecklistItem(label)] })) setNewItem("");
  };

  const saveNotes = async () => {
    setSavingNotes(true);
    await onPatch(task.id, { notes: notes.trim() }, t("Notes saved", "Nota disimpan"));
    setNotes((n) => n.trim());
    setSavingNotes(false);
  };

  return (
    <Sheet
      open={!!taskId && !!live}
      onOpenChange={(o) => !o && onClose()}
      title={property?.name ?? t("Cleaning task", "Tugasan pembersihan")}
      description={
        <span className="tabular">
          {task.booking_id ? t("Check-out", "Daftar keluar") : t("Due", "Tarikh")} {fmtDate(task.due_date)}
        </span>
      }
      headerExtra={
        <Badge tone={TASK_STATUS[task.status].tone} dot>
          {t(TASK_STATUS[task.status])}
        </Badge>
      }
      footer={
        <>
          {canManage && (
            <Button variant="danger-soft" onClick={() => onDelete(task)} disabled={busy}>
              <Trash2 /> {t("Delete", "Padam")}
            </Button>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {editable && task.status === "in_progress" && (
              <Button variant="ghost" onClick={() => onMove(task, "pending")} disabled={busy}>
                <RotateCcw /> {t("Not started", "Belum mula")}
              </Button>
            )}
            {editable && task.status === "pending" && (
              <Button onClick={() => onMove(task, "in_progress")} loading={busy}>
                <Play /> {t("Start cleaning", "Mula membersih")}
              </Button>
            )}
            {editable && task.status === "in_progress" && (
              <Button onClick={() => onMove(task, "completed")} loading={busy}>
                <Check /> {t("Mark completed", "Tanda selesai")}
              </Button>
            )}
            {editable && done && (
              <Button variant="secondary" onClick={() => onMove(task, "in_progress")} loading={busy}>
                <RotateCcw /> {t("Reopen", "Buka semula")}
              </Button>
            )}
            {!editable && (
              <span className="text-xs text-muted">{t("You can view this task but not change it.", "Anda boleh melihat tugasan ini tetapi tidak boleh mengubahnya.")}</span>
            )}
          </div>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-6">
        {/* Completed banner */}
        <AnimatePresence initial={false}>
          {done && (
            <motion.div
              key="done"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3, ease: EASE }}
              className="overflow-hidden"
            >
              <div className="flex items-center gap-3 rounded-2xl bg-success-soft px-4 py-3">
                <SuccessCheck size={40} />
                <div>
                  <p className="text-sm font-semibold text-success-ink">{t("Cleaning completed", "Pembersihan selesai")}</p>
                  <p className="tabular text-xs text-success-ink/80">
                    {t("Completed at", "Siap pada")} {fmtDateTime(task.completed_at)}
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Property */}
        <div className="flex items-center gap-3.5">
          <div className="size-16 shrink-0 overflow-hidden rounded-2xl bg-royal-50">
            {property?.photos[0] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={property.photos[0]} alt="" className="size-full object-cover" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold text-ink">{property?.name ?? "—"}</p>
            <p className="truncate text-[13px] text-muted">{property ? `${property.city}, ${property.state}` : ""}</p>
            {overdue && (
              <Badge tone="danger" className="mt-1.5">
                {t("Overdue", "Lewat")}
              </Badge>
            )}
          </div>
        </div>

        {/* Who and when */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={task.booking_id ? t("Check-out date", "Tarikh daftar keluar") : t("Due date", "Tarikh tugasan")}>
            {canManage ? (
              <DatePicker
                value={task.due_date}
                onChange={(d) => d !== task.due_date && void onPatch(task.id, { due_date: d }, t("Date updated", "Tarikh dikemas kini"))}
              />
            ) : (
              <p className="tabular flex h-10 items-center gap-2 rounded-[12px] bg-canvas px-3 text-sm text-ink">
                <CalendarDays className="size-4 text-muted" />
                {fmtDate(task.due_date)}
              </p>
            )}
          </Field>
          <Field label={t("Assigned cleaner", "Pembersih ditugaskan")} htmlFor="task-assignee">
            {canManage ? (
              <Select
                id="task-assignee"
                value={task.assignee_id ?? UNASSIGNED}
                onValueChange={(v) => {
                  const assignee_id = v === UNASSIGNED ? null : v;
                  if (assignee_id === task.assignee_id) return;
                  const name = staff.find((s) => s.id === assignee_id)?.full_name;
                  void onPatch(task.id, { assignee_id }, name ? t(`Assigned to ${name}`, `Diagih kepada ${name}`) : t("Task unassigned", "Tugasan tidak diagih"));
                }}
                options={[
                  { value: UNASSIGNED, label: t("Unassigned", "Belum diagih") },
                  ...cleaners.map((s) => ({ value: s.id, label: s.full_name })),
                  ...others.map((s) => ({ value: s.id, label: s.full_name })),
                ]}
              />
            ) : (
              <p className="flex h-10 items-center gap-2 rounded-[12px] bg-canvas px-3 text-sm text-ink">
                {assignee ? (
                  <>
                    <Avatar name={assignee.full_name} size={22} />
                    <span className="truncate">{assignee.full_name}</span>
                  </>
                ) : (
                  <span className="text-muted">{t("Unassigned", "Belum diagih")}</span>
                )}
              </p>
            )}
          </Field>
        </div>

        {/* Linked booking */}
        {booking && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-canvas/60 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-royal-50 text-royal">
                <Link2 className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="tabular text-sm font-semibold text-ink">{booking.reference}</p>
                <p className="truncate text-xs text-muted">
                  {canSeeBookings && guest ? `${guest.full_name} · ` : ""}
                  {t("Created automatically at check-out", "Dicipta automatik semasa daftar keluar")}
                </p>
              </div>
            </div>
            {canSeeBookings && (
              <Button variant="soft" size="sm" onClick={() => ui.openBooking(booking.id)}>
                {t("Booking", "Tempahan")} <ExternalLink />
              </Button>
            )}
          </div>
        )}

        {/* Checklist */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[13px] font-semibold uppercase tracking-wider text-muted">{t("Task checklist", "Senarai semak tugasan")}</h3>
            <span className="tabular text-xs font-medium text-ink-2">
              {progress.done}/{progress.total}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-navy/[0.07]">
            <motion.div
              className={cn("h-full rounded-full", done ? "bg-success" : "bg-royal")}
              initial={false}
              animate={{ width: `${progress.pct}%` }}
              transition={{ duration: 0.4, ease: EASE }}
            />
          </div>
          <ul className="mt-3 grid gap-1">
            <AnimatePresence initial={false}>
              {task.checklist.map((item) => (
                <motion.li
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.22, ease: EASE }}
                  className="group flex items-center gap-3 rounded-[12px] px-2 py-2 transition-colors hover:bg-canvas"
                >
                  <Checkbox
                    id={`chk-${item.id}`}
                    checked={item.done}
                    disabled={!editable || done}
                    onCheckedChange={(v) => toggle(item.id, v === true)}
                    className="disabled:opacity-60"
                  />
                  <label
                    htmlFor={`chk-${item.id}`}
                    className={cn("min-w-0 flex-1 cursor-pointer text-sm leading-snug transition-colors", item.done ? "text-muted line-through decoration-faint" : "text-ink")}
                  >
                    {item.label}
                  </label>
                  {canManage && !done && (
                    <button
                      type="button"
                      aria-label={t(`Remove "${item.label}"`, `Buang "${item.label}"`)}
                      onClick={() => void onPatch(task.id, { checklist: task.checklist.filter((c) => c.id !== item.id) })}
                      className="flex size-7 shrink-0 items-center justify-center rounded-[8px] text-faint transition-colors hover:bg-danger-soft hover:text-danger-ink sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {task.checklist.length === 0 && <p className="mt-2 text-sm text-muted">{t("No checklist items yet.", "Belum ada item senarai semak.")}</p>}
          {canManage && !done && (
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void addItem();
              }}
            >
              <Input
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
                placeholder={t("Add a checklist item…", "Tambah item senarai semak…")}
                aria-label={t("New checklist item", "Item senarai semak baharu")}
                maxLength={120}
              />
              <Button type="submit" variant="secondary" disabled={!newItem.trim()}>
                <Plus /> {t("Add", "Tambah")}
              </Button>
            </form>
          )}
          {done && editable && (
            <p className="mt-2 text-xs text-muted">{t("Reopen the task to change the checklist.", "Buka semula tugasan untuk mengubah senarai semak.")}</p>
          )}
        </section>

        {/* Notes */}
        <section>
          <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wider text-muted">{t("Notes", "Nota")}</h3>
          {editable ? (
            <>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("Anything the owner should know — damage, missing items, low supplies…", "Apa-apa yang pemilik perlu tahu — kerosakan, barang hilang, bekalan kurang…")}
                aria-label={t("Notes", "Nota")}
                maxLength={1000}
              />
              <AnimatePresence initial={false}>
                {notesDirty && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: EASE }}
                    className="overflow-hidden"
                  >
                    <div className="flex justify-end gap-2 pt-2">
                      <Button variant="ghost" size="sm" onClick={() => setNotes(task.notes)}>
                        {t("Discard", "Buang")}
                      </Button>
                      <Button size="sm" loading={savingNotes} onClick={saveNotes}>
                        {t("Save notes", "Simpan nota")}
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          ) : (
            <p className="whitespace-pre-wrap rounded-[12px] bg-canvas px-3 py-2.5 text-sm text-ink">{task.notes || t("No notes.", "Tiada nota.")}</p>
          )}
        </section>

        {/* Photographs */}
        <section className="grid gap-5">
          <div>
            <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wider text-muted">{t("Before photographs", "Gambar sebelum")}</h3>
            <PhotoUploader
              folder="housekeeping"
              value={task.photos_before}
              disabled={!editable}
              onChange={(photos) => void onPatch(task.id, { photos_before: photos }, photos.length > task.photos_before.length ? t("Photo added", "Gambar ditambah") : t("Photo removed", "Gambar dibuang"))}
            />
            {!editable && task.photos_before.length === 0 && <p className="text-sm text-muted">{t("No photos.", "Tiada gambar.")}</p>}
          </div>
          <div>
            <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wider text-muted">{t("After photographs", "Gambar selepas")}</h3>
            <PhotoUploader
              folder="housekeeping"
              value={task.photos_after}
              disabled={!editable}
              onChange={(photos) => void onPatch(task.id, { photos_after: photos }, photos.length > task.photos_after.length ? t("Photo added", "Gambar ditambah") : t("Photo removed", "Gambar dibuang"))}
            />
            {!editable && task.photos_after.length === 0 && <p className="text-sm text-muted">{t("No photos.", "Tiada gambar.")}</p>}
          </div>
        </section>

        <p className="tabular text-xs text-faint">
          {t("Created", "Dicipta")} {fmtDateTime(task.created_at)}
        </p>
      </div>
    </Sheet>
  );
}
