import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { reportsAllowed } from "@/lib/reports/plan-gate";

/** Share links expire so a forgotten link stops exposing a report. */
export const SHARE_TTL_DAYS = 90;

export function shareExpiry(now = new Date()): string {
  return new Date(now.getTime() + SHARE_TTL_DAYS * 86_400_000).toISOString();
}

/** True when a share row is past its expiry (null means it never expires, for older links). */
export function shareExpired(expiresAt: string | null | undefined, now = new Date()): boolean {
  return Boolean(expiresAt) && new Date(expiresAt as string).getTime() <= now.getTime();
}

/** Only owners and admins may create share links: a link is a public copy of the report. */
export async function canManageShares(supabase: SupabaseClient, orgId: string, userId: string | undefined): Promise<boolean> {
  if (!userId) return false;
  const { data } = await supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", userId).maybeSingle();
  return data?.role === "owner" || data?.role === "admin";
}

/**
 * Whether a workspace's public links (report shares, snapshot links) may be served right now. Same rule as
 * the client portal (lib/client-portal.ts): paid plan and not suspended. A link outlives a downgrade or a
 * suspension, so the public pages check this on every view rather than trusting the link's own expiry.
 */
export function orgSharingActive(org: { plan?: unknown; suspended_at?: unknown } | null | undefined): boolean {
  return Boolean(org) && !org?.suspended_at && reportsAllowed(org?.plan as string | null | undefined);
}

/** Loads the workspace and applies orgSharingActive. Service-role client (public pages have no session). */
export async function orgSharingAllowed(db: SupabaseClient, orgId: string): Promise<boolean> {
  const { data: org } = await db.from("orgs").select("plan, suspended_at").eq("id", orgId).maybeSingle();
  return orgSharingActive(org);
}

/** Share tokens are 24 random bytes as base64url: exactly 32 characters. */
export function looksLikeShareToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{32}$/.test(token);
}

/**
 * A snapshot's public link token: kept while it is valid, replaced (with a fresh 90-day expiry) once it has
 * expired. Service-role client only; callers must have checked the caller may share.
 */
export async function ensureSnapshotShareToken(service: SupabaseClient, snapshotId: string, now = new Date()): Promise<string | null> {
  const { data: row } = await service.from("report_snapshots").select("share_token, share_expires_at").eq("id", snapshotId).maybeSingle();
  if (!row) return null;
  if (row.share_token && !shareExpired(row.share_expires_at as string | null, now)) return row.share_token as string;
  const token = randomBytes(24).toString("base64url");
  const { error } = await service.from("report_snapshots").update({ share_token: token, share_expires_at: shareExpiry(now) }).eq("id", snapshotId);
  return error ? null : token;
}
