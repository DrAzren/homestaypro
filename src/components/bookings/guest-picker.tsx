"use client";

import { Check, ChevronDown, Search, UserPlus } from "lucide-react";
import * as React from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay";
import type { Guest } from "@/lib/types";
import { cn, sortBy } from "@/lib/utils";
import { useT } from "@/store/hooks";

const LIMIT = 40;

/** Searchable guest chooser for the booking form: type a name or phone number, or start a new guest. */
export function GuestPicker({
  guests,
  value,
  newValue,
  onChange,
  invalid,
  id,
}: {
  guests: Guest[];
  /** A guest id, `newValue`, or "" when nothing is chosen */
  value: string;
  /** Sentinel value meaning "create a new guest" */
  newValue: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  id?: string;
}) {
  const t = useT();
  const listId = React.useId();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const sorted = React.useMemo(() => sortBy(guests, (g) => g.full_name.toLowerCase()), [guests]);
  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const matches = React.useMemo(
    () => (q ? sorted.filter((g) => g.full_name.toLowerCase().includes(q) || (digits.length >= 3 && g.phone.replace(/\D/g, "").includes(digits))) : sorted),
    [sorted, q, digits],
  );
  const shown = matches.slice(0, LIMIT);
  const selected = guests.find((g) => g.id === value);
  const choose = (v: string) => {
    onChange(v);
    setOpen(false);
    setQuery("");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-haspopup="listbox"
          aria-invalid={invalid || undefined}
          className={cn(
            "flex h-10 w-full items-center justify-between gap-2 rounded-[12px] border border-line bg-surface px-3 text-left text-sm text-ink transition-[border-color,box-shadow] duration-200 hover:border-[#cfd7e6] focus:border-royal focus:outline-none focus:ring-4 focus:ring-royal/12 aria-[invalid=true]:border-danger",
          )}
        >
          {value === newValue ? (
            <span className="inline-flex items-center gap-2 truncate font-medium text-royal">
              <UserPlus className="size-4 shrink-0" /> {t("New guest…", "Tetamu baharu…")}
            </span>
          ) : selected ? (
            <span className="truncate">{selected.full_name}</span>
          ) : (
            <span className="truncate text-faint">{t("Choose a guest", "Pilih tetamu")}</span>
          )}
          <ChevronDown className="size-4 shrink-0 text-muted" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-64 p-0">
        <div className="flex items-center gap-2 border-b border-line-soft px-3">
          <Search className="size-4 shrink-0 text-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (shown.length === 1) choose(shown[0].id);
              }
            }}
            placeholder={t("Search name or phone…", "Cari nama atau telefon…")}
            aria-label={t("Search guests", "Cari tetamu")}
            className="h-10 w-full bg-transparent text-sm text-ink outline-none placeholder:text-faint"
          />
        </div>
        <div id={listId} role="listbox" aria-label={t("Guests", "Tetamu")} className="scroll-thin max-h-64 overflow-y-auto p-1.5">
          <button
            type="button"
            role="option"
            aria-selected={value === newValue}
            onClick={() => choose(newValue)}
            className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-sm font-medium text-royal transition-colors hover:bg-royal-50 focus:bg-royal-50 focus:outline-none"
          >
            <UserPlus className="size-4" /> {t("New guest…", "Tetamu baharu…")}
          </button>
          {shown.map((g) => (
            <button
              key={g.id}
              type="button"
              role="option"
              aria-selected={g.id === value}
              onClick={() => choose(g.id)}
              className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-sm text-ink transition-colors hover:bg-navy/5 focus:bg-navy/5 focus:outline-none"
            >
              <span className="min-w-0 flex-1 truncate">{g.full_name}</span>
              {g.id === value && <Check className="size-4 shrink-0 text-royal" />}
            </button>
          ))}
          {matches.length === 0 && (
            <p className="px-2.5 py-3 text-[13px] text-muted">{t("No guest matches. Choose “New guest…” to add one.", "Tiada tetamu sepadan. Pilih “Tetamu baharu…” untuk menambah.")}</p>
          )}
          {matches.length > LIMIT && (
            <p className="px-2.5 py-2 text-[12px] text-faint">
              {t(`Showing ${LIMIT} of ${matches.length} — type to narrow down.`, `Memaparkan ${LIMIT} daripada ${matches.length} — taip untuk menapis.`)}
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
