"use server";

import { revalidatePath } from "next/cache";
import { ADMIN_BASE } from "@/server/staff/admin-path";
import { authorizeStaff } from "@/server/staff/staff";
import { createServiceClient } from "@/server/supabase/service";
import { logAdminAction } from "@/server/staff/admin-audit";

type Result = { ok: true; message: string } | { ok: false; error: string };

const MAX_GRANT_CREDITS = 100000;

/**
 * Add credits to an org, with a required note. Without an expiry they are a top-up in the current cycle
 * (kind 'topup'); with `expiresInDays` they are an add-on that is spent after the monthly allowance and lapses on that day.
 */
export async function grantCredits(orgId: string, credits: number, note: string, expiresInDays?: number): Promise<Result> {
  const auth = await authorizeStaff("billing.write");
  if (!auth.ok) return auth;

  const amount = Number(credits);
  const cleanNote = note.trim();
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_GRANT_CREDITS) return { ok: false, error: `Enter a number of credits between 1 and ${MAX_GRANT_CREDITS.toLocaleString("en-US")}.` };
  if (!cleanNote) return { ok: false, error: "Add a short note so the ledger explains this grant." };
  if (cleanNote.length > 200) return { ok: false, error: "Keep the note under 200 characters." };

  const expiry = expiresInDays === undefined || expiresInDays === null || Number.isNaN(Number(expiresInDays)) ? null : Math.floor(Number(expiresInDays));
  if (expiry !== null && (expiry < 1 || expiry > 730)) return { ok: false, error: "Expiry must be between 1 and 730 days, or left empty." };

  const service = createServiceClient();
  const { data: org } = await service.from("orgs").select("id").eq("id", orgId).maybeSingle();
  if (!org) return { ok: false, error: "Org not found." };

  // Make sure the period's plan allowance exists first, then add the top-up beside it.
  const { error: grantErr } = await service.rpc("credits_ensure_grant", { p_org: orgId });
  if (grantErr) {
    console.error("credits_ensure_grant failed:", grantErr.message);
    return { ok: false, error: "Could not read the credit period. Please try again." };
  }
  const { data: period, error: periodErr } = await service.rpc("credit_period_start", { p_org: orgId });
  if (periodErr || !period) {
    console.error("credit_period_start failed:", periodErr?.message);
    return { ok: false, error: "Could not read the credit period. Please try again." };
  }

  const expiresAt = expiry === null ? null : new Date(Date.now() + expiry * 86_400_000).toISOString();
  const { error } = await service.from("credit_ledger").insert({
    org_id: orgId,
    period_start: period as string,
    kind: expiresAt ? "addon" : "topup",
    credits: amount,
    expires_at: expiresAt,
    note: `${cleanNote} (by ${auth.email})`,
  });
  if (error) {
    console.error("credit topup failed:", error.message);
    return { ok: false, error: "Could not add the credits. Please try again." };
  }

  await logAdminAction(auth.email, orgId, "credits_granted", { credits: amount, note: cleanNote, period, expiresInDays: expiry });
  revalidatePath(`${ADMIN_BASE}/organizations/${orgId}`);
  return { ok: true, message: `Added ${amount.toLocaleString("en-US")} credits${expiry ? `, valid for ${expiry} days` : ""}.` };
}

/**
 * Staff override for a trial that was refused its free credits (one per person): clears the flag and
 * adds the trial allowance as a top-up. For the legitimate cases, such as a colleague on a shared network.
 */
export async function restoreTrialCredits(orgId: string): Promise<Result> {
  const auth = await authorizeStaff("billing.write");
  if (!auth.ok) return auth;

  const service = createServiceClient();
  const { data: org } = await service.from("orgs").select("id, plan, trial_credits_blocked").eq("id", orgId).maybeSingle();
  if (!org) return { ok: false, error: "Org not found." };
  if (!org.trial_credits_blocked) return { ok: true, message: "This trial was not blocked." };
  if (org.plan !== "trial") return { ok: false, error: "Only trial workspaces can be restored this way." };

  const { data: limits } = await service.from("plan_limits").select("credits_per_month").eq("plan", "trial").maybeSingle();
  const credits = Number(limits?.credits_per_month) || 0;

  const { error: flagErr } = await service.from("orgs").update({ trial_credits_blocked: false }).eq("id", orgId);
  if (flagErr) {
    console.error("restoreTrialCredits: clearing flag failed:", flagErr.message);
    return { ok: false, error: "Could not restore the trial. Please try again." };
  }

  // credits_ensure_grant restores the allowance itself (up to one full grant) now that the flag is clear.
  const { error: grantErr } = await service.rpc("credits_ensure_grant", { p_org: orgId });
  if (grantErr) {
    console.error("restoreTrialCredits: grant failed:", grantErr.message);
    return { ok: false, error: "The flag was cleared but the credits could not be added. Grant them manually." };
  }

  await logAdminAction(auth.email, orgId, "trial_credits_restored", { credits });
  revalidatePath(`${ADMIN_BASE}/organizations/${orgId}`);
  return { ok: true, message: `Trial restored with ${credits.toLocaleString("en-US")} credits.` };
}

/**
 * Clears the "needs billing review" flag after staff have decided what to do (plan, credits, refund follow-up).
 * With `releaseHold`, also lifts the account's billing_hold (set by a chargeback, 0083), so credit use works again.
 */
export async function clearBillingReview(orgId: string, decision: string, releaseHold = false): Promise<Result> {
  const auth = await authorizeStaff("billing.write");
  if (!auth.ok) return auth;
  const cleanDecision = decision.trim();
  if (!cleanDecision) return { ok: false, error: "Write what you decided, so the audit log explains it." };
  if (cleanDecision.length > 300) return { ok: false, error: "Keep it under 300 characters." };

  const service = createServiceClient();
  const { data: org } = await service.from("orgs").select("billing_review, billing_review_reason, billing_account_id").eq("id", orgId).maybeSingle();
  if (!org) return { ok: false, error: "Org not found." };
  const { error } = await service.from("orgs").update({ billing_review: false, billing_review_reason: null }).eq("id", orgId);
  if (error) {
    console.error("clearBillingReview failed:", error.message);
    return { ok: false, error: "Could not clear the flag. Please try again." };
  }
  if (releaseHold && org.billing_account_id) {
    const { error: holdError } = await service.from("billing_accounts").update({ billing_hold: false }).eq("id", org.billing_account_id);
    if (holdError) {
      console.error("clearBillingReview hold release failed:", holdError.message);
      return { ok: false, error: "Review cleared, but the billing hold could not be lifted. Please try again." };
    }
  }
  await logAdminAction(auth.email, orgId, "billing_review_cleared", { reason: org.billing_review_reason, decision: cleanDecision, hold_released: releaseHold });
  revalidatePath(`${ADMIN_BASE}/organizations/${orgId}`);
  return { ok: true, message: "Cleared." };
}
