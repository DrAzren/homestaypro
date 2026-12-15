"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Building2, ChevronLeft, ChevronRight, List, Lock, Plus } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";
import { BlockDialog, type BlockTarget } from "@/components/calendar/block-dialog";
import { DayGrid } from "@/components/calendar/day-grid";
import { DayView } from "@/components/calendar/day-view";
import { CAL_STYLE, LEGEND, useMediaQuery, viewRange, type CalendarView } from "@/components/calendar/model";
import { Timeline } from "@/components/calendar/timeline";
import { EASE, FadeIn } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Card, DemoTag, EmptyState, PageHeader, Segmented } from "@/components/ui/display";
import { Select } from "@/components/ui/form";
import { Tooltip } from "@/components/ui/overlay";
import { paymentSummary, paymentsByBooking, type PaymentSummary } from "@/lib/calc/bookings";
import { errorText } from "@/lib/data/adapter";
import { addDays, addMonths, eachDay, endOfMonth, startOfMonth, startOfWeek, today } from "@/lib/dates";
import { fmtDate, fmtDay, fmtMonth } from "@/lib/format";
import { holidayName } from "@/lib/holidays";
import type { Booking, ISODate } from "@/lib/types";
import { byId, cn } from "@/lib/utils";
import { moveBooking } from "@/store/actions";
import { useApp } from "@/store/app";
import { useCan, useLang, usePropertyFilter, useT } from "@/store/hooks";
import { ui, useUi } from "@/store/ui";

export function CalendarScreen() {
  const t = useT();
  const lang = useLang();
  const isDemo = useApp((s) => s.mode === "demo");
  const properties = useApp((s) => s.properties);
  const bookings = useApp((s) => s.bookings);
  const blocks = useApp((s) => s.blocked_dates);
  const guests = useApp((s) => s.guests);
  const payments = useApp((s) => s.payments);
  const propertyFilter = usePropertyFilter();
  const canManage = useCan("bookings.manage");
  const canSeePay = useCan("payments.view");
  const desktop = useMediaQuery("(min-width: 768px)");

  const [view, setView] = React.useState<CalendarView>("month");
  const [anchor, setAnchor] = React.useState<ISODate>(() => today());
  const [dir, setDir] = React.useState(1);
  const [blockTarget, setBlockTarget] = React.useState<BlockTarget | null>(null);

  const now = today();
  const range = viewRange(view, anchor);
  const days = React.useMemo(() => eachDay(range.from, range.to), [range.from, range.to]);

  const visible = React.useMemo(() => {
    const order = { active: 0, maintenance: 1, inactive: 2 } as const;
    return properties
      .filter((p) => propertyFilter === "all" || p.id === propertyFilter)
      .sort((a, b) => order[a.status] - order[b.status]);
  }, [properties, propertyFilter]);
  const visibleIds = React.useMemo(() => new Set(visible.map((p) => p.id)), [visible]);
  const shownBookings = React.useMemo(() => bookings.filter((b) => visibleIds.has(b.property_id)), [bookings, visibleIds]);
  const shownBlocks = React.useMemo(() => blocks.filter((k) => visibleIds.has(k.property_id)), [blocks, visibleIds]);

  const guestMap = React.useMemo(() => byId(guests), [guests]);
  const payMap = React.useMemo(() => {
    const byBooking = paymentsByBooking(payments);
    const out = new Map<string, PaymentSummary>();
    for (const b of shownBookings) out.set(b.id, paymentSummary(b, byBooking.get(b.id) ?? []));
    return out;
  }, [payments, shownBookings]);

  const step = (n: number) => {
    setDir(n);
    setAnchor((a) => (view === "month" ? addMonths(startOfMonth(a), n) : addDays(a, view === "week" ? 7 * n : n)));
  };
  const goToday = () => {
    setDir(now >= anchor ? 1 : -1);
    setAnchor(now);
  };
  const changeView = (v: CalendarView) => {
    setDir(1);
    setView(v);
  };

  const title =
    view === "month"
      ? fmtMonth(anchor, lang, true)
      : view === "week"
        ? `${fmtDay(range.from, lang)} – ${fmtDay(range.to, lang, { year: true })}`
        : fmtDay(anchor, lang, { weekday: true, long: true, year: true });
  const stepLabel = {
    month: [t("Previous month", "Bulan sebelum"), t("Next month", "Bulan seterusnya")],
    week: [t("Previous week", "Minggu sebelum"), t("Next week", "Minggu seterusnya")],
    day: [t("Previous day", "Hari sebelum"), t("Next day", "Hari seterusnya")],
  }[view];
  const onToday = now >= range.from && now <= range.to && (view !== "day" || anchor === now) && (desktop || view !== "month" || anchor === now);

  const onMove = React.useCallback(
    async (booking: Booking, shift: number) => {
      const checkIn = addDays(booking.check_in, shift);
      const checkOut = addDays(booking.check_out, shift);
      try {
        await moveBooking(booking.id, checkIn, checkOut);
        toast.success(t(`${booking.reference} moved to ${fmtDate(checkIn)} – ${fmtDate(checkOut)}`, `${booking.reference} dipindah ke ${fmtDate(checkIn)} – ${fmtDate(checkOut)}`), {
          description: t(
            "The price was not changed. Review it if the new nights have different rates.",
            "Harga tidak diubah. Semak semula jika malam baharu mempunyai kadar berbeza.",
          ),
          action: { label: t("Review", "Semak"), onClick: () => ui.editBooking(booking.id) },
        });
      } catch (err) {
        toast.error(t("Booking not moved", "Tempahan tidak dipindah"), { description: errorText(err, lang) });
      }
    },
    [t, lang],
  );

  // Phone month view: whole weeks around the month so the grid is rectangular.
  const gridDays = React.useMemo(() => {
    if (view === "week") return days;
    const first = startOfWeek(startOfMonth(anchor));
    const last = addDays(startOfWeek(endOfMonth(anchor)), 6);
    return eachDay(first, last);
  }, [view, days, anchor]);

  const shared = { properties: visible, bookings: shownBookings, blocks: shownBlocks, guestMap, payMap, canManage, canSeePay };
  const openBlock = (draft: { property_id?: string; start?: ISODate } = {}) => setBlockTarget({ draft });
  const editBlock = (id: string) => setBlockTarget({ id });
  const holiday = holidayName(anchor);
  const bodyKey = `${view}-${desktop || view === "day" ? range.from : view === "month" ? anchor.slice(0, 7) : range.from}`;

  return (
    <div>
      <FadeIn>
        <PageHeader
          title={
            <span className="flex flex-wrap items-center gap-3">
              {t("Calendar", "Kalendar")}
              {isDemo && <DemoTag>{t("Demo data", "Data demo")}</DemoTag>}
            </span>
          }
          subtitle={t(
            "See availability at a glance. Click a free night to book it, or a reservation for details.",
            "Lihat kekosongan sepintas lalu. Klik malam kosong untuk menempah, atau tempahan untuk butiran.",
          )}
          actions={
            <>
              <Button variant="secondary" asChild className="hidden sm:inline-flex">
                <Link href="/bookings">
                  <List /> {t("Bookings list", "Senarai tempahan")}
                </Link>
              </Button>
              {canManage && properties.length > 0 && (
                <>
                  <Button variant="secondary" onClick={() => openBlock(propertyFilter !== "all" ? { property_id: propertyFilter } : {})}>
                    <Lock /> {t("Block dates", "Sekat tarikh")}
                  </Button>
                  <Button onClick={() => ui.newBooking(propertyFilter !== "all" ? { property_id: propertyFilter } : {})}>
                    <Plus /> {t("New booking", "Tempahan baharu")}
                  </Button>
                </>
              )}
            </>
          }
        />
      </FadeIn>

      <FadeIn delay={0.06}>
        <Card className="overflow-hidden">
          {/* Toolbar */}
          <div className="flex flex-col gap-3 border-b border-line-soft px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-2">
              <div className="flex items-center">
                <Tooltip content={stepLabel[0]}>
                  <Button variant="ghost" size="icon-sm" aria-label={stepLabel[0]} onClick={() => step(-1)}>
                    <ChevronLeft />
                  </Button>
                </Tooltip>
                <Tooltip content={stepLabel[1]}>
                  <Button variant="ghost" size="icon-sm" aria-label={stepLabel[1]} onClick={() => step(1)}>
                    <ChevronRight />
                  </Button>
                </Tooltip>
              </div>
              <Button variant="secondary" size="sm" onClick={goToday} disabled={onToday}>
                {t("Today", "Hari ini")}
              </Button>
              <div className="relative ml-1 min-w-0 flex-1 overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.h2
                    key={title}
                    initial={{ opacity: 0, y: 8 * dir }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 * dir }}
                    transition={{ duration: 0.24, ease: EASE }}
                    aria-live="polite"
                    className="truncate text-[17px] font-semibold capitalize tracking-tight text-ink"
                  >
                    {title}
                  </motion.h2>
                </AnimatePresence>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Select
                aria-label={t("Filter by property", "Tapis mengikut hartanah")}
                className="hidden w-56 md:flex"
                size="sm"
                value={propertyFilter}
                onValueChange={(v) => useUi.setState({ propertyId: v })}
                options={[{ value: "all", label: t("All properties", "Semua hartanah") }, ...properties.map((p) => ({ value: p.id, label: p.name }))]}
              />
              <Segmented<CalendarView>
                id="calendar-view"
                value={view}
                onChange={changeView}
                options={[
                  { value: "month", label: t("Monthly", "Bulanan") },
                  { value: "week", label: t("Weekly", "Mingguan") },
                  { value: "day", label: t("Daily", "Harian") },
                ]}
              />
            </div>
          </div>

          {/* Legend */}
          <ul aria-label={t("Colour legend", "Petunjuk warna")} className="scroll-thin flex items-center gap-x-4 gap-y-1.5 overflow-x-auto whitespace-nowrap border-b border-line-soft bg-canvas/60 px-4 py-2.5 text-xs text-ink-2 sm:px-5 md:flex-wrap">
            {LEGEND.map((k) => (
              <li key={k} className="inline-flex shrink-0 items-center gap-1.5">
                <span className={cn("size-3 rounded-[4px]", CAL_STYLE[k].swatch)} />
                {t(CAL_STYLE[k].label)}
              </li>
            ))}
            <li className="inline-flex shrink-0 items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-warning" />
              {t("Public holiday", "Cuti umum")}
            </li>
          </ul>

          {visible.length === 0 ? (
            <EmptyState
              icon={Building2}
              title={t("No properties to show", "Tiada hartanah untuk dipaparkan")}
              description={t("Add a property first — its availability will appear here.", "Tambah hartanah dahulu — kekosongannya akan dipaparkan di sini.")}
              action={
                <Button asChild>
                  <Link href="/properties">{t("Go to Properties", "Pergi ke Hartanah")}</Link>
                </Button>
              }
            />
          ) : (
            <div className="overflow-hidden">
              <AnimatePresence mode="popLayout" initial={false} custom={dir}>
                <motion.div
                  key={bodyKey}
                  initial={{ opacity: 0, x: 28 * dir }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -28 * dir }}
                  transition={{ duration: 0.3, ease: EASE }}
                >
                  {view === "day" ? (
                    <>
                      {holiday && (
                        <p className="mx-4 mt-4 rounded-[12px] bg-warning-soft px-3 py-2 text-[13px] font-medium text-warning-ink sm:mx-5">
                          {t(`Public holiday: ${holiday} — holiday rates apply.`, `Cuti umum: ${holiday} — kadar cuti umum digunakan.`)}
                        </p>
                      )}
                      <DayView date={anchor} {...shared} onBlock={openBlock} onEditBlock={editBlock} />
                    </>
                  ) : desktop ? (
                    <Timeline days={days} compact={view === "month"} {...shared} onEditBlock={editBlock} onMove={onMove} />
                  ) : (
                    <DayGrid
                      days={gridDays}
                      month={view === "month" ? anchor.slice(0, 7) : undefined}
                      selected={anchor}
                      onSelect={(d) => {
                        setDir(d >= anchor ? 1 : -1);
                        setAnchor(d);
                      }}
                      {...shared}
                    />
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Phone: agenda for the selected day under the grid */}
              {!desktop && view !== "day" && (
                <div className="border-t border-line-soft">
                  <div className="flex items-baseline justify-between px-4 pt-4">
                    <h3 className="text-sm font-semibold capitalize text-ink">{fmtDay(anchor, lang, { weekday: true, long: true })}</h3>
                    {holiday && <span className="text-xs font-medium text-warning-ink">{holiday}</span>}
                  </div>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={anchor}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2, ease: EASE }}
                    >
                      <DayView date={anchor} {...shared} onBlock={openBlock} onEditBlock={editBlock} columns={false} />
                    </motion.div>
                  </AnimatePresence>
                </div>
              )}
            </div>
          )}
        </Card>
      </FadeIn>

      {desktop && view !== "day" && canManage && visible.length > 0 && (
        <p className="mt-3 px-1 text-xs text-muted">
          {t(
            "Tip: drag a pending or confirmed booking sideways to move it to other dates. Conflicting moves are rejected.",
            "Petua: seret tempahan belum sah atau disahkan ke sisi untuk memindahkannya ke tarikh lain. Pemindahan yang bertindih akan ditolak.",
          )}
        </p>
      )}

      <BlockDialog target={blockTarget} onClose={() => setBlockTarget(null)} />
    </div>
  );
}
