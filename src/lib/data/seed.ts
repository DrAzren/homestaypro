import { makeReference, quoteStay } from "../calc/bookings";
import { DEFAULT_CHECKLIST } from "../constants";
import { addDays, addMonths, diffDays, monthKey, rangesOverlap, startOfMonth, today as klToday, weekday } from "../dates";
import { round2 } from "../format";
import type {
  BlockedDate,
  Booking,
  BookingSource,
  BookingStatus,
  Expense,
  ExpenseCategory,
  Guest,
  HousekeepingTask,
  IncomeEntry,
  Invoice,
  ISODate,
  MaintenanceIssue,
  Payment,
  PaymentMethod,
  Property,
  Snapshot,
  Staff,
} from "../types";

/**
 * Demonstration account: Azren Hospitality Group.
 *
 * Everything here is fictional sample data. It is generated relative to
 * today's date with a fixed random seed, so the demo always looks current
 * and every visitor sees the same business.
 */

export const DEMO_BUSINESS_ID = "demo-business";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GUESTS: [name: string, country: string, pref: string][] = [
  ["Ahmad Faizal bin Rahman", "Malaysia", "Prefers ground-floor room for elderly parents."],
  ["Nur Aisyah binti Hassan", "Malaysia", "Needs baby cot and high chair."],
  ["Tan Wei Ling", "Malaysia", "Late check-in, usually arrives after 8pm."],
  ["Lim Chee Keong", "Malaysia", ""],
  ["Priya a/p Subramaniam", "Malaysia", "Vegetarian household — separate cookware appreciated."],
  ["Muhammad Haziq bin Zulkifli", "Malaysia", "Books for family gatherings, asks for extra mattresses."],
  ["Wong Mei Yee", "Malaysia", ""],
  ["Farah Nadia binti Ismail", "Malaysia", "Requests BBQ set every stay."],
  ["Rajesh Kumar", "Malaysia", ""],
  ["Siti Khadijah binti Yusof", "Malaysia", "Requests prayer mats and qibla direction."],
  ["Daniel Lee Jia Hao", "Malaysia", ""],
  ["Kavitha a/p Maniam", "Malaysia", ""],
  ["Amirul Hakim bin Roslan", "Malaysia", "Company retreat organiser — needs invoice with SSM number."],
  ["Chong Siew Ling", "Malaysia", ""],
  ["Nor Azlina binti Ahmad", "Malaysia", "Allergic to feather pillows."],
  ["Vikram Nair", "Malaysia", ""],
  ["Hafizah binti Mohd Noor", "Malaysia", ""],
  ["Jason Ong Kah Wai", "Malaysia", "Travels with a small dog — confirm pet policy."],
  ["Zulkarnain bin Abdullah", "Malaysia", ""],
  ["Goh Pei Shan", "Malaysia", ""],
  ["Aiman Syazwan bin Kamal", "Malaysia", ""],
  ["Sharifah Aminah binti Syed Ali", "Malaysia", "Early check-in when possible."],
  ["Thinesh a/l Rajan", "Malaysia", ""],
  ["Intan Suraya binti Jamil", "Malaysia", ""],
  ["Ng Boon Huat", "Malaysia", "Steamboat set on arrival."],
  ["Khairul Anwar bin Salleh", "Malaysia", ""],
  ["Michelle Teo", "Singapore", "Pays by bank transfer in advance."],
  ["Budi Santoso", "Indonesia", ""],
  ["Hajah Rosnah binti Haji Ibrahim", "Brunei", "Large family group, two cars."],
  ["Sarah Thompson", "United Kingdom", "Interested in tea plantation tours."],
  ["Kenji Watanabe", "Japan", ""],
  ["Marcus Lim", "Singapore", ""],
];

const MALAY_M = ["Hafiz", "Azlan", "Syafiq", "Faris", "Iskandar", "Luqman", "Danial", "Irfan", "Shahrul", "Nazri", "Fikri", "Zaid", "Afiq", "Hakimi"];
const MALAY_F = ["Nurul Huda", "Aina Sofea", "Balqis", "Nabila", "Syahirah", "Amira", "Liyana", "Hidayah", "Zulaikha", "Farhana", "Izzati", "Maisarah", "Athirah", "Wardina"];
const MALAY_FATHERS = ["Abdullah", "Ismail", "Othman", "Hamzah", "Razak", "Yaakob", "Mansor", "Bakar", "Hashim", "Idris", "Latif", "Daud", "Shukor", "Zainal"];
const CHINESE_SURNAMES = ["Tan", "Lim", "Lee", "Wong", "Ng", "Chan", "Teoh", "Yap", "Low", "Chin", "Ooi", "Khoo", "Liew", "Foo"];
const CHINESE_GIVEN = ["Jia Wen", "Kok Leong", "Hui Min", "Wei Jie", "Shu Fen", "Zhi Hao", "Li Ting", "Chun Hoe", "Yee Ling", "Kah Seng", "Xin Yi", "Boon Keat", "Mei Xuan", "Jun Hong"];
const INDIAN_M = ["Suresh", "Ganesh", "Arun", "Prakash", "Dinesh", "Mohan", "Saravanan", "Kumaran"];
const INDIAN_F = ["Shalini", "Devi", "Anitha", "Revathi", "Kumari", "Lakshmi", "Thivya", "Sangeetha"];
const INDIAN_FATHERS = ["Krishnan", "Muthu", "Ramasamy", "Govindasamy", "Balakrishnan", "Selvam", "Arumugam", "Chandran"];

const SOURCE_WEIGHTS: [BookingSource, number][] = [
  ["whatsapp", 30],
  ["airbnb", 24],
  ["booking_com", 14],
  ["agoda", 9],
  ["facebook", 8],
  ["direct", 9],
  ["walk_in", 3],
  ["other", 3],
];

const OTA: BookingSource[] = ["airbnb", "booking_com", "agoda"];

interface PropSpec {
  id: string;
  gapMax: number;
  anchor: [startOffset: number, endOffset: number];
  cleaner: string;
}

export function buildDemoSnapshot(now: ISODate = klToday()): Snapshot {
  const rand = mulberry32(20270101);
  const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
  const chance = (p: number) => rand() < p;
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];
  const weighted = <T,>(pairs: readonly (readonly [T, number])[]): T => {
    const total = pairs.reduce((s, [, w]) => s + w, 0);
    let r = rand() * total;
    for (const [v, w] of pairs) if ((r -= w) <= 0) return v;
    return pairs[0][0];
  };
  const ts = (d: ISODate, hour = 10) => `${d}T${String(hour).padStart(2, "0")}:${String(int(0, 59)).padStart(2, "0")}:00+08:00`;
  const biz = DEMO_BUSINESS_ID;
  const created = addMonths(now, -18);

  /* ── Staff ─────────────────────────────────────────────── */
  const staff: Staff[] = [
    ["s-owner", "Azren", "owner", "+60 12-345 6789", "owner@azrenhospitality.example"],
    ["s-admin", "Nurul Aina binti Razak", "admin", "+60 13-220 4471", "aina@azrenhospitality.example"],
    ["s-manager", "Hafiz bin Rahman", "manager", "+60 19-774 5120", "hafiz@azrenhospitality.example"],
    ["s-cleaner-1", "Siti Aminah binti Daud", "cleaner", "+60 17-903 2284", ""],
    ["s-cleaner-2", "Ravi a/l Muthu", "cleaner", "+60 16-441 7035", ""],
    ["s-cleaner-3", "Tan Mei Ling", "cleaner", "+60 11-2630 9918", ""],
  ].map(([id, full_name, role, phone, email]) => ({
    id,
    business_id: biz,
    full_name,
    role: role as Staff["role"],
    phone,
    email,
    active: true,
    user_id: null,
    created_at: ts(created),
  }));

  /* ── Properties ────────────────────────────────────────── */
  const properties: Property[] = [
    {
      id: "p-villa",
      business_id: biz,
      name: "Cameron Highland Villa",
      description:
        "A five-bedroom mock-Tudor villa overlooking the tea terraces of Brinchang. Stone fireplace, wrap-around garden and room for the whole extended family.",
      address: "Lot 18, Jalan Sungai Palas, 39100 Brinchang",
      city: "Brinchang",
      state: "Pahang",
      photos: ["/images/properties/villa-1.webp", "/images/properties/villa-2.webp", "/images/properties/villa-3.webp"],
      max_guests: 12,
      bedrooms: 5,
      bathrooms: 4,
      facilities: ["wifi", "water_heater", "kitchen", "parking", "tv", "bbq", "steamboat", "fireplace", "garden", "prayer_room", "muslim_friendly"],
      check_in_time: "15:00",
      check_out_time: "12:00",
      weekday_price: 680,
      weekend_price: 850,
      holiday_price: 1050,
      cleaning_fee: 120,
      security_deposit: 300,
      status: "active",
      created_at: ts(created),
    },
    {
      id: "p-cottage",
      business_id: biz,
      name: "The Mossy Cottage",
      description:
        "A snug two-bedroom stone cottage at the edge of the mossy forest in Tanah Rata. Wood stove, reading nook and misty mornings — made for couples and small families.",
      address: "No. 7, Lorong Perdah, 39000 Tanah Rata",
      city: "Tanah Rata",
      state: "Pahang",
      photos: ["/images/properties/cottage-1.webp", "/images/properties/cottage-2.webp", "/images/properties/cottage-3.webp"],
      max_guests: 4,
      bedrooms: 2,
      bathrooms: 1,
      facilities: ["wifi", "water_heater", "kitchen", "parking", "tv", "fireplace", "garden", "steamboat"],
      check_in_time: "15:00",
      check_out_time: "11:00",
      weekday_price: 320,
      weekend_price: 420,
      holiday_price: 520,
      cleaning_fee: 70,
      security_deposit: 150,
      status: "active",
      created_at: ts(addMonths(created, 2)),
    },
    {
      id: "p-family",
      business_id: biz,
      name: "Family Homestay",
      description:
        "A bright double-storey semi-D in Nilai, ten minutes from the university belt and 25 minutes from KLIA. Four air-conditioned bedrooms and parking for three cars.",
      address: "No. 22, Jalan Desa Melati 3/2, Bandar Baru Nilai, 71800 Nilai",
      city: "Nilai",
      state: "Negeri Sembilan",
      photos: ["/images/properties/family-1.webp", "/images/properties/family-2.webp", "/images/properties/family-3.webp"],
      max_guests: 10,
      bedrooms: 4,
      bathrooms: 3,
      facilities: ["wifi", "aircond", "water_heater", "kitchen", "parking", "tv", "washing_machine", "karaoke", "baby_cot", "muslim_friendly"],
      check_in_time: "15:00",
      check_out_time: "12:00",
      weekday_price: 280,
      weekend_price: 360,
      holiday_price: 450,
      cleaning_fee: 80,
      security_deposit: 200,
      status: "active",
      created_at: ts(addMonths(created, 5)),
    },
  ];
  const propById = new Map(properties.map((p) => [p.id, p]));

  /* ── Guests ────────────────────────────────────────────── */
  const prefixes = ["12", "13", "16", "17", "18", "19", "11"];
  const guests: Guest[] = GUESTS.map(([full_name, country, preferences], i) => {
    const first = full_name.split(" ")[0].toLowerCase().replace(/[^a-z]/g, "");
    const code = country === "Singapore" ? "+65 9" : country === "Indonesia" ? "+62 81" : country === "Brunei" ? "+673 8" : country === "United Kingdom" ? "+44 77" : country === "Japan" ? "+81 90" : `+60 ${pick(prefixes)}`;
    return {
      id: `g-${String(i + 1).padStart(2, "0")}`,
      business_id: biz,
      full_name,
      phone: `${code}-${int(200, 999)} ${int(1000, 9999)}`,
      email: chance(0.8) ? `${first}${int(10, 99)}@example.com` : "",
      country,
      preferences,
      notes: "",
      created_at: ts(addDays(now, -int(60, 400))),
    };
  });
  // A core of regulars returns; most other stays are first-time guests, as in a real homestay.
  const usedNames = new Set(guests.map((g) => g.full_name));
  const walkInGuest = (seenOn: ISODate): Guest => {
    let full_name = "";
    let country = "Malaysia";
    for (let tries = 0; tries < 40 && (!full_name || usedNames.has(full_name)); tries++) {
      const kind = weighted([["malay", 52], ["chinese", 26], ["indian", 12], ["abroad", 10]] as const);
      country = "Malaysia";
      if (kind === "malay") {
        full_name = chance(0.5) ? `${pick(MALAY_M)} bin ${pick(MALAY_FATHERS)}` : `${pick(MALAY_F)} binti ${pick(MALAY_FATHERS)}`;
      } else if (kind === "chinese") {
        full_name = `${pick(CHINESE_SURNAMES)} ${pick(CHINESE_GIVEN)}`;
      } else if (kind === "indian") {
        full_name = chance(0.5) ? `${pick(INDIAN_M)} a/l ${pick(INDIAN_FATHERS)}` : `${pick(INDIAN_F)} a/p ${pick(INDIAN_FATHERS)}`;
      } else {
        full_name = `${pick(CHINESE_GIVEN)} ${pick(CHINESE_SURNAMES)}`;
        country = "Singapore";
      }
    }
    usedNames.add(full_name);
    const first = full_name.split(" ")[0].toLowerCase().replace(/[^a-z]/g, "");
    const guest: Guest = {
      id: `g-${String(guests.length + 1).padStart(3, "0")}`,
      business_id: biz,
      full_name,
      phone: `${country === "Singapore" ? "+65 9" : `+60 ${pick(prefixes)}`}-${int(200, 999)} ${int(1000, 9999)}`,
      email: chance(0.6) ? `${first}${int(10, 99)}@example.com` : "",
      country,
      preferences: "",
      notes: "",
      created_at: ts(seenOn),
    };
    guests.push(guest);
    return guest;
  };
  const regulars = guests.slice();
  const pickGuest = (seenOn: ISODate) => (chance(0.22) ? regulars[int(0, 8)] : chance(0.3) ? pick(regulars) : walkInGuest(seenOn));

  /* ── Blocked dates ─────────────────────────────────────── */
  const blocked_dates: BlockedDate[] = [
    {
      id: "k-1",
      business_id: biz,
      property_id: "p-villa",
      start_date: addDays(now, 19),
      end_date: addDays(now, 22),
      reason: "Owner's family stay",
      created_at: ts(addDays(now, -12)),
    },
    {
      id: "k-2",
      business_id: biz,
      property_id: "p-family",
      start_date: addDays(now, 9),
      end_date: addDays(now, 11),
      reason: "Repainting upstairs bedrooms",
      created_at: ts(addDays(now, -6)),
    },
  ];

  /* ── Bookings ──────────────────────────────────────────── */
  const specs: PropSpec[] = [
    { id: "p-villa", gapMax: 4, anchor: [-2, 0], cleaner: "s-cleaner-1" }, // checks out today
    { id: "p-cottage", gapMax: 3, anchor: [0, 2], cleaner: "s-cleaner-2" }, // checks in today
    { id: "p-family", gapMax: 7, anchor: [-1, 2], cleaner: "s-cleaner-3" }, // in house
  ];
  const horizonPast = addDays(now, -370);
  const horizonFuture = addDays(now, 70);
  const stayLength = () => weighted([[1, 22], [2, 42], [3, 24], [4, 9], [5, 3]] as const);
  const busySeason = (d: ISODate) => ["03", "05", "06", "08", "09", "12"].includes(d.slice(5, 7));
  const gap = (spec: PropSpec, d: ISODate) => Math.floor(rand() * (spec.gapMax + 1) * (busySeason(d) ? 0.6 : 1));
  const blockedFor = (pid: string, a: ISODate, b: ISODate) =>
    blocked_dates.find((k) => k.property_id === pid && rangesOverlap(a, b, k.start_date, k.end_date));

  const stays: { property_id: string; check_in: ISODate; check_out: ISODate }[] = [];
  for (const spec of specs) {
    const a = { property_id: spec.id, check_in: addDays(now, spec.anchor[0]), check_out: addDays(now, spec.anchor[1]) };
    stays.push(a);
    // Walk backwards through the past year
    let cursor = a.check_in;
    for (;;) {
      const end = addDays(cursor, -gap(spec, cursor));
      const start = addDays(end, -stayLength());
      if (start < horizonPast) break;
      stays.push({ property_id: spec.id, check_in: start, check_out: end });
      cursor = start;
    }
    // …and forwards into upcoming reservations
    cursor = a.check_out;
    for (;;) {
      let start = addDays(cursor, gap(spec, cursor) + (diffDays(now, cursor) > 21 ? int(0, 4) : 0));
      // Nudge some arrivals to Friday, the way real demand clusters
      if (chance(0.4)) while (weekday(start) !== 5 && diffDays(cursor, start) < 6) start = addDays(start, 1);
      if (start > horizonFuture) break;
      const end = addDays(start, stayLength());
      const block = blockedFor(spec.id, start, end);
      if (block) {
        cursor = block.end_date;
        continue;
      }
      stays.push({ property_id: spec.id, check_in: start, check_out: end });
      cursor = end;
    }
  }
  stays.sort((x, y) => (x.check_in < y.check_in ? -1 : x.check_in > y.check_in ? 1 : 0));

  const bookings: Booking[] = [];
  const payments: Payment[] = [];
  let payN = 0;
  const methodFor = (source: BookingSource): PaymentMethod =>
    OTA.includes(source)
      ? "online"
      : weighted([["duitnow", 40], ["bank_transfer", 34], ["cash", 14], ["card", 12]] as const);
  const refFor = (m: PaymentMethod, source: BookingSource) =>
    m === "cash"
      ? ""
      : m === "online"
        ? `${source === "airbnb" ? "ABNB" : source === "agoda" ? "AGD" : "BDC"}-${int(100000, 999999)}`
        : m === "duitnow"
          ? `DN${int(10000000, 99999999)}`
          : m === "card"
            ? `CARD-${int(1000, 9999)}`
            : `${pick(["MBB", "CIMB", "PBB", "RHB", "BIMB"])}${int(1000000, 9999999)}`;
  const addPayment = (b: Booking, type: Payment["type"], amount: number, paid_at: ISODate, method: PaymentMethod) => {
    if (amount <= 0) return;
    const age = diffDays(paid_at, now);
    const verified = age > 5 || (age > 1 && chance(0.5));
    payments.push({
      id: `pay-${String(++payN).padStart(4, "0")}`,
      business_id: biz,
      booking_id: b.id,
      type,
      amount: round2(amount),
      method,
      reference: refFor(method, b.source),
      paid_at,
      verified,
      verified_by: verified ? (chance(0.6) ? "Nurul Aina binti Razak" : "Azren") : null,
      notes: "",
      created_at: ts(paid_at, 11),
    });
  };

  stays.forEach((s, i) => {
    const property = propById.get(s.property_id)!;
    const q = quoteStay(property, s.check_in, s.check_out);
    const isAnchorOut = s.property_id === "p-villa" && s.check_out === now;
    let status: BookingStatus;
    if (s.check_out <= now) status = !isAnchorOut && chance(0.07) ? "cancelled" : "checked_out";
    else if (s.check_in < now) status = "checked_in";
    else if (s.check_in === now) status = "confirmed";
    else status = diffDays(now, s.check_in) < 8 || chance(0.68) ? "confirmed" : "pending";

    const source = weighted(SOURCE_WEIGHTS);
    const extra = chance(0.14) ? int(3, 15) * 10 : 0;
    const total = round2(q.total + extra);
    const lead = int(3, 45);
    const bookedOn = s.check_in > now ? addDays(now, -int(0, 24)) : addDays(s.check_in, -lead);
    const requests = chance(0.22)
      ? pick([
          "Early check-in at 1pm if possible.",
          "Celebrating a birthday — would like help arranging a cake.",
          "Need two extra mattresses.",
          "Arriving late, around 10pm.",
          "Please prepare the steamboat set.",
          "Travelling with elderly parents; ground-floor bedroom preferred.",
          "Would like BBQ pit and charcoal ready.",
        ])
      : "";
    const b: Booking = {
      id: `b-${String(i + 1).padStart(4, "0")}`,
      business_id: biz,
      reference: makeReference(i + 1, s.check_in),
      property_id: s.property_id,
      guest_id: pickGuest(bookedOn).id,
      check_in: s.check_in,
      check_out: s.check_out,
      guests_count: int(2, property.max_guests),
      source,
      status,
      accommodation_amount: q.accommodation,
      cleaning_fee: q.cleaning_fee,
      extra_charges: extra,
      total_amount: total,
      deposit_amount: Math.min(total, Math.max(100, Math.round((total * 0.3) / 10) * 10)),
      special_requests: requests,
      internal_notes: extra ? "Extra charge: additional guests / BBQ set." : "",
      cancelled_at: status === "cancelled" ? ts(addDays(s.check_in, -int(2, 9))) : null,
      created_at: ts(bookedOn, int(8, 21)),
    };
    bookings.push(b);

    const m = methodFor(source);
    const balance = round2(total - b.deposit_amount);
    if (status === "checked_out") {
      addPayment(b, "deposit", b.deposit_amount, bookedOn, m);
      const recent = diffDays(s.check_out, now) <= 14;
      if (isAnchorOut || (recent && chance(0.15))) {
        // balance still owed — feeds "pending payments"
      } else addPayment(b, "balance", balance, s.check_in, chance(0.25) ? "cash" : m);
    } else if (status === "checked_in") {
      addPayment(b, "deposit", b.deposit_amount, bookedOn, m);
      if (chance(0.5)) addPayment(b, "balance", balance, s.check_in, m);
    } else if (status === "confirmed") {
      if (chance(0.9)) addPayment(b, "deposit", b.deposit_amount, bookedOn, m);
      if (chance(0.2)) addPayment(b, "balance", balance, addDays(bookedOn, 1) > now ? now : addDays(bookedOn, 1), m);
    } else if (status === "cancelled") {
      addPayment(b, "deposit", b.deposit_amount, bookedOn, m);
      if (chance(0.5)) addPayment(b, "refund", b.deposit_amount, addDays(s.check_in, -1), m);
    }
  });

  /* ── Housekeeping ──────────────────────────────────────── */
  const cleanerFor = new Map(specs.map((s) => [s.id, s.cleaner]));
  const housekeeping_tasks: HousekeepingTask[] = [];
  let inProgressUsed = false;
  for (const b of bookings) {
    if (b.status !== "checked_out" || diffDays(b.check_out, now) > 45) continue;
    const age = diffDays(b.check_out, now);
    let status: HousekeepingTask["status"] = "completed";
    if (age === 0) status = "pending";
    else if (age <= 2 && !inProgressUsed) {
      status = "in_progress";
      inProgressUsed = true;
    }
    const doneCount = status === "completed" ? DEFAULT_CHECKLIST.length : status === "in_progress" ? 3 : 0;
    housekeeping_tasks.push({
      id: `hk-${b.id}`,
      business_id: biz,
      property_id: b.property_id,
      booking_id: b.id,
      due_date: b.check_out,
      assignee_id: age === 0 && chance(0.4) ? null : cleanerFor.get(b.property_id)!,
      checklist: DEFAULT_CHECKLIST.map((c, i) => ({ id: `c${i + 1}`, label: c.en, done: i < doneCount })),
      status,
      completed_at: status === "completed" ? ts(b.check_out, int(13, 16)) : null,
      notes: status === "completed" && chance(0.15) ? pick(["One towel stained — replaced.", "Guest left the place very tidy.", "Restocked drinking water."]) : "",
      photos_before: [],
      photos_after: [],
      created_at: ts(b.check_out, 12),
    });
  }

  /* ── Expenses ──────────────────────────────────────────── */
  const expenses: Expense[] = [];
  let expN = 0;
  const addExpense = (date: ISODate, category: ExpenseCategory, amount: number, vendor: string, description: string, property_id: string | null) => {
    if (date > now) return;
    expenses.push({
      id: `e-${String(++expN).padStart(4, "0")}`,
      business_id: biz,
      property_id,
      category,
      amount: round2(amount),
      date,
      vendor,
      description,
      created_at: ts(date, 9),
    });
  };
  const base: Record<string, { elec: [number, number]; water: [number, number]; net: number; laundry: [number, number]; loan: [ExpenseCategory, number, string]; waterVendor: string }> = {
    "p-villa": { elec: [410, 540], water: [58, 92], net: 159, laundry: [220, 380], loan: ["mortgage", 3150, "Maybank Islamic"], waterVendor: "PAIP (Air Pahang)" },
    "p-cottage": { elec: [140, 205], water: [24, 42], net: 99, laundry: [90, 165], loan: ["rental", 1400, "Landlord — Mr. Chin"], waterVendor: "PAIP (Air Pahang)" },
    "p-family": { elec: [255, 345], water: [42, 70], net: 139, laundry: [140, 250], loan: ["mortgage", 1650, "CIMB Bank"], waterVendor: "SAINS" },
  };
  const spikeMonth = monthKey(addMonths(startOfMonth(now), -1));
  for (let i = 12; i >= 0; i--) {
    const first = addMonths(startOfMonth(now), -i);
    const key = monthKey(first);
    const day = (n: number) => `${key}-${String(n).padStart(2, "0")}`;
    for (const p of properties) {
      const c = base[p.id];
      addExpense(day(1), c.loan[0], c.loan[1], c.loan[2], c.loan[0] === "rental" ? "Monthly rent" : "Monthly instalment", p.id);
      addExpense(day(5), "water", int(c.water[0], c.water[1]), c.waterVendor, "Water bill", p.id);
      const spike = p.id === "p-villa" && key === spikeMonth;
      addExpense(
        day(8),
        "electricity",
        int(c.elec[0], c.elec[1]) * (spike ? 1.95 : 1),
        "Tenaga Nasional (TNB)",
        spike ? "Electricity bill — unusually high, water heater fault suspected" : "Electricity bill",
        p.id,
      );
      addExpense(day(12), "internet", c.net, p.id === "p-family" ? "Maxis Fibre" : "Unifi", "Broadband", p.id);
      addExpense(day(15), "cleaning", int(70, 170), "Mr. D.I.Y.", "Detergent, mop heads, cleaning supplies", p.id);
      addExpense(day(18), "supplies", int(55, 140), pick(["Lotus's", "Econsave", "99 Speedmart"]), "Toiletries, tissue, drinking water", p.id);
      addExpense(day(22), "laundry", int(c.laundry[0], c.laundry[1]), p.id === "p-family" ? "Dobi Nilai Jaya" : "Highlands Laundry", "Linen and towel laundry", p.id);
      if (chance(0.24)) {
        addExpense(
          day(int(10, 26)),
          "maintenance",
          int(12, 65) * 10,
          pick(["Ah Seng Plumbing", "Kedai Hardware Brinchang", "CoolTech Aircond", "Rahman Electrical"]),
          pick(["Plumbing repair", "Replace light fittings", "Aircond service", "Gutter cleaning", "Door lock replacement"]),
          p.id,
        );
      }
    }
    addExpense(day(28), "salaries", 4200, "Payroll", "Staff salaries and cleaner allowances", null);
    addExpense(day(20), "other", int(8, 26) * 10, pick(["Meta Ads", "SSM", "Canva", "Petronas"]), pick(["Facebook advertising", "Business registration renewal", "Marketing design tools", "Fuel — property visits"]), null);
  }

  /* ── Other income ──────────────────────────────────────── */
  const income_entries: IncomeEntry[] = [];
  for (let i = 0; i < 14; i++) {
    const date = addDays(now, -int(2, 350));
    income_entries.push({
      id: `inc-${String(i + 1).padStart(3, "0")}`,
      business_id: biz,
      property_id: pick(properties).id,
      amount: int(3, 12) * 10,
      date,
      description: pick(["BBQ set rental", "Late check-out fee", "Steamboat set rental", "Extra mattress", "Airport transfer commission"]),
      created_at: ts(date, 15),
    });
  }

  /* ── Maintenance ───────────────────────────────────────── */
  const issue = (
    n: number,
    property_id: string,
    title: string,
    description: string,
    priority: MaintenanceIssue["priority"],
    daysAgo: number,
    est: number,
    actual: number,
    assignee: string,
    status: MaintenanceIssue["status"],
    resolvedDaysAgo: number | null,
  ): MaintenanceIssue => ({
    id: `m-${n}`,
    business_id: biz,
    property_id,
    title,
    description,
    photos: [],
    priority,
    reported_at: addDays(now, -daysAgo),
    estimated_cost: est,
    actual_cost: actual,
    assignee,
    status,
    resolved_at: resolvedDaysAgo === null ? null : addDays(now, -resolvedDaysAgo),
    expense_id: null,
    created_at: ts(addDays(now, -daysAgo), 9),
  });
  const maintenance_issues: MaintenanceIssue[] = [
    issue(1, "p-villa", "Master bathroom water heater not heating", "Guests reported lukewarm water only. Heater trips after ten minutes — likely the cause of last month's high electricity bill.", "urgent", 3, 450, 0, "Rahman Electrical", "in_progress", null),
    issue(2, "p-cottage", "Kitchen tap leaking", "Slow drip from the mixer tap base. Needs a new cartridge.", "medium", 6, 80, 0, "Ah Seng Plumbing", "open", null),
    issue(3, "p-family", "Aircond in bedroom 2 not cold", "Blowing air but not cooling. Probably needs gas top-up and service.", "high", 2, 180, 0, "CoolTech Aircond", "open", null),
    issue(4, "p-villa", "Garden lights flickering", "Two path lights by the hydrangea bed flicker at night.", "low", 11, 60, 0, "", "open", null),
    issue(5, "p-family", "Front gate motor slow", "Auto-gate takes two tries to open. Serviced and rail greased.", "medium", 34, 150, 120, "Hafiz bin Rahman", "resolved", 30),
    issue(6, "p-cottage", "Wood stove chimney sweep", "Annual chimney sweep and seal check before the rainy season.", "medium", 58, 250, 280, "Highlands Chimney Care", "resolved", 51),
    issue(7, "p-villa", "Wi-Fi dead spot upstairs", "Weak signal in bedrooms 4 and 5. Installed a mesh node.", "low", 75, 300, 329, "Hafiz bin Rahman", "resolved", 70),
    issue(8, "p-family", "Broken window latch, living room", "Latch snapped — window could not be locked. Replaced the same day.", "urgent", 96, 40, 35, "Kedai Hardware Nilai", "resolved", 96),
  ];

  /* ── Subscription invoices (demo) ──────────────────────── */
  const invoices: Invoice[] = [];
  for (let i = 5; i >= 0; i--) {
    const date = addMonths(startOfMonth(now), -i);
    invoices.push({
      id: `inv-${i}`,
      business_id: biz,
      date,
      plan: "business",
      amount: 39.9,
      status: "paid",
      reference: `DEMO-${date.slice(0, 7)}`,
      created_at: ts(date, 8),
    });
  }

  return {
    business: {
      id: biz,
      name: "Azren Hospitality Group",
      registration_no: "202401012345 (DEMO)",
      phone: "+60 12-345 6789",
      email: "hello@azrenhospitality.example",
      address: "Lot 18, Jalan Sungai Palas",
      city: "Brinchang",
      state: "Pahang",
      plan: "business",
      is_demo: true,
      notification_prefs: {
        new_booking: true,
        check_in_reminder: true,
        payment_received: true,
        payment_overdue: true,
        housekeeping: true,
        maintenance: true,
        weekly_summary: false,
        channel_email: true,
        channel_whatsapp: false,
      },
      created_at: ts(created),
    },
    profile: {
      id: "demo-user",
      full_name: "Azren",
      email: "owner@azrenhospitality.example",
      phone: "+60 12-345 6789",
      language: "en",
    },
    role: "owner",
    properties,
    guests,
    bookings,
    payments,
    expenses,
    income_entries,
    housekeeping_tasks,
    maintenance_issues,
    blocked_dates,
    staff,
    invoices,
  };
}
