"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEMO_FLAG, isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

let client: SupabaseClient | null = null;

/** Browser Supabase client (anon key + the signed-in user's session). Null when Supabase is not configured. */
export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  client ??= createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return client;
}

export function isDemoBrowser(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split("; ").some((c) => c === `${DEMO_FLAG}=1`);
}

export function setDemoBrowser(on: boolean) {
  document.cookie = on
    ? `${DEMO_FLAG}=1; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`
    : `${DEMO_FLAG}=; path=/; max-age=0; samesite=lax`;
}
