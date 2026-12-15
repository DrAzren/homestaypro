"use client";

import { Download, Eye, EyeOff, Lock, MoreHorizontal, Pencil, Percent, Plus, Repeat, Search, ShieldCheck, Trash2, UserPlus, Users, Wallet, X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { GuestFormDialog } from "@/components/guests/guest-form";
import { GuestSheet } from "@/components/guests/guest-sheet";
import { guestStats, phoneDigits, type GuestStats } from "@/components/guests/guest-stats";
import { KpiCard } from "@/components/kpi-card";
import { FadeIn, Stagger } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Avatar, Badge, Card, DemoTag, EmptyState, PageHeader, Segmented, Skeleton, Table, Td, Th, Tr } from "@/components/ui/display";
import { Input, Select } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip } from "@/components/ui/overlay";
import { errorText } from "@/lib/data/adapter";
import { today } from "@/lib/dates";
import { exportCsv } from "@/lib/export";
import { fmtDate, maskEmail, maskPhone, money, percent } from "@/lib/format";
import type { Guest } from "@/lib/types";
import { deleteGuest } from "@/store/actions";
import { useApp } from "@/store/app";
import { useCan, useLang, useT } from "@/store/hooks";
import { ui } from "@/store/ui";

type Segment = "all" | "repeat" | "new" | "owing";
type SortKey = "name" | "spent" | "stays" | "recent" | "added";
const PAGE = 40;
const NONE: ReadonlySet<string> = new Set();

export function GuestsScreen() {
  return (
    <React.Suspense fallback={<GuestsSkeleton />}>
      <GuestsInner />
    </React.Suspense>
  );
}

function GuestsSkeleton() {
  return (
    <div aria-busy="true">
      <Skeleton className="mb-2 h-8 w-40" />
      <Skeleton className="mb-6 h-4 w-72" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-32 rounded-[18px]" />
        ))}
      </div>
      <Skeleton className="mt-4 h-96 rounded-[18px]" />
    </div>
  );
}

function GuestsInner() {
  const t = useT();
  const lang = useLang();
  const guests = useApp((s) => s.guests);
  const bookings = useApp((s) => s.bookings);
  const payments = useApp((s) => s.payments);
  const isDemo = useApp((s) => s.mode === "demo");
  const canManage = useCan("guests.manage");
  const canContact = useCan("guests.contact");
  const canPayments = useCan("payments.view");
  const pathname = usePathname();
  const params = useSearchParams();
  const openId = params.get("guest");

  const [query, setQuery] = React.useState("");
  const [segment, setSegment] = React.useState<Segment>("all");
  const [country, setCountry] = React.useState("all");
  const [sort, setSort] = React.useState<SortKey>("recent");
  const [page, setPage] = React.useState({ key: "", limit: PAGE });
  const [revealedIds, setRevealed] = React.useState<Set<string>>(() => new Set());
  // A role without the permission (e.g. a demo role preview) never gets revealed details.
  const revealed = canContact ? revealedIds : NONE;
  const [form, setForm] = React.useState<{ guest: Guest | null } | null>(null);

  const now = today();
  const all = React.useMemo(() => guestStats(guests, bookings, payments, now), [guests, bookings, payments, now]);
  const statMap = React.useMemo(() => new Map(all.map((s) => [s.guest.id, s])), [all]);
  const active = openId ? (statMap.get(openId) ?? null) : null;

  const setOpen = React.useCallback(
    (id: string | null) => {
      const next = new URLSearchParams(window.location.search);
      if (id) next.set("guest", id);
      else next.delete("guest");
      const qs = next.toString();
      window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname],
  );

  const toggleReveal = (id: string) => {
    if (!canContact) return;
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const summary = React.useMemo(() => {
    const stayed = all.filter((s) => s.stays > 0);
    const repeat = all.filter((s) => s.repeat).length;
    const spent = stayed.reduce((sum, s) => sum + s.spent, 0);
    return {
      total: all.length,
      repeat,
      rate: stayed.length ? (repeat / stayed.length) * 100 : 0,
      avg: stayed.length ? spent / stayed.length : 0,
      stayed: stayed.length,
    };
  }, [all]);

  const countries = React.useMemo(() => [...new Set(all.map((s) => s.guest.country).filter(Boolean))].sort(), [all]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    let rows = all.filter((s) => {
      if (segment === "repeat" && !s.repeat) return false;
      if (segment === "new" && s.stays > 1) return false;
      if (segment === "owing" && !(s.outstanding > 0)) return false;
      if (country !== "all" && s.guest.country !== country) return false;
      if (!q) return true;
      if (s.guest.full_name.toLowerCase().includes(q)) return true;
      // Contact details are only searchable by roles allowed to see them.
      if (!canContact) return false;
      if (s.guest.email.toLowerCase().includes(q)) return true;
      return qDigits.length >= 3 && phoneDigits(s.guest.phone).includes(qDigits);
    });
    rows = [...rows].sort((a, b) => {
      switch (sort) {
        case "name":
          return a.guest.full_name.localeCompare(b.guest.full_name);
        case "spent":
          return b.spent - a.spent;
        case "stays":
          return b.stays - a.stays || b.spent - a.spent;
        case "added":
          return a.guest.created_at < b.guest.created_at ? 1 : -1;
        default:
          return (b.lastVisit ?? "") < (a.lastVisit ?? "") ? -1 : (b.lastVisit ?? "") > (a.lastVisit ?? "") ? 1 : a.guest.full_name.localeCompare(b.guest.full_name);
      }
    });
    return rows;
  }, [all, query, segment, country, sort, canContact]);

  // Paging restarts whenever the filters change.
  const pageKey = `${query}|${segment}|${country}|${sort}`;
  const limit = page.key === pageKey ? page.limit : PAGE;
  const visible = filtered.slice(0, limit);
  const filtering = !!query.trim() || segment !== "all" || country !== "all";
  const clearFilters = () => {
    setQuery("");
    setSegment("all");
    setCountry("all");
  };

  const remove = async (g: Guest) => {
    const count = statMap.get(g.id)?.bookings.length ?? 0;
    if (count > 0) {
      // The rule lives in the action; surface its explanation instead of asking first.
      try {
        await deleteGuest(g.id);
      } catch (err) {
        toast.error(t("This guest can't be deleted", "Tetamu ini tidak boleh dipadam"), { description: errorText(err, lang) });
      }
      return;
    }
    ui.confirm({
      title: t(`Delete ${g.full_name}?`, `Padam ${g.full_name}?`),
      description: t(
        "The guest's contact details, preferences and notes will be permanently removed.",
        "Maklumat hubungan, keutamaan dan nota tetamu ini akan dipadam secara kekal.",
      ),
      confirmLabel: t("Delete guest", "Padam tetamu"),
      onConfirm: async () => {
        await deleteGuest(g.id);
        if (openId === g.id) setOpen(null);
        toast.success(t("Guest deleted", "Tetamu dipadam"), { description: g.full_name });
      },
    });
  };

  const exportGuests = () =>
    ui.confirm({
      tone: "default",
      title: t(`Export ${filtered.length} guest${filtered.length === 1 ? "" : "s"} to CSV?`, `Eksport ${filtered.length} tetamu ke CSV?`),
      description: t(
        "The file contains full phone numbers and e-mail addresses. Store it securely and share it only with people who need it.",
        "Fail ini mengandungi nombor telefon dan alamat e-mel penuh. Simpan dengan selamat dan kongsi hanya dengan mereka yang memerlukannya.",
      ),
      confirmLabel: t("Export CSV", "Eksport CSV"),
      onConfirm: () => {
        exportCsv<GuestStats>(
          t("Guests", "Tetamu"),
          [
            { header: t("Full name", "Nama penuh"), value: (s) => s.guest.full_name },
            { header: t("Phone", "Telefon"), value: (s) => s.guest.phone },
            { header: t("E-mail", "E-mel"), value: (s) => s.guest.email },
            { header: t("Country", "Negara"), value: (s) => s.guest.country },
            { header: t("Bookings", "Tempahan"), value: (s) => s.stays },
            { header: t("Nights", "Malam"), value: (s) => s.nights },
            { header: t("Total spending (RM)", "Jumlah perbelanjaan (RM)"), value: (s) => s.spent.toFixed(2) },
            { header: t("Outstanding (RM)", "Tertunggak (RM)"), value: (s) => s.outstanding.toFixed(2) },
            { header: t("Last visit", "Lawatan terakhir"), value: (s) => (s.lastVisit ? fmtDate(s.lastVisit) : "") },
            { header: t("Repeat guest", "Tetamu berulang"), value: (s) => (s.repeat ? t("Yes", "Ya") : t("No", "Tidak")) },
            { header: t("Special preferences", "Keutamaan khas"), value: (s) => s.guest.preferences },
          ],
          filtered,
        );
        toast.success(t("Guest list exported", "Senarai tetamu dieksport"), {
          description: t(`${filtered.length} rows · contains personal data`, `${filtered.length} baris · mengandungi data peribadi`),
        });
      },
    });

  const contact = (s: GuestStats) => {
    const show = canContact && revealed.has(s.guest.id);
    return {
      show,
      phone: s.guest.phone ? (show ? s.guest.phone : maskPhone(s.guest.phone)) : "—",
      email: s.guest.email ? (show ? s.guest.email : maskEmail(s.guest.email)) : "",
    };
  };

  const revealButton = (s: GuestStats) => {
    if (!canContact) {
      return (
        <Tooltip content={t("Your role can't view full contact details.", "Peranan anda tidak boleh melihat maklumat hubungan penuh.")}>
          <span className="flex size-8 items-center justify-center text-faint">
            <Lock className="size-3.5" />
          </span>
        </Tooltip>
      );
    }
    const on = revealed.has(s.guest.id);
    const label = on ? t("Hide contact details", "Sembunyi maklumat hubungan") : t("Show contact details", "Papar maklumat hubungan");
    return (
      <Tooltip content={label}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          aria-pressed={on}
          onClick={(e) => {
            e.stopPropagation();
            toggleReveal(s.guest.id);
          }}
        >
          {on ? <EyeOff /> : <Eye />}
        </Button>
      </Tooltip>
    );
  };

  const rowMenu = (s: GuestStats) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={t(`Actions for ${s.guest.full_name}`, `Tindakan untuk ${s.guest.full_name}`)} onClick={(e) => e.stopPropagation()}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onSelect={() => setOpen(s.guest.id)}>
          <Users /> {t("View profile", "Lihat profil")}
        </DropdownMenuItem>
        {canManage && (
          <DropdownMenuItem onSelect={() => setForm({ guest: s.guest })}>
            <Pencil /> {t("Edit", "Sunting")}
          </DropdownMenuItem>
        )}
        {canManage && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem tone="danger" onSelect={() => void remove(s.guest)}>
              <Trash2 /> {t("Delete", "Padam")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div>
      <FadeIn>
        <PageHeader
          title={
            <span className="flex flex-wrap items-center gap-3">
              {t("Guests", "Tetamu")}
              {isDemo && <DemoTag>{t("Demo data", "Data demo")}</DemoTag>}
            </span>
          }
          subtitle={t("Everyone who has stayed with you — history, preferences and repeat visits.", "Semua yang pernah menginap dengan anda — sejarah, keutamaan dan lawatan berulang.")}
          actions={
            <>
              {canContact && all.length > 0 && (
                <Button variant="secondary" onClick={exportGuests} disabled={filtered.length === 0}>
                  <Download /> {t("Export CSV", "Eksport CSV")}
                </Button>
              )}
              {canManage && (
                <Button onClick={() => setForm({ guest: null })}>
                  <UserPlus /> {t("Add guest", "Tambah tetamu")}
                </Button>
              )}
            </>
          }
        />
      </FadeIn>

      <Stagger className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard label={t("Total guests", "Jumlah tetamu")} value={summary.total} format={(n) => String(Math.round(n))} icon={Users} caption={t(`${summary.stayed} with a stay`, `${summary.stayed} pernah menginap`)} />
        <KpiCard
          label={t("Repeat guests", "Tetamu berulang")}
          value={summary.repeat}
          format={(n) => String(Math.round(n))}
          icon={Repeat}
          tint="violet"
          caption={t("2 or more stays", "2 penginapan atau lebih")}
          info={t("Guests with two or more bookings that were not cancelled.", "Tetamu dengan dua atau lebih tempahan yang tidak dibatalkan.")}
        />
        <KpiCard
          label={t("Repeat rate", "Kadar berulang")}
          value={summary.rate}
          format={(n) => percent(n, 0)}
          icon={Percent}
          tint="success"
          caption={t("of guests who stayed", "daripada tetamu yang menginap")}
        />
        <KpiCard
          label={t("Average spend", "Purata perbelanjaan")}
          value={summary.avg}
          format={(n) => money(n, { decimals: false })}
          icon={Wallet}
          tint="warning"
          caption={t("per guest, received", "setiap tetamu, diterima")}
          info={t("Payments received minus refunds, divided by guests with at least one stay.", "Bayaran diterima tolak bayaran balik, dibahagi dengan tetamu yang mempunyai sekurang-kurangnya satu penginapan.")}
        />
      </Stagger>

      <FadeIn delay={0.12} className="mt-4">
        <Card>
          {/* Toolbar */}
          <div className="flex flex-col gap-3 border-b border-line-soft p-4 sm:p-5 xl:flex-row xl:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={canContact ? t("Search name, phone or e-mail…", "Cari nama, telefon atau e-mel…") : t("Search by name…", "Cari mengikut nama…")}
                aria-label={t("Search guests", "Cari tetamu")}
                className="pl-9 pr-9"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label={t("Clear search", "Kosongkan carian")}
                  className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-navy/5 hover:text-ink"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
            <Segmented<Segment>
              id="guest-segment"
              value={segment}
              onChange={setSegment}
              options={[
                { value: "all", label: t("All", "Semua") },
                { value: "repeat", label: t("Repeat", "Berulang") },
                { value: "new", label: t("First-time", "Kali pertama") },
                ...(canPayments ? [{ value: "owing" as Segment, label: t("Owing", "Berhutang") }] : []),
              ]}
            />
            <div className="grid grid-cols-2 gap-2 xl:flex">
              <Select
                value={country}
                onValueChange={setCountry}
                aria-label={t("Country", "Negara")}
                className="xl:w-44"
                options={[{ value: "all", label: t("All countries", "Semua negara") }, ...countries.map((c) => ({ value: c, label: c }))]}
              />
              <Select<SortKey>
                value={sort}
                onValueChange={setSort}
                aria-label={t("Sort by", "Susun mengikut")}
                className="xl:w-48"
                options={[
                  { value: "recent", label: t("Last visit", "Lawatan terakhir") },
                  { value: "spent", label: t("Highest spending", "Perbelanjaan tertinggi") },
                  { value: "stays", label: t("Most bookings", "Tempahan terbanyak") },
                  { value: "name", label: t("Name A–Z", "Nama A–Z") },
                  { value: "added", label: t("Recently added", "Baru ditambah") },
                ]}
              />
            </div>
          </div>

          {all.length === 0 ? (
            <EmptyState
              icon={Users}
              title={t("No guests yet", "Belum ada tetamu")}
              description={t("Guests are added when you create a booking, or you can add one now.", "Tetamu ditambah apabila anda mencipta tempahan, atau anda boleh menambah sekarang.")}
              action={
                canManage ? (
                  <Button onClick={() => setForm({ guest: null })}>
                    <Plus /> {t("Add guest", "Tambah tetamu")}
                  </Button>
                ) : undefined
              }
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              title={t("No guests match", "Tiada tetamu sepadan")}
              description={t("Try a different name, or clear the filters.", "Cuba nama lain, atau kosongkan penapis.")}
              action={
                <Button variant="secondary" onClick={clearFilters}>
                  {t("Clear filters", "Kosongkan penapis")}
                </Button>
              }
            />
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden xl:block">
                <Table>
                  <thead>
                    <tr>
                      <Th>{t("Guest", "Tetamu")}</Th>
                      <Th>{t("Contact", "Hubungan")}</Th>
                      <Th className="hidden 2xl:table-cell">{t("Country", "Negara")}</Th>
                      <Th className="text-right">{t("Bookings", "Tempahan")}</Th>
                      <Th className="text-right">{t("Total spending", "Jumlah perbelanjaan")}</Th>
                      <Th>{t("Last visit", "Lawatan terakhir")}</Th>
                      <Th className="w-16" aria-label={t("Actions", "Tindakan")} />
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((s) => {
                      const c = contact(s);
                      return (
                        <Tr key={s.guest.id} clickable onClick={() => setOpen(s.guest.id)} data-guest-row={s.guest.id}>
                          <Td>
                            <div className="flex items-center gap-3">
                              <Avatar name={s.guest.full_name} size={36} />
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpen(s.guest.id);
                                  }}
                                  className="block max-w-[260px] truncate text-left font-medium text-ink hover:text-royal"
                                >
                                  {s.guest.full_name}
                                </button>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                  {s.repeat && (
                                    <Badge tone="royal" className="px-2 py-0 text-[11px]">
                                      <Repeat className="size-3" /> {t("Repeat guest", "Tetamu berulang")}
                                    </Badge>
                                  )}
                                  {canPayments && s.outstanding > 0 && (
                                    <Badge tone="warning" className="px-2 py-0 text-[11px]">
                                      {t(`Owes ${money(s.outstanding, { decimals: false })}`, `Hutang ${money(s.outstanding, { decimals: false })}`)}
                                    </Badge>
                                  )}
                                  <span className="text-xs text-muted 2xl:hidden">{s.guest.country}</span>
                                </div>
                              </div>
                            </div>
                          </Td>
                          <Td>
                            <div className="flex items-center gap-1">
                              <div className="min-w-0">
                                <p className="tabular whitespace-nowrap text-[13px] text-ink">{c.phone}</p>
                                {c.email && <p className="max-w-[220px] truncate text-xs text-muted">{c.email}</p>}
                              </div>
                              {revealButton(s)}
                            </div>
                          </Td>
                          <Td className="hidden text-ink-2 2xl:table-cell">{s.guest.country || "—"}</Td>
                          <Td className="tabular text-right font-medium">{s.stays}</Td>
                          <Td className="tabular text-right font-medium">{money(s.spent, { decimals: false })}</Td>
                          <Td className="tabular whitespace-nowrap text-ink-2">
                            {s.lastVisit ? fmtDate(s.lastVisit) : s.nextStay ? <span className="text-royal-700">{t(`Arrives ${fmtDate(s.nextStay)}`, `Tiba ${fmtDate(s.nextStay)}`)}</span> : "—"}
                          </Td>
                          <Td className="text-right">
                            {rowMenu(s)}
                          </Td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </Table>
              </div>

              {/* Mobile cards */}
              <ul className="divide-y divide-line-soft xl:hidden">
                {visible.map((s) => {
                  const c = contact(s);
                  return (
                    <li key={s.guest.id} className="flex items-start gap-3 px-4 py-3.5" data-guest-row={s.guest.id}>
                      <button type="button" onClick={() => setOpen(s.guest.id)} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                        <Avatar name={s.guest.full_name} size={40} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium text-ink">{s.guest.full_name}</span>
                          <span className="tabular mt-0.5 block text-[13px] text-muted">{c.phone}</span>
                          {c.email && <span className="block truncate text-xs text-muted">{c.email}</span>}
                          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {s.repeat && (
                              <Badge tone="royal" className="px-2 py-0 text-[11px]">
                                <Repeat className="size-3" /> {t("Repeat guest", "Tetamu berulang")}
                              </Badge>
                            )}
                            <span className="tabular text-xs text-ink-2">
                              {s.stays} {t("bookings", "tempahan")} · {money(s.spent, { decimals: false })}
                            </span>
                            {s.lastVisit && <span className="tabular text-xs text-muted">· {fmtDate(s.lastVisit)}</span>}
                          </span>
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center">
                        {revealButton(s)}
                        {rowMenu(s)}
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="flex flex-col items-center justify-between gap-3 border-t border-line-soft px-5 py-3.5 text-[13px] text-muted sm:flex-row sm:px-6">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5 text-success" />
                  {canContact
                    ? t("Phone numbers and e-mails stay masked until you reveal them.", "Nombor telefon dan e-mel kekal disembunyikan sehingga anda memaparkannya.")
                    : t("Contact details are hidden for your role.", "Maklumat hubungan disembunyikan untuk peranan anda.")}
                </span>
                <span className="flex items-center gap-3">
                  <span className="tabular">
                    {t(`Showing ${visible.length} of ${filtered.length}`, `Memaparkan ${visible.length} daripada ${filtered.length}`)}
                    {filtering && ` · ${t(`${all.length} total`, `${all.length} semua`)}`}
                  </span>
                  {filtered.length > visible.length && (
                    <Button variant="soft" size="sm" onClick={() => setPage({ key: pageKey, limit: limit + PAGE })}>
                      {t("Show more", "Papar lagi")}
                    </Button>
                  )}
                </span>
              </div>
            </>
          )}
        </Card>
      </FadeIn>

      <GuestSheet
        stats={active}
        open={!!active}
        revealed={!!active && revealed.has(active.guest.id)}
        onToggleReveal={() => active && toggleReveal(active.guest.id)}
        onClose={() => setOpen(null)}
        onEdit={(g) => setForm({ guest: g })}
        onDelete={(g) => void remove(g)}
      />
      <GuestFormDialog open={!!form} guest={form?.guest ?? null} onClose={() => setForm(null)} />
    </div>
  );
}
