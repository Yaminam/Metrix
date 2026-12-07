import { headers } from "next/headers";
import { createServiceClient } from "@/server/supabase/service";
import { clientIpFromHeaders } from "@/server/security/client-ip";
import { memoryRateLimit } from "@/server/security/rate-limit-memory";

export async function clientIp(): Promise<string> {
  const h = await headers();
  return clientIpFromHeaders(h) ?? "unknown";
}

/**
 * Counts one hit against `key` in a fixed window and returns whether the
 * caller is still within `max`. If the shared limiter errors, a per-process
 * in-memory limiter takes over: it never blocks a normal user, and it still
 * stops a brute-force loop while the database is unavailable.
 */
export async function withinRateLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  try {
    const { data, error } = await createServiceClient().rpc("rate_limit_hit", { p_key: key, p_window_seconds: windowSeconds, p_max: max });
    if (error) return memoryRateLimit(key, max, windowSeconds);
    return data === true;
  } catch {
    return memoryRateLimit(key, max, windowSeconds);
  }
}
