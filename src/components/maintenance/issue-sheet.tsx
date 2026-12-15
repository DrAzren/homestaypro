"use client";

import { CheckCircle2, Hammer, Pencil, Receipt, RotateCcw, Trash2 } from "lucide-react";
import * as React from "react";
import { useLast } from "@/components/housekeeping/use-last";
import { Button } from "@/components/ui/button";
import { Badge, DataRow } from "@/components/ui/display";
import { Sheet } from "@/components/ui/overlay";
import { diffDays, today } from "@/lib/dates";
import { fmtDate, money } from "@/lib/format";
import type { ID, MaintenanceIssue } from "@/lib/types";
import { useApp } from "@/store/app";
import { useCan, useT } from "@/store/hooks";
import { IssueStatusBadge, PriorityBadge } from "./badges";

/** Read view of one maintenance issue with the actions the viewer is allowed to take. */
export function IssueSheet({
  issueId,
  onClose,
  busy,
  onEdit,
  onStart,
  onResolve,
  onReopen,
  onDelete,
}: {
  issueId: ID | null;
  onClose: () => void;
  busy: boolean;
  onEdit: (issue: MaintenanceIssue) => void;
  onStart: (issue: MaintenanceIssue) => void;
  onResolve: (issue: MaintenanceIssue) => void;
  onReopen: (issue: MaintenanceIssue) => void;
  onDelete: (issue: MaintenanceIssue) => void;
}) {
  const t = useT();
  const live = useApp((s) => (issueId ? s.maintenance_issues.find((m) => m.id === issueId) : undefined));
  const properties = useApp((s) => s.properties);
  const expenses = useApp((s) => s.expenses);
  const canManage = useCan("maintenance.manage");
  // Keep the record on screen while the overlay animates out.
  const issue = useLast(live);
  if (!issue) return null;

  const property = properties.find((p) => p.id === issue.property_id);
  const expense = issue.expense_id ? expenses.find((e) => e.id === issue.expense_id) : undefined;
  const days = Math.max(0, diffDays(issue.reported_at, issue.resolved_at ?? today()));
  const dayText = (n: number) => t(`${n} day${n === 1 ? "" : "s"}`, `${n} hari`);

  return (
    <Sheet
      open={!!issueId && !!live}
      onOpenChange={(o) => !o && onClose()}
      title={issue.title}
      description={
        <span className="tabular">
          {property?.name ?? "—"} · {t("reported", "dilaporkan")} {fmtDate(issue.reported_at)}
        </span>
      }
      footer={
        canManage ? (
          <>
            <Button variant="danger-soft" size="icon" aria-label={t("Delete issue", "Padam isu")} onClick={() => onDelete(issue)} disabled={busy}>
              <Trash2 />
            </Button>
            <Button variant="secondary" onClick={() => onEdit(issue)} disabled={busy}>
              <Pencil /> {t("Edit", "Sunting")}
            </Button>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {issue.status === "open" && (
                <Button variant="soft" onClick={() => onStart(issue)} loading={busy}>
                  <Hammer /> {t("Start work", "Mula kerja")}
                </Button>
              )}
              {issue.status !== "resolved" ? (
                <Button onClick={() => onResolve(issue)} disabled={busy}>
                  <CheckCircle2 /> {t("Resolve", "Selesaikan")}
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => onReopen(issue)} loading={busy}>
                  <RotateCcw /> {t("Reopen", "Buka semula")}
                </Button>
              )}
            </div>
          </>
        ) : undefined
      }
    >
      <div className="grid grid-cols-1 gap-6">
        <div className="flex flex-wrap items-center gap-2">
          <IssueStatusBadge status={issue.status} />
          <PriorityBadge priority={issue.priority} />
          <Badge tone="neutral" className="tabular">
            {issue.status === "resolved" ? t(`Fixed in ${dayText(days)}`, `Dibaiki dalam ${dayText(days)}`) : t(`Open for ${dayText(days)}`, `Dibuka selama ${dayText(days)}`)}
          </Badge>
        </div>

        <section>
          <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wider text-muted">{t("Description", "Penerangan")}</h3>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">{issue.description || t("No description given.", "Tiada penerangan diberikan.")}</p>
        </section>

        <section>
          <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wider text-muted">{t("Photographs", "Gambar")}</h3>
          {issue.photos.length ? (
            <div className="grid grid-cols-3 gap-2">
              {issue.photos.map((src, i) => (
                <div key={`${i}-${src.slice(-16)}`} className="aspect-[4/3] overflow-hidden rounded-[12px] border border-line bg-canvas">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={t(`Issue photo ${i + 1}`, `Gambar isu ${i + 1}`)} className="size-full object-cover" />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">{t("No photos attached.", "Tiada gambar dilampirkan.")}</p>
          )}
        </section>

        <section className="rounded-2xl border border-line px-4 py-1.5">
          <div className="divide-y divide-line-soft">
            <DataRow label={t("Property", "Hartanah")}>{property?.name ?? "—"}</DataRow>
            <DataRow label={t("Reported date", "Tarikh dilaporkan")}>
              <span className="tabular">{fmtDate(issue.reported_at)}</span>
            </DataRow>
            <DataRow label={t("Assigned person", "Orang yang ditugaskan")}>{issue.assignee || <span className="font-normal text-muted">{t("Not assigned", "Belum ditugaskan")}</span>}</DataRow>
            {canManage && (
              <>
                <DataRow label={t("Estimated cost", "Anggaran kos")}>
                  <span className="tabular">{issue.estimated_cost > 0 ? money(issue.estimated_cost) : "—"}</span>
                </DataRow>
                <DataRow label={t("Actual cost", "Kos sebenar")}>
                  <span className="tabular">{issue.status === "resolved" || issue.actual_cost > 0 ? money(issue.actual_cost) : "—"}</span>
                </DataRow>
              </>
            )}
            {issue.resolved_at && (
              <DataRow label={t("Resolved date", "Tarikh selesai")}>
                <span className="tabular">{fmtDate(issue.resolved_at)}</span>
              </DataRow>
            )}
          </div>
        </section>

        {canManage && issue.expense_id && (
          <p className="flex items-start gap-2.5 rounded-2xl bg-success-soft px-4 py-3 text-[13px] leading-relaxed text-success-ink">
            <Receipt className="mt-0.5 size-4 shrink-0" />
            {expense
              ? t(
                  `Recorded in Expenses as Maintenance: ${money(expense.amount)} on ${fmtDate(expense.date)}.`,
                  `Direkodkan dalam Perbelanjaan sebagai Penyelenggaraan: ${money(expense.amount)} pada ${fmtDate(expense.date)}.`,
                )
              : t("An expense was recorded for this repair, but it has since been deleted from Expenses.", "Perbelanjaan pernah direkodkan untuk pembaikan ini, tetapi telah dipadam daripada Perbelanjaan.")}
          </p>
        )}
      </div>
    </Sheet>
  );
}
