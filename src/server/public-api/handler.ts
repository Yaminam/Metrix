import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/server/supabase/service";
import { withinRateLimit } from "@/server/security/rate-limit";
import { authenticateKey } from "./keys";

/** Requests per key per hour. */
export const API_RATE_PER_HOUR = 600;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const HEADERS = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: HEADERS });

export type ApiContext = { db: SupabaseClient; orgId: string; keyId: string; url: URL };

/**
 * Wraps every /api/v1 route: authorises the key, rate-limits it, runs the handler and turns errors into
 * JSON. Handlers use the service-role client, so every query MUST be scoped to ctx.orgId (see brandFor).
 */
export async function apiRoute(request: Request, handler: (ctx: ApiContext) => Promise<unknown>): Promise<Response> {
  const db = createServiceClient();
  const auth = await authenticateKey(db, request.headers.get("authorization"));
  if (!auth.ok) return json({ error: auth.error }, auth.status);
  if (!(await withinRateLimit(`api:${auth.keyId}`, API_RATE_PER_HOUR, 3600))) return json({ error: `Rate limit reached (${API_RATE_PER_HOUR} requests an hour per key).` }, 429);
  try {
    return json({ data: await handler({ db, orgId: auth.orgId, keyId: auth.keyId, url: new URL(request.url) }) });
  } catch (err) {
    if (err instanceof ApiError) return json({ error: err.message }, err.status);
    console.error("api/v1 failed:", err instanceof Error ? err.message : err);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The brand, only if it belongs to the key's workspace. Anything else is a 404, never a 403, so ids can't be probed. */
export async function brandFor(ctx: ApiContext, brandId: string): Promise<{ id: string; brand_name: string; domain: string | null; country: string | null }> {
  if (!UUID.test(brandId)) throw new ApiError(404, "Brand not found.");
  const { data } = await ctx.db.from("projects").select("id, org_id, brand_name, domain, country").eq("id", brandId).maybeSingle();
  if (!data || data.org_id !== ctx.orgId) throw new ApiError(404, "Brand not found.");
  return { id: data.id as string, brand_name: data.brand_name as string, domain: (data.domain as string | null) ?? null, country: (data.country as string | null) ?? null };
}

/** ?window=7|30|90, default 30. */
export function windowDays(url: URL): number {
  const w = Number(url.searchParams.get("window") ?? 30);
  if (![7, 30, 90].includes(w)) throw new ApiError(400, "window must be 7, 30 or 90.");
  return w;
}
