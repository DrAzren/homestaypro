import { describe, expect, it } from "vitest";
import { findConflicts, makeReference, nights, paymentSummary, quoteStay } from "../calc/bookings";
import type { BlockedDate, Booking, Payment } from "../types";

const booking = (over: Partial<Booking>): Booking => ({
  id: "b1",
  business_id: "biz",
  reference: "HP-2701-0001",
  property_id: "p1",
  guest_id: "g1",
  check_in: "2027-01-10",
  check_out: "2027-01-13",
  guests_count: 2,
  source: "direct",
  status: "confirmed",
  accommodation_amount: 900,
  cleaning_fee: 80,
  extra_charges: 20,
  total_amount: 1000,
  deposit_amount: 300,
  special_requests: "",
  internal_notes: "",
  cancelled_at: null,
  created_at: "2027-01-01T00:00:00Z",
  ...over,
});

const payment = (over: Partial<Payment>): Payment => ({
  id: "pay" + Math.random(),
  business_id: "biz",
  booking_id: "b1",
  type: "deposit",
  amount: 300,
  method: "duitnow",
  reference: "",
  paid_at: "2027-01-02",
  verified: false,
  verified_by: null,
  notes: "",
  created_at: "2027-01-02T00:00:00Z",
  ...over,
});

describe("stay length and pricing", () => {
  it("counts nights with an exclusive check-out", () => {
    expect(nights({ check_in: "2027-01-10", check_out: "2027-01-13" })).toBe(3);
  });

  it("prices weekday, weekend and public-holiday nights separately", () => {
    const rates = { weekday_price: 200, weekend_price: 300, holiday_price: 400, cleaning_fee: 80 };
    // Thu 14 → Sun 17 Jan 2027: Thu (weekday), Fri + Sat (weekend)
    const q = quoteStay(rates, "2027-01-14", "2027-01-17");
    expect(q.nights).toBe(3);
    expect(q.accommodation).toBe(200 + 300 + 300);
    expect(q.total).toBe(880);
    // New Year's Day is a public holiday
    const ny = quoteStay(rates, "2027-01-01", "2027-01-02");
    expect(ny.breakdown).toEqual([{ kind: "holiday", nights: 1, rate: 400, amount: 400 }]);
  });

  it("returns an empty quote for an invalid range", () => {
    const q = quoteStay({ weekday_price: 200, weekend_price: 300, holiday_price: 400, cleaning_fee: 80 }, "2027-01-17", "2027-01-14");
    expect(q).toMatchObject({ nights: 0, accommodation: 0, cleaning_fee: 0, total: 0 });
  });
});

describe("booking conflicts", () => {
  const existing = [booking({})];

  it("detects an overlap on the same property", () => {
    const c = findConflicts({ property_id: "p1", check_in: "2027-01-12", check_out: "2027-01-15" }, existing);
    expect(c).toHaveLength(1);
    expect(c[0].type).toBe("booking");
  });

  it("allows back-to-back stays (check-out day equals the next check-in day)", () => {
    expect(findConflicts({ property_id: "p1", check_in: "2027-01-13", check_out: "2027-01-15" }, existing)).toHaveLength(0);
    expect(findConflicts({ property_id: "p1", check_in: "2027-01-08", check_out: "2027-01-10" }, existing)).toHaveLength(0);
  });

  it("ignores other properties, the booking itself, pending and cancelled bookings", () => {
    expect(findConflicts({ property_id: "p2", check_in: "2027-01-10", check_out: "2027-01-13" }, existing)).toHaveLength(0);
    expect(findConflicts({ id: "b1", property_id: "p1", check_in: "2027-01-11", check_out: "2027-01-14" }, existing)).toHaveLength(0);
    for (const status of ["pending", "cancelled"] as const) {
      expect(findConflicts({ property_id: "p1", check_in: "2027-01-10", check_out: "2027-01-13" }, [booking({ status })])).toHaveLength(0);
    }
  });

  it("treats checked-in and checked-out stays as occupying", () => {
    for (const status of ["checked_in", "checked_out"] as const) {
      expect(findConflicts({ property_id: "p1", check_in: "2027-01-11", check_out: "2027-01-12" }, [booking({ status })])).toHaveLength(1);
    }
  });

  it("detects blocked dates", () => {
    const block: BlockedDate = { id: "k1", business_id: "biz", property_id: "p1", start_date: "2027-02-01", end_date: "2027-02-05", reason: "", created_at: "" };
    expect(findConflicts({ property_id: "p1", check_in: "2027-02-04", check_out: "2027-02-06" }, [], [block])[0].type).toBe("blocked");
    expect(findConflicts({ property_id: "p1", check_in: "2027-02-05", check_out: "2027-02-06" }, [], [block])).toHaveLength(0);
  });
});

describe("payment position", () => {
  const b = booking({});

  it("is unpaid with no payments", () => {
    expect(paymentSummary(b, [])).toMatchObject({ paid: 0, outstanding: 1000, status: "unpaid" });
  });

  it("is partially paid after the deposit and fully paid after the balance", () => {
    const deposit = payment({});
    expect(paymentSummary(b, [deposit])).toMatchObject({ paid: 300, outstanding: 700, status: "partial" });
    expect(paymentSummary(b, [deposit, payment({ type: "balance", amount: 700 })])).toMatchObject({ paid: 1000, outstanding: 0, status: "paid" });
  });

  it("subtracts refunds and reports a fully refunded booking", () => {
    const s = paymentSummary(booking({ status: "cancelled" }), [payment({}), payment({ type: "refund", amount: 300 })]);
    expect(s).toMatchObject({ paid: 300, refunded: 300, net: 0, status: "refunded" });
  });

  it("counts payments that nobody has verified yet", () => {
    const s = paymentSummary(b, [payment({ verified: true, verified_by: "Azren" }), payment({ type: "balance", amount: 200 })]);
    expect(s.unverified).toBe(1);
  });
});

describe("references", () => {
  it("formats HP-YYMM-0001", () => {
    expect(makeReference(1, "2027-03-09")).toBe("HP-2703-0001");
    expect(makeReference(412, "2026-12-31")).toBe("HP-2612-0412");
  });
});
