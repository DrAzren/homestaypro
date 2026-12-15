"use client";

import { Sparkles } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { BOOKING_STATUS } from "@/lib/constants";
import { errorText } from "@/lib/data/adapter";
import type { Booking, BookingStatus } from "@/lib/types";
import { deleteBooking, setBookingStatus } from "@/store/actions";
import { useApp } from "@/store/app";
import { useLang, useT } from "@/store/hooks";
import { ui } from "@/store/ui";

export const STATUS_ACTION: Record<BookingStatus, { en: string; ms: string }> = {
  confirmed: { en: "Confirm booking", ms: "Sahkan tempahan" },
  checked_in: { en: "Check in", ms: "Daftar masuk" },
  checked_out: { en: "Check out", ms: "Daftar keluar" },
  cancelled: { en: "Cancel booking", ms: "Batal tempahan" },
  pending: { en: "Move back to pending", ms: "Kembali ke belum sah" },
};

/** Status changes and deletion for a booking, with confirmation and feedback. */
export function useBookingActions() {
  const t = useT();
  const lang = useLang();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const move = React.useCallback(
    async (booking: Booking, status: BookingStatus) => {
      setBusyId(booking.id);
      try {
        const { task } = await setBookingStatus(booking.id, status);
        toast.success(
          t(
            `${booking.reference} marked ${BOOKING_STATUS[status].en.toLowerCase()}`,
            `${booking.reference} ditanda ${BOOKING_STATUS[status].ms.toLowerCase()}`,
          ),
          {
            description: task
              ? t("A cleaning task was created for this property.", "Tugasan pembersihan telah dicipta untuk hartanah ini.")
              : undefined,
            icon: task ? <Sparkles className="size-4 text-royal" /> : undefined,
          },
        );
      } catch (err) {
        toast.error(errorText(err, lang));
      } finally {
        setBusyId(null);
      }
    },
    [t, lang],
  );

  const changeStatus = React.useCallback(
    (booking: Booking, status: BookingStatus) => {
      if (status !== "cancelled") return void move(booking, status);
      ui.confirm({
        title: t(`Cancel booking ${booking.reference}?`, `Batalkan tempahan ${booking.reference}?`),
        description: t(
          "The dates become available again. Payments already recorded are kept — record a refund separately if you return the money.",
          "Tarikh akan tersedia semula. Bayaran yang telah direkod dikekalkan — rekod bayaran balik secara berasingan jika anda memulangkan wang.",
        ),
        confirmLabel: t("Cancel booking", "Batal tempahan"),
        onConfirm: () => move(booking, "cancelled"),
      });
    },
    [move, t],
  );

  const remove = React.useCallback(
    (booking: Booking) => {
      const s = useApp.getState();
      const payments = s.payments.filter((p) => p.booking_id === booking.id).length;
      const hasTask = s.housekeeping_tasks.some((k) => k.booking_id === booking.id);
      ui.confirm({
        title: t(`Delete booking ${booking.reference}?`, `Padam tempahan ${booking.reference}?`),
        description: t(
          `This permanently removes the booking${payments ? `, its ${payments} payment record${payments > 1 ? "s" : ""}` : ""}${hasTask ? " and its cleaning task" : ""}. Reports will no longer include it. To keep the history, cancel the booking instead.`,
          `Ini memadam tempahan secara kekal${payments ? `, ${payments} rekod bayarannya` : ""}${hasTask ? " dan tugasan pembersihannya" : ""}. Laporan tidak lagi merangkuminya. Untuk mengekalkan sejarah, batalkan tempahan sahaja.`,
        ),
        confirmLabel: t("Delete booking", "Padam tempahan"),
        onConfirm: async () => {
          await deleteBooking(booking.id);
          toast.success(t(`Booking ${booking.reference} deleted`, `Tempahan ${booking.reference} dipadam`));
        },
      });
    },
    [t],
  );

  return { busyId, changeStatus, remove };
}
