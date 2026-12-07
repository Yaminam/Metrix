"use server";

import { createClient } from "@/server/supabase/server";
import { createServiceClient } from "@/server/supabase/service";
import { withinRateLimit } from "@/server/security/rate-limit";
import { accountOwnerEmail } from "@/server/billing/account";
import { PLAN_DEFS, type PaidPlanId } from "@/lib/billing/commercials";
import { sendUpgradeRequestEmail } from "@/server/email/messages";

export type UpgradeRequestResult = { ok: true; message: string } | { ok: false; error: string };

const PLANS = ["starter", "pro", "advanced", "agency"] as const;

/**
 * "Talk to us" on a plan card: emails the sales team the account the request came from, so they can
 * follow up and set the plan by hand. Any member of a workspace on the account may ask.
 */
export async function requestUpgrade(accountId: string, plan: string, cycle: string): Promise<UpgradeRequestResult> {
  if (!(PLANS as readonly string[]).includes(plan)) return { ok: false, error: "Choose a plan." };
  const period = cycle === "annual" ? "annual" : "monthly";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };

  const db = createServiceClient();
  const [{ data: account }, { data: orgs }] = await Promise.all([
    db.from("billing_accounts").select("id, plan, paid_plan, billing_cycle, paid_through, trial_ends_at, owner_id, created_at").eq("id", accountId).maybeSingle(),
    db.from("orgs").select("id, name").eq("billing_account_id", accountId).order("created_at"),
  ]);
  if (!account) return { ok: false, error: "We couldn't find your billing account." };

  const orgIds = (orgs ?? []).map((o) => o.id as string);
  const isOwner = account.owner_id === user.id;
  if (!isOwner) {
    const { count } = orgIds.length
      ? await db.from("org_members").select("org_id", { count: "exact", head: true }).eq("user_id", user.id).in("org_id", orgIds)
      : { count: 0 };
    if (!count) return { ok: false, error: "You don't have access to this account." };
  }
  if (!(await withinRateLimit(`upgrade-request:${user.id}`, 5, 3600))) {
    return { ok: false, error: "We already have your request. Our team will be in touch shortly." };
  }

  const [{ count: brands }, ownerEmail] = await Promise.all([
    orgIds.length ? db.from("projects").select("id", { count: "exact", head: true }).in("org_id", orgIds) : Promise.resolve({ count: 0 }),
    accountOwnerEmail(db, accountId).catch(() => null),
  ]);
  const meta = user.user_metadata ?? {};
  const requesterName = String(meta.username ?? meta.full_name ?? meta.name ?? "");
  const planName = plan === "agency" ? "Agency" : PLAN_DEFS[plan as PaidPlanId].name;
  const price = plan === "agency" ? "Custom" : `$${(period === "annual" ? PLAN_DEFS[plan as PaidPlanId].usdAnnual : PLAN_DEFS[plan as PaidPlanId].usdMonthly).toLocaleString("en-US")} / ${period === "annual" ? "year" : "month"}`;

  const res = await sendUpgradeRequestEmail({
    requestedPlan: planName,
    cycle: plan === "agency" ? "custom" : period,
    price,
    requesterEmail: user.email ?? "",
    requesterName,
    requesterIsOwner: isOwner,
    ownerEmail,
    accountId,
    currentPlan: String(account.plan),
    billingCycle: (account.billing_cycle as string | null) ?? null,
    trialEndsAt: (account.trial_ends_at as string | null) ?? null,
    paidThrough: (account.paid_through as string | null) ?? null,
    accountCreated: (account.created_at as string | null) ?? null,
    workspaces: (orgs ?? []).map((o) => ({ id: o.id as string, name: String(o.name) })),
    brands: brands ?? 0,
  });
  if (!res.ok) {
    console.error("upgrade request email failed:", res.error);
    return { ok: false, error: "We couldn't send your request. Please email us from the contact page." };
  }
  return { ok: true, message: `Thanks! Our team will contact you about ${planName} shortly.` };
}
