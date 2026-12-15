import {
  expenseBreakdown,
  incomeBreakdown,
  kpis,
  monthlySeries,
  occupancy,
  outstandingBalances,
  propertyPerformance,
  scopeToProperty,
  sourceBreakdown,
  type Dataset,
} from "@/lib/calc/finance";
import { BOOKING_SOURCE, EXPENSE_CATEGORIES, EXPENSE_CATEGORY, seriesColor } from "@/lib/constants";
import { addMonths, diffDays, eachDay, endOfMonth, inPeriod, monthKey, monthPeriod, periodDays, startOfMonth } from "@/lib/dates";
import { fmtDate, fmtDay, fmtMonth, fmtMonthShort, money, pctChange, percent, round2 } from "@/lib/format";
import type { Feature } from "@/lib/permissions";
import type { Guest, ISODate, Lang, Period, Property } from "@/lib/types";

export type ReportId =
  | "monthly-revenue"
  | "annual-revenue"
  | "occupancy"
  | "sources"
  | "properties"
  | "expenses"
  | "profitability"
  | "outstanding";

export const REPORT_IDS: ReportId[] = ["monthly-revenue", "annual-revenue", "occupancy", "sources", "properties", "expenses", "profitability", "outstanding"];

export interface ReportMeta {
  id: ReportId;
  en: string;
  ms: string;
  descEn: string;
  descMs: string;
  /** Plan feature needed; undefined = every plan */
  feature?: Feature;
  /** Which filter the report uses for time */
  time: "range" | "year" | "today";
}

export const REPORTS: Record<ReportId, ReportMeta> = {
  "monthly-revenue": { id: "monthly-revenue", en: "Monthly Revenue Report", ms: "Laporan Hasil Bulanan", descEn: "Income by day or month, split by type", descMs: "Pendapatan harian atau bulanan mengikut jenis", time: "range" },
  "annual-revenue": { id: "annual-revenue", en: "Annual Revenue Report", ms: "Laporan Hasil Tahunan", descEn: "Twelve months against the year before", descMs: "Dua belas bulan berbanding tahun sebelumnya", feature: "analytics", time: "year" },
  occupancy: { id: "occupancy", en: "Occupancy Report", ms: "Laporan Penghunian", descEn: "Booked nights against available nights", descMs: "Malam ditempah berbanding malam tersedia", feature: "analytics", time: "range" },
  sources: { id: "sources", en: "Booking Source Report", ms: "Laporan Sumber Tempahan", descEn: "Where your bookings come from", descMs: "Dari mana tempahan anda datang", feature: "analytics", time: "range" },
  properties: { id: "properties", en: "Property Performance Report", ms: "Laporan Prestasi Hartanah", descEn: "Revenue, costs and profit per property", descMs: "Hasil, kos dan untung setiap hartanah", feature: "advanced_reports", time: "range" },
  expenses: { id: "expenses", en: "Expense Report", ms: "Laporan Perbelanjaan", descEn: "Spending by category and its trend", descMs: "Perbelanjaan mengikut kategori dan trendnya", time: "range" },
  profitability: { id: "profitability", en: "Profitability Report", ms: "Laporan Keuntungan", descEn: "Profit, margin and cash flow by month", descMs: "Untung, margin dan aliran tunai bulanan", feature: "advanced_reports", time: "range" },
  outstanding: { id: "outstanding", en: "Outstanding Payment Report", ms: "Laporan Bayaran Tertunggak", descEn: "Balances guests still owe, by age", descMs: "Baki yang masih terhutang, mengikut usia", time: "today" },
};

/** `delta` is a signed percentage change. */
export type CellKind = "text" | "money" | "int" | "pct" | "delta" | "date";
export type Cell = string | number | null;

export interface ReportColumn {
  header: string;
  kind: CellKind;
}

export interface ReportRow {
  key: string;
  cells: Cell[];
  /** Booking to open when the row is clicked (outstanding report) */
  bookingId?: string;
}

export type ChartSpec =
  | { type: "bars"; title: string; name: string; color: string; unit: "money" | "pct"; data: { label: string; full: string; value: number }[] }
  | { type: "barlist"; title: string; items: { key: string; label: string; value: number; display: string; hint?: string; color: string }[] }
  | { type: "compare"; title: string; current: string; previous: string; data: { label: string; full: string; current: number; previous: number }[] }
  | { type: "grouped"; title: string; data: { label: string; income: number; expenses: number; profit: number }[] };

export interface ReportData {
  columns: ReportColumn[];
  rows: ReportRow[];
  totals?: Cell[];
  summary: [label: string, value: string][];
  charts: ChartSpec[];
  note?: string;
}

export interface BuildArgs {
  /** Already narrowed to the selected property */
  data: Dataset;
  period: Period;
  previous: Period;
  year: number;
  today: ISODate;
  ageing: "all" | "overdue" | "upcoming";
  guests: readonly Guest[];
  /** Every property of the account, for stable colour slots */
  allProperties: readonly Property[];
  lang: Lang;
}

/** Display text for a cell. */
export function formatCell(v: Cell, kind: CellKind): string {
  if (v === null || v === "") return "—";
  if (typeof v === "string") return kind === "date" ? fmtDate(v) : v;
  switch (kind) {
    case "money":
      return money(v);
    case "pct":
      return percent(v, 1);
    case "delta":
      return `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}%`;
    case "int":
      return Math.round(v).toLocaleString("en-MY");
    default:
      return String(v);
  }
}

/** Value written to CSV: plain numbers so spreadsheets can add them up. */
export function csvCell(v: Cell, kind: CellKind): string | number {
  if (v === null) return "";
  if (typeof v === "string") return kind === "date" ? fmtDate(v) : v;
  return kind === "pct" || kind === "delta" ? Math.round(v * 10) / 10 : kind === "int" ? Math.round(v) : round2(v);
}

interface Bucket {
  key: string;
  label: string;
  full: string;
  period: Period;
}

/** Months covered by the period, each clipped to it. */
export function monthBuckets(period: Period, lang: Lang): Bucket[] {
  const out: Bucket[] = [];
  const multiYear = period.from.slice(0, 4) !== period.to.slice(0, 4);
  for (let m = startOfMonth(period.from); m <= period.to; m = addMonths(m, 1)) {
    const mp = monthPeriod(monthKey(m));
    const from = mp.from < period.from ? period.from : mp.from;
    const to = mp.to > period.to ? period.to : mp.to;
    const partial = from !== mp.from || to !== endOfMonth(m);
    out.push({
      key: monthKey(m),
      label: multiYear ? fmtMonth(m, lang) : fmtMonthShort(m, lang),
      full: partial ? `${fmtMonth(m, lang, true)} (${fmtDate(from)} – ${fmtDate(to)})` : fmtMonth(m, lang, true),
      period: { from, to },
    });
  }
  return out;
}

function dayBuckets(period: Period, lang: Lang): Bucket[] {
  return eachDay(period.from, period.to).map((d) => ({ key: d, label: fmtDay(d, lang), full: fmtDate(d), period: { from: d, to: d } }));
}

const sumBy = <T>(rows: readonly T[], pick: (r: T) => number) => round2(rows.reduce((s, r) => s + pick(r), 0));

export function buildReport(id: ReportId, a: BuildArgs): ReportData {
  const t = (en: string, ms: string) => (a.lang === "ms" ? ms : en);
  const { data, period, lang } = a;
  const slot = (propertyId: string) => seriesColor(a.allProperties.findIndex((p) => p.id === propertyId) + 1 || 1);

  switch (id) {
    /* ───────────── 1. Monthly revenue ───────────── */
    case "monthly-revenue": {
      const daily = periodDays(period) <= 31;
      const buckets = daily ? dayBuckets(period, lang) : monthBuckets(period, lang);
      const lines = buckets.map((b) => {
        const inc = incomeBreakdown(data, b.period);
        const bookings = data.bookings.filter((x) => x.status !== "cancelled" && inPeriod(x.check_in, b.period)).length;
        return { b, inc, bookings };
      });
      const total = incomeBreakdown(data, period);
      const bookings = lines.reduce((s, l) => s + l.bookings, 0);
      const best = lines.reduce<(typeof lines)[number] | null>((m, l) => (l.inc.total > (m?.inc.total ?? 0) ? l : m), null);
      return {
        columns: [
          { header: daily ? t("Date", "Tarikh") : t("Month", "Bulan"), kind: "text" },
          { header: t("Bookings", "Tempahan"), kind: "int" },
          { header: t("Accommodation", "Penginapan"), kind: "money" },
          { header: t("Cleaning fees", "Caj pembersihan"), kind: "money" },
          { header: t("Guest charges", "Caj tetamu"), kind: "money" },
          { header: t("Other income", "Pendapatan lain"), kind: "money" },
          { header: t("Total income", "Jumlah pendapatan"), kind: "money" },
        ],
        rows: lines
          .filter((l) => !daily || l.inc.total > 0 || l.bookings > 0)
          .map((l) => ({ key: l.b.key, cells: [l.b.full, l.bookings, l.inc.accommodation, l.inc.cleaning, l.inc.extras, l.inc.other, l.inc.total] })),
        totals: [t("Total", "Jumlah"), bookings, total.accommodation, total.cleaning, total.extras, total.other, total.total],
        summary: [
          [t("Total income", "Jumlah pendapatan"), money(total.total)],
          [t("Bookings", "Tempahan"), String(bookings)],
          [t("Average per booking", "Purata setiap tempahan"), money(bookings ? (total.accommodation + total.cleaning + total.extras) / bookings : 0)],
          [daily ? t("Best day", "Hari terbaik") : t("Best month", "Bulan terbaik"), best && best.inc.total > 0 ? `${best.b.label} · ${money(best.inc.total, { decimals: false })}` : "—"],
        ],
        charts: [
          {
            type: "bars",
            title: daily ? t("Income by check-in date", "Pendapatan mengikut tarikh daftar masuk") : t("Income by month", "Pendapatan mengikut bulan"),
            name: t("Total income", "Jumlah pendapatan"),
            color: "var(--color-series-1)",
            unit: "money",
            data: lines.map((l) => ({ label: daily ? String(Number(l.b.key.slice(8))) : l.b.label, full: l.b.full, value: l.inc.total })),
          },
        ],
        note: t(
          "Income is recognised on each stay's check-in date for confirmed, checked-in and checked-out bookings. Other income includes deposits kept from cancelled bookings.",
          "Pendapatan diiktiraf pada tarikh daftar masuk bagi tempahan yang disahkan, daftar masuk dan daftar keluar. Pendapatan lain termasuk deposit yang disimpan daripada tempahan dibatalkan.",
        ),
      };
    }

    /* ───────────── 2. Annual revenue ───────────── */
    case "annual-revenue": {
      const keys = (y: number) => Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`);
      const cur = monthlySeries(data, keys(a.year));
      const prev = monthlySeries(data, keys(a.year - 1));
      const yearPeriod: Period = { from: `${a.year}-01-01`, to: `${a.year}-12-31` };
      const income = sumBy(cur, (m) => m.income);
      const expenses = sumBy(cur, (m) => m.expenses);
      const prevIncome = sumBy(prev, (m) => m.income);
      const change = pctChange(income, prevIncome);
      return {
        columns: [
          { header: t("Month", "Bulan"), kind: "text" },
          { header: t("Bookings", "Tempahan"), kind: "int" },
          { header: t("Occupancy", "Penghunian"), kind: "pct" },
          { header: t("Income", "Pendapatan"), kind: "money" },
          { header: t("Expenses", "Perbelanjaan"), kind: "money" },
          { header: t("Net profit", "Untung bersih"), kind: "money" },
          { header: `${t("Income", "Pendapatan")} ${a.year - 1}`, kind: "money" },
          { header: t("Change", "Perubahan"), kind: "delta" },
        ],
        rows: cur.map((m, i) => ({
          key: m.key,
          cells: [fmtMonth(m.key, lang, true), m.bookings, m.occupancy, m.income, m.expenses, m.profit, prev[i].income, pctChange(m.income, prev[i].income)],
        })),
        totals: [t("Total", "Jumlah") + ` ${a.year}`, cur.reduce((s, m) => s + m.bookings, 0), occupancy(data, yearPeriod).rate, income, expenses, round2(income - expenses), prevIncome, change],
        summary: [
          [`${t("Income", "Pendapatan")} ${a.year}`, money(income)],
          [t("Expenses", "Perbelanjaan"), money(expenses)],
          [t("Net profit", "Untung bersih"), money(income - expenses)],
          [`${t("vs", "berbanding")} ${a.year - 1}`, change === null ? "—" : `${change > 0 ? "+" : ""}${change.toFixed(1)}%`],
        ],
        charts: [
          {
            type: "compare",
            title: t("Monthly income, year on year", "Pendapatan bulanan, tahun ke tahun"),
            current: String(a.year),
            previous: String(a.year - 1),
            data: cur.map((m, i) => ({ label: fmtMonthShort(m.key, lang), full: fmtMonth(m.key, lang, true), current: m.income, previous: prev[i].income })),
          },
        ],
        note:
          a.year >= Number(a.today.slice(0, 4))
            ? t("Months that have not ended yet only include bookings and expenses recorded so far.", "Bulan yang belum berakhir hanya merangkumi tempahan dan perbelanjaan yang direkod setakat ini.")
            : undefined,
      };
    }

    /* ───────────── 3. Occupancy ───────────── */
    case "occupancy": {
      const perf = propertyPerformance(data, period);
      const lines = perf.map((p) => ({ p, occ: occupancy(scopeToProperty(data, p.property.id), period) })).sort((x, y) => y.occ.rate - x.occ.rate);
      const overall = occupancy(data, period);
      const totalNights = lines.reduce((s, l) => s + l.p.nights, 0);
      const adr = totalNights ? sumBy(lines, (l) => l.p.adr * l.p.nights) / totalNights : 0;
      const charts: ChartSpec[] = [
        {
          type: "barlist",
          title: t("Occupancy by property", "Penghunian mengikut hartanah"),
          items: lines.map((l) => ({
            key: l.p.property.id,
            label: l.p.property.name,
            value: l.occ.rate,
            display: percent(l.occ.rate, 1),
            hint: `${l.occ.bookedNights}/${l.occ.availableNights} ${t("nights", "malam")}`,
            color: slot(l.p.property.id),
          })),
        },
      ];
      const months = monthBuckets(period, lang);
      if (months.length >= 2) {
        charts.push({
          type: "bars",
          title: t("Overall occupancy by month", "Penghunian keseluruhan mengikut bulan"),
          name: t("Occupancy", "Penghunian"),
          color: "var(--color-series-1)",
          unit: "pct",
          data: months.map((b) => ({ label: b.label, full: b.full, value: Math.round(occupancy(data, b.period).rate * 10) / 10 })),
        });
      }
      return {
        columns: [
          { header: t("Property", "Hartanah"), kind: "text" },
          { header: t("Booked nights", "Malam ditempah"), kind: "int" },
          { header: t("Available nights", "Malam tersedia"), kind: "int" },
          { header: t("Occupancy", "Penghunian"), kind: "pct" },
          { header: t("Stays", "Penginapan"), kind: "int" },
          { header: t("Average nightly rate", "Purata kadar semalam"), kind: "money" },
        ],
        rows: lines.map((l) => ({ key: l.p.property.id, cells: [l.p.property.name, l.occ.bookedNights, l.occ.availableNights, l.occ.rate, l.p.bookings, l.p.adr] })),
        totals: [t("All properties", "Semua hartanah"), overall.bookedNights, overall.availableNights, overall.rate, lines.reduce((s, l) => s + l.p.bookings, 0), round2(adr)],
        summary: [
          [t("Overall occupancy", "Penghunian keseluruhan"), percent(overall.rate, 1)],
          [t("Booked nights", "Malam ditempah"), String(overall.bookedNights)],
          [t("Available nights", "Malam tersedia"), String(overall.availableNights)],
          [t("Average nightly rate", "Purata kadar semalam"), money(adr)],
        ],
        charts,
        note: t(
          "Occupancy = booked nights ÷ available nights. Available nights exclude blocked dates and inactive properties. Pending and cancelled bookings are not counted.",
          "Penghunian = malam ditempah ÷ malam tersedia. Malam tersedia tidak termasuk tarikh disekat dan hartanah tidak aktif. Tempahan belum sah dan dibatalkan tidak dikira.",
        ),
      };
    }

    /* ───────────── 4. Booking sources ───────────── */
    case "sources": {
      const rows = sourceBreakdown(data, period).filter((s) => s.bookings > 0);
      const bookings = rows.reduce((s, r) => s + r.bookings, 0);
      const revenue = sumBy(rows, (r) => r.revenue);
      const top = rows[0];
      const topRev = [...rows].sort((x, y) => y.revenue - x.revenue)[0];
      return {
        columns: [
          { header: t("Source", "Sumber"), kind: "text" },
          { header: t("Bookings", "Tempahan"), kind: "int" },
          { header: t("Share of bookings", "Bahagian tempahan"), kind: "pct" },
          { header: t("Revenue", "Hasil"), kind: "money" },
          { header: t("Average booking value", "Purata nilai tempahan"), kind: "money" },
        ],
        rows: rows.map((r) => ({ key: r.source, cells: [BOOKING_SOURCE[r.source][lang], r.bookings, r.share, r.revenue, r.bookings ? round2(r.revenue / r.bookings) : 0] })),
        totals: [t("Total", "Jumlah"), bookings, bookings ? 100 : 0, revenue, bookings ? round2(revenue / bookings) : 0],
        summary: [
          [t("Bookings", "Tempahan"), String(bookings)],
          [t("Revenue", "Hasil"), money(revenue)],
          [t("Top source", "Sumber utama"), top ? `${BOOKING_SOURCE[top.source][lang]} · ${percent(top.share)}` : "—"],
          [t("Highest revenue", "Hasil tertinggi"), topRev && topRev.revenue > 0 ? BOOKING_SOURCE[topRev.source][lang] : "—"],
        ],
        charts: [
          {
            type: "barlist",
            title: t("Bookings by source", "Tempahan mengikut sumber"),
            items: rows.map((r) => ({
              key: r.source,
              label: BOOKING_SOURCE[r.source][lang],
              value: r.bookings,
              display: String(r.bookings),
              hint: percent(r.share),
              color: seriesColor(BOOKING_SOURCE[r.source].series),
            })),
          },
          {
            type: "barlist",
            title: t("Revenue by source", "Hasil mengikut sumber"),
            items: [...rows]
              .sort((x, y) => y.revenue - x.revenue)
              .map((r) => ({
                key: r.source,
                label: BOOKING_SOURCE[r.source][lang],
                value: r.revenue,
                display: money(r.revenue, { decimals: false }),
                hint: revenue > 0 ? percent((r.revenue / revenue) * 100) : undefined,
                color: seriesColor(BOOKING_SOURCE[r.source].series),
              })),
          },
        ],
        note: t(
          "Bookings are counted by check-in date and exclude cancellations. Revenue covers confirmed, checked-in and checked-out bookings; pending enquiries count as bookings but not yet as revenue.",
          "Tempahan dikira mengikut tarikh daftar masuk dan tidak termasuk pembatalan. Hasil merangkumi tempahan disahkan, daftar masuk dan daftar keluar; pertanyaan belum sah dikira sebagai tempahan tetapi belum sebagai hasil.",
        ),
      };
    }

    /* ───────────── 5. Property performance ───────────── */
    case "properties": {
      const perf = propertyPerformance(data, period);
      const overall = occupancy(data, period);
      const totalNights = perf.reduce((s, p) => s + p.nights, 0);
      const best = [...perf].sort((x, y) => y.profit - x.profit)[0];
      return {
        columns: [
          { header: t("Property", "Hartanah"), kind: "text" },
          { header: t("Bookings", "Tempahan"), kind: "int" },
          { header: t("Nights", "Malam"), kind: "int" },
          { header: t("Occupancy", "Penghunian"), kind: "pct" },
          { header: t("Average nightly rate", "Purata kadar semalam"), kind: "money" },
          { header: t("Income", "Pendapatan"), kind: "money" },
          { header: t("Expenses", "Perbelanjaan"), kind: "money" },
          { header: t("Profit", "Untung"), kind: "money" },
        ],
        rows: perf.map((p) => ({ key: p.property.id, cells: [p.property.name, p.bookings, p.nights, p.occupancy, p.adr, p.revenue, p.expenses, p.profit] })),
        totals: [
          t("All properties", "Semua hartanah"),
          perf.reduce((s, p) => s + p.bookings, 0),
          totalNights,
          overall.rate,
          totalNights ? round2(sumBy(perf, (p) => p.adr * p.nights) / totalNights) : 0,
          sumBy(perf, (p) => p.revenue),
          sumBy(perf, (p) => p.expenses),
          sumBy(perf, (p) => p.profit),
        ],
        summary: [
          [t("Income", "Pendapatan"), money(sumBy(perf, (p) => p.revenue))],
          [t("Property expenses", "Perbelanjaan hartanah"), money(sumBy(perf, (p) => p.expenses))],
          [t("Property profit", "Untung hartanah"), money(sumBy(perf, (p) => p.profit))],
          [t("Most profitable", "Paling menguntungkan"), best && best.profit > 0 ? best.property.name : "—"],
        ],
        charts: [
          {
            type: "grouped",
            title: t("Income, expenses and profit by property", "Pendapatan, perbelanjaan dan untung mengikut hartanah"),
            data: perf.map((p) => ({ label: p.property.name, income: p.revenue, expenses: p.expenses, profit: p.profit })),
          },
        ],
        note: t(
          "Only expenses recorded against a property are included. Business-wide overheads such as salaries are not allocated to properties — see the Profitability Report for the business total.",
          "Hanya perbelanjaan yang direkod untuk sesuatu hartanah dikira. Overhed seluruh perniagaan seperti gaji tidak diagih kepada hartanah — lihat Laporan Keuntungan untuk jumlah perniagaan.",
        ),
      };
    }

    /* ───────────── 6. Expenses ───────────── */
    case "expenses": {
      const cur = expenseBreakdown(data, period);
      const prev = expenseBreakdown(data, a.previous);
      const cats = EXPENSE_CATEGORIES.filter((c) => cur[c] > 0 || prev[c] > 0).sort((x, y) => cur[y] - cur[x]);
      const count = data.expenses.filter((e) => inPeriod(e.date, period)).length;
      const change = pctChange(cur.total, prev.total);
      const months = monthBuckets(period, lang);
      const charts: ChartSpec[] = [
        {
          type: "barlist",
          title: t("Spending by category", "Perbelanjaan mengikut kategori"),
          items: cats
            .filter((c) => cur[c] > 0)
            .map((c) => ({
              key: c,
              label: EXPENSE_CATEGORY[c][lang],
              value: cur[c],
              display: money(cur[c]),
              hint: cur.total > 0 ? percent((cur[c] / cur.total) * 100) : undefined,
              color: "var(--color-series-2)",
            })),
        },
      ];
      if (months.length >= 2) {
        charts.push({
          type: "bars",
          title: t("Total expenses by month", "Jumlah perbelanjaan mengikut bulan"),
          name: t("Expenses", "Perbelanjaan"),
          color: "var(--color-series-2)",
          unit: "money",
          data: months.map((b) => ({ label: b.label, full: b.full, value: expenseBreakdown(data, b.period).total })),
        });
      }
      return {
        columns: [
          { header: t("Category", "Kategori"), kind: "text" },
          { header: t("Amount", "Jumlah"), kind: "money" },
          { header: t("Share", "Bahagian"), kind: "pct" },
          { header: t("Previous period", "Tempoh sebelum"), kind: "money" },
          { header: t("Change", "Perubahan"), kind: "delta" },
        ],
        rows: cats.map((c) => ({ key: c, cells: [EXPENSE_CATEGORY[c][lang], cur[c], cur.total > 0 ? (cur[c] / cur.total) * 100 : 0, prev[c], pctChange(cur[c], prev[c])] })),
        totals: [t("Total", "Jumlah"), cur.total, cur.total > 0 ? 100 : 0, prev.total, change],
        summary: [
          [t("Total expenses", "Jumlah perbelanjaan"), money(cur.total)],
          [t("Entries", "Rekod"), String(count)],
          [t("Largest category", "Kategori terbesar"), cats[0] && cur[cats[0]] > 0 ? EXPENSE_CATEGORY[cats[0]][lang] : "—"],
          [t("vs previous period", "berbanding tempoh sebelum"), change === null ? "—" : `${change > 0 ? "+" : ""}${change.toFixed(1)}%`],
        ],
        charts,
        note:
          data.properties.length === 1 && a.allProperties.length > 1
            ? t("Only expenses recorded against this property are shown. Business-wide overheads are left out.", "Hanya perbelanjaan yang direkod untuk hartanah ini dipaparkan. Overhed seluruh perniagaan tidak termasuk.")
            : t(`Previous period: ${fmtDate(a.previous.from)} – ${fmtDate(a.previous.to)}.`, `Tempoh sebelum: ${fmtDate(a.previous.from)} – ${fmtDate(a.previous.to)}.`),
      };
    }

    /* ───────────── 7. Profitability ───────────── */
    case "profitability": {
      const months = monthBuckets(period, lang);
      const lines = months.map((b) => ({ b, k: kpis(data, b.period) }));
      const k = kpis(data, period);
      const margin = (rev: number, profit: number) => (rev > 0 ? (profit / rev) * 100 : null);
      return {
        columns: [
          { header: t("Month", "Bulan"), kind: "text" },
          { header: t("Income", "Pendapatan"), kind: "money" },
          { header: t("Expenses", "Perbelanjaan"), kind: "money" },
          { header: t("Net operating profit", "Untung operasi bersih"), kind: "money" },
          { header: t("Margin", "Margin"), kind: "pct" },
          { header: t("Net cash flow", "Aliran tunai bersih"), kind: "money" },
        ],
        rows: lines.map((l) => ({ key: l.b.key, cells: [l.b.full, l.k.revenue, l.k.expenses, l.k.netProfit, margin(l.k.revenue, l.k.netProfit), l.k.cash.net] })),
        totals: [t("Total", "Jumlah"), k.revenue, k.expenses, k.netProfit, margin(k.revenue, k.netProfit), k.cash.net],
        summary: [
          [t("Total income", "Jumlah pendapatan"), money(k.revenue)],
          [t("Total expenses", "Jumlah perbelanjaan"), money(k.expenses)],
          [t("Net operating profit", "Untung operasi bersih"), money(k.netProfit)],
          [t("Profit margin", "Margin untung"), k.revenue > 0 ? percent((k.netProfit / k.revenue) * 100, 1) : "—"],
        ],
        charts:
          months.length >= 2
            ? [
                {
                  type: "bars",
                  title: t("Net operating profit by month", "Untung operasi bersih mengikut bulan"),
                  name: t("Net operating profit", "Untung operasi bersih"),
                  color: "#172b4d",
                  unit: "money",
                  data: lines.map((l) => ({ label: l.b.label, full: l.b.full, value: l.k.netProfit })),
                },
              ]
            : [],
        note: t(
          "Net operating profit is an accounting figure: income is recognised on each stay's check-in date. Net cash flow is the money actually received minus the money actually paid out in the same month, so the two columns differ whenever guests pay early or still owe a balance.",
          "Untung operasi bersih ialah angka perakaunan: pendapatan diiktiraf pada tarikh daftar masuk. Aliran tunai bersih ialah wang yang benar-benar diterima tolak wang yang benar-benar dibayar pada bulan yang sama, jadi kedua-dua lajur berbeza apabila tetamu membayar awal atau masih berhutang baki.",
        ),
      };
    }

    /* ───────────── 8. Outstanding payments ───────────── */
    case "outstanding": {
      const guestMap = new Map(a.guests.map((g) => [g.id, g]));
      const propMap = new Map(a.allProperties.map((p) => [p.id, p]));
      const all = outstandingBalances(data).map((r) => ({ ...r, age: diffDays(r.booking.check_in, a.today) }));
      const rows = all.filter((r) => (a.ageing === "all" ? true : a.ageing === "overdue" ? r.age >= 0 : r.age < 0));
      const total = sumBy(rows, (r) => r.summary.outstanding);
      const overdue = rows.filter((r) => r.age >= 0);
      const bands = [
        { key: "upcoming", label: t("Not yet due (stay not started)", "Belum perlu dibayar (belum menginap)"), test: (n: number) => n < 0 },
        { key: "0-7", label: t("0–7 days since check-in", "0–7 hari selepas daftar masuk"), test: (n: number) => n >= 0 && n <= 7 },
        { key: "8-30", label: t("8–30 days since check-in", "8–30 hari selepas daftar masuk"), test: (n: number) => n >= 8 && n <= 30 },
        { key: "31+", label: t("More than 30 days", "Lebih 30 hari"), test: (n: number) => n > 30 },
      ];
      const ageText = (n: number) =>
        n < 0
          ? t(`Stay starts in ${-n} day${n === -1 ? "" : "s"}`, `Menginap dalam ${-n} hari`)
          : n === 0
            ? t("Checks in today", "Daftar masuk hari ini")
            : t(`${n} day${n === 1 ? "" : "s"} since check-in`, `${n} hari selepas daftar masuk`);
      return {
        columns: [
          { header: t("Booking", "Tempahan"), kind: "text" },
          { header: t("Guest", "Tetamu"), kind: "text" },
          { header: t("Property", "Hartanah"), kind: "text" },
          { header: t("Check-in", "Daftar masuk"), kind: "date" },
          { header: t("Booking total", "Jumlah tempahan"), kind: "money" },
          { header: t("Paid", "Dibayar"), kind: "money" },
          { header: t("Outstanding", "Tertunggak"), kind: "money" },
          { header: t("Age", "Usia"), kind: "text" },
        ],
        rows: [...rows]
          .sort((x, y) => y.age - x.age)
          .map((r) => ({
            key: r.booking.id,
            bookingId: r.booking.id,
            cells: [
              r.booking.reference,
              guestMap.get(r.booking.guest_id)?.full_name ?? "—",
              propMap.get(r.booking.property_id)?.name ?? "—",
              r.booking.check_in,
              r.summary.total,
              r.summary.net,
              r.summary.outstanding,
              ageText(r.age),
            ],
          })),
        totals: [t("Total", "Jumlah"), `${rows.length} ${t("bookings", "tempahan")}`, "", "", sumBy(rows, (r) => r.summary.total), sumBy(rows, (r) => r.summary.net), total, ""],
        summary: [
          [t("Total outstanding", "Jumlah tertunggak"), money(total)],
          [t("Bookings with a balance", "Tempahan berbaki"), String(rows.length)],
          [t("Owed after check-in", "Terhutang selepas daftar masuk"), money(sumBy(overdue, (r) => r.summary.outstanding))],
          [t("Oldest balance", "Baki paling lama"), overdue.length ? t(`${Math.max(...overdue.map((r) => r.age))} days`, `${Math.max(...overdue.map((r) => r.age))} hari`) : "—"],
        ],
        charts: [
          {
            type: "barlist",
            title: t("Outstanding balance by age", "Baki tertunggak mengikut usia"),
            items: bands
              .map((b) => {
                const inBand = rows.filter((r) => b.test(r.age));
                const v = sumBy(inBand, (r) => r.summary.outstanding);
                return { key: b.key, label: b.label, value: v, display: money(v), hint: `${inBand.length} ${t("bookings", "tempahan")}`, color: "var(--color-series-1)" };
              })
              .filter((b) => b.value > 0),
          },
        ],
        note: t(
          `Balances as at ${fmtDate(a.today)} on confirmed, checked-in and checked-out bookings, based on payments recorded by your team (verified or not). Pending and cancelled bookings are excluded.`,
          `Baki setakat ${fmtDate(a.today)} bagi tempahan disahkan, daftar masuk dan daftar keluar, berdasarkan bayaran yang direkod oleh pasukan anda (disahkan atau belum). Tempahan belum sah dan dibatalkan tidak termasuk.`,
        ),
      };
    }
  }
}

/** Whether any stored record falls in the report's scope — drives the empty state. */
export function reportIsEmpty(id: ReportId, r: ReportData): boolean {
  if (id === "annual-revenue") return r.rows.every((row) => !row.cells.slice(1, 6).some((c) => typeof c === "number" && c !== 0));
  if (id === "occupancy" || id === "properties") return r.rows.length === 0;
  return r.rows.length === 0 || (id !== "outstanding" && r.rows.every((row) => !row.cells.slice(1).some((c) => typeof c === "number" && c !== 0)));
}
