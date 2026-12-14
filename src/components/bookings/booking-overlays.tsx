"use client";

import { BookingFormDialog } from "./booking-form";
import { BookingSheet } from "./booking-sheet";
import { PaymentDialog } from "./payment-dialog";

/**
 * Shared booking overlays, mounted once in the app shell. Any page opens them
 * through the `ui` helpers: ui.openBooking(id), ui.newBooking(draft),
 * ui.editBooking(id), ui.recordPayment(bookingId).
 */
export function BookingOverlays() {
  return (
    <>
      <BookingSheet />
      <BookingFormDialog />
      <PaymentDialog />
    </>
  );
}
