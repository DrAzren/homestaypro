/**
 * Homa — the built-in business assistant.
 *
 * This is NOT a language model. It recognises the kind of question being asked
 * (in English or Bahasa Melayu), runs the same calculation functions the
 * dashboards use over the account's own records, and phrases the result.
 * Every figure therefore traces back to stored bookings, payments and
 * expenses; when nothing is recorded it says so instead of guessing.
 *
 * A hosted LLM can later be added behind `HomaProvider` (see provider.ts)
 * without touching the interface.
 */
import { BOOKING_SOURCE, EXPENSE_CATEGORIES, EXPENSE_CATEGORY } from "../constants";
import { addDays, addMonths, endOfMonth, inPeriod, lastMonths, monthPeriod, presetPeriod, startOfMonth, startOfWeek } from "../dates";
import { fmtDate, fmtMonth, money, pctChange, percent } from "../format";
import type { Guest, HousekeepingTask, ISODate, Lang, MaintenanceIssue, Period, Property } from "../types";
import {
  type Dataset,
  expenseBreakdown,
  kpis,
  monthlySeries,
  occupancy,
  outstandingBalances,
  propertyPerformance,
  scopeToProperty,
  sourceBreakdown,
  unusualExpenses,
} from "../calc/finance";

export interface HomaContext {
  data: Dataset;
  guests: readonly Guest[];
  tasks: readonly HousekeepingTask[];
  issues: readonly MaintenanceIssue[];
  /** Interface language — used when the question itself gives no hint. */
  lang: Lang;
  today: ISODate;
}

export interface HomaFact {
  label: string;
  value: string;
  tone?: "good" | "bad" | "neutral";
}

export interface HomaBars {
  title: string;
  items: { label: string; value: number; display: string; slot?: number }[];
}

export interface HomaAnswer {
  intent: string;
  lang: Lang;
  /** Short paragraphs, most important first. */
  text: string[];
  facts?: HomaFact[];
  bars?: HomaBars;
  table?: { columns: string[]; rows: string[][] };
  /** Which records the answer was calculated from. */
  basis: string;
  followUps: string[];
  link?: { href: string; label: string };
}

/* ───────────────────────────── language ───────────────────────────── */

const MS_HINTS =
  /\b(berapa|saya|bulan|hartanah|tempahan|keuntungan|untung|yang|apa|apakah|mana|tunjuk|tunjukkan|banding|bandingkan|belanja|perbelanjaan|bayaran|tertunggak|hasil|pendapatan|tetamu|jumlah|paling|tertinggi|terendah|ringkasan|cadangan|hari|minggu|tahun|lepas|lalu|ini|dan|dengan|untuk|bagaimana|kadar|penghunian|sumber|aliran|tunai|pembersihan|penyelenggaraan|siapa|bila)\b/;
const EN_HINTS = /\b(which|what|how|show|my|the|is|are|compare|much|many|give|me|this|last|and|for|who|when|did|does|any|total)\b/;

function detectLang(q: string, fallback: Lang): Lang {
  const ms = (q.match(new RegExp(MS_HINTS.source, "g")) ?? []).length;
  const en = (q.match(new RegExp(EN_HINTS.source, "g")) ?? []).length;
  if (ms === 0 && en === 0) return fallback;
  if (ms === en) return fallback;
  return ms > en ? "ms" : "en";
}

/* ───────────────────────────── periods ───────────────────────────── */

const MONTHS: [RegExp, number][] = [
  [/\b(january|januari|jan)\b/, 1],
  [/\b(february|februari|feb)\b/, 2],
  [/\b(march|mac|mar)\b/, 3],
  [/\b(april|apr)\b/, 4],
  [/\b(may|mei)\b/, 5],
  [/\b(june|jun)\b/, 6],
  [/\b(july|julai|jul)\b/, 7],
  [/\b(august|ogos|aug)\b/, 8],
  [/\b(september|sept|sep)\b/, 9],
  [/\b(october|oktober|oct|okt)\b/, 10],
  [/\b(november|nov)\b/, 11],
  [/\b(december|disember|dec|dis)\b/, 12],
];

interface NamedPeriod {
  period: Period;
  label: string;
  /** Trailing window in months, when the question asked for one. */
  months?: number;
  explicit: boolean;
}

function monthMentions(q: string, today: ISODate, lang: Lang): NamedPeriod[] {
  const found: { index: number; month: number; year: number }[] = [];
  const curYear = Number(today.slice(0, 4));
  const curMonth = Number(today.slice(5, 7));
  for (const [re, month] of MONTHS) {
    const g = new RegExp(re.source + "(?:\\s+(20\\d{2}))?", "g");
    let m: RegExpExecArray | null;
    while ((m = g.exec(q))) {
      // A month name without a year means its most recent occurrence.
      const year = m[2] ? Number(m[2]) : month > curMonth ? curYear - 1 : curYear;
      found.push({ index: m.index, month, year });
    }
  }
  return found
    .sort((a, b) => a.index - b.index)
    .map(({ month, year }) => {
      const key = `${year}-${String(month).padStart(2, "0")}`;
      return { period: monthPeriod(key), label: fmtMonth(key, lang, true), explicit: true };
    });
}

function parsePeriod(q: string, today: ISODate, lang: Lang): NamedPeriod {
  const L = (en: string, ms: string) => (lang === "ms" ? ms : en);
  const trailing = q.match(/(?:last|past|previous|lepas|terakhir|lalu)\s+(\d{1,2})\s+(?:months?|bulan)|(\d{1,2})\s+(?:months?|bulan)(?:\s+(?:lepas|terakhir|lalu|yang lalu|ago))?/);
  if (trailing) {
    const n = Math.min(24, Math.max(1, Number(trailing[1] ?? trailing[2])));
    const keys = lastMonths(n, today);
    return {
      period: { from: monthPeriod(keys[0]).from, to: monthPeriod(keys[keys.length - 1]).to },
      label: L(`the last ${n} months`, `${n} bulan terakhir`),
      months: n,
      explicit: true,
    };
  }
  const months = monthMentions(q, today, lang);
  if (months.length) return months[0];
  if (/\b(yesterday|semalam)\b/.test(q)) {
    const d = addDays(today, -1);
    return { period: { from: d, to: d }, label: L("yesterday", "semalam"), explicit: true };
  }
  if (/\b(today|hari ini)\b/.test(q)) return { period: { from: today, to: today }, label: L("today", "hari ini"), explicit: true };
  if (/\b(last week|minggu (lepas|lalu))\b/.test(q)) {
    const from = addDays(startOfWeek(today), -7);
    return { period: { from, to: addDays(from, 6) }, label: L("last week", "minggu lepas"), explicit: true };
  }
  if (/\b(this week|minggu ini)\b/.test(q)) return { period: presetPeriod("week", today), label: L("this week", "minggu ini"), explicit: true };
  if (/\b(last month|bulan (lepas|lalu))\b/.test(q)) {
    const from = addMonths(startOfMonth(today), -1);
    return { period: { from, to: endOfMonth(from) }, label: L("last month", "bulan lepas"), explicit: true };
  }
  if (/\b(last year|tahun (lepas|lalu))\b/.test(q)) {
    const y = Number(today.slice(0, 4)) - 1;
    return { period: { from: `${y}-01-01`, to: `${y}-12-31` }, label: String(y), explicit: true };
  }
  if (/\b(this year|tahun ini|year to date|ytd)\b/.test(q)) {
    return { period: presetPeriod("year", today), label: L("this year", "tahun ini"), explicit: true };
  }
  const year = q.match(/\b(20\d{2})\b/);
  if (year) return { period: { from: `${year[1]}-01-01`, to: `${year[1]}-12-31` }, label: year[1], explicit: true };
  return {
    period: presetPeriod("month", today),
    label: L("this month", "bulan ini"),
    explicit: /\b(this month|bulan ini)\b/.test(q),
  };
}

/* ───────────────────────────── helpers ───────────────────────────── */

function mentionedProperty(q: string, properties: readonly Property[]): Property | null {
  const words = (name: string) =>
    name
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3 && !["homestay", "property", "hartanah", "house", "rumah"].includes(w));
  for (const p of properties) if (q.includes(p.name.toLowerCase())) return p;
  for (const p of properties) {
    const own = words(p.name).filter((w) => properties.every((o) => o.id === p.id || !words(o.name).includes(w)));
    if (own.some((w) => new RegExp(`\\b${w}\\b`).test(q))) return p;
  }
  return null;
}

const has = (q: string, re: RegExp) => re.test(q);

function countIn(data: Dataset, period: Period) {
  return {
    bookings: data.bookings.filter((b) => inPeriod(b.check_in, period)).length,
    payments: data.payments.filter((p) => inPeriod(p.paid_at, period)).length,
    expenses: data.expenses.filter((e) => inPeriod(e.date, period)).length,
  };
}

/* ───────────────────────────── the engine ───────────────────────────── */

export function askHoma(question: string, ctx: HomaContext): HomaAnswer {
  const q = ` ${question.toLowerCase().replace(/[?!.,;:"'()]/g, " ").replace(/\s+/g, " ").trim()} `;
  const lang = detectLang(q, ctx.lang);
  const L = (en: string, ms: string) => (lang === "ms" ? ms : en);
  const named = parsePeriod(q, ctx.today, lang);
  const property = mentionedProperty(q, ctx.data.properties);
  const data = property ? scopeToProperty(ctx.data, property.id) : ctx.data;
  const scopeLabel = property ? property.name : L("all properties", "semua hartanah");
  const period = named.period;
  const range = `${fmtDate(period.from)} – ${fmtDate(period.to)}`;

  const basis = (p: Period = period) => {
    const c = countIn(data, p);
    return L(
      `Calculated from your records for ${scopeLabel}, ${fmtDate(p.from)} – ${fmtDate(p.to)}: ${c.bookings} bookings, ${c.payments} payments, ${c.expenses} expenses.`,
      `Dikira daripada rekod anda untuk ${scopeLabel}, ${fmtDate(p.from)} – ${fmtDate(p.to)}: ${c.bookings} tempahan, ${c.payments} bayaran, ${c.expenses} perbelanjaan.`,
    );
  };

  const suggestionsFor = (intent: string): string[] => {
    const all: Record<string, [string, string]> = {
      profit: ["What is my profit this month?", "Berapa keuntungan saya bulan ini?"],
      top: ["Which property generated the highest revenue?", "Hartanah mana yang menjana hasil tertinggi?"],
      outstanding: ["How much is outstanding?", "Berapa jumlah bayaran tertunggak?"],
      trends: ["Show my booking trends for the last 6 months.", "Tunjukkan trend tempahan saya untuk 6 bulan terakhir."],
      occupancy: ["Which property has the lowest occupancy rate?", "Hartanah mana yang mempunyai kadar penghunian terendah?"],
      expenses: ["Are there any unusual expense increases?", "Adakah terdapat kenaikan perbelanjaan yang luar biasa?"],
      summary: ["Give me a summary of this month.", "Berikan ringkasan bulan ini."],
      suggestions: ["How can I improve my business?", "Bagaimana saya boleh tingkatkan perniagaan saya?"],
      sources: ["Where do my bookings come from?", "Dari mana datangnya tempahan saya?"],
    };
    return Object.entries(all)
      .filter(([k]) => k !== intent)
      .slice(0, 3)
      .map(([, v]) => L(v[0], v[1]));
  };

  /* Nothing recorded at all → say so, never invent. */
  if (ctx.data.bookings.length === 0 && ctx.data.expenses.length === 0 && ctx.data.payments.length === 0) {
    return {
      intent: "no_data",
      lang,
      text: [
        L(
          "I don't have any bookings, payments or expenses recorded for this account yet, so there is nothing I can calculate.",
          "Belum ada tempahan, bayaran atau perbelanjaan direkodkan untuk akaun ini, jadi tiada apa yang boleh saya kira.",
        ),
        L(
          "Add your first property and booking and I can answer questions about revenue, occupancy and payments straight away.",
          "Tambah hartanah dan tempahan pertama anda, dan saya boleh terus menjawab soalan tentang hasil, penghunian dan bayaran.",
        ),
      ],
      basis: L("No records found for this account.", "Tiada rekod ditemui untuk akaun ini."),
      followUps: [],
      link: { href: "/properties", label: L("Go to Properties", "Pergi ke Hartanah") },
    };
  }

  const emptyNote = (p: Period, label: string): string | null => {
    const c = countIn(data, p);
    if (c.bookings + c.payments + c.expenses > 0) return null;
    return L(
      `I found no bookings, payments or expenses recorded for ${label} (${fmtDate(p.from)} – ${fmtDate(p.to)}), so the figures below are zero rather than estimates.`,
      `Saya tidak menemui tempahan, bayaran atau perbelanjaan yang direkodkan untuk ${label} (${fmtDate(p.from)} – ${fmtDate(p.to)}), jadi angka di bawah adalah sifar, bukan anggaran.`,
    );
  };

  /* ── compare two periods ── */
  const months = monthMentions(q, ctx.today, lang);
  if (has(q, /\b(compare|comparison|versus|vs|banding|bandingkan|berbanding|perbandingan)\b/) && (months.length >= 2 || has(q, /\b(last month|bulan (lepas|lalu)|last year|tahun (lepas|lalu))\b/))) {
    let a: NamedPeriod;
    let b: NamedPeriod;
    if (months.length >= 2) {
      // "Compare November and December" with today in December must put November in the same season.
      [a, b] = months;
      if (a.period.from > b.period.from && !/\b20\d{2}\b/.test(q)) {
        const prevYear = addMonths(a.period.from, -12);
        const key = prevYear.slice(0, 7);
        a = { period: monthPeriod(key), label: fmtMonth(key, lang, true), explicit: true };
      }
    } else if (has(q, /\b(last year|tahun (lepas|lalu))\b/)) {
      const y = Number(ctx.today.slice(0, 4));
      a = { period: { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` }, label: String(y - 1), explicit: true };
      b = { period: { from: `${y}-01-01`, to: `${y}-12-31` }, label: String(y), explicit: true };
    } else {
      const from = addMonths(startOfMonth(ctx.today), -1);
      a = { period: { from, to: endOfMonth(from) }, label: L("last month", "bulan lepas"), explicit: true };
      b = { period: presetPeriod("month", ctx.today), label: L("this month", "bulan ini"), explicit: true };
    }
    const ka = kpis(data, a.period);
    const kb = kpis(data, b.period);
    const row = (label: string, x: number, y: number, fmt: (n: number) => string) => {
      const d = pctChange(y, x);
      return [label, fmt(x), fmt(y), d === null ? "—" : `${d >= 0 ? "+" : ""}${d.toFixed(1)}%`];
    };
    const diff = kb.revenue - ka.revenue;
    const partial = b.period.to > ctx.today && b.period.from <= ctx.today;
    const text = [
      diff === 0
        ? L(`Revenue was the same in ${a.label} and ${b.label}: ${money(ka.revenue)}.`, `Hasil adalah sama pada ${a.label} dan ${b.label}: ${money(ka.revenue)}.`)
        : L(
            `${b.label} revenue is ${money(kb.revenue)}, ${diff > 0 ? "up" : "down"} ${money(Math.abs(diff))} from ${a.label} (${money(ka.revenue)}).`,
            `Hasil ${b.label} ialah ${money(kb.revenue)}, ${diff > 0 ? "naik" : "turun"} ${money(Math.abs(diff))} berbanding ${a.label} (${money(ka.revenue)}).`,
          ),
    ];
    if (partial) {
      text.push(
        L(
          `${b.label} is not over yet — it includes confirmed stays that have not happened yet, so the comparison will keep moving.`,
          `${b.label} belum berakhir — ia termasuk penginapan disahkan yang belum berlaku, jadi perbandingan ini masih boleh berubah.`,
        ),
      );
    }
    const ea = emptyNote(a.period, a.label);
    const eb = emptyNote(b.period, b.label);
    if (ea) text.push(ea);
    if (eb) text.push(eb);
    return {
      intent: "compare",
      lang,
      text,
      table: {
        columns: [L("Measure", "Ukuran"), a.label, b.label, L("Change", "Perubahan")],
        rows: [
          row(L("Revenue", "Hasil"), ka.revenue, kb.revenue, (n) => money(n)),
          row(L("Expenses", "Perbelanjaan"), ka.expenses, kb.expenses, (n) => money(n)),
          row(L("Net profit", "Untung bersih"), ka.netProfit, kb.netProfit, (n) => money(n)),
          row(L("Bookings", "Tempahan"), ka.bookings, kb.bookings, (n) => String(n)),
          row(L("Occupancy", "Penghunian"), ka.occupancy.rate, kb.occupancy.rate, (n) => percent(n, 1)),
        ],
      },
      basis: L(
        `Calculated from your records for ${scopeLabel}: ${a.label} (${fmtDate(a.period.from)} – ${fmtDate(a.period.to)}) and ${b.label} (${fmtDate(b.period.from)} – ${fmtDate(b.period.to)}). Revenue is counted by check-in date.`,
        `Dikira daripada rekod anda untuk ${scopeLabel}: ${a.label} (${fmtDate(a.period.from)} – ${fmtDate(a.period.to)}) dan ${b.label} (${fmtDate(b.period.from)} – ${fmtDate(b.period.to)}). Hasil dikira mengikut tarikh daftar masuk.`,
      ),
      followUps: suggestionsFor("compare"),
      link: { href: "/reports", label: L("Open Reports", "Buka Laporan") },
    };
  }

  /* ── outstanding payments ── */
  if (has(q, /\b(outstanding|tertunggak|unpaid|owed|owing|hutang|baki|belum (di)?bayar|pending payments?|overdue)\b/)) {
    const owed = outstandingBalances(data);
    const total = owed.reduce((s, r) => s + r.summary.outstanding, 0);
    if (owed.length === 0) {
      return {
        intent: "outstanding",
        lang,
        text: [L(`Nothing is outstanding for ${scopeLabel} — every confirmed and completed booking is fully paid.`, `Tiada bayaran tertunggak untuk ${scopeLabel} — semua tempahan yang disahkan dan selesai telah dibayar penuh.`)],
        basis: L(`Checked ${data.bookings.length} bookings against ${data.payments.length} recorded payments.`, `Disemak ${data.bookings.length} tempahan dengan ${data.payments.length} bayaran yang direkodkan.`),
        followUps: suggestionsFor("outstanding"),
      };
    }
    const overdue = owed.filter((r) => r.booking.check_in <= ctx.today);
    const overdueTotal = overdue.reduce((s, r) => s + r.summary.outstanding, 0);
    const guestName = (id: string) => ctx.guests.find((g) => g.id === id)?.full_name ?? L("Guest", "Tetamu");
    const top = [...owed].sort((a, b) => b.summary.outstanding - a.summary.outstanding).slice(0, 5);
    return {
      intent: "outstanding",
      lang,
      text: [
        L(
          `${money(total)} is outstanding across ${owed.length} bookings for ${scopeLabel}.`,
          `${money(total)} masih tertunggak daripada ${owed.length} tempahan untuk ${scopeLabel}.`,
        ),
        overdue.length
          ? L(
              `${money(overdueTotal)} of that (${overdue.length} bookings) is for stays that have already started or finished — those are the ones to chase first. The rest is due from upcoming stays.`,
              `${money(overdueTotal)} daripadanya (${overdue.length} tempahan) adalah untuk penginapan yang sudah bermula atau selesai — itulah yang patut dituntut dahulu. Selebihnya daripada penginapan akan datang.`,
            )
          : L("All of it is for upcoming stays, so nothing is overdue yet.", "Kesemuanya untuk penginapan akan datang, jadi belum ada yang lewat."),
      ],
      facts: [
        { label: L("Total outstanding", "Jumlah tertunggak"), value: money(total), tone: "bad" },
        { label: L("Already due", "Sudah perlu dibayar"), value: money(overdueTotal), tone: overdue.length ? "bad" : "good" },
        { label: L("Bookings with a balance", "Tempahan berbaki"), value: String(owed.length) },
      ],
      table: {
        columns: [L("Booking", "Tempahan"), L("Guest", "Tetamu"), L("Check-in", "Daftar masuk"), L("Balance", "Baki")],
        rows: top.map((r) => [r.booking.reference, guestName(r.booking.guest_id), fmtDate(r.booking.check_in), money(r.summary.outstanding)]),
      },
      basis: L(
        `Balance = booking total − payments recorded + refunds, for confirmed, in-house and checked-out bookings (${scopeLabel}). Showing the ${top.length} largest.`,
        `Baki = jumlah tempahan − bayaran direkod + bayaran balik, untuk tempahan disahkan, sedang menginap dan selesai (${scopeLabel}). Memaparkan ${top.length} terbesar.`,
      ),
      followUps: suggestionsFor("outstanding"),
      link: { href: "/payments?tab=outstanding", label: L("Open outstanding payments", "Buka bayaran tertunggak") },
    };
  }

  /* ── occupancy (lowest / highest / overall) ── */
  if (has(q, /\b(occupancy|occupied|penghunian|kadar huni|kadar isi|kosong|vacan)/)) {
    const perf = propertyPerformance(ctx.data, period).filter((p) => p.property.status !== "inactive");
    const overall = occupancy(data, period);
    const sorted = [...perf].sort((a, b) => a.occupancy - b.occupancy);
    const wantsLow = has(q, /\b(lowest|least|worst|terendah|paling rendah|paling kurang|kurang)\b/);
    const wantsHigh = has(q, /\b(highest|best|most|tertinggi|paling tinggi|terbaik)\b/);
    const text: string[] = [];
    if (!property && sorted.length > 1 && (wantsLow || wantsHigh)) {
      const pick = wantsLow ? sorted[0] : sorted[sorted.length - 1];
      const tie = sorted.filter((p) => Math.abs(p.occupancy - pick.occupancy) < 0.05).length > 1;
      text.push(
        tie
          ? L(
              `Several properties share the ${wantsLow ? "lowest" : "highest"} occupancy for ${named.label} at ${percent(pick.occupancy, 1)}.`,
              `Beberapa hartanah berkongsi kadar penghunian ${wantsLow ? "terendah" : "tertinggi"} untuk ${named.label} iaitu ${percent(pick.occupancy, 1)}.`,
            )
          : L(
              `${pick.property.name} has the ${wantsLow ? "lowest" : "highest"} occupancy for ${named.label}: ${percent(pick.occupancy, 1)} (${pick.nights} booked nights).`,
              `${pick.property.name} mempunyai kadar penghunian ${wantsLow ? "terendah" : "tertinggi"} untuk ${named.label}: ${percent(pick.occupancy, 1)} (${pick.nights} malam ditempah).`,
            ),
      );
    }
    text.push(
      L(
        `Overall occupancy for ${scopeLabel} is ${percent(overall.rate, 1)} — ${overall.bookedNights} of ${overall.availableNights} available nights.`,
        `Kadar penghunian keseluruhan untuk ${scopeLabel} ialah ${percent(overall.rate, 1)} — ${overall.bookedNights} daripada ${overall.availableNights} malam tersedia.`,
      ),
    );
    const note = emptyNote(period, named.label);
    if (note) text.push(note);
    return {
      intent: "occupancy",
      lang,
      text,
      bars:
        !property && perf.length > 1
          ? {
              title: L(`Occupancy by property · ${named.label}`, `Penghunian mengikut hartanah · ${named.label}`),
              items: [...perf]
                .sort((a, b) => b.occupancy - a.occupancy)
                .map((p) => ({ label: p.property.name, value: p.occupancy, display: percent(p.occupancy, 1), slot: ctx.data.properties.findIndex((x) => x.id === p.property.id) + 1 })),
            }
          : undefined,
      basis: L(
        `Occupancy = booked nights ÷ available nights (active properties × days − blocked dates), ${range}. Pending and cancelled bookings are not counted.`,
        `Penghunian = malam ditempah ÷ malam tersedia (hartanah aktif × hari − tarikh disekat), ${range}. Tempahan belum sah dan dibatalkan tidak dikira.`,
      ),
      followUps: suggestionsFor("occupancy"),
      link: { href: "/reports", label: L("Open Reports", "Buka Laporan") },
    };
  }

  /* ── unusual expenses / expenses ── */
  const aboutExpenses = has(q, /\b(expenses?|spending|spend|costs?|belanja|perbelanjaan|kos|bil|bills?)\b/);
  if (aboutExpenses && has(q, /\b(unusual|abnormal|spike|spikes|increase|increases|increased|higher|jump|luar biasa|naik|kenaikan|meningkat|melonjak|pelik)\b/)) {
    // Compare the last complete month with the three before it.
    const lastFull = addMonths(startOfMonth(ctx.today), -1).slice(0, 7);
    const baseline = [3, 2, 1].map((n) => addMonths(`${lastFull}-01`, -n).slice(0, 7));
    const flagged = unusualExpenses(data, lastFull, baseline);
    const monthLabel = fmtMonth(lastFull, lang, true);
    if (flagged.length === 0) {
      return {
        intent: "unusual_expenses",
        lang,
        text: [
          L(
            `I didn't find any unusual expense increases for ${scopeLabel} in ${monthLabel}. No category was 25% or more above its average of the previous three months.`,
            `Saya tidak menemui kenaikan perbelanjaan luar biasa untuk ${scopeLabel} pada ${monthLabel}. Tiada kategori yang 25% atau lebih melebihi purata tiga bulan sebelumnya.`,
          ),
        ],
        basis: L(`Compared ${monthLabel} with ${baseline.map((m) => fmtMonth(m, lang)).join(", ")}.`, `Membandingkan ${monthLabel} dengan ${baseline.map((m) => fmtMonth(m, lang)).join(", ")}.`),
        followUps: suggestionsFor("expenses"),
      };
    }
    return {
      intent: "unusual_expenses",
      lang,
      text: [
        L(
          `${flagged.length} expense ${flagged.length === 1 ? "category is" : "categories are"} unusually high for ${scopeLabel} in ${monthLabel}.`,
          `${flagged.length} kategori perbelanjaan luar biasa tinggi untuk ${scopeLabel} pada ${monthLabel}.`,
        ),
        L(
          `The biggest jump is ${EXPENSE_CATEGORY[flagged[0].category].en}: ${money(flagged[0].current)} against a usual ${money(flagged[0].average)} (+${flagged[0].increasePct.toFixed(0)}%). It is worth checking the bill or meter for that one.`,
          `Lonjakan terbesar ialah ${EXPENSE_CATEGORY[flagged[0].category].ms}: ${money(flagged[0].current)} berbanding kebiasaan ${money(flagged[0].average)} (+${flagged[0].increasePct.toFixed(0)}%). Wajar disemak bil atau meter untuk kategori ini.`,
        ),
      ],
      table: {
        columns: [L("Category", "Kategori"), monthLabel, L("3-month average", "Purata 3 bulan"), L("Increase", "Kenaikan")],
        rows: flagged.map((f) => [EXPENSE_CATEGORY[f.category][lang], money(f.current), money(f.average), `+${f.increasePct.toFixed(0)}%`]),
      },
      basis: L(
        `A category is flagged when ${monthLabel} is at least 25% above its average for ${baseline.map((m) => fmtMonth(m, lang)).join(", ")}.`,
        `Kategori ditanda apabila ${monthLabel} sekurang-kurangnya 25% melebihi purata ${baseline.map((m) => fmtMonth(m, lang)).join(", ")}.`,
      ),
      followUps: suggestionsFor("expenses"),
      link: { href: "/expenses?tab=expenses", label: L("Open Expenses", "Buka Perbelanjaan") },
    };
  }

  /* ── booking trends ── */
  if (has(q, /\b(trends?|trending|corak|aliran tempahan|pattern)\b/) || (has(q, /\b(bookings?|tempahan|reservations?)\b/) && named.months)) {
    const n = named.months ?? 6;
    const keys = lastMonths(n, ctx.today);
    const series = monthlySeries(data, keys);
    const total = series.reduce((s, m) => s + m.bookings, 0);
    if (total === 0) {
      return {
        intent: "trends",
        lang,
        text: [L(`I found no bookings for ${scopeLabel} in the last ${n} months, so there is no trend to show.`, `Saya tidak menemui tempahan untuk ${scopeLabel} dalam ${n} bulan terakhir, jadi tiada trend untuk dipaparkan.`)],
        basis: L(`Looked at check-ins from ${fmtDate(monthPeriod(keys[0]).from)} to ${fmtDate(monthPeriod(keys[n - 1]).to)}.`, `Menyemak daftar masuk dari ${fmtDate(monthPeriod(keys[0]).from)} hingga ${fmtDate(monthPeriod(keys[n - 1]).to)}.`),
        followUps: suggestionsFor("trends"),
      };
    }
    const best = [...series].sort((a, b) => b.bookings - a.bookings)[0];
    const half = Math.floor(n / 2);
    const early = series.slice(0, half).reduce((s, m) => s + m.bookings, 0) / Math.max(1, half);
    const late = series.slice(n - half).reduce((s, m) => s + m.bookings, 0) / Math.max(1, half);
    const direction =
      n < 2 || Math.abs(late - early) < 0.5
        ? L("Bookings have been steady", "Tempahan adalah stabil")
        : late > early
          ? L("Bookings are trending up", "Tempahan sedang meningkat")
          : L("Bookings are trending down", "Tempahan sedang menurun");
    return {
      intent: "trends",
      lang,
      text: [
        L(
          `${direction} for ${scopeLabel}: ${total} bookings over the last ${n} months, an average of ${(total / n).toFixed(1)} a month.`,
          `${direction} untuk ${scopeLabel}: ${total} tempahan dalam ${n} bulan terakhir, purata ${(total / n).toFixed(1)} sebulan.`,
        ),
        L(
          `The busiest month was ${fmtMonth(best.key, lang, true)} with ${best.bookings} bookings and ${money(best.income)} in revenue.`,
          `Bulan paling sibuk ialah ${fmtMonth(best.key, lang, true)} dengan ${best.bookings} tempahan dan hasil ${money(best.income)}.`,
        ),
      ],
      bars: {
        title: L("Bookings per month (by check-in date)", "Tempahan sebulan (mengikut tarikh daftar masuk)"),
        items: series.map((m) => ({ label: fmtMonth(m.key, lang), value: m.bookings, display: String(m.bookings), slot: 1 })),
      },
      basis: L(
        `Counts non-cancelled bookings by check-in month for ${scopeLabel}. The current month includes confirmed future stays.`,
        `Mengira tempahan yang tidak dibatalkan mengikut bulan daftar masuk untuk ${scopeLabel}. Bulan semasa termasuk penginapan akan datang yang disahkan.`,
      ),
      followUps: suggestionsFor("trends"),
      link: { href: "/reports", label: L("Open Reports", "Buka Laporan") },
    };
  }

  /* ── booking sources ── */
  if (has(q, /\b(sources?|sumber|channels?|saluran|come from|datang(nya)? dari|airbnb|agoda|whatsapp|facebook|walk-?in)\b/)) {
    const p = named.explicit ? period : presetPeriod("year", ctx.today);
    const label = named.explicit ? named.label : L("this year", "tahun ini");
    const rows = sourceBreakdown(data, p).filter((r) => r.bookings > 0);
    if (rows.length === 0) {
      return {
        intent: "sources",
        lang,
        text: [L(`I found no bookings for ${scopeLabel} in ${label}.`, `Saya tidak menemui tempahan untuk ${scopeLabel} pada ${label}.`)],
        basis: basis(p),
        followUps: suggestionsFor("sources"),
      };
    }
    const top = rows[0];
    return {
      intent: "sources",
      lang,
      text: [
        L(
          `${BOOKING_SOURCE[top.source].en} is your biggest source for ${label}: ${top.bookings} bookings (${percent(top.share)}) worth ${money(top.revenue)}.`,
          `${BOOKING_SOURCE[top.source].ms} ialah sumber terbesar anda untuk ${label}: ${top.bookings} tempahan (${percent(top.share)}) bernilai ${money(top.revenue)}.`,
        ),
      ],
      bars: {
        title: L(`Bookings by source · ${label}`, `Tempahan mengikut sumber · ${label}`),
        items: rows.map((r) => ({ label: BOOKING_SOURCE[r.source][lang], value: r.bookings, display: `${r.bookings} · ${money(r.revenue, { decimals: false })}`, slot: BOOKING_SOURCE[r.source].series })),
      },
      basis: basis(p),
      followUps: suggestionsFor("sources"),
      link: { href: "/reports", label: L("Open Reports", "Buka Laporan") },
    };
  }

  /* ── best / worst property ── */
  const ranking = has(q, /\b(highest|best|top|most|lowest|worst|least|tertinggi|terbaik|paling|terendah|ranking|rank|kedudukan)\b/);
  const aboutProperty = has(q, /\b(property|properties|hartanah|homestay|unit|rumah|villa|cottage)\b/);
  if ((ranking && (aboutProperty || has(q, /\b(revenue|profit|hasil|untung|keuntungan|pendapatan|earn)/))) || has(q, /\b(which|mana)\b.*\b(property|hartanah)\b/)) {
    const p = named.explicit ? period : presetPeriod("year", ctx.today);
    const label = named.explicit ? named.label : L("this year", "tahun ini");
    const byProfit = has(q, /\b(profit|profitable|untung|keuntungan|menguntungkan)\b/);
    const byBookings = !byProfit && has(q, /\b(bookings?|tempahan|booked)\b/) && !has(q, /\b(revenue|hasil|pendapatan)\b/);
    const low = has(q, /\b(lowest|worst|least|terendah|paling rendah|paling kurang)\b/);
    const perf = propertyPerformance(ctx.data, p);
    const metric = (x: (typeof perf)[number]) => (byProfit ? x.profit : byBookings ? x.bookings : x.revenue);
    const sorted = [...perf].sort((a, b) => metric(b) - metric(a));
    if (sorted.length === 0) {
      return { intent: "top_property", lang, text: [L("There are no properties on this account yet.", "Belum ada hartanah dalam akaun ini.")], basis: basis(p), followUps: [], link: { href: "/properties", label: L("Go to Properties", "Pergi ke Hartanah") } };
    }
    if (sorted.every((x) => metric(x) === 0)) {
      return {
        intent: "top_property",
        lang,
        text: [L(`None of your properties has recorded ${byBookings ? "bookings" : byProfit ? "profit" : "revenue"} for ${label}, so I can't rank them.`, `Tiada hartanah anda yang merekodkan ${byBookings ? "tempahan" : byProfit ? "untung" : "hasil"} untuk ${label}, jadi saya tidak dapat menyusunnya.`)],
        basis: basis(p),
        followUps: suggestionsFor("top"),
      };
    }
    const pick = low ? sorted[sorted.length - 1] : sorted[0];
    const metricName = byProfit ? L("profit", "untung") : byBookings ? L("bookings", "tempahan") : L("revenue", "hasil");
    const show = (x: (typeof perf)[number]) => (byBookings ? String(x.bookings) : money(metric(x)));
    return {
      intent: "top_property",
      lang,
      text: [
        L(
          `${pick.property.name} has the ${low ? "lowest" : "highest"} ${metricName} for ${label}: ${show(pick)}.`,
          `${pick.property.name} mencatat ${metricName} ${low ? "terendah" : "tertinggi"} untuk ${label}: ${show(pick)}.`,
        ),
        L(
          `It took ${pick.bookings} bookings over ${pick.nights} nights (${percent(pick.occupancy, 1)} occupancy), earning ${money(pick.revenue)} against ${money(pick.expenses)} of expenses.`,
          `Ia menerima ${pick.bookings} tempahan sepanjang ${pick.nights} malam (penghunian ${percent(pick.occupancy, 1)}), menjana ${money(pick.revenue)} berbanding perbelanjaan ${money(pick.expenses)}.`,
        ),
      ],
      bars: {
        title: `${metricName.charAt(0).toUpperCase()}${metricName.slice(1)} · ${label}`,
        items: sorted.map((x) => ({ label: x.property.name, value: Math.max(0, metric(x)), display: show(x), slot: ctx.data.properties.findIndex((y) => y.id === x.property.id) + 1 })),
      },
      basis: L(
        `Per-property figures for ${fmtDate(p.from)} – ${fmtDate(p.to)}. Revenue is counted by check-in date; business-wide overheads are not allocated to individual properties.`,
        `Angka setiap hartanah untuk ${fmtDate(p.from)} – ${fmtDate(p.to)}. Hasil dikira mengikut tarikh daftar masuk; kos am perniagaan tidak diagihkan kepada hartanah individu.`,
      ),
      followUps: suggestionsFor("top"),
      link: { href: "/reports", label: L("Open Reports", "Buka Laporan") },
    };
  }

  /* ── suggestions ── */
  if (has(q, /\b(suggest|suggestions?|improve|improvements?|advice|advise|recommend|recommendations?|tips?|cadang|cadangan|tingkat|tingkatkan|nasihat|saranan|baiki|what should i)\b/)) {
    const year = presetPeriod("year", ctx.today);
    const last90: Period = { from: addDays(ctx.today, -89), to: ctx.today };
    const ideas: string[] = [];
    const perf = propertyPerformance(ctx.data, last90).filter((p) => p.property.status === "active");
    if (perf.length > 1) {
      const lo = [...perf].sort((a, b) => a.occupancy - b.occupancy)[0];
      const hi = [...perf].sort((a, b) => b.occupancy - a.occupancy)[0];
      if (hi.occupancy - lo.occupancy >= 10) {
        ideas.push(
          L(
            `${lo.property.name} was ${percent(lo.occupancy)} occupied over the last 90 days against ${percent(hi.occupancy)} for ${hi.property.name}. Consider a weekday rate or a 2-night offer there (its weekday price is ${money(lo.property.weekday_price, { decimals: false })}).`,
            `${lo.property.name} hanya ${percent(lo.occupancy)} dihuni dalam 90 hari lepas berbanding ${percent(hi.occupancy)} untuk ${hi.property.name}. Pertimbangkan kadar hari biasa atau tawaran 2 malam di situ (harga hari biasa ialah ${money(lo.property.weekday_price, { decimals: false })}).`,
          ),
        );
      }
    }
    const owed = outstandingBalances(ctx.data).filter((r) => r.booking.check_in <= ctx.today);
    if (owed.length) {
      const sum = owed.reduce((s, r) => s + r.summary.outstanding, 0);
      ideas.push(
        L(
          `${owed.length} stays that have already started still owe ${money(sum)}. Collecting the balance at check-in would close that gap.`,
          `${owed.length} penginapan yang sudah bermula masih berhutang ${money(sum)}. Mengutip baki semasa daftar masuk boleh menutup jurang ini.`,
        ),
      );
    }
    const lastFull = addMonths(startOfMonth(ctx.today), -1).slice(0, 7);
    const flagged = unusualExpenses(ctx.data, lastFull, [3, 2, 1].map((n) => addMonths(`${lastFull}-01`, -n).slice(0, 7)));
    if (flagged.length) {
      ideas.push(
        L(
          `${EXPENSE_CATEGORY[flagged[0].category].en} cost ${money(flagged[0].current)} in ${fmtMonth(lastFull, lang, true)}, ${flagged[0].increasePct.toFixed(0)}% above its usual ${money(flagged[0].average)}. Worth checking before the next bill.`,
          `${EXPENSE_CATEGORY[flagged[0].category].ms} berjumlah ${money(flagged[0].current)} pada ${fmtMonth(lastFull, lang, true)}, ${flagged[0].increasePct.toFixed(0)}% melebihi kebiasaan ${money(flagged[0].average)}. Wajar disemak sebelum bil seterusnya.`,
        ),
      );
    }
    const src = sourceBreakdown(ctx.data, year).filter((r) => r.bookings > 0);
    const platform = src.filter((r) => ["airbnb", "booking_com", "agoda"].includes(r.source)).reduce((s, r) => s + r.share, 0);
    if (src.length && platform >= 40) {
      ideas.push(
        L(
          `${percent(platform)} of this year's bookings came through Airbnb, Booking.com or Agoda, which charge commission. Inviting returning guests to book directly (WhatsApp or your website) keeps more of each stay.`,
          `${percent(platform)} tempahan tahun ini datang melalui Airbnb, Booking.com atau Agoda yang mengenakan komisen. Mengajak tetamu berulang menempah terus (WhatsApp atau laman web anda) mengekalkan lebih banyak hasil.`,
        ),
      );
    }
    const openUrgent = ctx.issues.filter((i) => i.status !== "resolved" && (i.priority === "urgent" || i.priority === "high"));
    if (openUrgent.length) {
      ideas.push(
        L(
          `${openUrgent.length} high-priority maintenance ${openUrgent.length === 1 ? "issue is" : "issues are"} still open. Fixing ${openUrgent.length === 1 ? "it" : "them"} before the next arrival protects your reviews.`,
          `${openUrgent.length} isu penyelenggaraan berkeutamaan tinggi masih terbuka. Membaikinya sebelum ketibaan seterusnya melindungi ulasan anda.`,
        ),
      );
    }
    return {
      intent: "suggestions",
      lang,
      text: ideas.length
        ? [L("Here is what your own records point to:", "Ini yang ditunjukkan oleh rekod anda sendiri:"), ...ideas.map((s, i) => `${i + 1}. ${s}`)]
        : [
            L(
              "Nothing in your records stands out as a problem right now: occupancy is even across properties, no stays are overdue on payment and expenses are in line with previous months.",
              "Tiada apa-apa dalam rekod anda yang menonjol sebagai masalah sekarang: penghunian seimbang antara hartanah, tiada penginapan yang lewat bayar dan perbelanjaan selari dengan bulan-bulan lepas.",
            ),
          ],
      basis: L(
        "Rule-based checks on your records: occupancy gap (last 90 days), balances on started stays, expense categories 25% above their 3-month average, share of commission platforms (this year) and open high-priority maintenance.",
        "Semakan berasaskan peraturan pada rekod anda: jurang penghunian (90 hari lepas), baki penginapan yang sudah bermula, kategori perbelanjaan 25% melebihi purata 3 bulan, bahagian platform berkomisen (tahun ini) dan penyelenggaraan berkeutamaan tinggi yang terbuka.",
      ),
      followUps: suggestionsFor("suggestions"),
    };
  }

  /* ── expenses breakdown ── */
  if (aboutExpenses) {
    const e = expenseBreakdown(data, period);
    if (e.total === 0) {
      return {
        intent: "expenses",
        lang,
        text: [L(`I found no expenses recorded for ${scopeLabel} in ${named.label} (${range}).`, `Saya tidak menemui perbelanjaan yang direkodkan untuk ${scopeLabel} pada ${named.label} (${range}).`)],
        basis: basis(),
        followUps: suggestionsFor("expenses"),
        link: { href: "/expenses?tab=expenses", label: L("Open Expenses", "Buka Perbelanjaan") },
      };
    }
    const cats = EXPENSE_CATEGORIES.filter((c) => e[c] > 0).sort((a, b) => e[b] - e[a]);
    return {
      intent: "expenses",
      lang,
      text: [
        L(
          `Expenses for ${scopeLabel} in ${named.label} total ${money(e.total)}. The largest is ${EXPENSE_CATEGORY[cats[0]].en} at ${money(e[cats[0]])} (${percent((e[cats[0]] / e.total) * 100)}).`,
          `Perbelanjaan untuk ${scopeLabel} pada ${named.label} berjumlah ${money(e.total)}. Yang terbesar ialah ${EXPENSE_CATEGORY[cats[0]].ms} sebanyak ${money(e[cats[0]])} (${percent((e[cats[0]] / e.total) * 100)}).`,
        ),
        ...(property
          ? [L("Business-wide costs that are not tied to one property are not included here.", "Kos am perniagaan yang tidak terikat pada satu hartanah tidak termasuk di sini.")]
          : []),
      ],
      bars: {
        title: L(`Expenses by category · ${named.label}`, `Perbelanjaan mengikut kategori · ${named.label}`),
        items: cats.map((c) => ({ label: EXPENSE_CATEGORY[c][lang], value: e[c], display: money(e[c], { decimals: false }), slot: 2 })),
      },
      basis: basis(),
      followUps: suggestionsFor("expenses"),
      link: { href: "/expenses?tab=expenses", label: L("Open Expenses", "Buka Perbelanjaan") },
    };
  }

  /* ── cash flow ── */
  if (has(q, /\b(cash ?flow|aliran tunai|tunai masuk|cash in|cash received|wang masuk|duit masuk)\b/)) {
    const k = kpis(data, period);
    const note = emptyNote(period, named.label);
    return {
      intent: "cash_flow",
      lang,
      text: [
        L(
          `Net cash flow for ${scopeLabel} in ${named.label} is ${money(k.cash.net)}: ${money(k.cash.received + k.cash.otherIncome)} came in and ${money(k.cash.expenses + k.cash.refunds)} went out.`,
          `Aliran tunai bersih untuk ${scopeLabel} pada ${named.label} ialah ${money(k.cash.net)}: ${money(k.cash.received + k.cash.otherIncome)} masuk dan ${money(k.cash.expenses + k.cash.refunds)} keluar.`,
        ),
        L(
          `That is different from accounting profit (${money(k.netProfit)}), which counts each stay in the month the guest checks in, whether or not it has been paid.`,
          `Ini berbeza daripada untung perakaunan (${money(k.netProfit)}), yang mengira setiap penginapan pada bulan tetamu daftar masuk, sama ada sudah dibayar atau belum.`,
        ),
        ...(note ? [note] : []),
      ],
      facts: [
        { label: L("Payments received", "Bayaran diterima"), value: money(k.cash.received), tone: "good" },
        { label: L("Other income", "Pendapatan lain"), value: money(k.cash.otherIncome) },
        { label: L("Refunds paid", "Bayaran balik"), value: money(k.cash.refunds) },
        { label: L("Expenses paid", "Perbelanjaan dibayar"), value: money(k.cash.expenses), tone: "bad" },
      ],
      basis: L(
        `Cash flow counts recorded payments and refunds by payment date, and expenses and other income by their date (${range}). Recorded payments are not necessarily verified.`,
        `Aliran tunai mengira bayaran dan bayaran balik yang direkodkan mengikut tarikh bayaran, serta perbelanjaan dan pendapatan lain mengikut tarikhnya (${range}). Bayaran yang direkodkan belum tentu disahkan.`,
      ),
      followUps: suggestionsFor("profit"),
      link: { href: "/expenses", label: L("Open Finance", "Buka Kewangan") },
    };
  }

  /* ── today's operations ── */
  if (has(q, /\b(check-?ins?|check-?outs?|arrivals?|departures?|daftar masuk|daftar keluar|ketibaan|siapa (sampai|datang|tiba)|arriving|leaving)\b/)) {
    const day = named.period.from === named.period.to ? named.period.from : ctx.today;
    const dayLabel = day === ctx.today ? L("today", "hari ini") : fmtDate(day);
    const live = data.bookings.filter((b) => b.status !== "cancelled");
    const ins = live.filter((b) => b.check_in === day);
    const outs = live.filter((b) => b.check_out === day);
    const name = (id: string) => ctx.guests.find((g) => g.id === id)?.full_name ?? L("Guest", "Tetamu");
    const prop = (id: string) => ctx.data.properties.find((p) => p.id === id)?.name ?? "";
    return {
      intent: "today",
      lang,
      text: [
        L(
          `${ins.length} check-in${ins.length === 1 ? "" : "s"} and ${outs.length} check-out${outs.length === 1 ? "" : "s"} ${day === ctx.today ? "today" : `on ${dayLabel}`} for ${scopeLabel}.`,
          `${ins.length} daftar masuk dan ${outs.length} daftar keluar ${day === ctx.today ? "hari ini" : `pada ${dayLabel}`} untuk ${scopeLabel}.`,
        ),
      ],
      table:
        ins.length + outs.length
          ? {
              columns: [L("Type", "Jenis"), L("Guest", "Tetamu"), L("Property", "Hartanah"), L("Guests", "Tetamu")],
              rows: [
                ...ins.map((b) => [L("Check-in", "Daftar masuk"), name(b.guest_id), prop(b.property_id), String(b.guests_count)]),
                ...outs.map((b) => [L("Check-out", "Daftar keluar"), name(b.guest_id), prop(b.property_id), String(b.guests_count)]),
              ],
            }
          : undefined,
      basis: L(`From non-cancelled bookings with a check-in or check-out date of ${fmtDate(day)}.`, `Daripada tempahan yang tidak dibatalkan dengan tarikh daftar masuk atau keluar ${fmtDate(day)}.`),
      followUps: suggestionsFor("summary"),
      link: { href: "/calendar", label: L("Open Calendar", "Buka Kalendar") },
    };
  }

  /* ── guests ── */
  if (has(q, /\b(guests?|tetamu|customers?|pelanggan|repeat|berulang|returning|setia)\b/)) {
    const stays = new Map<string, { count: number; spend: number }>();
    for (const b of ctx.data.bookings) {
      if (b.status === "cancelled" || b.status === "pending") continue;
      const s = stays.get(b.guest_id) ?? { count: 0, spend: 0 };
      s.count++;
      s.spend += b.total_amount;
      stays.set(b.guest_id, s);
    }
    const withStay = [...stays.values()];
    const repeat = withStay.filter((s) => s.count >= 2).length;
    const top = [...stays.entries()].sort((a, b) => b[1].spend - a[1].spend).slice(0, 5);
    if (ctx.guests.length === 0) {
      return { intent: "guests", lang, text: [L("There are no guests on this account yet.", "Belum ada tetamu dalam akaun ini.")], basis: L("No guest records found.", "Tiada rekod tetamu ditemui."), followUps: [], link: { href: "/guests", label: L("Open Guests", "Buka Tetamu") } };
    }
    return {
      intent: "guests",
      lang,
      text: [
        L(
          `You have ${ctx.guests.length} guests on record. ${repeat} of the ${withStay.length} who have stayed came back at least once (${percent(withStay.length ? (repeat / withStay.length) * 100 : 0)} repeat rate).`,
          `Anda mempunyai ${ctx.guests.length} tetamu dalam rekod. ${repeat} daripada ${withStay.length} yang pernah menginap kembali sekurang-kurangnya sekali (kadar berulang ${percent(withStay.length ? (repeat / withStay.length) * 100 : 0)}).`,
        ),
      ],
      table: top.length
        ? {
            columns: [L("Top guests by spending", "Tetamu teratas mengikut perbelanjaan"), L("Stays", "Penginapan"), L("Total", "Jumlah")],
            rows: top.map(([id, s]) => [ctx.guests.find((g) => g.id === id)?.full_name ?? "—", String(s.count), money(s.spend)]),
          }
        : undefined,
      basis: L("Counts confirmed, in-house and completed stays across all properties and all dates.", "Mengira penginapan yang disahkan, sedang menginap dan selesai merentas semua hartanah dan semua tarikh."),
      followUps: suggestionsFor("summary"),
      link: { href: "/guests", label: L("Open Guests", "Buka Tetamu") },
    };
  }

  /* ── housekeeping & maintenance ── */
  if (has(q, /\b(housekeeping|cleaning|cleaner|pembersihan|kemas|cuci|maintenance|penyelenggaraan|repair|baiki|rosak|issues?|isu)\b/)) {
    const tasks = property ? ctx.tasks.filter((t) => t.property_id === property.id) : ctx.tasks;
    const issues = property ? ctx.issues.filter((i) => i.property_id === property.id) : ctx.issues;
    const pending = tasks.filter((t) => t.status === "pending").length;
    const doing = tasks.filter((t) => t.status === "in_progress").length;
    const overdue = tasks.filter((t) => t.status !== "completed" && t.due_date < ctx.today).length;
    const open = issues.filter((i) => i.status !== "resolved");
    const est = open.reduce((s, i) => s + i.estimated_cost, 0);
    return {
      intent: "operations",
      lang,
      text: [
        L(
          `Housekeeping for ${scopeLabel}: ${pending} pending and ${doing} in progress${overdue ? `, of which ${overdue} ${overdue === 1 ? "is" : "are"} past the due date` : ""}.`,
          `Pembersihan untuk ${scopeLabel}: ${pending} belum mula dan ${doing} sedang dijalankan${overdue ? `, ${overdue} daripadanya sudah melepasi tarikh` : ""}.`,
        ),
        L(
          `Maintenance: ${open.length} open ${open.length === 1 ? "issue" : "issues"} with an estimated cost of ${money(est)}.`,
          `Penyelenggaraan: ${open.length} isu terbuka dengan anggaran kos ${money(est)}.`,
        ),
      ],
      facts: [
        { label: L("Cleaning pending", "Pembersihan belum mula"), value: String(pending) },
        { label: L("Cleaning overdue", "Pembersihan lewat"), value: String(overdue), tone: overdue ? "bad" : "good" },
        { label: L("Open issues", "Isu terbuka"), value: String(open.length), tone: open.length ? "neutral" : "good" },
        { label: L("Estimated repairs", "Anggaran pembaikan"), value: money(est) },
      ],
      basis: L(`From ${tasks.length} housekeeping tasks and ${issues.length} maintenance records.`, `Daripada ${tasks.length} tugasan pembersihan dan ${issues.length} rekod penyelenggaraan.`),
      followUps: suggestionsFor("summary"),
      link: { href: "/housekeeping", label: L("Open Housekeeping", "Buka Pembersihan") },
    };
  }

  /* ── profit / revenue / bookings / summary ── */
  const wantsProfit = has(q, /\b(profit|profits|untung|keuntungan|net|bersih|margin|earn(ed|ings)?)\b/);
  const wantsRevenue = has(q, /\b(revenue|hasil|pendapatan|income|sales|jualan|kutipan|turnover)\b/);
  const wantsBookings = has(q, /\b(bookings?|tempahan|reservations?)\b/);
  const wantsSummary = has(q, /\b(summary|summarise|summarize|ringkasan|rumusan|overview|prestasi|performance|how (is|are|was)|bagaimana|report|laporan|status)\b/);

  if (wantsProfit || wantsRevenue || wantsBookings || wantsSummary) {
    const k = kpis(data, period);
    const prev: Period = (() => {
      // Same-length window immediately before, month-aligned when the period is a calendar month.
      if (period.from === startOfMonth(period.from) && period.to === endOfMonth(period.from)) {
        const from = addMonths(period.from, -1);
        return { from, to: endOfMonth(from) };
      }
      const len = Math.round((Date.parse(period.to) - Date.parse(period.from)) / 86_400_000) + 1;
      return { from: addDays(period.from, -len), to: addDays(period.from, -1) };
    })();
    const pk = kpis(data, prev);
    const note = emptyNote(period, named.label);
    const delta = (cur: number, old: number) => {
      const d = pctChange(cur, old);
      return d === null ? "" : L(` (${d >= 0 ? "up" : "down"} ${Math.abs(d).toFixed(1)}% on the period before)`, ` (${d >= 0 ? "naik" : "turun"} ${Math.abs(d).toFixed(1)}% berbanding tempoh sebelumnya)`);
    };
    const margin = k.revenue > 0 ? (k.netProfit / k.revenue) * 100 : 0;
    const facts: HomaFact[] = [
      { label: L("Revenue", "Hasil"), value: money(k.revenue) },
      { label: L("Expenses", "Perbelanjaan"), value: money(k.expenses) },
      { label: L("Net profit", "Untung bersih"), value: money(k.netProfit), tone: k.netProfit >= 0 ? "good" : "bad" },
      { label: L("Bookings", "Tempahan"), value: String(k.bookings) },
      { label: L("Occupancy", "Penghunian"), value: percent(k.occupancy.rate, 1) },
      { label: L("Outstanding", "Tertunggak"), value: money(k.outstanding), tone: k.outstanding > 0 ? "bad" : "good" },
    ];
    let text: string[];
    let intent: string;
    if (wantsSummary && !wantsProfit && !wantsRevenue) {
      intent = "summary";
      text = [
        L(
          `${property ? scopeLabel : "Your business"} in ${named.label}: ${money(k.revenue)} revenue from ${k.bookings} bookings, ${money(k.expenses)} of expenses and a net profit of ${money(k.netProfit)}${delta(k.netProfit, pk.netProfit)}.`,
          `${property ? scopeLabel : "Perniagaan anda"} pada ${named.label}: hasil ${money(k.revenue)} daripada ${k.bookings} tempahan, perbelanjaan ${money(k.expenses)} dan untung bersih ${money(k.netProfit)}${delta(k.netProfit, pk.netProfit)}.`,
        ),
        L(
          `Occupancy is ${percent(k.occupancy.rate, 1)} (${k.occupancy.bookedNights} of ${k.occupancy.availableNights} nights) and ${money(k.outstanding)} is still outstanding across ${k.outstandingCount} bookings.`,
          `Kadar penghunian ialah ${percent(k.occupancy.rate, 1)} (${k.occupancy.bookedNights} daripada ${k.occupancy.availableNights} malam) dan ${money(k.outstanding)} masih tertunggak daripada ${k.outstandingCount} tempahan.`,
        ),
      ];
    } else if (wantsProfit) {
      intent = "profit";
      text = [
        L(
          `Net profit for ${scopeLabel} in ${named.label} is ${money(k.netProfit)}${delta(k.netProfit, pk.netProfit)}.`,
          `Untung bersih untuk ${scopeLabel} pada ${named.label} ialah ${money(k.netProfit)}${delta(k.netProfit, pk.netProfit)}.`,
        ),
        L(
          `That is ${money(k.revenue)} of revenue minus ${money(k.expenses)} of expenses${k.revenue > 0 ? `, a margin of ${percent(margin, 1)}` : ""}.`,
          `Iaitu hasil ${money(k.revenue)} tolak perbelanjaan ${money(k.expenses)}${k.revenue > 0 ? `, margin ${percent(margin, 1)}` : ""}.`,
        ),
      ];
    } else if (wantsRevenue) {
      intent = "revenue";
      text = [
        L(
          `Revenue for ${scopeLabel} in ${named.label} is ${money(k.revenue)}${delta(k.revenue, pk.revenue)}.`,
          `Hasil untuk ${scopeLabel} pada ${named.label} ialah ${money(k.revenue)}${delta(k.revenue, pk.revenue)}.`,
        ),
        L(
          `It is made up of ${money(k.income.accommodation)} accommodation, ${money(k.income.cleaning)} cleaning fees, ${money(k.income.extras)} extra charges and ${money(k.income.other)} other income.`,
          `Ia terdiri daripada penginapan ${money(k.income.accommodation)}, yuran pembersihan ${money(k.income.cleaning)}, caj tambahan ${money(k.income.extras)} dan pendapatan lain ${money(k.income.other)}.`,
        ),
      ];
    } else {
      intent = "bookings";
      text = [
        L(
          `${k.bookings} bookings check in during ${named.label} for ${scopeLabel}${delta(k.bookings, pk.bookings)}, worth ${money(k.revenue)}.`,
          `${k.bookings} tempahan daftar masuk pada ${named.label} untuk ${scopeLabel}${delta(k.bookings, pk.bookings)}, bernilai ${money(k.revenue)}.`,
        ),
      ];
    }
    if (period.to > ctx.today && period.from <= ctx.today) {
      text.push(
        L(
          "This period is still running: the figures include confirmed stays that have not happened yet.",
          "Tempoh ini masih berjalan: angka termasuk penginapan disahkan yang belum berlaku.",
        ),
      );
    }
    if (property) {
      text.push(L("Business-wide overheads are not allocated to a single property.", "Kos am perniagaan tidak diagihkan kepada satu hartanah."));
    }
    if (note) text.push(note);
    return {
      intent,
      lang,
      text,
      facts,
      basis:
        basis() +
        " " +
        L("Revenue is counted by check-in date (accounting view), not by when money was received.", "Hasil dikira mengikut tarikh daftar masuk (pandangan perakaunan), bukan bila wang diterima."),
      followUps: suggestionsFor(intent),
      link: { href: "/expenses", label: L("Open Finance", "Buka Kewangan") },
    };
  }

  /* ── fallback: be clear about what Homa can and cannot do ── */
  return {
    intent: "unknown",
    lang,
    text: [
      L(
        "I'm not able to answer that one. I can only work from the records in this account — bookings, payments, expenses, guests, housekeeping and maintenance — and I won't guess beyond them.",
        "Saya tidak dapat menjawab soalan itu. Saya hanya bekerja daripada rekod dalam akaun ini — tempahan, bayaran, perbelanjaan, tetamu, pembersihan dan penyelenggaraan — dan saya tidak akan meneka di luar itu.",
      ),
      L("Try one of these instead:", "Cuba salah satu daripada ini:"),
    ],
    basis: L("No calculation was run for this question.", "Tiada pengiraan dijalankan untuk soalan ini."),
    followUps: [
      L("What is my profit this month?", "Berapa keuntungan saya bulan ini?"),
      L("How much is outstanding?", "Berapa jumlah bayaran tertunggak?"),
      L("Which property generated the highest revenue?", "Hartanah mana yang menjana hasil tertinggi?"),
      L("Show my booking trends for the last 6 months.", "Tunjukkan trend tempahan saya untuk 6 bulan terakhir."),
    ],
  };
}
