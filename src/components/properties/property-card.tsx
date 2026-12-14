"use client";

import { Bath, BedDouble, Building2, CalendarPlus, Eye, MapPin, MoreHorizontal, Pencil, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { ProgressBar } from "@/components/motion";
import { Badge } from "@/components/ui/display";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/overlay";
import type { PropertyPerformance } from "@/lib/calc/finance";
import { money, percent } from "@/lib/format";
import type { Property } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useT } from "@/store/hooks";
import { ui } from "@/store/ui";
import { fromPrice, type LiveStatus } from "./live-status";

/** Cover photo with a graceful placeholder when a property has no photos (or one fails to load). */
export function PropertyCover({ property, className, sizes }: { property: Pick<Property, "photos" | "name">; className?: string; sizes?: string }) {
  const [failed, setFailed] = React.useState(false);
  const src = property.photos[0];
  if (!src || failed) {
    return (
      <div className={cn("flex items-center justify-center bg-[linear-gradient(135deg,#e8efff_0%,#f4f7fc_55%,#dcebff_100%)] text-royal/50", className)}>
        <Building2 className="size-10" strokeWidth={1.5} />
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={property.name} loading="lazy" sizes={sizes} onError={() => setFailed(true)} className={cn("object-cover", className)} />;
}

export function PropertyCard({
  property,
  live,
  perf,
  color,
  showMoney,
  canManage,
  canBook,
  onEdit,
  onDelete,
}: {
  property: Property;
  live: LiveStatus;
  /** This month's figures for the property */
  perf: PropertyPerformance | undefined;
  color: string;
  showMoney: boolean;
  canManage: boolean;
  canBook: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const router = useRouter();
  const href = `/properties/${property.id}`;
  const dim = property.status === "inactive";

  return (
    <article className="card card-hover group relative flex h-full flex-col overflow-hidden">
      <Link href={href} className="relative block aspect-[16/10] overflow-hidden bg-canvas" aria-label={property.name}>
        <PropertyCover
          property={property}
          className={cn("size-full transition-transform duration-[450ms] ease-[var(--ease-smooth)] group-hover:scale-[1.04]", dim && "grayscale-[0.6] opacity-80")}
        />
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-navy/55 to-transparent" />
        <span className="absolute left-3 top-3">
          <Badge tone={live.tone} dot className="bg-white/95 shadow-[0_2px_8px_rgb(23_43_77/0.18)] backdrop-blur">
            {t(live)}
          </Badge>
        </span>
        {live.detail && <span className="absolute bottom-3 left-3.5 text-xs font-medium text-white drop-shadow">{t(live.detail)}</span>}
        <span className="tabular absolute bottom-3 right-3.5 text-xs font-medium text-white drop-shadow">
          {t("from", "dari")} {money(fromPrice(property), { decimals: false })} / {t("night", "malam")}
        </span>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-[16px] font-semibold tracking-tight text-ink">
              <Link href={href} className="transition-colors hover:text-royal">
                {property.name}
              </Link>
            </h3>
            <p className="mt-0.5 flex items-center gap-1 truncate text-[13px] text-muted">
              <MapPin className="size-3.5 shrink-0" />
              {[property.city, property.state].filter(Boolean).join(", ")}
            </p>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t(`Actions for ${property.name}`, `Tindakan untuk ${property.name}`)}
              className="-mr-2 -mt-1 flex size-9 shrink-0 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-navy/5 hover:text-ink data-[state=open]:bg-navy/5"
            >
              <MoreHorizontal className="size-[18px]" />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => router.push(href)}>
                <Eye /> {t("View details", "Lihat butiran")}
              </DropdownMenuItem>
              {canBook && property.status === "active" && (
                <DropdownMenuItem onSelect={() => ui.newBooking({ property_id: property.id })}>
                  <CalendarPlus /> {t("New booking", "Tempahan baharu")}
                </DropdownMenuItem>
              )}
              {canManage && (
                <>
                  <DropdownMenuItem onSelect={onEdit}>
                    <Pencil /> {t("Edit", "Kemas kini")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem tone="danger" onSelect={onDelete}>
                    <Trash2 /> {t("Delete", "Padam")}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-2">
          <li className="flex items-center gap-1.5">
            <Users className="size-3.5 text-muted" /> {property.max_guests} {t("guests", "tetamu")}
          </li>
          <li className="flex items-center gap-1.5">
            <BedDouble className="size-3.5 text-muted" /> {property.bedrooms} {t("bedrooms", "bilik")}
          </li>
          <li className="flex items-center gap-1.5">
            <Bath className="size-3.5 text-muted" /> {property.bathrooms} {t("baths", "bilik air")}
          </li>
        </ul>

        <div className="mt-auto pt-4">
          <div className="grid grid-cols-2 gap-4 border-t border-line-soft pt-4">
          <div>
            <p className="text-xs text-muted">{t("Revenue this month", "Hasil bulan ini")}</p>
            <p className="tabular mt-0.5 text-[17px] font-semibold tracking-tight text-ink">{showMoney ? money(perf?.revenue ?? 0, { decimals: false }) : "—"}</p>
            <p className="tabular text-xs text-muted">
              {perf?.bookings ?? 0} {t("bookings", "tempahan")}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">{t("Occupancy this month", "Penghunian bulan ini")}</p>
            <p className="tabular mt-0.5 text-[17px] font-semibold tracking-tight text-ink">{percent(perf?.occupancy ?? 0, 0)}</p>
            <ProgressBar value={perf?.occupancy ?? 0} color={color} className="mt-1.5 h-1.5" label={t("Occupancy this month", "Penghunian bulan ini")} />
          </div>
          </div>
        </div>
      </div>
    </article>
  );
}
