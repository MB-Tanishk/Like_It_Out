import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { fetchSupabase } from "./fetch";

/**
 * Server-only Supabase admin client using the service/secret key.
 * Returns null when unconfigured so routes can fail closed.
 */
export function createSupabaseAdminClient() {
  const url = process.env.SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;

  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: fetchSupabase },
  });
}
