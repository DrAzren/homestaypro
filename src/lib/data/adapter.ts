import type { Bi } from "../constants";
import type { Business, ID, Lang, NewRow, Profile, Row, Snapshot, TableName } from "../types";

/**
 * The data layer the whole app talks to. Two implementations exist:
 *
 *  • LocalAdapter    — the demonstration account, stored in the browser (IndexedDB).
 *  • SupabaseAdapter — real accounts on Supabase (PostgreSQL + Row Level Security).
 *
 * Pages never know which one is active, so every screen behaves the same in
 * demo mode and against a live database.
 */
export interface DataAdapter {
  readonly mode: "demo" | "supabase";
  load(): Promise<Snapshot>;
  insert<T extends TableName>(table: T, row: NewRow<T>): Promise<Row<T>>;
  update<T extends TableName>(table: T, id: ID, patch: Partial<Row<T>>): Promise<Row<T>>;
  remove(table: TableName, id: ID): Promise<void>;
  updateBusiness(patch: Partial<Business>): Promise<Business>;
  updateProfile(patch: Partial<Profile>): Promise<Profile>;
  /** Store an image and return a URL that can be saved on a row. */
  uploadImage(file: File, folder: string): Promise<string>;
  signOut(): Promise<void>;
  /** Demo only: discard local changes and regenerate the sample data. */
  reset?(): Promise<Snapshot>;
}

/** An error with a message in both languages, safe to show to the user. */
export class AppError extends Error {
  constructor(
    public readonly bi: Bi,
    public readonly code?: string,
  ) {
    super(bi.en);
    this.name = "AppError";
  }
}

export function errorText(err: unknown, lang: Lang): string {
  if (err instanceof AppError) return err.bi[lang];
  if (err instanceof Error && err.message) return err.message;
  return lang === "ms" ? "Sesuatu tidak kena. Sila cuba lagi." : "Something went wrong. Please try again.";
}
