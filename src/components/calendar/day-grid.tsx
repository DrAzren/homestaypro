"use client";

import * as React from "react";
import { today, weekday } from "@/lib/dates";
import { fmtDate } from "@/lib/format";
import { holidayName } from "@/lib/holidays";
import type { BlockedDate, Booking, ISODate, Property } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useLang, useT } from "@/store/hooks";
import { CAL_STYLE, dayInfo, type CalKind } from "./model";
import { weekdayShort } from "./timeline";

const ORDER: Exclude<CalKind, "available">[] = ["confirmed", "checked_in", "pending", "checked_out", "blocked"];

/**
 * Compact day picker for phones: a month grid (or a one-week strip) with a
 * coloured dot per status present that day. Free nights are tinted green.
 */
export function DayGrid({
  days,
  month,
  selected,
  onSelect,
  properties,
  bookings,
  blocks,
}: {
  /** Whole weeks, Monday first */
  days: ISODate[];
  /** `YYYY-MM` of the month being shown; days outside it are dimmed. Omit for a week strip. */
  month?: string;
  selected: ISODate;
  onSelect: (d: ISODate) => void;
  properties: Property[];
  bookings: Booking[];
  blocks: BlockedDate[];
}) {
  const t = useT();
  const lang = useLang();
  const now = today();

  const summary = React.useMemo(() => {
    const out = new Map<ISODate, { kinds: Exclude<CalKind, "available">[]; free: number }>();
    for (const d of days) {
      const kinds = new Set<Exclude<CalKind, "available">>();
      let free = 0;
      for (const p of properties) {
        const info = dayInfo(p.id, d, bookings, blocks);
        if (info.block) kinds.add("blocked");
        if (info.occupant) kinds.add(info.occupant.status as Exclude<CalKind, "available">);
        if (info.pending.length) kinds.add("pending");
        if (info.available && p.status === "active") free++;
      }
      out.set(d, { kinds: ORDER.filter((k) => kinds.has(k)), free });
    }
    return out;
  }, [days, properties, bookings, blocks]);

  return (
    <div className="px-3 pb-3 pt-2">
      <div className="grid grid-cols-7 text-center text-[11px] font-medium uppercase tracking-wide text-faint">
        {days.slice(0, 7).map((d) => (
          <span key={d} className="py-1.5">
            {weekdayShort(d, lang).slice(0, 2)}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const s = summary.get(d)!;
          const outside = month ? d.slice(0, 7) !== month : false;
          const isSel = d === selected;
          const isToday = d === now;
          const holiday = holidayName(d);
          const free = s.free > 0 && d >= now;
          const wd = weekday(d);
          return (
            <button
              key={d}
              type="button"
              onClick={() => onSelect(d)}
              aria-pressed={isSel}
              aria-label={`${fmtDate(d)}${holiday ? `, ${holiday}` : ""}: ${
                s.kinds.length ? s.kinds.map((k) => t(CAL_STYLE[k].label)).join(", ") : t("no bookings", "tiada tempahan")
              }${free ? `, ${t(`${s.free} available`, `${s.free} kosong`)}` : ""}`}
              className={cn(
                "relative flex h-[52px] flex-col items-center justify-start rounded-[12px] pt-1.5 outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-royal/50",
                outside && "opacity-40",
                isSel ? "bg-royal text-white shadow-[0_4px_12px_-4px_rgb(65_105_225/0.7)]" : free ? "bg-success-soft/60 active:bg-success-soft" : "bg-navy/[0.03] active:bg-navy/[0.07]",
              )}
            >
              <span
                className={cn(
                  "tabular text-[14px] leading-5",
                  isSel ? "font-semibold text-white" : isToday ? "font-bold text-royal" : wd === 0 || wd === 6 ? "font-medium text-ink-2" : "font-medium text-ink",
                )}
              >
                {Number(d.slice(8))}
              </span>
              <span className="mt-1 flex h-1.5 items-center gap-0.5">
                {s.kinds.slice(0, 4).map((k) => (
                  <span key={k} className={cn("size-1.5 rounded-full", isSel ? "bg-white" : CAL_STYLE[k].dot)} />
                ))}
              </span>
              {holiday && <span className={cn("absolute right-1.5 top-1.5 size-1.5 rounded-full", isSel ? "bg-white/80" : "bg-warning")} />}
              {isToday && !isSel && <span className="absolute inset-x-3 bottom-1 h-0.5 rounded-full bg-royal" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
