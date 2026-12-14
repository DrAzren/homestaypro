"use client";

import {
  ArrowRight,
  BedDouble,
  Building2,
  CalendarCheck,
  LogIn,
  LogOut,
  PiggyBank,
  Plus,
  SprayCan,
  TrendingUp,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from "recharts";
import { BookingStatusBadge } from "@/components/bookings/badges";
import { AXIS, BarList, CHART_MARGIN, ChartFrame, ChartTooltip, GRID, LegendRow } from "@/components/charts";
import { KpiCard } from "@/components/kpi-card";
import { CountUp, FadeIn, ProgressBar, Ring, Stagger, StaggerItem } from "@/components/motion";
import { PRESET_LABEL } from "@/components/shell/topbar";
import { Button } from "@/components/ui/button";
import { DateRangePicker } from "@/components/ui/date-picker";
import { Avatar, Card, CardHeader, DemoTag, Segmented } from "@/components/ui/display";
import { kpis, monthlySeries, outstandingBalances, propertyPerformance, sourceBreakdown } from "@/lib/calc/finance";
import { BOOKING_SOURCE, seriesColor, TASK_STATUS } from "@/lib/constants";
import { klHour, lastMonths, today } from "@/lib/dates";
import { fmtDate, fmtMonth, fmtMonthShort, fmtRange, money, moneyCompact, pctChange, percent } from "@/lib/format";
import type { PeriodPreset } from "@/lib/types";
import { byId, cn } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useCan, useLang, usePeriod, usePropertyFilter, useScopedDataset, useT } from "@/store/hooks";
import { ui, useUi } from "@/store/ui";

export function OverviewScreen() {
  const t = useT();
  const lang = useLang();
  const profile = useApp((s) => s.profile);
  const isDemo = useApp((s) => s.mode === "demo");
  const guests = useApp((s) => s.guests);
  const allProperties = useApp((s) => s.properties);
  const tasks = useApp((s) => s.housekeeping_tasks);
  const staff = useApp((s) => s.staff);
  const data = useScopedDataset();
  const propertyFilter = usePropertyFilter();
  const { preset, period, previous } = usePeriod();
  const custom = useUi((s) => s.custom);
  const canManage = useCan("bookings.manage");
  const canFinance = useCan("finance.view");
  const [rank, setRank] = React.useState<"revenue" | "profit" | "bookings">("revenue");

  const now = today();
  const k = React.useMemo(() => kpis(data, period), [data, period]);
  const prev = React.useMemo(() => kpis(data, previous), [data, previous]);
  const months = React.useMemo(() => lastMonths(12, now), [now]);
  const series = React.useMemo(() => monthlySeries(data, months), [data, months]);
  const sources = React.useMemo(() => sourceBreakdown(data, period).filter((s) => s.bookings > 0), [data, period]);
  const performance = React.useMemo(() => propertyPerformance(data, period), [data, period]);
  const owed = React.useMemo(() => outstandingBalances(data), [data]);

  const guestMap = React.useMemo(() => byId(guests), [guests]);
  const propMap = React.useMemo(() => byId(allProperties), [allProperties]);
  const staffMap = React.useMemo(() => byId(staff), [staff]);
  const arrivals = data.bookings.filter((b) => b.check_in === now && (b.status === "confirmed" || b.status === "checked_in"));
  const departures = data.bookings.filter((b) => b.check_out === now && (b.status === "checked_in" || b.status === "checked_out"));
  const openTasks = tasks
    .filter((x) => x.status !== "completed" && (propertyFilter === "all" || x.property_id === propertyFilter))
    .sort((a, b) => (a.due_date < b.due_date ? -1 : 1));

  const hour = klHour();
  const greeting = hour < 12 ? t("Good morning", "Selamat pagi") : hour < 18 ? t("Good afternoon", "Selamat petang") : t("Good evening", "Selamat malam");
  const firstName = profile?.full_name?.split(" ")[0] || t("there", "");
  const vs =
    preset === "today"
      ? t("vs yesterday", "berbanding semalam")
      : preset === "week"
        ? t("vs last week", "berbanding minggu lepas")
        : preset === "month"
          ? t("vs last month", "berbanding bulan lepas")
          : preset === "year"
            ? t("vs last year", "berbanding tahun lepas")
            : t("vs previous period", "berbanding tempoh sebelum");
  const periodLabel = preset === "custom" ? fmtRange(period.from, period.to) : t(PRESET_LABEL[preset]);
  const spark = (pick: (m: (typeof series)[number]) => number) => series.slice(-6).map(pick);

  const rankItems = [...performance]
    .sort((a, b) => b[rank] - a[rank])
    .map((p, i) => ({
      key: p.property.id,
      label: (
        <Link href={`/properties/${p.property.id}`} className="hover:text-royal hover:underline">
          {p.property.name}
        </Link>
      ),
      value: Math.max(0, p[rank]),
      display: rank === "bookings" ? p.bookings : money(p[rank], { decimals: false }),
      hint: rank === "bookings" ? t("bookings", "tempahan") : undefined,
      color: seriesColor(allProperties.findIndex((x) => x.id === p.property.id) + 1 || i + 1),
    }));

  return (
    <div>
      {/* Header */}
      <FadeIn className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[30px]">
              {greeting}
              {firstName ? `, ${firstName}` : ""}
            </h1>
            {isDemo && <DemoTag>{t("Demo data", "Data demo")}</DemoTag>}
          </div>
          <p className="mt-1.5 text-sm text-muted">
            {t("Here's what's happening with your homestay business.", "Inilah perkembangan terkini perniagaan homestay anda.")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<PeriodPreset>
            id="overview-period"
            value={preset}
            onChange={(p) => {
              if (p !== "custom") useUi.setState({ preset: p });
              else if (custom) useUi.setState({ preset: "custom" });
            }}
            options={(["today", "week", "month", "year"] as PeriodPreset[]).map((p) => ({ value: p, label: t(PRESET_LABEL[p]) }))}
          />
          <DateRangePicker value={preset === "custom" ? custom : null} onChange={(range) => useUi.setState({ preset: "custom", custom: range })}>
            <button
              type="button"
              className={cn(
                "tabular inline-flex h-10 items-center rounded-[12px] border px-3 text-[13px] font-medium transition-colors",
                preset === "custom" ? "border-royal bg-royal-50 text-royal-700" : "border-line bg-surface text-ink-2 hover:bg-canvas",
              )}
            >
              {preset === "custom" ? fmtRange(period.from, period.to) : t("Custom", "Tersuai")}
            </button>
          </DateRangePicker>
          {canManage && (
            <Button onClick={() => ui.newBooking()}>
              <Plus /> {t("New booking", "Tempahan baharu")}
            </Button>
          )}
        </div>
      </FadeIn>

      {/* KPI cards */}
      <Stagger className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          label={t("Total Revenue", "Jumlah Hasil")}
          value={k.revenue}
          format={(n) => money(n, { decimals: false })}
          icon={TrendingUp}
          delta={pctChange(k.revenue, prev.revenue)}
          caption={vs}
          spark={spark((m) => m.income)}
          info={t(
            "Value of confirmed, in-house and completed bookings checking in during the period, plus other income.",
            "Nilai tempahan yang disahkan, sedang menginap dan selesai yang daftar masuk dalam tempoh ini, serta pendapatan lain.",
          )}
        />
        <KpiCard
          label={t("Total Bookings", "Jumlah Tempahan")}
          value={k.bookings}
          format={(n) => String(Math.round(n))}
          icon={CalendarCheck}
          tint="violet"
          delta={pctChange(k.bookings, prev.bookings)}
          caption={vs}
          spark={spark((m) => m.bookings)}
          sparkColor="var(--color-series-7)"
          info={t("Bookings checking in during the period, excluding cancellations.", "Tempahan yang daftar masuk dalam tempoh ini, tidak termasuk pembatalan.")}
        />
        <KpiCard
          label={t("Occupancy Rate", "Kadar Penghunian")}
          value={k.occupancy.rate}
          format={(n) => percent(n, 1)}
          icon={BedDouble}
          tint="success"
          delta={pctChange(k.occupancy.rate, prev.occupancy.rate)}
          caption={vs}
          spark={spark((m) => m.occupancy)}
          sparkColor="var(--color-series-3)"
          info={t(
            `${k.occupancy.bookedNights} booked nights out of ${k.occupancy.availableNights} available nights.`,
            `${k.occupancy.bookedNights} malam ditempah daripada ${k.occupancy.availableNights} malam tersedia.`,
          )}
        />
        <KpiCard
          label={t("Total Properties", "Jumlah Hartanah")}
          value={k.totalProperties}
          format={(n) => String(Math.round(n))}
          icon={Building2}
          tint="navy"
          caption={t(`${k.activeProperties} active`, `${k.activeProperties} aktif`)}
        />
        <KpiCard
          label={t("Pending Payments", "Bayaran Tertunggak")}
          value={k.outstanding}
          format={(n) => money(n, { decimals: false })}
          icon={Wallet}
          tint="warning"
          caption={t(`${k.outstandingCount} booking${k.outstandingCount === 1 ? "" : "s"} with a balance`, `${k.outstandingCount} tempahan berbaki`)}
          info={t("Balances still owed on confirmed, in-house and completed stays, as of now.", "Baki yang masih terhutang untuk penginapan yang disahkan, sedang menginap dan selesai, setakat ini.")}
        />
        <KpiCard
          label={t("Net Profit", "Untung Bersih")}
          value={k.netProfit}
          format={(n) => money(n, { decimals: false })}
          icon={PiggyBank}
          tint={k.netProfit >= 0 ? "success" : "danger"}
          delta={pctChange(k.netProfit, prev.netProfit)}
          caption={vs}
          spark={spark((m) => m.profit)}
          sparkColor="var(--color-series-3)"
          info={t(
            `Revenue ${money(k.revenue)} minus expenses ${money(k.expenses)} for the period (accounting basis, not cash).`,
            `Hasil ${money(k.revenue)} tolak perbelanjaan ${money(k.expenses)} bagi tempoh ini (asas perakaunan, bukan tunai).`,
          )}
        />
      </Stagger>

      <Stagger className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* A. Revenue overview */}
        <StaggerItem className="xl:col-span-2">
          <Card className="h-full">
            <CardHeader
              title={t("Revenue Overview", "Gambaran Hasil")}
              subtitle={t("Income versus expenses, last 12 months", "Pendapatan berbanding perbelanjaan, 12 bulan lepas")}
              action={
                canFinance ? (
                  <Button asChild variant="ghost" size="sm">
                    <Link href="/expenses">
                      {t("Finance", "Kewangan")} <ArrowRight />
                    </Link>
                  </Button>
                ) : undefined
              }
            />
            <div className="px-5 pt-3 sm:px-6">
              <LegendRow
                items={[
                  { label: t("Income", "Pendapatan"), color: "var(--color-series-1)" },
                  { label: t("Expenses", "Perbelanjaan"), color: "var(--color-series-2)" },
                ]}
              />
            </div>
            <div className="px-2 pb-4 pt-2 sm:px-3">
              <ChartFrame height={290} label={t("Line chart of monthly income and expenses", "Carta garis pendapatan dan perbelanjaan bulanan")}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={series} margin={CHART_MARGIN}>
                    <defs>
                      <linearGradient id="ov-income" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--color-series-1)" stopOpacity={0.18} />
                        <stop offset="100%" stopColor="var(--color-series-1)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid {...GRID} />
                    <XAxis dataKey="key" {...AXIS} tickFormatter={(v) => fmtMonthShort(v, lang)} tickMargin={8} interval="preserveStartEnd" minTickGap={16} />
                    <YAxis {...AXIS} width={64} tickFormatter={(v) => moneyCompact(v)} />
                    <RTooltip
                      cursor={{ stroke: "#c9d1e0", strokeWidth: 1 }}
                      content={<ChartTooltip format={(n) => money(n)} labelFormat={(l) => fmtMonth(l, lang, true)} />}
                    />
                    <Area type="monotone" dataKey="income" name={t("Income", "Pendapatan")} stroke="var(--color-series-1)" strokeWidth={2} fill="url(#ov-income)" dot={false} activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }} animationDuration={1100} />
                    <Area type="monotone" dataKey="expenses" name={t("Expenses", "Perbelanjaan")} stroke="var(--color-series-2)" strokeWidth={2} fill="transparent" dot={false} activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }} animationDuration={1100} animationBegin={150} />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartFrame>
            </div>
          </Card>
        </StaggerItem>

        {/* C. Occupancy */}
        <StaggerItem>
          <Card className="h-full">
            <CardHeader title={t("Occupancy", "Penghunian")} subtitle={periodLabel} />
            <div className="flex flex-col items-center px-5 pb-5 pt-4 sm:px-6">
              <Ring key={`${period.from}-${period.to}-${propertyFilter}`} value={k.occupancy.rate} size={148} stroke={13} color="var(--color-series-1)">
                <span className="text-[28px] font-semibold tracking-tight text-ink">
                  <CountUp value={k.occupancy.rate} format={(n) => percent(n, 0)} />
                </span>
                <span className="text-[11px] font-medium text-muted">{t("overall", "keseluruhan")}</span>
              </Ring>
              <p className="tabular mt-3 text-xs text-muted">
                {k.occupancy.bookedNights} / {k.occupancy.availableNights} {t("nights booked", "malam ditempah")}
              </p>
              <div className="mt-5 w-full space-y-3.5 border-t border-line-soft pt-4">
                {performance.length === 0 && <p className="py-4 text-center text-sm text-muted">{t("No properties yet.", "Belum ada hartanah.")}</p>}
                {[...performance]
                  .sort((a, b) => b.occupancy - a.occupancy)
                  .map((p) => (
                    <div key={p.property.id}>
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-[13px]">
                        <span className="truncate text-ink-2">{p.property.name}</span>
                        <span className="tabular font-semibold text-ink">{percent(p.occupancy, 0)}</span>
                      </div>
                      <ProgressBar key={`${period.from}-${p.property.id}`} value={p.occupancy} color={seriesColor(allProperties.findIndex((x) => x.id === p.property.id) + 1)} label={p.property.name} />
                    </div>
                  ))}
              </div>
            </div>
          </Card>
        </StaggerItem>

        {/* B. Booking analytics */}
        <StaggerItem className="xl:col-span-2">
          <Card className="h-full">
            <CardHeader
              title={t("Booking Analytics", "Analitik Tempahan")}
              subtitle={t("Bookings per month and where they come from", "Tempahan setiap bulan dan sumbernya")}
            />
            <div className="grid gap-6 px-5 pb-5 pt-4 sm:px-6 md:grid-cols-5">
              <div className="md:col-span-3">
                <p className="mb-1 text-xs font-medium text-muted">{t("Booking trend · last 12 months", "Trend tempahan · 12 bulan lepas")}</p>
                <ChartFrame height={230} label={t("Bar chart of bookings per month", "Carta bar tempahan setiap bulan")} className="-ml-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={series} margin={CHART_MARGIN} barCategoryGap="28%">
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="key" {...AXIS} tickFormatter={(v) => fmtMonthShort(v, lang)} tickMargin={8} interval="preserveStartEnd" minTickGap={12} />
                      <YAxis {...AXIS} width={32} allowDecimals={false} />
                      <RTooltip cursor={{ fill: "rgb(65 105 225 / 0.06)" }} content={<ChartTooltip labelFormat={(l) => fmtMonth(l, lang, true)} />} />
                      <Bar dataKey="bookings" name={t("Bookings", "Tempahan")} fill="var(--color-series-1)" radius={[4, 4, 0, 0]} maxBarSize={28} animationDuration={900} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartFrame>
              </div>
              <div className="md:col-span-2">
                <div className="mb-3 flex items-baseline justify-between">
                  <p className="text-xs font-medium text-muted">
                    {t("Booking sources", "Sumber tempahan")} · {periodLabel}
                  </p>
                  <p className="tabular text-xs text-muted">
                    <span className="text-base font-semibold text-ink">{k.bookings}</span> {t("total", "jumlah")}
                  </p>
                </div>
                <BarList
                  emptyLabel={t("No bookings in this period.", "Tiada tempahan dalam tempoh ini.")}
                  items={sources.map((s) => ({
                    key: s.source,
                    label: t(BOOKING_SOURCE[s.source]),
                    value: s.bookings,
                    hint: percent(s.share, 0),
                    color: seriesColor(BOOKING_SOURCE[s.source].series),
                  }))}
                />
              </div>
            </div>
          </Card>
        </StaggerItem>

        {/* D. Property performance */}
        <StaggerItem>
          <Card className="h-full">
            <CardHeader title={t("Property Performance", "Prestasi Hartanah")} subtitle={periodLabel} />
            <div className="px-5 pb-5 pt-4 sm:px-6">
              <Segmented
                id="overview-rank"
                size="sm"
                value={rank}
                onChange={setRank}
                options={[
                  { value: "revenue", label: t("Revenue", "Hasil") },
                  { value: "profit", label: t("Profit", "Untung") },
                  { value: "bookings", label: t("Bookings", "Tempahan") },
                ]}
              />
              <BarList key={rank} className="mt-5" items={rankItems} emptyLabel={t("No activity in this period.", "Tiada aktiviti dalam tempoh ini.")} />
              {rank === "profit" && (
                <p className="mt-4 text-xs leading-relaxed text-muted">
                  {t(
                    "Profit per property excludes business-wide overheads such as salaries.",
                    "Untung setiap hartanah tidak termasuk kos am perniagaan seperti gaji.",
                  )}
                </p>
              )}
            </div>
          </Card>
        </StaggerItem>
      </Stagger>

      {/* Upcoming activities */}
      <FadeIn delay={0.25} className="mt-8">
        <h2 className="mb-3 text-lg font-semibold tracking-tight text-ink">{t("Upcoming Activities", "Aktiviti Akan Datang")}</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
          <ActivityCard
            icon={LogIn}
            tint="bg-royal-50 text-royal"
            title={t("Today's check-ins", "Daftar masuk hari ini")}
            count={arrivals.length}
            empty={t("No arrivals today.", "Tiada ketibaan hari ini.")}
            href="/bookings"
          >
            {arrivals.map((b) => (
              <ActivityRow
                key={b.id}
                onClick={() => ui.openBooking(b.id)}
                name={guestMap.get(b.guest_id)?.full_name ?? "—"}
                sub={`${propMap.get(b.property_id)?.name ?? ""} · ${b.guests_count} ${t("guests", "tetamu")}`}
                right={<BookingStatusBadge status={b.status} />}
              />
            ))}
          </ActivityCard>
          <ActivityCard
            icon={LogOut}
            tint="bg-navy/8 text-navy"
            title={t("Today's check-outs", "Daftar keluar hari ini")}
            count={departures.length}
            empty={t("No departures today.", "Tiada yang keluar hari ini.")}
            href="/bookings"
          >
            {departures.map((b) => (
              <ActivityRow
                key={b.id}
                onClick={() => ui.openBooking(b.id)}
                name={guestMap.get(b.guest_id)?.full_name ?? "—"}
                sub={`${propMap.get(b.property_id)?.name ?? ""} · ${t("by", "sebelum")} ${propMap.get(b.property_id)?.check_out_time ?? ""}`}
                right={<BookingStatusBadge status={b.status} />}
              />
            ))}
          </ActivityCard>
          <ActivityCard
            icon={Wallet}
            tint="bg-warning-soft text-warning-ink"
            title={t("Pending payments", "Bayaran tertunggak")}
            count={owed.length}
            empty={t("Every booking is paid up.", "Semua tempahan telah dibayar.")}
            href="/payments?tab=outstanding"
          >
            {owed.slice(0, 5).map(({ booking: b, summary }) => (
              <ActivityRow
                key={b.id}
                onClick={() => ui.openBooking(b.id)}
                name={guestMap.get(b.guest_id)?.full_name ?? "—"}
                sub={`${b.reference} · ${t("check-in", "daftar masuk")} ${fmtDate(b.check_in)}`}
                right={<span className="tabular text-sm font-semibold text-danger-ink">{money(summary.outstanding, { decimals: false })}</span>}
              />
            ))}
          </ActivityCard>
          <ActivityCard
            icon={SprayCan}
            tint="bg-success-soft text-success"
            title={t("Housekeeping tasks", "Tugasan pembersihan")}
            count={openTasks.length}
            empty={t("All properties are clean and ready.", "Semua hartanah bersih dan sedia.")}
            href="/housekeeping"
          >
            {openTasks.slice(0, 5).map((task) => (
              <ActivityRow
                key={task.id}
                href="/housekeeping"
                name={propMap.get(task.property_id)?.name ?? "—"}
                sub={`${fmtDate(task.due_date)} · ${staffMap.get(task.assignee_id ?? "")?.full_name ?? t("Unassigned", "Belum diagih")}`}
                avatar={false}
                right={
                  <span className={cn("text-xs font-medium", task.status === "in_progress" ? "text-royal-700" : "text-warning-ink")}>
                    {t(TASK_STATUS[task.status])}
                  </span>
                }
              />
            ))}
          </ActivityCard>
        </div>
      </FadeIn>
    </div>
  );
}

function ActivityCard({
  icon: Icon,
  tint,
  title,
  count,
  empty,
  href,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tint: string;
  title: string;
  count: number;
  empty: string;
  href: string;
  children: React.ReactNode;
}) {
  const t = useT();
  return (
    <Card hover className="flex flex-col">
      <div className="flex items-center gap-3 px-5 pt-5">
        <span className={cn("flex size-9 items-center justify-center rounded-[11px]", tint)}>
          <Icon className="size-[17px]" />
        </span>
        <h3 className="flex-1 text-sm font-semibold text-ink">{title}</h3>
        <span className="tabular rounded-full bg-navy/5 px-2 py-0.5 text-xs font-semibold text-ink-2">{count}</span>
      </div>
      <div className="flex-1 px-2.5 py-2">
        {count === 0 ? <p className="px-2.5 py-6 text-center text-[13px] text-muted">{empty}</p> : <ul>{children}</ul>}
      </div>
      <Link href={href} className="flex items-center justify-between border-t border-line-soft px-5 py-3 text-[13px] font-medium text-royal transition-colors hover:bg-royal-50/60">
        {t("View all", "Lihat semua")} <ArrowRight className="size-4" />
      </Link>
    </Card>
  );
}

function ActivityRow({
  name,
  sub,
  right,
  onClick,
  href,
  avatar = true,
}: {
  name: string;
  sub: string;
  right: React.ReactNode;
  onClick?: () => void;
  href?: string;
  avatar?: boolean;
}) {
  const inner = (
    <>
      {avatar && <Avatar name={name} size={32} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-ink">{name}</span>
        <span className="block truncate text-xs text-muted">{sub}</span>
      </span>
      <span className="shrink-0">{right}</span>
    </>
  );
  const cls = "flex w-full items-center gap-3 rounded-[12px] px-2.5 py-2 text-left transition-colors hover:bg-royal-50/60";
  return (
    <li>
      {href ? (
        <Link href={href} className={cls}>
          {inner}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={cls}>
          {inner}
        </button>
      )}
    </li>
  );
}
