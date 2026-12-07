import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isDisposableDomain, isFreemailDomain } from "@/config/disposable-domains";

/**
 * Free-trial abuse guard. One person gets one set of free trial credits, however
 * many addresses or workspaces they create. When a trial is refused the account
 * and workspace still work; it just starts with a zero credit allowance.
 * The customer sees one neutral message and never learns which rule matched.
 *
 * Deny by default (migration 0063): every new workspace starts with trial_credits_blocked = true,
 * so one created any other way (for example straight through the REST API) has no free credits.
 * This guard is the only thing that turns the flag off, with the service role, when it allows a grant.
 */
export const TRIAL_LIMITED_MESSAGE =
  "Free trial credits are limited to one per person. Upgrade to run checks, or contact us if this is your first trial.";
/**
 * Trials allowed per IP address in 24 hours. Kept high on purpose: many Indian mobile and broadband
 * networks put thousands of customers behind one public IP (carrier-grade NAT), so a low limit refuses
 * genuine first-time users. The per-person email check is the main guard; this only stops bulk sign-ups.
 */
export const DEFAULT_TRIAL_MAX_PER_IP = 20;
const IP_WINDOW_MS = 24 * 60 * 60 * 1000;
/**
 * Trials allowed per email domain in DOMAIN_WINDOW_MS, for domains that are not public mailbox providers.
 * A catch-all mailbox on one's own domain turns out unlimited distinct addresses, which the per-person
 * check cannot see as one person. Public providers (gmail.com and the like) are exempt.
 */
export const DEFAULT_TRIAL_MAX_PER_DOMAIN = 3;
const DOMAIN_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export type TrialDenyReason = "duplicate_identity" | "ip_limit" | "disposable" | "domain_limit";
export type TrialDecision = { allow: true } | { allow: false; reason: TrialDenyReason };

const GOOGLE_DOMAINS = new Set(["gmail.com", "googlemail.com"]);

/** Lowercase, drop the +tag, and for Gmail also drop dots. Returns null when it is not an address. */
export function normaliseEmail(raw: string): { local: string; domain: string; canonical: string } | null {
  const email = raw.trim().toLowerCase();
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1) return null;
  let local = email.slice(0, at);
  let domain = email.slice(at + 1);
  if (!domain.includes(".") || /\s/.test(email)) return null;
  const plus = local.indexOf("+");
  if (plus > 0) local = local.slice(0, plus);
  if (GOOGLE_DOMAINS.has(domain)) {
    domain = "gmail.com";
    local = local.replace(/\./g, "");
  }
  if (!local) return null;
  return { local, domain, canonical: `${local}@${domain}` };
}

export function hashWithSalt(value: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${value}`).digest("hex");
}

export function trialMaxPerIp(env: string | undefined = process.env.TRIAL_MAX_PER_IP): number {
  const n = Number.parseInt(env ?? "", 10);
  return Number.isFinite(n) && n >= 1 && n <= 100 ? n : DEFAULT_TRIAL_MAX_PER_IP;
}

export function trialMaxPerDomain(env: string | undefined = process.env.TRIAL_MAX_PER_DOMAIN): number {
  const n = Number.parseInt(env ?? "", 10);
  return Number.isFinite(n) && n >= 1 && n <= 1000 ? n : DEFAULT_TRIAL_MAX_PER_DOMAIN;
}

/**
 * Pure decision. `ipGrantsIn24h` counts ALLOWED grants from this IP in the last 24 hours;
 * `domainGrantsInWindow` counts ALLOWED grants for this email domain in the last 30 days.
 */
export function decideTrialGrant(input: {
  domain: string;
  identityAlreadyGranted: boolean;
  ipGrantsIn24h: number;
  maxPerIp: number;
  domainGrantsInWindow?: number;
  maxPerDomain?: number;
}): TrialDecision {
  if (isDisposableDomain(input.domain)) return { allow: false, reason: "disposable" };
  if (input.identityAlreadyGranted) return { allow: false, reason: "duplicate_identity" };
  if (input.ipGrantsIn24h >= input.maxPerIp) return { allow: false, reason: "ip_limit" };
  if (!isFreemailDomain(input.domain) && (input.domainGrantsInWindow ?? 0) >= (input.maxPerDomain ?? DEFAULT_TRIAL_MAX_PER_DOMAIN)) {
    return { allow: false, reason: "domain_limit" };
  }
  return { allow: true };
}

export type TrialGuardInput = { orgId: string; email: string | null | undefined; ip: string | null };
export type TrialGuardResult = { granted: boolean; reason?: TrialDenyReason | "unverifiable" };

function salt(): string {
  // A server-only value. Falling back to the service key keeps hashes stable without another secret to set.
  return process.env.TRIAL_HASH_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY || "visibility-os-trial";
}

async function blockOrg(db: SupabaseClient, orgId: string) {
  await db.from("orgs").update({ trial_credits_blocked: true }).eq("id", orgId);
}

/** Lets the workspace have its free credits. Returns false when the flag could not be cleared (it then stays blocked). */
async function unblockOrg(db: SupabaseClient, orgId: string): Promise<boolean> {
  try {
    const { error } = await db.from("orgs").update({ trial_credits_blocked: false }).eq("id", orgId);
    if (error) {
      console.error("trial guard: could not unblock the workspace:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error("trial guard: could not unblock the workspace:", err instanceof Error ? err.message : err);
    return false;
  }
}

const UNVERIFIED: TrialGuardResult = { granted: false, reason: "unverifiable" };

/**
 * Records the trial grant for a new free workspace and blocks the credits when the
 * person or address already had them. Service-role client only. It can never stop someone
 * creating a workspace. It fails CLOSED: if any check cannot be made (a query error, an exception)
 * the workspace stays blocked with reason "unverifiable" and staff can restore it. Failing open
 * would hand out a fresh trial every time the lookup broke.
 */
export async function applyTrialGuard(db: SupabaseClient, input: TrialGuardInput): Promise<TrialGuardResult> {
  try {
    const parsed = input.email ? normaliseEmail(input.email) : null;
    if (!parsed) {
      // No usable address (should not happen for signed-in users): do not hand out free credits blindly.
      await blockOrg(db, input.orgId);
      return { granted: false, reason: "unverifiable" };
    }
    const identityHash = hashWithSalt(parsed.canonical, salt());
    const ipHash = input.ip ? hashWithSalt(input.ip, salt()) : null;
    const domainHash = hashWithSalt(`domain:${parsed.domain}`, salt());
    const checkDomain = !isFreemailDomain(parsed.domain);
    const none = Promise.resolve({ data: [] as { id: string }[], error: null });

    const [existing, ipCount, domainCount] = await Promise.all([
      db.from("trial_grants").select("id").eq("identity_hash", identityHash).eq("allowed", true).limit(1),
      ipHash
        ? db
            .from("trial_grants")
            .select("id")
            .eq("ip_hash", ipHash)
            .eq("allowed", true)
            .gte("created_at", new Date(Date.now() - IP_WINDOW_MS).toISOString())
            .limit(1000)
        : none,
      checkDomain
        ? db
            .from("trial_grants")
            .select("id")
            .eq("domain_hash", domainHash)
            .eq("allowed", true)
            .gte("created_at", new Date(Date.now() - DOMAIN_WINDOW_MS).toISOString())
            .limit(1000)
        : none,
    ]);
    // A lookup that failed is not "never granted": without the answer, no free credits.
    const lookupError = existing.error ?? ipCount.error ?? domainCount.error;
    if (lookupError) {
      console.error("trial guard: lookup failed, trial credits stay blocked:", lookupError.message);
      await blockOrg(db, input.orgId);
      return UNVERIFIED;
    }

    const decision = decideTrialGrant({
      domain: parsed.domain,
      identityAlreadyGranted: (existing.data ?? []).length > 0,
      ipGrantsIn24h: (ipCount.data ?? []).length,
      maxPerIp: trialMaxPerIp(),
      domainGrantsInWindow: (domainCount.data ?? []).length,
      maxPerDomain: trialMaxPerDomain(),
    });

    const row = { identity_hash: identityHash, ip_hash: ipHash, domain_hash: domainHash, org_id: input.orgId };
    if (decision.allow) {
      const { error } = await db.from("trial_grants").insert({ ...row, allowed: true });
      // The unique index makes a concurrent second attempt lose the race: treat it as a duplicate.
      if (error?.code === "23505") {
        await db.from("trial_grants").insert({ ...row, allowed: false, reason: "duplicate_identity" });
        await blockOrg(db, input.orgId);
        return { granted: false, reason: "duplicate_identity" };
      }
      // Unrecorded, the grant could be claimed again by the same person: keep the credits blocked.
      if (error) {
        console.error("trial guard: could not record grant, trial credits stay blocked:", error.message);
        await blockOrg(db, input.orgId);
        return UNVERIFIED;
      }
      return (await unblockOrg(db, input.orgId)) ? { granted: true } : UNVERIFIED;
    }

    await db.from("trial_grants").insert({ ...row, allowed: false, reason: decision.reason });
    await blockOrg(db, input.orgId);
    return { granted: false, reason: decision.reason };
  } catch (err) {
    console.error("trial guard failed, trial credits stay blocked:", err instanceof Error ? err.message : err);
    try {
      await blockOrg(db, input.orgId);
    } catch {
      // New workspaces start blocked (0063), so a failed write still leaves the credits blocked.
    }
    return UNVERIFIED;
  }
}
