"use client";

import { Check, CreditCard, FlaskConical, Receipt, Sparkles } from "lucide-react";
import * as React from "react";
import { useResetOn } from "@/components/ui/use-last";
import { toast } from "sonner";
import { ProgressBar } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Badge, DemoTag, EmptyState, Table, Td, Th, Tr } from "@/components/ui/display";
import { Dialog } from "@/components/ui/overlay";
import { errorText } from "@/lib/data/adapter";
import { fmtDate, money } from "@/lib/format";
import { PLANS, type Plan } from "@/lib/permissions";
import type { PlanId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { saveBusiness, useApp } from "@/store/app";
import { useLang, useT } from "@/store/hooks";
import { Notice, Section } from "./section";

const ORDER: PlanId[] = ["free", "pro", "business"];

type CheckoutState = { phase: "review" } | { phase: "working" } | { phase: "not_connected" } | { phase: "error"; message: string };

function PlanDialog({ plan, onClose }: { plan: Plan | null; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const mode = useApp((s) => s.mode);
  const current = useApp((s) => s.business?.plan ?? "free");
  const propertyCount = useApp((s) => s.properties.length);
  const [state, setState] = React.useState<CheckoutState>({ phase: "review" });

  useResetOn(plan, (plan) => {
    if (plan) setState({ phase: "review" });
  });

  if (!plan) return null;
  const upgrade = ORDER.indexOf(plan.id) > ORDER.indexOf(current);
  const tooManyProperties = propertyCount > plan.maxProperties;

  const previewInDemo = async () => {
    setState({ phase: "working" });
    try {
      await saveBusiness({ plan: plan.id });
      toast.success(t(`Demo is now previewing the ${plan.name} plan. No payment was made.`, `Demo kini mempratonton pelan ${plan.name}. Tiada bayaran dibuat.`));
      onClose();
    } catch (e) {
      setState({ phase: "error", message: errorText(e, lang) });
    }
  };

  const startCheckout = async () => {
    setState({ phase: "working" });
    try {
      const res = await fetch("/api/billing/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan: plan.id }) });
      const body = (await res.json().catch(() => ({}))) as { url?: string };
      if (res.ok && body.url) {
        window.location.assign(body.url);
        return;
      }
      setState({ phase: "not_connected" });
    } catch {
      setState({ phase: "error", message: t("Couldn't reach the server. Nothing was charged.", "Tidak dapat menghubungi pelayan. Tiada caj dikenakan.") });
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={upgrade ? t(`Upgrade to ${plan.name}`, `Naik taraf ke ${plan.name}`) : t(`Switch to ${plan.name}`, `Tukar ke ${plan.name}`)}
      description={plan.price > 0 ? t(`${money(plan.price)} per month`, `${money(plan.price)} sebulan`) : t("Free", "Percuma")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {state.phase === "not_connected" ? t("Close", "Tutup") : t("Cancel", "Batal")}
          </Button>
          {!tooManyProperties && state.phase !== "not_connected" && (
            mode === "demo" ? (
              <Button onClick={previewInDemo} loading={state.phase === "working"}>
                <FlaskConical className="size-4" />
                {t(`Preview ${plan.name} in demo`, `Pratonton ${plan.name} dalam demo`)}
              </Button>
            ) : (
              <Button onClick={startCheckout} loading={state.phase === "working"}>
                {t("Continue to payment", "Teruskan ke pembayaran")}
              </Button>
            )
          )}
        </>
      }
    >
      <div className="space-y-4">
        <ul className="space-y-2">
          {plan.bullets.map((b) => (
            <li key={b.en} className="flex items-start gap-2.5 text-sm text-ink-2">
              <Check className="mt-0.5 size-4 shrink-0 text-success" strokeWidth={2.5} />
              {t(b.en, b.ms)}
            </li>
          ))}
        </ul>
        {tooManyProperties ? (
          <Notice tone="warning">
            {t(
              `You have ${propertyCount} properties and ${plan.name} allows ${plan.maxProperties}. Remove or transfer ${propertyCount - plan.maxProperties} before switching.`,
              `Anda mempunyai ${propertyCount} hartanah dan ${plan.name} membenarkan ${plan.maxProperties}. Buang ${propertyCount - plan.maxProperties} sebelum menukar pelan.`,
            )}
          </Notice>
        ) : state.phase === "not_connected" ? (
          <Notice tone="warning">
            <p className="font-semibold">{t("Online payment isn't connected yet.", "Pembayaran dalam talian belum disambungkan.")}</p>
            <p className="mt-1">
              {t(
                "No charge was made and your plan has not changed. Plans can be changed once a payment gateway is connected to this HomestayPro installation.",
                "Tiada caj dikenakan dan pelan anda tidak berubah. Pelan boleh ditukar setelah gerbang pembayaran disambungkan kepada pemasangan HomestayPro ini.",
              )}
            </p>
          </Notice>
        ) : state.phase === "error" ? (
          <Notice tone="warning">{state.message}</Notice>
        ) : mode === "demo" ? (
          <Notice>
            {t(
              "This is the demo account, so there is nothing to pay. Previewing only switches which features the demo shows — it is not a purchase.",
              "Ini akaun demo, jadi tiada apa yang perlu dibayar. Pratonton hanya menukar ciri yang dipaparkan dalam demo — ia bukan pembelian.",
            )}
          </Notice>
        ) : (
          <Notice>
            {t(
              "You'll be taken to the payment provider's secure page. Your plan changes only after the provider confirms the payment.",
              "Anda akan dibawa ke halaman selamat pembekal pembayaran. Pelan anda berubah hanya selepas pembekal mengesahkan bayaran.",
            )}
          </Notice>
        )}
      </div>
    </Dialog>
  );
}

export function SubscriptionTab() {
  const t = useT();
  const business = useApp((s) => s.business);
  const mode = useApp((s) => s.mode);
  const properties = useApp((s) => s.properties.length);
  const staff = useApp((s) => s.staff.filter((x) => x.active).length);
  const invoices = useApp((s) => s.invoices);
  const [chosen, setChosen] = React.useState<Plan | null>(null);
  if (!business) return null;
  const plan = PLANS[business.plan];
  const sorted = [...invoices].sort((a, b) => (a.date < b.date ? 1 : -1));

  return (
    <>
      <Section
        title={
          <>
            {t("Current plan", "Pelan semasa")} {mode === "demo" && <DemoTag />}
          </>
        }
      >
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="rounded-2xl bg-gradient-to-br from-navy to-[#24427a] p-5 text-white">
            <p className="text-[13px] text-white/70">{t("You are on", "Anda menggunakan")}</p>
            <p className="mt-1 flex items-center gap-2 text-2xl font-semibold tracking-tight">
              <Sparkles className="size-5 text-[#9db6ff]" />
              {plan.name}
            </p>
            <p className="tabular mt-3 text-[28px] font-semibold leading-none">
              {plan.price > 0 ? money(plan.price) : t("Free", "Percuma")}
              {plan.price > 0 && <span className="ml-1 text-sm font-normal text-white/70">/ {t("month", "bulan")}</span>}
            </p>
            <p className="mt-4 text-[13px] leading-relaxed text-white/75">
              {mode === "demo"
                ? t("Demo account — nothing is billed.", "Akaun demo — tiada bil dikenakan.")
                : t("Billing is not connected yet, so nothing is charged.", "Bil belum disambungkan, jadi tiada caj dikenakan.")}
            </p>
          </div>
          <div className="space-y-5">
            <div>
              <div className="mb-1.5 flex items-baseline justify-between text-sm">
                <span className="font-medium text-ink">{t("Properties", "Hartanah")}</span>
                <span className="tabular text-muted">
                  {properties} / {plan.maxProperties}
                </span>
              </div>
              <ProgressBar value={Math.min(100, (properties / plan.maxProperties) * 100)} color={properties >= plan.maxProperties ? "var(--color-warning)" : undefined} label={t("Properties used", "Hartanah digunakan")} />
              {properties >= plan.maxProperties && plan.id !== "business" && (
                <p className="mt-1.5 text-xs text-warning-ink">{t("You've reached this plan's limit.", "Anda telah mencapai had pelan ini.")}</p>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {[
                { k: t("Active staff", "Pekerja aktif"), v: plan.features.includes("staff") ? String(staff) : t("Not included", "Tidak termasuk") },
                { k: t("Homa AI", "Homa AI"), v: plan.features.includes("homa") ? t("Included", "Termasuk") : t("Not included", "Tidak termasuk") },
                { k: t("PDF reports", "Laporan PDF"), v: plan.features.includes("pdf_reports") ? t("Included", "Termasuk") : t("Not included", "Tidak termasuk") },
                { k: t("Housekeeping & maintenance", "Pembersihan & penyelenggaraan"), v: plan.features.includes("housekeeping") ? t("Included", "Termasuk") : t("Not included", "Tidak termasuk") },
              ].map((r) => (
                <div key={r.k} className="rounded-2xl bg-canvas px-4 py-3">
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">{r.k}</dt>
                  <dd className="mt-0.5 font-medium text-ink">{r.v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </Section>

      <Section title={t("Plans", "Pelan")} description={t("Prices in Malaysian Ringgit, per month.", "Harga dalam Ringgit Malaysia, sebulan.")}>
        <div className="grid gap-4 lg:grid-cols-3">
          {ORDER.map((id) => {
            const p = PLANS[id];
            const isCurrent = id === business.plan;
            const upgrade = ORDER.indexOf(id) > ORDER.indexOf(business.plan);
            return (
              <div key={id} className={cn("relative flex flex-col rounded-[18px] border p-5 transition-shadow duration-300", isCurrent ? "border-royal bg-royal-50/50 shadow-[0_0_0_3px_rgb(65_105_225/0.1)]" : "border-line hover:shadow-[var(--shadow-card)]")}>
                {isCurrent && (
                  <Badge tone="royal" className="absolute right-4 top-4">
                    {t("Current", "Semasa")}
                  </Badge>
                )}
                <p className="text-sm font-semibold text-ink">{p.name}</p>
                <p className="tabular mt-2 text-[26px] font-semibold leading-none tracking-tight text-ink">
                  {money(p.price, { decimals: p.price > 0 })}
                  <span className="ml-1 text-[13px] font-normal text-muted">/ {t("month", "bulan")}</span>
                </p>
                <ul className="mt-4 flex-1 space-y-2">
                  {p.bullets.map((b) => (
                    <li key={b.en} className="flex items-start gap-2 text-[13px] text-ink-2">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-success" strokeWidth={2.5} />
                      {t(b.en, b.ms)}
                    </li>
                  ))}
                </ul>
                <Button className="mt-5 w-full" variant={isCurrent ? "secondary" : upgrade ? "primary" : "secondary"} disabled={isCurrent} onClick={() => setChosen(p)}>
                  {isCurrent ? t("Current plan", "Pelan semasa") : upgrade ? t(`Upgrade to ${p.name}`, `Naik taraf ke ${p.name}`) : t(`Switch to ${p.name}`, `Tukar ke ${p.name}`)}
                </Button>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title={t("Payment method", "Kaedah pembayaran")}>
        <div className="flex items-center gap-3 text-sm">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-canvas text-muted">
            <CreditCard className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="font-medium text-ink">{t("No payment method on file", "Tiada kaedah pembayaran disimpan")}</p>
            <p className="text-[13px] text-muted">
              {t(
                "A payment gateway (FPX, DuitNow or card) is not connected to this installation. HomestayPro never stores card numbers.",
                "Gerbang pembayaran (FPX, DuitNow atau kad) belum disambungkan kepada pemasangan ini. HomestayPro tidak pernah menyimpan nombor kad.",
              )}
            </p>
          </div>
        </div>
      </Section>

      <Section
        title={
          <>
            {t("Billing history", "Sejarah bil")} {mode === "demo" && sorted.length > 0 && <DemoTag>{t("Sample invoices", "Invois contoh")}</DemoTag>}
          </>
        }
        className="[&>div:last-child]:px-0 [&>div:last-child]:py-0"
      >
        {sorted.length === 0 ? (
          <EmptyState icon={Receipt} title={t("No invoices yet", "Belum ada invois")} description={t("Invoices appear here after a paid plan is billed.", "Invois dipaparkan di sini selepas pelan berbayar dibilkan.")} className="py-10" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t("Date", "Tarikh")}</Th>
                <Th>{t("Reference", "Rujukan")}</Th>
                <Th>{t("Plan", "Pelan")}</Th>
                <Th className="text-right">{t("Amount", "Amaun")}</Th>
                <Th className="text-right">{t("Status", "Status")}</Th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((inv) => (
                <Tr key={inv.id}>
                  <Td className="tabular whitespace-nowrap">{fmtDate(inv.date)}</Td>
                  <Td className="text-[13px] text-muted">{inv.reference}</Td>
                  <Td>{PLANS[inv.plan].name}</Td>
                  <Td className="tabular text-right font-medium">{money(inv.amount)}</Td>
                  <Td className="text-right">
                    <Badge tone={inv.status === "paid" ? "success" : inv.status === "open" ? "warning" : "slate"}>
                      {inv.status === "paid" ? t("Paid", "Dibayar") : inv.status === "open" ? t("Open", "Belum bayar") : t("Void", "Batal")}
                    </Badge>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Section>

      <PlanDialog plan={chosen} onClose={() => setChosen(null)} />
    </>
  );
}
