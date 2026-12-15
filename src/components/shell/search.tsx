"use client";

import { Command } from "cmdk";
import { BedDouble, Building2, Search, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import * as React from "react";
import { useResetOn } from "@/components/ui/use-last";
import { BOOKING_STATUS } from "@/lib/constants";
import { fmtDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { byId } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useRole, useT } from "@/store/hooks";
import { ui, useUi } from "@/store/ui";
import { NAV } from "./nav";

const itemClass =
  "flex cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm text-ink outline-none data-[selected=true]:bg-royal-50 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted";
const groupClass =
  "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-faint";

/** Global search (⌘K / Ctrl+K): pages, properties, guests and bookings. */
export function SearchPalette() {
  const open = useUi((s) => s.searchOpen);
  const setOpen = (searchOpen: boolean) => useUi.setState({ searchOpen });
  const t = useT();
  const role = useRole();
  const router = useRouter();
  const properties = useApp((s) => s.properties);
  const guests = useApp((s) => s.guests);
  const bookings = useApp((s) => s.bookings);
  const [query, setQuery] = React.useState("");

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        useUi.setState((s) => ({ searchOpen: !s.searchOpen }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useResetOn(open, (open) => {
    if (!open) setQuery("");
  });

  const go = (fn: () => void) => {
    setOpen(false);
    fn();
  };
  const guestMap = React.useMemo(() => byId(guests), [guests]);
  const propMap = React.useMemo(() => byId(properties), [properties]);
  const q = query.trim().toLowerCase();
  const canBookings = can(role, "bookings.view");
  const canGuests = can(role, "guests.view");
  const canProps = can(role, "properties.view");

  // Filter here (not in cmdk) so large accounts stay fast and only the best matches render.
  const matchedBookings = !canBookings || q.length < 2
    ? []
    : bookings
        .filter((b) => {
          const g = guestMap.get(b.guest_id)?.full_name.toLowerCase() ?? "";
          return b.reference.toLowerCase().includes(q) || g.includes(q);
        })
        .sort((a, b) => (a.check_in < b.check_in ? 1 : -1))
        .slice(0, 6);
  const matchedGuests = !canGuests || q.length < 2 ? [] : guests.filter((g) => g.full_name.toLowerCase().includes(q) || g.phone.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "~")).slice(0, 5);
  const matchedProps = !canProps ? [] : properties.filter((p) => !q || p.name.toLowerCase().includes(q) || p.city.toLowerCase().includes(q)).slice(0, 5);
  const pages = NAV.filter((n) => (!n.permission || can(role, n.permission)) && (!q || n.en.toLowerCase().includes(q) || n.ms.toLowerCase().includes(q)));
  const empty = !matchedBookings.length && !matchedGuests.length && !matchedProps.length && !pages.length;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[80] bg-navy-950/40 backdrop-blur-[3px] duration-200 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content className="fixed left-1/2 top-[12vh] z-[80] w-[calc(100vw-1.5rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-[20px] border border-line bg-surface shadow-[var(--shadow-pop)] outline-none duration-200 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=open]:slide-in-from-top-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95">
          <DialogPrimitive.Title className="sr-only">{t("Search", "Cari")}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            {t("Search bookings, guests, properties and pages", "Cari tempahan, tetamu, hartanah dan halaman")}
          </DialogPrimitive.Description>
          <Command shouldFilter={false} label={t("Search", "Cari")}>
            <div className="flex items-center gap-3 border-b border-line-soft px-4">
              <Search className="size-[18px] shrink-0 text-muted" />
              <Command.Input
                value={query}
                onValueChange={setQuery}
                placeholder={t("Search bookings, guests, properties…", "Cari tempahan, tetamu, hartanah…")}
                className="h-14 w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-faint"
              />
              <kbd className="hidden rounded-md border border-line bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-muted sm:block">Esc</kbd>
            </div>
            <Command.List className="scroll-thin max-h-[min(60vh,420px)] overflow-y-auto p-1.5">
              {empty && (
                <div className="px-4 py-10 text-center text-sm text-muted">
                  {t(`No results for "${query}"`, `Tiada hasil untuk "${query}"`)}
                </div>
              )}
              {matchedBookings.length > 0 && (
                <Command.Group heading={t("Bookings", "Tempahan")} className={groupClass}>
                  {matchedBookings.map((b) => (
                    <Command.Item key={b.id} value={`b-${b.id}`} onSelect={() => go(() => ui.openBooking(b.id))} className={itemClass}>
                      <BedDouble />
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-medium">{guestMap.get(b.guest_id)?.full_name ?? "—"}</span>
                        <span className="text-muted"> · {propMap.get(b.property_id)?.name}</span>
                      </span>
                      <span className="tabular shrink-0 text-xs text-muted">
                        {fmtDate(b.check_in)} · {t(BOOKING_STATUS[b.status])}
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {matchedGuests.length > 0 && (
                <Command.Group heading={t("Guests", "Tetamu")} className={groupClass}>
                  {matchedGuests.map((g) => (
                    <Command.Item key={g.id} value={`g-${g.id}`} onSelect={() => go(() => router.push(`/guests?guest=${g.id}`))} className={itemClass}>
                      <User />
                      <span className="flex-1 truncate font-medium">{g.full_name}</span>
                      <span className="text-xs text-muted">{g.country}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {matchedProps.length > 0 && (
                <Command.Group heading={t("Properties", "Hartanah")} className={groupClass}>
                  {matchedProps.map((p) => (
                    <Command.Item key={p.id} value={`p-${p.id}`} onSelect={() => go(() => router.push(`/properties/${p.id}`))} className={itemClass}>
                      <Building2 />
                      <span className="flex-1 truncate font-medium">{p.name}</span>
                      <span className="text-xs text-muted">
                        {p.city}, {p.state}
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {pages.length > 0 && (
                <Command.Group heading={t("Go to", "Pergi ke")} className={groupClass}>
                  {pages.map((n) => (
                    <Command.Item key={n.href} value={`n-${n.href}`} onSelect={() => go(() => router.push(n.href))} className={itemClass}>
                      <n.icon />
                      <span className="font-medium">{t(n)}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
