import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { reportsAllowed } from "@/lib/reports/plan-gate";

/**
 * API keys for the read-only public API. Format: "vos_" + 32 random bytes (base64url). Only the SHA-256
 * hash is stored; the prefix (first 12 characters) is kept so people can tell keys apart in the list.
 */
export const KEY_PREFIX = "vos_";
export const MAX_KEYS_PER_ORG = 10;
/** last_used_at is written at most this often per key, so busy keys don't write on every request. */
const TOUCH_MS = 5 * 60_000;

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export function generateKey(): { key: string; prefix: string; hash: string } {
  const key = `${KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
  return { key, prefix: key.slice(0, 12), hash: hashKey(key) };
}

export function looksLikeKey(v: string): boolean {
  return /^vos_[A-Za-z0-9_-]{43}$/.test(v);
}

/** The bearer token from an Authorization header, or null. */
export function bearer(header: string | null): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(header ?? "");
  return m ? m[1] : null;
}

export type ApiAuth = { ok: true; orgId: string; keyId: string } | { ok: false; status: 401 | 403; error: string };

/**
 * Authorises a request by its key. Service-role client. Revoked keys, unknown keys, keys whose creator is no
 * longer an owner/admin of the workspace, and free-plan or suspended workspaces are refused.
 */
export async function authenticateKey(db: SupabaseClient, authorization: string | null, now = new Date()): Promise<ApiAuth> {
  const key = bearer(authorization);
  if (!key || !looksLikeKey(key)) return { ok: false, status: 401, error: "Missing or malformed API key. Send it as: Authorization: Bearer vos_..." };
  const { data: row } = await db.from("api_keys").select("id, org_id, created_by, revoked_at, last_used_at").eq("key_hash", hashKey(key)).maybeSingle();
  if (!row || row.revoked_at) return { ok: false, status: 401, error: "This API key is not valid or has been revoked." };
  // A key acts with its creator's authority: once that person is no longer an owner or admin of this
  // workspace (removed, left, demoted, or their account deleted), the key stops working.
  const { data: creator } = row.created_by
    ? await db.from("org_members").select("role").eq("org_id", row.org_id).eq("user_id", row.created_by).maybeSingle()
    : { data: null };
  if (creator?.role !== "owner" && creator?.role !== "admin") return { ok: false, status: 401, error: "This API key is not valid or has been revoked." };
  const { data: org } = await db.from("orgs").select("plan, suspended_at").eq("id", row.org_id).maybeSingle();
  if (!org || org.suspended_at) return { ok: false, status: 403, error: "This workspace is not active." };
  if (!reportsAllowed(org.plan as string)) return { ok: false, status: 403, error: "The API is available on paid plans." };
  if (!row.last_used_at || now.getTime() - new Date(row.last_used_at as string).getTime() > TOUCH_MS) {
    await db.from("api_keys").update({ last_used_at: now.toISOString() }).eq("id", row.id);
  }
  return { ok: true, orgId: row.org_id as string, keyId: row.id as string };
}
