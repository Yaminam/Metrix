import type { SupabaseClient } from "@supabase/supabase-js";
import { withinRateLimit } from "@/server/security/rate-limit";
import { checkSpend } from "@/lib/spend/guard";
import { createServiceClient } from "@/server/supabase/service";

// Shared guards for server actions that reach a paid provider or take an
// org/project id from the client. Kept out of the "use server" files so none of
// these become callable endpoints themselves.

export type GuardResult<T> = ({ ok: true } & T) | { ok: false; error: string };

/** Signed-in user who belongs to `orgId`. */
export async function requireOrgMember(supabase: SupabaseClient, orgId: string): Promise<GuardResult<{ userId: string }>> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const { data: member } = await supabase.from("org_members").select("role").eq("org_id", orgId).eq("user_id", user.id).maybeSingle();
  if (!member) return { ok: false, error: "You don't have access to this workspace." };
  return { ok: true, userId: user.id };
}

/** The org that actually owns `projectId`, so a client-sent orgId can be checked against it. */
export async function orgIdForProject(supabase: SupabaseClient, projectId: string): Promise<string | null> {
  const { data } = await supabase.from("projects").select("org_id").eq("id", projectId).maybeSingle();
  return (data?.org_id as string | undefined) ?? null;
}

/** Member of `orgId` AND `projectId` belongs to that org. */
export async function requireProjectAccess(supabase: SupabaseClient, orgId: string, projectId: string): Promise<GuardResult<{ userId: string }>> {
  const member = await requireOrgMember(supabase, orgId);
  if (!member.ok) return member;
  const owner = await orgIdForProject(supabase, projectId);
  if (!owner || owner !== orgId) return { ok: false, error: "You don't have access to this brand." };
  return member;
}

/**
 * Gate for an action that makes a paid LLM call: a per-user hourly limit plus the
 * global monthly spend cap. Fails closed on the cap, open on a limiter error.
 */
export async function llmCallAllowed(userId: string, bucket: string, maxPerHour: number): Promise<GuardResult<Record<never, never>>> {
  if (!(await withinRateLimit(`llm:${bucket}:${userId}`, maxPerHour, 3600))) {
    return { ok: false, error: "You're doing that a lot. Please try again in a little while." };
  }
  const verdict = await checkSpend(createServiceClient());
  if (!verdict.ok) return { ok: false, error: "This feature is briefly unavailable. Please try again later." };
  return { ok: true };
}

export type OrgLlmState = {
  plan: string | null;
  suspended_at?: string | null;
  trial_ends_at?: string | null;
  trial_credits_blocked?: boolean | null;
  billing_hold?: boolean | null;
};

/**
 * Why an org may not use paid AI features right now, or null when it may. Pure, for tests.
 * A trial that ended, or one refused its free credits (one per person), gets no AI work either:
 * otherwise each new workspace is a free LLM endpoint even when it can no longer run checks.
 */
export function llmBlockReason(org: OrgLlmState, now = Date.now()): "suspended" | "billing_hold" | "trial_expired" | "trial_blocked" | null {
  if (org.suspended_at) return "suspended";
  if (org.billing_hold === true) return "billing_hold";
  const plan = org.plan ?? "trial";
  if (plan === "trial") {
    if (org.trial_ends_at && new Date(org.trial_ends_at).getTime() <= now) return "trial_expired";
    if (org.trial_credits_blocked === true) return "trial_blocked";
  }
  return null;
}

const LLM_BLOCK_MESSAGES: Record<NonNullable<ReturnType<typeof llmBlockReason>>, string> = {
  suspended: "This organisation is suspended. Contact support to resume.",
  billing_hold: "Billing for this account is on hold, so AI features are paused. Please contact support.",
  trial_expired: "Your free trial has ended. Choose a plan to keep using AI features.",
  trial_blocked: "Free trial credits are limited to one per person. Upgrade to use AI features, or contact us if this is your first trial.",
};

/**
 * Org-level gate for an action that makes a paid LLM call: the org must be in good standing (not suspended,
 * not on a billing hold, not an ended or refused trial) and within `maxPerDay` calls of this kind in a
 * 24-hour window. Fails closed when the org cannot be read. Pair with llmCallAllowed (per user).
 */
export async function orgLlmAllowed(orgId: string, bucket: string, maxPerDay: number): Promise<GuardResult<{ plan: string }>> {
  const unavailable = { ok: false as const, error: "This feature is briefly unavailable. Please try again later." };
  try {
    const db = createServiceClient();
    const { data: org, error } = await db
      .from("orgs")
      .select("plan, suspended_at, trial_ends_at, trial_credits_blocked, billing_account_id")
      .eq("id", orgId)
      .maybeSingle();
    if (error || !org) return unavailable;
    let billingHold = false;
    if (org.billing_account_id) {
      const { data: account, error: accountErr } = await db.from("billing_accounts").select("billing_hold").eq("id", org.billing_account_id).maybeSingle();
      if (accountErr) return unavailable;
      billingHold = account?.billing_hold === true;
    }
    const reason = llmBlockReason({ ...(org as OrgLlmState), billing_hold: billingHold });
    if (reason) return { ok: false, error: LLM_BLOCK_MESSAGES[reason] };
    if (!(await withinRateLimit(`llm-org:${bucket}:${orgId}`, maxPerDay, 86400))) {
      return { ok: false, error: "Your workspace has reached today's limit for this feature. Please try again tomorrow." };
    }
    return { ok: true, plan: (org.plan as string | null) ?? "trial" };
  } catch {
    return unavailable;
  }
}
