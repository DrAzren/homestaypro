import type {
  BookingSource,
  BookingStatus,
  ExpenseCategory,
  IssuePriority,
  IssueStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  PropertyStatus,
  Role,
  TaskStatus,
} from "./types";

/** A label in both supported languages. */
export interface Bi {
  en: string;
  ms: string;
}
export type Tone = "neutral" | "royal" | "success" | "warning" | "danger" | "slate" | "navy";

const bi = (en: string, ms: string): Bi => ({ en, ms });

export const BOOKING_STATUSES: BookingStatus[] = ["pending", "confirmed", "checked_in", "checked_out", "cancelled"];
export const BOOKING_STATUS: Record<BookingStatus, Bi & { tone: Tone }> = {
  pending: { ...bi("Pending", "Belum Sah"), tone: "warning" },
  confirmed: { ...bi("Confirmed", "Disahkan"), tone: "danger" },
  checked_in: { ...bi("Checked-in", "Daftar Masuk"), tone: "royal" },
  checked_out: { ...bi("Checked-out", "Daftar Keluar"), tone: "navy" },
  cancelled: { ...bi("Cancelled", "Dibatalkan"), tone: "slate" },
};

/** Statuses that hold the property: two of these may never overlap on the same nights. */
export const OCCUPYING: BookingStatus[] = ["confirmed", "checked_in", "checked_out"];
/** Statuses that count as earned revenue. */
export const REVENUE_STATUSES: BookingStatus[] = OCCUPYING;

/** Allowed manual status moves. */
export const STATUS_FLOW: Record<BookingStatus, BookingStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["checked_in", "pending", "cancelled"],
  checked_in: ["checked_out", "confirmed"],
  checked_out: ["checked_in"],
  cancelled: ["pending"],
};

export const BOOKING_SOURCES: BookingSource[] = [
  "whatsapp",
  "airbnb",
  "booking_com",
  "agoda",
  "facebook",
  "direct",
  "walk_in",
  "other",
];
/** `series` is the fixed chart slot for the source — colour follows the entity, never its rank. */
export const BOOKING_SOURCE: Record<BookingSource, Bi & { series: number }> = {
  whatsapp: { ...bi("WhatsApp", "WhatsApp"), series: 3 },
  airbnb: { ...bi("Airbnb", "Airbnb"), series: 8 },
  booking_com: { ...bi("Booking.com", "Booking.com"), series: 1 },
  agoda: { ...bi("Agoda", "Agoda"), series: 7 },
  facebook: { ...bi("Facebook", "Facebook"), series: 5 },
  direct: { ...bi("Direct Website", "Laman Web Sendiri"), series: 2 },
  walk_in: { ...bi("Walk-in", "Walk-in"), series: 4 },
  other: { ...bi("Other", "Lain-lain"), series: 6 },
};

export const PAYMENT_STATUS: Record<PaymentStatus, Bi & { tone: Tone }> = {
  unpaid: { ...bi("Unpaid", "Belum Bayar"), tone: "danger" },
  partial: { ...bi("Partially Paid", "Bayar Sebahagian"), tone: "warning" },
  paid: { ...bi("Fully Paid", "Bayar Penuh"), tone: "success" },
  refunded: { ...bi("Refunded", "Dipulangkan"), tone: "slate" },
};

export const PAYMENT_TYPES: PaymentType[] = ["deposit", "balance", "payment", "refund"];
export const PAYMENT_TYPE: Record<PaymentType, Bi> = {
  deposit: bi("Deposit", "Deposit"),
  balance: bi("Balance payment", "Bayaran baki"),
  payment: bi("Payment", "Bayaran"),
  refund: bi("Refund", "Bayaran balik"),
};

export const PAYMENT_METHODS: PaymentMethod[] = ["bank_transfer", "duitnow", "cash", "card", "online", "other"];
export const PAYMENT_METHOD: Record<PaymentMethod, Bi> = {
  bank_transfer: bi("Bank Transfer", "Pindahan Bank"),
  duitnow: bi("DuitNow", "DuitNow"),
  cash: bi("Cash", "Tunai"),
  card: bi("Credit/Debit Card", "Kad Kredit/Debit"),
  online: bi("Online Payment", "Bayaran Dalam Talian"),
  other: bi("Other", "Lain-lain"),
};

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "electricity",
  "water",
  "internet",
  "cleaning",
  "laundry",
  "maintenance",
  "salaries",
  "rental",
  "mortgage",
  "supplies",
  "other",
];
export const EXPENSE_CATEGORY: Record<ExpenseCategory, Bi> = {
  electricity: bi("Electricity", "Elektrik"),
  water: bi("Water", "Air"),
  internet: bi("Internet", "Internet"),
  cleaning: bi("Cleaning", "Pembersihan"),
  laundry: bi("Laundry", "Dobi"),
  maintenance: bi("Maintenance", "Penyelenggaraan"),
  salaries: bi("Staff salaries", "Gaji pekerja"),
  rental: bi("Rental", "Sewa"),
  mortgage: bi("Mortgage", "Pinjaman rumah"),
  supplies: bi("Supplies", "Bekalan"),
  other: bi("Other expenses", "Perbelanjaan lain"),
};

export const PROPERTY_STATUS: Record<PropertyStatus, Bi & { tone: Tone }> = {
  active: { ...bi("Active", "Aktif"), tone: "success" },
  inactive: { ...bi("Inactive", "Tidak aktif"), tone: "slate" },
  maintenance: { ...bi("Under maintenance", "Dalam penyelenggaraan"), tone: "warning" },
};

export const TASK_STATUSES: TaskStatus[] = ["pending", "in_progress", "completed"];
export const TASK_STATUS: Record<TaskStatus, Bi & { tone: Tone }> = {
  pending: { ...bi("Pending", "Belum mula"), tone: "warning" },
  in_progress: { ...bi("In Progress", "Sedang dibuat"), tone: "royal" },
  completed: { ...bi("Completed", "Selesai"), tone: "success" },
};

export const ISSUE_PRIORITIES: IssuePriority[] = ["low", "medium", "high", "urgent"];
export const ISSUE_PRIORITY: Record<IssuePriority, Bi & { tone: Tone }> = {
  low: { ...bi("Low", "Rendah"), tone: "slate" },
  medium: { ...bi("Medium", "Sederhana"), tone: "royal" },
  high: { ...bi("High", "Tinggi"), tone: "warning" },
  urgent: { ...bi("Urgent", "Segera"), tone: "danger" },
};

export const ISSUE_STATUSES: IssueStatus[] = ["open", "in_progress", "resolved"];
export const ISSUE_STATUS: Record<IssueStatus, Bi & { tone: Tone }> = {
  open: { ...bi("Open", "Dibuka"), tone: "danger" },
  in_progress: { ...bi("In Progress", "Sedang dibaiki"), tone: "royal" },
  resolved: { ...bi("Resolved", "Selesai"), tone: "success" },
};

export const ROLES: Role[] = ["owner", "admin", "manager", "cleaner"];
export const ROLE: Record<Role, Bi & { desc: Bi }> = {
  owner: {
    ...bi("Owner", "Pemilik"),
    desc: bi("Full access, including billing and staff.", "Akses penuh, termasuk bil dan pekerja."),
  },
  admin: {
    ...bi("Admin", "Admin"),
    desc: bi(
      "Everything except subscription and billing.",
      "Semua kecuali langganan dan bil.",
    ),
  },
  manager: {
    ...bi("Manager", "Pengurus"),
    desc: bi(
      "Day-to-day operations: bookings, guests, payments, tasks.",
      "Operasi harian: tempahan, tetamu, bayaran, tugasan.",
    ),
  },
  cleaner: {
    ...bi("Cleaner", "Pencuci"),
    desc: bi(
      "Sees housekeeping tasks and can report maintenance issues.",
      "Lihat tugasan pembersihan dan boleh lapor kerosakan.",
    ),
  },
};

export const MY_STATES = [
  "Johor",
  "Kedah",
  "Kelantan",
  "Melaka",
  "Negeri Sembilan",
  "Pahang",
  "Perak",
  "Perlis",
  "Pulau Pinang",
  "Sabah",
  "Sarawak",
  "Selangor",
  "Terengganu",
  "W.P. Kuala Lumpur",
  "W.P. Labuan",
  "W.P. Putrajaya",
];

export const COUNTRIES = [
  "Malaysia",
  "Singapore",
  "Indonesia",
  "Brunei",
  "Thailand",
  "China",
  "India",
  "Japan",
  "South Korea",
  "Australia",
  "United Kingdom",
  "United States",
  "Other",
];

export const FACILITIES: (Bi & { id: string })[] = [
  { id: "wifi", ...bi("Wi-Fi", "Wi-Fi") },
  { id: "aircond", ...bi("Air conditioning", "Penghawa dingin") },
  { id: "water_heater", ...bi("Water heater", "Pemanas air") },
  { id: "kitchen", ...bi("Kitchen", "Dapur") },
  { id: "parking", ...bi("Parking", "Tempat letak kereta") },
  { id: "tv", ...bi("Smart TV", "TV Pintar") },
  { id: "washing_machine", ...bi("Washing machine", "Mesin basuh") },
  { id: "bbq", ...bi("BBQ pit", "Tempat BBQ") },
  { id: "steamboat", ...bi("Steamboat set", "Set steamboat") },
  { id: "fireplace", ...bi("Fireplace", "Pendiang api") },
  { id: "garden", ...bi("Garden", "Taman") },
  { id: "pool", ...bi("Swimming pool", "Kolam renang") },
  { id: "karaoke", ...bi("Karaoke", "Karaoke") },
  { id: "prayer_room", ...bi("Prayer room (surau)", "Bilik solat (surau)") },
  { id: "baby_cot", ...bi("Baby cot", "Katil bayi") },
  { id: "muslim_friendly", ...bi("Muslim-friendly", "Mesra Muslim") },
];

export const DEFAULT_CHECKLIST: Bi[] = [
  bi("Strip beds and replace linen", "Tukar cadar dan sarung bantal"),
  bi("Clean bathrooms and restock toiletries", "Cuci bilik air dan tambah kelengkapan mandi"),
  bi("Sweep and mop all floors", "Sapu dan mop semua lantai"),
  bi("Wipe kitchen, wash dishes, empty fridge", "Lap dapur, basuh pinggan, kosongkan peti sejuk"),
  bi("Empty bins and take out rubbish", "Kosongkan tong dan buang sampah"),
  bi("Check for damage or missing items", "Periksa kerosakan atau barang hilang"),
  bi("Restock towels, tissue and drinking water", "Tambah tuala, tisu dan air minuman"),
];

export const SERIES_COLORS = [
  "var(--color-series-1)",
  "var(--color-series-2)",
  "var(--color-series-3)",
  "var(--color-series-4)",
  "var(--color-series-5)",
  "var(--color-series-6)",
  "var(--color-series-7)",
  "var(--color-series-8)",
];
export const seriesColor = (slot: number) => SERIES_COLORS[(slot - 1) % SERIES_COLORS.length];
