"use client";

import { AlertTriangle, Bell, CreditCard, LogIn, LogOut, ShieldCheck, SprayCan, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { outstandingBalances } from "@/lib/calc/finance";
import type { Tone } from "@/lib/constants";
import { today } from "@/lib/dates";
import { money } from "@/lib/format";
import { can } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useDataset, useRole, useT } from "@/store/hooks";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/overlay";

export interface Notice {
  id: string;
  icon: LucideIcon;
  tone: Tone;
  title: string;
  detail: string;
  href: string;
}

/** Notifications are computed live from the account's records — nothing here is canned. */
export function useNotices(): Notice[] {
  const t = useT();
  const role = useRole();
  const data = useDataset();
  const tasks = useApp((s) => s.housekeeping_tasks);
  const issues = useApp((s) => s.maintenance_issues);
  const payments = data.payments;

  return React.useMemo(() => {
    const now = today();
    const out: Notice[] = [];
    if (can(role, "bookings.view")) {
      const arrivals = data.bookings.filter((b) => b.check_in === now && b.status === "confirmed");
      if (arrivals.length) {
        out.push({
          id: "arrivals",
          icon: LogIn,
          tone: "royal",
          title: t(`${arrivals.length} check-in${arrivals.length > 1 ? "s" : ""} today`, `${arrivals.length} daftar masuk hari ini`),
          detail: t("Guests arriving today are waiting to be checked in.", "Tetamu yang tiba hari ini menunggu untuk didaftar masuk."),
          href: "/bookings?view=arrivals",
        });
      }
      const departures = data.bookings.filter((b) => b.check_out === now && b.status === "checked_in");
      if (departures.length) {
        out.push({
          id: "departures",
          icon: LogOut,
          tone: "navy",
          title: t(`${departures.length} check-out${departures.length > 1 ? "s" : ""} today`, `${departures.length} daftar keluar hari ini`),
          detail: t("Check guests out to create the cleaning task.", "Daftar keluar tetamu untuk mencipta tugasan pembersihan."),
          href: "/bookings?view=departures",
        });
      }
    }
    if (can(role, "payments.view")) {
      const owed = outstandingBalances(data).filter((r) => r.booking.status === "checked_out");
      if (owed.length) {
        out.push({
          id: "overdue",
          icon: CreditCard,
          tone: "danger",
          title: t(`${owed.length} unpaid balance${owed.length > 1 ? "s" : ""} after check-out`, `${owed.length} baki belum dibayar selepas daftar keluar`),
          detail: t(
            `${money(owed.reduce((s, r) => s + r.summary.outstanding, 0))} is still owed by guests who have left.`,
            `${money(owed.reduce((s, r) => s + r.summary.outstanding, 0))} masih terhutang oleh tetamu yang telah keluar.`,
          ),
          href: "/payments?tab=outstanding",
        });
      }
    }
    if (can(role, "payments.verify")) {
      const unverified = payments.filter((p) => !p.verified).length;
      if (unverified) {
        out.push({
          id: "unverified",
          icon: ShieldCheck,
          tone: "warning",
          title: t(`${unverified} payment${unverified > 1 ? "s" : ""} to verify`, `${unverified} bayaran untuk disahkan`),
          detail: t("Recorded payments stay unverified until you confirm the money arrived.", "Bayaran yang direkod kekal belum disahkan sehingga anda mengesahkan wang diterima."),
          href: "/payments?tab=unverified",
        });
      }
    }
    if (can(role, "housekeeping.view")) {
      const due = tasks.filter((k) => k.status !== "completed" && k.due_date <= now);
      if (due.length) {
        out.push({
          id: "cleaning",
          icon: SprayCan,
          tone: "warning",
          title: t(`${due.length} cleaning task${due.length > 1 ? "s" : ""} due`, `${due.length} tugasan pembersihan perlu dibuat`),
          detail: t("Properties waiting to be cleaned before the next guest.", "Hartanah menunggu dibersihkan sebelum tetamu seterusnya."),
          href: "/housekeeping",
        });
      }
    }
    if (can(role, "maintenance.view")) {
      const urgent = issues.filter((m) => m.status !== "resolved" && (m.priority === "urgent" || m.priority === "high"));
      if (urgent.length) {
        out.push({
          id: "maintenance",
          icon: AlertTriangle,
          tone: "danger",
          title: t(`${urgent.length} high-priority maintenance issue${urgent.length > 1 ? "s" : ""}`, `${urgent.length} isu penyelenggaraan keutamaan tinggi`),
          detail: urgent[0].title,
          href: "/maintenance",
        });
      }
    }
    return out;
  }, [data, tasks, issues, payments, role, t]);
}

const TINT: Record<string, string> = {
  royal: "bg-royal-50 text-royal",
  navy: "bg-navy/8 text-navy",
  danger: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning-ink",
  success: "bg-success-soft text-success",
};

export function NotificationsButton() {
  const t = useT();
  const router = useRouter();
  const notices = useNotices();
  const [open, setOpen] = React.useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t(`Notifications (${notices.length})`, `Pemberitahuan (${notices.length})`)}
          className="relative flex size-10 items-center justify-center rounded-[12px] text-ink-2 transition-colors hover:bg-navy/5 hover:text-ink"
        >
          <Bell className={cn("size-[18px] transition-transform duration-300", open && "rotate-12")} />
          {notices.length > 0 && (
            <span className="absolute right-2 top-2 flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-danger opacity-60" />
              <span className="relative inline-flex size-2.5 rounded-full border-2 border-white bg-danger" />
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,380px)] p-0">
        <div className="flex items-center justify-between border-b border-line-soft px-4 py-3">
          <p className="text-sm font-semibold text-ink">{t("Notifications", "Pemberitahuan")}</p>
          <span className="text-xs text-muted">{t("Live from your records", "Terus daripada rekod anda")}</span>
        </div>
        {notices.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-ink">{t("You're all caught up", "Semua sudah selesai")}</p>
            <p className="mt-1 text-xs text-muted">{t("Nothing needs your attention right now.", "Tiada perkara yang memerlukan perhatian anda sekarang.")}</p>
          </div>
        ) : (
          <ul className="max-h-[60vh] overflow-y-auto p-1.5">
            {notices.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    router.push(n.href);
                  }}
                  className="flex w-full items-start gap-3 rounded-[12px] p-2.5 text-left transition-colors hover:bg-royal-50/60"
                >
                  <span className={cn("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[10px]", TINT[n.tone] ?? TINT.royal)}>
                    <n.icon className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">{n.title}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted">{n.detail}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
