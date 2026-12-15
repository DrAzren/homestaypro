"use client";

import { Ban, CheckCircle2, Eye, LogIn, LogOut, MoreHorizontal, Pencil, Trash2, Undo2, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/overlay";
import { STATUS_FLOW } from "@/lib/constants";
import type { Booking, BookingStatus } from "@/lib/types";
import { useCan, useT } from "@/store/hooks";
import { ui } from "@/store/ui";
import { STATUS_ACTION } from "./use-booking-actions";

const STATUS_ICON: Record<BookingStatus, LucideIcon> = {
  confirmed: CheckCircle2,
  checked_in: LogIn,
  checked_out: LogOut,
  pending: Undo2,
  cancelled: Ban,
};

/** "⋯" menu for one reservation: view, edit, payment, status moves, cancel and delete. */
export function BookingRowMenu({
  booking,
  outstanding,
  onStatus,
  onDelete,
}: {
  booking: Booking;
  outstanding: number;
  onStatus: (booking: Booking, status: BookingStatus) => void;
  onDelete: (booking: Booking) => void;
}) {
  const t = useT();
  const canManage = useCan("bookings.manage");
  const canPay = useCan("payments.manage");
  const moves = STATUS_FLOW[booking.status].filter((s) => s !== "cancelled");
  const canCancel = STATUS_FLOW[booking.status].includes("cancelled");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t(`Actions for ${booking.reference}`, `Tindakan untuk ${booking.reference}`)}
        onClick={(e) => e.stopPropagation()}
        className="flex size-9 items-center justify-center rounded-[10px] text-muted outline-none transition-colors hover:bg-navy/5 hover:text-ink focus-visible:ring-2 focus-visible:ring-royal/40 data-[state=open]:bg-navy/5 data-[state=open]:text-ink"
      >
        <MoreHorizontal className="size-[18px]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onSelect={() => ui.openBooking(booking.id)}>
          <Eye /> {t("View details", "Lihat butiran")}
        </DropdownMenuItem>
        {canManage && (
          <DropdownMenuItem onSelect={() => ui.editBooking(booking.id)}>
            <Pencil /> {t("Edit booking", "Sunting tempahan")}
          </DropdownMenuItem>
        )}
        {canPay && outstanding > 0 && (
          <DropdownMenuItem onSelect={() => ui.recordPayment(booking.id)}>
            <Wallet /> {t("Record payment", "Rekod bayaran")}
          </DropdownMenuItem>
        )}
        {canManage && moves.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>{t("Change status", "Tukar status")}</DropdownMenuLabel>
            {moves.map((s) => {
              const Icon = STATUS_ICON[s];
              return (
                <DropdownMenuItem key={s} onSelect={() => onStatus(booking, s)}>
                  <Icon /> {t(STATUS_ACTION[s])}
                </DropdownMenuItem>
              );
            })}
          </>
        )}
        {canManage && (
          <>
            <DropdownMenuSeparator />
            {canCancel && (
              <DropdownMenuItem onSelect={() => onStatus(booking, "cancelled")}>
                <Ban /> {t("Cancel booking", "Batal tempahan")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem tone="danger" onSelect={() => onDelete(booking)}>
              <Trash2 /> {t("Delete booking", "Padam tempahan")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
