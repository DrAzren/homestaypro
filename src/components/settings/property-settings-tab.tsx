"use client";

import { ArrowRight, Building2 } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/display";
import { Input, Select } from "@/components/ui/form";
import { PROPERTY_STATUS } from "@/lib/constants";
import { errorText } from "@/lib/data/adapter";
import { PLANS } from "@/lib/permissions";
import type { Property, PropertyStatus } from "@/lib/types";
import { updateRow, useApp } from "@/store/app";
import { useLang, useT } from "@/store/hooks";
import { Section } from "./section";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function Row({ property }: { property: Property }) {
  const t = useT();
  const lang = useLang();
  const [checkIn, setCheckIn] = React.useState(property.check_in_time);
  const [checkOut, setCheckOut] = React.useState(property.check_out_time);

  const patch = async (change: Partial<Property>, message: string) => {
    try {
      await updateRow("properties", property.id, change);
      toast.success(message);
    } catch (e) {
      toast.error(errorText(e, lang));
      setCheckIn(property.check_in_time);
      setCheckOut(property.check_out_time);
    }
  };

  const commitTime = (key: "check_in_time" | "check_out_time", value: string) => {
    if (value === property[key]) return;
    if (!TIME.test(value)) {
      toast.error(t("Enter a time like 15:00.", "Masukkan masa seperti 15:00."));
      if (key === "check_in_time") setCheckIn(property.check_in_time);
      else setCheckOut(property.check_out_time);
      return;
    }
    void patch({ [key]: value }, t(`${property.name}: time updated`, `${property.name}: masa dikemas kini`));
  };

  return (
    <li className="grid items-center gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_170px_auto_auto]">
      <div className="flex min-w-0 items-center gap-3">
        {property.photos[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={property.photos[0]} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
        ) : (
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-royal-50 text-royal">
            <Building2 className="size-5" />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{property.name}</p>
          <p className="truncate text-[13px] text-muted">{[property.city, property.state].filter(Boolean).join(", ")}</p>
        </div>
      </div>
      <Select<PropertyStatus>
        value={property.status}
        onValueChange={(status) => void patch({ status }, t(`${property.name} is now ${PROPERTY_STATUS[status].en.toLowerCase()}`, `${property.name} kini ${PROPERTY_STATUS[status].ms.toLowerCase()}`))}
        options={(Object.keys(PROPERTY_STATUS) as PropertyStatus[]).map((s) => ({ value: s, label: t(PROPERTY_STATUS[s]) }))}
        aria-label={t(`Status of ${property.name}`, `Status ${property.name}`)}
      />
      <div className="flex items-center gap-2 text-[13px] text-muted">
        <label className="flex items-center gap-1.5">
          <span>{t("In", "Masuk")}</span>
          <Input type="time" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} onBlur={(e) => commitTime("check_in_time", e.target.value)} className="h-9 w-[108px]" aria-label={t(`Check-in time for ${property.name}`, `Masa daftar masuk ${property.name}`)} />
        </label>
        <label className="flex items-center gap-1.5">
          <span>{t("Out", "Keluar")}</span>
          <Input type="time" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} onBlur={(e) => commitTime("check_out_time", e.target.value)} className="h-9 w-[108px]" aria-label={t(`Check-out time for ${property.name}`, `Masa daftar keluar ${property.name}`)} />
        </label>
      </div>
      <Button asChild variant="ghost" size="sm">
        <Link href={`/properties/${property.id}`}>
          {t("Details", "Butiran")}
          <ArrowRight className="size-4" />
        </Link>
      </Button>
    </li>
  );
}

export function PropertySettingsTab() {
  const t = useT();
  const properties = useApp((s) => s.properties);
  const plan = useApp((s) => s.business?.plan ?? "free");
  return (
    <Section
      title={t("Property settings", "Tetapan hartanah")}
      description={t(
        `Availability and check-in / check-out times. ${properties.length} of ${PLANS[plan].maxProperties} properties used on the ${PLANS[plan].name} plan.`,
        `Ketersediaan dan masa daftar masuk / keluar. ${properties.length} daripada ${PLANS[plan].maxProperties} hartanah digunakan pada pelan ${PLANS[plan].name}.`,
      )}
      action={
        <Button asChild variant="secondary" size="sm">
          <Link href="/properties">{t("Manage properties", "Urus hartanah")}</Link>
        </Button>
      }
    >
      {properties.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={t("No properties yet", "Belum ada hartanah")}
          description={t("Add your first homestay to set its rates and times.", "Tambah homestay pertama anda untuk menetapkan kadar dan masa.")}
          action={
            <Button asChild>
              <Link href="/properties">{t("Add a property", "Tambah hartanah")}</Link>
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-line-soft">
          {properties.map((p) => (
            <Row key={p.id} property={p} />
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs leading-relaxed text-muted">
        {t(
          "Inactive properties are hidden from new bookings and left out of occupancy. Rates, photos and facilities are edited on each property's page.",
          "Hartanah tidak aktif disembunyikan daripada tempahan baharu dan tidak dikira dalam penghunian. Kadar, gambar dan kemudahan disunting pada halaman setiap hartanah.",
        )}
      </p>
    </Section>
  );
}
