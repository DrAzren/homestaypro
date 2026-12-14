import { del, get, set } from "idb-keyval";
import { today } from "../dates";
import type { Business, ID, NewRow, Profile, Row, Snapshot, TableName } from "../types";
import { fileToDataUrl, uid } from "../utils";
import { AppError, type DataAdapter } from "./adapter";
import { buildDemoSnapshot } from "./seed";

const KEY = "homestaypro:demo:v1";

interface Stored {
  seededOn: string;
  /** true once the visitor has changed anything — we then stop refreshing the sample data */
  dirty: boolean;
  snapshot: Snapshot;
}

/**
 * Demo account storage. Data lives only in this browser (IndexedDB) and never
 * leaves the device. Until the visitor edits something, the sample data is
 * regenerated each day so "today" always has activity.
 */
export class LocalAdapter implements DataAdapter {
  readonly mode = "demo" as const;
  private state: Stored | null = null;

  private async persist() {
    if (!this.state) return;
    try {
      await set(KEY, this.state);
    } catch {
      // Private browsing or storage full: keep working in memory for this session.
    }
  }

  private fresh(): Stored {
    return { seededOn: today(), dirty: false, snapshot: buildDemoSnapshot() };
  }

  async load(): Promise<Snapshot> {
    let stored: Stored | undefined;
    try {
      stored = await get<Stored>(KEY);
    } catch {
      stored = undefined;
    }
    if (!stored || (!stored.dirty && stored.seededOn !== today())) {
      stored = this.fresh();
    }
    this.state = stored;
    await this.persist();
    return structuredClone(stored.snapshot);
  }

  private get snap(): Snapshot {
    if (!this.state) throw new Error("Demo data not loaded");
    return this.state.snapshot;
  }

  private async commit() {
    this.state!.dirty = true;
    await this.persist();
  }

  async insert<T extends TableName>(table: T, row: NewRow<T>): Promise<Row<T>> {
    const full = {
      ...row,
      id: row.id ?? uid(),
      business_id: this.snap.business.id,
      created_at: new Date().toISOString(),
    } as unknown as Row<T>;
    (this.snap[table] as Row<T>[]).push(full);
    await this.commit();
    return structuredClone(full);
  }

  async update<T extends TableName>(table: T, id: ID, patch: Partial<Row<T>>): Promise<Row<T>> {
    const rows = this.snap[table] as Row<T>[];
    const i = rows.findIndex((r) => r.id === id);
    if (i < 0) throw new AppError({ en: "That record no longer exists.", ms: "Rekod itu sudah tiada." }, "not_found");
    rows[i] = { ...rows[i], ...patch, id: rows[i].id, business_id: rows[i].business_id };
    await this.commit();
    return structuredClone(rows[i]);
  }

  async remove(table: TableName, id: ID): Promise<void> {
    const rows = this.snap[table] as { id: ID }[];
    const i = rows.findIndex((r) => r.id === id);
    if (i >= 0) rows.splice(i, 1);
    await this.commit();
  }

  async updateBusiness(patch: Partial<Business>): Promise<Business> {
    this.snap.business = { ...this.snap.business, ...patch, id: this.snap.business.id, is_demo: true };
    await this.commit();
    return structuredClone(this.snap.business);
  }

  async updateProfile(patch: Partial<Profile>): Promise<Profile> {
    this.snap.profile = { ...this.snap.profile, ...patch, id: this.snap.profile.id };
    await this.commit();
    return structuredClone(this.snap.profile);
  }

  async uploadImage(file: File): Promise<string> {
    if (!file.type.startsWith("image/")) {
      throw new AppError({ en: "Please choose an image file.", ms: "Sila pilih fail imej." }, "bad_file");
    }
    return fileToDataUrl(file);
  }

  async signOut(): Promise<void> {
    // Nothing to end: the demo has no server session.
  }

  async reset(): Promise<Snapshot> {
    try {
      await del(KEY);
    } catch {
      /* ignore */
    }
    this.state = this.fresh();
    await this.persist();
    return structuredClone(this.state.snapshot);
  }
}
