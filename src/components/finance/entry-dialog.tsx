"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY } from "@/lib/constants";
import { errorText } from "@/lib/data/adapter";
import { isValidDate, today } from "@/lib/dates";
import { money, round2 } from "@/lib/format";
import type { Expense, ExpenseCategory, IncomeEntry } from "@/lib/types";
import { createRow, updateRow, useApp } from "@/store/app";
import { useLang, usePropertyFilter, useT } from "@/store/hooks";

export type EntryKind = "expense" | "income";

export type EntryTarget =
  | { kind: "expense"; row?: Expense }
  | { kind: "income"; row?: IncomeEntry };

const BUSINESS_WIDE = "__business__";

interface Draft {
  property: string;
  category: ExpenseCategory | "";
  amount: string;
  date: string;
  vendor: string;
  description: string;
}

function initial(target: EntryTarget, defaultProperty: string): Draft {
  const row = target.row;
  if (row) {
    return {
      property: row.property_id ?? BUSINESS_WIDE,
      category: target.kind === "expense" ? (target.row?.category ?? "") : "",
      amount: String(row.amount),
      date: row.date,
      vendor: target.kind === "expense" ? (target.row?.vendor ?? "") : "",
      description: row.description,
    };
  }
  return {
    property: defaultProperty === "all" ? BUSINESS_WIDE : defaultProperty,
    category: "",
    amount: "",
    date: today(),
    vendor: "",
    description: "",
  };
}

/** Add or edit one expense or one "other income" entry. */
export function EntryDialog({ target, onClose }: { target: EntryTarget | null; onClose: () => void }) {
  // Keep the last target mounted while the close animation plays.
  const [last, setLast] = React.useState(target);
  if (target && target !== last) setLast(target);
  const shown = target ?? last;
  if (!shown) return null;
  return <EntryForm key={`${shown.kind}-${shown.row?.id ?? "new"}`} target={shown} open={!!target} onClose={onClose} />;
}

function EntryForm({ target, open, onClose }: { target: EntryTarget; open: boolean; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const properties = useApp((s) => s.properties);
  const propertyFilter = usePropertyFilter();
  const [d, setD] = React.useState<Draft>(() => initial(target, propertyFilter));
  const [errors, setErrors] = React.useState<Partial<Record<keyof Draft, string>>>({});
  const [busy, setBusy] = React.useState(false);
  const isExpense = target.kind === "expense";
  const editing = !!target.row;
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setD((x) => ({ ...x, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const validate = () => {
    const e: Partial<Record<keyof Draft, string>> = {};
    const amount = Number(d.amount);
    if (d.amount.trim() === "" || !Number.isFinite(amount)) e.amount = t("Enter an amount.", "Masukkan jumlah.");
    else if (amount <= 0) e.amount = t("The amount must be more than RM 0.", "Jumlah mesti lebih daripada RM 0.");
    else if (amount > 10_000_000) e.amount = t("That amount looks too large — please check it.", "Jumlah itu terlalu besar — sila semak.");
    if (!isValidDate(d.date)) e.date = t("Choose a valid date.", "Pilih tarikh yang sah.");
    if (isExpense && !d.category) e.category = t("Choose a category.", "Pilih kategori.");
    if (!isExpense && d.description.trim().length < 2) e.description = t("Describe where this income came from.", "Nyatakan sumber pendapatan ini.");
    if (d.description.length > 300) e.description = t("Keep the description under 300 characters.", "Hadkan keterangan kepada 300 aksara.");
    if (d.property !== BUSINESS_WIDE && !properties.some((p) => p.id === d.property)) e.property = t("Choose a property.", "Pilih hartanah.");
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validate()) return;
    setBusy(true);
    const base = {
      property_id: d.property === BUSINESS_WIDE ? null : d.property,
      amount: round2(Number(d.amount)),
      date: d.date,
      description: d.description.trim(),
    };
    try {
      if (isExpense) {
        const row = { ...base, category: d.category as ExpenseCategory, vendor: d.vendor.trim() };
        if (target.row) await updateRow("expenses", target.row.id, row);
        else await createRow("expenses", row);
      } else if (target.row) await updateRow("income_entries", target.row.id, base);
      else await createRow("income_entries", base);
      toast.success(
        editing
          ? t("Changes saved", "Perubahan disimpan")
          : isExpense
            ? t(`Expense of ${money(base.amount)} recorded`, `Perbelanjaan ${money(base.amount)} direkodkan`)
            : t(`Income of ${money(base.amount)} recorded`, `Pendapatan ${money(base.amount)} direkodkan`),
      );
      onClose();
    } catch (err) {
      toast.error(errorText(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const title = isExpense
    ? editing
      ? t("Edit expense", "Sunting perbelanjaan")
      : t("Add expense", "Tambah perbelanjaan")
    : editing
      ? t("Edit other income", "Sunting pendapatan lain")
      : t("Add other income", "Tambah pendapatan lain");

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={title}
      description={
        isExpense
          ? t("Money paid out to run your homestays.", "Wang yang dibelanjakan untuk mengendalikan homestay anda.")
          : t("Income that does not come from a booking — e.g. late check-out fees, BBQ set rental.", "Pendapatan selain tempahan — cth. caj daftar keluar lewat, sewa set BBQ.")
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t("Cancel", "Batal")}
          </Button>
          <Button type="submit" form="entry-form" loading={busy}>
            {editing ? t("Save changes", "Simpan perubahan") : isExpense ? t("Add expense", "Tambah perbelanjaan") : t("Add income", "Tambah pendapatan")}
          </Button>
        </>
      }
    >
      <form id="entry-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Amount", "Jumlah")} required error={errors.amount} htmlFor="entry-amount">
          <MoneyInput id="entry-amount" value={d.amount} onChange={(e) => set("amount", e.target.value)} placeholder="0.00" aria-invalid={!!errors.amount} autoFocus />
        </Field>
        <Field label={t("Date", "Tarikh")} required error={errors.date} htmlFor="entry-date">
          <DatePicker id="entry-date" value={d.date} onChange={(v) => set("date", v)} invalid={!!errors.date} />
        </Field>
        {isExpense && (
          <Field label={t("Category", "Kategori")} required error={errors.category} htmlFor="entry-category">
            <Select<ExpenseCategory>
              id="entry-category"
              value={d.category || undefined}
              onValueChange={(v) => set("category", v)}
              placeholder={t("Choose a category", "Pilih kategori")}
              invalid={!!errors.category}
              options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: t(EXPENSE_CATEGORY[c]) }))}
            />
          </Field>
        )}
        <Field
          label={t("Property", "Hartanah")}
          error={errors.property}
          htmlFor="entry-property"
          hint={
            d.property === BUSINESS_WIDE
              ? t("Business-wide items are left out of single-property views.", "Item seluruh perniagaan tidak dikira dalam paparan satu hartanah.")
              : undefined
          }
          className={isExpense ? undefined : "sm:col-span-2"}
        >
          <Select
            id="entry-property"
            value={d.property}
            onValueChange={(v) => set("property", v)}
            options={[
              { value: BUSINESS_WIDE, label: t("Business-wide (no single property)", "Seluruh perniagaan (bukan satu hartanah)") },
              ...properties.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
        </Field>
        {isExpense && (
          <Field label={t("Paid to", "Dibayar kepada")} htmlFor="entry-vendor" className="sm:col-span-2" hint={t("Supplier, utility company or staff member (optional).", "Pembekal, syarikat utiliti atau pekerja (pilihan).")}>
            <Input id="entry-vendor" value={d.vendor} onChange={(e) => set("vendor", e.target.value)} maxLength={120} placeholder="Tenaga Nasional Berhad" />
          </Field>
        )}
        <Field label={t("Description", "Keterangan")} required={!isExpense} error={errors.description} htmlFor="entry-description" className="sm:col-span-2">
          <Textarea
            id="entry-description"
            value={d.description}
            onChange={(e) => set("description", e.target.value)}
            rows={2}
            aria-invalid={!!errors.description}
            placeholder={isExpense ? t("e.g. November electricity bill", "cth. bil elektrik November") : t("e.g. Late check-out fee", "cth. Caj daftar keluar lewat")}
          />
        </Field>
      </form>
    </Dialog>
  );
}
