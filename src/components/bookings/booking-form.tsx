"use client";

import { AlertTriangle, CalendarX2, Info, RefreshCw, UserPlus } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { findConflicts, quoteStay } from "@/lib/calc/bookings";
import { BOOKING_SOURCE, BOOKING_SOURCES, BOOKING_STATUS, BOOKING_STATUSES, COUNTRIES, OCCUPYING } from "@/lib/constants";
import { errorText } from "@/lib/data/adapter";
import { addDays, diffDays, today } from "@/lib/dates";
import { fmtDate, money, round2 } from "@/lib/format";
import type { BookingSource, BookingStatus, ID } from "@/lib/types";
import { sortBy } from "@/lib/utils";
import { saveBooking } from "@/store/actions";
import { createRow, useApp } from "@/store/app";
import { useLang, useT } from "@/store/hooks";
import { ui, useUi } from "@/store/ui";
import { useResetOn } from "@/components/ui/use-last";

const NEW_GUEST = "__new__";

interface FormState {
  property_id: ID | "";
  guest_id: ID | typeof NEW_GUEST | "";
  check_in: string;
  check_out: string;
  guests_count: string;
  source: BookingSource;
  status: BookingStatus;
  accommodation: string;
  cleaning: string;
  extras: string;
  deposit: string;
  special_requests: string;
  internal_notes: string;
  new_name: string;
  new_phone: string;
  new_email: string;
  new_country: string;
}

const num = (s: string) => {
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
};

/** Create / edit booking. Prices are quoted from the property's rates and can be overridden. */
export function BookingFormDialog() {
  const target = useUi((s) => s.bookingForm);
  const open = !!target;
  const t = useT();
  const lang = useLang();
  const properties = useApp((s) => s.properties);
  const guests = useApp((s) => s.guests);
  const bookings = useApp((s) => s.bookings);
  const blocks = useApp((s) => s.blocked_dates);
  const editing = target?.id ? bookings.find((b) => b.id === target.id) : undefined;

  const [f, setF] = React.useState<FormState | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [manualPrice, setManualPrice] = React.useState(false);
  const [manualDeposit, setManualDeposit] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  // Initialise whenever the dialog opens.
  useResetOn(target, (target) => {
    if (!target) return;
    const b = target.id ? useApp.getState().bookings.find((x) => x.id === target.id) : undefined;
    const d = target.draft ?? {};
    const active = useApp.getState().properties.filter((p) => p.status === "active");
    const checkIn = b?.check_in ?? d.check_in ?? today();
    setF({
      property_id: b?.property_id ?? d.property_id ?? (active.length === 1 ? active[0].id : ""),
      guest_id: b?.guest_id ?? d.guest_id ?? "",
      check_in: checkIn,
      check_out: b?.check_out ?? d.check_out ?? addDays(checkIn, 1),
      guests_count: String(b?.guests_count ?? 2),
      source: b?.source ?? "whatsapp",
      status: b?.status ?? "confirmed",
      accommodation: b ? String(b.accommodation_amount) : "",
      cleaning: b ? String(b.cleaning_fee) : "",
      extras: b ? String(b.extra_charges) : "0",
      deposit: b ? String(b.deposit_amount) : "",
      special_requests: b?.special_requests ?? "",
      internal_notes: b?.internal_notes ?? "",
      new_name: "",
      new_phone: "",
      new_email: "",
      new_country: "Malaysia",
    });
    setErrors({});
    setManualPrice(!!b);
    setManualDeposit(!!b);
  });

  const property = properties.find((p) => p.id === f?.property_id);
  const quote = React.useMemo(
    () => (property && f && f.check_out > f.check_in ? quoteStay(property, f.check_in, f.check_out) : null),
    [property, f?.check_in, f?.check_out], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Keep prices in step with the quote until the user overrides them.
  useResetOn(quote && !manualPrice ? `${quote.accommodation}|${quote.cleaning_fee}` : null, (key) => {
    if (!key || !quote) return;
    setF((s) => (s ? { ...s, accommodation: String(quote.accommodation), cleaning: String(quote.cleaning_fee) } : s));
  });

  const total = f ? round2(num(f.accommodation) + num(f.cleaning) + num(f.extras)) : 0;
  useResetOn(manualDeposit || !f ? null : total, (key) => {
    if (key === null) return;
    const suggested = key > 0 ? Math.min(key, Math.max(100, Math.round((key * 0.3) / 10) * 10)) : 0;
    setF((s) => (s ? { ...s, deposit: String(suggested) } : s));
  });

  const conflicts = React.useMemo(() => {
    if (!f || !f.property_id || f.check_out <= f.check_in) return [];
    return findConflicts({ id: editing?.id, property_id: f.property_id, check_in: f.check_in, check_out: f.check_out }, bookings, blocks);
  }, [f?.property_id, f?.check_in, f?.check_out, bookings, blocks, editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!f) return null;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setF((s) => (s ? { ...s, [key]: value } : s));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: "" }));
  };
  const blocking = OCCUPYING.includes(f.status) && conflicts.length > 0;
  const nightsCount = Math.max(0, diffDays(f.check_in, f.check_out));
  const guestMap = new Map(guests.map((g) => [g.id, g]));

  const validate = () => {
    const e: Record<string, string> = {};
    const req = t("This field is required.", "Ruangan ini wajib diisi.");
    if (!f.property_id) e.property_id = req;
    if (!f.guest_id) e.guest_id = req;
    if (f.guest_id === NEW_GUEST) {
      if (f.new_name.trim().length < 2) e.new_name = t("Enter the guest's full name.", "Masukkan nama penuh tetamu.");
      if (f.new_phone.replace(/\D/g, "").length < 8) e.new_phone = t("Enter a valid phone number.", "Masukkan nombor telefon yang sah.");
      if (f.new_email && !/^\S+@\S+\.\S+$/.test(f.new_email)) e.new_email = t("Enter a valid e-mail address.", "Masukkan alamat e-mel yang sah.");
    }
    if (f.check_out <= f.check_in) e.check_out = t("Check-out must be after check-in.", "Daftar keluar mesti selepas daftar masuk.");
    const count = parseInt(f.guests_count, 10);
    if (!(count >= 1)) e.guests_count = t("At least 1 guest.", "Sekurang-kurangnya 1 tetamu.");
    else if (property && count > property.max_guests)
      e.guests_count = t(`Maximum ${property.max_guests} guests for this property.`, `Maksimum ${property.max_guests} tetamu untuk hartanah ini.`);
    if (num(f.accommodation) < 0 || f.accommodation === "") e.accommodation = t("Enter the accommodation amount.", "Masukkan jumlah penginapan.");
    if (num(f.cleaning) < 0) e.cleaning = t("Cannot be negative.", "Tidak boleh negatif.");
    if (num(f.extras) < 0) e.extras = t("Cannot be negative.", "Tidak boleh negatif.");
    if (num(f.deposit) < 0) e.deposit = t("Cannot be negative.", "Tidak boleh negatif.");
    else if (num(f.deposit) > total) e.deposit = t("Deposit can't exceed the total.", "Deposit tidak boleh melebihi jumlah.");
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!validate() || blocking) {
      if (blocking) toast.error(t("Resolve the date conflict before saving.", "Selesaikan pertindihan tarikh sebelum menyimpan."));
      return;
    }
    setSaving(true);
    try {
      let guestId = f.guest_id as ID;
      if (f.guest_id === NEW_GUEST) {
        const g = await createRow("guests", {
          full_name: f.new_name.trim(),
          phone: f.new_phone.trim(),
          email: f.new_email.trim(),
          country: f.new_country,
          preferences: "",
          notes: "",
        });
        guestId = g.id;
        // If saving the booking fails below, keep the new guest selected rather than creating a duplicate.
        setF((s) => (s ? { ...s, guest_id: g.id } : s));
      }
      const saved = await saveBooking(
        {
          property_id: f.property_id as ID,
          guest_id: guestId,
          check_in: f.check_in,
          check_out: f.check_out,
          guests_count: parseInt(f.guests_count, 10),
          source: f.source,
          status: f.status,
          accommodation_amount: round2(num(f.accommodation)),
          cleaning_fee: round2(num(f.cleaning)),
          extra_charges: round2(num(f.extras)),
          deposit_amount: round2(num(f.deposit)),
          special_requests: f.special_requests.trim(),
          internal_notes: f.internal_notes.trim(),
        },
        editing?.id,
      );
      toast.success(editing ? t("Booking updated", "Tempahan dikemas kini") : t("Booking created", "Tempahan dicipta"), {
        description: `${saved.reference} · ${fmtDate(saved.check_in)} – ${fmtDate(saved.check_out)}`,
        action: editing ? undefined : { label: t("View", "Lihat"), onClick: () => ui.openBooking(saved.id) },
      });
      ui.closeBookingForm();
    } catch (err) {
      toast.error(errorText(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const rateLabel = { weekday: t("weekday", "hari biasa"), weekend: t("weekend", "hujung minggu"), holiday: t("public holiday", "cuti umum") };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && !saving && ui.closeBookingForm()}
      size="lg"
      title={editing ? t(`Edit booking ${editing.reference}`, `Sunting tempahan ${editing.reference}`) : t("New booking", "Tempahan baharu")}
      description={t("Assign a property and guest, set the dates and confirm the price.", "Pilih hartanah dan tetamu, tetapkan tarikh dan sahkan harga.")}
      footer={
        <>
          <Button variant="secondary" onClick={() => ui.closeBookingForm()} disabled={saving}>
            {t("Cancel", "Batal")}
          </Button>
          <Button type="submit" form="booking-form" loading={saving} disabled={blocking}>
            {editing ? t("Save changes", "Simpan perubahan") : t("Create booking", "Cipta tempahan")}
          </Button>
        </>
      }
    >
      <form id="booking-form" onSubmit={submit} noValidate className="grid gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Property", "Hartanah")} required error={errors.property_id}>
            <Select
              value={f.property_id || undefined}
              onValueChange={(v) => set("property_id", v)}
              placeholder={t("Choose a property", "Pilih hartanah")}
              invalid={!!errors.property_id}
              options={properties.map((p) => ({
                value: p.id,
                label: p.status === "active" ? p.name : `${p.name} (${t("not active", "tidak aktif")})`,
              }))}
            />
          </Field>
          <Field label={t("Guest", "Tetamu")} required error={errors.guest_id}>
            <Select
              value={f.guest_id || undefined}
              onValueChange={(v) => set("guest_id", v)}
              placeholder={t("Choose a guest", "Pilih tetamu")}
              invalid={!!errors.guest_id}
              options={[
                {
                  value: NEW_GUEST,
                  label: (
                    <span className="inline-flex items-center gap-2 font-medium text-royal">
                      <UserPlus className="size-4" /> {t("New guest…", "Tetamu baharu…")}
                    </span>
                  ),
                },
                ...sortBy(guests, (g) => g.full_name.toLowerCase()).map((g) => ({ value: g.id, label: g.full_name })),
              ]}
            />
          </Field>
        </div>

        {f.guest_id === NEW_GUEST && (
          <div className="grid gap-4 rounded-2xl border border-royal/20 bg-royal-50/50 p-4 duration-300 animate-in fade-in slide-in-from-top-2 sm:grid-cols-2">
            <Field label={t("Full name", "Nama penuh")} required error={errors.new_name}>
              <Input value={f.new_name} onChange={(e) => set("new_name", e.target.value)} aria-invalid={!!errors.new_name} autoComplete="off" />
            </Field>
            <Field label={t("Phone number", "Nombor telefon")} required error={errors.new_phone}>
              <Input value={f.new_phone} onChange={(e) => set("new_phone", e.target.value)} placeholder="+60 12-345 6789" inputMode="tel" aria-invalid={!!errors.new_phone} />
            </Field>
            <Field label={t("E-mail", "E-mel")} error={errors.new_email}>
              <Input type="email" value={f.new_email} onChange={(e) => set("new_email", e.target.value)} aria-invalid={!!errors.new_email} />
            </Field>
            <Field label={t("Country", "Negara")}>
              <Select value={f.new_country} onValueChange={(v) => set("new_country", v)} options={COUNTRIES.map((c) => ({ value: c, label: c }))} />
            </Field>
          </div>
        )}
        {f.guest_id && f.guest_id !== NEW_GUEST && guestMap.get(f.guest_id)?.preferences && (
          <p className="-mt-2 flex items-start gap-2 rounded-xl bg-canvas px-3 py-2 text-xs text-ink-2">
            <Info className="mt-0.5 size-3.5 shrink-0 text-royal" />
            {guestMap.get(f.guest_id)!.preferences}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-4">
          <Field label={t("Check-in", "Daftar masuk")} required className="sm:col-span-1">
            <DatePicker
              value={f.check_in}
              onChange={(d) => {
                setF((s) => (s ? { ...s, check_in: d, check_out: s.check_out <= d ? addDays(d, 1) : s.check_out } : s));
              }}
            />
          </Field>
          <Field label={t("Check-out", "Daftar keluar")} required error={errors.check_out} className="sm:col-span-1">
            <DatePicker value={f.check_out} min={addDays(f.check_in, 1)} onChange={(d) => set("check_out", d)} invalid={!!errors.check_out} />
          </Field>
          <Field
            label={t("Guests", "Bilangan tetamu")}
            required
            error={errors.guests_count}
            hint={property ? t(`Sleeps ${property.max_guests}`, `Muat ${property.max_guests}`) : undefined}
          >
            <Input type="number" min={1} inputMode="numeric" value={f.guests_count} onChange={(e) => set("guests_count", e.target.value)} aria-invalid={!!errors.guests_count} />
          </Field>
          <Field label={t("Source", "Sumber")}>
            <Select value={f.source} onValueChange={(v) => set("source", v)} options={BOOKING_SOURCES.map((s) => ({ value: s, label: t(BOOKING_SOURCE[s]) }))} />
          </Field>
        </div>

        {conflicts.length > 0 && (
          <div
            role="alert"
            className={
              blocking
                ? "flex gap-3 rounded-2xl border border-danger/30 bg-danger-soft p-4 text-sm text-danger-ink duration-300 animate-in fade-in slide-in-from-top-1"
                : "flex gap-3 rounded-2xl border border-warning/40 bg-warning-soft p-4 text-sm text-warning-ink duration-300 animate-in fade-in slide-in-from-top-1"
            }
          >
            {blocking ? <CalendarX2 className="mt-0.5 size-5 shrink-0" /> : <AlertTriangle className="mt-0.5 size-5 shrink-0" />}
            <div>
              <p className="font-semibold">
                {blocking
                  ? t("These dates are not available", "Tarikh ini tidak tersedia")
                  : t("Heads-up: these dates are already taken", "Perhatian: tarikh ini sudah diambil")}
              </p>
              <ul className="mt-1 space-y-0.5">
                {conflicts.map((c) =>
                  c.type === "booking" ? (
                    <li key={c.booking.id}>
                      {t(BOOKING_STATUS[c.booking.status])} · {c.booking.reference} · {guestMap.get(c.booking.guest_id)?.full_name ?? "—"} ·{" "}
                      <span className="tabular">
                        {fmtDate(c.booking.check_in)} – {fmtDate(c.booking.check_out)}
                      </span>
                    </li>
                  ) : (
                    <li key={c.block.id}>
                      {t("Blocked", "Disekat")} ·{" "}
                      <span className="tabular">
                        {fmtDate(c.block.start_date)} – {fmtDate(c.block.end_date)}
                      </span>
                      {c.block.reason ? ` · ${c.block.reason}` : ""}
                    </li>
                  ),
                )}
              </ul>
              <p className="mt-1.5 text-xs opacity-90">
                {blocking
                  ? t("Choose different dates or another property, or save this booking as Pending.", "Pilih tarikh atau hartanah lain, atau simpan tempahan ini sebagai Belum Sah.")
                  : t("You can keep this as a pending enquiry, but it cannot be confirmed for these dates.", "Anda boleh simpan sebagai pertanyaan belum sah, tetapi ia tidak boleh disahkan untuk tarikh ini.")}
              </p>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-line bg-canvas/60 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-ink">
              {t("Price", "Harga")}
              <span className="ml-2 font-normal text-muted">
                {nightsCount} {t(nightsCount === 1 ? "night" : "nights", "malam")}
              </span>
            </p>
            {quote && manualPrice && (
              <button
                type="button"
                onClick={() => {
                  setManualPrice(false);
                  setManualDeposit(false);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-royal hover:underline"
              >
                <RefreshCw className="size-3.5" /> {t("Recalculate from property rates", "Kira semula daripada kadar hartanah")}
              </button>
            )}
          </div>
          {quote && quote.breakdown.length > 0 && (
            <p className="mb-3 text-xs text-muted">
              {t("Rate card", "Kad kadar")}:{" "}
              {quote.breakdown.map((r) => `${r.nights} × ${money(r.rate, { decimals: false })} (${rateLabel[r.kind]})`).join(" + ")} ={" "}
              <span className="font-medium text-ink-2">{money(quote.accommodation)}</span>
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label={t("Accommodation", "Penginapan")} error={errors.accommodation}>
              <MoneyInput
                value={f.accommodation}
                onChange={(e) => {
                  setManualPrice(true);
                  set("accommodation", e.target.value);
                }}
                aria-invalid={!!errors.accommodation}
              />
            </Field>
            <Field label={t("Cleaning fee", "Caj pembersihan")} error={errors.cleaning}>
              <MoneyInput
                value={f.cleaning}
                onChange={(e) => {
                  setManualPrice(true);
                  set("cleaning", e.target.value);
                }}
              />
            </Field>
            <Field label={t("Extra charges", "Caj tambahan")} error={errors.extras} hint={t("Extra guests, BBQ…", "Tetamu tambahan, BBQ…")}>
              <MoneyInput value={f.extras} onChange={(e) => set("extras", e.target.value)} />
            </Field>
            <Field label={t("Deposit required", "Deposit diperlukan")} error={errors.deposit}>
              <MoneyInput
                value={f.deposit}
                onChange={(e) => {
                  setManualDeposit(true);
                  set("deposit", e.target.value);
                }}
                aria-invalid={!!errors.deposit}
              />
            </Field>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
            <span className="text-sm text-muted">{t("Total booking price", "Jumlah harga tempahan")}</span>
            <span className="tabular text-xl font-semibold tracking-tight text-ink">{money(total)}</span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("Booking status", "Status tempahan")}>
            <Select
              value={f.status}
              onValueChange={(v) => set("status", v)}
              options={BOOKING_STATUSES.map((s) => ({ value: s, label: t(BOOKING_STATUS[s]) }))}
            />
          </Field>
          <Field label={t("Special requests", "Permintaan khas")} className="sm:col-span-2">
            <Textarea rows={2} value={f.special_requests} onChange={(e) => set("special_requests", e.target.value)} placeholder={t("From the guest — early check-in, extra mattress…", "Daripada tetamu — daftar masuk awal, tilam tambahan…")} />
          </Field>
          <Field label={t("Internal notes", "Nota dalaman")} className="sm:col-span-3" hint={t("Only your team sees this.", "Hanya pasukan anda yang nampak.")}>
            <Textarea rows={2} value={f.internal_notes} onChange={(e) => set("internal_notes", e.target.value)} />
          </Field>
        </div>
      </form>
    </Dialog>
  );
}
