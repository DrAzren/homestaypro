import type { PlanId, Role } from "./types";

/**
 * Role-based access control. The same matrix is enforced in the database by
 * Row Level Security (see supabase/migrations/0001_init.sql) — this file only
 * decides what the interface offers.
 */
export type Permission =
  | "overview.view"
  | "properties.view"
  | "properties.manage"
  | "bookings.view"
  | "bookings.manage"
  | "guests.view"
  | "guests.manage"
  | "guests.contact" // see full phone numbers and e-mail addresses
  | "payments.view"
  | "payments.manage"
  | "payments.verify"
  | "finance.view"
  | "finance.manage"
  | "housekeeping.view"
  | "housekeeping.manage" // create, assign, delete
  | "housekeeping.work" // update status, checklist, photos
  | "maintenance.view"
  | "maintenance.report"
  | "maintenance.manage"
  | "reports.view"
  | "homa.use"
  | "settings.business"
  | "settings.staff"
  | "settings.billing";

const ALL: Permission[] = [
  "overview.view",
  "properties.view",
  "properties.manage",
  "bookings.view",
  "bookings.manage",
  "guests.view",
  "guests.manage",
  "guests.contact",
  "payments.view",
  "payments.manage",
  "payments.verify",
  "finance.view",
  "finance.manage",
  "housekeeping.view",
  "housekeeping.manage",
  "housekeeping.work",
  "maintenance.view",
  "maintenance.report",
  "maintenance.manage",
  "reports.view",
  "homa.use",
  "settings.business",
  "settings.staff",
  "settings.billing",
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  owner: ALL,
  admin: ALL.filter((p) => p !== "settings.billing"),
  manager: [
    "overview.view",
    "properties.view",
    "bookings.view",
    "bookings.manage",
    "guests.view",
    "guests.manage",
    "guests.contact",
    "payments.view",
    "payments.manage",
    "finance.view",
    "finance.manage",
    "housekeeping.view",
    "housekeeping.manage",
    "housekeeping.work",
    "maintenance.view",
    "maintenance.report",
    "maintenance.manage",
    "reports.view",
    "homa.use",
  ],
  cleaner: ["housekeeping.view", "housekeeping.work", "maintenance.view", "maintenance.report"],
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export const PERMISSION_GROUPS: { en: string; ms: string; items: { p: Permission; en: string; ms: string }[] }[] = [
  {
    en: "Operations",
    ms: "Operasi",
    items: [
      { p: "overview.view", en: "View business overview", ms: "Lihat ringkasan perniagaan" },
      { p: "properties.manage", en: "Add and edit properties", ms: "Tambah dan sunting hartanah" },
      { p: "bookings.manage", en: "Create and manage bookings", ms: "Cipta dan urus tempahan" },
      { p: "guests.contact", en: "See guest contact details", ms: "Lihat maklumat hubungan tetamu" },
    ],
  },
  {
    en: "Money",
    ms: "Kewangan",
    items: [
      { p: "payments.manage", en: "Record payments and refunds", ms: "Rekod bayaran dan bayaran balik" },
      { p: "payments.verify", en: "Verify payments", ms: "Sahkan bayaran" },
      { p: "finance.view", en: "View income, expenses and profit", ms: "Lihat pendapatan, belanja dan untung" },
      { p: "reports.view", en: "View and export reports", ms: "Lihat dan eksport laporan" },
    ],
  },
  {
    en: "Property care",
    ms: "Penjagaan hartanah",
    items: [
      { p: "housekeeping.work", en: "Update cleaning tasks", ms: "Kemas kini tugasan pembersihan" },
      { p: "housekeeping.manage", en: "Assign cleaning tasks", ms: "Agih tugasan pembersihan" },
      { p: "maintenance.report", en: "Report maintenance issues", ms: "Lapor isu penyelenggaraan" },
      { p: "maintenance.manage", en: "Manage maintenance and costs", ms: "Urus penyelenggaraan dan kos" },
    ],
  },
  {
    en: "Administration",
    ms: "Pentadbiran",
    items: [
      { p: "settings.business", en: "Edit business profile", ms: "Sunting profil perniagaan" },
      { p: "settings.staff", en: "Manage staff and roles", ms: "Urus pekerja dan peranan" },
      { p: "settings.billing", en: "Manage subscription and billing", ms: "Urus langganan dan bil" },
    ],
  },
];

/* ─────────────────────────────── Plans ─────────────────────────────── */

export type Feature = "analytics" | "housekeeping" | "maintenance" | "pdf_reports" | "staff" | "advanced_reports" | "homa";

export interface Plan {
  id: PlanId;
  name: string;
  /** RM per month */
  price: number;
  maxProperties: number;
  features: Feature[];
  bullets: { en: string; ms: string }[];
}

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    price: 0,
    maxProperties: 1,
    features: [],
    bullets: [
      { en: "1 property", ms: "1 hartanah" },
      { en: "Basic booking management", ms: "Pengurusan tempahan asas" },
      { en: "Basic calendar", ms: "Kalendar asas" },
      { en: "Basic financial tracking", ms: "Rekod kewangan asas" },
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    price: 19.9,
    maxProperties: 3,
    features: ["analytics", "housekeeping", "maintenance", "pdf_reports"],
    bullets: [
      { en: "Up to 3 properties", ms: "Sehingga 3 hartanah" },
      { en: "Advanced booking management", ms: "Pengurusan tempahan lanjutan" },
      { en: "Financial analytics", ms: "Analitik kewangan" },
      { en: "Housekeeping", ms: "Pembersihan" },
      { en: "Maintenance", ms: "Penyelenggaraan" },
      { en: "PDF reports", ms: "Laporan PDF" },
    ],
  },
  business: {
    id: "business",
    name: "Business",
    price: 39.9,
    maxProperties: 10,
    features: ["analytics", "housekeeping", "maintenance", "pdf_reports", "staff", "advanced_reports", "homa"],
    bullets: [
      { en: "Up to 10 properties", ms: "Sehingga 10 hartanah" },
      { en: "All Pro features", ms: "Semua ciri Pro" },
      { en: "Staff management", ms: "Pengurusan pekerja" },
      { en: "Advanced reporting", ms: "Laporan lanjutan" },
      { en: "Homa AI access", ms: "Akses Homa AI" },
    ],
  },
};

export function hasFeature(plan: PlanId, feature: Feature): boolean {
  return PLANS[plan].features.includes(feature);
}

/** The cheapest plan that includes a feature. */
export function planFor(feature: Feature): Plan {
  return (["free", "pro", "business"] as PlanId[]).map((id) => PLANS[id]).find((p) => p.features.includes(feature))!;
}
