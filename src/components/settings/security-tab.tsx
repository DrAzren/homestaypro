"use client";

import { Database, Download, EyeOff, KeyRound, LogOut, RotateCcw, ShieldCheck, UsersRound } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { leaveApp } from "@/components/shell/topbar";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { errorText } from "@/lib/data/adapter";
import { today } from "@/lib/dates";
import { getSupabase } from "@/lib/supabase/client";
import { resetDemo, useApp } from "@/store/app";
import { useCan, useLang, useT } from "@/store/hooks";
import { ui } from "@/store/ui";
import { Notice, Section } from "./section";

function PasswordForm() {
  const t = useT();
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (password.length < 8) err.password = t("Use at least 8 characters.", "Gunakan sekurang-kurangnya 8 aksara.");
    if (confirm !== password) err.confirm = t("The two passwords don't match.", "Kedua-dua kata laluan tidak sepadan.");
    setErrors(err);
    if (Object.keys(err).length) return;
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setPassword("");
    setConfirm("");
    toast.success(t("Password changed", "Kata laluan ditukar"));
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label={t("New password", "Kata laluan baharu")} error={errors.password} htmlFor="sec-pw">
        <Input id="sec-pw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!errors.password} />
      </Field>
      <Field label={t("Confirm new password", "Sahkan kata laluan baharu")} error={errors.confirm} htmlFor="sec-pw2">
        <Input id="sec-pw2" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={!!errors.confirm} />
      </Field>
      <div className="flex justify-end sm:col-span-2">
        <Button type="submit" loading={busy} disabled={!password}>
          {t("Change password", "Tukar kata laluan")}
        </Button>
      </div>
    </form>
  );
}

export function SecurityTab() {
  const t = useT();
  const lang = useLang();
  const mode = useApp((s) => s.mode);
  const email = useApp((s) => s.profile?.email ?? "");
  const canExport = useCan("settings.business");
  const [busy, setBusy] = React.useState<string | null>(null);

  const signOutOthers = async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy("others");
    const { error } = await supabase.auth.signOut({ scope: "others" });
    setBusy(null);
    if (error) toast.error(error.message);
    else toast.success(t("Signed out of your other devices", "Log keluar daripada peranti lain anda"));
  };

  const exportData = () => {
    const s = useApp.getState();
    const payload = {
      exported_at: new Date().toISOString(),
      demo_data: s.business?.is_demo ?? false,
      business: s.business,
      properties: s.properties,
      guests: s.guests,
      bookings: s.bookings,
      payments: s.payments,
      expenses: s.expenses,
      income_entries: s.income_entries,
      housekeeping_tasks: s.housekeeping_tasks,
      maintenance_issues: s.maintenance_issues,
      blocked_dates: s.blocked_dates,
      staff: s.staff,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `homestaypro-export-${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(t("Export downloaded", "Eksport dimuat turun"));
  };

  const reset = () =>
    ui.confirm({
      title: t("Reset the demo data?", "Set semula data demo?"),
      description: t("Everything you changed in the demo is discarded and the sample data is regenerated.", "Semua yang anda ubah dalam demo dibuang dan data contoh dijana semula."),
      confirmLabel: t("Reset demo", "Set semula demo"),
      tone: "danger",
      onConfirm: async () => {
        try {
          await resetDemo();
          toast.success(t("Demo data reset", "Data demo diset semula"));
        } catch (e) {
          toast.error(errorText(e, lang));
        }
      },
    });

  const protections = [
    { icon: Database, en: "Account isolation", ms: "Pengasingan akaun", den: "Every record belongs to one business. The database itself (PostgreSQL Row Level Security) refuses to return or change another business's data.", dms: "Setiap rekod dimiliki oleh satu perniagaan. Pangkalan data sendiri (PostgreSQL Row Level Security) enggan memulangkan atau mengubah data perniagaan lain." },
    { icon: UsersRound, en: "Role-based access", ms: "Akses berasaskan peranan", den: "Owner, Admin, Manager and Cleaner each see only what their role needs. Cleaners never see guest details or money.", dms: "Pemilik, Admin, Pengurus dan Pencuci hanya melihat apa yang diperlukan oleh peranan mereka. Pencuci tidak melihat butiran tetamu atau kewangan." },
    { icon: EyeOff, en: "Guest privacy", ms: "Privasi tetamu", den: "Phone numbers and e-mails are masked on screen until someone with permission chooses to reveal them.", dms: "Nombor telefon dan e-mel disembunyikan pada skrin sehingga seseorang yang berkebenaran memilih untuk memaparkannya." },
    { icon: ShieldCheck, en: "Honest payment records", ms: "Rekod bayaran yang jujur", den: "A payment is shown as verified only after an owner or admin confirms it. No card details are stored.", dms: "Bayaran dipaparkan sebagai disahkan hanya selepas pemilik atau admin mengesahkannya. Tiada butiran kad disimpan." },
  ];

  return (
    <>
      <Section title={t("Sign-in", "Log masuk")} description={mode === "demo" ? t("You're exploring the demo account — there is no login.", "Anda sedang meneroka akaun demo — tiada log masuk.") : email}>
        {mode === "demo" ? (
          <div className="space-y-4">
            <Notice>
              {t(
                "The demo runs entirely in this browser. Its sample data is stored on this device only and is never sent to a server. Create an account to keep real records.",
                "Demo berjalan sepenuhnya dalam pelayar ini. Data contohnya disimpan pada peranti ini sahaja dan tidak dihantar ke pelayan. Cipta akaun untuk menyimpan rekod sebenar.",
              )}
            </Notice>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={reset}>
                <RotateCcw className="size-4" />
                {t("Reset demo data", "Set semula data demo")}
              </Button>
              <Button variant="secondary" onClick={() => void leaveApp()}>
                <LogOut className="size-4" />
                {t("Leave the demo", "Keluar dari demo")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <p className="mb-3 flex items-center gap-2 text-sm font-medium text-ink">
                <KeyRound className="size-4 text-muted" />
                {t("Change password", "Tukar kata laluan")}
              </p>
              <PasswordForm />
            </div>
            <div className="flex flex-wrap gap-2 border-t border-line-soft pt-5">
              <Button variant="secondary" onClick={signOutOthers} loading={busy === "others"}>
                {t("Sign out of other devices", "Log keluar daripada peranti lain")}
              </Button>
              <Button variant="danger-soft" onClick={() => void leaveApp()}>
                <LogOut className="size-4" />
                {t("Sign out", "Log keluar")}
              </Button>
            </div>
          </div>
        )}
      </Section>

      <Section title={t("How your data is protected", "Cara data anda dilindungi")}>
        <ul className="grid gap-4 sm:grid-cols-2">
          {protections.map((p) => (
            <li key={p.en} className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-success-soft text-success">
                <p.icon className="size-[18px]" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{t(p.en, p.ms)}</p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{t(p.den, p.dms)}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      {canExport && (
        <Section title={t("Your data", "Data anda")} description={t("Download everything in this account as a JSON file. It contains guest contact details — keep it safe.", "Muat turun semua dalam akaun ini sebagai fail JSON. Ia mengandungi maklumat hubungan tetamu — simpan dengan selamat.")}>
          <Button variant="secondary" onClick={exportData}>
            <Download className="size-4" />
            {t("Export account data", "Eksport data akaun")}
          </Button>
        </Section>
      )}
    </>
  );
}
