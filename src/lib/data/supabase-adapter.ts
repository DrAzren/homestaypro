import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Business, ID, NewRow, Profile, Role, Row, Snapshot, TableName, Tables } from "../types";
import { uid } from "../utils";
import { AppError, type DataAdapter } from "./adapter";

const TABLES: TableName[] = [
  "properties",
  "guests",
  "bookings",
  "payments",
  "expenses",
  "income_entries",
  "housekeeping_tasks",
  "maintenance_issues",
  "blocked_dates",
  "staff",
  "invoices",
];

const PAGE = 1000;

function translate(error: PostgrestError | { message: string; code?: string }): AppError {
  const code = "code" in error ? error.code : undefined;
  // Exclusion constraint bookings_no_overlap
  if (code === "23P01") {
    return new AppError(
      {
        en: "These dates overlap another confirmed booking for this property.",
        ms: "Tarikh ini bertindih dengan tempahan lain yang telah disahkan untuk hartanah ini.",
      },
      "booking_conflict",
    );
  }
  if (code === "23503") {
    return new AppError(
      {
        en: "This record is still linked to other records and cannot be removed.",
        ms: "Rekod ini masih dipautkan kepada rekod lain dan tidak boleh dipadam.",
      },
      "in_use",
    );
  }
  if (code === "42501" || code === "PGRST301") {
    return new AppError(
      { en: "You don't have permission to do that.", ms: "Anda tiada kebenaran untuk tindakan itu." },
      "forbidden",
    );
  }
  if (code === "23514") {
    return new AppError(
      {
        en: "Some values are not valid (check the dates and amounts) — nothing was saved.",
        ms: "Ada nilai yang tidak sah (semak tarikh dan amaun) — tiada apa yang disimpan.",
      },
      "invalid",
    );
  }
  if (code === "P0001") {
    // Raised deliberately by our own database functions (e.g. plan limits)
    return new AppError({ en: error.message, ms: error.message }, "rule");
  }
  return new AppError({ en: error.message, ms: error.message }, code);
}

/**
 * Live accounts. Every query runs as the signed-in user with the anon key, so
 * PostgreSQL Row Level Security decides what can be read or written — the
 * browser never filters by business itself and holds no privileged key.
 */
export class SupabaseAdapter implements DataAdapter {
  readonly mode = "supabase" as const;
  private businessId: ID | null = null;
  private userId: ID | null = null;

  constructor(private readonly db: SupabaseClient) {}

  private async fetchAll<T extends TableName>(table: T): Promise<Tables[T]> {
    const out: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await this.db
        .from(table)
        .select("*")
        .order("created_at", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) {
        // A role without read access to a table (e.g. cleaners and payments) simply sees none.
        if (error.code === "42501") return [] as unknown as Tables[T];
        throw translate(error);
      }
      out.push(...(data ?? []));
      if (!data || data.length < PAGE) break;
    }
    return out as Tables[T];
  }

  async load(): Promise<Snapshot> {
    const { data: auth, error: authError } = await this.db.auth.getUser();
    if (authError || !auth.user) {
      throw new AppError({ en: "Please sign in again.", ms: "Sila log masuk semula." }, "unauthenticated");
    }
    const user = auth.user;
    this.userId = user.id;

    const first = await this.db
      .from("memberships")
      .select("role, business:businesses(*)")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();
    if (first.error) throw translate(first.error);
    let membership = first.data;

    if (!membership) {
      // First sign-in. If a business added this (confirmed) e-mail as staff, join it;
      // otherwise this person is starting their own business account.
      const { data: joined, error: inviteError } = await this.db.rpc("accept_staff_invite");
      if (inviteError) throw translate(inviteError);
      if (!joined) {
        const name = (user.user_metadata?.business_name as string | undefined)?.trim() || "My Homestay Business";
        const { error: rpcError } = await this.db.rpc("create_business", { p_name: name });
        if (rpcError) throw translate(rpcError);
      }
      const again = await this.db
        .from("memberships")
        .select("role, business:businesses(*)")
        .eq("user_id", user.id)
        .limit(1)
        .maybeSingle();
      if (again.error) throw translate(again.error);
      membership = again.data;
    }
    if (!membership?.business) {
      throw new AppError(
        { en: "No business account is linked to this user.", ms: "Tiada akaun perniagaan dipautkan kepada pengguna ini." },
        "no_business",
      );
    }
    const business = membership.business as unknown as Business;
    this.businessId = business.id;

    const { data: profileRow } = await this.db.from("profiles").select("*").eq("id", user.id).maybeSingle();
    const profile: Profile = {
      id: user.id,
      full_name: profileRow?.full_name ?? (user.user_metadata?.full_name as string) ?? user.email ?? "",
      email: user.email ?? "",
      phone: profileRow?.phone ?? "",
      language: profileRow?.language === "ms" ? "ms" : "en",
    };

    const results = await Promise.all(TABLES.map((t) => this.fetchAll(t)));
    const tables = Object.fromEntries(TABLES.map((t, i) => [t, results[i]])) as unknown as Tables;

    return { business: { ...business, is_demo: false }, profile, role: membership.role as Role, ...tables };
  }

  private requireBusiness(): ID {
    if (!this.businessId) throw new Error("Account not loaded");
    return this.businessId;
  }

  async insert<T extends TableName>(table: T, row: NewRow<T>): Promise<Row<T>> {
    const { data, error } = await this.db
      .from(table)
      .insert({ ...row, business_id: this.requireBusiness() })
      .select()
      .single();
    if (error) throw translate(error);
    return data as Row<T>;
  }

  async update<T extends TableName>(table: T, id: ID, patch: Partial<Row<T>>): Promise<Row<T>> {
    // Never let the client move a row to another tenant.
    const { id: _id, business_id: _b, created_at: _c, ...safe } = patch as Record<string, unknown>;
    void _id;
    void _b;
    void _c;
    const { data, error } = await this.db.from(table).update(safe).eq("id", id).select().single();
    if (error) throw translate(error);
    return data as Row<T>;
  }

  async remove(table: TableName, id: ID): Promise<void> {
    const { error } = await this.db.from(table).delete().eq("id", id);
    if (error) throw translate(error);
  }

  async updateBusiness(patch: Partial<Business>): Promise<Business> {
    // `plan` is changed only by the billing backend, never from the browser.
    const { id: _id, plan: _plan, is_demo: _demo, created_at: _c, ...safe } = patch as Record<string, unknown>;
    void _id;
    void _plan;
    void _demo;
    void _c;
    const { data, error } = await this.db
      .from("businesses")
      .update(safe)
      .eq("id", this.requireBusiness())
      .select()
      .single();
    if (error) throw translate(error);
    return { ...(data as Business), is_demo: false };
  }

  async updateProfile(patch: Partial<Profile>): Promise<Profile> {
    if (!this.userId) throw new Error("Account not loaded");
    const { data, error } = await this.db
      .from("profiles")
      .upsert({ id: this.userId, full_name: patch.full_name, phone: patch.phone, language: patch.language })
      .select()
      .single();
    if (error) throw translate(error);
    const { data: auth } = await this.db.auth.getUser();
    return {
      id: this.userId,
      full_name: data.full_name ?? "",
      phone: data.phone ?? "",
      language: data.language === "ms" ? "ms" : "en",
      email: auth.user?.email ?? "",
    };
  }

  async uploadImage(file: File, folder: string): Promise<string> {
    if (!file.type.startsWith("image/")) {
      throw new AppError({ en: "Please choose an image file.", ms: "Sila pilih fail imej." }, "bad_file");
    }
    if (file.size > 8 * 1024 * 1024) {
      throw new AppError({ en: "Images must be smaller than 8 MB.", ms: "Imej mesti kurang daripada 8 MB." }, "too_large");
    }
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    // Storage policies only allow writes under the caller's own business folder.
    const path = `${this.requireBusiness()}/${folder}/${uid()}.${ext}`;
    const { error } = await this.db.storage.from("media").upload(path, file, { contentType: file.type });
    if (error) throw new AppError({ en: error.message, ms: error.message }, "upload_failed");
    return this.db.storage.from("media").getPublicUrl(path).data.publicUrl;
  }

  async signOut(): Promise<void> {
    await this.db.auth.signOut();
  }
}
