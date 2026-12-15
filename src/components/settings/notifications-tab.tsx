"use client";

import { toast } from "sonner";
import { Switch } from "@/components/ui/form";
import { errorText } from "@/lib/data/adapter";
import type { NotificationPrefs } from "@/lib/types";
import { saveBusiness, useApp } from "@/store/app";
import { useLang, useT } from "@/store/hooks";
import { Notice, Section } from "./section";

const EVENTS: { key: keyof NotificationPrefs; en: string; ms: string; den: string; dms: string }[] = [
  { key: "new_booking", en: "New booking", ms: "Tempahan baharu", den: "When a reservation is created.", dms: "Apabila tempahan dicipta." },
  { key: "check_in_reminder", en: "Check-in reminder", ms: "Peringatan daftar masuk", den: "The day before a guest arrives.", dms: "Sehari sebelum tetamu tiba." },
  { key: "payment_received", en: "Payment recorded", ms: "Bayaran direkodkan", den: "When a payment or deposit is recorded.", dms: "Apabila bayaran atau deposit direkodkan." },
  { key: "payment_overdue", en: "Balance overdue", ms: "Baki tertunggak", den: "When a stay starts with a balance still unpaid.", dms: "Apabila penginapan bermula dengan baki belum dibayar." },
  { key: "housekeeping", en: "Housekeeping", ms: "Pembersihan", den: "When a cleaning task is created or completed.", dms: "Apabila tugasan pembersihan dicipta atau siap." },
  { key: "maintenance", en: "Maintenance", ms: "Penyelenggaraan", den: "When an issue is reported or resolved.", dms: "Apabila isu dilaporkan atau diselesaikan." },
  { key: "weekly_summary", en: "Weekly summary", ms: "Ringkasan mingguan", den: "Revenue, occupancy and outstanding payments every Monday.", dms: "Hasil, penghunian dan bayaran tertunggak setiap Isnin." },
];

const CHANNELS: { key: keyof NotificationPrefs; en: string; ms: string }[] = [
  { key: "channel_email", en: "E-mail", ms: "E-mel" },
  { key: "channel_whatsapp", en: "WhatsApp", ms: "WhatsApp" },
];

export function NotificationsTab() {
  const t = useT();
  const lang = useLang();
  const prefs = useApp((s) => s.business?.notification_prefs);
  if (!prefs) return null;

  const toggle = async (key: keyof NotificationPrefs, value: boolean) => {
    try {
      await saveBusiness({ notification_prefs: { ...prefs, [key]: value } });
      toast.success(t("Preference saved", "Pilihan disimpan"));
    } catch (e) {
      toast.error(errorText(e, lang));
    }
  };

  const row = (item: { key: keyof NotificationPrefs; en: string; ms: string; den?: string; dms?: string }) => (
    <li key={item.key} className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{t(item.en, item.ms)}</p>
        {item.den && item.dms && <p className="mt-0.5 text-[13px] text-muted">{t(item.den, item.dms)}</p>}
      </div>
      <Switch checked={prefs[item.key]} onCheckedChange={(v) => void toggle(item.key, v)} aria-label={t(item.en, item.ms)} />
    </li>
  );

  return (
    <>
      <Notice>
        {t(
          "Alerts inside HomestayPro (the bell at the top) work today. Sending by e-mail or WhatsApp is not connected in this version — your choices below are saved and will apply once delivery is switched on.",
          "Makluman dalam HomestayPro (loceng di bahagian atas) sudah berfungsi. Penghantaran melalui e-mel atau WhatsApp belum disambungkan dalam versi ini — pilihan anda di bawah disimpan dan akan digunakan apabila penghantaran dihidupkan.",
        )}
      </Notice>
      <Section title={t("What to be told about", "Perkara untuk dimaklumkan")} description={t("Applies to the whole business account.", "Terpakai untuk seluruh akaun perniagaan.")}>
        <ul className="divide-y divide-line-soft">{EVENTS.map(row)}</ul>
      </Section>
      <Section title={t("Delivery channels", "Saluran penghantaran")} description={t("Not connected yet — saved for later.", "Belum disambungkan — disimpan untuk kemudian.")}>
        <ul className="divide-y divide-line-soft">{CHANNELS.map(row)}</ul>
      </Section>
    </>
  );
}
