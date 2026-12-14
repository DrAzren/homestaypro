import { describe, expect, it } from "vitest";
import { kpis, outstandingBalances, propertyPerformance } from "../calc/finance";
import { buildDemoSnapshot } from "../data/seed";
import { monthPeriod, presetPeriod } from "../dates";
import { money } from "../format";
import { askHoma, type HomaContext } from "../homa/engine";

const TODAY = "2026-12-14";
const snap = buildDemoSnapshot(TODAY);
const ctx: HomaContext = { data: snap, guests: snap.guests, tasks: snap.housekeeping_tasks, issues: snap.maintenance_issues, lang: "en", today: TODAY };
const ask = (q: string, over: Partial<HomaContext> = {}) => askHoma(q, { ...ctx, ...over });
const all = (a: ReturnType<typeof ask>) => [...a.text, ...(a.facts ?? []).map((f) => f.value), ...(a.table?.rows.flat() ?? []), ...(a.bars?.items.map((i) => `${i.label} ${i.display}`) ?? [])].join(" ");

describe("Homa answers the example questions from stored records", () => {
  it("Berapa keuntungan saya bulan ini? → this month's net profit, in Malay", () => {
    const a = ask("Berapa keuntungan saya bulan ini?");
    expect(a.intent).toBe("profit");
    expect(a.lang).toBe("ms");
    expect(a.text[0]).toContain(money(kpis(snap, presetPeriod("month", TODAY)).netProfit));
  });

  it("Which property generated the highest revenue? → top of the revenue ranking", () => {
    const a = ask("Which property generated the highest revenue?");
    expect(a.intent).toBe("top_property");
    const top = propertyPerformance(snap, presetPeriod("year", TODAY))[0];
    expect(a.text[0]).toContain(top.property.name);
    expect(a.text[0]).toContain(money(top.revenue));
  });

  it("Berapa jumlah outstanding payment? → total owed", () => {
    const a = ask("Berapa jumlah outstanding payment?");
    expect(a.intent).toBe("outstanding");
    const total = outstandingBalances(snap).reduce((s, r) => s + r.summary.outstanding, 0);
    expect(a.text[0]).toContain(money(total));
  });

  it("Show my booking trends for the last 6 months. → six monthly bars", () => {
    const a = ask("Show my booking trends for the last 6 months.");
    expect(a.intent).toBe("trends");
    expect(a.bars?.items).toHaveLength(6);
    expect(a.bars?.items.at(-1)?.value).toBe(kpis(snap, monthPeriod("2026-12")).bookings);
  });

  it("Compare November and December revenue. → both months side by side", () => {
    const a = ask("Compare November and December revenue.");
    expect(a.intent).toBe("compare");
    const revenueRow = a.table!.rows[0];
    expect(revenueRow[1]).toBe(money(kpis(snap, monthPeriod("2026-11")).revenue));
    expect(revenueRow[2]).toBe(money(kpis(snap, monthPeriod("2026-12")).revenue));
  });

  it("Which property has the lowest occupancy rate? → lowest of the ranking", () => {
    const a = ask("Which property has the lowest occupancy rate?");
    expect(a.intent).toBe("occupancy");
    const lowest = [...propertyPerformance(snap, presetPeriod("month", TODAY))].sort((x, y) => x.occupancy - y.occupancy)[0];
    expect(a.text[0]).toContain(lowest.property.name);
  });
});

describe("Homa stays honest", () => {
  it("says so when the account has no records, instead of inventing figures", () => {
    const empty = { properties: [], bookings: [], payments: [], expenses: [], income_entries: [], blocked_dates: [] };
    const a = ask("What is my profit this month?", { data: empty, guests: [], tasks: [], issues: [] });
    expect(a.intent).toBe("no_data");
    expect(all(a)).not.toMatch(/RM\s?\d/);
  });

  it("flags a period with nothing recorded", () => {
    const a = ask("What was my revenue in March 2020?");
    expect(a.text.join(" ")).toMatch(/no bookings, payments or expenses recorded/);
    expect(a.facts?.[0].value).toBe(money(0));
  });

  it("admits when it cannot answer", () => {
    const a = ask("What will the weather be in Cameron Highlands next week?");
    expect(a.intent).toBe("unknown");
    expect(all(a)).not.toMatch(/RM\s?\d/);
  });

  it("narrows to a property named in the question", () => {
    const a = ask("What is the revenue for Mossy Cottage this month?");
    const cottage = propertyPerformance(snap, presetPeriod("month", TODAY)).find((p) => p.property.name === "The Mossy Cottage")!;
    expect(a.text[0]).toContain("The Mossy Cottage");
    expect(a.text[0]).toContain(money(cottage.revenue));
  });

  it("finds the seeded electricity spike", () => {
    const a = ask("Are there any unusual expense increases?");
    expect(a.intent).toBe("unusual_expenses");
    expect(all(a)).toContain("Electricity");
  });

  it("answers in the interface language when the question gives no hint", () => {
    expect(ask("profit", { lang: "ms" }).lang).toBe("ms");
    expect(ask("profit", { lang: "en" }).lang).toBe("en");
  });
});
