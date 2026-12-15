"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DemoTag } from "@/components/ui/display";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { MY_STATES } from "@/lib/constants";
import { errorText } from "@/lib/data/adapter";
import { saveBusiness, useApp } from "@/store/app";
import { useLang, useT } from "@/store/hooks";
import { Section } from "./section";

export function BusinessTab() {
  const t = useT();
  const lang = useLang();
  const business = useApp((s) => s.business);
  const [form, setForm] = React.useState(() => ({
    name: business?.name ?? "",
    registration_no: business?.registration_no ?? "",
    phone: business?.phone ?? "",
    email: business?.email ?? "",
    address: business?.address ?? "",
    city: business?.city ?? "",
    state: business?.state ?? "",
  }));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  if (!business) return null;

  const set = <K extends keyof typeof form>(key: K, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const dirty = (Object.keys(form) as (keyof typeof form)[]).some((k) => form[k] !== business[k]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (form.name.trim().length < 2) err.name = t("Enter the business name.", "Masukkan nama perniagaan.");
    if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) err.email = t("Enter a valid e-mail address.", "Masukkan alamat e-mel yang sah.");
    if (form.phone.trim() && !/^\+?[\d\s-]{7,16}$/.test(form.phone.trim())) err.phone = t("Enter a valid phone number.", "Masukkan nombor telefon yang sah.");
    setErrors(err);
    if (Object.keys(err).length) return;
    setBusy(true);
    try {
      await saveBusiness(Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])));
      toast.success(t("Business profile saved", "Profil perniagaan disimpan"));
    } catch (e2) {
      toast.error(errorText(e2, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title={
        <>
          {t("Business profile", "Profil perniagaan")} {business.is_demo && <DemoTag />}
        </>
      }
      description={t("Shown on receipts and exported reports.", "Dipaparkan pada resit dan laporan yang dieksport.")}
    >
      <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Business name", "Nama perniagaan")} error={errors.name} required htmlFor="bz-name">
          <Input id="bz-name" value={form.name} onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name} />
        </Field>
        <Field label={t("Registration no. (SSM)", "No. pendaftaran (SSM)")} htmlFor="bz-reg">
          <Input id="bz-reg" value={form.registration_no} onChange={(e) => set("registration_no", e.target.value)} placeholder="202301012345" />
        </Field>
        <Field label={t("Phone", "Telefon")} error={errors.phone} htmlFor="bz-phone">
          <Input id="bz-phone" value={form.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" aria-invalid={!!errors.phone} />
        </Field>
        <Field label={t("E-mail", "E-mel")} error={errors.email} htmlFor="bz-email">
          <Input id="bz-email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} aria-invalid={!!errors.email} />
        </Field>
        <Field label={t("Address", "Alamat")} className="sm:col-span-2" htmlFor="bz-address">
          <Textarea id="bz-address" rows={2} value={form.address} onChange={(e) => set("address", e.target.value)} />
        </Field>
        <Field label={t("City", "Bandar")} htmlFor="bz-city">
          <Input id="bz-city" value={form.city} onChange={(e) => set("city", e.target.value)} />
        </Field>
        <Field label={t("State", "Negeri")}>
          <Select value={form.state || undefined} onValueChange={(v) => set("state", v)} options={MY_STATES.map((s) => ({ value: s, label: s }))} placeholder={t("Choose a state", "Pilih negeri")} aria-label={t("State", "Negeri")} />
        </Field>
        <div className="flex justify-end sm:col-span-2">
          <Button type="submit" loading={busy} disabled={!dirty}>
            {t("Save changes", "Simpan perubahan")}
          </Button>
        </div>
      </form>
    </Section>
  );
}
