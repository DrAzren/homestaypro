import type { ISODate, ISODateTime, Lang } from "./types";
import { TIMEZONE, toUTC } from "./dates";

const rm = new Intl.NumberFormat("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rm0 = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 0 });

/** RM 1,234.50 */
export function money(n: number, opts: { decimals?: boolean } = {}): string {
  const v = Number.isFinite(n) ? n : 0;
  const body = opts.decimals === false ? rm0.format(Math.abs(v)) : rm.format(Math.abs(v));
  return `${v < 0 ? "−" : ""}RM ${body}`;
}

/** RM 12.4k — for chart axes and tight spaces. */
export function moneyCompact(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (a >= 1_000_000) return `${sign}RM ${(a / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1)}M`;
  if (a >= 1_000) return `${sign}RM ${(a / 1_000).toFixed(a >= 10_000 ? 0 : 1)}k`;
  return `${sign}RM ${rm0.format(a)}`;
}

export function percent(n: number, digits = 0): string {
  return `${(Number.isFinite(n) ? n : 0).toFixed(digits)}%`;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** DD/MM/YYYY */
export function fmtDate(d: ISODate | null | undefined): string {
  if (!d) return "—";
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${day}/${m}/${y}`;
}

const locale = (lang: Lang) => (lang === "ms" ? "ms-MY" : "en-MY");

/** 14 Dec · Mon 14 Dec · 14 Dec 2026 */
export function fmtDay(
  d: ISODate,
  lang: Lang = "en",
  opts: { weekday?: boolean; year?: boolean; long?: boolean } = {},
): string {
  return new Intl.DateTimeFormat(locale(lang), {
    timeZone: "UTC",
    day: "numeric",
    month: opts.long ? "long" : "short",
    ...(opts.weekday ? { weekday: opts.long ? "long" : "short" } : {}),
    ...(opts.year ? { year: "numeric" } : {}),
  }).format(new Date(toUTC(d)));
}

/** Dec 2026 / December 2026 from a `YYYY-MM` key or a date. */
export function fmtMonth(key: string, lang: Lang = "en", long = false): string {
  return new Intl.DateTimeFormat(locale(lang), {
    timeZone: "UTC",
    month: long ? "long" : "short",
    year: "numeric",
  }).format(new Date(toUTC(`${key.slice(0, 7)}-01`)));
}

export function fmtMonthShort(key: string, lang: Lang = "en"): string {
  return new Intl.DateTimeFormat(locale(lang), { timeZone: "UTC", month: "short" }).format(
    new Date(toUTC(`${key.slice(0, 7)}-01`)),
  );
}

/** DD/MM/YYYY, HH:mm in Kuala Lumpur time. */
export function fmtDateTime(ts: ISODateTime | null | undefined): string {
  if (!ts) return "—";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(ts));
  return parts.replace(",", "");
}

export function fmtRange(from: ISODate, to: ISODate): string {
  return from === to ? fmtDate(from) : `${fmtDate(from)} – ${fmtDate(to)}`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((w) => w && !/^(bin|binti|bt|b\.|a\/l|a\/p)$/i.test(w))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

/** +60 12-345 6789 → +60 12-••• ••89 */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 6) return "••••";
  return `${phone.slice(0, Math.min(6, phone.length - 4)).trimEnd()} ••• ••${digits.slice(-2)}`;
}

/** aina@example.com → a•••@example.com */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return email ? "••••" : "";
  return `${user.slice(0, 1)}•••@${domain}`;
}

/** Percentage change from `prev` to `curr`; null when there is no baseline. */
export function pctChange(curr: number, prev: number): number | null {
  if (!Number.isFinite(prev) || prev === 0) return null;
  return ((curr - prev) / Math.abs(prev)) * 100;
}
