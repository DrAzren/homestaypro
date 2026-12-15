"use client";

import { bookingTotal, findConflicts, makeReference, nights, paymentSummary } from "@/lib/calc/bookings";
import { DEFAULT_CHECKLIST, OCCUPYING, STATUS_FLOW } from "@/lib/constants";
import { AppError } from "@/lib/data/adapter";
import { isValidDate, today } from "@/lib/dates";
import { fmtDate, money, round2 } from "@/lib/format";
import { PLANS } from "@/lib/permissions";
import type {
  Booking,
  BookingStatus,
  HousekeepingTask,
  ID,
  MaintenanceIssue,
  NewRow,
  Payment,
  Property,
} from "@/lib/types";
import { createRow, deleteRow, updateRow, useApp } from "./app";
import { useUi } from "./ui";

/**
 * Business rules live here, on top of the generic row operations, so they are
 * applied identically in demo mode and against Supabase. The database repeats
 * the critical ones (overlap exclusion constraint, tenant isolation) as a
 * second line of defence.
 */

const state = () => useApp.getState();

/* ───────────────────────────── Properties ───────────────────────────── */

export async function saveProperty(input: NewRow<"properties">, id?: ID): Promise<Property> {
  if (id) return updateRow("properties", id, input);
  const { properties, business } = state();
  const plan = PLANS[business?.plan ?? "free"];
  if (properties.length >= plan.maxProperties) {
    throw new AppError(
      {
        en: `Your ${plan.name} plan allows ${plan.maxProperties} ${plan.maxProperties === 1 ? "property" : "properties"}. Upgrade to add more.`,
        ms: `Pelan ${plan.name} anda membenarkan ${plan.maxProperties} hartanah. Naik taraf untuk menambah lagi.`,
      },
      "plan_limit",
    );
  }
  return createRow("properties", input);
}

export async function deleteProperty(id: ID): Promise<void> {
  const s = state();
  const count = s.bookings.filter((b) => b.property_id === id).length;
  if (count > 0) {
    throw new AppError(
      {
        en: `This property has ${count} booking${count === 1 ? "" : "s"} on record. Set it to Inactive instead so your history and reports stay intact.`,
        ms: `Hartanah ini mempunyai ${count} rekod tempahan. Tetapkan sebagai Tidak aktif supaya sejarah dan laporan anda kekal.`,
      },
      "in_use",
    );
  }
  for (const t of s.housekeeping_tasks.filter((t) => t.property_id === id)) await deleteRow("housekeeping_tasks", t.id);
  for (const m of s.maintenance_issues.filter((m) => m.property_id === id)) await deleteRow("maintenance_issues", m.id);
  for (const k of s.blocked_dates.filter((k) => k.property_id === id)) await deleteRow("blocked_dates", k.id);
  await deleteRow("properties", id);
}

/* ─────────────────────────────── Guests ─────────────────────────────── */

export async function deleteGuest(id: ID): Promise<void> {
  const count = state().bookings.filter((b) => b.guest_id === id).length;
  if (count > 0) {
    throw new AppError(
      {
        en: `This guest has ${count} booking${count === 1 ? "" : "s"} and cannot be deleted. Delete those bookings first.`,
        ms: `Tetamu ini mempunyai ${count} tempahan dan tidak boleh dipadam. Padam tempahan tersebut dahulu.`,
      },
      "in_use",
    );
  }
  await deleteRow("guests", id);
}

/* ────────────────────────────── Bookings ────────────────────────────── */

export type BookingInput = Omit<NewRow<"bookings">, "reference" | "total_amount" | "cancelled_at">;

function conflictError(c: ReturnType<typeof findConflicts>[number]): AppError {
  if (c.type === "blocked") {
    const k = c.block;
    return new AppError(
      {
        en: `These dates are blocked (${fmtDate(k.start_date)} – ${fmtDate(k.end_date)}${k.reason ? `: ${k.reason}` : ""}).`,
        ms: `Tarikh ini disekat (${fmtDate(k.start_date)} – ${fmtDate(k.end_date)}${k.reason ? `: ${k.reason}` : ""}).`,
      },
      "booking_conflict",
    );
  }
  const b = c.booking;
  const guest = state().guests.find((g) => g.id === b.guest_id)?.full_name ?? "";
  return new AppError(
    {
      en: `These dates overlap booking ${b.reference}${guest ? ` (${guest})` : ""}, ${fmtDate(b.check_in)} – ${fmtDate(b.check_out)}.`,
      ms: `Tarikh ini bertindih dengan tempahan ${b.reference}${guest ? ` (${guest})` : ""}, ${fmtDate(b.check_in)} – ${fmtDate(b.check_out)}.`,
    },
    "booking_conflict",
  );
}

/** Validate a booking against stay rules and existing reservations. Throws an AppError describing the first problem. */
export function assertBookable(
  candidate: Pick<Booking, "property_id" | "check_in" | "check_out" | "guests_count" | "status"> & { id?: ID },
): void {
  const s = state();
  if (!isValidDate(candidate.check_in) || !isValidDate(candidate.check_out)) {
    throw new AppError({ en: "Choose check-in and check-out dates.", ms: "Pilih tarikh daftar masuk dan keluar." }, "invalid");
  }
  if (candidate.check_out <= candidate.check_in) {
    throw new AppError(
      { en: "Check-out must be after check-in.", ms: "Tarikh daftar keluar mesti selepas daftar masuk." },
      "invalid",
    );
  }
  const property = s.properties.find((p) => p.id === candidate.property_id);
  if (!property) throw new AppError({ en: "Choose a property.", ms: "Pilih hartanah." }, "invalid");
  if (candidate.guests_count > property.max_guests) {
    throw new AppError(
      {
        en: `${property.name} sleeps up to ${property.max_guests} guests.`,
        ms: `${property.name} memuatkan sehingga ${property.max_guests} tetamu.`,
      },
      "invalid",
    );
  }
  if (OCCUPYING.includes(candidate.status)) {
    const conflicts = findConflicts(candidate, s.bookings, s.blocked_dates);
    if (conflicts.length) throw conflictError(conflicts[0]);
  }
}

export async function saveBooking(input: BookingInput, id?: ID): Promise<Booking> {
  assertBookable({ ...input, id });
  const total_amount = bookingTotal(input);
  if (id) {
    const existing = state().bookings.find((b) => b.id === id);
    const saved = await updateRow("bookings", id, {
      ...input,
      total_amount,
      cancelled_at: input.status === "cancelled" ? (existing?.cancelled_at ?? new Date().toISOString()) : null,
    });
    await syncHousekeeping(saved);
    return saved;
  }
  const seq = state().bookings.length + 1;
  const saved = await createRow("bookings", {
    ...input,
    total_amount,
    reference: makeReference(seq, input.check_in),
    cancelled_at: input.status === "cancelled" ? new Date().toISOString() : null,
  });
  await syncHousekeeping(saved);
  return saved;
}

/** A confirmed stay that has been checked out gets exactly one cleaning task. */
async function syncHousekeeping(booking: Booking): Promise<HousekeepingTask | null> {
  if (booking.status !== "checked_out") return null;
  const existing = state().housekeeping_tasks.find((t) => t.booking_id === booking.id);
  if (existing) return existing;
  const lang = useUi.getState().lang;
  return createRow("housekeeping_tasks", {
    property_id: booking.property_id,
    booking_id: booking.id,
    due_date: booking.check_out,
    assignee_id: null,
    checklist: DEFAULT_CHECKLIST.map((c, i) => ({ id: `c${i + 1}`, label: c[lang], done: false })),
    status: "pending",
    completed_at: null,
    notes: "",
    photos_before: [],
    photos_after: [],
  });
}

export async function setBookingStatus(id: ID, status: BookingStatus): Promise<{ booking: Booking; task: HousekeepingTask | null }> {
  const booking = state().bookings.find((b) => b.id === id);
  if (!booking) throw new AppError({ en: "Booking not found.", ms: "Tempahan tidak dijumpai." }, "not_found");
  if (!STATUS_FLOW[booking.status].includes(status)) {
    throw new AppError(
      { en: "That status change isn't allowed from the current status.", ms: "Perubahan status itu tidak dibenarkan." },
      "invalid",
    );
  }
  if (status === "checked_in" && booking.check_in > today()) {
    throw new AppError(
      {
        en: `This stay starts on ${fmtDate(booking.check_in)}. Change the dates first if the guest is arriving early.`,
        ms: `Penginapan ini bermula pada ${fmtDate(booking.check_in)}. Tukar tarikh dahulu jika tetamu tiba awal.`,
      },
      "invalid",
    );
  }
  assertBookable({ ...booking, status });
  const hadTask = state().housekeeping_tasks.some((t) => t.booking_id === id);
  const saved = await updateRow("bookings", id, {
    status,
    cancelled_at: status === "cancelled" ? new Date().toISOString() : null,
  });
  const task = await syncHousekeeping(saved);
  return { booking: saved, task: hadTask ? null : task };
}

export async function deleteBooking(id: ID): Promise<void> {
  const s = state();
  for (const p of s.payments.filter((p) => p.booking_id === id)) await deleteRow("payments", p.id);
  for (const t of s.housekeeping_tasks.filter((t) => t.booking_id === id)) await deleteRow("housekeeping_tasks", t.id);
  await deleteRow("bookings", id);
}

/** Move a booking to new dates, keeping its length (used by calendar drag-and-drop). */
export async function moveBooking(id: ID, check_in: string, check_out: string): Promise<Booking> {
  const booking = state().bookings.find((b) => b.id === id);
  if (!booking) throw new AppError({ en: "Booking not found.", ms: "Tempahan tidak dijumpai." }, "not_found");
  assertBookable({ ...booking, check_in, check_out });
  return updateRow("bookings", id, { check_in, check_out });
}

/* ────────────────────────────── Payments ────────────────────────────── */

export type PaymentInput = Omit<NewRow<"payments">, "verified" | "verified_by">;

function assertPayment(input: PaymentInput, id?: ID) {
  const s = state();
  const booking = s.bookings.find((b) => b.id === input.booking_id);
  if (!booking) throw new AppError({ en: "Choose a booking.", ms: "Pilih tempahan." }, "invalid");
  if (!(input.amount > 0)) {
    throw new AppError({ en: "Enter an amount greater than zero.", ms: "Masukkan jumlah lebih daripada sifar." }, "invalid");
  }
  if (!isValidDate(input.paid_at) || input.paid_at > today()) {
    throw new AppError(
      { en: "Payment date can't be in the future.", ms: "Tarikh bayaran tidak boleh pada masa hadapan." },
      "invalid",
    );
  }
  const others = s.payments.filter((p) => p.booking_id === booking.id && p.id !== id);
  const sum = paymentSummary(booking, others);
  if (input.type === "refund") {
    if (input.amount > sum.net + 0.004) {
      throw new AppError(
        {
          en: `You can refund at most ${money(sum.net)} — that is everything received for this booking.`,
          ms: `Bayaran balik maksimum ialah ${money(sum.net)} — iaitu semua yang diterima untuk tempahan ini.`,
        },
        "invalid",
      );
    }
  } else {
    const owed = round2(booking.total_amount - sum.net);
    if (input.amount > owed + 0.004) {
      throw new AppError(
        {
          en: owed > 0 ? `Only ${money(owed)} is outstanding on this booking.` : "This booking is already fully paid.",
          ms: owed > 0 ? `Hanya ${money(owed)} yang belum dibayar untuk tempahan ini.` : "Tempahan ini telah dibayar penuh.",
        },
        "invalid",
      );
    }
  }
}

/** Payments are recorded as unverified; an authorised user verifies them separately. */
export async function savePayment(input: PaymentInput, id?: ID): Promise<Payment> {
  assertPayment(input, id);
  const amount = round2(input.amount);
  if (id) {
    // Editing the facts of a payment clears any earlier verification.
    return updateRow("payments", id, { ...input, amount, verified: false, verified_by: null });
  }
  return createRow("payments", { ...input, amount, verified: false, verified_by: null });
}

export async function setPaymentVerified(id: ID, verified: boolean): Promise<Payment> {
  const by = state().profile?.full_name || state().profile?.email || "Owner";
  return updateRow("payments", id, { verified, verified_by: verified ? by : null });
}

/* ──────────────────────────── Housekeeping ──────────────────────────── */

export async function setTaskStatus(id: ID, status: HousekeepingTask["status"]): Promise<HousekeepingTask> {
  const task = state().housekeeping_tasks.find((t) => t.id === id);
  if (!task) throw new AppError({ en: "Task not found.", ms: "Tugasan tidak dijumpai." }, "not_found");
  return updateRow("housekeeping_tasks", id, {
    status,
    completed_at: status === "completed" ? new Date().toISOString() : null,
    checklist: status === "completed" ? task.checklist.map((c) => ({ ...c, done: true })) : task.checklist,
  });
}

/* ───────────────────────────── Maintenance ──────────────────────────── */

/** Mark an issue resolved and, when asked, book its actual cost as a Maintenance expense (once). */
export async function resolveIssue(id: ID, actual_cost: number, recordExpense: boolean): Promise<MaintenanceIssue> {
  const issue = state().maintenance_issues.find((m) => m.id === id);
  if (!issue) throw new AppError({ en: "Issue not found.", ms: "Isu tidak dijumpai." }, "not_found");
  // The linked expense may have been deleted since; then a new one can be recorded.
  let expense_id = issue.expense_id && state().expenses.some((e) => e.id === issue.expense_id) ? issue.expense_id : null;
  if (recordExpense && actual_cost > 0 && !expense_id) {
    const expense = await createRow("expenses", {
      property_id: issue.property_id,
      category: "maintenance",
      amount: round2(actual_cost),
      date: today(),
      vendor: issue.assignee,
      description: issue.title,
    });
    expense_id = expense.id;
  }
  return updateRow("maintenance_issues", id, {
    status: "resolved",
    actual_cost: round2(actual_cost),
    resolved_at: today(),
    expense_id,
  });
}

export { nights };
