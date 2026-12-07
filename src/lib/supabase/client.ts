import { createBrowserClient } from "@supabase/ssr";
import { supabaseConfig } from "./project";

export function createClient() {
  const { url, key } = supabaseConfig(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  return createBrowserClient(url, key);
}
