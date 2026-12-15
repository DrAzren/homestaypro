import { nights, paymentsByBooking, paymentSummary } from "@/lib/calc/bookings";
import { round2 } from "@/lib/format";
import type { Booking, Guest, ISODate, Payment } from "@/lib/types";

/** Everything shown about a guest that is derived from stored bookings and payments — nothing here is saved. */
export interface GuestStats {
  guest: Guest;
  /** All bookings, newest stay first */
  bookings: Booking[];
  /** Non-cancelled bookings */
  stays: number;
  cancelled: number;
  nights: number;
  /** Money actually received from this guest, net of refunds */
  spent: number;
  /** Still owed on confirmed, in-house and completed stays */
  outstanding: number;
  /** Most recent arrival that has already happened */
  lastVisit: ISODate | null;
  /** Next confirmed or pending arrival */
  nextStay: ISODate | null;
  /** Two or more non-cancelled stays */
  repeat: boolean;
}

export const REPEAT_THRESHOLD = 2;

export function guestStats(
  guests: readonly Guest[],
  bookings: readonly Booking[],
  payments: readonly Payment[],
  now: ISODate,
): GuestStats[] {
  const byGuest = new Map<string, Booking[]>();
  for (const b of bookings) {
    const list = byGuest.get(b.guest_id);
    if (list) list.push(b);
    else byGuest.set(b.guest_id, [b]);
  }
  const pays = paymentsByBooking(payments);
  return guests.map((guest) => {
    const list = [...(byGuest.get(guest.id) ?? [])].sort((a, b) => (a.check_in < b.check_in ? 1 : -1));
    let stays = 0;
    let cancelled = 0;
    let totalNights = 0;
    let spent = 0;
    let outstanding = 0;
    let lastVisit: ISODate | null = null;
    let nextStay: ISODate | null = null;
    for (const b of list) {
      const sum = paymentSummary(b, pays.get(b.id) ?? []);
      spent += sum.net;
      if (b.status === "cancelled") {
        cancelled++;
        continue;
      }
      stays++;
      totalNights += nights(b);
      if (b.status !== "pending") outstanding += sum.outstanding;
      const arrived = b.status === "checked_in" || b.status === "checked_out" || (b.status === "confirmed" && b.check_in <= now);
      if (arrived && b.check_in <= now) {
        if (!lastVisit || b.check_in > lastVisit) lastVisit = b.check_in;
      } else if (b.check_in > now) {
        if (!nextStay || b.check_in < nextStay) nextStay = b.check_in;
      }
    }
    return {
      guest,
      bookings: list,
      stays,
      cancelled,
      nights: totalNights,
      spent: round2(spent),
      outstanding: round2(outstanding),
      lastVisit,
      nextStay,
      repeat: stays >= REPEAT_THRESHOLD,
    };
  });
}

/** Digits only, for wa.me links and duplicate checks. */
export const phoneDigits = (phone: string) => phone.replace(/\D/g, "");
