"use client";

import { toast } from "sonner";
import { errorText } from "@/lib/data/adapter";
import type { Lang, Property } from "@/lib/types";
import { deleteProperty } from "@/store/actions";
import { updateRow } from "@/store/app";
import type { TFn } from "@/store/hooks";
import { ui } from "@/store/ui";

/**
 * Ask before deleting a property. If it still has bookings the delete is
 * refused (history and reports must stay intact) and the reason is shown,
 * with a one-tap way to retire the property instead.
 */
export function confirmDeleteProperty(property: Property, t: TFn, lang: Lang, onDeleted?: () => void) {
  ui.confirm({
    title: t(`Delete ${property.name}?`, `Padam ${property.name}?`),
    description: t(
      "The property and its housekeeping tasks, maintenance records and blocked dates will be removed permanently. This cannot be undone.",
      "Hartanah ini serta tugasan pembersihan, rekod penyelenggaraan dan tarikh sekatan akan dipadam selama-lamanya. Tindakan ini tidak boleh dibatalkan.",
    ),
    confirmLabel: t("Delete property", "Padam hartanah"),
    tone: "danger",
    onConfirm: async () => {
      try {
        await deleteProperty(property.id);
        toast.success(t("Property deleted", "Hartanah dipadam"), { description: property.name });
        onDeleted?.();
      } catch (err) {
        const canRetire = property.status !== "inactive";
        toast.error(t("This property can't be deleted", "Hartanah ini tidak boleh dipadam"), {
          description: errorText(err, lang),
          duration: 9000,
          action: canRetire
            ? {
                label: t("Set Inactive", "Tetapkan Tidak aktif"),
                onClick: () => {
                  updateRow("properties", property.id, { status: "inactive" }).then(
                    () => toast.success(t("Property set to Inactive", "Hartanah ditetapkan Tidak aktif"), { description: property.name }),
                    (e) => toast.error(errorText(e, lang)),
                  );
                },
              }
            : undefined,
        });
      }
    },
  });
}
