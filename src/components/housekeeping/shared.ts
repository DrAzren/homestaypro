import { DEFAULT_CHECKLIST } from "@/lib/constants";
import { today } from "@/lib/dates";
import type { ChecklistItem, HousekeepingTask, Lang } from "@/lib/types";
import { uid } from "@/lib/utils";

/** Sentinel for "nobody" in selects (Radix Select cannot hold an empty value). */
export const UNASSIGNED = "none";

export function defaultChecklist(lang: Lang): ChecklistItem[] {
  return DEFAULT_CHECKLIST.map((c, i) => ({ id: `c${i + 1}`, label: c[lang], done: false }));
}

export function newChecklistItem(label: string): ChecklistItem {
  return { id: `c-${uid().slice(0, 8)}`, label: label.trim(), done: false };
}

export function checklistProgress(task: Pick<HousekeepingTask, "checklist">): { done: number; total: number; pct: number } {
  const total = task.checklist.length;
  const done = task.checklist.filter((c) => c.done).length;
  return { done, total, pct: total ? (done / total) * 100 : 0 };
}

/** Not finished and due before today (Kuala Lumpur). */
export function isOverdue(task: Pick<HousekeepingTask, "status" | "due_date">, now = today()): boolean {
  return task.status !== "completed" && task.due_date < now;
}

/** Completed today, judged in Kuala Lumpur time. */
export function completedOn(task: Pick<HousekeepingTask, "status" | "completed_at">, day: string): boolean {
  if (task.status !== "completed" || !task.completed_at) return false;
  const kl = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(new Date(task.completed_at));
  return kl === day;
}
