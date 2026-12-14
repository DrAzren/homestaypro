"use client";

import { ImagePlus, Loader2, X } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { errorText } from "@/lib/data/adapter";
import { cn } from "@/lib/utils";
import { getAdapter } from "@/store/app";
import { useLang, useT } from "@/store/hooks";

/** Thumbnail grid with add / remove. Uploads go through the active data adapter. */
export function PhotoUploader({
  value,
  onChange,
  folder,
  max = 8,
  disabled,
  className,
}: {
  value: string[];
  onChange: (photos: string[]) => void;
  /** Storage folder, e.g. "properties" */
  folder: string;
  max?: number;
  disabled?: boolean;
  className?: string;
}) {
  const t = useT();
  const lang = useLang();
  const input = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const urls: string[] = [];
      for (const file of Array.from(files).slice(0, max - value.length)) {
        urls.push(await getAdapter().uploadImage(file, folder));
      }
      onChange([...value, ...urls]);
    } catch (err) {
      toast.error(errorText(err, lang));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className={cn("grid grid-cols-3 gap-2 sm:grid-cols-4", className)}>
      {value.map((src, i) => (
        <div key={`${i}-${src.slice(-24)}`} className="group relative aspect-[4/3] overflow-hidden rounded-[12px] border border-line bg-canvas">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" className="size-full object-cover" />
          {i === 0 && value.length > 1 && (
            <span className="absolute bottom-1 left-1 rounded-md bg-navy/75 px-1.5 py-0.5 text-[10px] font-medium text-white">
              {t("Cover", "Muka depan")}
            </span>
          )}
          {!disabled && (
            <button
              type="button"
              aria-label={t("Remove photo", "Buang gambar")}
              onClick={() => onChange(value.filter((_, j) => j !== i))}
              className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-navy/70 text-white opacity-100 transition-opacity hover:bg-danger sm:opacity-0 sm:group-hover:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      ))}
      {!disabled && value.length < max && (
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-[12px] border border-dashed border-[#c9d1e0] bg-canvas text-xs font-medium text-muted transition-colors hover:border-royal hover:bg-royal-50 hover:text-royal"
        >
          {busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
          {busy ? t("Uploading…", "Memuat naik…") : t("Add photo", "Tambah gambar")}
        </button>
      )}
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => add(e.target.files)} />
    </div>
  );
}
