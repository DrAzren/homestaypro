"use client";

import { AlertTriangle, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, Input, Select } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { findConflicts } from "@/lib/calc/bookings";
import { errorText } from "@/lib/data/adapter";
import { addDays, diffDays, today } from "@/lib/dates";
import { fmtDate } from "@/lib/format";
import type { BlockedDate, ISODate } from "@/lib/types";
import { createRow, deleteRow, updateRow, useApp } from "@/store/app";
import { useLang, useT } from "@/store/hooks";
import { ui } from "@/store/ui";

export type BlockTarget = { id: string } | { draft: { property_id?: string; start?: ISODate; end?: ISODate } };

/**
 * Create or edit blocked dates (owner stay, renovation, …).
 * The form works with an inclusive "last blocked night"; storage keeps the end exclusive.
 */
export function BlockDialog({ target, onClose }: { target: BlockTarget | null; onClose: () => void }) {
  // Hold on to the last request so the form stays filled while the dialog animates out,
  // and give every new request a fresh form.
  const [held, setHeld] = React.useState<{ target: BlockTarget; seq: number } | null>(null);
  if (target && held?.target !== target) setHeld({ target, seq: (held?.seq ?? 0) + 1 });
  if (!held) return null;
  return <BlockForm key={held.seq} open={!!target} target={held.target} onClose={onClose} />;
}

function initialValues(target: BlockTarget) {
  const s = useApp.getState();
  if ("id" in target) {
    const k = s.blocked_dates.find((x) => x.id === target.id);
    if (k) return { propertyId: k.property_id, start: k.start_date, end: addDays(k.end_date, -1), reason: k.reason };
  }
  const d = "draft" in target ? target.draft : {};
  const first = d.start ?? today();
  return {
    propertyId: d.property_id ?? (s.properties.length === 1 ? s.properties[0].id : ""),
    start: first,
    end: d.end && d.end >= first ? d.end : first,
    reason: "",
  };
}

function BlockForm({ open, target, onClose }: { open: boolean; target: BlockTarget; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const properties = useApp((s) => s.properties);
  const bookings = useApp((s) => s.bookings);
  const blocks = useApp((s) => s.blocked_dates);
  const guests = useApp((s) => s.guests);
  const editingId = "id" in target ? target.id : null;
  const editing: BlockedDate | undefined = editingId ? blocks.find((k) => k.id === editingId) : undefined;

  const [initial] = React.useState(() => initialValues(target));
  const [propertyId, setPropertyId] = React.useState(initial.propertyId);
  const [start, setStart] = React.useState<ISODate>(initial.start);
  const [end, setEnd] = React.useState<ISODate>(initial.end);
  const [reason, setReason] = React.useState(initial.reason);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);

  // Live check against existing reservations and other blocks.
  const clash = React.useMemo(() => {
    if (!propertyId || end < start) return null;
    const conflicts = findConflicts(
      { property_id: propertyId, check_in: start, check_out: addDays(end, 1) },
      bookings,
      blocks.filter((k) => k.id !== editingId),
    );
    const c = conflicts[0];
    if (!c) return null;
    if (c.type === "booking") {
      const guest = guests.find((g) => g.id === c.booking.guest_id)?.full_name;
      return t(
        `These dates overlap booking ${c.booking.reference}${guest ? ` (${guest})` : ""}, ${fmtDate(c.booking.check_in)} – ${fmtDate(c.booking.check_out)}. Move or cancel that booking first.`,
        `Tarikh ini bertindih dengan tempahan ${c.booking.reference}${guest ? ` (${guest})` : ""}, ${fmtDate(c.booking.check_in)} – ${fmtDate(c.booking.check_out)}. Pindahkan atau batalkan tempahan itu dahulu.`,
      );
    }
    return t(
      `These dates overlap another block (${fmtDate(c.block.start_date)} – ${fmtDate(addDays(c.block.end_date, -1))}${c.block.reason ? `: ${c.block.reason}` : ""}).`,
      `Tarikh ini bertindih dengan sekatan lain (${fmtDate(c.block.start_date)} – ${fmtDate(addDays(c.block.end_date, -1))}${c.block.reason ? `: ${c.block.reason}` : ""}).`,
    );
  }, [propertyId, start, end, bookings, blocks, editingId, guests, t]);

  const save = async () => {
    const e: Record<string, string> = {};
    if (!propertyId) e.property = t("Choose a property.", "Pilih hartanah.");
    if (end < start) e.end = t("The last night can't be before the first night.", "Malam terakhir tidak boleh sebelum malam pertama.");
    setErrors(e);
    if (Object.keys(e).length || clash) return;
    setSaving(true);
    try {
      const row = { property_id: propertyId, start_date: start, end_date: addDays(end, 1), reason: reason.trim() };
      if (editing) await updateRow("blocked_dates", editing.id, row);
      else await createRow("blocked_dates", row);
      toast.success(
        editing ? t("Blocked dates updated", "Tarikh sekatan dikemas kini") : t("Dates blocked", "Tarikh disekat"),
        { description: `${fmtDate(start)} – ${fmtDate(end)}` },
      );
      onClose();
    } catch (err) {
      toast.error(errorText(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!editing) return;
    ui.confirm({
      title: t("Remove this block?", "Buang sekatan ini?"),
      description: t(
        `${fmtDate(editing.start_date)} – ${fmtDate(addDays(editing.end_date, -1))} will be open for bookings again.`,
        `${fmtDate(editing.start_date)} – ${fmtDate(addDays(editing.end_date, -1))} akan dibuka semula untuk tempahan.`,
      ),
      confirmLabel: t("Remove block", "Buang sekatan"),
      onConfirm: async () => {
        await deleteRow("blocked_dates", editing.id);
        toast.success(t("Block removed — dates are available again", "Sekatan dibuang — tarikh tersedia semula"));
        onClose();
      },
    });
  };

  const nightsCount = end >= start ? diffDays(start, end) + 1 : 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={editing ? t("Edit blocked dates", "Sunting tarikh sekatan") : t("Block dates", "Sekat tarikh")}
      description={t(
        "Blocked nights can't be booked — use this for owner stays, repairs or renovation.",
        "Malam yang disekat tidak boleh ditempah — gunakan untuk penginapan pemilik, pembaikan atau ubah suai.",
      )}
      footer={
        <>
          {editing && (
            <Button variant="danger-soft" onClick={remove} className="mr-auto">
              <Trash2 /> {t("Remove", "Buang")}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            {t("Cancel", "Batal")}
          </Button>
          <Button onClick={save} loading={saving} disabled={!!clash}>
            {editing ? t("Save changes", "Simpan perubahan") : t("Block dates", "Sekat tarikh")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label={t("Property", "Hartanah")} required error={errors.property}>
          <Select
            value={propertyId}
            onValueChange={setPropertyId}
            invalid={!!errors.property}
            placeholder={t("Choose a property", "Pilih hartanah")}
            options={properties.map((p) => ({ value: p.id, label: p.name }))}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("First night", "Malam pertama")} required>
            <DatePicker
              value={start}
              onChange={(d) => {
                setStart(d);
                if (end < d) setEnd(d);
              }}
            />
          </Field>
          <Field label={t("Last night", "Malam terakhir")} required error={errors.end}>
            <DatePicker value={end} onChange={setEnd} min={start} invalid={!!errors.end} />
          </Field>
        </div>
        {nightsCount > 0 && (
          <p className="-mt-1 text-xs text-muted">
            {t(
              `${nightsCount} night${nightsCount === 1 ? "" : "s"} blocked. Guests can check in again from ${fmtDate(addDays(end, 1))}.`,
              `${nightsCount} malam disekat. Tetamu boleh daftar masuk semula mulai ${fmtDate(addDays(end, 1))}.`,
            )}
          </p>
        )}
        <Field label={t("Reason", "Sebab")} hint={t("Optional — shown on the calendar.", "Pilihan — dipaparkan pada kalendar.")}>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={80}
            placeholder={t("e.g. Owner stay, repainting", "cth. Penginapan pemilik, cat semula")}
          />
        </Field>
        {clash && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2.5 text-[13px] leading-relaxed text-danger-ink duration-300 animate-in fade-in slide-in-from-top-1">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {clash}
          </p>
        )}
      </div>
    </Dialog>
  );
}
