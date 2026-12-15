"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Coins, MoreHorizontal, Pencil, Plus, Receipt, Search, Trash2 } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { FadeIn } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState, Segmented, Table, Td, Th, Tr } from "@/components/ui/display";
import { Input, Select } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/overlay";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY } from "@/lib/constants";
import { inPeriod } from "@/lib/dates";
import { fmtDate, money, round2 } from "@/lib/format";
import type { Column } from "@/lib/export";
import { exportCsv } from "@/lib/export";
import type { Expense, ExpenseCategory, IncomeEntry } from "@/lib/types";
import { byId, sum } from "@/lib/utils";
import { deleteRow, useApp } from "@/store/app";
import { useCan, usePeriod, usePropertyFilter, useT } from "@/store/hooks";
import { ui } from "@/store/ui";
import { EntryDialog, type EntryKind, type EntryTarget } from "./entry-dialog";
import { ExportMenu } from "./export-menu";
import { usePeriodLabel } from "./period-controls";

type Row = (Expense | IncomeEntry) & { category?: ExpenseCategory; vendor?: string };
const PAGE = 40;
const ALL = "__all__";
const BUSINESS = "__business__";

/** Searchable, filterable list of expenses or other-income entries with add / edit / delete. */
export function LedgerTab({ kind }: { kind: EntryKind }) {
  const t = useT();
  const isExpense = kind === "expense";
  const expenses = useApp((s) => s.expenses);
  const incomes = useApp((s) => s.income_entries);
  const properties = useApp((s) => s.properties);
  const isDemo = useApp((s) => !!s.business?.is_demo);
  const canManage = useCan("finance.manage");
  const globalProperty = usePropertyFilter();
  const { period } = usePeriod();
  const periodLabel = usePeriodLabel();

  const [scope, setScope] = React.useState<"period" | "all">("period");
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<ExpenseCategory | typeof ALL>(ALL);
  const [property, setProperty] = React.useState<string>(globalProperty === "all" ? ALL : globalProperty);
  const [entry, setEntry] = React.useState<EntryTarget | null>(null);

  // Follow the property chosen in the top bar.
  const [seenGlobal, setSeenGlobal] = React.useState(globalProperty);
  if (seenGlobal !== globalProperty) {
    setSeenGlobal(globalProperty);
    setProperty(globalProperty === "all" ? ALL : globalProperty);
  }
  // "Show more" resets whenever the filters change.
  const filterKey = [scope, query, category, property, period.from, period.to].join("|");
  const [paging, setPaging] = React.useState({ key: filterKey, shown: PAGE });
  const limit = paging.key === filterKey ? paging.shown : PAGE;

  const propMap = React.useMemo(() => byId(properties), [properties]);
  const source: readonly Row[] = isExpense ? expenses : incomes;
  const propertyName = React.useCallback(
    (r: Row) => (r.property_id ? (propMap.get(r.property_id)?.name ?? t("Removed property", "Hartanah dipadam")) : t("Business-wide", "Seluruh perniagaan")),
    [propMap, t],
  );

  const rows = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return source
      .filter((r) => scope === "all" || inPeriod(r.date, period))
      .filter((r) => category === ALL || r.category === category)
      .filter((r) => property === ALL || (property === BUSINESS ? r.property_id === null : r.property_id === property))
      .filter((r) => {
        if (!q) return true;
        const hay = [r.description, r.vendor ?? "", propertyName(r), r.category ? `${EXPENSE_CATEGORY[r.category].en} ${EXPENSE_CATEGORY[r.category].ms}` : "", fmtDate(r.date), String(r.amount)]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => (a.date === b.date ? (a.created_at < b.created_at ? 1 : -1) : a.date < b.date ? 1 : -1));
  }, [source, scope, period, category, property, query, propertyName]);

  const total = round2(sum(rows, (r) => r.amount));
  const visible = rows.slice(0, limit);
  const filtered = query.trim() !== "" || category !== ALL || property !== ALL;

  const openNew = () => setEntry(isExpense ? { kind: "expense" } : { kind: "income" });
  const openEdit = (r: Row) => setEntry(isExpense ? { kind: "expense", row: r as Expense } : { kind: "income", row: r as IncomeEntry });
  const remove = (r: Row) =>
    ui.confirm({
      title: isExpense ? t("Delete this expense?", "Padam perbelanjaan ini?") : t("Delete this income entry?", "Padam rekod pendapatan ini?"),
      description: t(
        `${money(r.amount)} on ${fmtDate(r.date)} will be removed and your totals recalculated. This cannot be undone.`,
        `${money(r.amount)} pada ${fmtDate(r.date)} akan dipadam dan jumlah anda dikira semula. Tindakan ini tidak boleh dibatalkan.`,
      ),
      confirmLabel: t("Delete", "Padam"),
      onConfirm: async () => {
        await deleteRow(isExpense ? "expenses" : "income_entries", r.id);
        toast.success(isExpense ? t("Expense deleted", "Perbelanjaan dipadam") : t("Income entry deleted", "Rekod pendapatan dipadam"));
      },
    });

  const csv = () => {
    const columns: Column<Row>[] = [
      { header: t("Date", "Tarikh"), value: (r) => fmtDate(r.date) },
      ...(isExpense ? [{ header: t("Category", "Kategori"), value: (r: Row) => (r.category ? t(EXPENSE_CATEGORY[r.category]) : "") }] : []),
      { header: t("Property", "Hartanah"), value: propertyName },
      ...(isExpense ? [{ header: t("Paid to", "Dibayar kepada"), value: (r: Row) => r.vendor ?? "" }] : []),
      { header: t("Description", "Keterangan"), value: (r) => r.description },
      { header: t("Amount (RM)", "Jumlah (RM)"), value: (r) => r.amount, align: "right" },
    ];
    const name = `${isExpense ? t("Expenses", "Perbelanjaan") : t("Other income", "Pendapatan lain")} ${scope === "all" ? t("all time", "semua") : `${period.from} ${period.to}`}${isDemo ? " demo data" : ""}`;
    exportCsv(name, columns, rows);
  };

  const actions = (r: Row) =>
    canManage ? (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={t("Row actions", "Tindakan baris")}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => openEdit(r)}>
            <Pencil /> {t("Edit", "Sunting")}
          </DropdownMenuItem>
          <DropdownMenuItem tone="danger" onSelect={() => remove(r)}>
            <Trash2 /> {t("Delete", "Padam")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ) : null;

  return (
    <FadeIn>
      <Card>
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-line-soft p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isExpense ? t("Search expenses…", "Cari perbelanjaan…") : t("Search income…", "Cari pendapatan…")}
                aria-label={t("Search", "Cari")}
                className="pl-9"
              />
            </div>
            {isExpense && (
              <Select<ExpenseCategory | typeof ALL>
                aria-label={t("Category", "Kategori")}
                className="sm:w-48"
                value={category}
                onValueChange={setCategory}
                options={[{ value: ALL, label: t("All categories", "Semua kategori") }, ...EXPENSE_CATEGORIES.map((c) => ({ value: c, label: t(EXPENSE_CATEGORY[c]) }))]}
              />
            )}
            <Select
              aria-label={t("Property", "Hartanah")}
              className="sm:w-52"
              value={property}
              onValueChange={setProperty}
              options={[
                { value: ALL, label: t("All properties", "Semua hartanah") },
                { value: BUSINESS, label: t("Business-wide only", "Seluruh perniagaan sahaja") },
                ...properties.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
            <Segmented
              id={`ledger-scope-${kind}`}
              value={scope}
              onChange={setScope}
              options={[
                { value: "period", label: periodLabel },
                { value: "all", label: t("All time", "Semua masa") },
              ]}
            />
          </div>
          <div className="flex items-center gap-2">
            <ExportMenu onCsv={csv} disabled={rows.length === 0} />
            {canManage && (
              <Button onClick={openNew} data-testid={`add-${kind}`}>
                <Plus /> {isExpense ? t("Add expense", "Tambah perbelanjaan") : t("Add income", "Tambah pendapatan")}
              </Button>
            )}
          </div>
        </div>

        {/* Summary strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft bg-canvas/50 px-5 py-3 text-sm sm:px-6">
          <span className="text-muted">
            <span className="tabular font-semibold text-ink" data-testid={`ledger-count-${kind}`}>
              {rows.length}
            </span>{" "}
            {isExpense ? t("expenses", "perbelanjaan") : t("entries", "rekod")}
            {filtered && <span> · {t("filtered", "ditapis")}</span>}
          </span>
          <span className="text-muted">
            {t("Total", "Jumlah")}{" "}
            <span className="tabular ml-1 text-base font-semibold text-ink" data-testid={`ledger-total-${kind}`}>
              {money(total)}
            </span>
          </span>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            icon={isExpense ? Receipt : Coins}
            title={
              filtered || source.length > 0
                ? t("Nothing matches these filters", "Tiada rekod sepadan dengan tapisan ini")
                : isExpense
                  ? t("No expenses recorded yet", "Belum ada perbelanjaan direkodkan")
                  : t("No other income recorded yet", "Belum ada pendapatan lain direkodkan")
            }
            description={
              filtered || source.length > 0
                ? t("Try another period, category or search term.", "Cuba tempoh, kategori atau kata carian lain.")
                : isExpense
                  ? t("Record bills, salaries and supplies to see your real profit.", "Rekod bil, gaji dan bekalan untuk melihat untung sebenar anda.")
                  : t("Record income that does not come from a booking.", "Rekod pendapatan yang bukan daripada tempahan.")
            }
            action={
              filtered ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    setCategory(ALL);
                    setProperty(ALL);
                    setScope("all");
                  }}
                >
                  {t("Clear filters", "Kosongkan tapisan")}
                </Button>
              ) : canManage ? (
                <Button onClick={openNew}>
                  <Plus /> {isExpense ? t("Add expense", "Tambah perbelanjaan") : t("Add income", "Tambah pendapatan")}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block">
              <Table>
                <thead>
                  <tr>
                    <Th>{t("Date", "Tarikh")}</Th>
                    {isExpense && <Th>{t("Category", "Kategori")}</Th>}
                    <Th>{t("Property", "Hartanah")}</Th>
                    <Th>{t("Description", "Keterangan")}</Th>
                    <Th className="text-right">{t("Amount", "Jumlah")}</Th>
                    {canManage && <Th className="w-12" />}
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence initial={false}>
                    {visible.map((r) => (
                      <motion.tr
                        key={r.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="transition-colors duration-150 hover:bg-royal-50/40 last:[&>td]:border-b-0"
                      >
                        <Td className="tabular whitespace-nowrap text-ink-2">{fmtDate(r.date)}</Td>
                        {isExpense && <Td>{r.category && <Badge tone="neutral">{t(EXPENSE_CATEGORY[r.category])}</Badge>}</Td>}
                        <Td className="whitespace-nowrap">
                          {r.property_id ? <span className="text-ink-2">{propertyName(r)}</span> : <span className="text-muted">{propertyName(r)}</span>}
                        </Td>
                        <Td className="max-w-[360px]">
                          <p className="truncate text-ink">{r.description || <span className="text-faint">—</span>}</p>
                          {r.vendor && <p className="truncate text-xs text-muted">{r.vendor}</p>}
                        </Td>
                        <Td className="tabular whitespace-nowrap text-right font-semibold">{money(r.amount)}</Td>
                        {canManage && <Td className="text-right">{actions(r)}</Td>}
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
                <tfoot>
                  <Tr>
                    <Td colSpan={isExpense ? 4 : 3} className="bg-canvas/60 font-semibold">
                      {t("Total", "Jumlah")}
                    </Td>
                    <Td className="tabular bg-canvas/60 text-right font-semibold">{money(total)}</Td>
                    {canManage && <Td className="bg-canvas/60" />}
                  </Tr>
                </tfoot>
              </Table>
            </div>

            {/* Mobile cards */}
            <ul className="divide-y divide-line-soft md:hidden">
              {visible.map((r) => (
                <li key={r.id} className="flex items-start gap-3 px-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{r.description || (r.category ? t(EXPENSE_CATEGORY[r.category]) : "—")}</p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      <span className="tabular">{fmtDate(r.date)}</span> · {propertyName(r)}
                      {r.vendor ? ` · ${r.vendor}` : ""}
                    </p>
                    {r.category && (
                      <Badge tone="neutral" className="mt-1.5">
                        {t(EXPENSE_CATEGORY[r.category])}
                      </Badge>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="tabular text-sm font-semibold text-ink">{money(r.amount)}</span>
                    {actions(r)}
                  </div>
                </li>
              ))}
            </ul>

            {rows.length > limit && (
              <div className="border-t border-line-soft p-3 text-center">
                <Button variant="ghost" size="sm" onClick={() => setPaging({ key: filterKey, shown: limit + PAGE })}>
                  {t(`Show ${Math.min(PAGE, rows.length - limit)} more`, `Tunjuk ${Math.min(PAGE, rows.length - limit)} lagi`)}
                  <span className="text-muted">
                    · {limit} / {rows.length}
                  </span>
                </Button>
              </div>
            )}
          </>
        )}
      </Card>
      <EntryDialog target={entry} onClose={() => setEntry(null)} />
    </FadeIn>
  );
}
