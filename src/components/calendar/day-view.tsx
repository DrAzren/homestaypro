"use client";

import { motion } from "framer-motion";
import { ChevronRight, Lock, LogIn, LogOut, Moon, Plus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import * as React from "react";
import { SourceTag } from "@/components/bookings/badges";
import { EASE } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/display";
import type { PaymentSummary } from "@/lib/calc/bookings";
import { addDays, diffDays } from "@/lib/dates";
import { fmtDate, money } from "@/lib/format";
import type { BlockedDate, Booking, Guest, ISODate, Property } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useT } from "@/store/hooks";
import { ui } from "@/store/ui";
import { CAL_STYLE, dayInfo, type CalKind } from "./model";

/** One card per property describing a single date: who leaves, who arrives, who is staying. */
export function DayView({
  date,
  properties,
  bookings,
  blocks,
  guestMap,
  payMap,
  canManage,
  canSeePay,
  onBlock,
  onEditBlock,
  columns = true,
}: {
  date: ISODate;
  properties: Property[];
  bookings: Booking[];
  blocks: BlockedDate[];
  guestMap: Map<string, Guest>;
  payMap: Map<string, PaymentSummary>;
  canManage: boolean;
  canSeePay: boolean;
  onBlock: (draft: { property_id: string; start: ISODate }) => void;
  onEditBlock: (id: string) => void;
  /** Lay cards out in columns on wide screens */
  columns?: boolean;
}) {
  const t = useT();

  return (
    <div className={cn("grid grid-cols-1 gap-3 p-4 sm:p-5", columns && "lg:grid-cols-2 2xl:grid-cols-3")}>
      {properties.map((p, i) => {
        const info = dayInfo(p.id, date, bookings, blocks);
        const lines: { key: string; icon: LucideIcon; verb: string; detail: string; booking: Booking }[] = [];
        for (const b of info.departing)
          lines.push({ key: `out-${b.id}`, icon: LogOut, verb: t("Check-out", "Daftar keluar"), detail: t(`by ${p.check_out_time}`, `sebelum ${p.check_out_time}`), booking: b });
        for (const b of info.arriving)
          lines.push({ key: `in-${b.id}`, icon: LogIn, verb: t("Check-in", "Daftar masuk"), detail: t(`from ${p.check_in_time}`, `mulai ${p.check_in_time}`), booking: b });
        for (const b of info.staying) {
          const night = diffDays(b.check_in, date) + 1;
          const total = diffDays(b.check_in, b.check_out);
          lines.push({ key: `stay-${b.id}`, icon: Moon, verb: t("Staying", "Menginap"), detail: t(`night ${night} of ${total}`, `malam ${night} daripada ${total}`), booking: b });
        }
        const bookable = info.available && canManage && p.status !== "inactive";

        return (
          <motion.section
            key={p.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.34, ease: EASE, delay: i * 0.05 }}
            className="flex min-w-0 flex-col rounded-[16px] border border-line bg-surface"
          >
            <header className="flex items-center gap-3 border-b border-line-soft px-4 py-3">
              {p.photos[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.photos[0]} alt="" className="size-10 shrink-0 rounded-[10px] object-cover" />
              ) : (
                <span className="size-10 shrink-0 rounded-[10px] bg-royal-50" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{p.name}</p>
                <p className="truncate text-xs text-muted">
                  {p.city}, {p.state}
                </p>
              </div>
              {info.block ? (
                <Badge tone="slate" dot className="shrink-0">
                  {t("Blocked", "Disekat")}
                </Badge>
              ) : info.occupant ? (
                <Badge tone="navy" dot className="shrink-0">
                  {t("Occupied", "Berpenghuni")}
                  <span className="hidden sm:inline">{t("tonight", "malam ini")}</span>
                </Badge>
              ) : p.status !== "active" ? (
                <Badge tone="slate">{p.status === "maintenance" ? t("Maintenance", "Penyelenggaraan") : t("Inactive", "Tidak aktif")}</Badge>
              ) : (
                <Badge tone="success" dot className="shrink-0">
                  {t("Available", "Kosong")}
                  <span className="hidden sm:inline">{t("tonight", "malam ini")}</span>
                </Badge>
              )}
            </header>

            <div className="flex-1 px-2 py-2">
              {info.block && (
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => onEditBlock(info.block!.id)}
                  className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2.5 text-left transition-colors enabled:hover:bg-navy/[0.04]"
                >
                  <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-[10px]", CAL_STYLE.blocked.bar)}>
                    <Lock className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{info.block.reason || t("Blocked dates", "Tarikh disekat")}</span>
                    <span className="tabular block text-xs text-muted">
                      {fmtDate(info.block.start_date)} – {fmtDate(addDays(info.block.end_date, -1))}
                    </span>
                  </span>
                  {canManage && <ChevronRight className="size-4 shrink-0 text-faint" />}
                </button>
              )}
              {lines.map((l) => {
                const kind = l.booking.status as Exclude<CalKind, "available">;
                const guest = guestMap.get(l.booking.guest_id);
                const pay = payMap.get(l.booking.id);
                return (
                  <button
                    key={l.key}
                    type="button"
                    onClick={() => ui.openBooking(l.booking.id)}
                    className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2.5 text-left transition-colors hover:bg-royal-50/60"
                  >
                    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-[10px]", CAL_STYLE[kind].bar)}>
                      <l.icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{guest?.full_name ?? t("Guest", "Tetamu")}</span>
                      <span className="block truncate text-xs text-muted">
                        {l.verb} · {l.detail} · {l.booking.guests_count} {t(l.booking.guests_count === 1 ? "guest" : "guests", "tetamu")}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-2">
                          <span className={cn("size-2 rounded-full", CAL_STYLE[kind].dot)} />
                          {t(CAL_STYLE[kind].label)}
                        </span>
                        <SourceTag source={l.booking.source} />
                        {canSeePay && pay && pay.outstanding > 0 && (
                          <span className="tabular text-xs font-medium text-danger-ink">
                            {t("Balance", "Baki")} {money(pay.outstanding)}
                          </span>
                        )}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-faint" />
                  </button>
                );
              })}
              {!info.block && lines.length === 0 && (
                <p className="px-2 py-4 text-sm text-muted">
                  {p.status === "active"
                    ? t("No arrivals, departures or guests in-house.", "Tiada ketibaan, daftar keluar atau tetamu menginap.")
                    : t("This property is not taking bookings.", "Hartanah ini tidak menerima tempahan.")}
                </p>
              )}
            </div>

            {canManage && (bookable || !info.block) && (
              <footer className="flex flex-wrap gap-2 border-t border-line-soft px-4 py-3">
                {bookable && (
                  <Button size="sm" variant="soft" onClick={() => ui.newBooking({ property_id: p.id, check_in: date, check_out: addDays(date, 1) })}>
                    <Plus /> {t("New booking", "Tempahan baharu")}
                  </Button>
                )}
                {info.available && (
                  <Button size="sm" variant="ghost" onClick={() => onBlock({ property_id: p.id, start: date })}>
                    <Lock /> {t("Block dates", "Sekat tarikh")}
                  </Button>
                )}
                {!info.available && !info.block && (
                  <span className="py-1.5 text-xs text-muted">
                    {t(
                      `Booked until ${fmtDate(info.occupant ? info.occupant.check_out : date)}`,
                      `Ditempah sehingga ${fmtDate(info.occupant ? info.occupant.check_out : date)}`,
                    )}
                  </span>
                )}
              </footer>
            )}
          </motion.section>
        );
      })}
    </div>
  );
}
