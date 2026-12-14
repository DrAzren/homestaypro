"use client";

import * as React from "react";
import { toast } from "sonner";
import { SuccessCheck } from "@/components/motion";
import { errorText } from "@/lib/data/adapter";
import type { HousekeepingTask, ID, TaskStatus } from "@/lib/types";
import { setTaskStatus } from "@/store/actions";
import { deleteRow, updateRow } from "@/store/app";
import { useLang, useT } from "@/store/hooks";
import { ui } from "@/store/ui";
import { checklistProgress } from "./shared";

/** Status moves, patches and deletion for cleaning tasks, with feedback and error handling in one place. */
export function useTaskActions() {
  const t = useT();
  const lang = useLang();
  const [busyId, setBusyId] = React.useState<ID | null>(null);

  const run = React.useCallback(
    async (task: HousekeepingTask, status: TaskStatus) => {
      setBusyId(task.id);
      try {
        await setTaskStatus(task.id, status);
        if (status === "completed") {
          toast(t("Cleaning completed", "Pembersihan selesai"), {
            description: t("Completion time recorded.", "Masa siap telah direkodkan."),
            icon: <SuccessCheck size={22} />,
          });
        } else if (status === "in_progress") {
          toast.success(task.status === "completed" ? t("Task reopened", "Tugasan dibuka semula") : t("Cleaning started", "Pembersihan dimulakan"));
        } else {
          toast.success(t("Moved back to Pending", "Dikembalikan ke Belum mula"));
        }
      } catch (err) {
        toast.error(errorText(err, lang));
      } finally {
        setBusyId(null);
      }
    },
    [t, lang],
  );

  /** Move a task to another column. Completing with unticked items asks first. */
  const move = React.useCallback(
    (task: HousekeepingTask, status: TaskStatus) => {
      if (task.status === status) return;
      const { done, total } = checklistProgress(task);
      if (status === "completed" && done < total) {
        const left = total - done;
        ui.confirm({
          tone: "default",
          title: t("Complete this task?", "Selesaikan tugasan ini?"),
          description: t(
            `${left} checklist item${left === 1 ? " is" : "s are"} not ticked yet. Completing the task marks every item as done.`,
            `${left} item senarai semak belum ditanda. Menyelesaikan tugasan akan menanda semua item sebagai siap.`,
          ),
          confirmLabel: t("Complete task", "Selesaikan tugasan"),
          onConfirm: () => run(task, status),
        });
        return;
      }
      void run(task, status);
    },
    [run, t],
  );

  const patch = React.useCallback(
    async (id: ID, changes: Partial<HousekeepingTask>, message?: string): Promise<boolean> => {
      try {
        await updateRow("housekeeping_tasks", id, changes);
        if (message) toast.success(message);
        return true;
      } catch (err) {
        toast.error(errorText(err, lang));
        return false;
      }
    },
    [lang],
  );

  const remove = React.useCallback(
    (task: HousekeepingTask, propertyName: string, after?: () => void) => {
      ui.confirm({
        title: t("Delete this cleaning task?", "Padam tugasan pembersihan ini?"),
        description: t(
          `The task for ${propertyName}, its checklist and photos will be removed. This cannot be undone.`,
          `Tugasan untuk ${propertyName}, senarai semak dan gambarnya akan dibuang. Tindakan ini tidak boleh dibatalkan.`,
        ),
        confirmLabel: t("Delete task", "Padam tugasan"),
        onConfirm: async () => {
          await deleteRow("housekeeping_tasks", task.id);
          toast.success(t("Task deleted", "Tugasan dipadam"));
          after?.();
        },
      });
    },
    [t],
  );

  return { busyId, move, patch, remove };
}
