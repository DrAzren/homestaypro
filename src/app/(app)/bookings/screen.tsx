"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, ArrowUp, ArrowUpDown, BedDouble, CalendarDays, Download, Moon, Plus, Search, Users, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { BookingStatusBadge, PaymentStatusBadge, SourceTag } from "@/components/bookings/badges";
import { BookingRowMenu } from "@/components/bookings-list/row-menu";
import { useBookingActions } from "@/components/bookings-list/use-booking-actions";
import { CountUp, EASE, FadeIn, Stagger, StaggerItem } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { DateRangePicker } from "@/components/ui/date-picker";
import { Avatar, Card, DemoTag, EmptyState, PageHeader, Skeleton, Table, Tabs, Td, Th, Tr } from "@/components/ui/display";
import { Input, Select } from "@/components/ui/form";
import { nights, paymentSummary, paymentsByBooking, type PaymentSummary } from "@/lib/calc/bookings";
import { BOOKING_SOURCE, BOOKING_SOURCES, BOOKING_STATUS, BOOKING_STATUSES, PAYMENT_STATUS } from "@/lib/constants";
import { today } from "@/lib/dates";
import { exportCsv } from "@/lib/export";
import { fmtDate, fmtRange, money } from "@/lib/format";
import type { Booking, BookingSource, BookingStatus, Guest, PaymentStatus, Period, Property } from "@/lib/types";
import { byId, cn, sum } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useCan, usePropertyFilter, useT } from "@/store/hooks";
import { ui } from "@/store/ui";

type View = "all" | "arrivals" | "departures" | "in_house" | "upcoming";
const VIEWS: View[] = ["all", "arrivals", "departures", "in_house", "upcoming"];
type SortKey = "check_in" | "guest" | "total" | "outstanding" | "created";
const PAGE = 20;

interface RowData {
  b: Booking;
  guest?: Guest;
  property?: Property;
  pay: PaymentSummary;
  n: number;
}

export function BookingsScreen() {
  return (
    <React.Suspense fallback={<ListSkeleton />}>
      <BookingsList />
    </React.Suspense>
  );
}

interface SortProps {
  k: SortKey;
  sort: { key: SortKey; dir: "asc" | "desc" };
  onSort: (key: SortKey) => void;
  children: React.ReactNode;
}

function SortButton({ k, sort, onSort, children }: SortProps) {
  const on = sort.key === k;
  const Icon = !on ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => onSort(k)}
      aria-pressed={on}
      className={cn("inline-flex items-center gap-1 uppercase tracking-wider transition-colors hover:text-ink", on && "text-ink")}
    >
      {children}
      <Icon className={cn("size-3", !on && "opacity-50")} />
    </button>
  );
}

function SortTh({ className, ...props }: SortProps & { className?: string }) {
  const on = props.sort.key === props.k;
  return (
    <Th className={className} aria-sort={on ? (props.sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <SortButton {...props} />
    </Th>
  );
}

function ListSkeleton() {
  return (
    <div>
      <Skeleton className="mb-2 h-8 w-48" />
      <Skeleton className="mb-6 h-4 w-72" />
      <div className="card space-y-3 p-5">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-10" />
        ))}
      </div>
    </div>
  );
}

function BookingsList() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const rawView = params.get("view") as View | null;
  const view: View = rawView && VIEWS.includes(rawView) ? rawView : "all";

  const isDemo = useApp((s) => s.mode === "demo");
  const bookings = useApp((s) => s.bookings);
  const guests = useApp((s) => s.guests);
  const properties = useApp((s) => s.properties);
  const payments = useApp((s) => s.payments);
  const propertyFilter = usePropertyFilter();
  const canManage = useCan("bookings.manage");
  const canSeePay = useCan("payments.view");
  const { busyId, changeStatus, remove } = useBookingActions();

  const [query, setQuery] = React.useState("");
  const [status, setStatus] = React.useState<BookingStatus | "all">("all");
  const [source, setSource] = React.useState<BookingSource | "all">("all");
  const [payStatus, setPayStatus] = React.useState<PaymentStatus | "all">("all");
  const [range, setRange] = React.useState<Period | null>(null);
  const [sort, setSort] = React.useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "check_in", dir: "desc" });
  const [more, setMore] = React.useState<{ signature: string; shown: number }>({ signature: "", shown: PAGE });

  const now = today();

  const rows = React.useMemo<RowData[]>(() => {
    const guestMap = byId(guests);
    const propMap = byId(properties);
    const payMap = paymentsByBooking(payments);
    return bookings
      .filter((b) => propertyFilter === "all" || b.property_id === propertyFilter)
      .map((b) => ({
        b,
        guest: guestMap.get(b.guest_id),
        property: propMap.get(b.property_id),
        pay: paymentSummary(b, payMap.get(b.id) ?? []),
        n: nights(b),
      }));
  }, [bookings, guests, properties, payments, propertyFilter]);

  const inView = React.useCallback(
    (r: RowData, v: View) => {
      const b = r.b;
      switch (v) {
        case "arrivals":
          return b.check_in === now && (b.status === "confirmed" || b.status === "checked_in" || b.status === "pending");
        case "departures":
          return b.check_out === now && (b.status === "checked_in" || b.status === "checked_out");
        case "in_house":
          return b.status === "checked_in";
        case "upcoming":
          return b.check_in > now && (b.status === "confirmed" || b.status === "pending");
        default:
          return true;
      }
    },
    [now],
  );

  const counts = React.useMemo(() => {
    const out = {} as Record<View, number>;
    for (const v of VIEWS) out[v] = rows.filter((r) => inView(r, v)).length;
    return out;
  }, [rows, inView]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (!inView(r, view)) return false;
      if (status !== "all" && r.b.status !== status) return false;
      if (source !== "all" && r.b.source !== source) return false;
      if (payStatus !== "all" && r.pay.status !== payStatus) return false;
      if (range && (r.b.check_in < range.from || r.b.check_in > range.to)) return false;
      if (q) {
        const hay = `${r.b.reference} ${r.guest?.full_name ?? ""} ${r.guest?.phone ?? ""} ${r.property?.name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const dir = sort.dir === "asc" ? 1 : -1;
    const pick = (r: RowData): string | number => {
      switch (sort.key) {
        case "guest":
          return (r.guest?.full_name ?? "").toLowerCase();
        case "total":
          return r.b.total_amount;
        case "outstanding":
          return r.pay.outstanding;
        case "created":
          return r.b.created_at;
        default:
          return r.b.check_in;
      }
    };
    return [...list].sort((a, b) => {
      const x = pick(a);
      const y = pick(b);
      if (x === y) return a.b.reference < b.b.reference ? 1 : -1;
      return (x < y ? -1 : 1) * dir;
    });
  }, [rows, view, status, source, payStatus, range, query, sort, inView]);

  // "Show more" applies to the current result set only; a new filter starts from the first page again.
  const signature = `${view}|${status}|${source}|${payStatus}|${range?.from}|${range?.to}|${query}|${propertyFilter}`;
  const shown = more.signature === signature ? more.shown : PAGE;

  const active = filtered.filter((r) => r.b.status !== "cancelled");
  const totalValue = sum(active, (r) => r.b.total_amount);
  const totalOutstanding = sum(active, (r) => r.pay.outstanding);
  const hasFilters = status !== "all" || source !== "all" || payStatus !== "all" || !!range || !!query.trim();
  const clearFilters = () => {
    setStatus("all");
    setSource("all");
    setPayStatus("all");
    setRange(null);
    setQuery("");
  };

  const setView = (v: View) => router.replace(v === "all" ? pathname : `${pathname}?view=${v}`, { scroll: false });
  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "guest" ? "asc" : "desc" }));

  const download = () => {
    if (!filtered.length) return;
    exportCsv(`bookings-${now}`, [
      { header: t("Reference", "Rujukan"), value: (r: RowData) => r.b.reference },
      { header: t("Guest", "Tetamu"), value: (r) => r.guest?.full_name ?? "" },
      { header: t("Property", "Hartanah"), value: (r) => r.property?.name ?? "" },
      { header: t("Check-in", "Daftar masuk"), value: (r) => fmtDate(r.b.check_in) },
      { header: t("Check-out", "Daftar keluar"), value: (r) => fmtDate(r.b.check_out) },
      { header: t("Nights", "Malam"), value: (r) => r.n },
      { header: t("Guests", "Tetamu (bil.)"), value: (r) => r.b.guests_count },
      { header: t("Source", "Sumber"), value: (r) => t(BOOKING_SOURCE[r.b.source]) },
      { header: t("Status", "Status"), value: (r) => t(BOOKING_STATUS[r.b.status]) },
      ...(canSeePay
        ? [
            { header: t("Payment status", "Status bayaran"), value: (r: RowData) => t(PAYMENT_STATUS[r.pay.status]) },
            { header: t("Total (RM)", "Jumlah (RM)"), value: (r: RowData) => r.b.total_amount.toFixed(2) },
            { header: t("Paid (RM)", "Dibayar (RM)"), value: (r: RowData) => r.pay.net.toFixed(2) },
            { header: t("Outstanding (RM)", "Baki (RM)"), value: (r: RowData) => r.pay.outstanding.toFixed(2) },
          ]
        : []),
    ], filtered);
    toast.success(t(`Exported ${filtered.length} bookings to CSV`, `${filtered.length} tempahan dieksport ke CSV`));
  };

  const viewTabs: { value: View; label: string; count: number }[] = [
    { value: "all", label: t("All bookings", "Semua tempahan"), count: counts.all },
    { value: "arrivals", label: t("Arrivals today", "Ketibaan hari ini"), count: counts.arrivals },
    { value: "departures", label: t("Departures today", "Daftar keluar hari ini"), count: counts.departures },
    { value: "in_house", label: t("In-house", "Sedang menginap"), count: counts.in_house },
    { value: "upcoming", label: t("Upcoming", "Akan datang"), count: counts.upcoming },
  ];

  const page = filtered.slice(0, shown);
  const scopedProperty = propertyFilter !== "all" ? properties.find((p) => p.id === propertyFilter) : undefined;

  return (
    <div>
      <FadeIn>
        <PageHeader
          title={
            <span className="flex flex-wrap items-center gap-3">
              {t("Bookings", "Tempahan")}
              {isDemo && <DemoTag>{t("Demo data", "Data demo")}</DemoTag>}
            </span>
          }
          subtitle={
            scopedProperty
              ? t(`Reservations for ${scopedProperty.name}.`, `Tempahan untuk ${scopedProperty.name}.`)
              : t("Every reservation across your properties, in one place.", "Semua tempahan untuk semua hartanah anda, di satu tempat.")
          }
          actions={
            <>
              <Button variant="secondary" onClick={download} disabled={!filtered.length}>
                <Download /> {t("Export CSV", "Eksport CSV")}
              </Button>
              <Button variant="secondary" asChild className="hidden sm:inline-flex">
                <Link href="/calendar">
                  <CalendarDays /> {t("Calendar", "Kalendar")}
                </Link>
              </Button>
              {canManage && (
                <Button onClick={() => ui.newBooking(propertyFilter !== "all" ? { property_id: propertyFilter } : {})}>
                  <Plus /> {t("New booking", "Tempahan baharu")}
                </Button>
              )}
            </>
          }
        />
      </FadeIn>

      {/* Summary strip */}
      <Stagger className={cn("mb-4 grid grid-cols-2 gap-3 sm:gap-4", canSeePay ? "lg:grid-cols-3" : "lg:grid-cols-1")}>
        <StaggerItem className={cn("card p-4 sm:p-5", !canSeePay && "col-span-2")}>
          <p className="text-[13px] font-medium text-muted">{t("Bookings shown", "Tempahan dipaparkan")}</p>
          <p className="mt-1 text-[22px] font-semibold tracking-tight text-ink sm:text-2xl">
            <CountUp value={filtered.length} />
          </p>
          <p className="mt-1 truncate text-xs text-muted">
            {filtered.length - active.length > 0
              ? t(`${filtered.length - active.length} cancelled`, `${filtered.length - active.length} dibatalkan`)
              : t("None cancelled", "Tiada yang dibatalkan")}
          </p>
        </StaggerItem>
        {canSeePay && (
          <>
            <StaggerItem className="card p-4 sm:p-5">
              <p className="text-[13px] font-medium text-muted">{t("Total value", "Jumlah nilai")}</p>
              <p className="mt-1 text-[22px] font-semibold tracking-tight text-ink sm:text-2xl">
                <CountUp value={totalValue} format={(n) => money(n, { decimals: false })} />
              </p>
              <p className="mt-1 truncate text-xs text-muted">{t("Excludes cancelled", "Tidak termasuk yang dibatalkan")}</p>
            </StaggerItem>
            <StaggerItem className="card col-span-2 p-4 sm:p-5 lg:col-span-1">
              <p className="text-[13px] font-medium text-muted">{t("Outstanding balance", "Baki belum dibayar")}</p>
              <p className={cn("mt-1 text-[22px] font-semibold tracking-tight sm:text-2xl", totalOutstanding > 0 ? "text-danger-ink" : "text-ink")}>
                <CountUp value={totalOutstanding} format={(n) => money(n, { decimals: false })} />
              </p>
              <p className="mt-1 text-xs text-muted">
                {t(
                  `${active.filter((r) => r.pay.outstanding > 0).length} bookings with a balance`,
                  `${active.filter((r) => r.pay.outstanding > 0).length} tempahan berbaki`,
                )}
              </p>
            </StaggerItem>
          </>
        )}
      </Stagger>

      <FadeIn delay={0.08}>
        <Card className="overflow-hidden">
          <div className="px-3 pt-2 sm:px-4">
            <Tabs id="bookings-view" value={view} onChange={setView} tabs={viewTabs} />
          </div>

          {/* Filters */}
          <div className="flex flex-col gap-2.5 border-b border-line-soft px-4 py-3.5 sm:px-5 xl:flex-row xl:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("Search guest, reference or property…", "Cari tetamu, rujukan atau hartanah…")}
                aria-label={t("Search bookings", "Cari tempahan")}
                className="pl-9"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:flex xl:shrink-0">
              <Select<BookingStatus | "all">
                aria-label={t("Booking status", "Status tempahan")}
                className="xl:w-40"
                value={status}
                onValueChange={setStatus}
                options={[
                  { value: "all", label: t("All statuses", "Semua status") },
                  ...BOOKING_STATUSES.map((s) => ({ value: s, label: t(BOOKING_STATUS[s]) })),
                ]}
              />
              <Select<BookingSource | "all">
                aria-label={t("Booking source", "Sumber tempahan")}
                className="xl:w-40"
                value={source}
                onValueChange={setSource}
                options={[
                  { value: "all", label: t("All sources", "Semua sumber") },
                  ...BOOKING_SOURCES.map((s) => ({ value: s, label: t(BOOKING_SOURCE[s]) })),
                ]}
              />
              {canSeePay && (
                <Select<PaymentStatus | "all">
                  aria-label={t("Payment status", "Status bayaran")}
                  className="xl:w-44"
                  value={payStatus}
                  onValueChange={setPayStatus}
                  options={[
                    { value: "all", label: t("All payments", "Semua bayaran") },
                    ...(Object.keys(PAYMENT_STATUS) as PaymentStatus[]).map((s) => ({ value: s, label: t(PAYMENT_STATUS[s]) })),
                  ]}
                />
              )}
              <DateRangePicker value={range} onChange={setRange} className="xl:w-56">
                <button
                  type="button"
                  aria-label={t("Check-in date range", "Julat tarikh daftar masuk")}
                  className={cn(
                    "tabular flex h-10 w-full items-center gap-2 rounded-[12px] border px-3 text-left text-sm transition-colors xl:w-56",
                    range ? "border-royal bg-royal-50 text-royal-700" : "border-line bg-surface text-faint hover:border-[#cfd7e6]",
                  )}
                >
                  <CalendarDays className="size-4 shrink-0" />
                  <span className="truncate">{range ? fmtRange(range.from, range.to) : t("Check-in dates", "Tarikh daftar masuk")}</span>
                </button>
              </DateRangePicker>
            </div>
            <AnimatePresence initial={false}>
              {hasFilters && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.2, ease: EASE }}
                  className="shrink-0"
                >
                  <Button variant="ghost" size="sm" onClick={clearFilters}>
                    <X /> {t("Clear filters", "Kosongkan penapis")}
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={BedDouble}
              title={
                rows.length === 0
                  ? t("No bookings yet", "Belum ada tempahan")
                  : view === "arrivals"
                    ? t("No arrivals today", "Tiada ketibaan hari ini")
                    : view === "departures"
                      ? t("No departures today", "Tiada daftar keluar hari ini")
                      : t("No bookings match these filters", "Tiada tempahan yang sepadan dengan penapis ini")
              }
              description={
                rows.length === 0
                  ? t("Create your first reservation to see it here and on the calendar.", "Cipta tempahan pertama anda untuk melihatnya di sini dan di kalendar.")
                  : hasFilters
                    ? t("Try a different search or clear the filters.", "Cuba carian lain atau kosongkan penapis.")
                    : undefined
              }
              action={
                hasFilters ? (
                  <Button variant="secondary" onClick={clearFilters}>
                    {t("Clear filters", "Kosongkan penapis")}
                  </Button>
                ) : canManage ? (
                  <Button onClick={() => ui.newBooking()}>
                    <Plus /> {t("New booking", "Tempahan baharu")}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block">
                <Table className="[&_td]:px-3 [&_th]:px-3">
                  <thead>
                    <tr>
                      <SortTh sort={sort} onSort={toggleSort} k="created">{t("Booking", "Tempahan")}</SortTh>
                      <SortTh sort={sort} onSort={toggleSort} k="guest">{t("Guest", "Tetamu")}</SortTh>
                      <Th className="hidden xl:table-cell">{t("Property", "Hartanah")}</Th>
                      <SortTh sort={sort} onSort={toggleSort} k="check_in">{t("Stay", "Penginapan")}</SortTh>
                      <Th>{canSeePay ? t("Status / payment", "Status / bayaran") : t("Status", "Status")}</Th>
                      {canSeePay && (
                        <Th className="text-right">
                          <span className="inline-flex items-center justify-end gap-1.5">
                            <SortButton sort={sort} onSort={toggleSort} k="total">
                              {t("Total", "Jumlah")}
                            </SortButton>
                            <span className="text-faint">/</span>
                            <SortButton sort={sort} onSort={toggleSort} k="outstanding">
                              {t("Balance", "Baki")}
                            </SortButton>
                          </span>
                        </Th>
                      )}
                      <Th className="w-12">
                        <span className="sr-only">{t("Actions", "Tindakan")}</span>
                      </Th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.map((r) => (
                      <Tr
                        key={r.b.id}
                        clickable
                        tabIndex={0}
                        onClick={() => ui.openBooking(r.b.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && e.target === e.currentTarget) ui.openBooking(r.b.id);
                        }}
                        className={cn("outline-none focus-visible:bg-royal-50/60", busyId === r.b.id && "opacity-60", r.b.status === "cancelled" && "[&_td]:text-muted")}
                      >
                        <Td>
                          <p className="tabular whitespace-nowrap font-medium text-ink">{r.b.reference}</p>
                          <div className="mt-0.5">
                            <SourceTag source={r.b.source} />
                          </div>
                        </Td>
                        <Td>
                          <div className="flex items-center gap-2.5">
                            <Avatar name={r.guest?.full_name ?? "?"} size={32} />
                            <div className="min-w-0">
                              <p className="max-w-44 truncate font-medium">{r.guest?.full_name ?? t("Unknown guest", "Tetamu tidak diketahui")}</p>
                              <p className="flex max-w-44 items-center gap-1 text-xs text-muted">
                                <Users className="size-3 shrink-0" />
                                <span className="truncate">
                                  {r.b.guests_count} {t(r.b.guests_count === 1 ? "guest" : "guests", "tetamu")}
                                  <span className="xl:hidden"> · {r.property?.name ?? "—"}</span>
                                </span>
                              </p>
                            </div>
                          </div>
                        </Td>
                        <Td className="hidden max-w-40 truncate text-ink-2 xl:table-cell">{r.property?.name ?? "—"}</Td>
                        <Td>
                          <p className="tabular whitespace-nowrap">
                            {fmtDate(r.b.check_in)} <span className="text-faint">→</span> {fmtDate(r.b.check_out)}
                          </p>
                          <p className="flex items-center gap-1 text-xs text-muted">
                            <Moon className="size-3" /> {r.n} {t(r.n === 1 ? "night" : "nights", "malam")}
                          </p>
                        </Td>
                        <Td>
                          <div className="flex flex-col items-start gap-1">
                            <BookingStatusBadge status={r.b.status} />
                            {canSeePay && <PaymentStatusBadge status={r.pay.status} />}
                          </div>
                        </Td>
                        {canSeePay && (
                          <>
                            <Td className="tabular whitespace-nowrap text-right">
                              <p className="font-medium">{money(r.b.total_amount)}</p>
                              <p className={cn("text-xs", r.pay.outstanding > 0 ? "font-medium text-danger-ink" : "text-muted")}>
                                {r.b.status === "cancelled"
                                  ? "—"
                                  : r.pay.outstanding > 0
                                    ? t(`Balance ${money(r.pay.outstanding)}`, `Baki ${money(r.pay.outstanding)}`)
                                    : t("No balance", "Tiada baki")}
                              </p>
                            </Td>
                          </>
                        )}
                        <Td className="text-right">
                          <BookingRowMenu booking={r.b} outstanding={r.pay.outstanding} onStatus={changeStatus} onDelete={remove} />
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </div>

              {/* Mobile cards */}
              <ul className="divide-y divide-line-soft md:hidden">
                {page.map((r, i) => (
                  <motion.li
                    key={r.b.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, ease: EASE, delay: Math.min(i, 8) * 0.03 }}
                    className={cn("relative", busyId === r.b.id && "opacity-60")}
                  >
                    <button
                      type="button"
                      onClick={() => ui.openBooking(r.b.id)}
                      className="block w-full px-4 py-3.5 pr-12 text-left transition-colors active:bg-royal-50/60"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar name={r.guest?.full_name ?? "?"} size={38} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-semibold text-ink">{r.guest?.full_name ?? t("Unknown guest", "Tetamu tidak diketahui")}</p>
                          <p className="truncate text-xs text-muted">
                            {r.property?.name ?? "—"} · <span className="tabular">{r.b.reference}</span>
                          </p>
                        </div>
                      </div>
                      <p className="tabular mt-2.5 text-[13px] text-ink-2">
                        {fmtDate(r.b.check_in)} <span className="text-faint">→</span> {fmtDate(r.b.check_out)}
                        <span className="text-muted">
                          {" "}
                          · {r.n} {t(r.n === 1 ? "night" : "nights", "malam")}
                        </span>
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <BookingStatusBadge status={r.b.status} />
                        {canSeePay && <PaymentStatusBadge status={r.pay.status} />}
                        <SourceTag source={r.b.source} />
                        <span className="inline-flex items-center gap-1 text-xs text-muted">
                          <Users className="size-3" /> {r.b.guests_count}
                          <span className="sr-only">{t(r.b.guests_count === 1 ? "guest" : "guests", "tetamu")}</span>
                        </span>
                      </div>
                      {canSeePay && (
                        <div className="mt-2.5 flex items-baseline justify-between text-[13px]">
                          <span className="text-muted">
                            {t("Total", "Jumlah")} <span className="tabular font-semibold text-ink">{money(r.b.total_amount)}</span>
                          </span>
                          {r.pay.outstanding > 0 && (
                            <span className="text-muted">
                              {t("Balance", "Baki")} <span className="tabular font-semibold text-danger-ink">{money(r.pay.outstanding)}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                    <div className="absolute right-2 top-2.5">
                      <BookingRowMenu booking={r.b} outstanding={r.pay.outstanding} onStatus={changeStatus} onDelete={remove} />
                    </div>
                  </motion.li>
                ))}
              </ul>

              <div className="flex flex-col items-center justify-between gap-3 border-t border-line-soft px-5 py-3.5 text-[13px] text-muted sm:flex-row sm:px-6">
                <span className="tabular">
                  {t(`Showing ${page.length} of ${filtered.length} bookings`, `Memaparkan ${page.length} daripada ${filtered.length} tempahan`)}
                </span>
                {filtered.length > shown && (
                  <Button variant="secondary" size="sm" onClick={() => setMore({ signature, shown: shown + PAGE })}>
                    {t(`Show ${Math.min(PAGE, filtered.length - shown)} more`, `Papar ${Math.min(PAGE, filtered.length - shown)} lagi`)}
                  </Button>
                )}
              </div>
            </>
          )}
        </Card>
      </FadeIn>
    </div>
  );
}
