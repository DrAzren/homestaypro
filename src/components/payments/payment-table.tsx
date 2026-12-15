"use client";

import { FileDown, MoreHorizontal, Pencil, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { VerifiedBadge } from "@/components/bookings/badges";
import { Button } from "@/components/ui/button";
import { Badge, Table, Td, Th, Tr } from "@/components/ui/display";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip } from "@/components/ui/overlay";
import { PAYMENT_METHOD, PAYMENT_TYPE, type Tone } from "@/lib/constants";
import { errorText } from "@/lib/data/adapter";
import { downloadReceipt } from "@/lib/export";
import { fmtDate, money } from "@/lib/format";
import type { Booking, Guest, Payment, PaymentType, Property } from "@/lib/types";
import { setPaymentVerified } from "@/store/actions";
import { deleteRow, useApp } from "@/store/app";
import { useCan, useLang, useT } from "@/store/hooks";
import { ui } from "@/store/ui";

export interface PaymentRow {
  payment: Payment;
  booking: Booking | undefined;
  guest: Guest | undefined;
  property: Property | undefined;
}

const TYPE_TONE: Record<PaymentType, Tone> = { deposit: "royal", balance: "success", payment: "neutral", refund: "slate" };

/** Refunds are money going out, so they are shown (and exported) as negative amounts. */
export const signedAmount = (p: Pick<Payment, "type" | "amount">) => (p.type === "refund" ? -p.amount : p.amount);

/** Payment records as a table on desktop and cards on phones, with receipt, verify, edit and delete actions. */
export function PaymentTable({ rows }: { rows: PaymentRow[] }) {
  const t = useT();
  const lang = useLang();
  const business = useApp((s) => s.business);
  const allPayments = useApp((s) => s.payments);
  const canManage = useCan("payments.manage");
  const canVerify = useCan("payments.verify");
  const [busy, setBusy] = React.useState<string | null>(null);

  const receipt = async ({ payment, booking, guest, property }: PaymentRow) => {
    if (!business || !booking) return;
    setBusy(`r-${payment.id}`);
    try {
      await downloadReceipt({ payment, booking, guest, property, business, allPayments, lang });
      toast.success(t("Receipt downloaded", "Resit dimuat turun"), {
        description: payment.verified
          ? `${booking.reference} · ${money(payment.amount)}`
          : t("The receipt states that this payment is unverified.", "Resit menyatakan bahawa bayaran ini belum disahkan."),
      });
    } catch (err) {
      toast.error(errorText(err, lang));
    } finally {
      setBusy(null);
    }
  };

  const verify = async (p: Payment) => {
    setBusy(`v-${p.id}`);
    try {
      const saved = await setPaymentVerified(p.id, !p.verified);
      if (saved.verified) {
        toast.success(t("Payment verified", "Bayaran disahkan"), {
          description: t(`${money(p.amount)} confirmed by ${saved.verified_by ?? "—"}.`, `${money(p.amount)} disahkan oleh ${saved.verified_by ?? "—"}.`),
        });
      } else {
        toast(t("Verification removed", "Pengesahan dibuang"), { description: t("The payment is unverified again.", "Bayaran ini kembali belum disahkan.") });
      }
    } catch (err) {
      toast.error(errorText(err, lang));
    } finally {
      setBusy(null);
    }
  };

  const remove = (p: Payment) =>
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

  const verifyLabel = (p: Payment) => (p.verified ? t("Remove verification", "Buang pengesahan") : t("Mark as verified", "Tanda sebagai disahkan"));

  const amount = (p: Payment) => (
    <span className={`tabular whitespace-nowrap font-semibold ${p.type === "refund" ? "text-danger-ink" : "text-ink"}`}>{money(signedAmount(p))}</span>
  );

  const verification = (p: Payment) => (
    <span className="inline-flex flex-col">
      <VerifiedBadge payment={p} />
      {p.verified && (
        <span className="max-w-[150px] truncate text-[11px] text-muted">
          {t("by", "oleh")} {p.verified_by ?? "—"}
        </span>
      )}
    </span>
  );

  const menu = (row: PaymentRow, compact: boolean) => {
    const p = row.payment;
    if (!compact && !canManage) return null;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={t("More actions", "Tindakan lain")} onClick={(e) => e.stopPropagation()}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent onClick={(e) => e.stopPropagation()}>
          {compact && (
            <DropdownMenuItem onSelect={() => void receipt(row)} disabled={!row.booking}>
              <FileDown /> {t("Download receipt", "Muat turun resit")}
            </DropdownMenuItem>
          )}
          {compact && canVerify && (
            <DropdownMenuItem onSelect={() => void verify(p)}>
              {p.verified ? <ShieldOff /> : <ShieldCheck />} {verifyLabel(p)}
            </DropdownMenuItem>
          )}
          {canManage && (
            <>
              {compact && <DropdownMenuSeparator />}
              <DropdownMenuItem onSelect={() => ui.recordPayment(p.booking_id, { paymentId: p.id })}>
                <Pencil /> {t("Edit", "Sunting")}
              </DropdownMenuItem>
              <DropdownMenuItem tone="danger" onSelect={() => remove(p)}>
                <Trash2 /> {t("Delete", "Padam")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  return (
    <>
      <div className="hidden xl:block">
        <Table>
          <thead>
            <tr>
              <Th>{t("Date", "Tarikh")}</Th>
              <Th>{t("Booking", "Tempahan")}</Th>
              <Th className="hidden 2xl:table-cell">{t("Property", "Hartanah")}</Th>
              <Th>{t("Type", "Jenis")}</Th>
              <Th className="hidden 2xl:table-cell">{t("Method · reference", "Kaedah · rujukan")}</Th>
              <Th className="text-right">{t("Amount", "Jumlah")}</Th>
              <Th>{t("Verification", "Pengesahan")}</Th>
              <Th aria-label={t("Actions", "Tindakan")} />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const p = row.payment;
              return (
                <Tr key={p.id} clickable onClick={() => row.booking && ui.openBooking(row.booking.id)} data-payment-row={p.id}>
                  <Td className="tabular whitespace-nowrap text-ink-2">{fmtDate(p.paid_at)}</Td>
                  <Td>
                    <p className="max-w-[170px] truncate font-medium text-ink 2xl:max-w-[220px]">{row.guest?.full_name ?? "—"}</p>
                    <p className="tabular max-w-[170px] 2xl:max-w-[220px] truncate text-xs text-muted">
                      {row.booking?.reference ?? "—"}
                      <span className="2xl:hidden"> · {row.property?.name ?? "—"}</span>
                    </p>
                  </Td>
                  <Td className="hidden max-w-[180px] truncate text-ink-2 2xl:table-cell">{row.property?.name ?? "—"}</Td>
                  <Td>
                    <Badge tone={TYPE_TONE[p.type]}>{t(PAYMENT_TYPE[p.type])}</Badge>
                    <p className="tabular mt-1 max-w-[150px] truncate text-xs text-muted 2xl:hidden">
                      {t(PAYMENT_METHOD[p.method])}
                      {p.reference ? ` · ${p.reference}` : ""}
                    </p>
                  </Td>
                  <Td className="hidden 2xl:table-cell">
                    <p className="whitespace-nowrap text-ink-2">{t(PAYMENT_METHOD[p.method])}</p>
                    <p className="tabular max-w-[150px] truncate text-xs text-muted">{p.reference || t("No reference", "Tiada rujukan")}</p>
                  </Td>
                  <Td className="text-right">{amount(p)}</Td>
                  <Td>{verification(p)}</Td>
                  <Td>
                    <div className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
                      <Tooltip content={t("Download receipt", "Muat turun resit")}>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t("Download receipt", "Muat turun resit")}
                          loading={busy === `r-${p.id}`}
                          disabled={!row.booking}
                          onClick={() => void receipt(row)}
                        >
                          <FileDown />
                        </Button>
                      </Tooltip>
                      {canVerify && (
                        <Tooltip content={verifyLabel(p)}>
                          <Button variant="ghost" size="icon-sm" aria-label={verifyLabel(p)} loading={busy === `v-${p.id}`} onClick={() => void verify(p)}>
                            {p.verified ? <ShieldOff /> : <ShieldCheck className="text-success" />}
                          </Button>
                        </Tooltip>
                      )}
                      {menu(row, false)}
                    </div>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      </div>

      <ul className="divide-y divide-line-soft xl:hidden">
        {rows.map((row) => {
          const p = row.payment;
          return (
            <li key={p.id} className="flex items-start gap-2 px-4 py-3.5" data-payment-row={p.id}>
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => row.booking && ui.openBooking(row.booking.id)}>
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-medium text-ink">{row.guest?.full_name ?? "—"}</span>
                    <span className="tabular block truncate text-xs text-muted">
                      {row.booking?.reference ?? "—"} · {row.property?.name ?? "—"}
                    </span>
                  </span>
                  {amount(p)}
                </span>
                <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                  <Badge tone={TYPE_TONE[p.type]}>{t(PAYMENT_TYPE[p.type])}</Badge>
                  <span className="tabular text-xs text-ink-2">
                    {fmtDate(p.paid_at)} · {t(PAYMENT_METHOD[p.method])}
                  </span>
                </span>
                <span className="mt-1.5 flex flex-wrap items-center gap-x-2">
                  <VerifiedBadge payment={p} />
                  {p.verified && (
                    <span className="text-[11px] text-muted">
                      {t("by", "oleh")} {p.verified_by ?? "—"}
                    </span>
                  )}
                  {p.reference && <span className="tabular truncate text-[11px] text-muted">· {p.reference}</span>}
                </span>
              </button>
              {menu(row, true)}
            </li>
          );
        })}
      </ul>
    </>
  );
}
