"use client";

import {
  BedDouble,
  CalendarDays,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Trash2,
  Undo2,
  Users,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";
import { ProgressBar } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Avatar, DataRow } from "@/components/ui/display";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Sheet,
} from "@/components/ui/overlay";
import { nights, paymentSummary } from "@/lib/calc/bookings";
import { BOOKING_STATUS, PAYMENT_METHOD, PAYMENT_TYPE, STATUS_FLOW } from "@/lib/constants";
import { errorText } from "@/lib/data/adapter";
import { downloadReceipt } from "@/lib/export";
import { fmtDate, fmtDateTime, fmtDay, maskEmail, maskPhone, money } from "@/lib/format";
import type { BookingStatus, Payment } from "@/lib/types";
import { sortBy } from "@/lib/utils";
import { deleteBooking, setBookingStatus, setPaymentVerified } from "@/store/actions";
import { deleteRow, useApp } from "@/store/app";
import { useCan, useLang, useT } from "@/store/hooks";
import { ui, useUi } from "@/store/ui";
import { useLast, useResetOn } from "@/components/ui/use-last";
import { BookingStatusBadge, PaymentStatusBadge, SourceTag, VerifiedBadge } from "./badges";

const ACTION_LABEL: Record<BookingStatus, { en: string; ms: string }> = {
  confirmed: { en: "Confirm booking", ms: "Sahkan tempahan" },
  checked_in: { en: "Check in", ms: "Daftar masuk" },
  checked_out: { en: "Check out", ms: "Daftar keluar" },
  cancelled: { en: "Cancel booking", ms: "Batal tempahan" },
  pending: { en: "Move back to pending", ms: "Kembali ke belum sah" },
};

/** Booking detail drawer: stay, guest, price, payments and status actions. */
export function BookingSheet() {
  const id = useUi((s) => s.bookingId);
  const t = useT();
  const lang = useLang();
  const canManage = useCan("bookings.manage");
  const canPay = useCan("payments.manage");
  const canSeePay = useCan("payments.view");
  const canVerify = useCan("payments.verify");
  const canContact = useCan("guests.contact");
  const [reveal, setReveal] = React.useState(false);
  const [busy, setBusy] = React.useState<BookingStatus | null>(null);

  const shownId = useLast(id);
  const booking = useApp((s) => s.bookings.find((b) => b.id === shownId));
  const guest = useApp((s) => s.guests.find((g) => g.id === booking?.guest_id));
  const property = useApp((s) => s.properties.find((p) => p.id === booking?.property_id));
  const allPayments = useApp((s) => s.payments);
  const business = useApp((s) => s.business);
  const task = useApp((s) => s.housekeeping_tasks.find((k) => k.booking_id === booking?.id));

  useResetOn(id, () => setReveal(false));

  const payments = React.useMemo(
    () => sortBy(allPayments.filter((p) => p.booking_id === booking?.id), (p) => p.paid_at + p.created_at, "desc"),
    [allPayments, booking?.id],
  );

  if (!booking) return null;

  const summary = paymentSummary(booking, payments);
  const n = nights(booking);
  const paidPct = booking.total_amount > 0 ? (summary.net / booking.total_amount) * 100 : 0;
  const waNumber = guest?.phone.replace(/\D/g, "") ?? "";

  const move = async (status: BookingStatus) => {
    setBusy(status);
    try {
      const { task: created } = await setBookingStatus(booking.id, status);
      toast.success(t(`Booking marked ${BOOKING_STATUS[status].en.toLowerCase()}`, `Tempahan ditanda ${BOOKING_STATUS[status].ms.toLowerCase()}`), {
        description: created
          ? t("A cleaning task was created for this property.", "Tugasan pembersihan telah dicipta untuk hartanah ini.")
          : undefined,
        icon: created ? <Sparkles className="size-4 text-royal" /> : undefined,
      });
    } catch (err) {
      toast.error(errorText(err, lang));
    } finally {
      setBusy(null);
    }
  };

  const askStatus = (status: BookingStatus) => {
    if (status === "cancelled") {
      ui.confirm({
        title: t("Cancel this booking?", "Batalkan tempahan ini?"),
        description: t(
          "The dates become available again. Payments already recorded are kept — record a refund separately if you return the money.",
          "Tarikh akan tersedia semula. Bayaran yang telah direkod dikekalkan — rekod bayaran balik secara berasingan jika anda memulangkan wang.",
        ),
        confirmLabel: t("Cancel booking", "Batal tempahan"),
        onConfirm: () => move("cancelled"),
      });
    } else void move(status);
  };

  const remove = () =>
    ui.confirm({
      title: t(`Delete booking ${booking.reference}?`, `Padam tempahan ${booking.reference}?`),
      description: t(
        `This permanently removes the booking${payments.length ? `, its ${payments.length} payment record${payments.length > 1 ? "s" : ""}` : ""}${task ? " and its cleaning task" : ""}. Reports will no longer include it. To keep the history, cancel the booking instead.`,
        `Ini memadam tempahan secara kekal${payments.length ? `, ${payments.length} rekod bayarannya` : ""}${task ? " dan tugasan pembersihannya" : ""}. Laporan tidak lagi merangkuminya. Untuk mengekalkan sejarah, batalkan tempahan sahaja.`,
      ),
      confirmLabel: t("Delete booking", "Padam tempahan"),
      onConfirm: async () => {
        await deleteBooking(booking.id);
        ui.closeBooking();
        toast.success(t("Booking deleted", "Tempahan dipadam"));
      },
    });

  const removePayment = (p: Payment) =>
    ui.confirm({
      title: t("Delete this payment record?", "Padam rekod bayaran ini?"),
      description: t(
        `${money(p.amount)} on ${fmtDate(p.paid_at)} will be removed and the outstanding balance recalculated.`,
        `${money(p.amount)} pada ${fmtDate(p.paid_at)} akan dibuang dan baki tertunggak dikira semula.`,
      ),
      confirmLabel: t("Delete", "Padam"),
      onConfirm: async () => {
        await deleteRow("payments", p.id);
        toast.success(t("Payment record deleted", "Rekod bayaran dipadam"));
      },
    });

  const receipt = async (p: Payment) => {
    if (!business) return;
    try {
      await downloadReceipt({ payment: p, booking, guest, property, business, allPayments: payments, lang });
    } catch (err) {
      toast.error(errorText(err, lang));
    }
  };

  const nextStatuses = STATUS_FLOW[booking.status];
  const primary = nextStatuses.find((s) => s === "confirmed" || s === "checked_in" || s === "checked_out");
  const secondary = nextStatuses.filter((s) => s !== primary);

  return (
    <Sheet
      open={!!id}
      onOpenChange={(o) => !o && ui.closeBooking()}
      wide
      title={
        <span className="flex items-center gap-2.5">
          <span className="tabular">{booking.reference}</span>
          <BookingStatusBadge status={booking.status} />
        </span>
      }
      description={t(`Booked on ${fmtDateTime(booking.created_at)}`, `Ditempah pada ${fmtDateTime(booking.created_at)}`)}
      headerExtra={
        canManage ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("More actions", "Tindakan lain")}
              className="flex size-9 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-navy/5 hover:text-ink"
            >
              <MoreHorizontal className="size-[18px]" />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => ui.editBooking(booking.id)}>
                <Pencil /> {t("Edit booking", "Sunting tempahan")}
              </DropdownMenuItem>
              {secondary.map((s) => (
                <DropdownMenuItem key={s} tone={s === "cancelled" ? "danger" : undefined} onSelect={() => askStatus(s)}>
                  <Undo2 /> {t(ACTION_LABEL[s])}
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem tone="danger" onSelect={remove}>
                <Trash2 /> {t("Delete booking", "Padam tempahan")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : undefined
      }
      footer={
        canManage ? (
          <>
            <Button variant="secondary" onClick={() => ui.editBooking(booking.id)}>
              <Pencil /> {t("Edit", "Sunting")}
            </Button>
            <div className="ml-auto flex gap-2">
              {canPay && summary.outstanding > 0 && (
                <Button variant="soft" onClick={() => ui.recordPayment(booking.id)}>
                  <CreditCard /> {t("Record payment", "Rekod bayaran")}
                </Button>
              )}
              {primary && (
                <Button loading={busy === primary} onClick={() => askStatus(primary)}>
                  {t(ACTION_LABEL[primary])}
                </Button>
              )}
            </div>
          </>
        ) : undefined
      }
    >
      <div className="grid grid-cols-1 gap-5">
        {/* Stay */}
        <section className="overflow-hidden rounded-2xl border border-line">
          <div className="flex items-center gap-3 border-b border-line-soft bg-canvas/60 p-4">
            {property?.photos[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={property.photos[0]} alt="" className="size-14 rounded-xl object-cover" />
            ) : (
              <span className="flex size-14 items-center justify-center rounded-xl bg-royal-50 text-royal">
                <BedDouble className="size-6" />
              </span>
            )}
            <div className="min-w-0">
              <Link href={`/properties/${booking.property_id}`} onClick={() => ui.closeBooking()} className="block truncate text-[15px] font-semibold text-ink hover:text-royal">
                {property?.name ?? "—"}
              </Link>
              <p className="truncate text-xs text-muted">
                {property ? `${property.city}, ${property.state}` : ""}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 divide-x divide-line-soft">
            <div className="p-4">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{t("Check-in", "Daftar masuk")}</p>
              <p className="tabular mt-1 text-[15px] font-semibold text-ink">{fmtDate(booking.check_in)}</p>
              <p className="text-xs text-muted">
                {fmtDay(booking.check_in, lang, { weekday: true, long: true }).split(" ")[0].replace(",", "")}
                {property ? ` · ${t("from", "dari")} ${property.check_in_time}` : ""}
              </p>
            </div>
            <div className="p-4">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{t("Check-out", "Daftar keluar")}</p>
              <p className="tabular mt-1 text-[15px] font-semibold text-ink">{fmtDate(booking.check_out)}</p>
              <p className="text-xs text-muted">
                {fmtDay(booking.check_out, lang, { weekday: true, long: true }).split(" ")[0].replace(",", "")}
                {property ? ` · ${t("by", "sebelum")} ${property.check_out_time}` : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line-soft px-4 py-3 text-[13px] text-ink-2">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4 text-muted" /> {n} {t(n === 1 ? "night" : "nights", "malam")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-4 text-muted" /> {booking.guests_count} {t(booking.guests_count === 1 ? "guest" : "guests", "tetamu")}
            </span>
            <SourceTag source={booking.source} />
          </div>
        </section>

        {/* Guest */}
        <section className="rounded-2xl border border-line p-4">
          <div className="flex items-center gap-3">
            <Avatar name={guest?.full_name ?? "?"} size={42} />
            <div className="min-w-0 flex-1">
              <Link href={`/guests?guest=${booking.guest_id}`} onClick={() => ui.closeBooking()} className="block truncate text-[15px] font-semibold text-ink hover:text-royal">
                {guest?.full_name ?? t("Unknown guest", "Tetamu tidak diketahui")}
              </Link>
              <p className="text-xs text-muted">{guest?.country}</p>
            </div>
            {canContact && guest && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setReveal((r) => !r)}
                aria-pressed={reveal}
                aria-label={reveal ? t("Hide contact details", "Sembunyi maklumat hubungan") : t("Show contact details", "Papar maklumat hubungan")}
              >
                {reveal ? <EyeOff /> : <Eye />}
                {reveal ? t("Hide", "Sembunyi") : t("Show contact", "Papar hubungan")}
              </Button>
            )}
          </div>
          {guest && (
            <div className="mt-3 border-t border-line-soft pt-2">
              <DataRow label={t("Phone", "Telefon")}>
                <span className="tabular">{reveal ? guest.phone : maskPhone(guest.phone)}</span>
              </DataRow>
              {guest.email && (
                <DataRow label={t("E-mail", "E-mel")}>
                  <span className="break-all">{reveal ? guest.email : maskEmail(guest.email)}</span>
                </DataRow>
              )}
              {reveal && waNumber && (
                <a
                  href={`https://wa.me/${waNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-success-ink hover:underline"
                >
                  <MessageCircle className="size-4" /> {t("Message on WhatsApp", "Mesej di WhatsApp")}
                </a>
              )}
              {guest.preferences && <p className="mt-2 rounded-xl bg-canvas px-3 py-2 text-xs leading-relaxed text-ink-2">{guest.preferences}</p>}
            </div>
          )}
        </section>

        {/* Price + payments */}
        {canSeePay && (
          <section className="rounded-2xl border border-line p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">{t("Price & payments", "Harga & bayaran")}</h3>
              <PaymentStatusBadge status={summary.status} />
            </div>
            <div className="mt-2">
              <DataRow label={`${t("Accommodation", "Penginapan")} · ${n} ${t(n === 1 ? "night" : "nights", "malam")}`}>
                <span className="tabular">{money(booking.accommodation_amount)}</span>
              </DataRow>
              <DataRow label={t("Cleaning fee", "Caj pembersihan")}>
                <span className="tabular">{money(booking.cleaning_fee)}</span>
              </DataRow>
              {booking.extra_charges > 0 && (
                <DataRow label={t("Extra charges", "Caj tambahan")}>
                  <span className="tabular">{money(booking.extra_charges)}</span>
                </DataRow>
              )}
              <DataRow label={t("Total booking amount", "Jumlah tempahan")} className="border-t border-line-soft">
                <span className="tabular text-base">{money(booking.total_amount)}</span>
              </DataRow>
            </div>

            <div className="mt-3 rounded-xl bg-canvas p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="text-muted">
                  {t("Total paid", "Jumlah dibayar")} <span className="tabular font-semibold text-ink">{money(summary.net)}</span>
                  {summary.refunded > 0 && <span className="text-muted"> ({t("after", "selepas")} {money(summary.refunded)} {t("refunded", "dipulangkan")})</span>}
                </span>
                <span className={summary.outstanding > 0 ? "tabular font-semibold text-danger-ink" : "tabular font-semibold text-success-ink"}>
                  {summary.outstanding > 0 ? `${money(summary.outstanding)} ${t("outstanding", "tertunggak")}` : t("Nothing outstanding", "Tiada tertunggak")}
                </span>
              </div>
              <ProgressBar
                key={`${booking.id}-${summary.net}`}
                value={paidPct}
                color={summary.status === "paid" ? "var(--color-success)" : "var(--color-royal)"}
                label={t("Share of the booking paid", "Bahagian tempahan dibayar")}
              />
              <p className="mt-2 text-xs text-muted">
                {t("Deposit required", "Deposit diperlukan")}: <span className="tabular font-medium text-ink-2">{money(booking.deposit_amount)}</span>
              </p>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t("Payment history", "Sejarah bayaran")}</p>
              {canPay && (
                <div className="flex gap-1">
                  {summary.net > 0 && (
                    <Button variant="ghost" size="sm" onClick={() => ui.recordPayment(booking.id, { refund: true })}>
                      <Undo2 /> {t("Refund", "Bayar balik")}
                    </Button>
                  )}
                  <Button variant="soft" size="sm" onClick={() => ui.recordPayment(booking.id)} disabled={summary.outstanding <= 0}>
                    <Plus /> {t("Payment", "Bayaran")}
                  </Button>
                </div>
              )}
            </div>
            {payments.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-line px-3 py-5 text-center text-xs text-muted">
                {t("No payments recorded yet.", "Belum ada bayaran direkod.")}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-line-soft">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-ink">
                        {t(PAYMENT_TYPE[p.type])} <span className="font-normal text-muted">· {t(PAYMENT_METHOD[p.method])}</span>
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                        <span className="tabular">{fmtDate(p.paid_at)}</span>
                        {p.reference && <span className="tabular truncate">{p.reference}</span>}
                        <VerifiedBadge payment={p} />
                      </p>
                    </div>
                    <span className={`tabular shrink-0 text-sm font-semibold ${p.type === "refund" ? "text-danger-ink" : "text-ink"}`}>
                      {p.type === "refund" ? "−" : ""}
                      {money(p.amount)}
                    </span>
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        aria-label={t("Payment actions", "Tindakan bayaran")}
                        className="flex size-8 shrink-0 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-navy/5 hover:text-ink"
                      >
                        <MoreHorizontal className="size-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuItem onSelect={() => void receipt(p)}>
                          <Download /> {t("Download receipt (PDF)", "Muat turun resit (PDF)")}
                        </DropdownMenuItem>
                        {canVerify && (
                          <DropdownMenuItem
                            onSelect={async () => {
                              try {
                                await setPaymentVerified(p.id, !p.verified);
                                toast.success(p.verified ? t("Verification removed", "Pengesahan dibuang") : t("Payment verified", "Bayaran disahkan"));
                              } catch (err) {
                                toast.error(errorText(err, lang));
                              }
                            }}
                          >
                            {p.verified ? <ShieldOff /> : <ShieldCheck />}
                            {p.verified ? t("Mark as unverified", "Tanda belum disahkan") : t("Mark as verified", "Tanda disahkan")}
                          </DropdownMenuItem>
                        )}
                        {canPay && (
                          <>
                            <DropdownMenuItem onSelect={() => ui.recordPayment(booking.id, { paymentId: p.id })}>
                              <Pencil /> {t("Edit", "Sunting")}
                            </DropdownMenuItem>
                            <DropdownMenuItem tone="danger" onSelect={() => removePayment(p)}>
                              <Trash2 /> {t("Delete", "Padam")}
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {(booking.special_requests || booking.internal_notes || task) && (
          <section className="grid gap-3 rounded-2xl border border-line p-4">
            {booking.special_requests && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t("Special requests", "Permintaan khas")}</p>
                <p className="mt-1 text-sm leading-relaxed text-ink">{booking.special_requests}</p>
              </div>
            )}
            {booking.internal_notes && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t("Internal notes", "Nota dalaman")}</p>
                <p className="mt-1 text-sm leading-relaxed text-ink">{booking.internal_notes}</p>
              </div>
            )}
            {task && (
              <Link
                href="/housekeeping"
                onClick={() => ui.closeBooking()}
                className="flex items-center gap-2 rounded-xl bg-royal-50 px-3 py-2 text-[13px] font-medium text-royal-700 transition-colors hover:bg-sky"
              >
                <Sparkles className="size-4" />
                {t("Cleaning task", "Tugasan pembersihan")}: {task.status === "completed" ? t("completed", "selesai") : task.status === "in_progress" ? t("in progress", "sedang dibuat") : t("pending", "belum mula")}
              </Link>
            )}
          </section>
        )}
      </div>
    </Sheet>
  );
}
