"use client";

import { BadgeDollarSign, BedDouble, Check, Clock, ImageIcon, MapPin, Sparkles } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { PhotoUploader } from "@/components/ui/photo-uploader";
import { FACILITIES, MY_STATES, PROPERTY_STATUS } from "@/lib/constants";
import { errorText } from "@/lib/data/adapter";
import { round2 } from "@/lib/format";
import type { NewRow, Property, PropertyStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { saveProperty } from "@/store/actions";
import { useLang, useT } from "@/store/hooks";

interface FormState {
  name: string;
  description: string;
  address: string;
  city: string;
  state: string;
  photos: string[];
  max_guests: string;
  bedrooms: string;
  bathrooms: string;
  facilities: string[];
  check_in_time: string;
  check_out_time: string;
  weekday_price: string;
  weekend_price: string;
  holiday_price: string;
  cleaning_fee: string;
  security_deposit: string;
  status: PropertyStatus;
}

type Errors = Partial<Record<keyof FormState, string>>;

const blank: FormState = {
  name: "",
  description: "",
  address: "",
  city: "",
  state: "",
  photos: [],
  max_guests: "4",
  bedrooms: "2",
  bathrooms: "1",
  facilities: ["wifi", "aircond", "parking"],
  check_in_time: "15:00",
  check_out_time: "12:00",
  weekday_price: "",
  weekend_price: "",
  holiday_price: "",
  cleaning_fee: "0",
  security_deposit: "0",
  status: "active",
};

const fromProperty = (p: Property): FormState => ({
  name: p.name,
  description: p.description,
  address: p.address,
  city: p.city,
  state: p.state,
  photos: [...p.photos],
  max_guests: String(p.max_guests),
  bedrooms: String(p.bedrooms),
  bathrooms: String(p.bathrooms),
  facilities: [...p.facilities],
  check_in_time: p.check_in_time,
  check_out_time: p.check_out_time,
  weekday_price: String(p.weekday_price),
  weekend_price: String(p.weekend_price),
  holiday_price: String(p.holiday_price),
  cleaning_fee: String(p.cleaning_fee),
  security_deposit: String(p.security_deposit),
  status: p.status,
});

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const num = (s: string) => (s.trim() === "" ? NaN : Number(s));

function Section({ icon: Icon, title, hint, children }: { icon: React.ElementType; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line-soft pt-5 first:border-t-0 first:pt-0">
      <div className="mb-3.5 flex items-center gap-2.5">
        <span className="flex size-8 items-center justify-center rounded-[10px] bg-royal-50 text-royal">
          <Icon className="size-4" />
        </span>
        <div>
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
          {hint && <p className="text-xs text-muted">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

/** Create or edit a property. Pass `property` to edit; omit it to create. */
export function PropertyFormDialog({
  open,
  onOpenChange,
  property,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  property?: Property | null;
  onSaved?: (property: Property) => void;
}) {
  const t = useT();
  const lang = useLang();
  const [f, setF] = React.useState<FormState>(blank);
  const [errors, setErrors] = React.useState<Errors>({});
  const [saving, setSaving] = React.useState(false);
  const body = React.useRef<HTMLFormElement>(null);

  // Load the record each time the dialog opens (state reset during render, no effect needed).
  const [wasOpen, setWasOpen] = React.useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setF(property ? fromProperty(property) : blank);
      setErrors({});
      setSaving(false);
    }
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setF((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const validate = (): Errors => {
    const e: Errors = {};
    const whole = (key: "max_guests" | "bedrooms" | "bathrooms", min: number, max: number, label: string) => {
      const n = num(f[key]);
      if (!Number.isInteger(n) || n < min) e[key] = min > 0 ? t(`${label}: enter a whole number of at least ${min}.`, `${label}: masukkan nombor bulat sekurang-kurangnya ${min}.`) : t(`${label}: enter a whole number.`, `${label}: masukkan nombor bulat.`);
      else if (n > max) e[key] = t(`That looks too high (max ${max}).`, `Nilai terlalu tinggi (maks ${max}).`);
    };
    const price = (key: "weekday_price" | "weekend_price" | "holiday_price") => {
      const n = num(f[key]);
      if (!Number.isFinite(n) || n <= 0) e[key] = t("Enter a nightly rate above RM 0.", "Masukkan kadar semalam melebihi RM 0.");
      else if (n > 100000) e[key] = t("That rate looks too high.", "Kadar itu terlalu tinggi.");
    };
    const fee = (key: "cleaning_fee" | "security_deposit") => {
      const n = num(f[key]);
      if (!Number.isFinite(n) || n < 0) e[key] = t("Enter RM 0 or more.", "Masukkan RM 0 atau lebih.");
    };

    if (f.name.trim().length < 2) e.name = t("Give the property a name.", "Berikan nama hartanah.");
    else if (f.name.trim().length > 80) e.name = t("Keep the name under 80 characters.", "Nama mesti kurang daripada 80 aksara.");
    if (f.address.trim().length < 5) e.address = t("Enter the full address.", "Masukkan alamat penuh.");
    if (!f.city.trim()) e.city = t("Enter the city or town.", "Masukkan bandar.");
    if (!f.state) e.state = t("Choose a state.", "Pilih negeri.");
    whole("max_guests", 1, 100, t("Guests", "Tetamu"));
    whole("bedrooms", 0, 50, t("Bedrooms", "Bilik tidur"));
    whole("bathrooms", 0, 50, t("Bathrooms", "Bilik air"));
    if (!TIME.test(f.check_in_time)) e.check_in_time = t("Use a 24-hour time such as 15:00.", "Gunakan masa 24 jam seperti 15:00.");
    if (!TIME.test(f.check_out_time)) e.check_out_time = t("Use a 24-hour time such as 12:00.", "Gunakan masa 24 jam seperti 12:00.");
    price("weekday_price");
    price("weekend_price");
    price("holiday_price");
    fee("cleaning_fee");
    fee("security_deposit");
    return e;
  };

  const submit = async (ev?: React.FormEvent) => {
    ev?.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error(t("Please fix the highlighted fields.", "Sila betulkan medan yang ditanda."));
      requestAnimationFrame(() => body.current?.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: "center", behavior: "smooth" }));
      return;
    }
    const input: NewRow<"properties"> = {
      name: f.name.trim(),
      description: f.description.trim(),
      address: f.address.trim(),
      city: f.city.trim(),
      state: f.state,
      photos: f.photos,
      max_guests: num(f.max_guests),
      bedrooms: num(f.bedrooms),
      bathrooms: num(f.bathrooms),
      facilities: f.facilities,
      check_in_time: f.check_in_time,
      check_out_time: f.check_out_time,
      weekday_price: round2(num(f.weekday_price)),
      weekend_price: round2(num(f.weekend_price)),
      holiday_price: round2(num(f.holiday_price)),
      cleaning_fee: round2(num(f.cleaning_fee)),
      security_deposit: round2(num(f.security_deposit)),
      status: f.status,
    };
    setSaving(true);
    try {
      const saved = await saveProperty(input, property?.id);
      toast.success(property ? t("Property updated", "Hartanah dikemas kini") : t("Property added", "Hartanah ditambah"), { description: saved.name });
      onSaved?.(saved);
      onOpenChange(false);
    } catch (err) {
      toast.error(errorText(err, lang));
    } finally {
      setSaving(false);
    }
  };

  // Typing the weekday rate first pre-fills the other two while they are still empty.
  const fillRates = () => {
    if (!f.weekday_price) return;
    setF((prev) => ({
      ...prev,
      weekend_price: prev.weekend_price || prev.weekday_price,
      holiday_price: prev.holiday_price || prev.weekend_price || prev.weekday_price,
    }));
  };

  const toggleFacility = (id: string) =>
    set("facilities", f.facilities.includes(id) ? f.facilities.filter((x) => x !== id) : [...f.facilities, id]);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !saving && onOpenChange(o)}
      size="lg"
      title={property ? t("Edit property", "Kemas kini hartanah") : t("Add property", "Tambah hartanah")}
      description={
        property
          ? property.name
          : t("Details, photos and rates. You can change everything later.", "Butiran, gambar dan kadar. Semua boleh diubah kemudian.")
      }
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            {t("Cancel", "Batal")}
          </Button>
          <Button onClick={() => submit()} loading={saving}>
            {property ? t("Save changes", "Simpan perubahan") : t("Add property", "Tambah hartanah")}
          </Button>
        </>
      }
    >
      <form ref={body} onSubmit={submit} noValidate className="space-y-5">
        <Section icon={BedDouble} title={t("Basics", "Maklumat asas")}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("Property name", "Nama hartanah")} required error={errors.name} htmlFor="pf-name" className="sm:col-span-2">
              <Input id="pf-name" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder={t("e.g. Cameron Highland Villa", "cth. Cameron Highland Villa")} aria-invalid={!!errors.name} maxLength={90} />
            </Field>
            <Field label={t("Status", "Status")} htmlFor="pf-status">
              <Select<PropertyStatus>
                id="pf-status"
                value={f.status}
                onValueChange={(v) => set("status", v)}
                options={(Object.keys(PROPERTY_STATUS) as PropertyStatus[]).map((s) => ({ value: s, label: t(PROPERTY_STATUS[s]) }))}
              />
            </Field>
            <Field label={t("Description", "Penerangan")} htmlFor="pf-desc" className="sm:col-span-3" hint={t("What makes this place special for guests.", "Apa yang istimewa tentang tempat ini untuk tetamu.")}>
              <Textarea id="pf-desc" value={f.description} onChange={(e) => set("description", e.target.value)} rows={3} maxLength={1200} />
            </Field>
          </div>
        </Section>

        <Section icon={MapPin} title={t("Location", "Lokasi")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Full address", "Alamat penuh")} required error={errors.address} htmlFor="pf-address" className="sm:col-span-2">
              <Textarea id="pf-address" value={f.address} onChange={(e) => set("address", e.target.value)} rows={2} aria-invalid={!!errors.address} placeholder={t("Lot / street, postcode", "Lot / jalan, poskod")} />
            </Field>
            <Field label={t("City / town", "Bandar")} required error={errors.city} htmlFor="pf-city">
              <Input id="pf-city" value={f.city} onChange={(e) => set("city", e.target.value)} aria-invalid={!!errors.city} placeholder="Brinchang" />
            </Field>
            <Field label={t("State", "Negeri")} required error={errors.state} htmlFor="pf-state">
              <Select id="pf-state" value={f.state || undefined} onValueChange={(v) => set("state", v)} placeholder={t("Choose a state", "Pilih negeri")} invalid={!!errors.state} options={MY_STATES.map((s) => ({ value: s, label: s }))} />
            </Field>
          </div>
        </Section>

        <Section icon={ImageIcon} title={t("Photographs", "Gambar")} hint={t("The first photo is used as the cover. Up to 8.", "Gambar pertama dijadikan muka depan. Sehingga 8.")}>
          <PhotoUploader value={f.photos} onChange={(photos) => set("photos", photos)} folder="properties" max={8} />
        </Section>

        <Section icon={BedDouble} title={t("Capacity", "Kapasiti")}>
          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            <Field label={t("Max guests", "Maks tetamu")} required error={errors.max_guests} htmlFor="pf-guests">
              <Input id="pf-guests" type="number" inputMode="numeric" min={1} step={1} value={f.max_guests} onChange={(e) => set("max_guests", e.target.value)} aria-invalid={!!errors.max_guests} className="tabular" />
            </Field>
            <Field label={t("Bedrooms", "Bilik tidur")} required error={errors.bedrooms} htmlFor="pf-bed">
              <Input id="pf-bed" type="number" inputMode="numeric" min={0} step={1} value={f.bedrooms} onChange={(e) => set("bedrooms", e.target.value)} aria-invalid={!!errors.bedrooms} className="tabular" />
            </Field>
            <Field label={t("Bathrooms", "Bilik air")} required error={errors.bathrooms} htmlFor="pf-bath">
              <Input id="pf-bath" type="number" inputMode="numeric" min={0} step={1} value={f.bathrooms} onChange={(e) => set("bathrooms", e.target.value)} aria-invalid={!!errors.bathrooms} className="tabular" />
            </Field>
          </div>
        </Section>

        <Section icon={Sparkles} title={t("Facilities", "Kemudahan")} hint={t("Tap to select everything guests can use.", "Ketik untuk pilih semua kemudahan tetamu.")}>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("Facilities", "Kemudahan")}>
            {FACILITIES.map((fac) => {
              const on = f.facilities.includes(fac.id);
              return (
                <button
                  key={fac.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleFacility(fac.id)}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-all duration-200 active:scale-[0.97]",
                    on ? "border-royal bg-royal-50 text-royal-700" : "border-line bg-surface text-ink-2 hover:border-[#c9d1e0] hover:bg-canvas",
                  )}
                >
                  {on && <Check className="size-3.5 animate-in zoom-in-50 duration-200" strokeWidth={2.75} />}
                  {t(fac)}
                </button>
              );
            })}
          </div>
        </Section>

        <Section icon={Clock} title={t("Check-in & check-out", "Daftar masuk & keluar")}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <Field label={t("Check-in from", "Daftar masuk dari")} required error={errors.check_in_time} htmlFor="pf-in">
              <Input id="pf-in" type="time" value={f.check_in_time} onChange={(e) => set("check_in_time", e.target.value)} aria-invalid={!!errors.check_in_time} className="tabular" />
            </Field>
            <Field label={t("Check-out by", "Daftar keluar sebelum")} required error={errors.check_out_time} htmlFor="pf-out">
              <Input id="pf-out" type="time" value={f.check_out_time} onChange={(e) => set("check_out_time", e.target.value)} aria-invalid={!!errors.check_out_time} className="tabular" />
            </Field>
          </div>
        </Section>

        <Section
          icon={BadgeDollarSign}
          title={t("Pricing", "Harga")}
          hint={t("Per night. New bookings are quoted from these rates automatically.", "Semalam. Tempahan baharu dikira daripada kadar ini secara automatik.")}
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("Weekday (Sun–Thu)", "Hari biasa (Ahd–Kha)")} required error={errors.weekday_price} htmlFor="pf-wd">
              <MoneyInput id="pf-wd" value={f.weekday_price} onChange={(e) => set("weekday_price", e.target.value)} onBlur={fillRates} aria-invalid={!!errors.weekday_price} placeholder="0.00" />
            </Field>
            <Field label={t("Weekend (Fri–Sat)", "Hujung minggu (Jum–Sab)")} required error={errors.weekend_price} htmlFor="pf-we">
              <MoneyInput id="pf-we" value={f.weekend_price} onChange={(e) => set("weekend_price", e.target.value)} aria-invalid={!!errors.weekend_price} placeholder="0.00" />
            </Field>
            <Field label={t("Public holiday", "Cuti umum")} required error={errors.holiday_price} htmlFor="pf-ph">
              <MoneyInput id="pf-ph" value={f.holiday_price} onChange={(e) => set("holiday_price", e.target.value)} aria-invalid={!!errors.holiday_price} placeholder="0.00" />
            </Field>
            <Field label={t("Cleaning fee", "Caj pembersihan")} error={errors.cleaning_fee} htmlFor="pf-cf" hint={t("Charged once per booking.", "Dicaj sekali setiap tempahan.")}>
              <MoneyInput id="pf-cf" value={f.cleaning_fee} onChange={(e) => set("cleaning_fee", e.target.value)} aria-invalid={!!errors.cleaning_fee} />
            </Field>
            <Field label={t("Security deposit", "Deposit keselamatan")} error={errors.security_deposit} htmlFor="pf-sd" hint={t("Refundable, shown to staff for reference.", "Boleh dikembalikan, untuk rujukan staf.")}>
              <MoneyInput id="pf-sd" value={f.security_deposit} onChange={(e) => set("security_deposit", e.target.value)} aria-invalid={!!errors.security_deposit} />
            </Field>
          </div>
        </Section>
        {/* Lets Enter submit from single-line fields */}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Dialog>
  );
}
