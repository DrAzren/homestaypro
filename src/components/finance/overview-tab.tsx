"use client";

import { AlertTriangle, ArrowDown, ArrowRight, Banknote, Equal, Info, Lock, Minus, Percent, PiggyBank, Plus, Receipt, Scale, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from "recharts";
import { AXIS, BarList, CHART_MARGIN, ChartFrame, ChartTooltip, GRID, LegendRow } from "@/components/charts";
import { Delta, KpiCard } from "@/components/kpi-card";
import { CountUp, Stagger, StaggerItem } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Table, Td, Th, Tr } from "@/components/ui/display";
import { Tooltip } from "@/components/ui/overlay";
import { expenseBreakdown, kpis, monthlySeries, propertyPerformance, unusualExpenses } from "@/lib/calc/finance";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY, seriesColor } from "@/lib/constants";
import { addMonths, lastMonths, monthKey, startOfMonth, today } from "@/lib/dates";
import { fmtMonth, fmtMonthShort, money, moneyCompact, pctChange, percent, round2 } from "@/lib/format";
import { planFor } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useDataset, useFeature, useLang, usePeriod, usePropertyFilter, useScopedDataset, useT } from "@/store/hooks";
import { usePeriodLabel, useVsLabel } from "./period-controls";
import { reconcile } from "./reconcile";

const INCOME_COLOR = "var(--color-series-1)";
const EXPENSE_COLOR = "var(--color-series-2)";
const CASH_IN = "var(--color-series-3)";
const CASH_OUT = "var(--color-series-7)";
const NET = "#172b4d";

/** Small locked panel shown where a chart needs a higher plan. */
function AnalyticsLocked({ title }: { title: string }) {
  const t = useT();
  const plan = planFor("analytics");
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <span className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-royal-50 text-royal">
        <Lock className="size-5" />
      </span>
      <p className="text-sm font-semibold text-ink">{t(`${title} is part of the ${plan.name} plan`, `${title} termasuk dalam pelan ${plan.name}`)}</p>
      <p className="mt-1 max-w-sm text-[13px] text-muted">
        {t("Your totals above stay available on every plan.", "Jumlah di atas kekal tersedia pada setiap pelan.")}
      </p>
      <Button asChild size="sm" className="mt-4">
        <Link href="/settings?tab=subscription">{t("View plans", "Lihat pelan")}</Link>
      </Button>
    </div>
  );
}

function Line2({ sign, label, value, strong, hint }: { sign?: "+" | "−" | "="; label: string; value: number; strong?: boolean; hint?: string }) {
  const Icon = sign === "+" ? Plus : sign === "−" ? Minus : sign === "=" ? Equal : null;
  return (
    <div className={cn("flex items-center justify-between gap-3 py-2 text-sm", strong && "border-t border-line pt-3")}>
      <span className={cn("flex min-w-0 items-center gap-2", strong ? "font-semibold text-ink" : "text-ink-2")}>
        <span className="flex size-4 shrink-0 items-center justify-center text-faint">{Icon && <Icon className="size-3.5" strokeWidth={2.5} />}</span>
        <span className="truncate">{label}</span>
        {hint && (
          <Tooltip content={hint}>
            <button type="button" aria-label={hint} className="shrink-0 text-faint transition-colors hover:text-muted">
              <Info className="size-3.5" />
            </button>
          </Tooltip>
        )}
      </span>
      <span className={cn("tabular shrink-0", strong ? "text-base font-semibold text-ink" : "font-medium text-ink")}>{money(value)}</span>
    </div>
  );
}

export function FinanceOverview({ onAddExpense }: { onAddExpense?: () => void }) {
  const t = useT();
  const lang = useLang();
  const data = useScopedDataset();
  const all = useDataset();
  const properties = useApp((s) => s.properties);
  const propertyFilter = usePropertyFilter();
  const { period, previous } = usePeriod();
  const vs = useVsLabel();
  const periodLabel = usePeriodLabel();
  const analytics = useFeature("analytics");
  const now = today();

  const k = React.useMemo(() => kpis(data, period), [data, period]);
  const p = React.useMemo(() => kpis(data, previous), [data, previous]);
  const exp = React.useMemo(() => expenseBreakdown(data, period), [data, period]);
  const rec = React.useMemo(() => reconcile(data, period), [data, period]);
  const months = React.useMemo(() => lastMonths(12, now), [now]);
  const series = React.useMemo(() => monthlySeries(data, months), [data, months]);
  const perf = React.useMemo(() => propertyPerformance(all, period), [all, period]);
  const allExp = React.useMemo(() => expenseBreakdown(all, period), [all, period]);

  const gross = round2(k.income.accommodation + k.income.cleaning + k.income.extras);
  const prevGross = round2(p.income.accommodation + p.income.cleaning + p.income.extras);
  const margin = k.revenue > 0 ? (k.netProfit / k.revenue) * 100 : 0;
  const prevMargin = p.revenue > 0 ? (p.netProfit / p.revenue) * 100 : null;
  const overheads = round2(allExp.total - perf.reduce((s, r) => s + r.expenses, 0));

  const unusual = React.useMemo(() => {
    if (!analytics) return [];
    const current = monthKey(now);
    const last = monthKey(addMonths(startOfMonth(now), -1));
    const base = (m: string) => [1, 2, 3].map((i) => monthKey(addMonths(`${m}-01`, -i)));
    return [last, current].flatMap((m) => unusualExpenses(data, m, base(m)).map((u) => ({ ...u, month: m })));
  }, [analytics, data, now]);

  const incomeItems = [
    { key: "accommodation", label: t("Accommodation revenue", "Hasil penginapan"), value: k.income.accommodation },
    { key: "cleaning", label: t("Cleaning fees", "Caj pembersihan"), value: k.income.cleaning },
    { key: "extras", label: t("Additional guest charges", "Caj tambahan tetamu"), value: k.income.extras },
    { key: "other", label: t("Other income", "Pendapatan lain"), value: k.income.other },
  ].map((i) => ({ ...i, color: INCOME_COLOR, display: money(i.value), hint: k.revenue > 0 ? percent((i.value / k.revenue) * 100) : undefined }));

  const expenseItems = EXPENSE_CATEGORIES.map((c) => ({ key: c, label: t(EXPENSE_CATEGORY[c]), value: exp[c] }))
    .filter((i) => i.value > 0)
    .sort((a, b) => b.value - a.value)
    .map((i) => ({ ...i, color: EXPENSE_COLOR, display: money(i.value), hint: exp.total > 0 ? percent((i.value / exp.total) * 100) : undefined }));

  const cashHigher = rec.difference >= 0;

  return (
    <div>
      {/* Headline figures */}
      <Stagger key={`${period.from}-${period.to}-${propertyFilter}`} className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <KpiCard
          label={t("Gross Revenue", "Hasil Kasar")}
          value={gross}
          format={(n) => money(n, { decimals: false })}
          icon={TrendingUp}
          tint="royal"
          delta={pctChange(gross, prevGross)}
          caption={vs}
          info={t("Accommodation, cleaning fees and guest charges from stays that check in during this period — before any expenses.", "Penginapan, caj pembersihan dan caj tetamu daripada penginapan yang daftar masuk dalam tempoh ini — sebelum perbelanjaan.")}
        />
        <KpiCard
          label={t("Total Income", "Jumlah Pendapatan")}
          value={k.revenue}
          format={(n) => money(n, { decimals: false })}
          icon={Wallet}
          tint="violet"
          delta={pctChange(k.revenue, p.revenue)}
          caption={vs}
          info={t("Gross revenue plus other income (including deposits kept from cancelled bookings).", "Hasil kasar ditambah pendapatan lain (termasuk deposit yang disimpan daripada tempahan dibatalkan).")}
        />
        <KpiCard
          label={t("Total Expenses", "Jumlah Perbelanjaan")}
          value={k.expenses}
          format={(n) => money(n, { decimals: false })}
          icon={Receipt}
          tint="warning"
          delta={pctChange(k.expenses, p.expenses)}
          goodWhenUp={false}
          caption={vs}
          info={
            propertyFilter === "all"
              ? t("Every expense dated in this period.", "Semua perbelanjaan bertarikh dalam tempoh ini.")
              : t("Expenses recorded against this property. Business-wide overheads are not included.", "Perbelanjaan yang direkod untuk hartanah ini. Overhed seluruh perniagaan tidak termasuk.")
          }
        />
        <KpiCard
          label={t("Net Operating Profit", "Untung Operasi Bersih")}
          value={k.netProfit}
          format={(n) => money(n, { decimals: false })}
          icon={PiggyBank}
          tint="success"
          delta={pctChange(k.netProfit, p.netProfit)}
          caption={vs}
          info={t("Total income minus total expenses (accounting basis).", "Jumlah pendapatan tolak jumlah perbelanjaan (asas perakaunan).")}
        />
        <KpiCard
          label={t("Profit Margin", "Margin Untung")}
          value={margin}
          format={(n) => percent(n, 1)}
          icon={Percent}
          tint="navy"
          caption={prevMargin === null ? t("no earlier data", "tiada data terdahulu") : t(`was ${percent(prevMargin, 1)}`, `sebelum ini ${percent(prevMargin, 1)}`)}
          info={t("Net operating profit as a share of total income.", "Untung operasi bersih sebagai peratus jumlah pendapatan.")}
        />
      </Stagger>

      {/* Unusual expenses */}
      {unusual.length > 0 && (
        <Stagger className="mt-4">
          <StaggerItem>
            <div className="flex gap-3 rounded-[18px] border border-warning/40 bg-warning-soft px-4 py-3.5 sm:px-5" data-testid="unusual-expenses">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning-ink" />
              <div className="min-w-0 text-sm">
                <p className="font-semibold text-warning-ink">{t("Unusual expense increases", "Kenaikan perbelanjaan luar biasa")}</p>
                <ul className="mt-1 space-y-0.5 text-ink-2">
                  {unusual.map((u) => (
                    <li key={`${u.month}-${u.category}`}>
                      <span className="font-medium text-ink">{t(EXPENSE_CATEGORY[u.category])}</span> · {fmtMonth(u.month, lang, true)}:{" "}
                      <span className="tabular font-medium text-ink">{money(u.current)}</span>{" "}
                      {t(
                        `is ${percent(u.increasePct)} above the ${money(u.average)} average of the three months before.`,
                        `adalah ${percent(u.increasePct)} lebih tinggi daripada purata ${money(u.average)} bagi tiga bulan sebelumnya.`,
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </StaggerItem>
        </Stagger>
      )}

      {/* Accounting profit vs cash flow */}
      <Stagger className="mt-4">
        <StaggerItem>
          <Card data-testid="profit-vs-cash">
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  <Scale className="size-4 text-royal" />
                  {t("Accounting profit vs cash flow", "Untung perakaunan vs aliran tunai")}
                </span>
              }
              subtitle={t(`Two different questions for ${periodLabel} — they are rarely the same number.`, `Dua soalan berbeza untuk ${periodLabel} — jarang sekali angkanya sama.`)}
            />
            <div className="grid gap-4 p-5 sm:p-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-line bg-canvas/50 p-4 sm:p-5" aria-label={t("Accounting profit", "Untung perakaunan")}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-royal-700">{t("Accounting profit", "Untung perakaunan")}</p>
                    <p className="mt-0.5 text-[13px] text-muted">{t("Did the business earn more than it cost to run?", "Adakah perniagaan menjana lebih daripada kos operasinya?")}</p>
                  </div>
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-royal-50 text-royal">
                    <PiggyBank className="size-[18px]" />
                  </span>
                </div>
                <p className="mt-3 text-[26px] font-semibold tracking-tight text-ink" data-testid="accounting-profit">
                  <CountUp value={rec.profit} format={(n) => money(n)} />
                </p>
                <div className="mt-2">
                  <Line2 label={t("Income earned", "Pendapatan diperoleh")} value={rec.income} hint={t("Booking value is counted on the check-in date, whether or not the guest has paid yet.", "Nilai tempahan dikira pada tarikh daftar masuk, sama ada tetamu sudah membayar atau belum.")} />
                  <Line2 sign="−" label={t("Expenses", "Perbelanjaan")} value={rec.expenses} />
                  <Line2 sign="=" strong label={t("Net operating profit", "Untung operasi bersih")} value={rec.profit} />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  {t(
                    "Revenue is recognised on each stay's check-in date, minus the expenses dated in the period. Use this to judge performance.",
                    "Hasil diiktiraf pada tarikh daftar masuk setiap penginapan, tolak perbelanjaan bertarikh dalam tempoh ini. Gunakan ini untuk menilai prestasi.",
                  )}
                </p>
              </section>

              <section className="rounded-2xl border border-line bg-canvas/50 p-4 sm:p-5" aria-label={t("Cash flow", "Aliran tunai")}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#00785f]">{t("Cash flow", "Aliran tunai")}</p>
                    <p className="mt-0.5 text-[13px] text-muted">{t("How much money actually moved in and out?", "Berapa banyak wang yang benar-benar masuk dan keluar?")}</p>
                  </div>
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-[#e3f7f1] text-[#00785f]">
                    <Banknote className="size-[18px]" />
                  </span>
                </div>
                <p className="mt-3 text-[26px] font-semibold tracking-tight text-ink" data-testid="net-cash-flow">
                  <CountUp value={rec.cash.net} format={(n) => money(n)} />
                </p>
                <div className="mt-2">
                  <Line2 label={t("Payments received", "Bayaran diterima")} value={rec.cash.received} hint={t("Deposits and payments recorded with a payment date in this period — including unverified ones.", "Deposit dan bayaran yang direkod dengan tarikh bayaran dalam tempoh ini — termasuk yang belum disahkan.")} />
                  <Line2 sign="+" label={t("Other income received", "Pendapatan lain diterima")} value={rec.cash.otherIncome} />
                  <Line2 sign="−" label={t("Refunds paid", "Bayaran balik dibuat")} value={rec.cash.refunds} />
                  <Line2 sign="−" label={t("Expenses paid", "Perbelanjaan dibayar")} value={rec.cash.expenses} />
                  <Line2 sign="=" strong label={t("Net cash flow", "Aliran tunai bersih")} value={rec.cash.net} />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  {t(
                    "Money actually received minus money actually paid out in the period, by payment date. Use this to plan what you can spend.",
                    "Wang yang benar-benar diterima tolak wang yang benar-benar dibayar dalam tempoh ini, mengikut tarikh bayaran. Gunakan ini untuk merancang perbelanjaan.",
                  )}
                </p>
              </section>
            </div>

            {/* Why they differ */}
            <div className="border-t border-line-soft px-5 py-4 sm:px-6" data-testid="reconciliation">
              <p className="text-sm font-semibold text-ink">
                {Math.abs(rec.difference) < 0.005
                  ? t("Cash flow and accounting profit match for this period.", "Aliran tunai dan untung perakaunan sepadan untuk tempoh ini.")
                  : cashHigher
                    ? t(`Cash flow is ${money(Math.abs(rec.difference))} higher than accounting profit. Why?`, `Aliran tunai ${money(Math.abs(rec.difference))} lebih tinggi daripada untung perakaunan. Kenapa?`)
                    : t(`Cash flow is ${money(Math.abs(rec.difference))} lower than accounting profit. Why?`, `Aliran tunai ${money(Math.abs(rec.difference))} lebih rendah daripada untung perakaunan. Kenapa?`)}
              </p>
              <ul className="mt-2 grid gap-x-8 gap-y-1.5 text-[13px] md:grid-cols-2">
                {[
                  { sign: "+", v: rec.advances, label: t("Deposits and payments received now for stays that start later", "Deposit dan bayaran diterima sekarang untuk penginapan akan datang") },
                  { sign: "+", v: rec.latePayments, label: t("Payments received now for stays from an earlier period", "Bayaran diterima sekarang untuk penginapan tempoh terdahulu") },
                  { sign: "−", v: rec.prepaid, label: t("This period's stays that guests had already paid for earlier", "Penginapan tempoh ini yang telah dibayar lebih awal") },
                  { sign: "−", v: rec.uncollected, label: t("This period's stays with balances not yet received", "Penginapan tempoh ini dengan baki yang belum diterima") },
                  ...(Math.abs(rec.other) >= 0.5
                    ? [{ sign: rec.other >= 0 ? "+" : "−", v: Math.abs(rec.other), label: t("Refunds, cancellations and other timing differences", "Bayaran balik, pembatalan dan perbezaan masa lain") }]
                    : []),
                ].map((r) => (
                  <li key={r.label} className="flex items-baseline justify-between gap-3">
                    <span className="text-ink-2">{r.label}</span>
                    <span className="tabular shrink-0 font-medium text-ink">
                      {r.sign} {money(r.v)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        </StaggerItem>
      </Stagger>

      {/* Breakdowns */}
      <Stagger className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <StaggerItem>
          <Card className="h-full">
            <CardHeader title={t("Income breakdown", "Pecahan pendapatan")} subtitle={`${periodLabel} · ${money(k.revenue)}`} />
            <div className="p-5 sm:p-6" key={`inc-${period.from}-${period.to}-${propertyFilter}`}>
              <BarList items={incomeItems} emptyLabel={t("No income recognised in this period.", "Tiada pendapatan diiktiraf dalam tempoh ini.")} />
            </div>
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card className="h-full">
            <CardHeader
              title={t("Expense breakdown", "Pecahan perbelanjaan")}
              subtitle={`${periodLabel} · ${money(exp.total)}`}
              action={
                onAddExpense ? (
                  <Button variant="ghost" size="sm" onClick={onAddExpense}>
                    <Plus /> {t("Add", "Tambah")}
                  </Button>
                ) : undefined
              }
            />
            <div className="p-5 sm:p-6" key={`exp-${period.from}-${period.to}-${propertyFilter}`}>
              <BarList items={expenseItems} emptyLabel={t("No expenses recorded in this period.", "Tiada perbelanjaan direkod dalam tempoh ini.")} />
            </div>
          </Card>
        </StaggerItem>
      </Stagger>

      {/* Monthly cash flow */}
      <Stagger className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-5">
        <StaggerItem className="xl:col-span-3">
          <Card className="h-full">
            <CardHeader title={t("Monthly cash flow", "Aliran tunai bulanan")} subtitle={t("Money in, money out and the net movement — last 12 months", "Wang masuk, wang keluar dan pergerakan bersih — 12 bulan lepas")} />
            {analytics ? (
              <>
                <div className="px-5 pt-3 sm:px-6">
                  <LegendRow
                    items={[
                      { label: t("Cash in", "Tunai masuk"), color: CASH_IN },
                      { label: t("Cash out", "Tunai keluar"), color: CASH_OUT },
                      { label: t("Net cash flow", "Aliran tunai bersih"), color: NET },
                    ]}
                  />
                </div>
                <div className="px-2 pb-4 pt-2 sm:px-3">
                  <ChartFrame height={300} label={t("Bar chart of monthly cash in and cash out with a net cash flow line", "Carta bar tunai masuk dan keluar bulanan dengan garis aliran tunai bersih")}>
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={series} margin={CHART_MARGIN} barGap={2} barCategoryGap="24%">
                        <CartesianGrid {...GRID} />
                        <XAxis dataKey="key" {...AXIS} tickFormatter={(v) => fmtMonthShort(v, lang)} tickMargin={8} interval="preserveStartEnd" minTickGap={16} />
                        <YAxis {...AXIS} width={64} tickFormatter={(v) => moneyCompact(v)} />
                        <ReferenceLine y={0} stroke="#c9d1e0" />
                        <RTooltip cursor={{ fill: "rgb(23 43 77 / 0.04)" }} content={<ChartTooltip format={(n) => money(n)} labelFormat={(l) => fmtMonth(l, lang, true)} />} />
                        <Bar dataKey="cashIn" name={t("Cash in", "Tunai masuk")} fill={CASH_IN} radius={[4, 4, 0, 0]} maxBarSize={18} animationDuration={900} />
                        <Bar dataKey="cashOut" name={t("Cash out", "Tunai keluar")} fill={CASH_OUT} radius={[4, 4, 0, 0]} maxBarSize={18} animationDuration={900} animationBegin={120} />
                        <Line type="monotone" dataKey="netCash" name={t("Net cash flow", "Aliran tunai bersih")} stroke={NET} strokeWidth={2} dot={{ r: 2.5, fill: NET, strokeWidth: 0 }} activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }} animationDuration={1100} animationBegin={250} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </ChartFrame>
                </div>
              </>
            ) : (
              <AnalyticsLocked title={t("Cash flow chart", "Carta aliran tunai")} />
            )}
          </Card>
        </StaggerItem>

        {/* Profit per property */}
        <StaggerItem className="xl:col-span-2">
          <Card className="h-full">
            <CardHeader
              title={t("Profit per property", "Untung setiap hartanah")}
              subtitle={`${periodLabel} · ${t("all properties", "semua hartanah")}`}
              action={
                <Button asChild variant="ghost" size="sm">
                  <Link href="/reports?report=profitability">
                    {t("Report", "Laporan")} <ArrowRight />
                  </Link>
                </Button>
              }
            />
            {analytics ? (
              <div className="p-5 sm:p-6">
                <BarList
                  key={`pp-${period.from}-${period.to}`}
                  items={[...perf]
                    .sort((a, b) => b.profit - a.profit)
                    .map((r) => ({
                      key: r.property.id,
                      label: (
                        <Link href={`/properties/${r.property.id}`} className={cn("hover:text-royal hover:underline", propertyFilter === r.property.id && "font-semibold text-ink")}>
                          {r.property.name}
                        </Link>
                      ),
                      value: Math.max(0, r.profit),
                      display: money(r.profit, { decimals: false }),
                      hint: r.revenue > 0 ? `${percent((r.profit / r.revenue) * 100)} ${t("margin", "margin")}` : undefined,
                      color: seriesColor(properties.findIndex((x) => x.id === r.property.id) + 1),
                    }))}
                  emptyLabel={perf.length ? t("No profit recorded in this period.", "Tiada untung direkod dalam tempoh ini.") : t("No properties yet.", "Belum ada hartanah.")}
                />
                {perf.length > 0 && (
                  <div className="-mx-5 mt-5 border-t border-line-soft sm:-mx-6">
                    <Table className="text-[13px]">
                      <thead>
                        <tr>
                          <Th>{t("Property", "Hartanah")}</Th>
                          <Th className="px-3 text-right">{t("Income", "Pendapatan")}</Th>
                          <Th className="px-3 text-right">{t("Expenses", "Belanja")}</Th>
                          <Th className="px-3 text-right">{t("Profit", "Untung")}</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {perf.map((r) => (
                          <Tr key={r.property.id}>
                            <Td className="max-w-[130px] truncate px-3">{r.property.name}</Td>
                            <Td className="tabular whitespace-nowrap px-3 text-right">{money(r.revenue, { decimals: false })}</Td>
                            <Td className="tabular whitespace-nowrap px-3 text-right">{money(r.expenses, { decimals: false })}</Td>
                            <Td className="tabular whitespace-nowrap px-3 text-right font-semibold">{money(r.profit, { decimals: false })}</Td>
                          </Tr>
                        ))}
                        {overheads > 0.004 && (
                          <Tr>
                            <Td className="px-3 text-muted">{t("Business-wide overheads", "Overhed seluruh perniagaan")}</Td>
                            <Td className="px-3 text-right text-faint">—</Td>
                            <Td className="tabular whitespace-nowrap px-3 text-right">{money(overheads, { decimals: false })}</Td>
                            <Td className="tabular whitespace-nowrap px-3 text-right font-semibold">{money(-overheads, { decimals: false })}</Td>
                          </Tr>
                        )}
                      </tbody>
                    </Table>
                  </div>
                )}
                {overheads > 0.004 && (
                  <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-muted">
                    <ArrowDown className="mt-0.5 size-3 shrink-0" />
                    {t(
                      "Salaries and other business-wide costs are not split across properties, so property profits add up to more than the business total.",
                      "Gaji dan kos seluruh perniagaan tidak dibahagi antara hartanah, jadi jumlah untung hartanah melebihi jumlah perniagaan.",
                    )}
                  </p>
                )}
              </div>
            ) : (
              <AnalyticsLocked title={t("Property profitability comparison", "Perbandingan keuntungan hartanah")} />
            )}
          </Card>
        </StaggerItem>
      </Stagger>

      {/* Comparison strip against the previous period */}
      <Stagger className="mt-4">
        <StaggerItem>
          <Card>
            <CardHeader title={t("Compared with the previous period", "Berbanding tempoh sebelumnya")} subtitle={vs} />
            <div className="pt-3">
              <Table>
                <thead>
                  <tr>
                    <Th>{t("Measure", "Ukuran")}</Th>
                    <Th className="text-right">{periodLabel}</Th>
                    <Th className="text-right">{t("Previous", "Sebelum")}</Th>
                    <Th className="text-right">{t("Change", "Perubahan")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { label: t("Gross revenue", "Hasil kasar"), a: gross, b: prevGross, up: true },
                    { label: t("Total income", "Jumlah pendapatan"), a: k.revenue, b: p.revenue, up: true },
                    { label: t("Total expenses", "Jumlah perbelanjaan"), a: k.expenses, b: p.expenses, up: false },
                    { label: t("Net operating profit", "Untung operasi bersih"), a: k.netProfit, b: p.netProfit, up: true },
                    { label: t("Net cash flow", "Aliran tunai bersih"), a: k.cash.net, b: p.cash.net, up: true },
                  ].map((r) => (
                    <Tr key={r.label}>
                      <Td className="font-medium">{r.label}</Td>
                      <Td className="tabular text-right font-semibold">{money(r.a)}</Td>
                      <Td className="tabular text-right text-ink-2">{money(r.b)}</Td>
                      <Td className="text-right">
                        <Delta value={pctChange(r.a, r.b)} goodWhenUp={r.up} />
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </div>
          </Card>
        </StaggerItem>
      </Stagger>
    </div>
  );
}
