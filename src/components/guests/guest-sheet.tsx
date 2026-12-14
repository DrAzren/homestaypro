"use client";

import { CalendarPlus, Eye, EyeOff, Lock, Mail, MessageCircle, Pencil, Phone, Repeat, StickyNote, Trash2 } from "lucide-react";
import * as React from "react";
import { BookingStatusBadge, PaymentStatusBadge } from "@/components/bookings/badges";
import { Button } from "@/components/ui/button";
import { Avatar, Badge, EmptyState } from "@/components/ui/display";
import { Sheet, Tooltip } from "@/components/ui/overlay";
import { nights, paymentSummary } from "@/lib/calc/bookings";
import { fmtDate, maskEmail, maskPhone, money } from "@/lib/format";
import type { Guest } from "@/lib/types";
import { byId } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useCan, useT } from "@/store/hooks";
import { ui } from "@/store/ui";
import { phoneDigits, type GuestStats } from "./guest-stats";

/** Guest profile drawer: contact (masked until revealed), derived stats, preferences, notes and booking history. */
export function GuestSheet({
  stats,
  open,
  revealed,
  onToggleReveal,
  onClose,
  onEdit,
  onDelete,
}: {
  stats: GuestStats | null;
  open: boolean;
  revealed: boolean;
  onToggleReveal: () => void;
  onClose: () => void;
  onEdit: (guest: Guest) => void;
  onDelete: (guest: Guest) => void;
}) {
  const t = useT();
  const properties = useApp((s) => s.properties);
  const payments = useApp((s) => s.payments);
  const canContact = useCan("guests.contact");
  const canManage = useCan("guests.manage");
  const canBook = useCan("bookings.manage");
  const canPayments = useCan("payments.view");
  // Keep the last guest while the drawer slides out.
  const [kept, setKept] = React.useState(stats);
  if (stats && stats !== kept) setKept(stats);
  const s = stats ?? kept;
  const propMap = React.useMemo(() => byId(properties), [properties]);
  if (!s) return null;
  const g = s.guest;
  const show = canContact && revealed;
  const wa = phoneDigits(g.phone);

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={g.full_name}
      description={g.country}
      headerExtra={
        canManage ? (
          <Button variant="ghost" size="icon-sm" onClick={() => onEdit(g)} aria-label={t("Edit guest", "Sunting tetamu")}>
            <Pencil />
          </Button>
        ) : undefined
      }
      footer={
        <>
          {canBook && (
            <Button
              onClick={() => {
                onClose();
                ui.newBooking({ guest_id: g.id });
              }}
            >
              <CalendarPlus /> {t("New booking for this guest", "Tempahan baharu untuk tetamu ini")}
            </Button>
          )}
          {canManage && (
            <Button variant="danger-soft" className="ml-auto" onClick={() => onDelete(g)}>
              <Trash2 /> {t("Delete", "Padam")}
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-5">
        {/* Identity */}
        <div className="flex items-center gap-3.5">
          <Avatar name={g.full_name} size={52} />
          <div className="min-w-0">
            <p className="truncate text-[17px] font-semibold tracking-tight text-ink">{g.full_name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <Badge tone="neutral">{g.country || "—"}</Badge>
              {s.repeat && (
                <Badge tone="royal">
                  <Repeat className="size-3" /> {t("Repeat guest", "Tetamu berulang")}
                </Badge>
              )}
              {s.stays === 0 && <Badge tone="slate">{t("No stays yet", "Belum menginap")}</Badge>}
            </div>
          </div>
        </div>

        {/* Contact */}
        <section className="rounded-2xl border border-line p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[13px] font-semibold uppercase tracking-wide text-muted">{t("Contact", "Hubungan")}</h3>
            {canContact ? (
              <Button variant="ghost" size="sm" onClick={onToggleReveal} aria-pressed={revealed}>
                {revealed ? <EyeOff /> : <Eye />}
                {revealed ? t("Hide", "Sembunyi") : t("Show contact", "Papar hubungan")}
              </Button>
            ) : (
              <Tooltip content={t("Your role can't view full contact details.", "Peranan anda tidak boleh melihat maklumat hubungan penuh.")}>
                <span className="inline-flex cursor-default items-center gap-1 text-xs font-medium text-muted">
                  <Lock className="size-3.5" /> {t("Restricted", "Terhad")}
                </span>
              </Tooltip>
            )}
          </div>
          <div className="mt-2 grid gap-2 text-sm">
            <p className="flex items-center gap-2.5 text-ink">
              <Phone className="size-4 shrink-0 text-muted" />
              <span className="tabular" data-testid="guest-phone">
                {g.phone ? (show ? g.phone : maskPhone(g.phone)) : <span className="text-faint">{t("No phone number", "Tiada nombor telefon")}</span>}
              </span>
            </p>
            <p className="flex items-center gap-2.5 text-ink">
              <Mail className="size-4 shrink-0 text-muted" />
              <span className="break-all" data-testid="guest-email">
                {g.email ? (show ? g.email : maskEmail(g.email)) : <span className="text-faint">{t("No e-mail address", "Tiada alamat e-mel")}</span>}
              </span>
            </p>
          </div>
          {show && (wa || g.email) && (
            <div className="mt-3 flex flex-wrap gap-2 duration-300 animate-in fade-in slide-in-from-top-1">
              {wa && (
                <Button asChild variant="soft" size="sm">
                  <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">
                    <MessageCircle /> WhatsApp
                  </a>
                </Button>
              )}
              {g.phone && (
                <Button asChild variant="secondary" size="sm">
                  <a href={`tel:${g.phone.replace(/[^\d+]/g, "")}`}>
                    <Phone /> {t("Call", "Panggil")}
                  </a>
                </Button>
              )}
              {g.email && (
                <Button asChild variant="secondary" size="sm">
                  <a href={`mailto:${g.email}`}>
                    <Mail /> {t("E-mail", "E-mel")}
                  </a>
                </Button>
              )}
            </div>
          )}
          {!show && canContact && (
            <p className="mt-2.5 text-xs leading-relaxed text-muted">
              {t("Hidden by default to protect guest privacy. Reveal only when you need to get in touch.", "Disembunyikan secara lalai untuk melindungi privasi tetamu. Papar hanya apabila perlu menghubungi.")}
            </p>
          )}
        </section>

        {/* Derived stats */}
        <div className="grid grid-cols-2 gap-3">
          {[
            [t("Bookings", "Tempahan"), String(s.stays), s.cancelled ? t(`${s.cancelled} cancelled`, `${s.cancelled} dibatalkan`) : t(`${s.nights} nights`, `${s.nights} malam`)],
            [t("Total spending", "Jumlah perbelanjaan"), money(s.spent, { decimals: false }), t("received, net of refunds", "diterima, selepas bayaran balik")],
            [t("Last visit", "Lawatan terakhir"), s.lastVisit ? fmtDate(s.lastVisit) : "—", s.nextStay ? t(`Next: ${fmtDate(s.nextStay)}`, `Seterusnya: ${fmtDate(s.nextStay)}`) : t("No upcoming stay", "Tiada penginapan akan datang")],
            [t("Outstanding", "Tertunggak"), money(s.outstanding, { decimals: false }), s.outstanding > 0 ? t("still owed", "masih terhutang") : t("all settled", "semua selesai")],
          ].map(([label, value, hint], i) => (
            <div key={label} className="rounded-2xl border border-line bg-canvas/50 px-3.5 py-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p>
              <p className={`tabular mt-1 text-lg font-semibold tracking-tight ${i === 3 && s.outstanding > 0 ? "text-danger-ink" : "text-ink"}`}>{value}</p>
              <p className="truncate text-xs text-muted">{hint}</p>
            </div>
          ))}
        </div>

        {/* Preferences & notes */}
        <section>
          <h3 className="text-[13px] font-semibold uppercase tracking-wide text-muted">{t("Special preferences", "Keutamaan khas")}</h3>
          <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink">
            {g.preferences || <span className="text-faint">{t("None recorded.", "Tiada direkod.")}</span>}
          </p>
        </section>
        {canManage && (
          <section className="rounded-2xl bg-warning-soft/60 p-4">
            <h3 className="flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-wide text-warning-ink">
              <StickyNote className="size-3.5" /> {t("Internal notes", "Nota dalaman")}
            </h3>
            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink">
              {g.notes || <span className="text-muted">{t("No notes. Only your team can see what you write here.", "Tiada nota. Hanya pasukan anda yang dapat melihat catatan di sini.")}</span>}
            </p>
          </section>
        )}

        {/* Booking history */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[13px] font-semibold uppercase tracking-wide text-muted">{t("Booking history", "Sejarah tempahan")}</h3>
            <span className="tabular text-xs text-muted">{s.bookings.length}</span>
          </div>
          {s.bookings.length === 0 ? (
            <EmptyState
              icon={CalendarPlus}
              title={t("No bookings yet", "Belum ada tempahan")}
              description={t("Bookings made for this guest will appear here.", "Tempahan untuk tetamu ini akan dipaparkan di sini.")}
              className="rounded-2xl border border-dashed border-line py-8"
            />
          ) : (
            <ul className="overflow-hidden rounded-2xl border border-line">
              {s.bookings.map((b) => {
                const sum = paymentSummary(b, payments);
                return (
                  <li key={b.id} className="border-b border-line-soft last:border-b-0">
                    <button
                      type="button"
                      onClick={() => ui.openBooking(b.id)}
                      className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors duration-150 hover:bg-royal-50/50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">{propMap.get(b.property_id)?.name ?? "—"}</p>
                        <p className="tabular mt-0.5 text-xs text-muted">
                          {b.reference} · {fmtDate(b.check_in)} – {fmtDate(b.check_out)} · {nights(b)} {t("nights", "malam")}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <BookingStatusBadge status={b.status} />
                          {canPayments && <PaymentStatusBadge status={sum.status} />}
                        </div>
                      </div>
                      <span className="tabular shrink-0 text-sm font-semibold text-ink">{money(b.total_amount, { decimals: false })}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </Sheet>
  );
}
