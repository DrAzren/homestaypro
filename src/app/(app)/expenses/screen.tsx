"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { EntryDialog, type EntryTarget } from "@/components/finance/entry-dialog";
import { ExportMenu } from "@/components/finance/export-menu";
import { financialReportCsv, financialReportPdf } from "@/components/finance/financial-report";
import { LedgerTab } from "@/components/finance/ledger-tab";
import { FinanceOverview } from "@/components/finance/overview-tab";
import { PeriodControls } from "@/components/finance/period-controls";
import { EASE } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { DemoTag, PageHeader, Skeleton, Tabs } from "@/components/ui/display";
import { inPeriod } from "@/lib/dates";
import { useApp } from "@/store/app";
import { useCan, useLang, usePeriod, usePropertyFilter, useScopedDataset, useT } from "@/store/hooks";

type Tab = "overview" | "expenses" | "income";
const TABS: Tab[] = ["overview", "expenses", "income"];

function Finance() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get("tab");
  const tab: Tab = TABS.includes(raw as Tab) ? (raw as Tab) : "overview";
  const data = useScopedDataset();
  const business = useApp((s) => s.business);
  const properties = useApp((s) => s.properties);
  const propertyFilter = usePropertyFilter();
  const { period, previous, preset } = usePeriod();
  const canManage = useCan("finance.manage");
  const [entry, setEntry] = React.useState<EntryTarget | null>(null);

  const setTab = (next: Tab) => {
    const q = new URLSearchParams(params.toString());
    if (next === "overview") q.delete("tab");
    else q.set("tab", next);
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };

  const expenseCount = data.expenses.filter((e) => inPeriod(e.date, period)).length;
  const incomeCount = data.income_entries.filter((e) => inPeriod(e.date, period)).length;
  const propertyName = propertyFilter === "all" ? t("All properties", "Semua hartanah") : (properties.find((p) => p.id === propertyFilter)?.name ?? "");
  const reportArgs = { data, period, previous, preset, propertyName, business: business ?? { name: "", is_demo: false }, lang };

  return (
    <div>
      <PageHeader
        className="sm:flex-col sm:items-start 2xl:flex-row 2xl:items-end"
        title={
          <span className="flex flex-wrap items-center gap-3">
            {t("Expenses & Finance", "Perbelanjaan & Kewangan")}
            {business?.is_demo && <DemoTag>{t("Demo data", "Data demo")}</DemoTag>}
          </span>
        }
        subtitle={t("Income, expenses, profit and cash flow for your homestay business.", "Pendapatan, perbelanjaan, untung dan aliran tunai perniagaan homestay anda.")}
        actions={
          <>
            {/* Phones already show the period selector in the top bar. */}
            <PeriodControls id="finance-period" className="hidden sm:flex" />
            <ExportMenu label={t("Financial report", "Laporan kewangan")} onCsv={() => financialReportCsv(reportArgs)} onPdf={() => financialReportPdf(reportArgs)} />
            {canManage && tab === "overview" && (
              <Button onClick={() => setEntry({ kind: "expense" })} data-testid="add-expense-header">
                <Plus /> {t("Add expense", "Tambah perbelanjaan")}
              </Button>
            )}
          </>
        }
      />

      <Tabs<Tab>
        id="finance-tabs"
        value={tab}
        onChange={setTab}
        className="mb-5"
        tabs={[
          { value: "overview", label: t("Overview", "Ringkasan") },
          { value: "expenses", label: t("Expenses", "Perbelanjaan"), count: expenseCount },
          { value: "income", label: t("Other income", "Pendapatan lain"), count: incomeCount },
        ]}
      />

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.24, ease: EASE }}>
          {tab === "overview" && <FinanceOverview onAddExpense={canManage ? () => setEntry({ kind: "expense" }) : undefined} />}
          {tab === "expenses" && <LedgerTab kind="expense" />}
          {tab === "income" && <LedgerTab kind="income" />}
        </motion.div>
      </AnimatePresence>

      <EntryDialog target={entry} onClose={() => setEntry(null)} />
    </div>
  );
}

function Loading() {
  return (
    <div aria-busy>
      <Skeleton className="mb-3 h-8 w-64" />
      <Skeleton className="mb-6 h-4 w-96 max-w-full" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-36 rounded-[18px]" />
        ))}
      </div>
      <Skeleton className="mt-4 h-80 rounded-[18px]" />
    </div>
  );
}

export function ExpensesScreen() {
  return (
    <React.Suspense fallback={<Loading />}>
      <Finance />
    </React.Suspense>
  );
}
