"use client";

import { Info } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { PhotoUploader } from "@/components/ui/photo-uploader";
import { ISSUE_PRIORITIES, ISSUE_PRIORITY, ISSUE_STATUS, ISSUE_STATUSES } from "@/lib/constants";
import { errorText } from "@/lib/data/adapter";
import { isValidDate, today } from "@/lib/dates";
import { money, round2 } from "@/lib/format";
import type { ID, IssuePriority, IssueStatus, MaintenanceIssue } from "@/lib/types";
import { createRow, updateRow, useApp } from "@/store/app";
import { useCan, useLang, usePropertyFilter, useT } from "@/store/hooks";
import { PRIORITY_ICON } from "./badges";

interface FormState {
  property_id: ID | "";
  title: string;
  description: string;
  photos: string[];
  priority: IssuePriority;
  reported_at: string;
  estimated_cost: string;
  actual_cost: string;
  assignee: string;
  status: IssueStatus;
}

const amount = (s: string) => (s.trim() === "" ? 0 : Number(s));

/** Report a new maintenance issue, or edit an existing one. */
export function IssueFormDialog({
  open,
  onOpenChange,
  issueId,
  defaultPropertyId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit this issue; omit to report a new one */
  issueId?: ID | null;
  defaultPropertyId?: ID;
}) {
  const t = useT();
  const lang = useLang();
  const properties = useApp((s) => s.properties);
  const staff = useApp((s) => s.staff);
  const issues = useApp((s) => s.maintenance_issues);
  const propertyFilter = usePropertyFilter();
  const canManage = useCan("maintenance.manage");
  const existing = issueId ? issues.find((m) => m.id === issueId) : undefined;
  const [f, setF] = React.useState<FormState>(() => blank(""));
  const [errors, setErrors] = React.useState<Partial<Record<keyof FormState, string>>>({});
  const [busy, setBusy] = React.useState(false);

  // Load the form each time the dialog opens (state adjusted during render, not in an effect).
  const [wasOpen, setWasOpen] = React.useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setErrors({});
      if (existing) {
        setF({
          property_id: existing.property_id,
          title: existing.title,
          description: existing.description,
          photos: existing.photos,
          priority: existing.priority,
          reported_at: existing.reported_at,
          estimated_cost: existing.estimated_cost ? String(existing.estimated_cost) : "",
          actual_cost: existing.actual_cost ? String(existing.actual_cost) : "",
          assignee: existing.assignee,
          status: existing.status,
        });
      } else {
        setF(blank(defaultPropertyId ?? (propertyFilter !== "all" ? propertyFilter : properties.length === 1 ? properties[0].id : "")));
      }
    }
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setF((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  // Suggestions for "assigned person": staff plus contractors used before.
  const people = React.useMemo(
    () => Array.from(new Set([...staff.filter((s) => s.active).map((s) => s.full_name), ...issues.map((m) => m.assignee).filter(Boolean)])).sort(),
    [staff, issues],
  );

  const validate = (): boolean => {
    const e: Partial<Record<keyof FormState, string>> = {};
    if (!f.property_id) e.property_id = t("Choose the property with the problem.", "Pilih hartanah yang bermasalah.");
    if (f.title.trim().length < 3) e.title = t("Give the issue a short title (at least 3 characters).", "Beri tajuk ringkas (sekurang-kurangnya 3 aksara).");
    if (!isValidDate(f.reported_at)) e.reported_at = t("Choose the date it was reported.", "Pilih tarikh ia dilaporkan.");
    else if (f.reported_at > today()) e.reported_at = t("The reported date can't be in the future.", "Tarikh laporan tidak boleh pada masa hadapan.");
    for (const key of ["estimated_cost", "actual_cost"] as const) {
      const n = amount(f[key]);
      if (!Number.isFinite(n) || n < 0) e[key] = t("Enter an amount of RM 0 or more.", "Masukkan jumlah RM 0 atau lebih.");
      else if (n > 1_000_000) e[key] = t("That amount looks too large.", "Jumlah itu terlalu besar.");
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      const base = {
        property_id: f.property_id,
        title: f.title.trim(),
        description: f.description.trim(),
        photos: f.photos,
        priority: f.priority,
        reported_at: f.reported_at,
        estimated_cost: round2(amount(f.estimated_cost)),
        actual_cost: round2(amount(f.actual_cost)),
        assignee: f.assignee.trim(),
        status: f.status,
      };
      if (existing) {
        const patch: Partial<MaintenanceIssue> = {
          ...base,
          resolved_at: f.status === "resolved" ? (existing.resolved_at ?? today()) : null,
        };
        await updateRow("maintenance_issues", existing.id, patch);
        toast.success(t("Issue updated", "Isu dikemas kini"));
      } else {
        await createRow("maintenance_issues", {
          ...base,
          resolved_at: f.status === "resolved" ? today() : null,
          expense_id: null,
        });
        toast.success(t("Issue reported", "Isu dilaporkan"), {
          description: t("It is now on the maintenance list.", "Ia kini dalam senarai penyelenggaraan."),
        });
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(errorText(err, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !busy && onOpenChange(o)}
      size="md"
      title={existing ? t("Edit issue", "Sunting isu") : t("Report an issue", "Lapor isu")}
      description={
        existing
          ? t("Update the details, costs or status.", "Kemas kini butiran, kos atau status.")
          : t("Describe what is wrong so it can be fixed quickly.", "Terangkan masalah supaya ia dapat dibaiki segera.")
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
            {t("Cancel", "Batal")}
          </Button>
          <Button type="submit" form="issue-form" loading={busy}>
            {existing ? t("Save changes", "Simpan perubahan") : t("Report issue", "Lapor isu")}
          </Button>
        </>
      }
    >
      <form id="issue-form" onSubmit={submit} noValidate className="grid grid-cols-1 gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Property", "Hartanah")} required error={errors.property_id} htmlFor="issue-property">
            <Select
              id="issue-property"
              value={f.property_id || undefined}
              onValueChange={(v) => set("property_id", v)}
              placeholder={t("Select property", "Pilih hartanah")}
              invalid={!!errors.property_id}
              options={properties.map((p) => ({ value: p.id, label: p.name }))}
            />
          </Field>
          <Field label={t("Reported date", "Tarikh dilaporkan")} required error={errors.reported_at} htmlFor="issue-date">
            <DatePicker id="issue-date" value={f.reported_at} max={today()} onChange={(d) => set("reported_at", d)} invalid={!!errors.reported_at} />
          </Field>
        </div>

        <Field label={t("Issue title", "Tajuk isu")} required error={errors.title} htmlFor="issue-title">
          <Input
            id="issue-title"
            value={f.title}
            onChange={(e) => set("title", e.target.value)}
            aria-invalid={!!errors.title}
            maxLength={120}
            placeholder={t("e.g. Kitchen tap leaking", "cth. Paip dapur bocor")}
          />
        </Field>

        <Field label={t("Description", "Penerangan")} htmlFor="issue-description">
          <Textarea
            id="issue-description"
            value={f.description}
            onChange={(e) => set("description", e.target.value)}
            maxLength={2000}
            placeholder={t("Where is it, what happens, and since when?", "Di mana, apa yang berlaku, dan sejak bila?")}
          />
        </Field>

        <Field label={t("Priority", "Keutamaan")}>
          <div role="radiogroup" aria-label={t("Priority", "Keutamaan")} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ISSUE_PRIORITIES.map((p) => {
              const Icon = PRIORITY_ICON[p];
              const active = f.priority === p;
              return (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => set("priority", p)}
                  className={
                    active
                      ? "flex h-10 items-center justify-center gap-1.5 rounded-[12px] border border-royal bg-royal-50 text-sm font-semibold text-royal-700 ring-4 ring-royal/10 transition-all duration-200"
                      : "flex h-10 items-center justify-center gap-1.5 rounded-[12px] border border-line bg-surface text-sm font-medium text-ink-2 transition-all duration-200 hover:border-[#cfd7e6] hover:bg-canvas"
                  }
                >
                  <Icon className="size-4" strokeWidth={2.25} />
                  {t(ISSUE_PRIORITY[p])}
                </button>
              );
            })}
          </div>
        </Field>

        <Field label={t("Photographs", "Gambar")} hint={t("Up to 6 photos help the repair person understand the problem.", "Sehingga 6 gambar membantu tukang memahami masalah.")}>
          <PhotoUploader folder="maintenance" max={6} value={f.photos} onChange={(photos) => set("photos", photos)} />
        </Field>

        {canManage && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("Assigned person", "Orang yang ditugaskan")} htmlFor="issue-assignee" hint={t("Staff member or contractor.", "Pekerja atau kontraktor.")}>
                <Input
                  id="issue-assignee"
                  list="issue-people"
                  value={f.assignee}
                  onChange={(e) => set("assignee", e.target.value)}
                  maxLength={80}
                  placeholder={t("e.g. Ah Seng Plumbing", "cth. Ah Seng Plumbing")}
                />
                <datalist id="issue-people">
                  {people.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </Field>
              <Field label={t("Status", "Status")} htmlFor="issue-status">
                <Select
                  id="issue-status"
                  value={f.status}
                  onValueChange={(v) => set("status", v)}
                  options={ISSUE_STATUSES.map((s) => ({ value: s, label: t(ISSUE_STATUS[s]) }))}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("Estimated cost", "Anggaran kos")} error={errors.estimated_cost} htmlFor="issue-estimate">
                <MoneyInput id="issue-estimate" value={f.estimated_cost} onChange={(e) => set("estimated_cost", e.target.value)} aria-invalid={!!errors.estimated_cost} placeholder="0.00" />
              </Field>
              <Field label={t("Actual cost", "Kos sebenar")} error={errors.actual_cost} htmlFor="issue-actual">
                <MoneyInput id="issue-actual" value={f.actual_cost} onChange={(e) => set("actual_cost", e.target.value)} aria-invalid={!!errors.actual_cost} placeholder="0.00" />
              </Field>
            </div>
            {existing?.expense_id ? (
              <p className="flex items-start gap-2 rounded-xl bg-royal-50 px-3 py-2.5 text-xs leading-relaxed text-royal-700">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                {t(
                  `This repair was already recorded in Expenses (${money(existing.actual_cost)}). Changing the actual cost here does not change that expense — edit it on the Expenses page if needed.`,
                  `Pembaikan ini telah direkodkan dalam Perbelanjaan (${money(existing.actual_cost)}). Menukar kos sebenar di sini tidak mengubah perbelanjaan itu — sunting di halaman Perbelanjaan jika perlu.`,
                )}
              </p>
            ) : (
              f.status === "resolved" &&
              existing?.status !== "resolved" && (
                <p className="flex items-start gap-2 rounded-xl bg-canvas px-3 py-2.5 text-xs leading-relaxed text-muted">
                  <Info className="mt-0.5 size-3.5 shrink-0 text-royal" />
                  {t(
                    "Saving as Resolved here does not create an expense. Use the Resolve button on the issue if you also want the cost recorded in Expenses.",
                    "Menyimpan sebagai Selesai di sini tidak mencipta perbelanjaan. Gunakan butang Selesaikan pada isu jika anda mahu kos direkodkan dalam Perbelanjaan.",
                  )}
                </p>
              )
            )}
          </>
        )}
      </form>
    </Dialog>
  );
}

function blank(property_id: ID | ""): FormState {
  return {
    property_id,
    title: "",
    description: "",
    photos: [],
    priority: "medium",
    reported_at: today(),
    estimated_cost: "",
    actual_cost: "",
    assignee: "",
    status: "open",
  };
}
