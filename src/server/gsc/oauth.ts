import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_URL } from "@/config/site";
import { open } from "@/server/security/secret-box";
import { cleanQueryText, GSC_MAX_QUERIES, type GscQuery } from "@/lib/gsc/csv";
import { saveQueries } from "@/server/gsc/store";

/**
 * Google Search Console over OAuth (read-only). The customer signs in with Google, we keep an encrypted
 * refresh token for the brand, and sync the top queries into gsc_queries (same table as the CSV upload).
 *
 * Google endpoints:
 *   consent  https://accounts.google.com/o/oauth2/v2/auth
 *   token    https://oauth2.googleapis.com/token
 *   revoke   https://oauth2.googleapis.com/revoke
 *   sites    GET  https://www.googleapis.com/webmasters/v3/sites
 *   queries  POST https://www.googleapis.com/webmasters/v3/sites/{siteUrl}/searchAnalytics/query
 *
 * Configuration: GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET (a Google Cloud "Web application"
 * client with {SITE_URL}/api/gsc/callback as an authorised redirect URI), GSC_TOKEN_KEY (32 bytes, base64).
 */

export const GSC_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
export const GSC_SYNC_DAYS = 90;
/** Connected brands are re-synced by the daily cron when their last sync is older than this. */
export const GSC_RESYNC_MS = 7 * 86_400_000;
const TIMEOUT_MS = 20_000;

type Fetch = typeof fetch;

export function gscConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.GOOGLE_OAUTH_CLIENT_ID?.trim() && env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() && env.GSC_TOKEN_KEY?.trim());
}

export const gscRedirectUri = () => `${SITE_URL}/api/gsc/callback`;

export function gscAuthUrl(state: string): string {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
    redirect_uri: gscRedirectUri(),
    response_type: "code",
    scope: `openid email ${GSC_SCOPE}`,
    access_type: "offline",
    // Always ask, so Google returns a refresh token even when the account connected before.
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

async function postForm(url: string, body: Record<string, string>, f: Fetch): Promise<Record<string, unknown>> {
  const res = await f(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body), signal: AbortSignal.timeout(TIMEOUT_MS) });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`Google token request failed (${res.status}): ${String(json.error ?? "")}`);
  return json;
}

/** The email claim of an id_token received straight from Google's token endpoint over TLS. */
export function emailFromIdToken(idToken: unknown): string | null {
  if (typeof idToken !== "string") return null;
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8")) as { email?: unknown };
    return typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
}

export async function exchangeCode(code: string, f: Fetch = fetch): Promise<{ refreshToken: string; accessToken: string; email: string | null }> {
  const j = await postForm(
    "https://oauth2.googleapis.com/token",
    { code, client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "", redirect_uri: gscRedirectUri(), grant_type: "authorization_code" },
    f,
  );
  if (typeof j.refresh_token !== "string" || typeof j.access_token !== "string") throw new Error("Google did not return a refresh token");
  if (typeof j.scope === "string" && !j.scope.split(" ").includes(GSC_SCOPE)) throw new Error("Search Console access was not granted");
  return { refreshToken: j.refresh_token, accessToken: j.access_token, email: emailFromIdToken(j.id_token) };
}

export async function accessTokenFor(refreshToken: string, f: Fetch = fetch): Promise<string> {
  const j = await postForm(
    "https://oauth2.googleapis.com/token",
    { refresh_token: refreshToken, client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "", grant_type: "refresh_token" },
    f,
  );
  if (typeof j.access_token !== "string") throw new Error("Google did not return an access token");
  return j.access_token;
}

export async function revokeToken(token: string, f: Fetch = fetch): Promise<void> {
  await f("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token }), signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => null);
}

export type GscSite = { siteUrl: string; permissionLevel: string };

export async function listSites(accessToken: string, f: Fetch = fetch): Promise<GscSite[]> {
  const res = await f("https://www.googleapis.com/webmasters/v3/sites", { headers: { authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Search Console sites request failed (${res.status})`);
  const j = (await res.json()) as { siteEntry?: { siteUrl?: string; permissionLevel?: string }[] };
  return (j.siteEntry ?? [])
    .filter((s) => typeof s.siteUrl === "string" && s.permissionLevel !== "siteUnverifiedUser")
    .map((s) => ({ siteUrl: s.siteUrl!, permissionLevel: s.permissionLevel ?? "" }));
}

const bareHost = (d: string) => d.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "").replace(/^sc-domain:/, "");

/** Pure: the property that covers the brand's domain. A Domain property wins over a URL-prefix one. */
export function pickSite(sites: GscSite[], domain: string | null): string | null {
  if (!domain) return sites.length === 1 ? sites[0].siteUrl : null;
  const host = bareHost(domain);
  const domainProp = sites.find((s) => s.siteUrl.startsWith("sc-domain:") && (host === bareHost(s.siteUrl) || host.endsWith(`.${bareHost(s.siteUrl)}`)));
  if (domainProp) return domainProp.siteUrl;
  const prefix = sites.find((s) => !s.siteUrl.startsWith("sc-domain:") && bareHost(s.siteUrl) === host);
  return prefix?.siteUrl ?? null;
}

export async function fetchTopQueries(accessToken: string, siteUrl: string, start: string, end: string, f: Fetch = fetch): Promise<GscQuery[]> {
  const res = await f(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ startDate: start, endDate: end, dimensions: ["query"], rowLimit: GSC_MAX_QUERIES, type: "web" }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Search Console query request failed (${res.status})`);
  const j = (await res.json()) as { rows?: { keys?: string[]; clicks?: number; impressions?: number; position?: number }[] };
  const out: GscQuery[] = [];
  for (const r of j.rows ?? []) {
    const query = cleanQueryText(r.keys?.[0] ?? "");
    if (!query) continue;
    out.push({ query, clicks: Math.max(0, Math.round(r.clicks ?? 0)), impressions: Math.max(0, Math.round(r.impressions ?? 0)), position: Math.max(0, Math.round((r.position ?? 0) * 10) / 10) });
  }
  return out;
}

/** Search Console data lags ~2-3 days, so the window ends three days ago. */
export function syncWindow(now: Date): { start: string; end: string } {
  const day = (offset: number) => new Date(now.getTime() - offset * 86_400_000).toISOString().slice(0, 10);
  return { start: day(GSC_SYNC_DAYS + 3), end: day(3) };
}

/** Pulls the brand's top queries into gsc_queries. Service-role client; callers authorise first. Never throws. */
export async function syncGscConnection(db: SupabaseClient, projectId: string, deps: { now?: Date; fetch?: Fetch } = {}): Promise<{ ok: true; queries: number } | { ok: false; error: string }> {
  const now = deps.now ?? new Date();
  const f = deps.fetch ?? fetch;
  const { data: conn } = await db.from("gsc_connections").select("site_url, refresh_token_enc").eq("project_id", projectId).maybeSingle();
  if (!conn) return { ok: false, error: "Search Console is not connected for this brand." };
  if (!conn.site_url) return { ok: false, error: "Choose which Search Console property to use." };
  try {
    const access = await accessTokenFor(open(conn.refresh_token_enc as string), f);
    const { start, end } = syncWindow(now);
    const queries = await fetchTopQueries(access, conn.site_url as string, start, end, f);
    await saveQueries(db, projectId, queries, GSC_SYNC_DAYS, end);
    await db.from("gsc_connections").update({ last_synced_at: now.toISOString(), last_error: null }).eq("project_id", projectId);
    return { ok: true, queries: queries.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`GSC sync for brand ${projectId} failed:`, message);
    const friendly = /invalid_grant/.test(message)
      ? "Google access was removed or expired. Connect Search Console again."
      : "Could not read Search Console right now. It will be tried again.";
    await db.from("gsc_connections").update({ last_error: friendly }).eq("project_id", projectId);
    return { ok: false, error: friendly };
  }
}

/** Daily cron: re-syncs connected brands whose data is older than a week. */
export async function syncDueGscConnections(db: SupabaseClient, now = new Date()): Promise<{ synced: number; failed: number; skipped: boolean }> {
  if (!gscConfigured()) return { synced: 0, failed: 0, skipped: true };
  const { data: conns } = await db.from("gsc_connections").select("project_id, site_url, last_synced_at").limit(500);
  let synced = 0;
  let failed = 0;
  for (const c of conns ?? []) {
    if (!c.site_url) continue;
    if (c.last_synced_at && now.getTime() - new Date(c.last_synced_at as string).getTime() < GSC_RESYNC_MS) continue;
    const r = await syncGscConnection(db, c.project_id as string, { now });
    if (r.ok) synced++;
    else failed++;
  }
  return { synced, failed, skipped: false };
}
