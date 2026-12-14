import { describe, expect, it } from "vitest";
import { cashFlow, type Dataset, incomeBreakdown, kpis, occupancy, outstandingBalances, propertyPerformance, scopeToProperty, sourceBreakdown } from "../calc/finance";
import { buildDemoSnapshot } from "../data/seed";
import { lastMonths, monthPeriod } from "../dates";
import { round2 } from "../format";
import type { Booking, Payment, Property } from "../types";

const property = (id: string, over: Partial<Property> = {}): Property => ({
  id,
  business_id: "biz",
  name: id,
  description: "",
  address: "",
  city: "",
  state: "",
  photos: [],
  max_guests: 4,
  bedrooms: 2,
  bathrooms: 1,
  facilities: [],
  check_in_time: "15:00",
  check_out_time: "12:00",
  weekday_price: 200,
  weekend_price: 300,
  holiday_price: 400,
  cleaning_fee: 50,
  security_deposit: 0,
  status: "active",
  created_at: "",
  ...over,
});

let seq = 0;
const booking = (over: Partial<Booking>): Booking => {
  const accommodation_amount = over.accommodation_amount ?? 600;
  const cleaning_fee = over.cleaning_fee ?? 50;
  const extra_charges = over.extra_charges ?? 0;
  return {
    id: `b${++seq}`,
    business_id: "biz",
    reference: `HP-${seq}`,
    property_id: "p1",
    guest_id: "g1",
    check_in: "2027-03-10",
    check_out: "2027-03-13",
    guests_count: 2,
    source: "direct",
    status: "checked_out",
    deposit_amount: 0,
    special_requests: "",
    internal_notes: "",
    cancelled_at: null,
    created_at: "",
    ...over,
    accommodation_amount,
    cleaning_fee,
    extra_charges,
    total_amount: accommodation_amount + cleaning_fee + extra_charges,
  };
};
const pay = (booking_id: string, amount: number, paid_at: string, type: Payment["type"] = "payment"): Payment => ({
  id: `pay${++seq}`,
  business_id: "biz",
  booking_id,
  type,
  amount,
  method: "duitnow",
  reference: "",
  paid_at,
  verified: false,
  verified_by: null,
  notes: "",
  created_at: "",
});

const MARCH = monthPeriod("2027-03");

describe("accounting profit vs cash flow", () => {
  const march = booking({ check_in: "2027-03-10", check_out: "2027-03-13" }); // RM 650, paid in February
  const april = booking({ check_in: "2027-04-02", check_out: "2027-04-04", accommodation_amount: 400 }); // RM 450, deposit paid in March
  const data: Dataset = {
    properties: [property("p1")],
    bookings: [march, april],
    payments: [pay(march.id, 650, "2027-02-20"), pay(april.id, 150, "2027-03-25", "deposit")],
    expenses: [{ id: "e1", business_id: "biz", property_id: "p1", category: "electricity", amount: 120, date: "2027-03-05", vendor: "", description: "", created_at: "" }],
    income_entries: [{ id: "i1", business_id: "biz", property_id: null, amount: 30, date: "2027-03-08", description: "Late check-out", created_at: "" }],
    blocked_dates: [],
  };

  it("recognises revenue in the month of check-in", () => {
    const k = kpis(data, MARCH);
    expect(k.income).toMatchObject({ accommodation: 600, cleaning: 50, extras: 0, other: 30, total: 680 });
    expect(k.expenses).toBe(120);
    expect(k.netProfit).toBe(560);
    expect(k.bookings).toBe(1);
  });

  it("counts cash in the month money actually moved", () => {
    expect(cashFlow(data, MARCH)).toEqual({ received: 150, otherIncome: 30, refunds: 0, expenses: 120, net: 60 });
    expect(cashFlow(data, monthPeriod("2027-02")).received).toBe(650);
  });

  it("reports what is still owed", () => {
    const owed = outstandingBalances(data);
    expect(owed).toHaveLength(1);
    expect(owed[0].booking.id).toBe(april.id);
    expect(owed[0].summary.outstanding).toBe(300);
  });

  it("keeps a forfeited deposit on a cancelled booking as other income, and drops the stay", () => {
    const cancelled = booking({ status: "cancelled", check_in: "2027-03-20", check_out: "2027-03-22" });
    const withCancel = { ...data, bookings: [...data.bookings, cancelled], payments: [...data.payments, pay(cancelled.id, 100, "2027-03-01", "deposit")] };
    const inc = incomeBreakdown(withCancel, MARCH);
    expect(inc.accommodation).toBe(600);
    expect(inc.other).toBe(130);
    // fully refunded → nothing kept
    const refunded = { ...withCancel, payments: [...withCancel.payments, pay(cancelled.id, 100, "2027-03-02", "refund")] };
    expect(incomeBreakdown(refunded, MARCH).other).toBe(30);
  });

  it("leaves pending enquiries out of revenue but counts them as bookings", () => {
    const pending = booking({ status: "pending", check_in: "2027-03-15", check_out: "2027-03-16" });
    const k = kpis({ ...data, bookings: [...data.bookings, pending] }, MARCH);
    expect(k.revenue).toBe(680);
    expect(k.bookings).toBe(2);
  });
});

describe("occupancy", () => {
  it("is booked nights over available nights, clipped to the period", () => {
    const data: Dataset = {
      properties: [property("p1"), property("p2")],
      bookings: [
        booking({ property_id: "p1", check_in: "2027-02-27", check_out: "2027-03-03" }), // 2 nights in March
        booking({ property_id: "p2", check_in: "2027-03-30", check_out: "2027-04-02" }), // 2 nights in March
        booking({ property_id: "p2", status: "pending", check_in: "2027-03-05", check_out: "2027-03-08" }),
      ],
      payments: [],
      expenses: [],
      income_entries: [],
      blocked_dates: [{ id: "k", business_id: "biz", property_id: "p1", start_date: "2027-03-10", end_date: "2027-03-12", reason: "", created_at: "" }],
    };
    const o = occupancy(data, MARCH);
    expect(o.bookedNights).toBe(4);
    expect(o.availableNights).toBe(2 * 31 - 2);
    expect(o.rate).toBeCloseTo((4 / 60) * 100, 6);
  });

  it("ignores inactive properties and never divides by zero", () => {
    const data: Dataset = { properties: [property("p1", { status: "inactive" })], bookings: [booking({})], payments: [], expenses: [], income_entries: [], blocked_dates: [] };
    expect(occupancy(data, MARCH)).toEqual({ bookedNights: 0, availableNights: 0, rate: 0 });
  });
});

describe("demo account is internally consistent", () => {
  const snap = buildDemoSnapshot("2026-12-14");
  const data: Dataset = snap;
  const months = lastMonths(12, "2026-12-14");

  it("has the three demo properties and no double bookings", () => {
    expect(snap.properties.map((p) => p.name)).toEqual(["Cameron Highland Villa", "The Mossy Cottage", "Family Homestay"]);
    const occupying = snap.bookings.filter((b) => ["confirmed", "checked_in", "checked_out"].includes(b.status));
    for (const a of occupying) {
      for (const b of occupying) {
        if (a.id >= b.id || a.property_id !== b.property_id) continue;
        expect(a.check_in < b.check_out && b.check_in < a.check_out, `${a.reference} overlaps ${b.reference}`).toBe(false);
      }
    }
  });

  it("stores totals that equal their parts and never over-collects", () => {
    for (const b of snap.bookings) {
      expect(b.total_amount).toBe(round2(b.accommodation_amount + b.cleaning_fee + b.extra_charges));
      expect(b.deposit_amount).toBeLessThanOrEqual(b.total_amount);
    }
    for (const row of outstandingBalances(data)) expect(row.summary.outstanding).toBeGreaterThan(0);
  });

  it("per-property revenue adds up to the business total", () => {
    for (const key of months) {
      const p = monthPeriod(key);
      const total = kpis(data, p);
      const perProperty = propertyPerformance(data, p);
      // Other income not tied to a property is the only part that is not allocated.
      const unallocated = snap.income_entries.filter((e) => e.property_id === null && e.date >= p.from && e.date <= p.to).reduce((s, e) => s + e.amount, 0);
      expect(round2(perProperty.reduce((s, r) => s + r.revenue, 0) + unallocated)).toBe(total.revenue);
      expect(perProperty.reduce((s, r) => s + r.bookings, 0)).toBe(total.bookings);
    }
  });

  it("booking sources add up to the booking count", () => {
    const p = monthPeriod("2026-11");
    expect(sourceBreakdown(data, p).reduce((s, r) => s + r.bookings, 0)).toBe(kpis(data, p).bookings);
  });

  it("scoping to a property keeps only that property's records", () => {
    const id = snap.properties[0].id;
    const scoped = scopeToProperty(data, id);
    expect(scoped.bookings.every((b) => b.property_id === id)).toBe(true);
    expect(scoped.payments.every((pm) => scoped.bookings.some((b) => b.id === pm.booking_id))).toBe(true);
    expect(scoped.expenses.every((e) => e.property_id === id)).toBe(true);
  });
});
