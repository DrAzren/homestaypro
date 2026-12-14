"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Bath,
  BedDouble,
  Building2,
  CalendarCheck,
  CalendarPlus,
  CalendarX2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  MoreHorizontal,
  Pencil,
  PiggyBank,
  SearchX,
  SprayCan,
  Trash2,
  TrendingUp,
  Users,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import * as React from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from "recharts";
import { BookingStatusBadge, SourceTag } from "@/components/bookings/badges";
import { AXIS, BarList, CHART_MARGIN, ChartFrame, ChartTooltip, GRID, LegendRow } from "@/components/charts";
import { KpiCard } from "@/components/kpi-card";
import { CountUp, EASE, FadeIn, Ring, Stagger, StaggerItem } from "@/components/motion";
import { confirmDeleteProperty } from "@/components/properties/delete-property";
import { liveStatus } from "@/components/properties/live-status";
import { PropertyFormDialog } from "@/components/properties/property-form";
import { PRESET_LABEL } from "@/components/shell/topbar";
import { Button } from "@/components/ui/button";
import { Avatar, Badge, Card, CardHeader, DemoTag, EmptyState, Segmented } from "@/components/ui/display";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/overlay";
import { nights, rateKind } from "@/lib/calc/bookings";
import { kpis, monthlySeries, scopeToProperty, sourceBreakdown } from "@/lib/calc/finance";
import { BOOKING_SOURCE, FACILITIES, ISSUE_PRIORITY, ISSUE_STATUS, PROPERTY_STATUS, seriesColor, TASK_STATUS } from "@/lib/constants";
import { endOfMonth, lastMonths, today } from "@/lib/dates";
import { fmtDate, fmtMonth, fmtMonthShort, fmtRange, money, moneyCompact, pctChange, percent } from "@/lib/format";
import type { Booking, Property } from "@/lib/types";
import { byId, cn } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useCan, useDataset, useFeature, useLang, usePeriod, useT } from "@/store/hooks";
import { ui } from "@/store/ui";

/* ───────────────────────────── Gallery ───────────────────────────── */

function Gallery({ property }: { property: Property }) {
  const t = useT();
  const photos = property.photos;
  const [index, setIndex] = React.useState(0);
  const i = Math.min(index, Math.max(0, photos.length - 1));
  const go = (step: number) => setIndex((i + step + photos.length) % photos.length);

  if (photos.length === 0) {
    return (
      <div className="card flex aspect-[16/9] flex-col items-center justify-center gap-2 overflow-hidden bg-[linear-gradient(135deg,#e8efff_0%,#f4f7fc_55%,#dcebff_100%)] text-center">
        <Building2 className="size-10 text-royal/50" strokeWidth={1.5} />
        <p className="text-sm text-muted">{t("No photographs yet", "Belum ada gambar")}</p>
      </div>
    );
  }

  return (
    <div>
      <div
        className="card group relative aspect-[16/9] overflow-hidden bg-navy/5"
        tabIndex={photos.length > 1 ? 0 : -1}
        role="group"
        aria-roledescription="carousel"
        aria-label={t(`Photographs of ${property.name}`, `Gambar ${property.name}`)}
        onKeyDown={(e) => {
          if (photos.length < 2) return;
          if (e.key === "ArrowRight") go(1);
          if (e.key === "ArrowLeft") go(-1);
        }}
      >
        <AnimatePresence initial={false}>
          <motion.img
            key={photos[i]}
            src={photos[i]}
            alt={t(`${property.name} — photo ${i + 1} of ${photos.length}`, `${property.name} — gambar ${i + 1} daripada ${photos.length}`)}
            className="absolute inset-0 size-full object-cover"
            initial={{ opacity: 0, scale: 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
          />
        </AnimatePresence>
        {photos.length > 1 && (
          <>
            {([-1, 1] as const).map((step) => (
              <button
                key={step}
                type="button"
                onClick={() => go(step)}
                aria-label={step < 0 ? t("Previous photo", "Gambar sebelum") : t("Next photo", "Gambar seterusnya")}
                className={cn(
                  "absolute top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink shadow-[var(--shadow-lift)] backdrop-blur transition-all duration-200 hover:bg-white active:scale-95 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100",
                  step < 0 ? "left-3" : "right-3",
                )}
              >
                {step < 0 ? <ChevronLeft className="size-5" /> : <ChevronRight className="size-5" />}
              </button>
            ))}
            <span className="tabular absolute bottom-3 right-3 rounded-full bg-navy/70 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
              {i + 1} / {photos.length}
            </span>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <div className="scroll-thin mt-3 flex gap-2.5 overflow-x-auto pb-1">
          {photos.map((src, n) => (
            <button
              key={`${n}-${src.slice(-20)}`}
              type="button"
              onClick={() => setIndex(n)}
              aria-label={t(`Show photo ${n + 1}`, `Papar gambar ${n + 1}`)}
              aria-current={n === i}
              className={cn(
                "relative aspect-[4/3] h-16 shrink-0 overflow-hidden rounded-[12px] border-2 transition-all duration-200 sm:h-[72px]",
                n === i ? "border-royal shadow-[0_0_0_3px_rgb(65_105_225/0.15)]" : "border-transparent opacity-70 hover:opacity-100",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────────── Small parts ───────────────────────────── */

function Fact({ icon: Icon, label, value, wide }: { icon: React.ElementType; label: string; value: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn("flex gap-2.5 rounded-[14px] bg-canvas px-3 py-3", wide ? "col-span-3 items-center" : "flex-col")}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-surface text-royal shadow-[0_1px_2px_rgb(23_43_77/0.08)]">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted">{label}</p>
        <p className="tabular text-sm font-semibold text-ink">{value}</p>
      </div>
    </div>
  );
}

function ViewAll({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Button asChild variant="ghost" size="sm">
      <Link href={href}>
        {children} <ArrowRight />
      </Link>
    </Button>
  );
}

/* ───────────────────────────── Screen ───────────────────────────── */

export function PropertyDetailScreen() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(String(params?.id ?? ""));

  const data = useDataset();
  const properties = useApp((s) => s.properties);
  const guests = useApp((s) => s.guests);
  const staff = useApp((s) => s.staff);
  const allTasks = useApp((s) => s.housekeeping_tasks);
  const allIssues = useApp((s) => s.maintenance_issues);
  const isDemo = useApp((s) => s.mode === "demo");
  const canManage = useCan("properties.manage");
  const canBook = useCan("bookings.manage");
  const canFinance = useCan("finance.view");
  const canHousekeeping = useCan("housekeeping.view");
  const canMaintenance = useCan("maintenance.view");
  const hasHousekeeping = useFeature("housekeeping");
  const hasMaintenance = useFeature("maintenance");
  const { preset, period, previous } = usePeriod();

  const [editing, setEditing] = React.useState(false);
  const [tab, setTab] = React.useState<"upcoming" | "past">("upcoming");

  const property = properties.find((p) => p.id === id);
  const now = today();
  const scoped = React.useMemo(() => scopeToProperty(data, id), [data, id]);
  const months = React.useMemo(() => lastMonths(12, now), [now]);
  const series = React.useMemo(() => monthlySeries(scoped, months), [scoped, months]);
  const k = React.useMemo(() => kpis(scoped, period), [scoped, period]);
  const prev = React.useMemo(() => kpis(scoped, previous), [scoped, previous]);
  const yearPeriod = React.useMemo(() => ({ from: `${months[0]}-01`, to: endOfMonth(now) }), [months, now]);
  const sources = React.useMemo(() => sourceBreakdown(scoped, yearPeriod).filter((s) => s.bookings > 0), [scoped, yearPeriod]);
  const guestMap = React.useMemo(() => byId(guests), [guests]);
  const staffMap = React.useMemo(() => byId(staff), [staff]);

  if (!property) {
    return (
      <FadeIn>
        <Card>
          <EmptyState
            icon={SearchX}
            title={t("Property not found", "Hartanah tidak ditemui")}
            description={t("It may have been deleted, or the link is incorrect.", "Mungkin telah dipadam, atau pautan tidak betul.")}
            action={
              <Button asChild variant="secondary">
                <Link href="/properties">
                  <ArrowLeft /> {t("Back to properties", "Kembali ke hartanah")}
                </Link>
              </Button>
            }
          />
        </Card>
      </FadeIn>
    );
  }

  const color = seriesColor(properties.findIndex((p) => p.id === property.id) + 1);
  const live = liveStatus(property, data.bookings, data.blocked_dates, now);
  const tonight = rateKind(now);
  const periodLabel = preset === "custom" ? fmtRange(period.from, period.to) : t(PRESET_LABEL[preset]);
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
  const spark = (pick: (m: (typeof series)[number]) => number) => series.slice(-6).map(pick);

  const upcoming = scoped.bookings
    .filter((b) => b.status !== "cancelled" && b.status !== "checked_out" && b.check_out >= now)
    .sort((a, b) => (a.check_in < b.check_in ? -1 : 1));
  const upcomingIds = new Set(upcoming.map((b) => b.id));
  const past = scoped.bookings.filter((b) => !upcomingIds.has(b.id)).sort((a, b) => (a.check_in > b.check_in ? -1 : 1));
  const rows = (tab === "upcoming" ? upcoming : past).slice(0, 8);
  const rowTotal = tab === "upcoming" ? upcoming.length : past.length;

  const issues = allIssues.filter((m) => m.property_id === property.id).sort((a, b) => (a.reported_at > b.reported_at ? -1 : 1));
  const openIssues = issues.filter((m) => m.status !== "resolved").length;
  const repairSpend = issues.reduce((s, m) => s + (m.status === "resolved" ? m.actual_cost : 0), 0);
  const tasks = allTasks
    .filter((x) => x.property_id === property.id)
    .sort((a, b) => {
      const ao = a.status === "completed" ? 1 : 0;
      const bo = b.status === "completed" ? 1 : 0;
      if (ao !== bo) return ao - bo;
      return ao ? (a.due_date > b.due_date ? -1 : 1) : a.due_date < b.due_date ? -1 : 1;
    });
  const openTasks = tasks.filter((x) => x.status !== "completed").length;

  const facilities = FACILITIES.filter((f) => property.facilities.includes(f.id));
  const customFacilities = property.facilities.filter((f) => !FACILITIES.some((x) => x.id === f));
  const hasHistory = series.some((m) => m.income > 0 || m.expenses > 0 || m.bookings > 0);

  const pricing: { key: string; label: string; note: string; value: number; current?: boolean }[] = [
    { key: "weekday", label: t("Weekday", "Hari biasa"), note: t("Sunday – Thursday nights", "Malam Ahad – Khamis"), value: property.weekday_price, current: tonight === "weekday" },
    { key: "weekend", label: t("Weekend", "Hujung minggu"), note: t("Friday & Saturday nights", "Malam Jumaat & Sabtu"), value: property.weekend_price, current: tonight === "weekend" },
    { key: "holiday", label: t("Public holiday", "Cuti umum"), note: t("Holidays and their eve", "Cuti umum dan malam sebelumnya"), value: property.holiday_price, current: tonight === "holiday" },
    { key: "cleaning", label: t("Cleaning fee", "Caj pembersihan"), note: t("Once per booking", "Sekali setiap tempahan"), value: property.cleaning_fee },
    { key: "deposit", label: t("Security deposit", "Deposit keselamatan"), note: t("Refundable", "Boleh dikembalikan"), value: property.security_deposit },
  ];

  const bookingRow = (b: Booking) => {
    const g = guestMap.get(b.guest_id);
    const n = nights(b);
    return (
      <li key={b.id}>
        <button
          type="button"
          onClick={() => ui.openBooking(b.id)}
          className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors duration-150 hover:bg-royal-50/50 sm:px-6"
        >
          <Avatar name={g?.full_name ?? "?"} size={36} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-ink">{g?.full_name ?? t("Unknown guest", "Tetamu tidak diketahui")}</span>
            <span className="tabular block truncate text-xs text-muted">
              {fmtRange(b.check_in, b.check_out)} · {n} {n === 1 ? t("night", "malam") : t("nights", "malam")} · {b.guests_count} {t("guests", "tetamu")}
            </span>
          </span>
          <span className="hidden shrink-0 lg:block">
            <SourceTag source={b.source} />
          </span>
          <span className="flex shrink-0 flex-col items-end gap-1">
            <BookingStatusBadge status={b.status} />
            {canFinance && <span className="tabular text-xs font-semibold text-ink">{money(b.total_amount)}</span>}
          </span>
        </button>
      </li>
    );
  };

  return (
    <div>
      {/* Header */}
      <FadeIn className="mb-6">
        <Link href="/properties" className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted transition-colors hover:text-royal">
          <ArrowLeft className="size-4" /> {t("Properties", "Hartanah")}
        </Link>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">{property.name}</h1>
              <Badge tone={live.tone} dot>
                {t(live)}
              </Badge>
              {property.status !== "active" && live.kind !== property.status && <Badge tone={PROPERTY_STATUS[property.status].tone}>{t(PROPERTY_STATUS[property.status])}</Badge>}
              {isDemo && <DemoTag>{t("Demo data", "Data demo")}</DemoTag>}
            </div>
            <p className="mt-1.5 flex items-start gap-1.5 text-sm text-muted">
              <MapPin className="mt-0.5 size-4 shrink-0" />
              <span>{[property.address, property.city, property.state].filter(Boolean).join(", ")}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canBook && property.status === "active" && (
              <Button onClick={() => ui.newBooking({ property_id: property.id })}>
                <CalendarPlus /> {t("New booking", "Tempahan baharu")}
              </Button>
            )}
            {canManage && (
              <>
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  <Pencil /> {t("Edit", "Kemas kini")}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="secondary" size="icon" aria-label={t("More actions", "Tindakan lain")}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem tone="danger" onSelect={() => confirmDeleteProperty(property, t, lang, () => router.replace("/properties"))}>
                      <Trash2 /> {t("Delete property", "Padam hartanah")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </div>
        </div>
      </FadeIn>

      {/* Gallery + at a glance */}
      <Stagger className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <StaggerItem className="xl:col-span-2">
          <Gallery key={property.id} property={property} />
        </StaggerItem>
        <StaggerItem>
          <Card className="h-full">
            <CardHeader title={t("At a glance", "Sepintas lalu")} subtitle={live.detail ? `${t(live)} · ${t(live.detail)}` : t(live)} />
            <div className="grid grid-cols-3 gap-2.5 px-5 pb-5 pt-4 sm:px-6">
              <Fact icon={Users} label={t("Guests", "Tetamu")} value={property.max_guests} />
              <Fact icon={BedDouble} label={t("Bedrooms", "Bilik tidur")} value={property.bedrooms} />
              <Fact icon={Bath} label={t("Bathrooms", "Bilik air")} value={property.bathrooms} />
              <Fact
                wide
                icon={Clock}
                label={t("Check-in from · check-out by", "Daftar masuk dari · keluar sebelum")}
                value={`${property.check_in_time} · ${property.check_out_time}`}
              />
            </div>
            {live.booking && (
              <div className="px-5 pb-5 sm:px-6">
                <button
                  type="button"
                  onClick={() => ui.openBooking(live.booking!.id)}
                  className="flex w-full items-center gap-3 rounded-[14px] border border-line p-3 text-left transition-all duration-200 hover:border-royal/40 hover:bg-royal-50/40"
                >
                  <Avatar name={guestMap.get(live.booking.guest_id)?.full_name ?? "?"} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-muted">
                      {live.kind === "available" ? t("Next arrival", "Ketibaan seterusnya") : live.kind === "arriving" ? t("Arriving today", "Tiba hari ini") : t("In house", "Sedang menginap")}
                    </span>
                    <span className="block truncate text-sm font-medium text-ink">{guestMap.get(live.booking.guest_id)?.full_name ?? "—"}</span>
                    <span className="tabular block text-xs text-muted">{fmtRange(live.booking.check_in, live.booking.check_out)}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted" />
                </button>
              </div>
            )}
            {property.description && (
              <p className="border-t border-line-soft px-5 py-4 text-sm leading-relaxed text-ink-2 sm:px-6">{property.description}</p>
            )}
          </Card>
        </StaggerItem>
      </Stagger>

      {/* KPIs for the selected period */}
      <div className="mb-3 mt-8 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight text-ink">{t("Performance", "Prestasi")}</h2>
        <p className="text-[13px] text-muted">
          {periodLabel} · {t("change the period in the top bar", "tukar tempoh di bar atas")}
        </p>
      </div>
      <Stagger key={`${period.from}-${period.to}`} className={cn("grid grid-cols-2 gap-3 sm:gap-4", canFinance ? "xl:grid-cols-4" : "xl:grid-cols-2")}>
        {canFinance && (
          <KpiCard
            label={t("Revenue", "Hasil")}
            value={k.revenue}
            format={(n) => money(n, { decimals: false })}
            icon={TrendingUp}
            tint="royal"
            delta={pctChange(k.revenue, prev.revenue)}
            caption={vs}
            spark={spark((m) => m.income)}
            sparkColor="var(--color-series-1)"
            info={t("Stays checking in during the period, plus other income recorded for this property.", "Penginapan yang daftar masuk dalam tempoh ini, serta pendapatan lain bagi hartanah ini.")}
          />
        )}
        {canFinance && (
          <KpiCard
            label={t("Net profit", "Untung bersih")}
            value={k.netProfit}
            format={(n) => money(n, { decimals: false })}
            icon={PiggyBank}
            tint="success"
            delta={pctChange(k.netProfit, prev.netProfit)}
            caption={vs}
            spark={spark((m) => m.profit)}
            sparkColor="var(--color-series-3)"
            info={t("Revenue minus expenses recorded against this property. Business-wide overheads are not included.", "Hasil tolak perbelanjaan hartanah ini. Kos overhed perniagaan tidak termasuk.")}
          />
        )}
        <KpiCard
          label={t("Bookings", "Tempahan")}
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
          label={t("Occupancy", "Penghunian")}
          value={k.occupancy.rate}
          format={(n) => percent(n, 1)}
          icon={BedDouble}
          tint="navy"
          delta={pctChange(k.occupancy.rate, prev.occupancy.rate)}
          caption={vs}
          spark={spark((m) => m.occupancy)}
          sparkColor={color}
          info={t("Booked nights ÷ available nights (blocked dates excluded).", "Malam ditempah ÷ malam tersedia (tarikh disekat dikecualikan).")}
        />
      </Stagger>

      {/* Charts */}
      <Stagger className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        {canFinance && (
          <StaggerItem className="xl:col-span-2">
            <Card className="h-full">
              <CardHeader
                title={t("Revenue vs expenses", "Hasil berbanding perbelanjaan")}
                subtitle={t("Last 12 months, this property only", "12 bulan lepas, hartanah ini sahaja")}
              />
              {hasHistory ? (
                <>
                  <div className="px-5 pt-3 sm:px-6">
                    <LegendRow
                      items={[
                        { label: t("Revenue", "Hasil"), color: "var(--color-series-1)" },
                        { label: t("Expenses", "Perbelanjaan"), color: "var(--color-series-2)" },
                      ]}
                    />
                  </div>
                  <div className="px-2 pb-4 pt-2 sm:px-3">
                    <ChartFrame height={280} label={t("Line chart of monthly revenue and expenses for this property", "Carta garis hasil dan perbelanjaan bulanan hartanah ini")}>
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={series} margin={CHART_MARGIN}>
                          <defs>
                            <linearGradient id="pd-income" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="var(--color-series-1)" stopOpacity={0.18} />
                              <stop offset="100%" stopColor="var(--color-series-1)" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid {...GRID} />
                          <XAxis dataKey="key" {...AXIS} tickFormatter={(v) => fmtMonthShort(v, lang)} tickMargin={8} interval="preserveStartEnd" minTickGap={16} />
                          <YAxis {...AXIS} width={64} tickFormatter={(v) => moneyCompact(v)} />
                          <RTooltip cursor={{ stroke: "#c9d1e0", strokeWidth: 1 }} content={<ChartTooltip format={(n) => money(n)} labelFormat={(l) => fmtMonth(l, lang, true)} />} />
                          <Area type="monotone" dataKey="income" name={t("Revenue", "Hasil")} stroke="var(--color-series-1)" strokeWidth={2} fill="url(#pd-income)" dot={false} activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }} animationDuration={1100} />
                          <Area type="monotone" dataKey="expenses" name={t("Expenses", "Perbelanjaan")} stroke="var(--color-series-2)" strokeWidth={2} fill="transparent" dot={false} activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }} animationDuration={1100} animationBegin={150} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </ChartFrame>
                  </div>
                </>
              ) : (
                <EmptyState
                  icon={TrendingUp}
                  title={t("No revenue or expenses yet", "Belum ada hasil atau perbelanjaan")}
                  description={t("Figures appear here once bookings or expenses are recorded for this property.", "Angka akan dipaparkan apabila tempahan atau perbelanjaan direkodkan bagi hartanah ini.")}
                />
              )}
            </Card>
          </StaggerItem>
        )}

        <StaggerItem className={canFinance ? undefined : "xl:col-span-3"}>
          <Card className="h-full">
            <CardHeader title={t("Occupancy", "Penghunian")} subtitle={periodLabel} />
            <div className={cn("flex flex-col items-center gap-5 px-5 pb-5 pt-4 sm:px-6", !canFinance && "md:flex-row md:items-center md:gap-8")}>
              <div className="flex shrink-0 flex-col items-center">
                <Ring key={`${period.from}-${period.to}`} value={k.occupancy.rate} size={136} stroke={12} color={color}>
                  <span className="text-[26px] font-semibold tracking-tight text-ink">
                    <CountUp value={k.occupancy.rate} format={(n) => percent(n, 0)} />
                  </span>
                  <span className="text-[11px] font-medium text-muted">{t("occupied", "dihuni")}</span>
                </Ring>
                <p className="tabular mt-3 text-xs text-muted">
                  {k.occupancy.bookedNights} / {k.occupancy.availableNights} {t("nights booked", "malam ditempah")}
                </p>
              </div>
              <div className="w-full min-w-0 border-t border-line-soft pt-4 md:flex-1">
                <p className="mb-1 text-xs font-medium text-ink-2">{t("Monthly occupancy · last 12 months", "Penghunian bulanan · 12 bulan lepas")}</p>
                <ChartFrame height={132} label={t("Bar chart of monthly occupancy rate", "Carta bar kadar penghunian bulanan")}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={series} margin={{ top: 6, right: 0, bottom: 0, left: 0 }} barCategoryGap="24%">
                      <CartesianGrid {...GRID} />
                      <XAxis dataKey="key" {...AXIS} tickFormatter={(v) => fmtMonthShort(v, lang)} tickMargin={6} interval="preserveStartEnd" minTickGap={14} />
                      <YAxis {...AXIS} width={36} domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v) => `${v}%`} />
                      <RTooltip cursor={{ fill: "rgb(23 43 77 / 0.04)" }} content={<ChartTooltip format={(n) => percent(n, 1)} labelFormat={(l) => fmtMonth(l, lang, true)} />} />
                      <Bar dataKey="occupancy" name={t("Occupancy", "Penghunian")} fill={color} radius={[4, 4, 0, 0]} maxBarSize={18} animationDuration={900} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartFrame>
              </div>
            </div>
          </Card>
        </StaggerItem>
      </Stagger>

      {/* Details */}
      <Stagger className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <StaggerItem>
          <Card className="h-full">
            <CardHeader title={t("Pricing", "Harga")} subtitle={t("Nightly rates and fees", "Kadar semalam dan caj")} />
            <ul className="px-5 pb-4 pt-3 sm:px-6">
              {pricing.map((row, i) => (
                <li key={row.key} className={cn("flex items-center justify-between gap-3 py-2.5", i > 0 && "border-t border-line-soft", i === 3 && "border-t-line")}>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 text-sm font-medium text-ink">
                      {row.label}
                      {row.current && (
                        <Badge tone="royal" className="px-2 text-[11px]">
                          {t("Tonight", "Malam ini")}
                        </Badge>
                      )}
                    </span>
                    <span className="block text-xs text-muted">{row.note}</span>
                  </span>
                  <span className="tabular shrink-0 text-[15px] font-semibold text-ink">{money(row.value)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </StaggerItem>

        <StaggerItem>
          <Card className="h-full">
            <CardHeader title={t("Facilities", "Kemudahan")} subtitle={t(`${property.facilities.length} available to guests`, `${property.facilities.length} tersedia untuk tetamu`)} />
            <div className="px-5 pb-5 pt-4 sm:px-6">
              {property.facilities.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">{t("No facilities listed yet.", "Belum ada kemudahan disenaraikan.")}</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {facilities.map((f) => (
                    <li key={f.id} className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-3 py-1.5 text-[13px] font-medium text-ink-2">
                      <Check className="size-3.5 text-success" strokeWidth={2.75} />
                      {t(f)}
                    </li>
                  ))}
                  {customFacilities.map((f) => (
                    <li key={f} className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-3 py-1.5 text-[13px] font-medium text-ink-2">
                      <Check className="size-3.5 text-success" strokeWidth={2.75} />
                      {f}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </StaggerItem>

        <StaggerItem className="lg:col-span-2 xl:col-span-1">
          <Card className="h-full">
            <CardHeader title={t("Booking sources", "Sumber tempahan")} subtitle={t("Last 12 months", "12 bulan lepas")} />
            <div className="px-5 pb-5 pt-4 sm:px-6">
              <BarList
                emptyLabel={t("No bookings in the last 12 months.", "Tiada tempahan dalam 12 bulan lepas.")}
                items={sources.map((s) => ({
                  key: s.source,
                  label: t(BOOKING_SOURCE[s.source]),
                  value: s.bookings,
                  display: s.bookings,
                  hint: percent(s.share, 0),
                  color: seriesColor(BOOKING_SOURCE[s.source].series),
                }))}
              />
            </div>
          </Card>
        </StaggerItem>
      </Stagger>

      {/* Bookings + care */}
      <Stagger className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <StaggerItem className="xl:col-span-2">
          <Card className="h-full">
            <CardHeader
              title={t("Bookings", "Tempahan")}
              subtitle={t(`${upcoming.length} upcoming · ${past.length} past`, `${upcoming.length} akan datang · ${past.length} lepas`)}
              action={
                <Segmented<"upcoming" | "past">
                  id="pd-bookings"
                  size="sm"
                  value={tab}
                  onChange={setTab}
                  options={[
                    { value: "upcoming", label: t("Upcoming", "Akan datang") },
                    { value: "past", label: t("Past", "Lepas") },
                  ]}
                />
              }
            />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22, ease: EASE }}>
                {rows.length === 0 ? (
                  <EmptyState
                    icon={CalendarX2}
                    title={tab === "upcoming" ? t("No upcoming bookings", "Tiada tempahan akan datang") : t("No past bookings", "Tiada tempahan lepas")}
                    description={tab === "upcoming" ? t("New reservations for this property will appear here.", "Tempahan baharu bagi hartanah ini akan dipaparkan di sini.") : undefined}
                    action={
                      tab === "upcoming" && canBook && property.status === "active" ? (
                        <Button variant="soft" onClick={() => ui.newBooking({ property_id: property.id })}>
                          <CalendarPlus /> {t("New booking", "Tempahan baharu")}
                        </Button>
                      ) : undefined
                    }
                  />
                ) : (
                  <ul className="mt-3 divide-y divide-line-soft border-t border-line-soft">{rows.map(bookingRow)}</ul>
                )}
              </motion.div>
            </AnimatePresence>
            {rowTotal > rows.length && (
              <div className="flex items-center justify-between border-t border-line-soft px-5 py-3 sm:px-6">
                <p className="text-xs text-muted">{t(`Showing ${rows.length} of ${rowTotal}`, `Memaparkan ${rows.length} daripada ${rowTotal}`)}</p>
                <ViewAll href="/bookings">{t("All bookings", "Semua tempahan")}</ViewAll>
              </div>
            )}
          </Card>
        </StaggerItem>

        <StaggerItem className="flex flex-col gap-4">
          {canMaintenance && hasMaintenance && (
            <Card>
              <CardHeader
                title={t("Maintenance history", "Sejarah penyelenggaraan")}
                subtitle={
                  issues.length
                    ? `${openIssues} ${t("open", "terbuka")} · ${issues.length} ${t("total", "jumlah")}${canFinance && repairSpend > 0 ? ` · ${money(repairSpend, { decimals: false })} ${t("spent", "dibelanjakan")}` : ""}`
                    : t("Nothing reported", "Tiada laporan")
                }
                action={<ViewAll href="/maintenance">{t("Open", "Buka")}</ViewAll>}
              />
              {issues.length === 0 ? (
                <EmptyState icon={Wrench} title={t("No maintenance issues", "Tiada isu penyelenggaraan")} description={t("Repairs reported for this property are listed here.", "Pembaikan yang dilaporkan bagi hartanah ini disenaraikan di sini.")} className="py-9" />
              ) : (
                <ul className="mt-3 divide-y divide-line-soft border-t border-line-soft">
                  {issues.slice(0, 5).map((m) => (
                    <li key={m.id} className="px-5 py-3 sm:px-6">
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 text-sm font-medium text-ink">{m.title}</p>
                        <Badge tone={ISSUE_STATUS[m.status].tone} dot className="shrink-0">
                          {t(ISSUE_STATUS[m.status])}
                        </Badge>
                      </div>
                      <p className="tabular mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                        <Badge tone={ISSUE_PRIORITY[m.priority].tone} className="px-2 py-0 text-[11px]">
                          {t(ISSUE_PRIORITY[m.priority])}
                        </Badge>
                        <span>{fmtDate(m.reported_at)}</span>
                        {canFinance && (m.actual_cost > 0 || m.estimated_cost > 0) && (
                          <span>
                            · {m.status === "resolved" && m.actual_cost > 0 ? money(m.actual_cost) : `${t("est.", "angg.")} ${money(m.estimated_cost)}`}
                          </span>
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {canHousekeeping && hasHousekeeping && (
            <Card>
              <CardHeader
                title={t("Housekeeping", "Pembersihan")}
                subtitle={tasks.length ? `${openTasks} ${t("open", "belum selesai")} · ${tasks.length} ${t("total", "jumlah")}` : t("No tasks yet", "Belum ada tugasan")}
                action={<ViewAll href="/housekeeping">{t("Open", "Buka")}</ViewAll>}
              />
              {tasks.length === 0 ? (
                <EmptyState icon={SprayCan} title={t("No cleaning tasks", "Tiada tugasan pembersihan")} description={t("A task is created automatically when a guest checks out.", "Tugasan dicipta secara automatik apabila tetamu daftar keluar.")} className="py-9" />
              ) : (
                <ul className="mt-3 divide-y divide-line-soft border-t border-line-soft">
                  {tasks.slice(0, 5).map((x) => {
                    const done = x.checklist.filter((c) => c.done).length;
                    return (
                      <li key={x.id} className="flex items-center justify-between gap-3 px-5 py-3 sm:px-6">
                        <div className="min-w-0">
                          <p className="tabular text-sm font-medium text-ink">{fmtDate(x.due_date)}</p>
                          <p className="truncate text-xs text-muted">
                            {(x.assignee_id && staffMap.get(x.assignee_id)?.full_name) || t("Unassigned", "Belum ditugaskan")}
                            {x.checklist.length > 0 && ` · ${done}/${x.checklist.length} ${t("done", "siap")}`}
                          </p>
                        </div>
                        <Badge tone={TASK_STATUS[x.status].tone} dot className="shrink-0">
                          {t(TASK_STATUS[x.status])}
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          )}
        </StaggerItem>
      </Stagger>

      <PropertyFormDialog open={editing} onOpenChange={setEditing} property={property} />
    </div>
  );
}
