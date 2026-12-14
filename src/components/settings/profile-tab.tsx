"use client";

import { Check } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Avatar, Badge } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form";
import { ROLE } from "@/lib/constants";
import { errorText } from "@/lib/data/adapter";
import { TIMEZONE, today } from "@/lib/dates";
import { fmtDate, money } from "@/lib/format";
import type { Lang } from "@/lib/types";
import { cn } from "@/lib/utils";
import { saveProfile, useApp } from "@/store/app";
import { useLang, useRole, useT } from "@/store/hooks";
import { useUi } from "@/store/ui";
import { Section } from "./section";

export function ProfileTab() {
  const t = useT();
  const lang = useLang();
  const role = useRole();
  const profile = useApp((s) => s.profile);
  const [fullName, setFullName] = React.useState(profile?.full_name ?? "");
  const [phone, setPhone] = React.useState(profile?.phone ?? "");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  if (!profile) return null;

  const dirty = fullName !== profile.full_name || phone !== profile.phone;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (fullName.trim().length < 2) err.fullName = t("Enter your name.", "Masukkan nama anda.");
    if (phone.trim() && !/^\+?[\d\s-]{7,16}$/.test(phone.trim())) err.phone = t("Enter a valid phone number, e.g. +60 12-345 6789.", "Masukkan nombor telefon yang sah, cth. +60 12-345 6789.");
    setErrors(err);
    if (Object.keys(err).length) return;
    setBusy(true);
    try {
      await saveProfile({ full_name: fullName.trim(), phone: phone.trim(), language: lang });
      toast.success(t("Profile saved", "Profil disimpan"));
    } catch (e2) {
      toast.error(errorText(e2, lang));
    } finally {
      setBusy(false);
    }
  };

  const setLanguage = async (next: Lang) => {
    useUi.setState({ lang: next });
    try {
      await saveProfile({ language: next });
    } catch {
      /* the interface language is still switched on this device */
    }
    toast.success(next === "ms" ? "Bahasa ditukar kepada Bahasa Melayu" : "Language changed to English");
  };

  return (
    <>
      <Section title={t("Your profile", "Profil anda")} description={t("How you appear to your team.", "Cara anda dipaparkan kepada pasukan anda.")}>
        <form onSubmit={save} noValidate>
          <div className="mb-5 flex items-center gap-4">
            <Avatar name={fullName || profile.email || "?"} size={56} />
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink">{fullName || "—"}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-muted">
                <Badge tone="royal">{t(ROLE[role])}</Badge>
                <span className="truncate">{t(ROLE[role].desc)}</span>
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Full name", "Nama penuh")} error={errors.fullName} required htmlFor="pf-name">
              <Input id="pf-name" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" aria-invalid={!!errors.fullName} />
            </Field>
            <Field label={t("Phone", "Telefon")} error={errors.phone} htmlFor="pf-phone">
              <Input id="pf-phone" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" inputMode="tel" placeholder="+60 12-345 6789" aria-invalid={!!errors.phone} />
            </Field>
            <Field label={t("E-mail (sign-in)", "E-mel (log masuk)")} hint={t("Your sign-in address can't be changed here.", "Alamat log masuk anda tidak boleh ditukar di sini.")} className="sm:col-span-2" htmlFor="pf-email">
              <Input id="pf-email" value={profile.email} readOnly disabled />
            </Field>
          </div>
          <div className="mt-5 flex justify-end">
            <Button type="submit" loading={busy} disabled={!dirty}>
              {t("Save changes", "Simpan perubahan")}
            </Button>
          </div>
        </form>
      </Section>

      <Section title={t("Language & region", "Bahasa & rantau")} description={t("HomestayPro is built for Malaysia.", "HomestayPro dibina untuk Malaysia.")}>
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t("Language", "Bahasa")}>
          {(
            [
              { id: "ms", name: "Bahasa Melayu", sample: "Selamat datang ke HomestayPro" },
              { id: "en", name: "English", sample: "Welcome to HomestayPro" },
            ] as const
          ).map((l) => {
            const on = lang === l.id;
            return (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => !on && void setLanguage(l.id)}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-all duration-200",
                  on ? "border-royal bg-royal-50/70 shadow-[0_0_0_3px_rgb(65_105_225/0.12)]" : "border-line hover:border-royal/40",
                )}
              >
                <span>
                  <span className="block text-sm font-semibold text-ink">{l.name}</span>
                  <span className="mt-0.5 block text-[13px] text-muted">{l.sample}</span>
                </span>
                <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors", on ? "border-royal bg-royal text-white" : "border-line")}>
                  {on && <Check className="size-3.5" strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>
        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
          {[
            { k: t("Currency", "Mata wang"), v: `${t("Malaysian Ringgit", "Ringgit Malaysia")} · ${money(1234.5)}` },
            { k: t("Date format", "Format tarikh"), v: `DD/MM/YYYY · ${fmtDate(today())}` },
            { k: t("Time zone", "Zon waktu"), v: TIMEZONE },
          ].map((r) => (
            <div key={r.k} className="rounded-2xl bg-canvas px-4 py-3">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">{r.k}</dt>
              <dd className="mt-0.5 font-medium text-ink">{r.v}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </>
  );
}
