"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Info, Receipt } from "lucide-react";
import * as React from "react";
import { useLast } from "@/components/housekeeping/use-last";
import { toast } from "sonner";
import { EASE, SuccessCheck } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, MoneyInput } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { errorText } from "@/lib/data/adapter";
import { fmtDate, money } from "@/lib/format";
import { today } from "@/lib/dates";
import type { ID } from "@/lib/types";
import { resolveIssue } from "@/store/actions";
import { useApp } from "@/store/app";
import { useCan, useLang, useT } from "@/store/hooks";

/** Close an issue: confirm what the repair actually cost and, optionally, book it as an expense. */
export function ResolveDialog({ issueId, onClose }: { issueId: ID | null; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const live = useApp((s) => (issueId ? s.maintenance_issues.find((m) => m.id === issueId) : undefined));
  const properties = useApp((s) => s.properties);
  const expenses = useApp((s) => s.expenses);
  const canFinance = useCan("finance.manage");
  // Keep the record on screen while the overlay animates out.
  const issue = useLast(live);

  const [cost, setCost] = React.useState("");
  const [record, setRecord] = React.useState(true);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState(false);

  // Prefill each time the dialog opens for an issue (state adjusted during render, not in an effect).
  const [seenId, setSeenId] = React.useState<ID | null>(null);
  if (issueId !== seenId) {
    setSeenId(issueId);
    if (live) {
      const preset = live.actual_cost || live.estimated_cost;
      setCost(preset ? String(preset) : "");
      setRecord(true);
      setError("");
      setDone(false);
    }
  }

  if (!issue) return null;
  const property = properties.find((p) => p.id === issue.property_id);
  const amount = cost.trim() === "" ? 0 : Number(cost);
  const alreadyRecorded = !!issue.expense_id;
  const willRecord = canFinance && record && !alreadyRecorded && amount > 0;

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!Number.isFinite(amount) || amount < 0) {
      setError(t("Enter the actual cost — RM 0 or more.", "Masukkan kos sebenar — RM 0 atau lebih."));
      return;
    }
    if (amount > 1_000_000) {
      setError(t("That amount looks too large.", "Jumlah itu terlalu besar."));
      return;
    }
    setBusy(true);
    try {
      await resolveIssue(issue.id, amount, willRecord);
      setDone(true);
      toast.success(t("Issue resolved", "Isu diselesaikan"), {
        description: willRecord
          ? t(`${money(amount)} recorded as a Maintenance expense.`, `${money(amount)} direkodkan sebagai perbelanjaan Penyelenggaraan.`)
          : t("No expense was recorded.", "Tiada perbelanjaan direkodkan."),
      });
      window.setTimeout(onClose, 1100);
    } catch (err) {
      toast.error(errorText(err, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={!!issueId && !!live}
      onOpenChange={(o) => !o && !busy && onClose()}
      size="sm"
      title={t("Resolve issue", "Selesaikan isu")}
      description={`${issue.title}${property ? ` · ${property.name}` : ""}`}
      footer={
        done ? undefined : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              {t("Cancel", "Batal")}
            </Button>
            <Button type="submit" form="resolve-form" loading={busy}>
              {t("Mark as resolved", "Tanda selesai")}
            </Button>
          </>
        )
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {done ? (
          <motion.div
            key="done"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="flex flex-col items-center py-8 text-center"
          >
            <SuccessCheck />
            <p className="mt-4 text-[15px] font-semibold text-ink">{t("Issue resolved", "Isu diselesaikan")}</p>
            <p className="tabular mt-1 text-sm text-muted">{fmtDate(today())}</p>
          </motion.div>
        ) : (
          <motion.form key="form" id="resolve-form" onSubmit={submit} noValidate exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="grid grid-cols-1 gap-5">
            <Field
              label={t("Actual cost", "Kos sebenar")}
              htmlFor="resolve-cost"
              error={error}
              hint={
                issue.estimated_cost > 0
                  ? t(`Estimated at ${money(issue.estimated_cost)}. Enter 0 if the repair cost nothing.`, `Anggaran ${money(issue.estimated_cost)}. Masukkan 0 jika pembaikan tiada kos.`)
                  : t("Enter 0 if the repair cost nothing.", "Masukkan 0 jika pembaikan tiada kos.")
              }
            >
              <MoneyInput
                id="resolve-cost"
                value={cost}
                onChange={(e) => {
                  setCost(e.target.value);
                  setError("");
                }}
                aria-invalid={!!error}
                placeholder="0.00"
                autoFocus
              />
            </Field>

            {alreadyRecorded ? (
              <p className="flex items-start gap-2.5 rounded-2xl bg-royal-50 px-4 py-3 text-[13px] leading-relaxed text-royal-700">
                <Receipt className="mt-0.5 size-4 shrink-0" />
                {expenses.some((e) => e.id === issue.expense_id)
                  ? t(
                      "An expense is already recorded for this issue, so a second one will not be created.",
                      "Perbelanjaan telah direkodkan untuk isu ini, jadi yang kedua tidak akan dicipta.",
                    )
                  : t(
                      "An expense was recorded for this issue earlier and later deleted. A new one is not created automatically — add it on the Expenses page if it is still needed.",
                      "Perbelanjaan pernah direkodkan untuk isu ini dan kemudian dipadam. Yang baharu tidak dicipta secara automatik — tambah di halaman Perbelanjaan jika masih perlu.",
                    )}
              </p>
            ) : canFinance ? (
              <label htmlFor="resolve-record" className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-canvas/60 px-4 py-3.5 transition-colors hover:border-[#cfd7e6]">
                <Checkbox id="resolve-record" checked={record} onCheckedChange={(v) => setRecord(v === true)} className="mt-0.5" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">{t("Also record this as a Maintenance expense", "Rekod juga sebagai perbelanjaan Penyelenggaraan")}</span>
                  <span className="mt-0.5 block text-[13px] leading-relaxed text-muted">
                    {t(
                      `Adds one expense dated today for ${property?.name ?? "this property"}, so the cost shows in Expenses, profit and reports. Leave it unticked if you have already entered this bill yourself.`,
                      `Menambah satu perbelanjaan bertarikh hari ini untuk ${property?.name ?? "hartanah ini"}, supaya kos dipaparkan dalam Perbelanjaan, untung dan laporan. Biarkan kosong jika anda sudah memasukkan bil ini sendiri.`,
                    )}
                  </span>
                  {record && amount <= 0 && (
                    <span className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-warning-ink">
                      <Info className="size-3.5" />
                      {t("Nothing will be recorded while the cost is RM 0.", "Tiada yang direkodkan selagi kos ialah RM 0.")}
                    </span>
                  )}
                </span>
              </label>
            ) : (
              <p className="flex items-start gap-2.5 rounded-2xl bg-canvas px-4 py-3 text-[13px] leading-relaxed text-muted">
                <Info className="mt-0.5 size-4 shrink-0 text-royal" />
                {t(
                  "Your role can't add expenses, so only the issue will be updated. Ask the owner to record the cost in Expenses.",
                  "Peranan anda tidak boleh menambah perbelanjaan, jadi hanya isu dikemas kini. Minta pemilik merekodkan kos dalam Perbelanjaan.",
                )}
              </p>
            )}
          </motion.form>
        )}
      </AnimatePresence>
    </Dialog>
  );
}
