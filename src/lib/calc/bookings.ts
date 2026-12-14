import { OCCUPYING } from "../constants";
import { addDays, diffDays, eachDay, rangesOverlap, weekday } from "../dates";
import { round2 } from "../format";
import { holidayName } from "../holidays";
import type { BlockedDate, Booking, ISODate, Payment, PaymentStatus, Property } from "../types";

export function nights(b: Pick<Booking, "check_in" | "check_out">): number {
  return Math.max(0, diffDays(b.check_in, b.check_out));
}

export type RateKind = "weekday" | "weekend" | "holiday";

/** Which nightly rate applies to the night starting on `d`. Friday and Saturday nights are weekend nights. */
export function rateKind(d: ISODate): RateKind {
  if (holidayName(d) || holidayName(addDays(d, 1))) return "holiday";
  const wd = weekday(d);
  return wd === 5 || wd === 6 ? "weekend" : "weekday";
}

export interface Quote {
  nights: number;
  breakdown: { kind: RateKind; nights: number; rate: number; amount: number }[];
  accommodation: number;
  cleaning_fee: number;
  total: number;
}

/** Price a stay from the property's weekday / weekend / public-holiday rates. */
export function quoteStay(
  property: Pick<Property, "weekday_price" | "weekend_price" | "holiday_price" | "cleaning_fee">,
  checkIn: ISODate,
  checkOut: ISODate,
): Quote {
  const n = Math.max(0, diffDays(checkIn, checkOut));
  const counts: Record<RateKind, number> = { weekday: 0, weekend: 0, holiday: 0 };
  if (n > 0) for (const d of eachDay(checkIn, addDays(checkOut, -1))) counts[rateKind(d)]++;
  const rates: Record<RateKind, number> = {
    weekday: property.weekday_price,
    weekend: property.weekend_price,
    holiday: property.holiday_price,
  };
  const breakdown = (["weekday", "weekend", "holiday"] as RateKind[])
    .filter((k) => counts[k] > 0)
    .map((k) => ({ kind: k, nights: counts[k], rate: rates[k], amount: round2(counts[k] * rates[k]) }));
  const accommodation = round2(breakdown.reduce((s, r) => s + r.amount, 0));
  const cleaning_fee = n > 0 ? property.cleaning_fee : 0;
  return { nights: n, breakdown, accommodation, cleaning_fee, total: round2(accommodation + cleaning_fee) };
}

export function bookingTotal(b: Pick<Booking, "accommodation_amount" | "cleaning_fee" | "extra_charges">): number {
  return round2((b.accommodation_amount || 0) + (b.cleaning_fee || 0) + (b.extra_charges || 0));
}

export type Conflict =
  | { type: "booking"; booking: Booking }
  | { type: "blocked"; block: BlockedDate };

/**
 * Find anything that already holds the property for the requested nights.
 * Only bookings in an occupying status (confirmed, checked-in, checked-out)
 * and blocked dates count; pending enquiries and cancellations do not.
 */
export function findConflicts(
  candidate: { id?: string; property_id: string; check_in: ISODate; check_out: ISODate },
  bookings: readonly Booking[],
  blocks: readonly BlockedDate[] = [],
): Conflict[] {
  const out: Conflict[] = [];
  for (const b of bookings) {
    if (b.id === candidate.id || b.property_id !== candidate.property_id) continue;
    if (!OCCUPYING.includes(b.status)) continue;
    if (rangesOverlap(candidate.check_in, candidate.check_out, b.check_in, b.check_out)) {
      out.push({ type: "booking", booking: b });
    }
  }
  for (const k of blocks) {
    if (k.property_id !== candidate.property_id) continue;
    if (rangesOverlap(candidate.check_in, candidate.check_out, k.start_date, k.end_date)) {
      out.push({ type: "blocked", block: k });
    }
  }
  return out;
}

export interface PaymentSummary {
  total: number;
  paid: number;
  refunded: number;
  /** paid − refunded */
  net: number;
  outstanding: number;
  status: PaymentStatus;
  unverified: number;
}

/** Derive the payment position of a booking from its recorded payments. */
export function paymentSummary(booking: Booking, payments: readonly Payment[]): PaymentSummary {
  let paid = 0;
  let refunded = 0;
  let unverified = 0;
  for (const p of payments) {
    if (p.booking_id !== booking.id) continue;
    if (p.type === "refund") refunded += p.amount;
    else paid += p.amount;
    if (!p.verified) unverified++;
  }
  paid = round2(paid);
  refunded = round2(refunded);
  const net = round2(paid - refunded);
  const total = booking.total_amount;
  const cancelled = booking.status === "cancelled";
  const outstanding = cancelled ? 0 : round2(Math.max(0, total - net));
  let status: PaymentStatus;
  if (refunded > 0 && net <= 0.004) status = "refunded";
  else if (net <= 0.004) status = "unpaid";
  else if (net + 0.004 >= total) status = "paid";
  else status = "partial";
  return { total, paid, refunded, net, outstanding, status, unverified };
}

/** Index payments by booking for repeated lookups. */
export function paymentsByBooking(payments: readonly Payment[]): Map<string, Payment[]> {
  const map = new Map<string, Payment[]>();
  for (const p of payments) {
    const list = map.get(p.booking_id);
    if (list) list.push(p);
    else map.set(p.booking_id, [p]);
  }
  return map;
}

export function makeReference(seq: number, date: ISODate): string {
  return `HP-${date.slice(2, 4)}${date.slice(5, 7)}-${String(seq).padStart(4, "0")}`;
}
