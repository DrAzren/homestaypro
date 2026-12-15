"use client";

import { motion } from "framer-motion";
import { Check, Clock, Lock, LogIn, LogOut, Plus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { EASE } from "@/components/motion";
import { Tooltip } from "@/components/ui/overlay";
import { nights, type PaymentSummary } from "@/lib/calc/bookings";
import { BOOKING_SOURCE, BOOKING_STATUS } from "@/lib/constants";
import { addDays, diffDays, today, toUTC, weekday } from "@/lib/dates";
import { fmtDate, money } from "@/lib/format";
import { holidayName } from "@/lib/holidays";
import type { BlockedDate, Booking, Guest, ISODate, Lang, Property } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useLang, useT } from "@/store/hooks";
import { ui } from "@/store/ui";
import { bookedNights, CAL_STYLE, dayInfo, layoutItems, type CalKind, type TimelineItem } from "./model";

const LABEL_W = 172;
const LANE_H = 30;

export const KIND_ICON: Record<Exclude<CalKind, "available">, LucideIcon> = {
  pending: Clock,
  confirmed: Check,
  checked_in: LogIn,
  checked_out: LogOut,
  blocked: Lock,
};

export function weekdayShort(d: ISODate, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === "ms" ? "ms-MY" : "en-MY", { weekday: "short", timeZone: "UTC" }).format(new Date(toUTC(d)));
}

interface TimelineProps {
  properties: Property[];
  days: ISODate[];
  bookings: Booking[];
  blocks: BlockedDate[];
  guestMap: Map<string, Guest>;
  payMap: Map<string, PaymentSummary>;
  /** Month view: narrow day columns */
  compact: boolean;
  canManage: boolean;
  canSeePay: boolean;
  onEditBlock: (id: string) => void;
  /** Move a booking by whole days; resolves when the move has been saved or rejected. */
  onMove: (booking: Booking, shiftDays: number) => Promise<void>;
}

/**
 * Availability timeline: one row per property, one column per day. A stay is a
 * bar from the afternoon of check-in to the morning of check-out, so
 * back-to-back bookings sit side by side on the changeover day.
 */
export function Timeline({ properties, days, bookings, blocks, guestMap, payMap, compact, canManage, canSeePay, onEditBlock, onMove }: TimelineProps) {
  const t = useT();
  const lang = useLang();
  const n = days.length;
  const range = { from: days[0], to: days[n - 1] };
  const now = today();
  const todayIndex = days.indexOf(now);
  const minCol = compact ? 30 : 112;
  const cols = { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` };
  const scroller = React.useRef<HTMLDivElement>(null);

  // Bring today into view when the month is wider than the screen.
  React.useEffect(() => {
    const el = scroller.current;
    if (!el || todayIndex < 0) return;
    const colW = (el.scrollWidth - LABEL_W) / n;
    el.scrollLeft = Math.max(0, todayIndex * colW - (el.clientWidth - LABEL_W) / 3);
  }, [range.from, todayIndex, n]);

  return (
    <div ref={scroller} className="scroll-thin overflow-x-auto">
      <div style={{ minWidth: LABEL_W + n * minCol }}>
        {/* Day header */}
        <div className="grid border-b border-line" style={{ gridTemplateColumns: `${LABEL_W}px minmax(0, 1fr)` }}>
          <div className="sticky left-0 z-20 flex items-end border-r border-line bg-surface px-4 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
            {t("Property", "Hartanah")}
          </div>
          <div className="grid" style={cols}>
            {days.map((d) => {
              const wd = weekday(d);
              const weekend = wd === 0 || wd === 6;
              const holiday = holidayName(d);
              const isToday = d === now;
              const head = (
                <div
                  className={cn(
                    "flex flex-col items-center gap-0.5 border-r border-line-soft py-2 last:border-r-0",
                    weekend && "bg-navy/[0.025]",
                  )}
                >
                  <span className={cn("text-[10px] font-medium uppercase tracking-wide", isToday ? "text-royal" : weekend ? "text-muted" : "text-faint")}>
                    {compact ? weekdayShort(d, lang).slice(0, 2) : weekdayShort(d, lang)}
                  </span>
                  <span
                    className={cn(
                      "tabular flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[13px] font-semibold",
                      isToday ? "bg-royal text-white" : "text-ink",
                    )}
                  >
                    {Number(d.slice(8))}
                  </span>
                  {compact ? (
                    <span className={cn("size-1 rounded-full", holiday ? "bg-warning" : "bg-transparent")} />
                  ) : (
                    <span className="h-3.5 max-w-full truncate px-1 text-[10px] font-medium text-warning-ink">{holiday ?? ""}</span>
                  )}
                </div>
              );
              return holiday && compact ? (
                <Tooltip key={d} content={`${fmtDate(d)} · ${holiday} (${t("public holiday", "cuti umum")})`}>
                  {head}
                </Tooltip>
              ) : (
                <React.Fragment key={d}>{head}</React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Property rows */}
        {properties.map((p, rowIndex) => {
          const { items, lanes } = layoutItems(p.id, range, bookings, blocks);
          const height = Math.max(64, lanes * LANE_H + 16);
          const booked = bookedNights(p.id, range, bookings);
          return (
            <div
              key={p.id}
              className="grid border-b border-line-soft last:border-b-0"
              style={{ gridTemplateColumns: `${LABEL_W}px minmax(0, 1fr)` }}
            >
              <div className="sticky left-0 z-20 flex items-center gap-2.5 border-r border-line bg-surface py-2 pl-4 pr-2">
                {p.photos[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.photos[0]} alt="" className="size-9 shrink-0 rounded-[10px] object-cover" />
                ) : (
                  <span className="size-9 shrink-0 rounded-[10px] bg-royal-50" />
                )}
                <div className="min-w-0">
                  <Link href={`/properties/${p.id}`} className="line-clamp-2 text-[12.5px] font-semibold leading-tight text-ink hover:text-royal hover:underline">
                    {p.name}
                  </Link>
                  <p className="tabular mt-0.5 truncate text-[11px] text-muted">
                    {p.status === "active"
                      ? t(`${booked}/${n} nights`, `${booked}/${n} malam`)
                      : p.status === "maintenance"
                        ? t("Under maintenance", "Dalam penyelenggaraan")
                        : t("Inactive", "Tidak aktif")}
                  </p>
                </div>
              </div>

              <div className="relative" style={{ height }}>
                <div className="absolute inset-0 grid" style={cols}>
                  {days.map((d) => {
                    const info = dayInfo(p.id, d, bookings, blocks);
                    const wd = weekday(d);
                    const weekend = wd === 0 || wd === 6;
                    const free = info.available;
                    const bookable = free && canManage && p.status !== "inactive";
                    const label = free
                      ? t(`${p.name}, ${fmtDate(d)}: available${bookable ? " — create booking" : ""}`, `${p.name}, ${fmtDate(d)}: kosong${bookable ? " — cipta tempahan" : ""}`)
                      : info.block
                        ? t(`${p.name}, ${fmtDate(d)}: blocked`, `${p.name}, ${fmtDate(d)}: disekat`)
                        : t(`${p.name}, ${fmtDate(d)}: booked`, `${p.name}, ${fmtDate(d)}: ditempah`);
                    return (
                      <button
                        key={d}
                        type="button"
                        aria-label={label}
                        tabIndex={bookable ? 0 : -1}
                        onClick={() => {
                          if (info.block) return canManage ? onEditBlock(info.block.id) : undefined;
                          if (info.occupant) return ui.openBooking(info.occupant.id);
                          if (bookable) ui.newBooking({ property_id: p.id, check_in: d, check_out: addDays(d, 1) });
                        }}
                        className={cn(
                          "group/cell relative border-r border-line-soft outline-none transition-colors duration-150 last:border-r-0 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-royal/50",
                          free && d >= now && p.status === "active" ? "bg-success-soft/45" : weekend ? "bg-navy/[0.025]" : "",
                          bookable ? "cursor-pointer hover:bg-success-soft" : free ? "cursor-default" : "cursor-pointer",
                        )}
                      >
                        {bookable && (
                          <Plus className="absolute bottom-1 right-1 size-3.5 text-success-ink opacity-0 transition-opacity duration-150 group-hover/cell:opacity-100 group-focus-visible/cell:opacity-100" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {todayIndex >= 0 && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 w-px bg-royal/50"
                    style={{ left: `${((todayIndex + 0.5) / n) * 100}%` }}
                  />
                )}

                {items.map((item, i) => (
                  <Bar
                    key={item.id}
                    item={item}
                    n={n}
                    rangeFrom={range.from}
                    top={8 + item.lane * LANE_H}
                    compact={compact}
                    delay={Math.min(rowIndex * 4 + i, 24) * 0.018}
                    guest={item.kind === "booking" ? guestMap.get(item.booking.guest_id) : undefined}
                    pay={item.kind === "booking" ? payMap.get(item.booking.id) : undefined}
                    canManage={canManage}
                    canSeePay={canSeePay}
                    onEditBlock={onEditBlock}
                    onMove={onMove}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Bar({
  item,
  n,
  rangeFrom,
  top,
  compact,
  delay,
  guest,
  pay,
  canManage,
  canSeePay,
  onEditBlock,
  onMove,
}: {
  item: TimelineItem;
  n: number;
  rangeFrom: ISODate;
  top: number;
  compact: boolean;
  delay: number;
  guest?: Guest;
  pay?: PaymentSummary;
  canManage: boolean;
  canSeePay: boolean;
  onEditBlock: (id: string) => void;
  onMove: (booking: Booking, shiftDays: number) => Promise<void>;
}) {
  const t = useT();
  const booking = item.kind === "booking" ? item.booking : null;
  const kind: Exclude<CalKind, "available"> = booking ? (booking.status as Exclude<CalKind, "available">) : "blocked";
  const style = CAL_STYLE[kind];
  const Icon = KIND_ICON[kind];

  // Half-day geometry: starts mid check-in day, ends mid check-out day.
  const rawStart = diffDays(rangeFrom, item.start) + 0.5;
  const rawEnd = diffDays(rangeFrom, item.end) + 0.5;
  const start = Math.max(0, rawStart);
  const end = Math.min(n, rawEnd);
  const clippedLeft = rawStart < 0;
  const clippedRight = rawEnd > n;

  const draggable = !!booking && canManage && (booking.status === "pending" || booking.status === "confirmed");
  const drag = React.useRef<{ x: number; colW: number; moved: boolean } | null>(null);
  const suppressClick = React.useRef(false);
  const [live, setLive] = React.useState<{ dx: number; colW: number } | null>(null);
  const [settling, setSettling] = React.useState<{ from: ISODate; px: number; colW: number } | null>(null);

  if (end <= start) return null;

  // While a move is being saved the bar holds its dropped position; once the booking's dates change the offset cancels out.
  const translate = live ? live.dx : settling && booking ? settling.px - diffDays(settling.from, booking.check_in) * settling.colW : 0;
  const liveShift = live && live.colW ? Math.round(live.dx / live.colW) : 0;

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggable || e.button !== 0 || e.pointerType !== "mouse" || settling) return;
    const track = e.currentTarget.parentElement;
    if (!track) return;
    drag.current = { x: e.clientX, colW: track.getBoundingClientRect().width / n, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    const delta = e.clientX - d.x;
    if (!d.moved) {
      if (Math.abs(delta) < 6) return;
      d.moved = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* pointer already released */
      }
    }
    setLive({ dx: delta, colW: d.colW });
  };
  const endDrag = (e: React.PointerEvent<HTMLButtonElement>, commit: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.moved || !booking) return;
    suppressClick.current = true;
    setTimeout(() => (suppressClick.current = false), 0);
    const shift = commit ? Math.round((e.clientX - d.x) / d.colW) : 0;
    setLive(null);
    if (!shift) return;
    setSettling({ from: booking.check_in, px: shift * d.colW, colW: d.colW });
    void onMove(booking, shift).finally(() => setSettling(null));
  };

  const title = booking ? (guest?.full_name ?? t("Guest", "Tetamu")) : item.kind === "block" && item.block.reason ? item.block.reason : t("Blocked", "Disekat");
  const nightsCount = booking ? nights(booking) : diffDays(item.start, item.end);

  const preview = booking ? (
    <div className="space-y-1 py-0.5 text-left">
      <p className="text-[13px] font-semibold">{title}</p>
      <p className="tabular text-white/80">
        {fmtDate(booking.check_in)} → {fmtDate(booking.check_out)} · {nightsCount} {t(nightsCount === 1 ? "night" : "nights", "malam")}
      </p>
      <p className="text-white/80">
        {t(BOOKING_STATUS[booking.status])} · {t(BOOKING_SOURCE[booking.source])} · {booking.guests_count} {t(booking.guests_count === 1 ? "guest" : "guests", "tetamu")}
      </p>
      {canSeePay && pay && (
        <p className="tabular text-white/80">
          {pay.outstanding > 0 ? t(`Balance ${money(pay.outstanding)}`, `Baki ${money(pay.outstanding)}`) : t("Fully paid", "Bayar penuh")}
        </p>
      )}
      {draggable && <p className="pt-0.5 text-[11px] text-white/55">{t("Drag to move · click for details", "Seret untuk pindah · klik untuk butiran")}</p>}
    </div>
  ) : (
    <div className="space-y-1 py-0.5 text-left">
      <p className="text-[13px] font-semibold">{t("Blocked dates", "Tarikh disekat")}</p>
      <p className="tabular text-white/80">
        {fmtDate(item.start)} – {fmtDate(addDays(item.end, -1))} · {nightsCount} {t(nightsCount === 1 ? "night" : "nights", "malam")}
      </p>
      {item.kind === "block" && item.block.reason && <p className="text-white/80">{item.block.reason}</p>}
    </div>
  );

  const dragging = live !== null;

  return (
    <Tooltip content={preview}>
      <button
        type="button"
        data-cal-item={item.kind}
        data-booking-id={booking?.id}
        aria-label={
          booking
            ? `${title}, ${t(BOOKING_STATUS[booking.status])}, ${fmtDate(booking.check_in)} – ${fmtDate(booking.check_out)}`
            : `${t("Blocked", "Disekat")}: ${fmtDate(item.start)} – ${fmtDate(addDays(item.end, -1))}`
        }
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endDrag(e, true)}
        onPointerCancel={(e) => endDrag(e, false)}
        onClick={() => {
          if (suppressClick.current) return;
          if (booking) ui.openBooking(booking.id);
          else if (canManage) onEditBlock(item.id);
        }}
        className={cn(
          "absolute touch-pan-x select-none rounded-[8px] outline-none focus-visible:ring-2 focus-visible:ring-royal focus-visible:ring-offset-1",
          dragging ? "z-30 cursor-grabbing" : draggable ? "z-10 cursor-grab" : "z-10 cursor-pointer",
        )}
        style={{
          left: `calc(${(start / n) * 100}% + 2px)`,
          width: `calc(${((end - start) / n) * 100}% - 4px)`,
          top,
          height: LANE_H - 5,
          transform: translate ? `translateX(${translate}px)` : undefined,
          transition: dragging || settling ? "none" : "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
        }}
      >
        <motion.span
          initial={{ opacity: 0, scaleX: 0.7, y: 3 }}
          animate={{ opacity: 1, scaleX: 1, y: 0 }}
          transition={{ duration: 0.34, ease: EASE, delay }}
          style={{ originX: 0 }}
          className={cn(
            "flex size-full items-center gap-1.5 overflow-hidden pr-1.5 text-left text-[12px] font-medium leading-none transition-[background-color,box-shadow,filter] duration-200",
            style.bar,
            clippedLeft ? "rounded-l-none" : "rounded-l-[8px]",
            clippedRight ? "rounded-r-none" : "rounded-r-[8px]",
            dragging && "shadow-[var(--shadow-lift)] ring-2 ring-royal/50",
          )}
        >
          <span className={cn("h-full w-[3px] shrink-0", style.accent, clippedLeft && "opacity-0")} />
          <Icon className="size-3 shrink-0 opacity-80" strokeWidth={2.4} />
          <span className="truncate">{title}</span>
          {!compact && booking && (
            <span className="ml-auto hidden shrink-0 pl-1 text-[11px] font-normal opacity-75 xl:inline">
              {nightsCount} {t(nightsCount === 1 ? "night" : "nights", "malam")}
            </span>
          )}
        </motion.span>
        {dragging && booking && (
          <span className="tabular pointer-events-none absolute -top-7 left-0 z-40 whitespace-nowrap rounded-[8px] bg-navy px-2 py-1 text-[11px] font-medium text-white shadow-[var(--shadow-lift)]">
            {liveShift === 0
              ? t("Release to keep dates", "Lepas untuk kekalkan tarikh")
              : `${fmtDate(addDays(booking.check_in, liveShift))} → ${fmtDate(addDays(booking.check_out, liveShift))}`}
          </span>
        )}
      </button>
    </Tooltip>
  );
}
