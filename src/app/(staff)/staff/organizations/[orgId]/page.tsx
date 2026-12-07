import { ADMIN_BASE } from "@/server/staff/admin-path";
import { notFound } from "next/navigation";
import Link from "next/link";
import { createServiceClient } from "@/server/supabase/service";
import { selectInChunks } from "@/lib/supabase/in-chunks";
import { Boxes, DollarSign, FolderKanban, MessageSquareText, Activity, Users, History, Receipt } from "lucide-react";
import { Avatar, BarList, EmptyState, KpiCard, PageHeader, Panel, PlanPill, StatusPill, TableWrap, thClass, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, trClass } from "@/features/staff/components/ui";
import { Breadcrumbs, Pager, Tabs, Th } from "@/features/staff/components/table-bits";
import { OrgAdminActions } from "./org-admin-actions";
import { SubscriptionPanel } from "./subscription-panel";
import { CreditsPanel } from "./credits-panel";
import { TrialBlockPanel } from "./trial-block-panel";
import { BillingReviewPanel } from "./billing-review-panel";
import { DodoPanel, type DodoPaymentRow, type DodoSubscriptionRow, type LegacyOrderRow } from "./dodo-panel";
import { computeSubscriptionState, reconcileOrgSubscription, type OrgSubscriptionRow } from "@/server/billing/subscription";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  robots: { index: false, follow: false },
};

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "members", label: "Members" },
  { key: "projects", label: "Projects" },
  { key: "usage", label: "Usage" },
  { key: "checks", label: "Checks" },
  { key: "billing", label: "Billing" },
  { key: "credits", label: "Credits" },
  { key: "activity", label: "Activity" },
];
const CHECKS_PAGE = 25;

export default async function StaffOrgDetailPage(props: {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ tab?: string; page?: string }>;
}) {
  await requireStaffPage();
  const { orgId } = await props.params;
  const { tab: tabParam, page: pageParam } = await props.searchParams;
  const tab = TABS.some((t) => t.key === tabParam) ? (tabParam as string) : "overview";
  const page = Math.max(1, Number(pageParam) || 1);
  const supabase = createServiceClient();

  // Lazy reconcile: viewing an org also applies any lapsed-subscription downgrade.
  await reconcileOrgSubscription(orgId);

  const { data: org } = await supabase
    .from("orgs")
    .select("id, name, slug, plan, subscription_status, stripe_customer_id, stripe_subscription_id, trial_ends_at, suspended_at, suspended_reason, created_at, paid_plan, billing_cycle, subscription_source, subscription_started_on, paid_through, grace_days, payment_reminders_from, billing_notes")
    .eq("id", orgId)
    .single();
  if (!org) notFound();

  // Trial abuse guard: was this workspace refused its free credits, and why?
  const { data: trialFlag } = await supabase.from("orgs").select("trial_credits_blocked, billing_review, billing_review_reason, billing_account_id").eq("id", orgId).maybeSingle();
  // Billing lives on the account that pays for this workspace (0076): its history covers all its workspaces.
  const accountId = (trialFlag?.billing_account_id as string | undefined) ?? orgId;
  const trialBlocked = trialFlag?.trial_credits_blocked === true;
  const { data: holdRow } = await supabase.from("billing_accounts").select("billing_hold").eq("id", accountId).maybeSingle();
  const billingHold = holdRow?.billing_hold === true;
  const needsBillingReview = trialFlag?.billing_review === true || billingHold;
  const { data: trialRefusal } = trialBlocked
    ? await supabase.from("trial_grants").select("reason").eq("org_id", orgId).eq("allowed", false).order("created_at", { ascending: false }).limit(1).maybeSingle()
    : { data: null };

  const [{ data: members }, { data: projects }, { data: limits }] = await Promise.all([
    supabase.from("org_members").select("user_id, role, created_at").eq("org_id", orgId),
    supabase.from("projects").select("id, brand_name, domain, country, language, created_at").eq("org_id", orgId).order("created_at", { ascending: false }),
    supabase.from("plan_limits").select("max_projects, max_prompts, max_engines_per_project, monthly_price_usd").eq("plan", org.plan).maybeSingle(),
  ]);

  const projectIds = (projects ?? []).map((p) => p.id);
  const prompts = await selectInChunks<{ id: string; project_id: string }>(projectIds, (ids) =>
    supabase.from("prompts").select("id, project_id").in("project_id", ids),
  );
  const promptIds = prompts.map((p) => p.id);

  const today = new Date().toISOString().slice(0, 10);
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();

  const { data: usageCounter } = await supabase
    .from("usage_counters")
    .select("checks_used")
    .eq("org_id", orgId)
    .lte("period_start", today)
    .gte("period_end", today)
    .maybeSingle();

  const usageHistory =
    tab === "usage"
      ? (await supabase.from("usage_counters").select("period_start, period_end, checks_used").eq("org_id", orgId).order("period_start", { ascending: false }).limit(12)).data ?? []
      : [];

  // Month spend + per-engine counts: only computed where shown, bounded by the month window.
  const monthChecks =
    tab === "usage" || tab === "overview"
      ? await selectInChunks<{ engine_id: string; status: string; cost_usd: number | null }>(promptIds, (ids) =>
          supabase.from("checks").select("engine_id, status, cost_usd").in("prompt_id", ids).gte("run_at", monthStart),
        )
      : [];
  const spendMonth = monthChecks.reduce((s, c) => s + Number(c.cost_usd ?? 0), 0);
  const byEngine = new Map<string, { n: number; cost: number; failed: number }>();
  for (const c of monthChecks) {
    const e = byEngine.get(c.engine_id) ?? { n: 0, cost: 0, failed: 0 };
    e.n++;
    e.cost += Number(c.cost_usd ?? 0);
    if (c.status === "error") e.failed++;
    byEngine.set(c.engine_id, e);
  }

  // Checks tab: server-side pagination. Recent-checks on Overview: first 5.
  let checkRows: { id: string; prompt_id: string; engine_id: string; status: string; cost_usd: number | null; run_at: string }[] = [];
  let checkTotal = 0;
  if ((tab === "checks" || tab === "overview") && promptIds.length) {
    const size = tab === "checks" ? CHECKS_PAGE : 5;
    const from = tab === "checks" ? (page - 1) * CHECKS_PAGE : 0;
    const res = await supabase
      .from("checks")
      .select("id, prompt_id, engine_id, status, cost_usd, run_at", { count: "exact" })
      .in("prompt_id", promptIds)
      .order("run_at", { ascending: false })
      .range(from, from + size - 1);
    checkRows = res.data ?? [];
    checkTotal = res.count ?? 0;
  }
  const promptTextById = new Map<string, string>();
  if (checkRows.length) {
    const { data: pr } = await supabase.from("prompts").select("id, text").in("id", [...new Set(checkRows.map((c) => c.prompt_id))]);
    for (const p of pr ?? []) promptTextById.set(p.id, p.text);
  }

  const auditLog =
    tab === "activity" || tab === "overview"
      ? (
          await supabase
            .from("admin_audit_log")
            .select("actor_email, action, detail, created_at")
            .eq("org_id", orgId)
            .order("created_at", { ascending: false })
            .limit(tab === "activity" ? 50 : 5)
        ).data ?? []
      : [];

  const memberDetails =
    tab === "members"
      ? await Promise.all(
          (members ?? []).map(async (m) => {
            const { data } = await supabase.auth.admin.getUserById(m.user_id);
            const u = data.user;
            return {
              ...m,
              email: u?.email ?? m.user_id,
              name: (u?.user_metadata?.full_name as string | undefined) ?? (u?.user_metadata?.name as string | undefined) ?? null,
              lastSignIn: u?.last_sign_in_at ?? null,
            };
          }),
        )
      : [];

  const promptCountByProject = new Map<string, number>();
  for (const p of prompts) promptCountByProject.set(p.project_id, (promptCountByProject.get(p.project_id) ?? 0) + 1);

  const subState = computeSubscriptionState(org as unknown as OrgSubscriptionRow);
  const payments =
    tab === "billing"
      ? (await supabase.from("subscription_payments").select("id, months_covered, amount_usd, note, period_from, period_to, recorded_by, created_at").eq("account_id", accountId).order("created_at", { ascending: false }).limit(20)).data ?? []
      : [];
  const [dodoPayments, dodoSubs, legacyOrders]: [DodoPaymentRow[], DodoSubscriptionRow[], LegacyOrderRow[]] =
    tab === "billing"
      ? await Promise.all([
          supabase.from("dodo_payments").select("id, dodo_payment_id, kind, plan, cycle, addon_key, total_amount, tax, currency, status, created_at").eq("account_id", accountId).order("created_at", { ascending: false }).limit(20).then((r) => (r.data ?? []) as DodoPaymentRow[]),
          supabase.from("dodo_subscriptions").select("dodo_subscription_id, plan, cycle, status, next_billing_date, cancel_at_next_billing_date, scheduled_plan").eq("account_id", accountId).order("created_at", { ascending: false }).limit(5).then((r) => (r.data ?? []) as DodoSubscriptionRow[]),
          supabase.from("razorpay_orders").select("id, razorpay_order_id, kind, plan, cycle, addon_key, amount_paise, status, created_at").eq("account_id", accountId).order("created_at", { ascending: false }).limit(20).then((r) => (r.data ?? []) as LegacyOrderRow[]),
        ])
      : [[], [], []];
  const reminders =
    tab === "billing"
      ? (await supabase.from("billing_reminders").select("id, kind, stage, due_date, status, created_at").eq("account_id", accountId).order("created_at", { ascending: false }).limit(15)).data ?? []
      : [];

  // Credits tab: the latest period's ledger. The plan grant is created lazily, so show the allowance if it is missing.
  const ledger =
    tab === "credits"
      ? (await supabase.from("credit_ledger").select("id, period_start, kind, credits, note, run_id, created_at").eq("account_id", accountId).order("created_at", { ascending: false }).limit(100)).data ?? []
      : [];
  const ledgerPeriod = ledger.reduce<string | null>((m, r) => (m === null || r.period_start > m ? r.period_start : m), null);
  const periodLedger = ledger.filter((r) => r.period_start === ledgerPeriod);
  const ledgerSum = (kinds: string[]) => periodLedger.filter((r) => kinds.includes(r.kind)).reduce((a, r) => a + Number(r.credits), 0);
  // Spendable balance = this cycle's allowance left + add-on credits that have not expired (the cycle follows the paid term).
  const { data: breakdownRows } = await supabase.rpc("credits_breakdown", { p_org: orgId });
  const breakdown = Array.isArray(breakdownRows) ? breakdownRows[0] : null;
  const creditBalance = breakdown ? Number(breakdown.allowance_remaining) + Number(breakdown.addon_remaining) : periodLedger.filter((r) => !String(r.kind).startsWith("addon")).reduce((a, r) => a + Number(r.credits), 0);

  const base = `${ADMIN_BASE}/organizations/${orgId}`;
  const checksUsed = usageCounter?.checks_used ?? 0;
  const thLeft = "px-5 py-2.5";

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs trail={[{ label: "Organisations", href: `${ADMIN_BASE}/organizations` }, { label: org.name }]} />
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={org.name} size={56} />
          <div className="min-w-0 flex-1">
            <PageHeader
              title={org.name}
              description={
                <>
                  {org.slug} · <span className="font-mono text-[12px]">{org.id}</span> · created {new Date(org.created_at).toLocaleDateString()}
                </>
              }
              meta={
                <>
                  <PlanPill plan={org.plan} />
                  {org.suspended_at ? <StatusPill tone="red">Suspended</StatusPill> : org.plan === "trial" ? <StatusPill tone="amber">Trial</StatusPill> : <StatusPill tone="green">Active</StatusPill>}
                </>
              }
            />
          </div>
        </div>
        {org.suspended_at && (
          <p className="mt-3 rounded-xl bg-red-wash px-4 py-2.5 text-[13px] font-medium text-red">
            Suspended {new Date(org.suspended_at).toLocaleDateString()}
            {org.suspended_reason ? ` - ${org.suspended_reason}` : ""}
          </p>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-5">
          <Tabs tabs={TABS} active={tab} base={base} />

          {tab === "overview" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <LimitCard label="Brands" icon={FolderKanban} used={projects?.length ?? 0} max={limits?.max_projects} />
                <LimitCard label="Prompts" icon={MessageSquareText} used={prompts.length} max={limits?.max_prompts} />
                <LimitCard label="Checks this period" icon={Activity} used={checksUsed} />
                <KpiCard label="Spend this month" value={`$${spendMonth.toFixed(2)}`} icon={DollarSign} hint="provider cost" />
              </div>
              <Panel
                title="Recent checks"
                flush
                action={
                  checkTotal > 5 ? (
                    <Link href={`${base}?tab=checks`} className="text-text-muted hover:text-text">
                      All {checkTotal} checks
                    </Link>
                  ) : undefined
                }
              >
                <CheckList rows={checkRows} promptText={promptTextById} />
              </Panel>
              <Panel title="Recent admin activity" flush>
                <AuditList rows={auditLog} />
              </Panel>
            </div>
          )}

          {tab === "members" && (
            <Panel title="Members" subtitle={`${(members ?? []).length} in this organisation`} flush>
              <TableWrap>
                <table className={tableClass}>
                  <thead className={theadClass}>
                    <tr>
                      <Th className={thLeft}>Member</Th>
                      <Th>Role</Th>
                      <Th>Joined</Th>
                      <Th>Last sign-in</Th>
                    </tr>
                  </thead>
                  <tbody className={tbodyClass}>
                    {memberDetails.map((m) => (
                      <tr key={m.user_id} className={trClass}>
                        <td className="px-5 py-3 align-middle">
                          <Link href={`${ADMIN_BASE}/users/${m.user_id}`} className="flex items-center gap-3">
                            <Avatar name={m.name ?? m.email} size={32} />
                            <span className="min-w-0">
                              <span className="block truncate text-[13.5px] font-medium text-text hover:underline">{m.name ?? m.email}</span>
                              {m.name && <span className="block truncate text-[12px] text-text-faint">{m.email}</span>}
                            </span>
                          </Link>
                        </td>
                        <td className={tdClass}>
                          <StatusPill tone={m.role === "owner" ? "purple" : m.role === "admin" ? "blue" : "gray"} dot={false}>
                            <span className="capitalize">{m.role}</span>
                          </StatusPill>
                        </td>
                        <td className={`${tdMutedClass} text-[12.5px] whitespace-nowrap`}>{new Date(m.created_at).toLocaleDateString()}</td>
                        <td className={`${tdMutedClass} text-[12.5px] whitespace-nowrap`}>{m.lastSignIn ? new Date(m.lastSignIn).toLocaleDateString() : "Never"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {memberDetails.length === 0 && <EmptyState icon={Users} title="No members" />}
              </TableWrap>
            </Panel>
          )}

          {tab === "projects" && (
            <Panel title="Brands" subtitle={`${(projects ?? []).length} tracked`} flush>
              <TableWrap>
                <table className={tableClass}>
                  <thead className={theadClass}>
                    <tr>
                      <Th className={thLeft}>Brand</Th>
                      <Th>Country</Th>
                      <Th>Language</Th>
                      <Th>Prompts</Th>
                      <Th>Created</Th>
                    </tr>
                  </thead>
                  <tbody className={tbodyClass}>
                    {(projects ?? []).map((p) => (
                      <tr key={p.id} className={trClass}>
                        <td className="px-5 py-3 align-middle">
                          <Link href={`${ADMIN_BASE}/product/projects/${p.id}`} className="flex items-center gap-3">
                            <Avatar name={p.brand_name} size={32} />
                            <span className="min-w-0">
                              <span className="block truncate text-[13.5px] font-medium text-text hover:underline">{p.brand_name}</span>
                              <span className="block truncate text-[12px] text-text-faint">{p.domain ?? "-"}</span>
                            </span>
                          </Link>
                        </td>
                        <td className={tdMutedClass}>{p.country}</td>
                        <td className={`${tdMutedClass} uppercase`}>{p.language}</td>
                        <td className={`${tdClass} tabular-nums`}>{promptCountByProject.get(p.id) ?? 0}</td>
                        <td className={`${tdMutedClass} text-[12.5px] whitespace-nowrap`}>{new Date(p.created_at).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {(projects ?? []).length === 0 && <EmptyState icon={FolderKanban} title="No brands yet" />}
              </TableWrap>
            </Panel>
          )}

          {tab === "usage" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <LimitCard label="Checks this period" icon={Activity} used={checksUsed} />
                <KpiCard label="Spend this month" value={`$${spendMonth.toFixed(2)}`} icon={DollarSign} hint="actual provider cost" />
                <LimitCard label="Prompts" icon={MessageSquareText} used={prompts.length} max={limits?.max_prompts} />
                <LimitCard label="Brands" icon={FolderKanban} used={projects?.length ?? 0} max={limits?.max_projects} />
              </div>
              <Panel title="This month by engine">
                {byEngine.size === 0 ? (
                  <EmptyState icon={Boxes} title="No checks this month" />
                ) : (
                  <BarList
                    rows={[...byEngine.entries()]
                      .sort((a, b) => b[1].n - a[1].n)
                      .map(([engine, e]) => ({
                        label: <span className="capitalize">{engine}</span>,
                        value: e.n,
                        sub: (
                          <>
                            ${e.cost.toFixed(4)}
                            {e.failed ? <span className="text-red"> · {e.failed} failed</span> : null}
                          </>
                        ),
                      }))}
                  />
                )}
              </Panel>
              <Panel title="History" subtitle="Last 12 periods" flush>
                {usageHistory.length === 0 ? (
                  <EmptyState icon={History} title="No usage recorded" />
                ) : (
                  <TableWrap>
                    <table className={tableClass}>
                      <thead className={theadClass}>
                        <tr>
                          <Th className={thLeft}>Period</Th>
                          <Th>Checks</Th>
                        </tr>
                      </thead>
                      <tbody className={tbodyClass}>
                        {usageHistory.map((u) => (
                          <tr key={u.period_start} className={trClass}>
                            <td className="px-5 py-3 text-text-muted">
                              {u.period_start} to {u.period_end}
                            </td>
                            <td className={`${tdClass} tabular-nums`}>{u.checks_used}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableWrap>
                )}
              </Panel>
            </div>
          )}

          {tab === "checks" && (
            <div className="space-y-4">
              <Panel title="Checks" subtitle={`${checkTotal} total`} flush action={<Link href={`${ADMIN_BASE}/product/checks?org=${orgId}`} className="text-text-muted hover:text-text">Open full check explorer</Link>}>
                <CheckList rows={checkRows} promptText={promptTextById} />
              </Panel>
              <Pager base={base} params={{ tab: "checks" }} page={page} totalPages={Math.max(1, Math.ceil(checkTotal / CHECKS_PAGE))} total={checkTotal} pageSize={CHECKS_PAGE} />
            </div>
          )}

          {tab === "billing" && (
            <div className="space-y-5">
              <Panel
                title="Subscription status"
                action={
                  <StatusPill tone={subState.status === "active" ? "green" : subState.status === "none" ? "gray" : subState.status === "expired" ? "red" : "amber"}>
                    {{ none: "No managed subscription", active: "Active", due_soon: "Due soon", grace: "Past due - in grace", expired: "Expired - on free plan" }[subState.status]}
                  </StatusPill>
                }
              >
                <dl className="divide-y divide-line text-[13.5px]">
                  <Row k="Effective plan (applied limits)" v={<PlanPill plan={org.plan} />} />
                  <Row k="Paid plan" v={<span className="capitalize">{subState.paidPlan ?? "-"}</span>} />
                  <Row k="Billing" v={<span className="capitalize">{subState.cycle ?? "-"}</span>} />
                  <Row k="Covered through" v={subState.paidThrough ?? "-"} />
                  {subState.status !== "none" && (
                    <Row
                      k={subState.daysToDue !== null && subState.daysToDue >= 0 ? "Due in" : "Overdue by"}
                      v={subState.daysToDue !== null ? `${Math.abs(subState.daysToDue)} day${Math.abs(subState.daysToDue) === 1 ? "" : "s"}` : "-"}
                    />
                  )}
                  {subState.graceEndsOn && <Row k="Grace ends" v={`${subState.graceEndsOn} (${org.grace_days} days)`} />}
                  {subState.cycle === "annual" && <Row k="Annual term" v={subState.fullyPaid ? "Paid in full" : `Part paid - ${subState.monthsPaid ?? 0} of 12 months`} />}
                  {org.payment_reminders_from && <Row k="Payment reminders from" v={org.payment_reminders_from} />}
                  {org.billing_notes && <Row k="Notes" v={org.billing_notes} />}
                </dl>
                <p className="mt-4 rounded-lg bg-canvas px-3 py-2 text-[12px] text-text-muted">
                  {org.subscription_source === "dodo" || org.subscription_source === "razorpay"
                    ? `Paid online through ${org.subscription_source === "dodo" ? "Dodo Payments" : "Razorpay (legacy)"}. Each payment covers one term; coverage, reminders and the automatic return to the free plan follow from the dates.`
                    : "Nothing is charged automatically. Staff record payments here, and customers can pay online through Dodo Payments when it is enabled. Coverage, reminders and the automatic return to the free plan follow from the dates."}
                </p>
              </Panel>

              <DodoPanel orgId={org.id} payments={dodoPayments} subscriptions={dodoSubs} legacy={legacyOrders} />

              <SubscriptionPanel
                orgId={org.id}
                hasSubscription={subState.status !== "none"}
                initial={{
                  paidPlan: org.paid_plan,
                  cycle: org.billing_cycle,
                  startedOn: org.subscription_started_on,
                  monthsPaid: subState.monthsPaid,
                  paymentRemindersFrom: org.payment_reminders_from,
                  graceDays: org.grace_days ?? 7,
                  notes: org.billing_notes,
                }}
              />

              <Panel title="Payment ledger" flush>
                {payments.length === 0 ? (
                  <EmptyState icon={Receipt} title="No payments recorded" />
                ) : (
                  <TableWrap>
                    <table className={tableClass}>
                      <thead className={theadClass}>
                        <tr>
                          <Th className={thLeft}>Coverage</Th>
                          <Th>Amount</Th>
                          <Th>Recorded by</Th>
                          <Th>Date</Th>
                          <Th>Note</Th>
                        </tr>
                      </thead>
                      <tbody className={tbodyClass}>
                        {payments.map((p) => (
                          <tr key={p.id} className={trClass}>
                            <td className="px-5 py-3 text-text">
                              {p.months_covered} month{p.months_covered === 1 ? "" : "s"}
                              <span className="block text-[12px] text-text-faint">
                                {p.period_from} to {p.period_to}
                              </span>
                            </td>
                            <td className={`${tdClass} tabular-nums`}>{p.amount_usd != null ? `$${Number(p.amount_usd).toFixed(2)}` : "-"}</td>
                            <td className={tdMutedClass}>{p.recorded_by}</td>
                            <td className={`${tdMutedClass} whitespace-nowrap`}>{new Date(p.created_at).toLocaleDateString()}</td>
                            <td className={tdMutedClass}>{p.note ?? "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableWrap>
                )}
              </Panel>

              <Panel title="Reminder queue" subtitle="Email is not connected, so reminders show in-app" flush>
                {reminders.length === 0 ? (
                  <EmptyState title="No reminders generated" />
                ) : (
                  <ul className="divide-y divide-line">
                    {reminders.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[13px]">
                        <span className="text-text capitalize">
                          {r.kind.replace(/_/g, " ")} · {r.stage}
                        </span>
                        <span className="flex items-center gap-2 text-text-faint">
                          due {r.due_date}
                          <StatusPill tone={r.status === "sent" || r.status === "done" ? "green" : "amber"}>{r.status}</StatusPill>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          )}

          {tab === "credits" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard label="Balance" value={creditBalance.toLocaleString("en-US", { maximumFractionDigits: 1 })} icon={Receipt} hint={breakdown?.cycle_start ? `cycle from ${breakdown.cycle_start}${breakdown.next_reset ? `, resets ${breakdown.next_reset}` : ""}${Number(breakdown.addon_remaining) > 0 ? `, incl. ${Number(breakdown.addon_remaining).toLocaleString("en-US")} add-on` : ""}` : ledgerPeriod ? `period from ${ledgerPeriod}` : "no period yet"} />
                <KpiCard label="Allowance + top-ups" value={ledgerSum(["grant", "topup"]).toLocaleString("en-US", { maximumFractionDigits: 1 })} icon={Boxes} />
                <KpiCard label="Used" value={(-ledgerSum(["debit", "refund"])).toLocaleString("en-US", { maximumFractionDigits: 1 })} icon={Activity} />
                <KpiCard label="Held for runs" value={Math.max(0, -ledgerSum(["reserve", "release"])).toLocaleString("en-US", { maximumFractionDigits: 1 })} icon={History} />
              </div>
              {needsBillingReview && <BillingReviewPanel orgId={orgId} reason={(trialFlag?.billing_review_reason as string | null) ?? null} onHold={billingHold} />}
              {trialBlocked && <TrialBlockPanel orgId={orgId} reason={(trialRefusal?.reason as string | null) ?? null} />}
              <CreditsPanel orgId={orgId} />
              <Panel title="Credit ledger" subtitle="Newest first. The plan allowance is added when the org first runs in a period." flush>
                {ledger.length === 0 ? (
                  <div className="p-5">
                    <EmptyState title="No ledger entries yet" hint="The plan allowance appears when the org first starts a run, or when you grant credits." />
                  </div>
                ) : (
                  <TableWrap>
                    <table className={tableClass}>
                      <thead className={theadClass}>
                        <tr>
                          <th className={`${thClass} ${thLeft}`}>When</th>
                          <th className={thClass}>Kind</th>
                          <th className={`${thClass} text-right`}>Credits</th>
                          <th className={thClass}>Period</th>
                          <th className={thClass}>Note</th>
                        </tr>
                      </thead>
                      <tbody className={tbodyClass}>
                        {ledger.map((r) => (
                          <tr key={r.id} className={trClass}>
                            <td className={`${tdMutedClass} ${thLeft} whitespace-nowrap`}>{new Date(r.created_at).toLocaleString("en-GB")}</td>
                            <td className={tdClass}>
                              <StatusPill tone={r.kind === "topup" || r.kind === "grant" ? "green" : r.kind === "debit" ? "blue" : "gray"}>{r.kind}</StatusPill>
                            </td>
                            <td className={`${tdClass} text-right font-semibold tabular-nums`}>{Number(r.credits) > 0 ? "+" : ""}{Number(r.credits).toLocaleString("en-US", { maximumFractionDigits: 2 })}</td>
                            <td className={tdMutedClass}>{r.period_start}</td>
                            <td className={`${tdMutedClass} max-w-[320px] truncate`}>{r.note ?? "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </TableWrap>
                )}
              </Panel>
            </div>
          )}

          {tab === "activity" && (
            <Panel title="Admin activity on this org" flush action={<Link href={`${ADMIN_BASE}/security/audit?org=${orgId}`} className="text-text-muted hover:text-text">Open in the platform audit log</Link>}>
              <AuditList rows={auditLog} />
            </Panel>
          )}
        </div>

        <Panel title="Controls" subtitle="Plan override and suspension" className="h-fit">
          <OrgAdminActions orgId={org.id} orgName={org.name} plan={org.plan} suspended={Boolean(org.suspended_at)} />
        </Panel>
      </div>
    </div>
  );
}



function LimitCard({ label, icon: Icon, used, max }: { label: string; icon: React.ComponentType<{ className?: string }>; used: number; max?: number | null }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : null;
  const tone = pct === null ? "neutral" : pct >= 100 ? "bad" : pct >= 80 ? "warn" : "neutral";
  const barColor = pct === null ? "var(--color-text)" : pct >= 100 ? "var(--color-red)" : pct >= 80 ? "var(--color-amber)" : "var(--color-chart-positive)";
  return (
    <div className="surface-panel p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12px] font-medium text-text-muted">{label}</p>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-canvas text-text">
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className={`mt-2 text-[28px] leading-none font-bold tracking-[-0.02em] tabular-nums ${tone === "bad" ? "text-red" : tone === "warn" ? "text-amber" : "text-text"}`}>
        {used}
        {max ? <span className="text-[15px] font-medium text-text-faint"> / {max}</span> : null}
      </p>
      {pct !== null ? (
        <div className="mt-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-canvas">
            <div className="h-full rounded-full" style={{ width: `${Math.max(2, pct)}%`, background: barColor }} />
          </div>
          <p className="mt-1.5 text-[11.5px] text-text-faint">{pct}% of plan limit</p>
        </div>
      ) : (
        <p className="mt-3 text-[11.5px] text-text-faint">No plan limit</p>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
      <dt className="text-text-muted">{k}</dt>
      <dd className="text-right text-text">{v}</dd>
    </div>
  );
}

function CheckList({
  rows,
  promptText,
}: {
  rows: { id: string; prompt_id: string; engine_id: string; status: string; cost_usd: number | null; run_at: string }[];
  promptText: Map<string, string>;
}) {
  if (rows.length === 0) return <EmptyState icon={Activity} title="No checks run yet" />;
  return (
    <TableWrap>
      <table className={tableClass}>
        <thead className={theadClass}>
          <tr>
            <th className="px-5 py-2.5">Prompt</th>
            <th className={thClass}>Engine</th>
            <th className={thClass}>Status</th>
            <th className={thClass}>Cost</th>
            <th className={thClass}>Run at</th>
          </tr>
        </thead>
        <tbody className={tbodyClass}>
          {rows.map((c) => (
            <tr key={c.id} className={trClass}>
              <td className="max-w-[280px] px-5 py-3">
                <span className="block truncate text-text-muted" title={promptText.get(c.prompt_id)}>
                  {promptText.get(c.prompt_id) ?? "-"}
                </span>
              </td>
              <td className={`${tdClass} capitalize`}>{c.engine_id}</td>
              <td className={tdClass}>
                <Link href={`${ADMIN_BASE}/product/checks/${c.id}`} className="hover:underline">
                  <StatusPill tone={c.status === "error" ? "red" : c.status === "success" || c.status === "completed" ? "green" : "gray"}>{c.status}</StatusPill>
                </Link>
              </td>
              <td className={`${tdMutedClass} tabular-nums`}>{c.cost_usd ? `$${Number(c.cost_usd).toFixed(4)}` : "-"}</td>
              <td className={`${tdMutedClass} text-[12.5px] whitespace-nowrap`}>{new Date(c.run_at).toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

function AuditList({ rows }: { rows: { actor_email: string; action: string; detail: unknown; created_at: string }[] }) {
  if (rows.length === 0) return <EmptyState icon={History} title="No admin actions on this org yet" />;
  return (
    <ul className="divide-y divide-line">
      {rows.map((a, i) => (
        <li key={i} className="flex items-start gap-3 px-5 py-3 text-[12.5px] text-text-muted">
          <Avatar name={a.actor_email} size={28} />
          <div className="min-w-0">
            <p>
              <span className="font-medium text-text">{a.actor_email}</span> · <span className="capitalize">{a.action.replace(/_/g, " ")}</span>
            </p>
            <p className="text-text-faint">{new Date(a.created_at).toLocaleString()}</p>
            {a.detail ? <p className="mt-0.5 break-all text-text-faint">{JSON.stringify(a.detail)}</p> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
