import type { Bi, Tone } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import type { BlockedDate, Booking, ISODate, Property } from "@/lib/types";

export type LiveKind = "occupied" | "departing" | "arriving" | "available" | "blocked" | "maintenance" | "inactive";

export interface LiveStatus extends Bi {
  kind: LiveKind;
  tone: Tone;
  /** Extra line, e.g. "until 16/12/2026" */
  detail: Bi | null;
  /** The booking behind the status, if any */
  booking: Booking | null;
}

const bi = (en: string, ms: string): Bi => ({ en, ms });

/**
 * What is happening at a property right now, derived from stored bookings and
 * blocked dates (never stored separately, so it can't drift out of date).
 */
export function liveStatus(
  property: Property,
  bookings: readonly Booking[],
  blocks: readonly BlockedDate[],
  now: ISODate,
): LiveStatus {
  if (property.status === "inactive") {
    return { kind: "inactive", tone: "slate", ...bi("Inactive", "Tidak aktif"), detail: bi("Not taking bookings", "Tidak menerima tempahan"), booking: null };
  }
  if (property.status === "maintenance") {
    return { kind: "maintenance", tone: "warning", ...bi("Under maintenance", "Dalam penyelenggaraan"), detail: null, booking: null };
  }
  const mine = bookings.filter((b) => b.property_id === property.id);

  const inHouse = mine.find((b) => b.status === "checked_in");
  if (inHouse) {
    if (inHouse.check_out <= now) {
      return { kind: "departing", tone: "warning", ...bi("Checking out today", "Daftar keluar hari ini"), detail: bi(`by ${property.check_out_time}`, `sebelum ${property.check_out_time}`), booking: inHouse };
    }
    return { kind: "occupied", tone: "royal", ...bi("Occupied", "Berpenghuni"), detail: bi(`until ${fmtDate(inHouse.check_out)}`, `hingga ${fmtDate(inHouse.check_out)}`), booking: inHouse };
  }

  const arriving = mine.find((b) => b.status === "confirmed" && b.check_in === now);
  if (arriving) {
    return { kind: "arriving", tone: "warning", ...bi("Arriving today", "Tiba hari ini"), detail: bi(`from ${property.check_in_time}`, `dari ${property.check_in_time}`), booking: arriving };
  }

  const block = blocks.find((k) => k.property_id === property.id && k.start_date <= now && now < k.end_date);
  if (block) {
    return { kind: "blocked", tone: "slate", ...bi("Blocked", "Disekat"), detail: bi(`until ${fmtDate(block.end_date)}`, `hingga ${fmtDate(block.end_date)}`), booking: null };
  }

  const next = mine
    .filter((b) => (b.status === "confirmed" || b.status === "pending") && b.check_in > now)
    .sort((a, b) => (a.check_in < b.check_in ? -1 : 1))[0];
  return {
    kind: "available",
    tone: "success",
    ...bi("Available", "Kosong"),
    detail: next ? bi(`next arrival ${fmtDate(next.check_in)}`, `ketibaan seterusnya ${fmtDate(next.check_in)}`) : bi("no upcoming bookings", "tiada tempahan akan datang"),
    booking: next ?? null,
  };
}

/** Lowest nightly rate, for "from RM …" labels. */
export function fromPrice(p: Pick<Property, "weekday_price" | "weekend_price" | "holiday_price">): number {
  const rates = [p.weekday_price, p.weekend_price, p.holiday_price].filter((n) => n > 0);
  return rates.length ? Math.min(...rates) : 0;
}
