"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Building2, Plus, Search, SearchX, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { EASE, FadeIn } from "@/components/motion";
import { confirmDeleteProperty } from "@/components/properties/delete-property";
import { liveStatus, type LiveKind } from "@/components/properties/live-status";
import { PropertyCard } from "@/components/properties/property-card";
import { PropertyFormDialog } from "@/components/properties/property-form";
import { Button } from "@/components/ui/button";
import { Card, DemoTag, EmptyState, PageHeader, Segmented } from "@/components/ui/display";
import { Input, Select } from "@/components/ui/form";
import { Tooltip } from "@/components/ui/overlay";
import { propertyPerformance } from "@/lib/calc/finance";
import { seriesColor } from "@/lib/constants";
import { presetPeriod, today } from "@/lib/dates";
import { money, percent } from "@/lib/format";
import { PLANS } from "@/lib/permissions";
import type { Property, PropertyStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useCan, useDataset, useLang, useT } from "@/store/hooks";

type StatusFilter = "all" | PropertyStatus;
type LiveFilter = "any" | "available" | "occupied" | "today";

const LIVE_GROUP: Record<LiveKind, LiveFilter | null> = {
  available: "available",
  occupied: "occupied",
  departing: "today",
  arriving: "today",
  blocked: null,
  maintenance: null,
  inactive: null,
};

export function PropertiesScreen() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const data = useDataset();
  const properties = useApp((s) => s.properties);
  const plan = useApp((s) => PLANS[s.business?.plan ?? "free"]);
  const isDemo = useApp((s) => s.mode === "demo");
  const canManage = useCan("properties.manage");
  const canBook = useCan("bookings.manage");
  const canFinance = useCan("finance.view");
  const canBilling = useCan("settings.billing");

  const [query, setQuery] = React.useState("");
  const [state, setState] = React.useState("all");
  const [status, setStatus] = React.useState<StatusFilter>("all");
  const [live, setLive] = React.useState<LiveFilter>("any");
  const [form, setForm] = React.useState<{ open: boolean; property: Property | null }>({ open: false, property: null });

  const now = today();
  const month = React.useMemo(() => presetPeriod("month", now), [now]);
  const perf = React.useMemo(() => new Map(propertyPerformance(data, month).map((p) => [p.property.id, p])), [data, month]);
  const lives = React.useMemo(
    () => new Map(properties.map((p) => [p.id, liveStatus(p, data.bookings, data.blocked_dates, now)])),
    [properties, data.bookings, data.blocked_dates, now],
  );

  const states = React.useMemo(() => [...new Set(properties.map((p) => p.state).filter(Boolean))].sort(), [properties]);
  const stateFilter = state !== "all" && !states.includes(state) ? "all" : state;

  const q = query.trim().toLowerCase();
  const shown = properties.filter((p) => {
    if (status !== "all" && p.status !== status) return false;
    if (stateFilter !== "all" && p.state !== stateFilter) return false;
    if (live !== "any" && LIVE_GROUP[lives.get(p.id)!.kind] !== live) return false;
    if (q && ![p.name, p.city, p.state, p.address].some((v) => v.toLowerCase().includes(q))) return false;
    return true;
  });
  const filtered = q !== "" || stateFilter !== "all" || status !== "all" || live !== "any";
  const clear = () => {
    setQuery("");
    setState("all");
    setStatus("all");
    setLive("any");
  };

  const atLimit = properties.length >= plan.maxProperties;
  const totals = properties.reduce(
    (acc, p) => {
      const kind = lives.get(p.id)!.kind;
      if (kind === "occupied" || kind === "departing") acc.occupied++;
      if (kind === "available") acc.available++;
      if (kind === "arriving") acc.arriving++;
      acc.revenue += perf.get(p.id)?.revenue ?? 0;
      return acc;
    },
    { occupied: 0, available: 0, arriving: 0, revenue: 0 },
  );
  const occ = React.useMemo(() => {
    const rows = [...perf.values()].filter((r) => r.property.status !== "inactive");
    return rows.length ? rows.reduce((s, r) => s + r.occupancy, 0) / rows.length : 0;
  }, [perf]);

  const openNew = () => {
    if (atLimit) {
      // Say so before the form is filled in, not after.
      toast.error(t("Property limit reached", "Had hartanah dicapai"), {
        description: t(
          `Your ${plan.name} plan allows ${plan.maxProperties} ${plan.maxProperties === 1 ? "property" : "properties"}. Upgrade to add more.`,
          `Pelan ${plan.name} anda membenarkan ${plan.maxProperties} hartanah. Naik taraf untuk menambah lagi.`,
        ),
        action: canBilling ? { label: t("View plans", "Lihat pelan"), onClick: () => router.push("/settings?tab=subscription") } : undefined,
      });
      return;
    }
    setForm({ open: true, property: null });
  };
  const addButton = (
    <Button onClick={openNew}>
      <Plus /> {t("Add property", "Tambah hartanah")}
    </Button>
  );

  const summary: { label: string; value: string; hint?: string }[] = [
    { label: t("Properties", "Hartanah"), value: `${properties.length}`, hint: t(`of ${plan.maxProperties} on ${plan.name}`, `daripada ${plan.maxProperties} dalam ${plan.name}`) },
    { label: t("Occupied now", "Berpenghuni sekarang"), value: `${totals.occupied}`, hint: totals.arriving ? t(`${totals.arriving} arriving today`, `${totals.arriving} tiba hari ini`) : t(`${totals.available} available`, `${totals.available} kosong`) },
    { label: t("Avg. occupancy", "Purata penghunian"), value: percent(occ, 0), hint: t("this month", "bulan ini") },
    ...(canFinance ? [{ label: t("Revenue", "Hasil"), value: money(totals.revenue, { decimals: false }), hint: t("this month", "bulan ini") }] : []),
  ];

  return (
    <div>
      <FadeIn>
        <PageHeader
          title={
            <span className="flex flex-wrap items-center gap-3">
              {t("Properties", "Hartanah")}
              {isDemo && <DemoTag>{t("Demo data", "Data demo")}</DemoTag>}
            </span>
          }
          subtitle={t("Every homestay you manage, with what's happening at each one right now.", "Semua homestay yang anda urus, dengan keadaan semasa setiap satu.")}
          actions={
            canManage ? (
              atLimit ? (
                <Tooltip content={t(`Your ${plan.name} plan allows ${plan.maxProperties}. Upgrade to add more.`, `Pelan ${plan.name} membenarkan ${plan.maxProperties}. Naik taraf untuk menambah lagi.`)}>
                  {addButton}
                </Tooltip>
              ) : (
                addButton
              )
            ) : undefined
          }
        />
      </FadeIn>

      {properties.length === 0 ? (
        <FadeIn delay={0.05}>
          <Card>
            <EmptyState
              icon={Building2}
              title={t("Add your first property", "Tambah hartanah pertama anda")}
              description={t(
                "Set up a homestay with its photos, rates and facilities. Bookings, the calendar and reports all build on it.",
                "Sediakan homestay dengan gambar, kadar dan kemudahan. Tempahan, kalendar dan laporan dibina daripadanya.",
              )}
              action={canManage ? addButton : undefined}
            />
          </Card>
        </FadeIn>
      ) : (
        <>
          {/* Summary */}
          <FadeIn delay={0.04} className="card mb-4 grid grid-cols-2 divide-line-soft sm:flex sm:divide-x">
            {summary.map((s, i) => (
              <div key={s.label} className={cn("min-w-0 flex-1 px-5 py-4", i >= 2 && "border-t border-line-soft sm:border-t-0", i % 2 === 1 && "border-l border-line-soft sm:border-l-0")}>
                <p className="truncate text-xs text-muted">{s.label}</p>
                <p className="tabular mt-0.5 text-xl font-semibold tracking-tight text-ink">{s.value}</p>
                {s.hint && <p className="truncate text-xs text-muted">{s.hint}</p>}
              </div>
            ))}
          </FadeIn>

          {/* Filters */}
          <FadeIn delay={0.08} className="mb-5 flex flex-col gap-3 xl:flex-row xl:items-center">
            <div className="relative min-w-0 flex-1 xl:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("Search by name, town or address", "Cari nama, bandar atau alamat")}
                aria-label={t("Search properties", "Cari hartanah")}
                className="pl-9 pr-9"
              />
              {query && (
                <button type="button" onClick={() => setQuery("")} aria-label={t("Clear search", "Kosongkan carian")} className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-navy/5 hover:text-ink">
                  <X className="size-3.5" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={stateFilter}
                onValueChange={setState}
                aria-label={t("Filter by state", "Tapis mengikut negeri")}
                className="w-auto min-w-40"
                options={[{ value: "all", label: t("All states", "Semua negeri") }, ...states.map((s) => ({ value: s, label: s }))]}
              />
              <Select<LiveFilter>
                value={live}
                onValueChange={setLive}
                aria-label={t("Filter by availability", "Tapis mengikut ketersediaan")}
                className="w-auto min-w-40"
                options={[
                  { value: "any", label: t("Any availability", "Semua ketersediaan") },
                  { value: "available", label: t("Available now", "Kosong sekarang") },
                  { value: "occupied", label: t("Occupied now", "Berpenghuni sekarang") },
                  { value: "today", label: t("Arriving / leaving today", "Tiba / keluar hari ini") },
                ]}
              />
              <Segmented<StatusFilter>
                id="prop-status"
                value={status}
                onChange={setStatus}
                options={[
                  { value: "all", label: t("All", "Semua") },
                  { value: "active", label: t("Active", "Aktif") },
                  { value: "maintenance", label: t("Maintenance", "Penyelenggaraan") },
                  { value: "inactive", label: t("Inactive", "Tidak aktif") },
                ]}
              />
            </div>
            <p className="text-[13px] text-muted xl:ml-auto" aria-live="polite">
              {filtered ? t(`${shown.length} of ${properties.length} shown`, `${shown.length} daripada ${properties.length} dipaparkan`) : t(`${properties.length} properties`, `${properties.length} hartanah`)}
            </p>
          </FadeIn>

          {shown.length === 0 ? (
            <Card>
              <EmptyState
                icon={SearchX}
                title={t("No properties match these filters", "Tiada hartanah sepadan dengan tapisan")}
                description={t("Try a different search or clear the filters.", "Cuba carian lain atau kosongkan tapisan.")}
                action={
                  <Button variant="secondary" onClick={clear}>
                    {t("Clear filters", "Kosongkan tapisan")}
                  </Button>
                }
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3">
              <AnimatePresence mode="popLayout" initial>
                {shown.map((p, i) => (
                  <motion.div
                    key={p.id}
                    layout
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    transition={{ duration: 0.4, ease: EASE, delay: Math.min(i, 8) * 0.06, layout: { duration: 0.35, ease: EASE } }}
                  >
                    <PropertyCard
                      property={p}
                      live={lives.get(p.id)!}
                      perf={perf.get(p.id)}
                      color={seriesColor(properties.findIndex((x) => x.id === p.id) + 1)}
                      showMoney={canFinance}
                      canManage={canManage}
                      canBook={canBook}
                      onEdit={() => setForm({ open: true, property: p })}
                      onDelete={() => confirmDeleteProperty(p, t, lang)}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}

          {canManage && atLimit && (
            <FadeIn delay={0.2} className="mt-5 flex flex-col items-start gap-3 rounded-[18px] border border-dashed border-[#c9d1e0] bg-surface/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-ink-2">
                {t(
                  `You're using all ${plan.maxProperties} properties included in the ${plan.name} plan.`,
                  `Anda telah menggunakan kesemua ${plan.maxProperties} hartanah dalam pelan ${plan.name}.`,
                )}
              </p>
              {canBilling && (
                <Button asChild variant="soft" size="sm">
                  <Link href="/settings?tab=subscription">{t("View plans", "Lihat pelan")}</Link>
                </Button>
              )}
            </FadeIn>
          )}
        </>
      )}

      <PropertyFormDialog open={form.open} onOpenChange={(open) => setForm((f) => ({ ...f, open }))} property={form.property} />
    </div>
  );
}
