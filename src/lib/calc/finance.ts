import { BOOKING_SOURCES, EXPENSE_CATEGORIES, REVENUE_STATUSES } from "../constants";
import { inPeriod, monthPeriod, nightsWithin, periodDays } from "../dates";
import { round2 } from "../format";
import type {
  BlockedDate,
  Booking,
  BookingSource,
  Expense,
  ExpenseCategory,
  IncomeEntry,
  Payment,
  Period,
  Property,
} from "../types";
import { nights, paymentSummary, paymentsByBooking, type PaymentSummary } from "./bookings";

/**
 * Financial model
 * ───────────────
 * ACCOUNTING PROFIT (accrual): a booking's value is recognised on its check-in
 * date once the booking is confirmed / checked-in / checked-out. Expenses and
 * other income are recognised on their own date. Deposits kept from cancelled
 * bookings are recognised as other income on the original check-in date.
 *
 * CASH FLOW: money that actually moved in the period — payments received and
 * refunds paid (by payment date), other income and expenses (by their date).
 *
 * The two differ whenever a guest pays before the stay or still owes a balance.
 */

export interface Dataset {
  properties: readonly Property[];
  bookings: readonly Booking[];
  payments: readonly Payment[];
  expenses: readonly Expense[];
  income_entries: readonly IncomeEntry[];
  blocked_dates: readonly BlockedDate[];
}

/** Narrow a dataset to one property. Business-wide overheads (no property) are left out of single-property views. */
export function scopeToProperty(data: Dataset, propertyId: string | "all"): Dataset {
  if (propertyId === "all") return data;
  const bookings = data.bookings.filter((b) => b.property_id === propertyId);
  const ids = new Set(bookings.map((b) => b.id));
  return {
    properties: data.properties.filter((p) => p.id === propertyId),
    bookings,
    payments: data.payments.filter((p) => ids.has(p.booking_id)),
    expenses: data.expenses.filter((e) => e.property_id === propertyId),
    income_entries: data.income_entries.filter((e) => e.property_id === propertyId),
    blocked_dates: data.blocked_dates.filter((b) => b.property_id === propertyId),
  };
}

const earns = (b: Booking) => REVENUE_STATUSES.includes(b.status);

export interface IncomeBreakdown {
  accommodation: number;
  cleaning: number;
  extras: number;
  other: number;
  total: number;
}

export function incomeBreakdown(data: Dataset, period: Period): IncomeBreakdown {
  let accommodation = 0;
  let cleaning = 0;
  let extras = 0;
  let other = 0;
  const byBooking = paymentsByBooking(data.payments);
  for (const b of data.bookings) {
    if (!inPeriod(b.check_in, period)) continue;
    if (earns(b)) {
      accommodation += b.accommodation_amount;
      cleaning += b.cleaning_fee;
      extras += b.extra_charges;
    } else if (b.status === "cancelled") {
      // Deposit kept after a cancellation
      const s = paymentSummary(b, byBooking.get(b.id) ?? []);
      if (s.net > 0) other += s.net;
    }
  }
  for (const e of data.income_entries) if (inPeriod(e.date, period)) other += e.amount;
  accommodation = round2(accommodation);
  cleaning = round2(cleaning);
  extras = round2(extras);
  other = round2(other);
  return { accommodation, cleaning, extras, other, total: round2(accommodation + cleaning + extras + other) };
}

export type ExpenseBreakdown = Record<ExpenseCategory, number> & { total: number };

export function expenseBreakdown(data: Dataset, period: Period): ExpenseBreakdown {
  const out = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, 0])) as Record<ExpenseCategory, number>;
  let total = 0;
  for (const e of data.expenses) {
    if (!inPeriod(e.date, period)) continue;
    out[e.category] += e.amount;
    total += e.amount;
  }
  for (const c of EXPENSE_CATEGORIES) out[c] = round2(out[c]);
  return { ...out, total: round2(total) };
}

export interface Occupancy {
  bookedNights: number;
  availableNights: number;
  /** 0–100 */
  rate: number;
}

/**
 * Occupancy = booked nights ÷ available nights.
 * Available nights = active properties × nights in the period − blocked nights.
 */
export function occupancy(data: Dataset, period: Period): Occupancy {
  const active = data.properties.filter((p) => p.status !== "inactive");
  const activeIds = new Set(active.map((p) => p.id));
  let booked = 0;
  for (const b of data.bookings) {
    if (!earns(b) || !activeIds.has(b.property_id)) continue;
    booked += nightsWithin(b.check_in, b.check_out, period);
  }
  let blocked = 0;
  for (const k of data.blocked_dates) {
    if (activeIds.has(k.property_id)) blocked += nightsWithin(k.start_date, k.end_date, period);
  }
  const available = Math.max(0, active.length * periodDays(period) - blocked);
  return {
    bookedNights: booked,
    availableNights: available,
    rate: available > 0 ? Math.min(100, (booked / available) * 100) : 0,
  };
}

export interface CashFlow {
  received: number;
  otherIncome: number;
  refunds: number;
  expenses: number;
  /** received + otherIncome − refunds − expenses */
  net: number;
}

export function cashFlow(data: Dataset, period: Period): CashFlow {
  let received = 0;
  let refunds = 0;
  for (const p of data.payments) {
    if (!inPeriod(p.paid_at, period)) continue;
    if (p.type === "refund") refunds += p.amount;
    else received += p.amount;
  }
  let otherIncome = 0;
  for (const e of data.income_entries) if (inPeriod(e.date, period)) otherIncome += e.amount;
  let expenses = 0;
  for (const e of data.expenses) if (inPeriod(e.date, period)) expenses += e.amount;
  received = round2(received);
  refunds = round2(refunds);
  otherIncome = round2(otherIncome);
  expenses = round2(expenses);
  return { received, otherIncome, refunds, expenses, net: round2(received + otherIncome - refunds - expenses) };
}

export interface OutstandingRow {
  booking: Booking;
  summary: PaymentSummary;
}

/** Balances still owed on confirmed, in-house and completed stays. Pending enquiries are not yet owed. */
export function outstandingBalances(data: Dataset): OutstandingRow[] {
  const byBooking = paymentsByBooking(data.payments);
  const out: OutstandingRow[] = [];
  for (const b of data.bookings) {
    if (!earns(b)) continue;
    const summary = paymentSummary(b, byBooking.get(b.id) ?? []);
    if (summary.outstanding > 0.004) out.push({ booking: b, summary });
  }
  return out.sort((a, b) => (a.booking.check_in < b.booking.check_in ? -1 : 1));
}

export interface Kpis {
  revenue: number;
  expenses: number;
  netProfit: number;
  /** Non-cancelled bookings checking in during the period (includes pending). */
  bookings: number;
  occupancy: Occupancy;
  activeProperties: number;
  totalProperties: number;
  outstanding: number;
  outstandingCount: number;
  cash: CashFlow;
  income: IncomeBreakdown;
}

export function kpis(data: Dataset, period: Period): Kpis {
  const income = incomeBreakdown(data, period);
  const exp = expenseBreakdown(data, period);
  const owed = outstandingBalances(data);
  return {
    revenue: income.total,
    expenses: exp.total,
    netProfit: round2(income.total - exp.total),
    bookings: data.bookings.filter((b) => b.status !== "cancelled" && inPeriod(b.check_in, period)).length,
    occupancy: occupancy(data, period),
    activeProperties: data.properties.filter((p) => p.status === "active").length,
    totalProperties: data.properties.length,
    outstanding: round2(owed.reduce((s, r) => s + r.summary.outstanding, 0)),
    outstandingCount: owed.length,
    cash: cashFlow(data, period),
    income,
  };
}

export interface MonthPoint {
  key: string; // YYYY-MM
  income: number;
  expenses: number;
  profit: number;
  cashIn: number;
  cashOut: number;
  netCash: number;
  bookings: number;
  occupancy: number;
}

export function monthlySeries(data: Dataset, months: readonly string[]): MonthPoint[] {
  return months.map((key) => {
    const p = monthPeriod(key);
    const k = kpis(data, p);
    return {
      key,
      income: k.revenue,
      expenses: k.expenses,
      profit: k.netProfit,
      cashIn: round2(k.cash.received + k.cash.otherIncome),
      cashOut: round2(k.cash.refunds + k.cash.expenses),
      netCash: k.cash.net,
      bookings: k.bookings,
      occupancy: Math.round(k.occupancy.rate * 10) / 10,
    };
  });
}

export interface SourceRow {
  source: BookingSource;
  bookings: number;
  revenue: number;
  share: number; // % of bookings
}

export function sourceBreakdown(data: Dataset, period: Period): SourceRow[] {
  const rows = new Map<BookingSource, SourceRow>(
    BOOKING_SOURCES.map((s) => [s, { source: s, bookings: 0, revenue: 0, share: 0 }]),
  );
  let total = 0;
  for (const b of data.bookings) {
    if (b.status === "cancelled" || !inPeriod(b.check_in, period)) continue;
    const r = rows.get(b.source)!;
    r.bookings++;
    total++;
    if (earns(b)) r.revenue = round2(r.revenue + b.total_amount);
  }
  return [...rows.values()]
    .map((r) => ({ ...r, share: total ? (r.bookings / total) * 100 : 0 }))
    .sort((a, b) => b.bookings - a.bookings);
}

export interface PropertyPerformance {
  property: Property;
  revenue: number;
  expenses: number;
  profit: number;
  bookings: number;
  nights: number;
  occupancy: number;
  /** Average accommodation revenue per booked night */
  adr: number;
}

export function propertyPerformance(data: Dataset, period: Period): PropertyPerformance[] {
  return data.properties
    .map((property) => {
      const scoped = scopeToProperty(data, property.id);
      const k = kpis(scoped, period);
      const stays = scoped.bookings.filter((b) => earns(b) && inPeriod(b.check_in, period));
      const n = stays.reduce((s, b) => s + nights(b), 0);
      return {
        property,
        revenue: k.revenue,
        expenses: k.expenses,
        profit: k.netProfit,
        bookings: k.bookings,
        nights: n,
        occupancy: k.occupancy.rate,
        adr: n > 0 ? round2(k.income.accommodation / n) : 0,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);
}

/** Expense categories whose latest month is well above their trailing average — used by Homa AI. */
export function unusualExpenses(
  data: Dataset,
  month: string,
  baselineMonths: readonly string[],
): { category: ExpenseCategory; current: number; average: number; increasePct: number }[] {
  const current = expenseBreakdown(data, monthPeriod(month));
  const base = baselineMonths.map((m) => expenseBreakdown(data, monthPeriod(m)));
  const out = [];
  for (const c of EXPENSE_CATEGORIES) {
    const avg = base.length ? base.reduce((s, b) => s + b[c], 0) / base.length : 0;
    if (avg <= 0 || current[c] < 50) continue;
    const inc = ((current[c] - avg) / avg) * 100;
    if (inc >= 25) out.push({ category: c, current: current[c], average: round2(avg), increasePct: inc });
  }
  return out.sort((a, b) => b.increasePct - a.increasePct);
}
