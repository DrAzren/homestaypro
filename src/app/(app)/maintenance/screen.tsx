"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarDays,
  CheckCircle2,
  CircleDot,
  Flame,
  Hammer,
  HardHat,
  MoreHorizontal,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Trash2,
  UserRound,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { IssueStatusBadge, PRIORITY_RANK, PriorityBadge, PriorityTile } from "@/components/maintenance/badges";
import { IssueFormDialog } from "@/components/maintenance/issue-form";
import { IssueSheet } from "@/components/maintenance/issue-sheet";
import { ResolveDialog } from "@/components/maintenance/resolve-dialog";
import { CountUp, EASE, FadeIn, Stagger, StaggerItem } from "@/components/motion";
import { PRESET_LABEL } from "@/components/shell/topbar";
import { Button } from "@/components/ui/button";
import { Badge, DemoTag, EmptyState, PageHeader, Segmented, Tabs } from "@/components/ui/display";
import { Input, Select } from "@/components/ui/form";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/overlay";
import { ISSUE_PRIORITIES, ISSUE_PRIORITY, ISSUE_STATUS } from "@/lib/constants";
import { errorText } from "@/lib/data/adapter";
import { diffDays, inPeriod, today } from "@/lib/dates";
import { fmtDate, fmtRange, money } from "@/lib/format";
import type { ID, IssuePriority, IssueStatus, MaintenanceIssue, Property } from "@/lib/types";
import { byId, cn, sum } from "@/lib/utils";
import { deleteRow, updateRow, useApp } from "@/store/app";
import { useCan, useLang, usePeriod, usePropertyFilter, useT } from "@/store/hooks";
import { ui } from "@/store/ui";

type StatusFilter = "active" | "all" | IssueStatus;
type View = "issues" | "history";

const STATUS_ORDER: Record<IssueStatus, number> = { open: 0, in_progress: 1, resolved: 2 };
const STATUS_DOT: Record<IssueStatus, string> = { open: "bg-danger", in_progress: "bg-royal", resolved: "bg-success" };

export function MaintenanceScreen() {
  const t = useT();
  const lang = useLang();
  const isDemo = useApp((s) => s.mode === "demo");
  const issues = useApp((s) => s.maintenance_issues);
  const properties = useApp((s) => s.properties);
  const propertyFilter = usePropertyFilter();
  const { preset, period } = usePeriod();
  const canManage = useCan("maintenance.manage");
  const canReport = useCan("maintenance.report");

  const [view, setView] = React.useState<View>("issues");
  const [status, setStatus] = React.useState<StatusFilter>("active");
  const [priority, setPriority] = React.useState<"all" | IssuePriority>("all");
  const [query, setQuery] = React.useState("");
  const [openId, setOpenId] = React.useState<ID | null>(null);
  const [form, setForm] = React.useState<{ id?: ID; propertyId?: ID } | null>(null);
  const [resolveId, setResolveId] = React.useState<ID | null>(null);
  const [busyId, setBusyId] = React.useState<ID | null>(null);

  const now = today();
  const propMap = React.useMemo(() => byId(properties), [properties]);
  const scoped = React.useMemo(
    () => issues.filter((m) => propertyFilter === "all" || m.property_id === propertyFilter),
    [issues, propertyFilter],
  );

  const counts = React.useMemo(
    () => ({
      open: scoped.filter((m) => m.status === "open").length,
      in_progress: scoped.filter((m) => m.status === "in_progress").length,
      resolved: scoped.filter((m) => m.status === "resolved").length,
    }),
    [scoped],
  );
  const unresolved = scoped.filter((m) => m.status !== "resolved");
  const urgent = unresolved.filter((m) => m.priority === "urgent").length;
  const estimated = sum(unresolved, (m) => m.estimated_cost);
  const spent = sum(
    scoped.filter((m) => m.status === "resolved" && m.resolved_at && inPeriod(m.resolved_at, period)),
    (m) => m.actual_cost,
  );
  const periodLabel = preset === "custom" ? fmtRange(period.from, period.to) : t(PRESET_LABEL[preset]);

  const list = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return scoped
      .filter((m) => (status === "all" ? true : status === "active" ? m.status !== "resolved" : m.status === status))
      .filter((m) => priority === "all" || m.priority === priority)
      .filter((m) => !q || `${m.title} ${m.description} ${m.assignee} ${propMap.get(m.property_id)?.name ?? ""}`.toLowerCase().includes(q))
      .sort((a, b) => {
        const ar = a.status === "resolved";
        const br = b.status === "resolved";
        if (ar !== br) return ar ? 1 : -1; // unresolved first
        if (ar) return (b.resolved_at ?? "").localeCompare(a.resolved_at ?? "");
        // Most pressing first: priority, then work not yet started, then newest.
        return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority] || STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.reported_at.localeCompare(a.reported_at);
      });
  }, [scoped, status, priority, query, propMap]);

  /* ── Actions ── */
  const setIssueStatus = async (issue: MaintenanceIssue, next: "open" | "in_progress") => {
    setBusyId(issue.id);
    try {
      await updateRow("maintenance_issues", issue.id, { status: next, resolved_at: null });
      if (issue.status === "resolved") {
        toast.success(t("Issue reopened", "Isu dibuka semula"), {
          description: issue.expense_id
            ? t("The expense already recorded for it stays in Expenses.", "Perbelanjaan yang telah direkodkan kekal dalam Perbelanjaan.")
            : undefined,
        });
      } else toast.success(next === "in_progress" ? t("Marked as in progress", "Ditanda sedang dibaiki") : t("Moved back to Open", "Dikembalikan ke Dibuka"));
    } catch (err) {
      toast.error(errorText(err, lang));
    } finally {
      setBusyId(null);
    }
  };

  const remove = (issue: MaintenanceIssue) =>
    ui.confirm({
      title: t("Delete this issue?", "Padam isu ini?"),
      description: t(
        `"${issue.title}" and its photos will be removed from the maintenance history.${issue.expense_id ? " The expense recorded for it stays in Expenses." : ""}`,
        `"${issue.title}" dan gambarnya akan dibuang daripada sejarah penyelenggaraan.${issue.expense_id ? " Perbelanjaan yang direkodkan kekal dalam Perbelanjaan." : ""}`,
      ),
      confirmLabel: t("Delete issue", "Padam isu"),
      onConfirm: async () => {
        await deleteRow("maintenance_issues", issue.id);
        setOpenId((id) => (id === issue.id ? null : id));
        toast.success(t("Issue deleted", "Isu dipadam"));
      },
    });

  const edit = (issue: MaintenanceIssue) => setForm({ id: issue.id });
  const resolve = (issue: MaintenanceIssue) => setResolveId(issue.id);

  const stats: { key: string; label: string; icon: LucideIcon; tint: string; value: number; format?: (n: number) => string; hint?: string }[] = [
    { key: "open", label: t("Open", "Dibuka"), icon: CircleDot, tint: "bg-danger-soft text-danger", value: counts.open },
    { key: "progress", label: t("In progress", "Sedang dibaiki"), icon: Hammer, tint: "bg-royal-50 text-royal", value: counts.in_progress },
    { key: "urgent", label: t("Urgent, unresolved", "Segera, belum selesai"), icon: Flame, tint: "bg-warning-soft text-warning-ink", value: urgent },
    ...(canManage
      ? [
          { key: "est", label: t("Estimated cost, unresolved", "Anggaran kos, belum selesai"), icon: Wallet, tint: "bg-navy/8 text-navy", value: estimated, format: (n: number) => money(n, { decimals: false }) },
          { key: "spent", label: t("Actual spend", "Belanja sebenar"), icon: Receipt, tint: "bg-success-soft text-success", value: spent, format: (n: number) => money(n, { decimals: false }), hint: periodLabel },
        ]
      : []),
  ];

  const filtersActive = status !== "active" || priority !== "all" || query.trim() !== "";

  return (
    <div>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {t("Maintenance", "Penyelenggaraan")}
            {isDemo && <DemoTag>{t("Demo data", "Data demo")}</DemoTag>}
          </span>
        }
        subtitle={t("Report problems, track repairs and keep a history for every property.", "Lapor masalah, pantau pembaikan dan simpan sejarah setiap hartanah.")}
        actions={
          canReport && (
            <Button onClick={() => setForm({})}>
              <Plus /> {t("Report issue", "Lapor isu")}
            </Button>
          )
        }
      />

      {/* Summary */}
      <Stagger className={cn("grid grid-cols-2 gap-3 sm:gap-4", canManage ? "md:grid-cols-3 xl:grid-cols-5" : "md:grid-cols-3")}>
        {stats.map((s) => (
          <StaggerItem key={s.key} className={cn(s.key === "spent" && "col-span-2 md:col-span-2 xl:col-span-1")}>
            <div className="card h-full p-4 sm:p-5">
              <span className={cn("flex size-10 items-center justify-center rounded-[12px]", s.tint)}>
                <s.icon className="size-[18px]" />
              </span>
              <p className="mt-3.5 text-[13px] font-medium leading-snug text-muted">{s.label}</p>
              <p className="mt-1 text-[22px] font-semibold leading-tight tracking-tight text-ink sm:text-[26px]">
                <CountUp value={s.value} format={s.format} />
              </p>
              {s.hint && <p className="tabular mt-1 text-xs text-muted">{s.hint}</p>}
            </div>
          </StaggerItem>
        ))}
      </Stagger>

      <FadeIn delay={0.1} className="mt-6">
        <Tabs<View>
          id="maintenance-view"
          value={view}
          onChange={setView}
          tabs={[
            { value: "issues", label: t("Issues", "Isu"), count: unresolved.length },
            { value: "history", label: t("History by property", "Sejarah mengikut hartanah") },
          ]}
        />
      </FadeIn>

      <AnimatePresence mode="wait" initial={false}>
        {view === "issues" ? (
          <motion.div key="issues" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25, ease: EASE }}>
            {/* Filters */}
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <Segmented<StatusFilter>
                id="maintenance-status"
                value={status}
                onChange={setStatus}
                options={[
                  { value: "active", label: <>{t("Unresolved", "Belum selesai")} <Count n={counts.open + counts.in_progress} /></> },
                  { value: "open", label: <>{t(ISSUE_STATUS.open)} <Count n={counts.open} /></> },
                  { value: "in_progress", label: <>{t(ISSUE_STATUS.in_progress)} <Count n={counts.in_progress} /></> },
                  { value: "resolved", label: <>{t(ISSUE_STATUS.resolved)} <Count n={counts.resolved} /></> },
                  { value: "all", label: t("All", "Semua") },
                ]}
              />
              <Select
                className="w-44"
                aria-label={t("Filter by priority", "Tapis mengikut keutamaan")}
                value={priority}
                onValueChange={setPriority}
                options={[
                  { value: "all", label: t("All priorities", "Semua keutamaan") },
                  ...ISSUE_PRIORITIES.slice().reverse().map((p) => ({ value: p, label: t(ISSUE_PRIORITY[p]) })),
                ]}
              />
              <div className="relative min-w-48 flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="pl-9"
                  placeholder={t("Search issues…", "Cari isu…")}
                  aria-label={t("Search issues", "Cari isu")}
                />
              </div>
            </div>

            {/* List */}
            <div className="card mt-4 overflow-hidden">
              {list.length === 0 ? (
                scoped.length === 0 ? (
                  <EmptyState
                    icon={Wrench}
                    title={t("No maintenance issues", "Tiada isu penyelenggaraan")}
                    description={t("When something breaks, report it here so nothing is forgotten.", "Apabila ada kerosakan, laporkan di sini supaya tiada yang terlupa.")}
                    action={
                      canReport && (
                        <Button onClick={() => setForm({})}>
                          <Plus /> {t("Report issue", "Lapor isu")}
                        </Button>
                      )
                    }
                  />
                ) : (
                  <EmptyState
                    icon={filtersActive ? Search : CheckCircle2}
                    title={filtersActive ? t("No issues match", "Tiada isu yang sepadan") : t("Everything is fixed", "Semua telah dibaiki")}
                    description={
                      filtersActive
                        ? t("Try a different status, priority or search.", "Cuba status, keutamaan atau carian lain.")
                        : t("There are no unresolved issues. Resolved ones are under the Resolved filter.", "Tiada isu belum selesai. Yang selesai ada di bawah tapisan Selesai.")
                    }
                    action={
                      filtersActive && (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setStatus("active");
                            setPriority("all");
                            setQuery("");
                          }}
                        >
                          {t("Clear filters", "Kosongkan tapisan")}
                        </Button>
                      )
                    }
                  />
                )
              ) : (
                <ul className="divide-y divide-line-soft">
                  <AnimatePresence initial={false}>
                    {list.map((issue) => (
                      <IssueRow
                        key={issue.id}
                        issue={issue}
                        property={propMap.get(issue.property_id)}
                        now={now}
                        canManage={canManage}
                        busy={busyId === issue.id}
                        onOpen={() => setOpenId(issue.id)}
                        onEdit={() => edit(issue)}
                        onStart={() => setIssueStatus(issue, "in_progress")}
                        onBackToOpen={() => setIssueStatus(issue, "open")}
                        onResolve={() => resolve(issue)}
                        onDelete={() => remove(issue)}
                      />
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div key="history" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25, ease: EASE }}>
            <PropertyHistory
              properties={properties.filter((p) => propertyFilter === "all" || p.id === propertyFilter)}
              issues={scoped}
              now={now}
              canManage={canManage}
              canReport={canReport}
              onOpen={setOpenId}
              onReport={(propertyId) => setForm({ propertyId })}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <IssueSheet
        issueId={openId}
        onClose={() => setOpenId(null)}
        busy={!!openId && busyId === openId}
        onEdit={edit}
        onStart={(i) => setIssueStatus(i, "in_progress")}
        onResolve={resolve}
        onReopen={(i) => setIssueStatus(i, "open")}
        onDelete={remove}
      />
      <IssueFormDialog open={!!form} onOpenChange={(o) => !o && setForm(null)} issueId={form?.id} defaultPropertyId={form?.propertyId} />
      <ResolveDialog issueId={resolveId} onClose={() => setResolveId(null)} />
    </div>
  );
}

function Count({ n }: { n: number }) {
  return <span className="tabular rounded-full bg-navy/[0.07] px-1.5 text-[11px]">{n}</span>;
}

/* ───────────────────────────── Issue row ───────────────────────────── */

function IssueRow({
  issue,
  property,
  now,
  canManage,
  busy,
  onOpen,
  onEdit,
  onStart,
  onBackToOpen,
  onResolve,
  onDelete,
}: {
  issue: MaintenanceIssue;
  property: Property | undefined;
  now: string;
  canManage: boolean;
  busy: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onStart: () => void;
  onBackToOpen: () => void;
  onResolve: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const resolved = issue.status === "resolved";
  const days = Math.max(0, diffDays(issue.reported_at, issue.resolved_at ?? now));
  return (
    <motion.li
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.25, ease: EASE }}
      className={cn("group relative flex items-start gap-3.5 px-4 py-4 transition-colors duration-150 hover:bg-royal-50/40 sm:px-6", busy && "pointer-events-none opacity-60")}
    >
      <PriorityTile priority={issue.priority} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <button
            type="button"
            onClick={onOpen}
            className={cn("text-left text-[15px] font-semibold leading-snug text-ink outline-none after:absolute after:inset-0 hover:text-royal focus-visible:underline", resolved && "text-ink-2")}
          >
            {issue.title}
          </button>
          <IssueStatusBadge status={issue.status} />
          <PriorityBadge priority={issue.priority} />
          {issue.expense_id && canManage && (
            <Badge tone="success" className="gap-1">
              <Receipt className="size-3" /> {t("Expense recorded", "Perbelanjaan direkod")}
            </Badge>
          )}
        </div>
        {issue.description && <p className="mt-1 line-clamp-1 text-[13px] text-muted">{issue.description}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span className="font-medium text-ink-2">{property?.name ?? "—"}</span>
          <span className="tabular inline-flex items-center gap-1">
            <CalendarDays className="size-3.5" />
            {fmtDate(issue.reported_at)}
            <span className="text-faint">·</span>
            {resolved ? t(`fixed in ${days}d`, `dibaiki dalam ${days}h`) : t(`open ${days}d`, `dibuka ${days}h`)}
          </span>
          <span className="inline-flex items-center gap-1">
            {issue.assignee ? <HardHat className="size-3.5" /> : <UserRound className="size-3.5" />}
            {issue.assignee || t("Not assigned", "Belum ditugaskan")}
          </span>
        </div>
      </div>

      {canManage && (
        <div className="hidden shrink-0 text-right sm:block">
          <p className="tabular text-sm font-semibold text-ink">{resolved ? money(issue.actual_cost) : issue.estimated_cost > 0 ? money(issue.estimated_cost) : "—"}</p>
          <p className="text-[11px] text-muted">{resolved ? t("actual", "sebenar") : t("estimated", "anggaran")}</p>
        </div>
      )}

      {canManage && (
        <div className="relative z-10 flex shrink-0 items-center gap-1">
          {!resolved && (
            <Button variant="soft" size="sm" className="hidden md:inline-flex" onClick={onResolve}>
              <CheckCircle2 /> {t("Resolve", "Selesaikan")}
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={t(`Actions for ${issue.title}`, `Tindakan untuk ${issue.title}`)}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil /> {t("Edit", "Sunting")}
              </DropdownMenuItem>
              {issue.status === "open" && (
                <DropdownMenuItem onSelect={onStart}>
                  <Hammer /> {t("Start work", "Mula kerja")}
                </DropdownMenuItem>
              )}
              {issue.status === "in_progress" && (
                <DropdownMenuItem onSelect={onBackToOpen}>
                  <RotateCcw /> {t("Move back to Open", "Kembali ke Dibuka")}
                </DropdownMenuItem>
              )}
              {!resolved ? (
                <DropdownMenuItem onSelect={onResolve}>
                  <CheckCircle2 /> {t("Resolve…", "Selesaikan…")}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={onBackToOpen}>
                  <RotateCcw /> {t("Reopen", "Buka semula")}
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem tone="danger" onSelect={onDelete}>
                <Trash2 /> {t("Delete", "Padam")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </motion.li>
  );
}

/* ─────────────────────── History grouped by property ─────────────────────── */

function PropertyHistory({
  properties,
  issues,
  now,
  canManage,
  canReport,
  onOpen,
  onReport,
}: {
  properties: Property[];
  issues: MaintenanceIssue[];
  now: string;
  canManage: boolean;
  canReport: boolean;
  onOpen: (id: ID) => void;
  onReport: (propertyId: ID) => void;
}) {
  const t = useT();
  if (properties.length === 0) {
    return (
      <div className="card mt-4">
        <EmptyState icon={Wrench} title={t("No properties yet", "Belum ada hartanah")} description={t("Add a property to start its maintenance history.", "Tambah hartanah untuk memulakan sejarah penyelenggaraannya.")} />
      </div>
    );
  }
  return (
    <Stagger className="mt-4 grid gap-4 xl:grid-cols-2 2xl:grid-cols-3">
      {properties.map((property) => {
        const own = issues.filter((m) => m.property_id === property.id).sort((a, b) => b.reported_at.localeCompare(a.reported_at));
        const openCount = own.filter((m) => m.status !== "resolved").length;
        const spend = sum(own, (m) => m.actual_cost);
        const pending = sum(
          own.filter((m) => m.status !== "resolved"),
          (m) => m.estimated_cost,
        );
        return (
          <StaggerItem key={property.id}>
            <section className="card h-full overflow-hidden" aria-label={property.name}>
              <header className="flex items-center gap-3.5 border-b border-line-soft p-5">
                <div className="size-14 shrink-0 overflow-hidden rounded-2xl bg-royal-50">
                  {property.photos[0] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={property.photos[0]} alt="" className="size-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-[15px] font-semibold text-ink">{property.name}</h3>
                  <p className="truncate text-[13px] text-muted">
                    {property.city}, {property.state}
                  </p>
                </div>
                {canReport && (
                  <Button variant="soft" size="sm" onClick={() => onReport(property.id)}>
                    <Plus /> {t("Report", "Lapor")}
                  </Button>
                )}
              </header>

              <div className={cn("grid divide-x divide-line-soft border-b border-line-soft text-center", canManage ? "grid-cols-4" : "grid-cols-2")}>
                <Stat label={t("Issues", "Isu")} value={String(own.length)} />
                <Stat label={t("Unresolved", "Belum selesai")} value={String(openCount)} tone={openCount ? "warn" : undefined} />
                {canManage && (
                  <>
                    <Stat label={t("Total spend", "Jumlah belanja")} value={money(spend, { decimals: false })} />
                    <Stat label={t("Est. pending", "Anggaran")} value={pending > 0 ? money(pending, { decimals: false }) : "—"} />
                  </>
                )}
              </div>

              {own.length === 0 ? (
                <p className="flex items-center gap-2 px-5 py-8 text-sm text-muted">
                  <CheckCircle2 className="size-4 text-success" />
                  {t("No issues recorded for this property.", "Tiada isu direkodkan untuk hartanah ini.")}
                </p>
              ) : (
                <ol className="scroll-thin relative max-h-[420px] overflow-y-auto px-5 py-4">
                  {own.map((issue, i) => {
                    const days = Math.max(0, diffDays(issue.reported_at, issue.resolved_at ?? now));
                    return (
                      <li key={issue.id} className="relative flex gap-3.5 pb-5 last:pb-0">
                        {i < own.length - 1 && <span aria-hidden className="absolute left-[5px] top-4 h-full w-px bg-line" />}
                        <span aria-hidden className={cn("relative mt-1.5 size-[11px] shrink-0 rounded-full ring-4 ring-surface", STATUS_DOT[issue.status])} />
                        <button
                          type="button"
                          onClick={() => onOpen(issue.id)}
                          className="-mx-2 -my-1 min-w-0 flex-1 rounded-[12px] px-2 py-1 text-left outline-none transition-colors hover:bg-canvas focus-visible:bg-canvas focus-visible:ring-2 focus-visible:ring-royal/30"
                        >
                          <span className="flex items-start justify-between gap-3">
                            <span className="text-sm font-medium leading-snug text-ink">{issue.title}</span>
                            {canManage && (
                              <span className="tabular shrink-0 text-sm font-semibold text-ink">
                                {issue.status === "resolved" ? money(issue.actual_cost) : issue.estimated_cost > 0 ? `~${money(issue.estimated_cost, { decimals: false })}` : ""}
                              </span>
                            )}
                          </span>
                          <span className="tabular mt-0.5 block text-xs text-muted">
                            {fmtDate(issue.reported_at)}
                            {issue.resolved_at ? ` → ${fmtDate(issue.resolved_at)} · ${t(`${days}d to fix`, `${days}h untuk baiki`)}` : ` · ${t(`open ${days}d`, `dibuka ${days}h`)}`}
                          </span>
                          <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <IssueStatusBadge status={issue.status} />
                            <PriorityBadge priority={issue.priority} />
                            {issue.assignee && <span className="truncate text-xs text-muted">{issue.assignee}</span>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </StaggerItem>
        );
      })}
    </Stagger>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "warn" }) {
  return (
    <div className="px-2 py-3">
      <p className={cn("tabular text-[15px] font-semibold", tone === "warn" ? "text-warning-ink" : "text-ink")}>{value}</p>
      <p className="mt-0.5 text-[11px] font-medium text-muted">{label}</p>
    </div>
  );
}
