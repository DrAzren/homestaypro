"use client";

import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, BedDouble, Building2, CalendarClock, CalendarRange, FileBarChart, Lock, PieChart, Receipt, Scale, TrendingUp, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { ExportMenu } from "@/components/finance/export-menu";
import { EASE, FadeIn, Stagger, StaggerItem } from "@/components/motion";
import { buildReport, csvCell, formatCell, REPORT_IDS, reportIsEmpty, REPORTS, type CellKind, type ReportId, type ReportRow } from "@/components/reports/build";
import { ReportChart } from "@/components/reports/report-chart";
import { Button } from "@/components/ui/button";
import { DateRangePicker } from "@/components/ui/date-picker";
import { Card, DemoTag, EmptyState, PageHeader, Segmented, Skeleton, Table, Td, Th, Tr } from "@/components/ui/display";
import { Select } from "@/components/ui/form";
import { addMonths, endOfMonth, startOfMonth, today } from "@/lib/dates";
import { exportCsv, exportPdf, type Column } from "@/lib/export";
import { fmtDate, fmtRange } from "@/lib/format";
import { planFor } from "@/lib/permissions";
import type { Period } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useFeature, useLang, usePeriod, usePropertyFilter, useScopedDataset, useT } from "@/store/hooks";
import { ui, useUi } from "@/store/ui";

const ICONS: Record<ReportId, LucideIcon> = {
  "monthly-revenue": TrendingUp,
  "annual-revenue": CalendarRange,
  occupancy: BedDouble,
  sources: PieChart,
  properties: Building2,
  expenses: Receipt,
  profitability: Scale,
  outstanding: CalendarClock,
};

type Quick = "today" | "week" | "month" | "last-month" | "3m" | "6m" | "12m" | "year" | "last-year" | "custom";

function quickRange(q: Quick, now: string): Period | null {
  const first = startOfMonth(now);
  switch (q) {
    case "last-month": {
      const from = addMonths(first, -1);
      return { from, to: endOfMonth(from) };
    }
    case "3m":
      return { from: addMonths(first, -2), to: endOfMonth(now) };
    case "6m":
      return { from: addMonths(first, -5), to: endOfMonth(now) };
    case "12m":
      return { from: addMonths(first, -11), to: endOfMonth(now) };
    case "last-year": {
      const y = Number(now.slice(0, 4)) - 1;
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    }
    default:
      return null;
  }
}

const numeric = (k: CellKind) => k !== "text" && k !== "date";

function Reports() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get("report");
  const id: ReportId = REPORT_IDS.includes(raw as ReportId) ? (raw as ReportId) : "monthly-revenue";
  const meta = REPORTS[id];

  const data = useScopedDataset();
  const business = useApp((s) => s.business);
  const allProperties = useApp((s) => s.properties);
  const guests = useApp((s) => s.guests);
  const propertyFilter = usePropertyFilter();
  const { preset, period, previous } = usePeriod();
  const custom = useUi((s) => s.custom);
  const hasAnalytics = useFeature("analytics");
  const hasAdvanced = useFeature("advanced_reports");
  const now = today();
  const thisYear = Number(now.slice(0, 4));
  const [year, setYear] = React.useState(thisYear);
  const [ageing, setAgeing] = React.useState<"all" | "overdue" | "upcoming">("all");

  const allowed = (rid: ReportId) => {
    const f = REPORTS[rid].feature;
    return !f || (f === "analytics" ? hasAnalytics : hasAdvanced);
  };
  const locked = !allowed(id);

  const select = (next: ReportId) => {
    const q = new URLSearchParams(params.toString());
    if (next === "monthly-revenue") q.delete("report");
    else q.set("report", next);
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };

  const years = React.useMemo(() => {
    let min = thisYear;
    let max = thisYear;
    for (const b of data.bookings) {
      const y = Number(b.check_in.slice(0, 4));
      if (y < min) min = y;
      if (y > max) max = y;
    }
    for (const e of data.expenses) {
      const y = Number(e.date.slice(0, 4));
      if (y < min) min = y;
    }
    const out: number[] = [];
    for (let y = max; y >= min; y--) out.push(y);
    return out;
  }, [data.bookings, data.expenses, thisYear]);

  const report = React.useMemo(
    () => (locked ? null : buildReport(id, { data, period, previous, year, today: now, ageing, guests, allProperties, lang })),
    [locked, id, data, period, previous, year, now, ageing, guests, allProperties, lang],
  );

  const quick: Quick = React.useMemo(() => {
    if (preset !== "custom") return preset;
    for (const q of ["last-month", "3m", "6m", "12m", "last-year"] as Quick[]) {
      const r = quickRange(q, now);
      if (r && r.from === period.from && r.to === period.to) return q;
    }
    return "custom";
  }, [preset, period, now]);

  const setQuick = (q: Quick) => {
    if (q === "today" || q === "week" || q === "month" || q === "year") useUi.setState({ preset: q });
    else {
      const r = quickRange(q, now);
      if (r) useUi.setState({ preset: "custom", custom: r });
    }
  };

  const propertyName = propertyFilter === "all" ? t("All properties", "Semua hartanah") : (allProperties.find((p) => p.id === propertyFilter)?.name ?? "");
  const scopeLabel = meta.time === "year" ? String(year) : meta.time === "today" ? t(`As at ${fmtDate(now)}`, `Setakat ${fmtDate(now)}`) : fmtRange(period.from, period.to);
  const title = t(meta.en, meta.ms);
  const empty = !report || reportIsEmpty(id, report);

  const exportRows = (): ReportRow[] => (report ? [...report.rows, ...(report.totals ? [{ key: "__total", cells: report.totals }] : [])] : []);
  const fileScope = meta.time === "year" ? String(year) : meta.time === "today" ? now : `${period.from} ${period.to}`;

  const csv = () => {
    if (!report) return;
    const columns: Column<ReportRow>[] = report.columns.map((c, i) => ({
      header: c.kind === "money" ? `${c.header} (RM)` : c.kind === "pct" || c.kind === "delta" ? `${c.header} (%)` : c.header,
      value: (row) => csvCell(row.cells[i], c.kind),
      align: numeric(c.kind) ? "right" : "left",
    }));
    exportCsv(`${title} ${fileScope} ${propertyName}${business?.is_demo ? " demo data" : ""}`, columns, exportRows());
  };

  const pdf = async () => {
    if (!report) return;
    const columns: Column<ReportRow>[] = report.columns.map((c, i) => ({
      header: c.header,
      value: (row) => formatCell(row.cells[i], c.kind).replace("—", "-"),
      align: numeric(c.kind) ? "right" : "left",
    }));
    await exportPdf({
      title,
      subtitle: `${scopeLabel} · ${propertyName}`,
      business: business ?? { name: "", is_demo: false },
      columns,
      rows: exportRows(),
      summary: report.summary,
      note: report.note,
      landscape: report.columns.length >= 7,
    });
  };

  const plan = meta.feature ? planFor(meta.feature) : null;

  return (
    <div>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {t("Reports & Analytics", "Laporan & Analitik")}
            {business?.is_demo && <DemoTag>{t("Demo data", "Data demo")}</DemoTag>}
          </span>
        }
        subtitle={t("Every figure is calculated from your stored bookings, payments and expenses.", "Setiap angka dikira daripada tempahan, bayaran dan perbelanjaan yang disimpan.")}
      />

      {/* Report picker */}
      <Stagger className="scroll-thin -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:pb-0" role="tablist" aria-label={t("Reports", "Laporan")}>
        {REPORT_IDS.map((rid) => {
          const m = REPORTS[rid];
          const Icon = ICONS[rid];
          const active = rid === id;
          const isLocked = !allowed(rid);
          return (
            <StaggerItem key={rid} className="w-[230px] shrink-0 lg:w-auto">
              <button
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`report-${rid}`}
                onClick={() => select(rid)}
                className={cn(
                  "group relative flex h-full w-full items-start gap-3 rounded-[16px] border bg-surface p-3.5 text-left transition-[border-color,box-shadow,transform] duration-300 ease-[var(--ease-smooth)] hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]",
                  active ? "border-royal shadow-[0_0_0_3px_rgb(65_105_225/0.12)]" : "border-line hover:border-[#cfd7e6]",
                )}
              >
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-[11px] transition-colors duration-300", active ? "bg-royal text-white" : "bg-royal-50 text-royal")}>
                  <Icon className="size-[17px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold leading-snug text-ink">
                    <span className="truncate">{t(m.en, m.ms).replace(/ Report$| Laporan$|^Laporan /, "")}</span>
                    {isLocked && <Lock className="size-3 shrink-0 text-faint" aria-label={t("Higher plan needed", "Perlu pelan lebih tinggi")} />}
                  </span>
                  <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-muted">{t(m.descEn, m.descMs)}</span>
                </span>
              </button>
            </StaggerItem>
          );
        })}
      </Stagger>

      {/* Filters */}
      <FadeIn delay={0.1} className="card mt-4 flex flex-col gap-3 p-3.5 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <Select
            aria-label={t("Property", "Hartanah")}
            className="sm:w-56"
            value={propertyFilter}
            onValueChange={(v) => useUi.setState({ propertyId: v })}
            options={[{ value: "all", label: t("All properties", "Semua hartanah") }, ...allProperties.map((p) => ({ value: p.id, label: p.name }))]}
          />
          {meta.time === "range" && (
            <>
              <Select<Quick>
                aria-label={t("Period", "Tempoh")}
                className="sm:w-48"
                value={quick}
                onValueChange={setQuick}
                options={[
                  { value: "today", label: t("Today", "Hari Ini") },
                  { value: "week", label: t("This week", "Minggu ini") },
                  { value: "month", label: t("This month", "Bulan ini") },
                  { value: "last-month", label: t("Last month", "Bulan lepas") },
                  { value: "3m", label: t("Last 3 months", "3 bulan lepas") },
                  { value: "6m", label: t("Last 6 months", "6 bulan lepas") },
                  { value: "12m", label: t("Last 12 months", "12 bulan lepas") },
                  { value: "year", label: t("This year", "Tahun ini") },
                  { value: "last-year", label: t("Last year", "Tahun lepas") },
                  { value: "custom", label: t("Custom range", "Julat tersuai"), disabled: quick !== "custom" },
                ]}
              />
              <DateRangePicker className="sm:w-60" value={preset === "custom" && custom ? custom : period} onChange={(range) => useUi.setState({ preset: "custom", custom: range })} />
            </>
          )}
          {meta.time === "year" && (
            <Select
              aria-label={t("Year", "Tahun")}
              className="sm:w-32"
              value={String(years.includes(year) ? year : years[0])}
              onValueChange={(v) => setYear(Number(v))}
              options={years.map((y) => ({ value: String(y), label: String(y) }))}
            />
          )}
          {meta.time === "today" && (
            <Segmented
              id="report-ageing"
              value={ageing}
              onChange={setAgeing}
              options={[
                { value: "all", label: t("All balances", "Semua baki") },
                { value: "overdue", label: t("After check-in", "Selepas daftar masuk") },
                { value: "upcoming", label: t("Upcoming stays", "Penginapan akan datang") },
              ]}
            />
          )}
        </div>
        <ExportMenu onCsv={csv} onPdf={pdf} disabled={locked || empty} variant="primary" />
      </FadeIn>

      {/* Report body */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${id}-${locked}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.26, ease: EASE }}
          className="mt-4"
          data-testid="report-body"
        >
          <Card>
            <div className="flex flex-col gap-1 border-b border-line-soft px-5 py-4 sm:px-6">
              <div className="flex flex-wrap items-center gap-2.5">
                <FileBarChart className="size-[18px] text-royal" />
                <h2 className="text-[17px] font-semibold tracking-tight text-ink" data-testid="report-title">
                  {title}
                </h2>
              </div>
              <p className="tabular text-[13px] text-muted">
                {scopeLabel} · {propertyName}
              </p>
            </div>

            {locked && plan ? (
              <EmptyState
                icon={Lock}
                title={t(`${meta.en} is part of the ${plan.name} plan`, `${meta.ms} termasuk dalam pelan ${plan.name}`)}
                description={t(
                  `Upgrade to ${plan.name} (RM${plan.price.toFixed(2)}/month) to open this report. Your records are kept and the other reports stay available.`,
                  `Naik taraf ke ${plan.name} (RM${plan.price.toFixed(2)}/bulan) untuk membuka laporan ini. Rekod anda dikekalkan dan laporan lain kekal tersedia.`,
                )}
                action={
                  <Button asChild>
                    <Link href="/settings?tab=subscription">{t("View plans", "Lihat pelan")}</Link>
                  </Button>
                }
              />
            ) : !report || empty ? (
              <EmptyState
                icon={BarChart3}
                title={id === "outstanding" ? t("No outstanding balances", "Tiada baki tertunggak") : t("No data for these filters", "Tiada data untuk tapisan ini")}
                description={
                  id === "outstanding"
                    ? t("Every confirmed booking in this view is fully paid.", "Semua tempahan yang disahkan dalam paparan ini telah dibayar penuh.")
                    : t("Try a wider date range or another property.", "Cuba julat tarikh yang lebih luas atau hartanah lain.")
                }
              />
            ) : (
              <>
                {/* Summary */}
                <dl className="grid grid-cols-2 gap-px border-b border-line-soft bg-line-soft lg:grid-cols-4">
                  {report.summary.map(([label, value]) => (
                    <div key={label} className="bg-surface px-5 py-4 sm:px-6">
                      <dt className="text-xs font-medium text-muted">{label}</dt>
                      <dd className="tabular mt-1 truncate text-lg font-semibold tracking-tight text-ink sm:text-xl" title={value}>
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>

                {/* Charts */}
                {report.charts.length > 0 && (
                  <div className={cn("grid gap-x-8 gap-y-6 border-b border-line-soft px-5 py-5 sm:px-6", report.charts.length > 1 && "xl:grid-cols-2")}>
                    {report.charts.map((c) => (
                      <figure key={c.title} className="min-w-0">
                        <figcaption className="mb-3 text-[13px] font-semibold text-ink">{c.title}</figcaption>
                        <div className={c.type === "barlist" ? "" : "-mx-3"} key={`${id}-${period.from}-${period.to}-${propertyFilter}-${year}-${ageing}`}>
                          <ReportChart spec={c} />
                        </div>
                      </figure>
                    ))}
                  </div>
                )}

                {/* Table */}
                <Table data-testid="report-table">
                  <thead>
                    <tr>
                      {report.columns.map((c) => (
                        <Th key={c.header} className={numeric(c.kind) ? "text-right" : undefined}>
                          {c.header}
                        </Th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.map((row) => (
                      <Tr
                        key={row.key}
                        clickable={!!row.bookingId}
                        onClick={row.bookingId ? () => ui.openBooking(row.bookingId!) : undefined}
                        tabIndex={row.bookingId ? 0 : undefined}
                        onKeyDown={row.bookingId ? (e) => e.key === "Enter" && ui.openBooking(row.bookingId!) : undefined}
                      >
                        {row.cells.map((cell, i) => {
                          const kind = report.columns[i].kind;
                          return (
                            <Td key={i} className={cn("whitespace-nowrap", numeric(kind) && "tabular text-right", i === 0 && "font-medium", kind === "date" && "tabular")}>
                              {formatCell(cell, kind)}
                            </Td>
                          );
                        })}
                      </Tr>
                    ))}
                  </tbody>
                  {report.totals && (
                    <tfoot>
                      <tr>
                        {report.totals.map((cell, i) => {
                          const kind = report.columns[i].kind;
                          return (
                            <Td key={i} className={cn("whitespace-nowrap border-b-0 border-t border-line bg-canvas/70 font-semibold", numeric(kind) && "tabular text-right", kind === "date" && "tabular")}>
                              {cell === "" ? "" : formatCell(cell, typeof cell === "string" ? "text" : kind)}
                            </Td>
                          );
                        })}
                      </tr>
                    </tfoot>
                  )}
                </Table>

                {report.note && <p className="border-t border-line-soft px-5 py-3.5 text-xs leading-relaxed text-muted sm:px-6">{report.note}</p>}
              </>
            )}
          </Card>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Loading() {
  return (
    <div aria-busy>
      <Skeleton className="mb-3 h-8 w-72" />
      <Skeleton className="mb-6 h-4 w-96 max-w-full" />
      <div className="grid gap-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-[74px] rounded-[16px]" />
        ))}
      </div>
      <Skeleton className="mt-4 h-96 rounded-[18px]" />
    </div>
  );
}

export function ReportsScreen() {
  return (
    <React.Suspense fallback={<Loading />}>
      <Reports />
    </React.Suspense>
  );
}
