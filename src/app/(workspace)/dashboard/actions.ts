"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { readPlanExtrasFor } from "@/lib/billing/plan-extras";
import { userError } from "@/lib/user-error";
import { createServiceClient } from "@/server/supabase/service";
import { clientIpFromHeaders } from "@/server/security/client-ip";
import { applyTrialGuard } from "@/server/billing/trial-guard";
import { ensureAccountForUser } from "@/server/billing/account";

function slugify(name: string) {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const suffix = crypto.randomUUID().slice(0, 6);
  return `${base}-${suffix}`;
}

export async function createOrg(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) {
    redirect(`/dashboard?error=${encodeURIComponent("Workspace name can't be empty.")}`);
  }
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // The plan is the person's (0076). It sets how many workspaces they may have: the personal one plus
  // its Competitor Strength (plan_limits.max_orgs, null = unlimited). The DB trigger enforces the same.
  const service = createServiceClient();
  const accountId = await ensureAccountForUser(service, user.id);
  const [{ data: account }, { count: owned }] = await Promise.all([
    service.from("billing_accounts").select("plan, trial_credits_blocked").eq("id", accountId).single(),
    service.from("orgs").select("id", { count: "exact", head: true }).eq("billing_account_id", accountId),
  ]);
  const { max_orgs: maxOrgs } = await readPlanExtrasFor(service, account?.plan ?? "trial");
  if (maxOrgs !== null && (owned ?? 0) >= maxOrgs) {
    redirect(
      `/dashboard?error=${encodeURIComponent(
        maxOrgs === 1
          ? "Your plan includes one workspace. Upgrade for more Competitor Strength, or delete your existing workspace to create another."
          : `Your plan includes ${maxOrgs} workspaces. Upgrade for more Competitor Strength, or delete one to create another.`,
      )}`,
    );
  }

  // Generate the id here rather than reading it back with .select(): the
  // orgs SELECT policy depends on the org_members row that the
  // on_org_created trigger inserts, so a RETURNING read can be denied.
  const orgId = crypto.randomUUID();
  const { error } = await supabase.from("orgs").insert({ id: orgId, name, slug: slugify(name) });

  if (error) {
    redirect(`/dashboard?error=${encodeURIComponent(userError(error.message))}`);
  }

  // One set of free trial credits per person. A repeat gets a working workspace with no
  // free credits (the run screen explains it). Best effort: never blocks creating the workspace.
  // Decided once per account: a paid account, or a trial the guard already allowed, is left alone.
  if (account?.plan === "trial" && account.trial_credits_blocked) {
    await applyTrialGuard(service, { orgId, email: user.email, ip: clientIpFromHeaders(await headers()) });
  }

  // Continue straight into brand onboarding (steps 2–4 of setup) instead of
  // dropping the user back on the workspace list.
  redirect(`/orgs/${orgId}/projects/new`);
}

export async function deleteOrg(orgId: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Check permission up front instead of inferring it from
  // .delete().select(): the orgs SELECT policy needs an org_members row, and
  // deleting the org removes that row, so RETURNING comes back empty even
  // when the delete succeeded.
  const { data: membership } = await supabase
    .from("org_members")
    .select("role")
    .eq("org_id", orgId)
    .eq("user_id", user.id)
    .maybeSingle();

  // Owners only (matches the database policy from 0063): an invited admin must not be able to erase
  // the workspace, its payment records and its credits.
  if (!membership || membership.role !== "owner") {
    redirect(
      `/dashboard?error=${encodeURIComponent("Only the workspace owner can delete it.")}`,
    );
  }

  // The plan, credits and auto-renew belong to the billing account (0076), so deleting a workspace
  // leaves them untouched: the account keeps them even with no workspaces at all.
  const { error } = await supabase.from("orgs").delete().eq("id", orgId);

  if (error) {
    redirect(`/dashboard?error=${encodeURIComponent(userError(error.message))}`);
  }

  redirect("/dashboard");
}
