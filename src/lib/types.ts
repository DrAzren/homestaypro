/**
 * Domain model. Field names mirror the PostgreSQL columns in
 * `supabase/migrations/0001_init.sql`, so the demo adapter and the Supabase
 * adapter return identical row shapes.
 *
 * Dates:  `YYYY-MM-DD` strings (calendar dates in Asia/Kuala_Lumpur).
 * Times:  ISO-8601 timestamps.
 * Money:  numbers in Malaysian Ringgit (RM), two decimals.
 */

export type ID = string;
export type ISODate = string;
export type ISODateTime = string;

export type Lang = "en" | "ms";
export type Role = "owner" | "admin" | "manager" | "cleaner";
export type PlanId = "free" | "pro" | "business";

export type PropertyStatus = "active" | "inactive" | "maintenance";
export type BookingStatus = "pending" | "confirmed" | "checked_in" | "checked_out" | "cancelled";
export type BookingSource =
  | "whatsapp"
  | "airbnb"
  | "booking_com"
  | "agoda"
  | "facebook"
  | "direct"
  | "walk_in"
  | "other";
export type PaymentStatus = "unpaid" | "partial" | "paid" | "refunded";
export type PaymentType = "deposit" | "balance" | "payment" | "refund";
export type PaymentMethod = "bank_transfer" | "duitnow" | "cash" | "card" | "online" | "other";
export type ExpenseCategory =
  | "electricity"
  | "water"
  | "internet"
  | "cleaning"
  | "laundry"
  | "maintenance"
  | "salaries"
  | "rental"
  | "mortgage"
  | "supplies"
  | "other";
export type TaskStatus = "pending" | "in_progress" | "completed";
export type IssuePriority = "low" | "medium" | "high" | "urgent";
export type IssueStatus = "open" | "in_progress" | "resolved";

export interface NotificationPrefs {
  new_booking: boolean;
  check_in_reminder: boolean;
  payment_received: boolean;
  payment_overdue: boolean;
  housekeeping: boolean;
  maintenance: boolean;
  weekly_summary: boolean;
  channel_email: boolean;
  channel_whatsapp: boolean;
}

export interface Business {
  id: ID;
  name: string;
  registration_no: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  plan: PlanId;
  is_demo: boolean;
  notification_prefs: NotificationPrefs;
  created_at: ISODateTime;
}

export interface Profile {
  id: ID;
  full_name: string;
  email: string;
  phone: string;
  language: Lang;
}

export interface Staff {
  id: ID;
  business_id: ID;
  full_name: string;
  phone: string;
  email: string;
  role: Role;
  active: boolean;
  /** Linked auth user, once the invited person has signed up. */
  user_id: ID | null;
  created_at: ISODateTime;
}

export interface Property {
  id: ID;
  business_id: ID;
  name: string;
  description: string;
  address: string;
  city: string;
  state: string;
  photos: string[];
  max_guests: number;
  bedrooms: number;
  bathrooms: number;
  facilities: string[];
  check_in_time: string; // HH:mm
  check_out_time: string; // HH:mm
  weekday_price: number;
  weekend_price: number;
  holiday_price: number;
  cleaning_fee: number;
  security_deposit: number;
  status: PropertyStatus;
  created_at: ISODateTime;
}

export interface Guest {
  id: ID;
  business_id: ID;
  full_name: string;
  phone: string;
  email: string;
  country: string;
  preferences: string;
  notes: string;
  created_at: ISODateTime;
}

export interface Booking {
  id: ID;
  business_id: ID;
  reference: string;
  property_id: ID;
  guest_id: ID;
  check_in: ISODate;
  /** Exclusive: the guest leaves on this date, so the night before is the last night. */
  check_out: ISODate;
  guests_count: number;
  source: BookingSource;
  status: BookingStatus;
  accommodation_amount: number;
  cleaning_fee: number;
  extra_charges: number;
  /** accommodation_amount + cleaning_fee + extra_charges */
  total_amount: number;
  /** Deposit required to secure the booking. */
  deposit_amount: number;
  special_requests: string;
  internal_notes: string;
  cancelled_at: ISODateTime | null;
  created_at: ISODateTime;
}

export interface Payment {
  id: ID;
  business_id: ID;
  booking_id: ID;
  type: PaymentType;
  amount: number;
  method: PaymentMethod;
  reference: string;
  paid_at: ISODate;
  /** A payment is only "verified" once an authorised user (or, later, a payment provider) confirms it. */
  verified: boolean;
  verified_by: string | null;
  notes: string;
  created_at: ISODateTime;
}

export interface Expense {
  id: ID;
  business_id: ID;
  /** null = business-wide overhead, not tied to one property */
  property_id: ID | null;
  category: ExpenseCategory;
  amount: number;
  date: ISODate;
  vendor: string;
  description: string;
  created_at: ISODateTime;
}

export interface IncomeEntry {
  id: ID;
  business_id: ID;
  property_id: ID | null;
  amount: number;
  date: ISODate;
  description: string;
  created_at: ISODateTime;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface HousekeepingTask {
  id: ID;
  business_id: ID;
  property_id: ID;
  booking_id: ID | null;
  due_date: ISODate;
  assignee_id: ID | null;
  checklist: ChecklistItem[];
  status: TaskStatus;
  completed_at: ISODateTime | null;
  notes: string;
  photos_before: string[];
  photos_after: string[];
  created_at: ISODateTime;
}

export interface MaintenanceIssue {
  id: ID;
  business_id: ID;
  property_id: ID;
  title: string;
  description: string;
  photos: string[];
  priority: IssuePriority;
  reported_at: ISODate;
  estimated_cost: number;
  actual_cost: number;
  assignee: string;
  status: IssueStatus;
  resolved_at: ISODate | null;
  /** Expense row created when the repair cost was booked, if any. */
  expense_id: ID | null;
  created_at: ISODateTime;
}

export interface BlockedDate {
  id: ID;
  business_id: ID;
  property_id: ID;
  start_date: ISODate;
  /** Exclusive, same convention as Booking.check_out */
  end_date: ISODate;
  reason: string;
  created_at: ISODateTime;
}

export interface Invoice {
  id: ID;
  business_id: ID;
  date: ISODate;
  plan: PlanId;
  amount: number;
  status: "paid" | "open" | "void";
  reference: string;
  created_at: ISODateTime;
}

export interface Tables {
  properties: Property[];
  guests: Guest[];
  bookings: Booking[];
  payments: Payment[];
  expenses: Expense[];
  income_entries: IncomeEntry[];
  housekeeping_tasks: HousekeepingTask[];
  maintenance_issues: MaintenanceIssue[];
  blocked_dates: BlockedDate[];
  staff: Staff[];
  invoices: Invoice[];
}

export type TableName = keyof Tables;
export type Row<T extends TableName> = Tables[T][number];
/** Fields the adapter fills in on insert. */
export type NewRow<T extends TableName> = Omit<Row<T>, "id" | "business_id" | "created_at"> & { id?: ID };

export interface Snapshot extends Tables {
  business: Business;
  profile: Profile;
  role: Role;
}

export interface Period {
  from: ISODate;
  /** inclusive */
  to: ISODate;
}
export type PeriodPreset = "today" | "week" | "month" | "year" | "custom";
