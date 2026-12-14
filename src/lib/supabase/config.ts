/**
 * Supabase connection settings. Only the public URL and the anon (publishable)
 * key are ever used in the browser — data access is protected by Row Level
 * Security, never by hiding these values. The service-role key must not be
 * added to this app.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** Cookie + localStorage flag marking a browser that is exploring the demo account. */
export const DEMO_FLAG = "hp_demo";
