import { expenseBreakdown, kpis, type Dataset } from "@/lib/calc/finance";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY } from "@/lib/constants";
import { exportCsv, exportPdf, type Column } from "@/lib/export";
import { fmtMonth, fmtRange, money, pctChange, round2 } from "@/lib/format";
import type { Business, Lang, Period, PeriodPreset } from "@/lib/types";

interface Line {
  section: string;
  item: string;
  current: number;
  previous: number;
  /** Totals and results are printed in the "Item" column without a section prefix */
  total?: boolean;
}

export interface FinancialReportArgs {
  data: Dataset;
  period: Period;
  previous: Period;
  preset: PeriodPreset;
  propertyName: string;
  business: Pick<Business, "name" | "is_demo">;
  lang: Lang;
}

const tr = (lang: Lang) => (en: string, ms: string) => (lang === "ms" ? ms : en);

/** Statement lines for the period: income, expenses, profit, then cash flow. All figures come from lib/calc/finance. */
function build({ data, period, previous, lang }: FinancialReportArgs): Line[] {
  const t = tr(lang);
  const k = kpis(data, period);
  const p = kpis(data, previous);
  const e = expenseBreakdown(data, period);
  const pe = expenseBreakdown(data, previous);
  const inc = t("Income", "Pendapatan");
  const exp = t("Expenses", "Perbelanjaan");
  const cash = t("Cash flow", "Aliran tunai");
  const res = t("Result", "Keputusan");
  const gross = (x: typeof k) => round2(x.income.accommodation + x.income.cleaning + x.income.extras);
  return [
    { section: inc, item: t("Accommodation revenue", "Hasil penginapan"), current: k.income.accommodation, previous: p.income.accommodation },
    { section: inc, item: t("Cleaning fees", "Caj pembersihan"), current: k.income.cleaning, previous: p.income.cleaning },
    { section: inc, item: t("Additional guest charges", "Caj tambahan tetamu"), current: k.income.extras, previous: p.income.extras },
    { section: inc, item: t("Gross revenue", "Hasil kasar"), current: gross(k), previous: gross(p), total: true },
    { section: inc, item: t("Other income", "Pendapatan lain"), current: k.income.other, previous: p.income.other },
    { section: inc, item: t("Total income", "Jumlah pendapatan"), current: k.revenue, previous: p.revenue, total: true },
    ...EXPENSE_CATEGORIES.filter((c) => e[c] > 0 || pe[c] > 0).map((c) => ({ section: exp, item: EXPENSE_CATEGORY[c][lang], current: e[c], previous: pe[c] })),
    { section: exp, item: t("Total expenses", "Jumlah perbelanjaan"), current: e.total, previous: pe.total, total: true },
    { section: res, item: t("Net operating profit (accounting)", "Untung operasi bersih (perakaunan)"), current: k.netProfit, previous: p.netProfit, total: true },
    { section: cash, item: t("Payments received", "Bayaran diterima"), current: k.cash.received, previous: p.cash.received },
    { section: cash, item: t("Other income received", "Pendapatan lain diterima"), current: k.cash.otherIncome, previous: p.cash.otherIncome },
    { section: cash, item: t("Refunds paid", "Bayaran balik dibuat"), current: k.cash.refunds, previous: p.cash.refunds },
    { section: cash, item: t("Expenses paid", "Perbelanjaan dibayar"), current: k.cash.expenses, previous: p.cash.expenses },
    { section: cash, item: t("Net cash flow", "Aliran tunai bersih"), current: k.cash.net, previous: p.cash.net, total: true },
  ];
}

function titleFor({ preset, period, lang }: FinancialReportArgs): string {
  const t = tr(lang);
  if (preset === "month") return `${t("Monthly financial report", "Laporan kewangan bulanan")} ${fmtMonth(period.from, lang, true)}`;
  if (preset === "year") return `${t("Annual financial report", "Laporan kewangan tahunan")} ${period.from.slice(0, 4)}`;
  return t("Financial report", "Laporan kewangan");
}

const change = (l: Line) => {
  const c = pctChange(l.current, l.previous);
  return c === null ? "-" : `${c > 0 ? "+" : ""}${c.toFixed(1)}%`;
};

export function financialReportCsv(args: FinancialReportArgs) {
  const t = tr(args.lang);
  const columns: Column<Line>[] = [
    { header: t("Section", "Bahagian"), value: (l) => l.section },
    { header: t("Item", "Perkara"), value: (l) => l.item },
    { header: `${fmtRange(args.period.from, args.period.to)} (RM)`, value: (l) => l.current, align: "right" },
    { header: `${fmtRange(args.previous.from, args.previous.to)} (RM)`, value: (l) => l.previous, align: "right" },
    { header: t("Change (%)", "Perubahan (%)"), value: (l) => { const c = pctChange(l.current, l.previous); return c === null ? "" : Math.round(c * 10) / 10; }, align: "right" },
  ];
  exportCsv(`${titleFor(args)} ${args.period.from} ${args.period.to} ${args.propertyName}${args.business.is_demo ? " demo data" : ""}`, columns, build(args));
}

export async function financialReportPdf(args: FinancialReportArgs) {
  const t = tr(args.lang);
  const lines = build(args);
  const k = kpis(args.data, args.period);
  const columns: Column<Line>[] = [
    { header: t("Section", "Bahagian"), value: (l) => (l.total ? "" : l.section) },
    { header: t("Item", "Perkara"), value: (l) => (l.total ? l.item.toUpperCase() : l.item) },
    { header: t("This period", "Tempoh ini"), value: (l) => money(l.current), align: "right" },
    { header: t("Previous period", "Tempoh sebelum"), value: (l) => money(l.previous), align: "right" },
    { header: t("Change", "Perubahan"), value: change, align: "right" },
  ];
  await exportPdf({
    title: titleFor(args),
    subtitle: `${fmtRange(args.period.from, args.period.to)} · ${args.propertyName} · ${t("compared with", "berbanding")} ${fmtRange(args.previous.from, args.previous.to)}`,
    business: args.business,
    columns,
    rows: lines,
    summary: [
      [t("Total income", "Jumlah pendapatan"), money(k.revenue)],
      [t("Total expenses", "Jumlah perbelanjaan"), money(k.expenses)],
      [t("Net operating profit", "Untung operasi bersih"), money(k.netProfit)],
      [t("Net cash flow", "Aliran tunai bersih"), money(k.cash.net)],
    ],
    note: t(
      "Accounting profit recognises each booking's value on its check-in date and expenses on their own date. Cash flow counts money actually received and paid out in the period, by payment date. The two differ when guests pay before their stay or still owe a balance. Payments are as recorded by your team and may include unverified entries.",
      "Untung perakaunan mengiktiraf nilai setiap tempahan pada tarikh daftar masuk dan perbelanjaan pada tarikhnya sendiri. Aliran tunai mengira wang yang benar-benar diterima dan dibayar dalam tempoh ini, mengikut tarikh bayaran. Kedua-duanya berbeza apabila tetamu membayar sebelum menginap atau masih berhutang baki. Bayaran adalah seperti yang direkodkan oleh pasukan anda dan mungkin termasuk rekod yang belum disahkan.",
    ),
  });
}
