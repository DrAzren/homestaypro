import { REVENUE_STATUSES } from "@/lib/constants";
import { cashFlow, kpis, type CashFlow, type Dataset } from "@/lib/calc/finance";
import { inPeriod } from "@/lib/dates";
import { round2 } from "@/lib/format";
import type { Period } from "@/lib/types";

/**
 * Bridge between ACCOUNTING PROFIT and CASH FLOW for one period.
 *
 * Both figures come from `lib/calc/finance` — this file only explains the gap
 * between them, which is purely a matter of timing:
 *
 *   net cash flow = accounting profit
 *                 + money received now for stays that start later   (advances)
 *                 + money received now for stays that already ended (late payments)
 *                 − revenue of this period's stays that was paid before the period
 *                 − revenue of this period's stays not yet received by the period end
 *                 ± other timing differences (refunds, cancellations)
 */
export interface Reconciliation {
  profit: number;
  income: number;
  expenses: number;
  cash: CashFlow;
  /** cash.net − profit */
  difference: number;
  /** Received in the period for stays checking in after it. */
  advances: number;
  /** Received in the period for stays that checked in before it. */
  latePayments: number;
  /** Revenue of this period's stays that was already paid before the period started. */
  prepaid: number;
  /** Revenue of this period's stays still not received when the period ended. */
  uncollected: number;
  /** Whatever the four lines above do not explain (refunds, kept deposits, cancellations). */
  other: number;
}

export function reconcile(data: Dataset, period: Period): Reconciliation {
  const k = kpis(data, period);
  const cash = cashFlow(data, period);
  const bookings = new Map(data.bookings.map((b) => [b.id, b]));

  let advances = 0;
  let latePayments = 0;
  /** Net amount received for each booking up to the end of the period, and before its start. */
  const byEnd = new Map<string, number>();
  const beforeStart = new Map<string, number>();

  for (const p of data.payments) {
    const b = bookings.get(p.booking_id);
    if (!b) continue;
    const signed = p.type === "refund" ? -p.amount : p.amount;
    if (p.paid_at <= period.to) byEnd.set(b.id, (byEnd.get(b.id) ?? 0) + signed);
    if (p.paid_at < period.from) beforeStart.set(b.id, (beforeStart.get(b.id) ?? 0) + signed);
    if (!inPeriod(p.paid_at, period) || p.type === "refund" || b.status === "cancelled") continue;
    if (b.check_in > period.to) advances += p.amount;
    else if (b.check_in < period.from) latePayments += p.amount;
  }

  let prepaid = 0;
  let uncollected = 0;
  for (const b of data.bookings) {
    if (!REVENUE_STATUSES.includes(b.status) || !inPeriod(b.check_in, period)) continue;
    prepaid += Math.min(b.total_amount, Math.max(0, beforeStart.get(b.id) ?? 0));
    uncollected += Math.max(0, b.total_amount - Math.max(0, byEnd.get(b.id) ?? 0));
  }

  advances = round2(advances);
  latePayments = round2(latePayments);
  prepaid = round2(prepaid);
  uncollected = round2(uncollected);
  const difference = round2(cash.net - k.netProfit);
  const other = round2(difference - (advances + latePayments - prepaid - uncollected));
  return { profit: k.netProfit, income: k.revenue, expenses: k.expenses, cash, difference, advances, latePayments, prepaid, uncollected, other };
}
