"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import * as React from "react";
import { addDays, addMonths, endOfMonth, startOfMonth, startOfWeek, today, weekday } from "@/lib/dates";
import { fmtDate, fmtMonth } from "@/lib/format";
import type { ISODate, Period } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useLang, useT } from "@/store/hooks";
import { Popover, PopoverContent, PopoverTrigger } from "./overlay";

const WEEKDAYS = {
  en: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"],
  ms: ["Is", "Se", "Ra", "Kh", "Ju", "Sa", "Ah"],
};

/** One-month day grid. Used by the date pickers; supports single dates and ranges. */
export function MiniCalendar({
  month,
  onMonthChange,
  selected,
  range,
  onSelect,
  min,
  max,
  isDisabled,
}: {
  month: ISODate;
  onMonthChange: (month: ISODate) => void;
  selected?: ISODate | null;
  range?: { from: ISODate | null; to: ISODate | null };
  onSelect: (date: ISODate) => void;
  min?: ISODate;
  max?: ISODate;
  isDisabled?: (date: ISODate) => boolean;
}) {
  const lang = useLang();
  const first = startOfMonth(month);
  const gridStart = startOfWeek(first);
  const last = endOfMonth(first);
  const days: ISODate[] = [];
  for (let d = gridStart; d <= last || weekday(d) !== 1; d = addDays(d, 1)) days.push(d);
  const now = today();
  const dirRef = React.useRef(1);
  const go = (n: number) => {
    dirRef.current = n;
    onMonthChange(addMonths(first, n));
  };

  return (
    <div className="w-[272px] select-none">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => go(-1)}
          className="flex size-8 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-navy/5 hover:text-ink"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="text-sm font-semibold capitalize text-ink">{fmtMonth(first, lang, true)}</span>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => go(1)}
          className="flex size-8 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-navy/5 hover:text-ink"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] font-medium text-faint">
        {WEEKDAYS[lang].map((d) => (
          <span key={d} className="py-1">
            {d}
          </span>
        ))}
      </div>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={first}
          initial={{ opacity: 0, x: 16 * dirRef.current }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16 * dirRef.current }}
          transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
          className="grid grid-cols-7 gap-y-0.5"
        >
          {days.map((d) => {
            const outside = d < first || d > last;
            const disabled = (min && d < min) || (max && d > max) || isDisabled?.(d);
            const isSel = selected === d || range?.from === d || range?.to === d;
            const inRange = range?.from && range?.to && d > range.from && d < range.to;
            return (
              <button
                key={d}
                type="button"
                disabled={!!disabled}
                onClick={() => onSelect(d)}
                aria-label={fmtDate(d)}
                aria-pressed={isSel}
                className={cn(
                  "tabular relative mx-auto flex size-9 items-center justify-center rounded-[10px] text-[13px] transition-colors duration-150",
                  outside ? "text-faint/60" : "text-ink",
                  !disabled && !isSel && "hover:bg-royal-50",
                  inRange && "rounded-none bg-royal-50",
                  isSel && "bg-royal font-semibold text-white",
                  d === now && !isSel && "font-semibold text-royal ring-1 ring-inset ring-royal/40",
                  disabled && "cursor-not-allowed text-faint/50 line-through decoration-faint/40",
                )}
              >
                {Number(d.slice(8))}
              </button>
            );
          })}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

const triggerClass =
  "flex h-10 w-full items-center gap-2 rounded-[12px] border border-line bg-surface px-3 text-left text-sm text-ink transition-[border-color,box-shadow] duration-200 hover:border-[#cfd7e6] focus:border-royal focus:outline-none focus:ring-4 focus:ring-royal/12 aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:bg-canvas disabled:text-muted";

/** Single date picker. Always shows DD/MM/YYYY regardless of the browser locale. */
export function DatePicker({
  value,
  onChange,
  min,
  max,
  placeholder,
  invalid,
  disabled,
  isDisabled,
  id,
  className,
}: {
  value: ISODate | null | undefined;
  onChange: (date: ISODate) => void;
  min?: ISODate;
  max?: ISODate;
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
  isDisabled?: (date: ISODate) => boolean;
  id?: string;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [month, setMonth] = React.useState<ISODate>(value || min || today());
  React.useEffect(() => {
    if (open) setMonth(value || min || today());
  }, [open, value, min]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" id={id} disabled={disabled} aria-invalid={invalid || undefined} className={cn(triggerClass, className)}>
          <CalendarDays className="size-4 shrink-0 text-muted" />
          <span className={cn("tabular truncate", !value && "text-faint")}>{value ? fmtDate(value) : (placeholder ?? "DD/MM/YYYY")}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent>
        <MiniCalendar
          month={month}
          onMonthChange={setMonth}
          selected={value}
          min={min}
          max={max}
          isDisabled={isDisabled}
          onSelect={(d) => {
            onChange(d);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Two-click date range picker (inclusive from/to). */
export function DateRangePicker({
  value,
  onChange,
  className,
  children,
}: {
  value: Period | null;
  onChange: (period: Period) => void;
  className?: string;
  /** Custom trigger; defaults to a field-style button */
  children?: React.ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<{ from: ISODate | null; to: ISODate | null }>({ from: null, to: null });
  const [month, setMonth] = React.useState<ISODate>(value?.from ?? today());

  React.useEffect(() => {
    if (open) {
      setDraft({ from: value?.from ?? null, to: value?.to ?? null });
      setMonth(value?.from ?? today());
    }
  }, [open, value]);

  const select = (d: ISODate) => {
    if (!draft.from || draft.to) {
      setDraft({ from: d, to: null });
    } else {
      const from = d < draft.from ? d : draft.from;
      const to = d < draft.from ? draft.from : d;
      setDraft({ from, to });
      onChange({ from, to });
      setOpen(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {children ?? (
          <button type="button" className={cn(triggerClass, className)}>
            <CalendarDays className="size-4 shrink-0 text-muted" />
            <span className={cn("tabular truncate", !value && "text-faint")}>
              {value ? `${fmtDate(value.from)} – ${fmtDate(value.to)}` : t("Select dates", "Pilih tarikh")}
            </span>
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent align="end">
        <p className="mb-2 px-1 text-xs text-muted">
          {!draft.from || draft.to
            ? t("Choose a start date", "Pilih tarikh mula")
            : t("Now choose an end date", "Sekarang pilih tarikh akhir")}
        </p>
        <MiniCalendar month={month} onMonthChange={setMonth} range={draft} onSelect={select} />
      </PopoverContent>
    </Popover>
  );
}
