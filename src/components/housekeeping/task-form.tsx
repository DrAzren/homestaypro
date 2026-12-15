"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { errorText } from "@/lib/data/adapter";
import { isValidDate, today } from "@/lib/dates";
import type { HousekeepingTask, ID } from "@/lib/types";
import { createRow, useApp } from "@/store/app";
import { useLang, usePropertyFilter, useT } from "@/store/hooks";
import { UNASSIGNED, defaultChecklist } from "./shared";

/** Manual cleaning task (deep clean, mid-stay tidy-up, pre-arrival check…). */
export function TaskFormDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (task: HousekeepingTask) => void;
}) {
  const t = useT();
  const lang = useLang();
  const properties = useApp((s) => s.properties);
  const staff = useApp((s) => s.staff);
  const propertyFilter = usePropertyFilter();
  const [propertyId, setPropertyId] = React.useState<ID | "">("");
  const [date, setDate] = React.useState(today());
  const [assignee, setAssignee] = React.useState<string>(UNASSIGNED);
  const [notes, setNotes] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  const usable = properties.filter((p) => p.status !== "inactive");
  // Reset the form each time the dialog opens (state adjusted during render, not in an effect).
  const [wasOpen, setWasOpen] = React.useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setPropertyId(propertyFilter !== "all" ? propertyFilter : usable.length === 1 ? usable[0].id : "");
      setDate(today());
      setAssignee(UNASSIGNED);
      setNotes("");
      setErrors({});
    }
  }

  const cleaners = staff.filter((s) => s.active && s.role === "cleaner");
  const others = staff.filter((s) => s.active && s.role !== "cleaner");

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e: Record<string, string> = {};
    if (!propertyId) e.property = t("Choose a property.", "Pilih hartanah.");
    if (!isValidDate(date)) e.date = t("Choose a date.", "Pilih tarikh.");
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const task = await createRow("housekeeping_tasks", {
        property_id: propertyId,
        booking_id: null,
        due_date: date,
        assignee_id: assignee === UNASSIGNED ? null : assignee,
        checklist: defaultChecklist(lang),
        status: "pending",
        completed_at: null,
        notes: notes.trim(),
        photos_before: [],
        photos_after: [],
      });
      toast.success(t("Cleaning task created", "Tugasan pembersihan dicipta"));
      onOpenChange(false);
      onCreated?.(task);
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
      size="sm"
      title={t("New cleaning task", "Tugasan pembersihan baharu")}
      description={t("For cleaning that isn't tied to a check-out.", "Untuk pembersihan yang tidak berkaitan dengan daftar keluar.")}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
            {t("Cancel", "Batal")}
          </Button>
          <Button type="submit" form="task-form" loading={busy}>
            {t("Create task", "Cipta tugasan")}
          </Button>
        </>
      }
    >
      <form id="task-form" onSubmit={submit} noValidate className="grid grid-cols-1 gap-4">
        <Field label={t("Property", "Hartanah")} required error={errors.property} htmlFor="task-property">
          <Select
            id="task-property"
            value={propertyId || undefined}
            onValueChange={(v) => {
              setPropertyId(v);
              setErrors((x) => ({ ...x, property: "" }));
            }}
            placeholder={t("Select property", "Pilih hartanah")}
            invalid={!!errors.property}
            options={usable.map((p) => ({ value: p.id, label: p.name }))}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Date", "Tarikh")} required error={errors.date} htmlFor="task-date">
            <DatePicker id="task-date" value={date} onChange={setDate} invalid={!!errors.date} />
          </Field>
          <Field label={t("Assigned cleaner", "Pembersih ditugaskan")} htmlFor="task-cleaner">
            <Select
              id="task-cleaner"
              value={assignee}
              onValueChange={setAssignee}
              options={[
                { value: UNASSIGNED, label: t("Unassigned", "Belum diagih") },
                ...cleaners.map((s) => ({ value: s.id, label: s.full_name })),
                ...others.map((s) => ({ value: s.id, label: s.full_name })),
              ]}
            />
          </Field>
        </div>
        <Field label={t("Notes", "Nota")} hint={t("The standard cleaning checklist is added automatically — you can edit it afterwards.", "Senarai semak pembersihan standard ditambah secara automatik — anda boleh menyuntingnya selepas itu.")}>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} placeholder={t("e.g. Deep clean before the school holidays", "cth. Pembersihan menyeluruh sebelum cuti sekolah")} />
        </Field>
      </form>
    </Dialog>
  );
}
