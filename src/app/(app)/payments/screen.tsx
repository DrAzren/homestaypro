"use client";

import { ArrowDownLeft, Banknote, CircleDollarSign, Download, HandCoins, Info, Plus, ReceiptText, Search, ShieldAlert, ShieldCheck, Undo2, Wallet, X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { KpiCard } from "@/components/kpi-card";
import { FadeIn, ProgressBar, Stagger } from "@/components/motion";
import { BookingPickerDialog } from "@/components/payments/booking-picker";
import { OutstandingList, urgencyOf, type OutstandingItem } from "@/components/payments/outstanding-list";
import { PaymentTable, signedAmount, type PaymentRow } from "@/components/payments/payment-table";
import { PRESET_LABEL } from "@/components/shell/topbar";
import { Button } from "@/components/ui/button";
import { Card, DemoTag, EmptyState, PageHeader, Skeleton, Tabs } from "@/components/ui/display";
import { Input, Select } from "@/components/ui/form";
import { paymentsByBooking, paymentSummary } from "@/lib/calc/bookings";
import { outstandingBalances } from "@/lib/calc/finance";
import { PAYMENT_METHOD, PAYMENT_METHODS, PAYMENT_TYPE, PAYMENT_TYPES, REVENUE_STATUSES } from "@/lib/constants";
import { inPeriod, today } from "@/lib/dates";
import { exportCsv } from "@/lib/export";
import { fmtDate, fmtRange, money, pctChange, percent, round2 } from "@/lib/format";
import type { Payment, PaymentMethod, PaymentType } from "@/lib/types";
import { byId } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useCan, usePeriod, useScopedDataset, useT } from "@/store/hooks";
import { ui } from "@/store/ui";

type Tab = "all" | "outstanding" | "unverified";
const TABS: Tab[] = ["all", "outstanding", "unverified"];
const PAGE = 50;

export function PaymentsScreen() {
  return (
    <React.Suspense fallback={<PaymentsSkeleton />}>
      <PaymentsInner />
    </React.Suspense>
  );
}

function PaymentsSkeleton() {
  return (
    <div aria-busy="true">
      <Skeleton className="mb-2 h-8 w-44" />
      <Skeleton className="mb-6 h-4 w-80" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-32 rounded-[18px]" />
        ))}
      </div>
      <Skeleton className="mt-4 h-96 rounded-[18px]" />
    </div>
  );
}

function PaymentsInner() {
  const t = useT();
  const data = useScopedDataset();
  const guests = useApp((s) => s.guests);
  const properties = useApp((s) => s.properties);
  const isDemo = useApp((s) => s.mode === "demo");
  const canManage = useCan("payments.manage");
  const canVerify = useCan("payments.verify");
  const { preset, period, previous } = usePeriod();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get("tab");
  const tab: Tab = TABS.includes(raw as Tab) ? (raw as Tab) : "all";

  const [picker, setPicker] = React.useState<"payment" | "refund" | null>(null);
  const [query, setQuery] = React.useState("");
  const [type, setType] = React.useState<PaymentType | "any">("any");
  const [method, setMethod] = React.useState<PaymentMethod | "any">("any");
  const [verified, setVerified] = React.useState<"any" | "yes" | "no">("any");
  const [page, setPage] = React.useState({ key: "", limit: PAGE });

  const now = today();
  const periodLabel = preset === "custom" ? fmtRange(period.from, period.to) : t(PRESET_LABEL[preset]);

  const setTab = (next: Tab) => {
    const sp = new URLSearchParams(window.location.search);
    if (next === "all") sp.delete("tab");
    else sp.set("tab", next);
    const qs = sp.toString();
    window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
  };

  const guestMap = React.useMemo(() => byId(guests), [guests]);
  const propMap = React.useMemo(() => byId(properties), [properties]);
  const bookingMap = React.useMemo(() => byId(data.bookings), [data.bookings]);

  /* ── Figures, all derived from stored bookings and payments ── */
  const figures = React.useMemo(() => {
    const pays = paymentsByBooking(data.payments);
    let bookingValue = 0;
    let paid = 0;
    let owedInPeriod = 0;
    let count = 0;
    for (const b of data.bookings) {
      if (!REVENUE_STATUSES.includes(b.status) || !inPeriod(b.check_in, period)) continue;
      const s = paymentSummary(b, pays.get(b.id) ?? []);
      bookingValue += b.total_amount;
      paid += s.net;
      owedInPeriod += s.outstanding;
      count++;
    }
    const cash = (p: { from: string; to: string }) => {
      let received = 0;
      let refunds = 0;
      let refundCount = 0;
      for (const x of data.payments) {
        if (!inPeriod(x.paid_at, p)) continue;
        if (x.type === "refund") {
          refunds += x.amount;
          refundCount++;
        } else received += x.amount;
      }
      return { received: round2(received), refunds: round2(refunds), refundCount };
    };
    const unverifiedRows = data.payments.filter((p) => !p.verified);
    return {
      bookingValue: round2(bookingValue),
      paid: round2(paid),
      owedInPeriod: round2(owedInPeriod),
      count,
      now: cash(period),
      before: cash(previous),
      unverifiedCount: unverifiedRows.length,
      unverifiedAmount: round2(unverifiedRows.reduce((s, p) => s + (p.type === "refund" ? 0 : p.amount), 0)),
    };
  }, [data, period, previous]);

  const outstanding = React.useMemo<OutstandingItem[]>(() => {
    return outstandingBalances(data)
      .map((row) => ({
        ...row,
        urgency: urgencyOf(row, now, t),
        guest: guestMap.get(row.booking.guest_id),
        property: propMap.get(row.booking.property_id),
      }))
      .sort((a, b) => {
        if (a.urgency.rank !== b.urgency.rank) return a.urgency.rank - b.urgency.rank;
        // Overdue: longest wait first. Upcoming: soonest arrival first.
        return a.urgency.rank === 0 ? b.urgency.days - a.urgency.days : a.urgency.days - b.urgency.days;
      });
  }, [data, now, t, guestMap, propMap]);
  const outstandingTotal = round2(outstanding.reduce((s, r) => s + r.summary.outstanding, 0));
  const overdue = outstanding.filter((r) => r.urgency.rank === 0);
  const overdueTotal = round2(overdue.reduce((s, r) => s + r.summary.outstanding, 0));

  /* ── Rows for the two payment lists ── */
  const toRow = React.useCallback(
    (payment: Payment): PaymentRow => {
      const booking = bookingMap.get(payment.booking_id);
      return { payment, booking, guest: booking ? guestMap.get(booking.guest_id) : undefined, property: booking ? propMap.get(booking.property_id) : undefined };
    },
    [bookingMap, guestMap, propMap],
  );

  const baseRows = React.useMemo(() => {
    const source = tab === "unverified" ? data.payments.filter((p) => !p.verified) : data.payments.filter((p) => inPeriod(p.paid_at, period));
    return source.map(toRow).sort((a, b) => {
      const ka = a.payment.paid_at + a.payment.created_at;
      const kb = b.payment.paid_at + b.payment.created_at;
      return ka < kb ? 1 : -1;
    });
  }, [data.payments, tab, period, toRow]);

  const rows = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return baseRows.filter(({ payment: p, booking, guest, property }) => {
      if (type !== "any" && p.type !== type) return false;
      if (method !== "any" && p.method !== method) return false;
      if (tab === "all" && verified !== "any" && p.verified !== (verified === "yes")) return false;
      if (!q) return true;
      return `${booking?.reference ?? ""} ${guest?.full_name ?? ""} ${property?.name ?? ""} ${p.reference}`.toLowerCase().includes(q);
    });
  }, [baseRows, query, type, method, verified, tab]);

  // Paging restarts whenever the tab or the filters change.
  const pageKey = `${tab}|${query}|${type}|${method}|${verified}`;
  const limit = page.key === pageKey ? page.limit : PAGE;
  const visible = rows.slice(0, limit);
  const filtering = !!query.trim() || type !== "any" || method !== "any" || (tab === "all" && verified !== "any");
  const clearFilters = () => {
    setQuery("");
    setType("any");
    setMethod("any");
    setVerified("any");
  };
  const listTotals = React.useMemo(() => {
    let received = 0;
    let refunded = 0;
    for (const r of rows) {
      if (r.payment.type === "refund") refunded += r.payment.amount;
      else received += r.payment.amount;
    }
    return { received: round2(received), refunded: round2(refunded), net: round2(received - refunded) };
  }, [rows]);

  const exportRows = () => {
    exportCsv<PaymentRow>(
      tab === "unverified" ? t("Unverified payments", "Bayaran belum disahkan") : `${t("Payments", "Bayaran")} ${fmtRange(period.from, period.to)}`,
      [
        { header: t("Date", "Tarikh"), value: (r) => fmtDate(r.payment.paid_at) },
        { header: t("Booking", "Tempahan"), value: (r) => r.booking?.reference ?? "" },
        { header: t("Guest", "Tetamu"), value: (r) => r.guest?.full_name ?? "" },
        { header: t("Property", "Hartanah"), value: (r) => r.property?.name ?? "" },
        { header: t("Type", "Jenis"), value: (r) => t(PAYMENT_TYPE[r.payment.type]) },
        { header: t("Method", "Kaedah"), value: (r) => t(PAYMENT_METHOD[r.payment.method]) },
        { header: t("Transaction reference", "Rujukan transaksi"), value: (r) => r.payment.reference },
        { header: t("Amount (RM)", "Jumlah (RM)"), value: (r) => signedAmount(r.payment).toFixed(2) },
        { header: t("Verification", "Pengesahan"), value: (r) => (r.payment.verified ? t("Verified", "Disahkan") : t("Unverified", "Belum disahkan")) },
        { header: t("Verified by", "Disahkan oleh"), value: (r) => r.payment.verified_by ?? "" },
        { header: t("Notes", "Nota"), value: (r) => r.payment.notes },
      ],
      rows,
    );
    toast.success(t("Payments exported", "Bayaran dieksport"), { description: t(`${rows.length} rows`, `${rows.length} baris`) });
  };

  const collectedPct = figures.bookingValue > 0 ? Math.min(100, (figures.paid / figures.bookingValue) * 100) : 0;

  const filters = (
    <div className="flex flex-col gap-3 border-b border-line-soft p-4 sm:p-5 xl:flex-row xl:items-center">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Search guest, booking or transaction reference…", "Cari tetamu, tempahan atau rujukan transaksi…")}
          aria-label={t("Search payments", "Cari bayaran")}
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
      <div className={`grid grid-cols-2 gap-2 xl:flex ${tab === "all" ? "sm:grid-cols-3" : ""}`}>
        <Select<PaymentType | "any">
          value={type}
          onValueChange={setType}
          aria-label={t("Type", "Jenis")}
          className="xl:w-44"
          options={[{ value: "any", label: t("All types", "Semua jenis") }, ...PAYMENT_TYPES.map((p) => ({ value: p, label: t(PAYMENT_TYPE[p]) }))]}
        />
        <Select<PaymentMethod | "any">
          value={method}
          onValueChange={setMethod}
          aria-label={t("Method", "Kaedah")}
          className="xl:w-44"
          options={[{ value: "any", label: t("All methods", "Semua kaedah") }, ...PAYMENT_METHODS.map((m) => ({ value: m, label: t(PAYMENT_METHOD[m]) }))]}
        />
        {tab === "all" && (
          <Select<"any" | "yes" | "no">
            value={verified}
            onValueChange={setVerified}
            aria-label={t("Verification", "Pengesahan")}
            className="col-span-2 sm:col-span-1 xl:w-44"
            options={[
              { value: "any", label: t("Any verification", "Semua pengesahan") },
              { value: "yes", label: t("Verified", "Disahkan") },
              { value: "no", label: t("Unverified", "Belum disahkan") },
            ]}
          />
        )}
      </div>
      <Button variant="secondary" onClick={exportRows} disabled={rows.length === 0}>
        <Download /> {t("Export CSV", "Eksport CSV")}
      </Button>
    </div>
  );

  const listFooter = (
    <div className="flex flex-col gap-3 border-t border-line-soft px-5 py-3.5 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <span className="tabular flex flex-wrap gap-x-4 gap-y-1" data-testid="list-totals">
        <span>
          {t("Received", "Diterima")} <strong className="font-semibold text-ink">{money(listTotals.received)}</strong>
        </span>
        <span>
          {t("Refunded", "Dipulangkan")} <strong className="font-semibold text-ink">{money(-listTotals.refunded)}</strong>
        </span>
        <span>
          {t("Net", "Bersih")} <strong className="font-semibold text-ink">{money(listTotals.net)}</strong>
        </span>
      </span>
      <span className="flex items-center gap-3">
        <span className="tabular">{t(`Showing ${visible.length} of ${rows.length}`, `Memaparkan ${visible.length} daripada ${rows.length}`)}</span>
        {rows.length > visible.length && (
          <Button variant="soft" size="sm" onClick={() => setPage({ key: pageKey, limit: limit + PAGE })}>
            {t("Show more", "Papar lagi")}
          </Button>
        )}
      </span>
    </div>
  );

  const noMatch = (
    <EmptyState
      icon={Search}
      title={t("No payments match", "Tiada bayaran sepadan")}
      description={t("Try a different search, or clear the filters.", "Cuba carian lain, atau kosongkan penapis.")}
      action={
        <Button variant="secondary" onClick={clearFilters}>
          {t("Clear filters", "Kosongkan penapis")}
        </Button>
      }
    />
  );

  return (
    <div>
      <FadeIn>
        <PageHeader
          title={
            <span className="flex flex-wrap items-center gap-3">
              {t("Payments", "Bayaran")}
              {isDemo && <DemoTag>{t("Demo data", "Data demo")}</DemoTag>}
            </span>
          }
          subtitle={t("Deposits, balances and refunds recorded against your bookings.", "Deposit, baki dan bayaran balik yang direkod untuk tempahan anda.")}
          actions={
            canManage ? (
              <>
                <Button variant="secondary" onClick={() => setPicker("refund")}>
                  <Undo2 /> {t("Record refund", "Rekod bayaran balik")}
                </Button>
                <Button onClick={() => setPicker("payment")}>
                  <Plus /> {t("Record payment", "Rekod bayaran")}
                </Button>
              </>
            ) : undefined
          }
        />
      </FadeIn>

      <Stagger className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          label={t("Total Booking Amount", "Jumlah Nilai Tempahan")}
          value={figures.bookingValue}
          format={(n) => money(n, { decimals: false })}
          icon={ReceiptText}
          tint="navy"
          caption={t(`${figures.count} booking${figures.count === 1 ? "" : "s"} · ${periodLabel}`, `${figures.count} tempahan · ${periodLabel}`)}
          info={t("Value of confirmed, in-house and completed bookings checking in during the period.", "Nilai tempahan yang disahkan, sedang menginap dan selesai yang daftar masuk dalam tempoh ini.")}
        />
        <KpiCard
          label={t("Total Paid", "Jumlah Dibayar")}
          value={figures.paid}
          format={(n) => money(n, { decimals: false })}
          icon={HandCoins}
          tint="success"
          caption={t(`${percent(collectedPct)} of those bookings`, `${percent(collectedPct)} daripada tempahan itu`)}
          info={t("Payments recorded for those bookings, minus refunds — whenever the money was received.", "Bayaran yang direkod untuk tempahan tersebut, tolak bayaran balik — tidak kira bila wang diterima.")}
        />
        <KpiCard
          label={t("Outstanding Balance", "Baki Tertunggak")}
          value={figures.owedInPeriod}
          format={(n) => money(n, { decimals: false })}
          icon={Wallet}
          tint="warning"
          caption={t(`${money(outstandingTotal, { decimals: false })} across all dates`, `${money(outstandingTotal, { decimals: false })} semua tarikh`)}
          info={t("Total booking amount minus total paid, for the same bookings.", "Jumlah nilai tempahan tolak jumlah dibayar, untuk tempahan yang sama.")}
          onClick={() => setTab("outstanding")}
        />
        <KpiCard
          label={t("Received", "Diterima")}
          value={figures.now.received}
          format={(n) => money(n, { decimals: false })}
          icon={ArrowDownLeft}
          delta={pctChange(figures.now.received, figures.before.received)}
          caption={periodLabel}
          info={t("Money recorded by payment date in the period, before refunds. This is cash in, not booking value.", "Wang yang direkod mengikut tarikh bayaran dalam tempoh ini, sebelum bayaran balik. Ini wang masuk, bukan nilai tempahan.")}
        />
        <KpiCard
          label={t("Refunds", "Bayaran Balik")}
          value={figures.now.refunds}
          format={(n) => money(n, { decimals: false })}
          icon={Undo2}
          tint="danger"
          caption={t(`${figures.now.refundCount} refund${figures.now.refundCount === 1 ? "" : "s"} · ${periodLabel}`, `${figures.now.refundCount} bayaran balik · ${periodLabel}`)}
        />
        <KpiCard
          label={t("Awaiting Verification", "Menunggu Pengesahan")}
          value={figures.unverifiedCount}
          format={(n) => String(Math.round(n))}
          icon={ShieldAlert}
          tint="violet"
          caption={t(`${money(figures.unverifiedAmount, { decimals: false })} to confirm`, `${money(figures.unverifiedAmount, { decimals: false })} untuk disahkan`)}
          info={t("Recorded payments nobody authorised has confirmed yet.", "Bayaran direkod yang belum disahkan oleh pengguna yang diberi kuasa.")}
          onClick={() => setTab("unverified")}
        />
      </Stagger>

      {/* Collection progress + honesty note */}
      <FadeIn delay={0.1} className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="p-5 sm:p-6 lg:col-span-2">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-[15px] font-semibold tracking-tight text-ink">{t("Collected so far", "Kutipan setakat ini")}</h3>
            <span className="tabular text-lg font-semibold text-ink">{percent(collectedPct)}</span>
          </div>
          <p className="mt-0.5 text-[13px] text-muted">{t(`Bookings checking in · ${periodLabel}`, `Tempahan daftar masuk · ${periodLabel}`)}</p>
          <ProgressBar value={collectedPct} color="var(--color-success)" className="mt-4 h-2.5" label={t("Share of booking value paid", "Bahagian nilai tempahan yang dibayar")} />
          <div className="tabular mt-3 flex flex-wrap justify-between gap-x-4 gap-y-1 text-[13px]">
            <span className="text-muted">
              {t("Paid", "Dibayar")} <strong className="font-semibold text-ink">{money(figures.paid)}</strong>
            </span>
            <span className="text-muted">
              {t("Outstanding", "Tertunggak")} <strong className="font-semibold text-danger-ink">{money(figures.owedInPeriod)}</strong>
            </span>
          </div>
        </Card>
        <Card className="flex items-start gap-3.5 p-5 sm:p-6 lg:col-span-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-royal-50 text-royal">
            <Info className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold tracking-tight text-ink">{t("These are records, not bank confirmations", "Ini ialah rekod, bukan pengesahan bank")}</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              {t(
                "HomestayPro stores the payments your team enters. It is not connected to a payment gateway or to your bank, so it does not collect money online or check that a transfer arrived. A payment shows as Verified only after an owner or admin confirms it — and the record keeps the name of whoever did.",
                "HomestayPro menyimpan bayaran yang dimasukkan oleh pasukan anda. Ia tidak disambungkan kepada gerbang pembayaran atau bank anda, jadi ia tidak mengutip wang dalam talian atau menyemak sama ada pindahan telah diterima. Bayaran dipaparkan sebagai Disahkan hanya selepas pemilik atau admin mengesahkannya — dan rekod menyimpan nama orang yang mengesahkan.",
              )}
            </p>
          </div>
        </Card>
      </FadeIn>

      <FadeIn delay={0.16} className="mt-4">
        <Card>
          <div className="px-3 pt-2 sm:px-4">
            <Tabs<Tab>
              id="payments"
              value={tab}
              onChange={setTab}
              className="border-b-0"
              tabs={[
                { value: "all", label: t("Payment history", "Sejarah bayaran") },
                { value: "outstanding", label: t("Outstanding", "Tertunggak"), count: outstanding.length },
                { value: "unverified", label: t("Unverified", "Belum disahkan"), count: figures.unverifiedCount },
              ]}
            />
          </div>
          <div className="border-t border-line" />

          {tab === "outstanding" ? (
            outstanding.length === 0 ? (
              <EmptyState
                icon={CircleDollarSign}
                title={t("Every booking is paid up", "Semua tempahan telah dibayar")}
                description={t("Balances on confirmed, in-house and completed stays will be listed here.", "Baki untuk penginapan yang disahkan, sedang menginap dan selesai akan disenaraikan di sini.")}
              />
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line-soft px-5 py-4 text-[13px] sm:px-6" data-testid="outstanding-summary">
                  <span className="text-muted">
                    {t("Total outstanding", "Jumlah tertunggak")} <strong className="tabular ml-1 text-[15px] font-semibold text-ink">{money(outstandingTotal)}</strong>
                  </span>
                  <span className="text-muted">
                    {t("Overdue (guest has left)", "Tertunggak (tetamu telah keluar)")}{" "}
                    <strong className={`tabular ml-1 text-[15px] font-semibold ${overdueTotal > 0 ? "text-danger-ink" : "text-ink"}`}>{money(overdueTotal)}</strong>
                    <span className="ml-1.5">· {overdue.length}</span>
                  </span>
                  <span className="text-xs text-muted sm:ml-auto">{t("As of today, all dates. Most urgent first.", "Setakat hari ini, semua tarikh. Paling mendesak dahulu.")}</span>
                </div>
                <OutstandingList items={outstanding} />
              </>
            )
          ) : (
            <>
              {tab === "unverified" && (
                <p className="flex items-start gap-2 border-b border-line-soft bg-warning-soft/50 px-5 py-3 text-[13px] leading-relaxed text-warning-ink sm:px-6">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                  {canVerify
                    ? t(
                        "Check each amount against your bank or cash on hand, then mark it verified. All unverified records are listed, whatever the period.",
                        "Semak setiap jumlah dengan bank atau tunai di tangan anda, kemudian tandakan sebagai disahkan. Semua rekod belum disahkan disenaraikan, tanpa mengira tempoh.",
                      )
                    : t(
                        "Only an owner or admin can verify payments. All unverified records are listed, whatever the period.",
                        "Hanya pemilik atau admin boleh mengesahkan bayaran. Semua rekod belum disahkan disenaraikan, tanpa mengira tempoh.",
                      )}
                </p>
              )}
              {baseRows.length === 0 ? (
                tab === "unverified" ? (
                  <EmptyState
                    icon={ShieldCheck}
                    title={t("Nothing waiting for verification", "Tiada yang menunggu pengesahan")}
                    description={t("Every recorded payment has been confirmed by an authorised user.", "Setiap bayaran yang direkod telah disahkan oleh pengguna yang diberi kuasa.")}
                  />
                ) : (
                  <EmptyState
                    icon={Banknote}
                    title={t("No payments in this period", "Tiada bayaran dalam tempoh ini")}
                    description={t(`Nothing was recorded for ${fmtRange(period.from, period.to)}. Change the period in the top bar, or record a payment.`, `Tiada rekod untuk ${fmtRange(period.from, period.to)}. Tukar tempoh di bar atas, atau rekod bayaran.`)}
                    action={
                      canManage ? (
                        <Button onClick={() => setPicker("payment")}>
                          <Plus /> {t("Record payment", "Rekod bayaran")}
                        </Button>
                      ) : undefined
                    }
                  />
                )
              ) : (
                <>
                  {filters}
                  {rows.length === 0 ? (
                    noMatch
                  ) : (
                    <>
                      <PaymentTable rows={visible} />
                      {listFooter}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </Card>
        {tab === "all" && (
          <p className="mt-3 px-1 text-xs text-muted">
            {t(`Payment history shows records dated ${fmtRange(period.from, period.to)}${filtering ? ", filtered" : ""}.`, `Sejarah bayaran memaparkan rekod bertarikh ${fmtRange(period.from, period.to)}${filtering ? ", ditapis" : ""}.`)}
          </p>
        )}
      </FadeIn>

      <BookingPickerDialog
        mode={picker}
        onClose={() => setPicker(null)}
        onPick={(b) => {
          const refund = picker === "refund";
          setPicker(null);
          ui.recordPayment(b.id, refund ? { refund: true } : {});
        }}
      />
    </div>
  );
}
