"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ID, ISODate, Lang, Period, PeriodPreset, Role } from "@/lib/types";

export interface BookingDraft {
  property_id?: ID;
  guest_id?: ID;
  check_in?: ISODate;
  check_out?: ISODate;
}

export interface ConfirmRequest {
  title: string;
  description?: string;
  confirmLabel?: string;
  tone?: "danger" | "default";
  onConfirm: () => void | Promise<void>;
}

interface UiState {
  /* persisted preferences */
  lang: Lang;
  propertyId: ID | "all";
  preset: PeriodPreset;
  custom: Period | null;
  sidebarCollapsed: boolean;
  /** Demo only: preview the app as another role. */
  viewAs: Role | null;

  /* transient */
  mobileNavOpen: boolean;
  searchOpen: boolean;
  /** Booking detail drawer */
  bookingId: ID | null;
  /** Booking form: `{ id }` edits, `{ draft }` creates */
  bookingForm: { id?: ID; draft?: BookingDraft } | null;
  /** Record-payment dialog for a booking */
  paymentFor: { bookingId: ID; paymentId?: ID; refund?: boolean } | null;
  confirm: ConfirmRequest | null;

  set: (patch: Partial<UiState>) => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      lang: "en",
      propertyId: "all",
      preset: "month",
      custom: null,
      sidebarCollapsed: false,
      viewAs: null,
      mobileNavOpen: false,
      searchOpen: false,
      bookingId: null,
      bookingForm: null,
      paymentFor: null,
      confirm: null,
      set: (patch) => set(patch),
    }),
    {
      name: "homestaypro:ui",
      // Rehydrated after mount (see Providers) so server and first client render agree.
      skipHydration: true,
      partialize: (s) => ({
        lang: s.lang,
        propertyId: s.propertyId,
        preset: s.preset,
        custom: s.custom,
        sidebarCollapsed: s.sidebarCollapsed,
        viewAs: s.viewAs,
      }),
    },
  ),
);

/** Imperative helpers so any component can open the shared overlays. */
export const ui = {
  openBooking: (bookingId: ID) => useUi.setState({ bookingId }),
  closeBooking: () => useUi.setState({ bookingId: null }),
  newBooking: (draft: BookingDraft = {}) => useUi.setState({ bookingForm: { draft } }),
  editBooking: (id: ID) => useUi.setState({ bookingForm: { id } }),
  closeBookingForm: () => useUi.setState({ bookingForm: null }),
  recordPayment: (bookingId: ID, opts: { paymentId?: ID; refund?: boolean } = {}) =>
    useUi.setState({ paymentFor: { bookingId, ...opts } }),
  closePayment: () => useUi.setState({ paymentFor: null }),
  confirm: (request: ConfirmRequest) => useUi.setState({ confirm: request }),
};
