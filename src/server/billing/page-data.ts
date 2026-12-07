import "server-only";
import { createServiceClient } from "@/server/supabase/service";
import { selectInChunks } from "@/lib/supabase/in-chunks";
import { computeSubscriptionState, SUBSCRIPTION_COLUMNS, type OrgSubscriptionRow } from "@/server/billing/subscription";
import { accountOwnerEmail } from "@/server/billing/account";
import { onlineCheckoutEnabled } from "@/server/billing/online";
import { formatMinor, isPaidPlan, planProductId, purchasableAddon } from "@/server/billing/dodo/products";
import { planAction, type PlanAction } from "@/server/billing/dodo/rules";
import { liveDodoSubscription } from "@/server/billing/dodo/sync";
import { ADDONS, PLAN_DEFS } from "@/lib/billing/commercials";
import { readPlanExtras } from "@/lib/billing/plan-extras";
import { getCreditsSummary } from "@/server/runs";
import type { BillingViewProps } from "@/features/billing/components/billing-view";

function pctChange(current: number, previous: number) {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Everything the billing page shows, for one billing account (0076): its plan, its shared credit pool,
 * and usage across every workspace it pays for. The caller has already checked that the viewer may see
 * this account (they own it, or they are a member of a workspace it pays for). Only the person who
 * pays sees payments and may pay.
 */
export async function loadBillingView(accountId: string, viewerId: string | undefined): Promise<BillingViewProps | null> {
  const db = createServiceClient();
  const { data: account } = await db.from("billing_accounts").select(`${SUBSCRIPTION_COLUMNS}, owner_id, trial_ends_at`).eq("id", accountId).maybeSingle();
  if (!account) return null;
  const row = account as unknown as OrgSubscriptionRow & { owner_id: string | null; trial_ends_at: string | null };
  const isPayer = Boolean(viewerId && row.owner_id === viewerId);

  const [{ data: basePlans }, { data: currentLimits }, { data: orgs }, planExtras] = await Promise.all([
    db
      .from("plan_limits")
      .select("plan, max_projects, max_prompts, max_engines_per_project, monthly_price_usd, credits_per_month, priority_prompts")
      .not("plan", "in", "(trial,agency)")
      .order("monthly_price_usd", { ascending: true }),
    db
      .from("plan_limits")
      .select("max_projects, max_prompts, max_engines_per_project, monthly_price_usd, credits_per_month, priority_prompts")
      .eq("plan", row.plan)
      .single(),
    db.from("orgs").select("id").eq("billing_account_id", accountId),
    readPlanExtras(db),
  ]);
  // Workspace and seat limits (0088) are read separately so a database without them still loads.
  const plans = (basePlans ?? []).map((p) => ({ ...p, ...planExtras.get(p.plan as string) }));
  const orgIds = (orgs ?? []).map((o) => o.id as string);

  const sub = computeSubscriptionState(row);
  // Online checkout stays off until ONLINE_CHECKOUT=on: every plan card offers "Talk to us" instead.
  const canPay = onlineCheckoutEnabled() && isPayer;
  const [{ data: payments }, { data: dodoPayments }, { data: legacyOrders }, liveSub, { data: ledgerRows }] = await Promise.all([
    isPayer && sub.status !== "none"
      ? db.from("subscription_payments").select("id, months_covered, amount_usd, amount_inr_paise, method, period_from, period_to, created_at").eq("account_id", accountId).order("created_at", { ascending: false }).limit(10)
      : Promise.resolve({ data: [] }),
    isPayer
      ? db.from("dodo_payments").select("id, kind, plan, cycle, addon_key, total_amount, currency, status, created_at").eq("account_id", accountId).order("created_at", { ascending: false }).limit(10)
      : Promise.resolve({ data: [] }),
    // Razorpay payments made before the move to Dodo stay visible as history.
    isPayer
      ? db.from("razorpay_orders").select("id, kind, plan, cycle, addon_key, amount_paise, status, created_at, paid_at").eq("account_id", accountId).eq("status", "paid").order("created_at", { ascending: false }).limit(10)
      : Promise.resolve({ data: [] }),
    liveDodoSubscription(db, accountId).catch(() => null),
    // Credits this period, straight from the account's ledger.
    db.from("credit_ledger").select("period_start, kind, credits").eq("account_id", accountId).eq("legacy", false).order("period_start", { ascending: false }).limit(500),
  ]);

  // The current billing cycle and what renews when (the cycle follows the paid term, not the calendar month).
  const cyc = await getCreditsSummary(accountId).catch(() => null);
  const currentPeriod = cyc?.cycleStart ?? (ledgerRows ?? [])[0]?.period_start ?? null;
  const periodRows = (ledgerRows ?? []).filter((r) => r.period_start === currentPeriod);
  const sumKind = (kinds: string[]) => periodRows.filter((r) => kinds.includes(r.kind)).reduce((a, r) => a + Number(r.credits), 0);
  const creditsAllowance = periodRows.length ? sumKind(["grant", "topup"]) : Number(currentLimits?.credits_per_month ?? 0);
  const creditsUsed = -sumKind(["debit", "refund"]);
  const creditsHeld = -sumKind(["reserve", "release"]);
  const creditsRemaining = cyc?.allowanceRemaining ?? (periodRows.length ? periodRows.reduce((a, r) => a + Number(r.credits), 0) : creditsAllowance);

  // Usage across every workspace on the account: limits are counted that way.
  const projects = await selectInChunks<{ id: string }>(orgIds, (ids) => db.from("projects").select("id").in("org_id", ids));
  const projectIds = projects.map((p) => p.id);
  const prompts = await selectInChunks<{ id: string }>(projectIds, (ids) => db.from("prompts").select("id").in("project_id", ids));
  const promptIds = prompts.map((p) => p.id);

  // This month so far vs. the same stretch of last month, so the chips compare like with like.
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const prevMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const prevMonthSameDay = new Date(prevMonthStart.getTime() + (now.getTime() - monthStart.getTime()));
  const recentChecks = await selectInChunks<{ cost_usd: number | null; run_at: string }>(promptIds, (ids) =>
    db.from("checks").select("cost_usd, run_at").in("prompt_id", ids).gte("run_at", prevMonthStart.toISOString()),
  );
  const monthStartIso = monthStart.toISOString();
  const prevEndIso = prevMonthSameDay.toISOString();
  const thisMonth = recentChecks.filter((c) => c.run_at >= monthStartIso);
  const lastMonthSoFar = recentChecks.filter((c) => c.run_at < monthStartIso && c.run_at <= prevEndIso);
  const spend = (rows: { cost_usd: number | null }[]) => rows.reduce((s, c) => s + Number(c.cost_usd ?? 0), 0);
  const spendThisMonth = spend(thisMonth);

  const trialDaysLeft =
    row.plan === "trial" && row.trial_ends_at ? Math.max(0, Math.ceil((new Date(row.trial_ends_at).getTime() - now.getTime()) / 86_400_000)) : null;
  const billedToSomeoneElse = !isPayer;
  // What each plan card offers, per billing period. Without online payment every card says "talk to us".
  const actionFor = (plan: string, period: "monthly" | "annual"): PlanAction => {
    if (!isPaidPlan(plan)) return { kind: "contact", reason: "" };
    const action = planAction(row, liveSub, plan, period, now);
    if (!canPay && action.kind !== "current" && action.kind !== "scheduled") return { kind: "contact", reason: billedToSomeoneElse ? "Only the person this plan is billed to can change it." : "Talk to us and our team will set up your plan." };
    if ((action.kind === "subscribe" || action.kind === "upgrade" || action.kind === "downgrade") && !planProductId(plan, period)) return { kind: "contact", reason: "This plan isn't available online yet." };
    return action;
  };
  const billingPlans = (plans ?? []).map((plan) => ({
    ...plan,
    actions: { monthly: actionFor(plan.plan, "monthly"), annual: actionFor(plan.plan, "annual") },
    // A Dodo subscription keeps its billing period; switching it goes through us.
    lockedCycle: (liveSub?.cycle as "monthly" | "annual" | null | undefined) ?? null,
  }));

  const history = [
    ...(dodoPayments ?? []).map((p) => ({
      id: p.id as string,
      description:
        p.kind === "addon"
          ? ADDONS.find((a) => a.id === p.addon_key)?.label ?? "Credit add-on"
          : `${PLAN_DEFS[p.plan as keyof typeof PLAN_DEFS]?.name ?? p.plan} · ${p.cycle}${p.kind === "plan_change" ? " (upgrade)" : ""}`,
      date: p.created_at as string,
      status: p.status as string,
      amount: formatMinor(Number(p.total_amount), (p.currency as string) || "USD"),
    })),
    ...(legacyOrders ?? []).map((o) => ({
      id: o.id as string,
      description: `${o.kind === "plan" ? `${PLAN_DEFS[o.plan as keyof typeof PLAN_DEFS]?.name ?? o.plan} · ${o.cycle}` : ADDONS.find((a) => a.id === o.addon_key)?.label ?? "Add-on"} (Razorpay)`,
      date: ((o.paid_at ?? o.created_at) as string),
      status: o.status as string,
      amount: `INR ${(Number(o.amount_paise) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);

  const n = orgIds.length;
  return {
    accountId,
    scopeLabel: n === 0 ? "No workspaces yet: every workspace you create shares this plan" : `Shared by ${isPayer ? "your " : ""}${n} workspace${n === 1 ? "" : "s"}`,
    billedTo: isPayer ? null : { email: await accountOwnerEmail(db, accountId) },
    currentPlan: row.plan,
    trialDaysLeft,
    subscription: sub,
    cycle: cyc,
    credits: { allowance: creditsAllowance, used: creditsUsed, held: creditsHeld, remaining: creditsRemaining },
    usage: {
      brands: projectIds.length,
      brandLimit: currentLimits?.max_projects ?? null,
      prompts: promptIds.length,
      promptLimit: currentLimits?.max_prompts ?? null,
      checks: thisMonth.length,
      checksDelta: pctChange(thisMonth.length, lastMonthSoFar.length),
      spend: spendThisMonth,
      spendDelta: pctChange(spendThisMonth, spend(lastMonthSoFar)),
    },
    plans: billingPlans,
    canPay,
    payments: (payments ?? []) as BillingViewProps["payments"],
    history,
    addons: canPay ? ADDONS.flatMap((a) => { const item = purchasableAddon(a.id); return item ? [{ id: item.id, label: item.label, price: `$${item.usd}` }] : []; }) : [],
    subscriptionLive: liveSub
      ? { status: liveSub.status, plan: liveSub.plan, cycle: liveSub.cycle, nextBillingDate: liveSub.next_billing_date, cancelAtPeriodEnd: liveSub.cancel_at_next_billing_date, scheduledPlan: liveSub.scheduled_plan }
      : null,
  };
}
