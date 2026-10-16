import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { env } from "./env";

let client: SupabaseClient | null = null;

/** Service-role client. Server only: it bypasses row level security. */
export function db(): SupabaseClient {
  return (client ??= createClient(env.supabaseUrl(), env.supabaseServiceKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  }));
}

export const PHOTO_BUCKET = "check-photos";

/** Throw on a Supabase error so routes return a 500 instead of half-written data. */
export function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`Supabase: ${res.error.message}`);
  return res.data;
}
