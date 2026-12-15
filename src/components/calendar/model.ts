import * as React from "react";
import { OCCUPYING, type Bi } from "@/lib/constants";
import { addDays, diffDays, endOfMonth, startOfMonth, startOfWeek } from "@/lib/dates";
import type { BlockedDate, Booking, BookingStatus, ISODate } from "@/lib/types";

export type CalendarView = "month" | "week" | "day";

/**
 * Calendar colour code. Every swatch is paired with a text label wherever it is
 * used, so status is never carried by colour alone.
 *   green = available · red = confirmed · yellow = pending · blue = checked-in · grey = blocked
 */
export type CalKind = Exclude<BookingStatus, "cancelled"> | "blocked" | "available";

export const CAL_STYLE: Record<CalKind, { label: Bi; bar: string; accent: string; swatch: string; dot: string }> = {
  available: {
    label: { en: "Available", ms: "Kosong" },
    bar: "bg-success-soft text-success-ink",
    accent: "bg-success",
    swatch: "bg-[#bfe8d3] border border-success/50",
    dot: "bg-success",
  },
  confirmed: {
    label: { en: "Confirmed", ms: "Disahkan" },
    bar: "bg-[#fad7d7] text-[#8f1f1f] hover:bg-[#f7c8c8]",
    accent: "bg-danger",
    swatch: "bg-danger",
    dot: "bg-danger",
  },
  pending: {
    label: { en: "Pending", ms: "Belum Sah" },
    bar: "bg-[#fde7c2] text-[#7a4405] hover:bg-[#fbdcaa]",
    accent: "bg-warning",
    swatch: "bg-warning",
    dot: "bg-warning",
  },
  checked_in: {
    label: { en: "Checked-in", ms: "Daftar Masuk" },
    bar: "bg-[#d9e4ff] text-royal-700 hover:bg-[#c9d8ff]",
    accent: "bg-royal",
    swatch: "bg-royal",
    dot: "bg-royal",
  },
  checked_out: {
    label: { en: "Checked-out", ms: "Daftar Keluar" },
    bar: "bg-[#e9edf3] text-ink-2 hover:bg-[#dfe4ec]",
    accent: "bg-navy/50",
    swatch: "bg-navy/45",
    dot: "bg-navy/45",
  },
  blocked: {
    label: { en: "Blocked", ms: "Disekat" },
    bar: "text-ink-2 bg-[repeating-linear-gradient(135deg,#e3e6ec_0_6px,#eff1f5_6px_12px)] hover:brightness-[0.97]",
    accent: "bg-slate",
    swatch: "bg-[repeating-linear-gradient(135deg,#aab2c0_0_3px,#dfe3ea_3px_6px)]",
    dot: "bg-slate",
  },
};

export const LEGEND: CalKind[] = ["available", "confirmed", "pending", "checked_in", "checked_out", "blocked"];

/** The dates shown for a view anchored on `anchor`. */
export function viewRange(view: CalendarView, anchor: ISODate): { from: ISODate; to: ISODate } {
  if (view === "day") return { from: anchor, to: anchor };
  if (view === "week") {
    const from = startOfWeek(anchor);
    return { from, to: addDays(from, 6) };
  }
  return { from: startOfMonth(anchor), to: endOfMonth(anchor) };
}

export interface DayInfo {
  arriving: Booking[];
  departing: Booking[];
  staying: Booking[];
  /** Pending enquiries covering the night (they do not hold the property). */
  pending: Booking[];
  /** The confirmed / checked-in / checked-out booking that holds the night starting on this date. */
  occupant?: Booking;
  block?: BlockedDate;
  /** Nobody holds the night starting on this date. */
  available: boolean;
}

/** What is happening at one property on one date. */
export function dayInfo(propertyId: string, d: ISODate, bookings: readonly Booking[], blocks: readonly BlockedDate[]): DayInfo {
  const own = bookings.filter((b) => b.property_id === propertyId && b.status !== "cancelled");
  const covering = own.filter((b) => b.check_in <= d && d < b.check_out);
  const occupant = covering.find((b) => OCCUPYING.includes(b.status));
  const block = blocks.find((k) => k.property_id === propertyId && k.start_date <= d && d < k.end_date);
  return {
    arriving: own.filter((b) => b.check_in === d),
    departing: own.filter((b) => b.check_out === d),
    staying: own.filter((b) => b.check_in < d && d < b.check_out),
    pending: covering.filter((b) => b.status === "pending"),
    occupant,
    block,
    available: !occupant && !block,
  };
}

export type TimelineItem =
  | { kind: "booking"; id: string; start: ISODate; end: ISODate; booking: Booking; lane: number }
  | { kind: "block"; id: string; start: ISODate; end: ISODate; block: BlockedDate; lane: number };

/**
 * Lay a property's bookings and blocks out in lanes so overlapping items (for
 * example a pending enquiry on top of a confirmed stay) never cover each other.
 * Back-to-back stays share a lane: one ends at midday, the next starts at midday.
 */
export function layoutItems(
  propertyId: string,
  range: { from: ISODate; to: ISODate },
  bookings: readonly Booking[],
  blocks: readonly BlockedDate[],
): { items: TimelineItem[]; lanes: number } {
  type Raw = TimelineItem extends infer I ? (I extends TimelineItem ? Omit<I, "lane"> : never) : never;
  const raw: Raw[] = [
    ...blocks
      .filter((k) => k.property_id === propertyId && k.start_date <= range.to && k.end_date >= range.from)
      .map((k) => ({ kind: "block" as const, id: k.id, start: k.start_date, end: k.end_date, block: k })),
    ...bookings
      .filter((b) => b.property_id === propertyId && b.status !== "cancelled" && b.check_in <= range.to && b.check_out >= range.from)
      .map((b) => ({ kind: "booking" as const, id: b.id, start: b.check_in, end: b.check_out, booking: b })),
  ];
  // Occupying items first so they take the top lane; pending enquiries stack underneath.
  const weight = (i: Raw) => (i.kind === "booking" && i.booking.status === "pending" ? 1 : 0);
  raw.sort((a, b) => weight(a) - weight(b) || (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const laneEnds: { start: ISODate; end: ISODate }[][] = [];
  const items = raw.map((item) => {
    let lane = laneEnds.findIndex((taken) => taken.every((x) => !(item.start < x.end && x.start < item.end)));
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push([]);
    }
    laneEnds[lane].push({ start: item.start, end: item.end });
    return { ...item, lane } as TimelineItem;
  });
  return { items, lanes: Math.max(1, laneEnds.length) };
}

/** Booked (occupying) nights of a property within the range. */
export function bookedNights(propertyId: string, range: { from: ISODate; to: ISODate }, bookings: readonly Booking[]): number {
  let n = 0;
  const endExclusive = addDays(range.to, 1);
  for (const b of bookings) {
    if (b.property_id !== propertyId || !OCCUPYING.includes(b.status)) continue;
    const start = b.check_in > range.from ? b.check_in : range.from;
    const end = b.check_out < endExclusive ? b.check_out : endExclusive;
    n += Math.max(0, diffDays(start, end));
  }
  return n;
}

/** Client-side media query (the workspace only renders in the browser). */
export function useMediaQuery(query: string): boolean {
  const subscribe = React.useCallback(
    (cb: () => void) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    [query],
  );
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => true,
  );
}
