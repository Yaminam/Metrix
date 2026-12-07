import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/lib/supabase/project";

// Server-only. Bypasses RLS entirely - use only for trusted backend writes
// (check execution, the scheduler), never for anything driven directly by
// unauthenticated or unverified client input.
export function createServiceClient() {
  const { url, key } = supabaseConfig(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return createSupabaseClient(url, key, { auth: { persistSession: false } });
}
