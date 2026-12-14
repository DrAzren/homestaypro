import type { ISODate, Period, PeriodPreset } from "./types";

/**
 * Calendar-date helpers. All business dates are plain `YYYY-MM-DD` strings in
 * Asia/Kuala_Lumpur; arithmetic is done in UTC so it is never shifted by the
 * viewer's own timezone.
 */

export const TIMEZONE = "Asia/Kuala_Lumpur";
const DAY = 86_400_000;

const klFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's date in Kuala Lumpur. */
export function today(): ISODate {
  return klFormatter.format(new Date());
}

/** Current hour (0–23) in Kuala Lumpur. */
export function klHour(): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: TIMEZONE, hour: "2-digit", hour12: false }).format(new Date()),
  );
}

export function toUTC(d: ISODate): number {
  const [y, m, day] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, day);
}

export function fromUTC(ms: number): ISODate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(d: ISODate, n: number): ISODate {
  return fromUTC(toUTC(d) + n * DAY);
}

export function addMonths(d: ISODate, n: number): ISODate {
  const [y, m, day] = d.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return target.toISOString().slice(0, 10);
}

/** Whole days from a to b (b − a). */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toUTC(b) - toUTC(a)) / DAY);
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(d: ISODate): number {
  return new Date(toUTC(d)).getUTCDay();
}

export function startOfMonth(d: ISODate): ISODate {
  return `${d.slice(0, 7)}-01`;
}

export function endOfMonth(d: ISODate): ISODate {
  const [y, m] = d.split("-").map(Number);
  return fromUTC(Date.UTC(y, m, 0));
}

/** Monday-based week start. */
export function startOfWeek(d: ISODate): ISODate {
  const wd = weekday(d);
  return addDays(d, wd === 0 ? -6 : 1 - wd);
}

export function monthKey(d: ISODate): string {
  return d.slice(0, 7);
}

/** Every date from `from` to `to` inclusive. */
export function eachDay(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let t = toUTC(from), end = toUTC(to); t <= end; t += DAY) out.push(fromUTC(t));
  return out;
}

/** The last `n` month keys (`YYYY-MM`), oldest first, ending with the month of `anchor`. */
export function lastMonths(n: number, anchor: ISODate = today()): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(monthKey(addMonths(startOfMonth(anchor), -i)));
  return out;
}

export function monthPeriod(key: string): Period {
  const first = `${key}-01`;
  return { from: first, to: endOfMonth(first) };
}

export function periodDays(p: Period): number {
  return diffDays(p.from, p.to) + 1;
}

export function inPeriod(d: ISODate, p: Period): boolean {
  return d >= p.from && d <= p.to;
}

export function presetPeriod(preset: Exclude<PeriodPreset, "custom">, anchor: ISODate = today()): Period {
  switch (preset) {
    case "today":
      return { from: anchor, to: anchor };
    case "week": {
      const from = startOfWeek(anchor);
      return { from, to: addDays(from, 6) };
    }
    case "month":
      return { from: startOfMonth(anchor), to: endOfMonth(anchor) };
    case "year":
      return { from: `${anchor.slice(0, 4)}-01-01`, to: `${anchor.slice(0, 4)}-12-31` };
  }
}

/** The comparison window immediately before `p`: previous month / year for calendar presets, same length otherwise. */
export function previousPeriod(p: Period, preset: PeriodPreset): Period {
  if (preset === "month") {
    const from = addMonths(p.from, -1);
    return { from, to: endOfMonth(from) };
  }
  if (preset === "year") {
    const y = Number(p.from.slice(0, 4)) - 1;
    return { from: `${y}-01-01`, to: `${y}-12-31` };
  }
  const len = periodDays(p);
  return { from: addDays(p.from, -len), to: addDays(p.from, -1) };
}

/** Number of nights of the stay [checkIn, checkOut) that fall inside the period. */
export function nightsWithin(checkIn: ISODate, checkOut: ISODate, p: Period): number {
  const start = Math.max(toUTC(checkIn), toUTC(p.from));
  const end = Math.min(toUTC(checkOut), toUTC(p.to) + DAY);
  return Math.max(0, Math.round((end - start) / DAY));
}

/** Do the half-open ranges [aStart, aEnd) and [bStart, bEnd) share at least one night? */
export function rangesOverlap(aStart: ISODate, aEnd: ISODate, bStart: ISODate, bEnd: ISODate): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function isValidDate(d: string): d is ISODate {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(toUTC(d)) && fromUTC(toUTC(d)) === d;
}
