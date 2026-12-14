"use client";

import { ShieldAlert } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { paymentSummary } from "@/lib/calc/bookings";
import { PAYMENT_METHOD, PAYMENT_METHODS, PAYMENT_TYPE, PAYMENT_TYPES } from "@/lib/constants";
import { errorText } from "@/lib/data/adapter";
import { today } from "@/lib/dates";
import { money, round2 } from "@/lib/format";
import type { PaymentMethod, PaymentType } from "@/lib/types";
import { savePayment } from "@/store/actions";
import { useApp } from "@/store/app";
import { useLang, useT } from "@/store/hooks";
import { ui, useUi } from "@/store/ui";

/** Record a deposit, balance payment, other payment or refund against a booking. */
export function PaymentDialog() {
  const target = useUi((s) => s.paymentFor);
  const t = useT();
  const lang = useLang();
  const bookings = useApp((s) => s.bookings);
  const payments = useApp((s) => s.payments);
  const guests = useApp((s) => s.guests);
  // Keep the last target while the dialog animates out.
  const last = React.useRef(target);
  if (target) last.current = target;
  const cur = target ?? last.current;
  const booking = bookings.find((b) => b.id === cur?.bookingId);
  const editing = cur?.paymentId ? payments.find((p) => p.id === cur.paymentId) : undefined;

  const [type, setType] = React.useState<PaymentType>("deposit");
  const [amount, setAmount] = React.useState("");
  const [paidAt, setPaidAt] = React.useState(today());
  const [method, setMethod] = React.useState<PaymentMethod>("duitnow");
  const [reference, setReference] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const others = React.useMemo(
    () => payments.filter((p) => p.booking_id === booking?.id && p.id !== editing?.id),
    [payments, booking?.id, editing?.id],
  );
  const summary = booking ? paymentSummary(booking, others) : null;

  React.useEffect(() => {
    if (!target) return;
    const s = useApp.getState();
    const b = s.bookings.find((x) => x.id === target.bookingId);
    if (!b) return;
    const e = target.paymentId ? s.payments.find((p) => p.id === target.paymentId) : undefined;
    const sum = paymentSummary(b, s.payments.filter((p) => p.booking_id === b.id && p.id !== e?.id));
    if (e) {
      setType(e.type);
      setAmount(String(e.amount));
      setPaidAt(e.paid_at);
      setMethod(e.method);
      setReference(e.reference);
      setNotes(e.notes);
    } else {
      const nextType: PaymentType = target.refund ? "refund" : sum.net < b.deposit_amount - 0.004 ? "deposit" : "balance";
      setType(nextType);
      setAmount(String(suggest(nextType, b.deposit_amount, b.total_amount, sum.net)));
      setPaidAt(today());
      setMethod("duitnow");
      setReference("");
      setNotes("");
    }
    setError("");
  }, [target]);

  if (!booking || !summary) return null;
  const guest = guests.find((g) => g.id === booking.guest_id);
  const owed = round2(Math.max(0, booking.total_amount - summary.net));

  const changeType = (next: PaymentType) => {
    setType(next);
    setAmount(String(suggest(next, booking.deposit_amount, booking.total_amount, summary.net)));
    setError("");
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const value = parseFloat(amount);
    if (!(value > 0)) {
      setError(t("Enter an amount greater than zero.", "Masukkan jumlah lebih daripada sifar."));
      return;
    }
    setSaving(true);
    try {
      await savePayment(
        { booking_id: booking.id, type, amount: value, method, reference: reference.trim(), paid_at: paidAt, notes: notes.trim() },
        editing?.id,
      );
      toast.success(
        type === "refund" ? t("Refund recorded", "Bayaran balik direkod") : t("Payment recorded", "Bayaran direkod"),
        {
          description: t(
            `${money(value)} for ${booking.reference} — unverified until confirmed.`,
            `${money(value)} untuk ${booking.reference} — belum disahkan sehingga dipastikan.`,
          ),
        },
      );
      ui.closePayment();
    } catch (err) {
      setError(errorText(err, lang));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={!!target}
      onOpenChange={(o) => !o && !saving && ui.closePayment()}
      size="md"
      title={editing ? t("Edit payment", "Sunting bayaran") : type === "refund" ? t("Record refund", "Rekod bayaran balik") : t("Record payment", "Rekod bayaran")}
      description={`${booking.reference} · ${guest?.full_name ?? "—"}`}
      footer={
        <>
          <Button variant="secondary" onClick={() => ui.closePayment()} disabled={saving}>
            {t("Cancel", "Batal")}
          </Button>
          <Button type="submit" form="payment-form" loading={saving}>
            {editing ? t("Save changes", "Simpan perubahan") : t("Save", "Simpan")}
          </Button>
        </>
      }
    >
      <form id="payment-form" onSubmit={submit} noValidate className="grid gap-4">
        <div className="grid grid-cols-3 divide-x divide-line rounded-2xl border border-line bg-canvas/60 text-center">
          {[
            [t("Total", "Jumlah"), money(booking.total_amount)],
            [t("Paid", "Dibayar"), money(summary.net)],
            [t("Outstanding", "Tertunggak"), money(owed)],
          ].map(([label, value], i) => (
            <div key={label} className="px-2 py-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p>
              <p className={`tabular mt-0.5 text-sm font-semibold ${i === 2 && owed > 0 ? "text-danger-ink" : "text-ink"}`}>{value}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Type", "Jenis")}>
            <Select value={type} onValueChange={changeType} options={PAYMENT_TYPES.map((p) => ({ value: p, label: t(PAYMENT_TYPE[p]) }))} />
          </Field>
          <Field label={t("Amount", "Jumlah")} required error={error}>
            <MoneyInput
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError("");
              }}
              aria-invalid={!!error}
              autoFocus
            />
          </Field>
          <Field label={t("Payment date", "Tarikh bayaran")} required>
            <DatePicker value={paidAt} max={today()} onChange={setPaidAt} />
          </Field>
          <Field label={t("Payment method", "Kaedah bayaran")}>
            <Select value={method} onValueChange={setMethod} options={PAYMENT_METHODS.map((m) => ({ value: m, label: t(PAYMENT_METHOD[m]) }))} />
          </Field>
          <Field label={t("Transaction reference", "Rujukan transaksi")} className="sm:col-span-2" hint={t("Bank or DuitNow reference, if any.", "Rujukan bank atau DuitNow, jika ada.")}>
            <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="DN12345678" autoComplete="off" />
          </Field>
          <Field label={t("Notes", "Nota")} className="sm:col-span-2">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>

        <p className="flex items-start gap-2 rounded-xl bg-warning-soft px-3 py-2.5 text-xs leading-relaxed text-warning-ink">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          {t(
            "HomestayPro records what you enter — it does not move money or check your bank. The entry stays Unverified until an owner or admin confirms the funds arrived.",
            "HomestayPro merekod apa yang anda masukkan — ia tidak memindahkan wang atau menyemak bank anda. Rekod kekal Belum Disahkan sehingga pemilik atau admin mengesahkan wang diterima.",
          )}
        </p>
      </form>
    </Dialog>
  );
}

function suggest(type: PaymentType, deposit: number, total: number, net: number): number {
  if (type === "refund") return round2(Math.max(0, net));
  if (type === "deposit") return round2(Math.max(0, Math.min(deposit, total) - net)) || round2(Math.max(0, total - net));
  return round2(Math.max(0, total - net));
}
