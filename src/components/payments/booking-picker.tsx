"use client";

import { Search } from "lucide-react";
import * as React from "react";
import { BookingStatusBadge } from "@/components/bookings/badges";
import { Avatar, EmptyState, Segmented } from "@/components/ui/display";
import { Input } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { paymentsByBooking, paymentSummary, type PaymentSummary } from "@/lib/calc/bookings";
import { fmtDate, money } from "@/lib/format";
import type { Booking } from "@/lib/types";
import { byId } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useT } from "@/store/hooks";

type Scope = "due" | "all";

/**
 * Step one of "Record payment" / "Record refund" from the Payments page:
 * choose which booking the money belongs to.
 */
export function BookingPickerDialog({
  mode,
  onClose,
  onPick,
}: {
  /** null = closed */
  mode: "payment" | "refund" | null;
  onClose: () => void;
  onPick: (booking: Booking) => void;
}) {
  const t = useT();
  // Keep the last mode while the dialog animates out.
  const [kept, setKept] = React.useState(mode);
  if (mode && mode !== kept) setKept(mode);
  const m = mode ?? kept ?? "payment";

  return (
    <Dialog
      open={!!mode}
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title={m === "refund" ? t("Record refund", "Rekod bayaran balik") : t("Record payment", "Rekod bayaran")}
      description={
        m === "refund"
          ? t("Choose the booking you are refunding.", "Pilih tempahan yang ingin dipulangkan bayarannya.")
          : t("Choose the booking this payment is for.", "Pilih tempahan untuk bayaran ini.")
      }
    >
      <PickerBody mode={m} onPick={onPick} />
    </Dialog>
  );
}

/** Rendered only while the dialog is open, so the search starts fresh each time. */
function PickerBody({ mode: m, onPick }: { mode: "payment" | "refund"; onPick: (booking: Booking) => void }) {
  const t = useT();
  const bookings = useApp((s) => s.bookings);
  const payments = useApp((s) => s.payments);
  const guests = useApp((s) => s.guests);
  const properties = useApp((s) => s.properties);
  const [query, setQuery] = React.useState("");
  const [scope, setScope] = React.useState<Scope>("due");
  const guestMap = React.useMemo(() => byId(guests), [guests]);
  const propMap = React.useMemo(() => byId(properties), [properties]);

  const rows = React.useMemo(() => {
    const pays = paymentsByBooking(payments);
    const q = query.trim().toLowerCase();
    const out: { booking: Booking; summary: PaymentSummary }[] = [];
    for (const b of bookings) {
      const summary = paymentSummary(b, pays.get(b.id) ?? []);
      if (m === "refund") {
        // Only money that was actually received can be refunded.
        if (!(summary.net > 0.004)) continue;
      } else if (scope === "due") {
        if (b.status === "cancelled" || !(b.total_amount - summary.net > 0.004)) continue;
      }
      if (q) {
        const hay = `${b.reference} ${guestMap.get(b.guest_id)?.full_name ?? ""} ${propMap.get(b.property_id)?.name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      out.push({ booking: b, summary });
    }
    return out.sort((a, b) => (a.booking.check_in < b.booking.check_in ? 1 : -1)).slice(0, 60);
  }, [bookings, payments, query, scope, m, guestMap, propMap]);

  return (
    <div className="grid gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search reference, guest or property…", "Cari rujukan, tetamu atau hartanah…")}
            aria-label={t("Search bookings", "Cari tempahan")}
            className="pl-9"
            autoFocus
          />
        </div>
        {m === "payment" && (
          <Segmented<Scope>
            id="picker-scope"
            value={scope}
            onChange={setScope}
            options={[
              { value: "due", label: t("With a balance", "Berbaki") },
              { value: "all", label: t("All bookings", "Semua tempahan") },
            ]}
          />
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={Search}
          title={t("No bookings found", "Tiada tempahan dijumpai")}
          description={
            m === "refund"
              ? t("Only bookings with money received can be refunded.", "Hanya tempahan yang telah menerima bayaran boleh dipulangkan.")
              : scope === "due"
                ? t("No booking has a balance to collect. Switch to All bookings to pick another.", "Tiada tempahan berbaki untuk dikutip. Tukar ke Semua tempahan untuk memilih yang lain.")
                : t("Try a different search.", "Cuba carian lain.")
          }
          className="py-10"
        />
      ) : (
        <ul className="overflow-hidden rounded-2xl border border-line" data-testid="booking-picker-list">
          {rows.map(({ booking: b, summary }) => {
            const guest = guestMap.get(b.guest_id)?.full_name ?? "—";
            const owed = Math.max(0, b.total_amount - summary.net);
            return (
              <li key={b.id} className="border-b border-line-soft last:border-b-0">
                <button
                  type="button"
                  onClick={() => onPick(b)}
                  className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors duration-150 hover:bg-royal-50/60 focus-visible:bg-royal-50/60 focus-visible:outline-none"
                >
                  <Avatar name={guest} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{guest}</span>
                    <span className="tabular block truncate text-xs text-muted">
                      {b.reference} · {propMap.get(b.property_id)?.name ?? "—"} · {fmtDate(b.check_in)}
                    </span>
                    <span className="mt-1 block">
                      <BookingStatusBadge status={b.status} />
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className={`tabular block text-sm font-semibold ${m === "payment" && owed > 0.004 ? "text-danger-ink" : "text-ink"}`}>
                      {money(m === "refund" ? summary.net : owed)}
                    </span>
                    <span className="block text-[11px] text-muted">{m === "refund" ? t("received", "diterima") : t("outstanding", "tertunggak")}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
