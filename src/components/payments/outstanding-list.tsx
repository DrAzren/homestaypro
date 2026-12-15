"use client";

import { Banknote } from "lucide-react";
import * as React from "react";
import { BookingStatusBadge } from "@/components/bookings/badges";
import { ProgressBar } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Avatar, Badge, Table, Td, Th, Tr } from "@/components/ui/display";
import type { OutstandingRow } from "@/lib/calc/finance";
import type { Tone } from "@/lib/constants";
import { diffDays } from "@/lib/dates";
import { fmtDate, money } from "@/lib/format";
import type { Guest, ISODate, Property } from "@/lib/types";
import { useCan, useT, type TFn } from "@/store/hooks";
import { ui } from "@/store/ui";

export interface Urgency {
  /** 0 = overdue (guest has left), 1 = in-house, 2 = arriving */
  rank: 0 | 1 | 2;
  days: number;
  tone: Tone;
  label: string;
}

/** How pressing a balance is: guests who already left come first, then guests in-house, then upcoming arrivals. */
export function urgencyOf(row: OutstandingRow, now: ISODate, t: TFn): Urgency {
  const b = row.booking;
  if (b.status === "checked_out" || b.check_out <= now) {
    const days = Math.max(0, diffDays(b.check_out, now));
    return {
      rank: 0,
      days,
      tone: "danger",
      label: days === 0 ? t("Overdue · left today", "Tertunggak · keluar hari ini") : t(`Overdue · left ${days}d ago`, `Tertunggak · keluar ${days}h lalu`),
    };
  }
  if (b.status === "checked_in" || b.check_in <= now) {
    return { rank: 1, days: 0, tone: "warning", label: b.check_in === now ? t("Arriving today", "Tiba hari ini") : t("In-house now", "Sedang menginap") };
  }
  const days = diffDays(now, b.check_in);
  return { rank: 2, days, tone: "neutral", label: days === 1 ? t("Due on arrival · tomorrow", "Bayar semasa tiba · esok") : t(`Due on arrival · in ${days}d`, `Bayar semasa tiba · ${days}h lagi`) };
}

export interface OutstandingItem extends OutstandingRow {
  urgency: Urgency;
  guest: Guest | undefined;
  property: Property | undefined;
}

/** Bookings that still have a balance, most urgent first. */
export function OutstandingList({ items }: { items: OutstandingItem[] }) {
  const t = useT();
  const canManage = useCan("payments.manage");

  const action = (item: OutstandingItem) =>
    canManage ? (
      <Button
        size="sm"
        variant={item.urgency.rank === 0 ? "primary" : "soft"}
        onClick={(e) => {
          e.stopPropagation();
          ui.recordPayment(item.booking.id);
        }}
      >
        <Banknote /> {t("Record payment", "Rekod bayaran")}
      </Button>
    ) : null;

  const paidPct = (item: OutstandingItem) => (item.summary.total > 0 ? (item.summary.net / item.summary.total) * 100 : 0);

  return (
    <>
      <div className="hidden xl:block">
        <Table>
          <thead>
            <tr>
              <Th>{t("Guest", "Tetamu")}</Th>
              <Th>{t("Stay", "Penginapan")}</Th>
              <Th className="w-44">{t("Paid of total", "Dibayar daripada jumlah")}</Th>
              <Th className="text-right">{t("Outstanding", "Tertunggak")}</Th>
              <Th className="hidden 2xl:table-cell">{t("Urgency", "Keutamaan")}</Th>
              <Th aria-label={t("Actions", "Tindakan")} />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const b = item.booking;
              return (
                <Tr key={b.id} clickable onClick={() => ui.openBooking(b.id)} data-outstanding-row={b.id}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <Avatar name={item.guest?.full_name ?? "?"} size={34} />
                      <div className="min-w-0">
                        <p className="max-w-[200px] truncate font-medium text-ink">{item.guest?.full_name ?? "—"}</p>
                        <p className="tabular max-w-[210px] truncate text-xs text-muted">
                          {b.reference} · {item.property?.name ?? "—"}
                        </p>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <p className="tabular whitespace-nowrap text-[13px] text-ink-2">
                      {fmtDate(b.check_in)} – {fmtDate(b.check_out)}
                    </p>
                    <div className="mt-1 hidden 2xl:block">
                      <BookingStatusBadge status={b.status} />
                    </div>
                    <div className="mt-1 2xl:hidden">
                      <Badge tone={item.urgency.tone} dot>
                        {item.urgency.label}
                      </Badge>
                    </div>
                  </Td>
                  <Td>
                    <p className="tabular mb-1 whitespace-nowrap text-xs text-ink-2">
                      {money(item.summary.net, { decimals: false })} <span className="text-muted">/ {money(item.summary.total, { decimals: false })}</span>
                    </p>
                    <ProgressBar value={paidPct(item)} color="var(--color-success)" className="h-1.5" label={t("Share of the booking paid", "Bahagian tempahan yang dibayar")} />
                  </Td>
                  <Td className="tabular whitespace-nowrap text-right font-semibold text-danger-ink">{money(item.summary.outstanding)}</Td>
                  <Td className="hidden 2xl:table-cell">
                    <Badge tone={item.urgency.tone} dot>
                      {item.urgency.label}
                    </Badge>
                  </Td>
                  <Td className="text-right">{action(item)}</Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      </div>

      <ul className="divide-y divide-line-soft xl:hidden">
        {items.map((item) => {
          const b = item.booking;
          return (
            <li key={b.id} className="px-4 py-3.5" data-outstanding-row={b.id}>
              <button type="button" className="flex w-full items-start gap-3 text-left" onClick={() => ui.openBooking(b.id)}>
                <Avatar name={item.guest?.full_name ?? "?"} size={38} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-medium text-ink">{item.guest?.full_name ?? "—"}</span>
                      <span className="tabular block truncate text-xs text-muted">
                        {b.reference} · {item.property?.name ?? "—"}
                      </span>
                    </span>
                    <span className="tabular shrink-0 text-[15px] font-semibold text-danger-ink">{money(item.summary.outstanding)}</span>
                  </span>
                  <span className="tabular mt-1 block text-xs text-ink-2">
                    {fmtDate(b.check_in)} – {fmtDate(b.check_out)} · {t(`${money(item.summary.net)} of ${money(item.summary.total)} paid`, `${money(item.summary.net)} daripada ${money(item.summary.total)} dibayar`)}
                  </span>
                </span>
              </button>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pl-[50px]">
                <Badge tone={item.urgency.tone} dot>
                  {item.urgency.label}
                </Badge>
                {action(item)}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
