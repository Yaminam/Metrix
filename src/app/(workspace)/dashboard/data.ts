import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { planExtrasDefault, readPlanExtras } from "@/lib/billing/plan-extras";
import { accountName, usernameOf } from "@/lib/username";
import { getCreditsSummary } from "@/server/runs/progress";
import { SUBSCRIPTION_COLUMNS, computeSubscriptionState, type OrgSubscriptionRow } from "@/server/billing/subscription";

/** Everything the Studio dashboards (v2 vertical, v3 horizontal) need. */
export async function loadStudioData() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: memberships } = await supabase
    .from("org_members")
    .select("org_id, role")
    .eq("user_id", user.id);

  const orgIds = (memberships ?? []).map((membership) => membership.org_id);
  const roleByOrg = new Map((memberships ?? []).map((membership) => [membership.org_id, membership.role]));

  const [{ data: orgs }, { data: projects }, { data: planLimits }, { data: ownAccount }] = await Promise.all([
    orgIds.length
      ? supabase.from("orgs").select("id, name, plan, created_at, billing_account_id").in("id", orgIds)
      : Promise.resolve({ data: [] as { id: string; name: string; plan: string; created_at: string; billing_account_id: string }[] }),
    orgIds.length
      ? supabase.from("projects").select("id, org_id").in("org_id", orgIds)
      : Promise.resolve({ data: [] as { id: string; org_id: string }[] }),
    supabase.from("plan_limits").select("plan, max_prompts"),
    // The person's own billing account (0076): one plan and credit pool for every workspace they pay for.
    supabase.from("billing_accounts").select(`${SUBSCRIPTION_COLUMNS}, trial_ends_at`).eq("owner_id", user.id).maybeSingle(),
  ]);

  const projectIds = (projects ?? []).map((project) => project.id);
  const orgIdByProjectId = new Map((projects ?? []).map((project) => [project.id, project.org_id]));

  const [{ data: engines }, { data: prompts }] = await Promise.all([
    projectIds.length
      ? supabase.from("project_engines").select("project_id, engine_id").in("project_id", projectIds)
      : Promise.resolve({ data: [] as { project_id: string; engine_id: string }[] }),
    projectIds.length
      ? supabase.from("prompts").select("id, project_id").in("project_id", projectIds)
      : Promise.resolve({ data: [] as { id: string; project_id: string }[] }),
  ]);

  const promptIds = (prompts ?? []).map((prompt) => prompt.id);
  const orgIdByPromptId = new Map((prompts ?? []).map((prompt) => [prompt.id, orgIdByProjectId.get(prompt.project_id)]));
  const { data: recentChecks } = promptIds.length
    ? await supabase.from("checks").select("prompt_id, run_at").in("prompt_id", promptIds).order("run_at", { ascending: false }).limit(200)
    : { data: [] as { prompt_id: string; run_at: string }[] };

  const engineIdsByOrg = new Map<string, Set<string>>();
  for (const engine of engines ?? []) {
    const orgId = orgIdByProjectId.get(engine.project_id);
    if (!orgId) continue;
    const set = engineIdsByOrg.get(orgId) ?? new Set<string>();
    set.add(engine.engine_id);
    engineIdsByOrg.set(orgId, set);
  }

  // Prompt limits count every workspace on the same billing account.
  const accountByOrg = new Map((orgs ?? []).map((org) => [org.id, org.billing_account_id]));
  const promptCountByAccount = new Map<string, number>();
  for (const prompt of prompts ?? []) {
    const account = accountByOrg.get(orgIdByProjectId.get(prompt.project_id) ?? "");
    if (account) promptCountByAccount.set(account, (promptCountByAccount.get(account) ?? 0) + 1);
  }

  const lastCheckByOrg = new Map<string, string>();
  for (const check of recentChecks ?? []) {
    const orgId = orgIdByPromptId.get(check.prompt_id);
    if (orgId && !lastCheckByOrg.has(orgId)) lastCheckByOrg.set(orgId, check.run_at);
  }

  const projectCountByOrg = new Map<string, number>();
  for (const project of projects ?? []) {
    projectCountByOrg.set(project.org_id, (projectCountByOrg.get(project.org_id) ?? 0) + 1);
  }

  const maxPromptsByPlan = new Map((planLimits ?? []).map((limit) => [limit.plan, limit.max_prompts]));
  const planExtras = await readPlanExtras(supabase);
  const workspaces = (orgs ?? []).map((org) => {
    const promptsUsed = promptCountByAccount.get(org.billing_account_id) ?? 0;
    const maxPrompts = maxPromptsByPlan.get(org.plan) ?? 10;
    return {
      id: org.id,
      name: org.name,
      plan: org.plan,
      createdAt: org.created_at,
      projectCount: projectCountByOrg.get(org.id) ?? 0,
      promptsLeft: Math.max(0, maxPrompts - promptsUsed),
      promptsMax: maxPrompts,
      engineCount: engineIdsByOrg.get(org.id)?.size ?? 0,
      engineIds: [...(engineIdsByOrg.get(org.id) ?? [])],
      lastCheckAt: lastCheckByOrg.get(org.id) ?? null,
      role: roleByOrg.get(org.id) ?? "member",
    };
  });

  const ownedCount = ownAccount ? (orgs ?? []).filter((org) => org.billing_account_id === ownAccount.id).length : 0;
  const credits = ownAccount ? await getCreditsSummary(ownAccount.id as string).catch(() => null) : null;

  return {
    userEmail: user.email ?? "",
    // Chosen username first, then the provider's name (e.g. Google), then the email in the UI.
    userName: usernameOf(user.user_metadata) ?? accountName(user.user_metadata),
    workspaces,
    // Every workspace the plan includes is in use (the personal one plus its Competitor Strength).
    atFreePlanLimit: (() => {
      const plan = ownAccount?.plan ?? "trial";
      const max = (planExtras.get(plan) ?? planExtrasDefault(plan)).max_orgs;
      return max !== null && ownedCount >= max;
    })(),
    account: ownAccount ? accountSummary(ownAccount as OrgSubscriptionRow & { trial_ends_at: string | null }, credits, {
      promptsUsed: promptCountByAccount.get(ownAccount.id) ?? 0,
      promptsMax: maxPromptsByPlan.get(ownAccount.plan) ?? null,
    }) : null,
  };
}

/** The person's plan as the dashboard shows it: what they're on, until when, and what's left. */
function accountSummary(
  row: OrgSubscriptionRow & { trial_ends_at: string | null },
  credits: Awaited<ReturnType<typeof getCreditsSummary>> | null,
  prompts: { promptsUsed: number; promptsMax: number | null },
) {
  const sub = computeSubscriptionState(row);
  return {
    plan: row.plan,
    status: sub.status,
    cycle: sub.cycle,
    paidThrough: sub.paidThrough,
    graceEndsOn: sub.graceEndsOn,
    daysToDue: sub.daysToDue,
    trialEndsAt: row.trial_ends_at,
    creditsLeft: credits ? credits.balance : null,
    creditsMonthly: credits?.monthlyGrant ?? 0,
    creditsResetOn: credits?.nextReset ?? null,
    termActive: credits?.termActive ?? null,
    ...prompts,
  };
}
