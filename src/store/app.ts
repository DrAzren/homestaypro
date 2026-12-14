"use client";

import { create } from "zustand";
import type { DataAdapter } from "@/lib/data/adapter";
import type { Business, ID, NewRow, Profile, Role, Row, Snapshot, TableName, Tables } from "@/lib/types";

const EMPTY: Tables = {
  properties: [],
  guests: [],
  bookings: [],
  payments: [],
  expenses: [],
  income_entries: [],
  housekeeping_tasks: [],
  maintenance_issues: [],
  blocked_dates: [],
  staff: [],
  invoices: [],
};

interface AppState extends Tables {
  status: "idle" | "loading" | "ready" | "error";
  error: unknown;
  mode: "demo" | "supabase";
  business: Business | null;
  profile: Profile | null;
  /** The signed-in user's real role in this business. */
  role: Role;
}

export const useApp = create<AppState>(() => ({
  ...EMPTY,
  status: "idle",
  error: null,
  mode: "demo",
  business: null,
  profile: null,
  role: "owner",
}));

let adapter: DataAdapter | null = null;

export function getAdapter(): DataAdapter {
  if (!adapter) throw new Error("Data adapter not ready");
  return adapter;
}

function applySnapshot(snapshot: Snapshot, mode: AppState["mode"]) {
  useApp.setState({ ...snapshot, mode, status: "ready", error: null });
}

/** Connect a data source and load the whole account into memory. */
export async function initApp(next: DataAdapter): Promise<void> {
  adapter = next;
  useApp.setState({ status: "loading", error: null });
  try {
    applySnapshot(await next.load(), next.mode);
  } catch (error) {
    useApp.setState({ status: "error", error });
    throw error;
  }
}

export async function reloadApp(): Promise<void> {
  const a = getAdapter();
  applySnapshot(await a.load(), a.mode);
}

export async function resetDemo(): Promise<void> {
  const a = getAdapter();
  if (!a.reset) return;
  applySnapshot(await a.reset(), a.mode);
}

export function teardownApp() {
  adapter = null;
  useApp.setState({ ...EMPTY, status: "idle", business: null, profile: null, error: null });
}

/* ───────────── Generic row operations (persist first, then update memory) ───────────── */

export async function createRow<T extends TableName>(table: T, row: NewRow<T>): Promise<Row<T>> {
  const saved = await getAdapter().insert(table, row);
  useApp.setState((s) => ({ [table]: [...(s[table] as Row<T>[]), saved] }) as Partial<AppState>);
  return saved;
}

export async function updateRow<T extends TableName>(table: T, id: ID, patch: Partial<Row<T>>): Promise<Row<T>> {
  const saved = await getAdapter().update(table, id, patch);
  useApp.setState(
    (s) => ({ [table]: (s[table] as Row<T>[]).map((r) => (r.id === id ? saved : r)) }) as Partial<AppState>,
  );
  return saved;
}

export async function deleteRow(table: TableName, id: ID): Promise<void> {
  await getAdapter().remove(table, id);
  useApp.setState((s) => ({ [table]: (s[table] as { id: ID }[]).filter((r) => r.id !== id) }) as Partial<AppState>);
}

export async function saveBusiness(patch: Partial<Business>): Promise<void> {
  const business = await getAdapter().updateBusiness(patch);
  useApp.setState({ business });
}

export async function saveProfile(patch: Partial<Profile>): Promise<void> {
  const profile = await getAdapter().updateProfile(patch);
  useApp.setState({ profile });
}
