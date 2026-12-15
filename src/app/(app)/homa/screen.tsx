"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ArrowUp, BarChart3, Calculator, CalendarRange, Check, Copy, Database, Info, Scale, Sparkles, Trash2, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";
import { BarList } from "@/components/charts";
import { EASE } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Avatar, DemoTag, Table, Td, Th, Tr } from "@/components/ui/display";
import { Tooltip } from "@/components/ui/overlay";
import { seriesColor } from "@/lib/constants";
import { today } from "@/lib/dates";
import type { HomaAnswer } from "@/lib/homa/engine";
import { getHomaProvider } from "@/lib/homa/provider";
import { cn, uid } from "@/lib/utils";
import { useApp } from "@/store/app";
import { useDataset, useLang, useT } from "@/store/hooks";
import { useHoma } from "@/store/homa";

const EXAMPLES = [
  { icon: Wallet, en: "Berapa keuntungan saya bulan ini?", ms: "Berapa keuntungan saya bulan ini?", tagEn: "Profit", tagMs: "Untung" },
  { icon: TrendingUp, en: "Which property generated the highest revenue?", ms: "Hartanah mana yang menjana hasil tertinggi?", tagEn: "Properties", tagMs: "Hartanah" },
  { icon: Calculator, en: "Berapa jumlah outstanding payment?", ms: "Berapa jumlah bayaran tertunggak?", tagEn: "Payments", tagMs: "Bayaran" },
  { icon: BarChart3, en: "Show my booking trends for the last 6 months.", ms: "Tunjukkan trend tempahan saya untuk 6 bulan terakhir.", tagEn: "Bookings", tagMs: "Tempahan" },
  { icon: Scale, en: "Compare November and December revenue.", ms: "Bandingkan hasil November dan Disember.", tagEn: "Compare", tagMs: "Banding" },
  { icon: CalendarRange, en: "Which property has the lowest occupancy rate?", ms: "Hartanah mana yang mempunyai kadar penghunian terendah?", tagEn: "Occupancy", tagMs: "Penghunian" },
] as const;

function HomaMark({ size = 36, pulse }: { size?: number; pulse?: boolean }) {
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center rounded-[12px] bg-gradient-to-br from-[#5b82f5] to-[#2f53c9] text-white shadow-[0_6px_16px_-6px_rgb(65_105_225/0.7)]"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <motion.span
        animate={pulse ? { rotate: [0, 14, -8, 0], scale: [1, 1.12, 1] } : { rotate: 0, scale: 1 }}
        transition={pulse ? { duration: 1.4, repeat: Infinity, ease: "easeInOut" } : { duration: 0.3 }}
        className="flex"
      >
        <Sparkles style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={2} />
      </motion.span>
    </span>
  );
}

function plainText(a: HomaAnswer): string {
  const parts = [...a.text];
  if (a.facts) parts.push(a.facts.map((f) => `${f.label}: ${f.value}`).join("\n"));
  if (a.table) parts.push([a.table.columns.join(" | "), ...a.table.rows.map((r) => r.join(" | "))].join("\n"));
  if (a.bars) parts.push([a.bars.title, ...a.bars.items.map((i) => `${i.label}: ${i.display}`)].join("\n"));
  parts.push(a.basis);
  return parts.join("\n\n");
}

function AnswerCard({ answer, onAsk }: { answer: HomaAnswer; onAsk: (q: string) => void }) {
  const t = useT();
  const [copied, setCopied] = React.useState(false);
  const provider = getHomaProvider();
  const lang = useLang();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(plainText(answer));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error(t("Couldn't copy to the clipboard.", "Tidak dapat menyalin ke papan klip."));
    }
  };

  return (
    <div className="min-w-0 flex-1">
      <div className="card overflow-hidden">
        <div className="space-y-3 px-4 pt-4 sm:px-5 sm:pt-5">
          {answer.text.map((p, i) => (
            <p key={i} className={cn("leading-relaxed text-ink-2", i === 0 ? "text-[15px] font-medium text-ink" : "text-sm")}>
              {p}
            </p>
          ))}
        </div>

        {answer.facts && (
          <div className="mt-4 grid grid-cols-2 gap-px border-y border-line-soft bg-line-soft sm:grid-cols-3">
            {answer.facts.map((f) => (
              <div key={f.label} className="bg-surface px-4 py-3 sm:px-5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted">{f.label}</p>
                <p className={cn("tabular mt-0.5 text-base font-semibold", f.tone === "good" ? "text-success-ink" : f.tone === "bad" ? "text-danger-ink" : "text-ink")}>{f.value}</p>
              </div>
            ))}
          </div>
        )}

        {answer.bars && (
          <div className="px-4 pt-4 sm:px-5">
            <p className="mb-3 text-xs font-medium text-muted">{answer.bars.title}</p>
            <BarList
              items={answer.bars.items.map((it, i) => ({
                key: `${it.label}-${i}`,
                label: it.label,
                value: it.value,
                display: it.display,
                color: seriesColor(it.slot ?? 1),
              }))}
              emptyLabel={t("No data for this period.", "Tiada data untuk tempoh ini.")}
            />
          </div>
        )}

        {answer.table && (
          <div className="mt-4 border-t border-line-soft">
            <Table>
              <thead>
                <tr>
                  {answer.table.columns.map((c, i) => (
                    <Th key={c} className={i > 0 ? "text-right" : undefined}>
                      {c}
                    </Th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {answer.table.rows.map((r, i) => (
                  <Tr key={i}>
                    {r.map((c, j) => (
                      <Td key={j} className={cn("text-[13px]", j > 0 && "tabular text-right", j === 0 && "font-medium")}>
                        {c}
                      </Td>
                    ))}
                  </Tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}

        <div className="mt-4 flex items-start gap-2 border-t border-line-soft bg-canvas/60 px-4 py-3 text-xs leading-relaxed text-muted sm:px-5">
          <Database className="mt-0.5 size-3.5 shrink-0 text-royal" />
          <p className="min-w-0 flex-1">
            {answer.intent !== "unknown" && answer.intent !== "no_data" && <span className="font-medium text-ink-2">{provider.label[lang]}. </span>}
            {answer.basis}
          </p>
          <Tooltip content={copied ? t("Copied", "Disalin") : t("Copy answer", "Salin jawapan")}>
            <button
              type="button"
              onClick={copy}
              aria-label={t("Copy answer", "Salin jawapan")}
              className="-my-1 flex size-7 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-navy/5 hover:text-ink"
            >
              {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
            </button>
          </Tooltip>
        </div>
      </div>

      {(answer.link || answer.followUps.length > 0) && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {answer.link && (
            <Link
              href={answer.link.href}
              className="inline-flex items-center gap-1.5 rounded-full bg-royal-50 px-3 py-1.5 text-xs font-medium text-royal-700 transition-colors hover:bg-sky"
            >
              {answer.link.label}
              <ArrowRight className="size-3" />
            </Link>
          )}
          {answer.followUps.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => onAsk(f)}
              className="rounded-full border border-line bg-surface px-3 py-1.5 text-left text-xs text-ink-2 transition-all duration-200 hover:-translate-y-px hover:border-royal/40 hover:text-royal-700"
            >
              {f}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function HomaScreen() {
  const t = useT();
  const lang = useLang();
  const data = useDataset();
  const guests = useApp((s) => s.guests);
  const tasks = useApp((s) => s.housekeeping_tasks);
  const issues = useApp((s) => s.maintenance_issues);
  const profile = useApp((s) => s.profile);
  const isDemo = useApp((s) => s.business?.is_demo ?? false);
  const messages = useHoma((s) => s.messages);
  const thinking = useHoma((s) => s.thinking);
  const [input, setInput] = React.useState("");
  const endRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, thinking]);

  const ask = React.useCallback(
    async (raw: string) => {
      const question = raw.trim();
      if (!question || useHoma.getState().thinking) return;
      setInput("");
      useHoma.setState((s) => ({ messages: [...s.messages, { id: uid(), role: "user", text: question }], thinking: true }));
      try {
        const started = performance.now();
        const answer = await getHomaProvider().answer(question, { data, guests, tasks, issues, lang, today: today() });
        // Keep the "working" state on screen just long enough to register (the calculation itself is instant).
        const wait = Math.max(0, 380 - (performance.now() - started));
        if (wait) await new Promise((r) => setTimeout(r, wait));
        useHoma.setState((s) => ({ messages: [...s.messages, { id: uid(), role: "homa", answer }], thinking: false }));
      } catch {
        useHoma.setState({ thinking: false });
        toast.error(t("Homa couldn't work that out. Please try again.", "Homa tidak dapat mengira soalan itu. Sila cuba lagi."));
      }
    },
    [data, guests, tasks, issues, lang, t],
  );

  const clear = () => {
    useHoma.setState({ messages: [], thinking: false });
    inputRef.current?.focus();
  };

  const empty = messages.length === 0;
  const firstName = (profile?.full_name ?? "").split(" ")[0];

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-13rem)] w-full max-w-3xl flex-col lg:min-h-[calc(100dvh-9rem)]">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <HomaMark size={40} pulse={thinking} />
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-ink">
              Homa AI {isDemo && <DemoTag />}
            </h1>
            <p className="truncate text-[13px] text-muted">{t("Your business assistant", "Pembantu perniagaan anda")}</p>
          </div>
        </div>
        {!empty && (
          <Button variant="ghost" size="sm" onClick={clear}>
            <Trash2 className="size-4" />
            <span className="hidden sm:inline">{t("New conversation", "Perbualan baharu")}</span>
          </Button>
        )}
      </div>

      {/* What Homa is — always visible, so nobody mistakes it for a generative model */}
      <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-royal/15 bg-royal-50/60 px-4 py-3 text-[13px] leading-relaxed text-ink-2">
        <Info className="mt-0.5 size-4 shrink-0 text-royal" />
        <p>
          {t(
            "Homa answers by running calculations on this account's own records. It is HomestayPro's built-in analytics engine, not a generative AI model — so it never makes up a figure, and it will tell you when there is no data or when it can't answer.",
            "Homa menjawab dengan menjalankan pengiraan ke atas rekod akaun ini sendiri. Ia ialah enjin analitik terbina dalam HomestayPro, bukan model AI generatif — jadi ia tidak mereka-reka angka, dan akan memberitahu anda apabila tiada data atau ia tidak dapat menjawab.",
          )}
        </p>
      </div>

      {/* Conversation */}
      <div className="flex-1">
        {empty ? (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }}>
            <h2 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">
              {firstName ? t(`Hi ${firstName}, what would you like to know?`, `Hai ${firstName}, apa yang anda ingin tahu?`) : t("What would you like to know?", "Apa yang anda ingin tahu?")}
            </h2>
            <p className="mt-1.5 text-sm text-muted">
              {t("Ask in English or Bahasa Melayu — about profit, bookings, occupancy, payments or expenses.", "Tanya dalam Bahasa Melayu atau Inggeris — tentang untung, tempahan, penghunian, bayaran atau perbelanjaan.")}
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {EXAMPLES.map((ex, i) => (
                <motion.button
                  key={ex.en}
                  type="button"
                  onClick={() => ask(lang === "ms" ? ex.ms : ex.en)}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: EASE, delay: 0.08 + i * 0.05 }}
                  whileTap={{ scale: 0.985 }}
                  className="card card-hover group flex items-start gap-3 p-4 text-left"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-royal-50 text-royal transition-colors duration-300 group-hover:bg-royal group-hover:text-white">
                    <ex.icon className="size-[18px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">{t(ex.tagEn, ex.tagMs)}</span>
                    <span className="mt-0.5 block text-sm font-medium leading-snug text-ink">{lang === "ms" ? ex.ms : ex.en}</span>
                  </span>
                </motion.button>
              ))}
            </div>
          </motion.div>
        ) : (
          <div className="space-y-5 pb-4" aria-live="polite">
            <AnimatePresence initial={false}>
              {messages.map((m) =>
                m.role === "user" ? (
                  <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }} className="flex items-end justify-end gap-2.5">
                    <p className="max-w-[85%] rounded-[18px] rounded-br-md bg-royal px-4 py-2.5 text-sm leading-relaxed text-white shadow-[0_6px_16px_-8px_rgb(65_105_225/0.7)]">{m.text}</p>
                    <Avatar name={profile?.full_name || "You"} size={30} className="hidden sm:inline-flex" />
                  </motion.div>
                ) : (
                  <motion.div key={m.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.38, ease: EASE }} className="flex items-start gap-2.5">
                    <span className="hidden sm:block">
                      <HomaMark size={30} />
                    </span>
                    {m.answer && <AnswerCard answer={m.answer} onAsk={ask} />}
                  </motion.div>
                ),
              )}
              {thinking && (
                <motion.div key="thinking" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="flex items-center gap-2.5">
                  <span className="hidden sm:block">
                    <HomaMark size={30} pulse />
                  </span>
                  <div className="card flex items-center gap-2.5 px-4 py-3 text-sm text-muted">
                    <span className="flex gap-1">
                      {[0, 1, 2].map((i) => (
                        <motion.span key={i} className="size-1.5 rounded-full bg-royal" animate={{ opacity: [0.25, 1, 0.25], y: [0, -2, 0] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
                      ))}
                    </span>
                    {t("Checking your records…", "Menyemak rekod anda…")}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
        className="sticky bottom-[84px] z-10 mt-4 lg:bottom-4"
      >
        <div className="glass flex items-end gap-2 rounded-[22px] border border-line p-2 pl-4 shadow-[var(--shadow-lift)] transition-colors focus-within:border-royal/50">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void ask(input);
              }
            }}
            rows={1}
            maxLength={300}
            aria-label={t("Ask Homa a question", "Tanya Homa satu soalan")}
            placeholder={t("Ask about your business…", "Tanya tentang perniagaan anda…")}
            className="max-h-32 min-h-10 flex-1 resize-none bg-transparent py-2.5 text-[15px] text-ink outline-none placeholder:text-faint"
          />
          <Button type="submit" size="icon" disabled={!input.trim() || thinking} aria-label={t("Send", "Hantar")} className="shrink-0 rounded-full">
            <ArrowUp className="size-[18px]" strokeWidth={2.4} />
          </Button>
        </div>
      </form>
    </div>
  );
}
