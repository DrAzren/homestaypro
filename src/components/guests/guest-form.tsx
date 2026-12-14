"use client";

import { Info } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { COUNTRIES } from "@/lib/constants";
import { errorText } from "@/lib/data/adapter";
import type { Guest } from "@/lib/types";
import { createRow, updateRow, useApp } from "@/store/app";
import { useCan, useLang, useT } from "@/store/hooks";
import { phoneDigits } from "./guest-stats";

const PHONE = /^\+?\d[\d\s()-]{6,18}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Add or edit a guest. `guest === null` creates a new record. */
export function GuestFormDialog({
  open,
  guest,
  onClose,
  onSaved,
}: {
  open: boolean;
  guest: Guest | null;
  onClose: () => void;
  onSaved?: (guest: Guest) => void;
}) {
  const t = useT();
  const [saving, setSaving] = React.useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && !saving && onClose()}
      size="md"
      title={guest ? t("Edit guest", "Sunting tetamu") : t("Add guest", "Tambah tetamu")}
      description={t("Contact details are personal data — collect only what you need.", "Maklumat hubungan ialah data peribadi — kumpul hanya yang perlu.")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t("Cancel", "Batal")}
          </Button>
          <Button type="submit" form="guest-form" loading={saving}>
            {guest ? t("Save changes", "Simpan perubahan") : t("Add guest", "Tambah tetamu")}
          </Button>
        </>
      }
    >
      <GuestFormBody key={guest?.id ?? "new"} guest={guest} onClose={onClose} onSaved={onSaved} setSaving={setSaving} />
    </Dialog>
  );
}

/** Mounted only while the dialog is open, so every opening starts from the guest's saved values. */
function GuestFormBody({
  guest,
  onClose,
  onSaved,
  setSaving,
}: {
  guest: Guest | null;
  onClose: () => void;
  onSaved?: (guest: Guest) => void;
  setSaving: (saving: boolean) => void;
}) {
  const t = useT();
  const lang = useLang();
  const guests = useApp((s) => s.guests);
  const canNotes = useCan("guests.manage");
  const [name, setName] = React.useState(guest?.full_name ?? "");
  const [phone, setPhone] = React.useState(guest?.phone ?? "");
  const [email, setEmail] = React.useState(guest?.email ?? "");
  const [country, setCountry] = React.useState(guest?.country && COUNTRIES.includes(guest.country) ? guest.country : guest ? "Other" : "Malaysia");
  const [preferences, setPreferences] = React.useState(guest?.preferences ?? "");
  const [notes, setNotes] = React.useState(guest?.notes ?? "");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState("");

  const digits = phoneDigits(phone);
  const duplicate = digits.length >= 8 ? guests.find((g) => g.id !== guest?.id && phoneDigits(g.phone) === digits) : undefined;

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e: Record<string, string> = {};
    const fullName = name.trim().replace(/\s+/g, " ");
    const ph = phone.trim();
    const em = email.trim();
    if (fullName.length < 2) e.name = t("Enter the guest's full name.", "Masukkan nama penuh tetamu.");
    if (!ph && !em) e.phone = t("Add a phone number or an e-mail address.", "Tambah nombor telefon atau alamat e-mel.");
    else if (ph && !PHONE.test(ph)) e.phone = t("Enter a valid phone number, e.g. +60 12-345 6789.", "Masukkan nombor telefon yang sah, cth. +60 12-345 6789.");
    if (em && !EMAIL.test(em)) e.email = t("Enter a valid e-mail address.", "Masukkan alamat e-mel yang sah.");
    if (!COUNTRIES.includes(country)) e.country = t("Choose a country.", "Pilih negara.");
    setErrors(e);
    if (Object.keys(e).length) return;

    setSaving(true);
    setFormError("");
    try {
      const row = {
        full_name: fullName,
        phone: ph,
        email: em.toLowerCase(),
        country,
        preferences: preferences.trim(),
        notes: canNotes ? notes.trim() : (guest?.notes ?? ""),
      };
      const saved = guest ? await updateRow("guests", guest.id, row) : await createRow("guests", row);
      toast.success(guest ? t("Guest updated", "Tetamu dikemas kini") : t("Guest added", "Tetamu ditambah"), { description: saved.full_name });
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setFormError(errorText(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const clear = (key: string) => setErrors((prev) => (prev[key] ? { ...prev, [key]: "" } : prev));

  return (
    <form id="guest-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label={t("Full name", "Nama penuh")} required error={errors.name} htmlFor="guest-name" className="sm:col-span-2">
        <Input
          id="guest-name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            clear("name");
          }}
          aria-invalid={!!errors.name}
          autoComplete="off"
          autoFocus
          maxLength={120}
        />
      </Field>
      <Field
        label={t("Phone number", "Nombor telefon")}
        error={errors.phone}
        htmlFor="guest-phone"
        hint={
          duplicate
            ? undefined
            : t("Include the country code so WhatsApp links work.", "Sertakan kod negara supaya pautan WhatsApp berfungsi.")
        }
      >
        <Input
          id="guest-phone"
          type="tel"
          inputMode="tel"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            clear("phone");
          }}
          aria-invalid={!!errors.phone}
          placeholder="+60 12-345 6789"
          autoComplete="off"
          maxLength={24}
        />
        {duplicate && !errors.phone && (
          <p className="flex items-start gap-1.5 text-xs font-medium text-warning-ink duration-200 animate-in fade-in slide-in-from-top-1">
            <Info className="mt-px size-3.5 shrink-0" />
            {t(`${duplicate.full_name} already uses this number.`, `${duplicate.full_name} sudah menggunakan nombor ini.`)}
          </p>
        )}
      </Field>
      <Field label={t("E-mail", "E-mel")} error={errors.email} htmlFor="guest-email">
        <Input
          id="guest-email"
          type="email"
          inputMode="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            clear("email");
            clear("phone");
          }}
          aria-invalid={!!errors.email}
          placeholder="nama@contoh.com"
          autoComplete="off"
          maxLength={160}
        />
      </Field>
      <Field label={t("Country", "Negara")} required error={errors.country} className="sm:col-span-2">
        <Select
          value={country}
          onValueChange={(v) => {
            setCountry(v);
            clear("country");
          }}
          options={COUNTRIES.map((c) => ({ value: c, label: c === "Other" ? t("Other", "Lain-lain") : c }))}
          invalid={!!errors.country}
          aria-label={t("Country", "Negara")}
        />
      </Field>
      <Field
        label={t("Special preferences", "Keutamaan khas")}
        className="sm:col-span-2"
        hint={t("E.g. ground-floor room, halal kitchen, baby cot, late check-in.", "Cth. bilik tingkat bawah, dapur halal, katil bayi, daftar masuk lewat.")}
      >
        <Textarea rows={2} value={preferences} onChange={(e) => setPreferences(e.target.value)} maxLength={600} />
      </Field>
      {canNotes && (
        <Field label={t("Internal notes", "Nota dalaman")} className="sm:col-span-2" hint={t("Only your team sees this.", "Hanya pasukan anda yang melihatnya.")}>
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
        </Field>
      )}
      {formError && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2.5 text-[13px] text-danger-ink sm:col-span-2">
          {formError}
        </p>
      )}
    </form>
  );
}
