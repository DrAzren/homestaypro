"use client";

import { ShieldAlert, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/display";
import { Tooltip } from "@/components/ui/overlay";
import { BOOKING_SOURCE, BOOKING_STATUS, PAYMENT_STATUS, seriesColor } from "@/lib/constants";
import type { BookingSource, BookingStatus, Payment, PaymentStatus } from "@/lib/types";
import { useT } from "@/store/hooks";

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const t = useT();
  return (
    <Badge tone={BOOKING_STATUS[status].tone} dot>
      {t(BOOKING_STATUS[status])}
    </Badge>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const t = useT();
  return <Badge tone={PAYMENT_STATUS[status].tone}>{t(PAYMENT_STATUS[status])}</Badge>;
}

export function SourceTag({ source }: { source: BookingSource }) {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] text-ink-2">
      <span className="size-2 rounded-full" style={{ background: seriesColor(BOOKING_SOURCE[source].series) }} />
      {t(BOOKING_SOURCE[source])}
    </span>
  );
}

/** Shows whether a recorded payment has been confirmed by an authorised user. */
export function VerifiedBadge({ payment }: { payment: Pick<Payment, "verified" | "verified_by"> }) {
  const t = useT();
  if (payment.verified) {
    return (
      <Tooltip content={t(`Verified by ${payment.verified_by ?? "—"}`, `Disahkan oleh ${payment.verified_by ?? "—"}`)}>
        <span className="inline-flex cursor-default items-center gap-1 text-xs font-medium text-success-ink">
          <ShieldCheck className="size-3.5" /> {t("Verified", "Disahkan")}
        </span>
      </Tooltip>
    );
  }
  return (
    <Tooltip
      content={t(
        "Recorded, but not yet confirmed by an authorised user.",
        "Direkod, tetapi belum disahkan oleh pengguna yang diberi kuasa.",
      )}
    >
      <span className="inline-flex cursor-default items-center gap-1 text-xs font-medium text-warning-ink">
        <ShieldAlert className="size-3.5" /> {t("Unverified", "Belum disahkan")}
      </span>
    </Tooltip>
  );
}
