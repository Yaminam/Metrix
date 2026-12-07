import { ADMIN_BASE } from "@/server/staff/admin-path";
import Link from "next/link";
import { createServiceClient } from "@/server/supabase/service";
import { Building2, CreditCard, DollarSign, Activity, UserPlus, FolderKanban, MessageSquare, TriangleAlert, ShieldCheck } from "lucide-react";
import { AreaChart, Avatar, BarList, ChartLegend, Delta, Donut, EmptyState, KpiCard, PageHeader, Panel, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { ENGINE_ORDER } from "@/config/engines";
import { ReanalyseButton } from "./reanalyse-button";
import { computeSubscriptionState, reconcileAllSubscriptions, SUBSCRIPTION_COLUMNS, type OrgSubscriptionRow } from "@/server/billing/subscription";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "Staff Overview - Metrix",
  robots: { index: false, follow: false },
};

export default async function StaffOverviewPage() {
  await requireStaffPage();
  const supabase = createServiceClient();
  // Apply any lapsed subscriptions first so the numbers below are current.
  await reconcileAllSubscriptions();
  const now = new Date();
  const monthStartIso = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const today = now.toISOString().slice(0, 10);
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [
    { data: orgs },
    { count: totalProjects },
    { count: newProjects },
    { count: totalPrompts },
    { count: activePrompts },
    { count: checksToday },
    { count: failedChecksWeek },
    { data: usageThisPeriod },
    { data: recentChecksRaw },
    { data: auditLog },
    { data: planLimits },
  ] = await Promise.all([
    supabase.from("orgs").select("id, name, plan, suspended_at, created_at"),
    supabase.from("projects").select("id", { count: "exact", head: true }),
    supabase.from("projects").select("id", { count: "exact", head: true }).gte("created_at", sevenDaysAgo),
    supabase.from("prompts").select("id", { count: "exact", head: true }),
    supabase.from("prompts").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("checks").select("id", { count: "exact", head: true }).gte("run_at", today),
    supabase.from("checks").select("id", { count: "exact", head: true }).eq("status", "error").gte("run_at", sevenDaysAgo),
    supabase.from("usage_counters").select("org_id, checks_used").lte("period_start", today).gte("period_end", today),
    supabase.from("checks").select("engine_id, status, cost_usd, run_at, prompt_id").order("run_at", { ascending: false }).limit(10),
    supabase.from("admin_audit_log").select("actor_email, action, org_id, created_at").order("created_at", { ascending: false }).limit(10),
    supabase.from("plan_limits").select("plan, max_projects, monthly_price_usd"),
  ]);

  const [{ data: dailyRaw }, { data: userPage }] = await Promise.all([
    supabase.rpc("staff_daily_counts", { p_days: 30 }),
    supabase.auth.admin.listUsers({ perPage: 200 }),
  ]);
  type Day = { day: string; signups: number; orgs: number; checks: number };
  const daily = ((dailyRaw ?? []) as Day[]).map((d) => ({ day: d.day, signups: Number(d.signups), orgs: Number(d.orgs), checks: Number(d.checks) }));
  const sum = (rows: Day[], k: "signups" | "orgs" | "checks") => rows.reduce((a, r) => a + r[k], 0);
  const last7 = daily.slice(-7);
  const prev7 = daily.slice(-14, -7);
  const pct = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null);
  const recentSignups = [...(userPage?.users ?? [])].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 7);

  const orgById = new Map((orgs ?? []).map((o) => [o.id, o]));
  const totalOrgs = orgs?.length ?? 0;
  const trialOrgs = (orgs ?? []).filter((o) => o.plan === "trial").length;
  const suspendedOrgs = (orgs ?? []).filter((o) => o.suspended_at);
  const byPlan = new Map<string, number>();
  for (const o of orgs ?? []) byPlan.set(o.plan, (byPlan.get(o.plan) ?? 0) + 1);

  const checksThisMonthTotal = (usageThisPeriod ?? []).reduce((s, u) => s + (u.checks_used ?? 0), 0);
  const mostActiveOrgs = [...(usageThisPeriod ?? [])]
    .sort((a, b) => b.checks_used - a.checks_used)
    .slice(0, 5)
    .filter((u) => u.checks_used > 0);

  // Exact per-engine counts for the month (count queries, never a row scan).
  const engineMonth = await Promise.all(
    ENGINE_ORDER.map(async (e) => {
      const [{ count: n }, { count: failed }] = await Promise.all([
        supabase.from("checks").select("id", { count: "exact", head: true }).eq("engine_id", e).gte("run_at", monthStartIso),
        supabase.from("checks").select("id", { count: "exact", head: true }).eq("engine_id", e).eq("status", "error").gte("run_at", monthStartIso),
      ]);
      return { engine: e, n: n ?? 0, failed: failed ?? 0 };
    }),
  );

  // "Unusual usage": at least 50 checks this period AND 5x the platform median.
  const usageValues = (usageThisPeriod ?? []).map((u) => u.checks_used).sort((a, b) => a - b);
  const median = usageValues.length ? usageValues[Math.floor(usageValues.length / 2)] : 0;
  const unusualOrgs = (usageThisPeriod ?? []).filter((u) => u.checks_used >= 50 && u.checks_used >= 5 * Math.max(1, median));

  const { data: unanalysedRaw } = await supabase.rpc("staff_unanalysed_checks", { p_days: 30 });
  const unanalysed = Number(unanalysedRaw ?? 0);

  const { data: subOrgs } = await supabase.from("orgs").select(SUBSCRIPTION_COLUMNS).in("subscription_source", ["manual", "razorpay", "dodo"]).not("paid_through", "is", null);
  const billingAttention = (subOrgs ?? [])
    .map((o) => ({ id: o.id as string, state: computeSubscriptionState(o as unknown as OrgSubscriptionRow) }))
    .filter((x) => ["due_soon", "grace", "expired"].includes(x.state.status));

  // Resolve the 10 recent checks' org, bounded lookups only.
  const promptIds = [...new Set((recentChecksRaw ?? []).map((c) => c.prompt_id))];
  const { data: promptRows } = promptIds.length
    ? await supabase.from("prompts").select("id, project_id").in("id", promptIds)
    : { data: [] as { id: string; project_id: string }[] };
  const projectIdsForRecent = [...new Set((promptRows ?? []).map((p) => p.project_id))];
  const { data: projectRows } = projectIdsForRecent.length
    ? await supabase.from("projects").select("id, org_id, brand_name").in("id", projectIdsForRecent)
    : { data: [] as { id: string; org_id: string; brand_name: string }[] };
  const projectByPromptId = new Map<string, { org_id: string; brand_name: string }>();
  for (const pr of promptRows ?? []) {
    const proj = (projectRows ?? []).find((p) => p.id === pr.project_id);
    if (proj) projectByPromptId.set(pr.id, proj);
  }

  // Orgs at their plan's project cap - a lightweight "approaching limits"
  // signal computed from data already on hand, not a second heavy query.
  const projectCountByOrg = new Map<string, number>();
  {
    const { data: allProjects } = await supabase.from("projects").select("org_id");
    for (const p of allProjects ?? []) projectCountByOrg.set(p.org_id, (projectCountByOrg.get(p.org_id) ?? 0) + 1);
  }
  const maxProjectsByPlan = new Map((planLimits ?? []).map((p) => [p.plan, p.max_projects]));
  const atCapOrgs = (orgs ?? []).filter((o) => {
    const cap = maxProjectsByPlan.get(o.plan);
    const count = projectCountByOrg.get(o.id) ?? 0;
    return cap !== undefined && count >= cap;
  });

  // Money: estimated monthly recurring revenue from each paying org's plan price.
  const priceByPlan = new Map((planLimits ?? []).map((p) => [p.plan, Number(p.monthly_price_usd ?? 0)]));
  const payingOrgs = (orgs ?? []).filter((o) => o.plan !== "trial");
  const mrr = payingOrgs.reduce((a, o) => a + (priceByPlan.get(o.plan) ?? 0), 0);
  const planColor: Record<string, string> = { trial: "var(--color-text-faint)", starter: "var(--color-engine-gemini)", pro: "var(--color-engine-grok)", advanced: "var(--color-chart-positive)", agency: "var(--color-amber)" };
  // At-cap orgs are a sales signal (they could upgrade), not a problem, so they are listed but not counted as needing attention.
  const attentionCount = suspendedOrgs.length + unusualOrgs.length + billingAttention.length + (unanalysed > 0 ? 1 : 0);
  const engineColor: Record<string, string> = { chatgpt: "var(--color-engine-chatgpt)", gemini: "var(--color-engine-gemini)", claude: "var(--color-engine-claude)", perplexity: "var(--color-engine-perplexity)", grok: "var(--color-engine-grok)" };
  const link = "font-medium text-text hover:underline";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Live picture of customers, usage and revenue across Metrix."
        meta={
          <>
            <StatusPill tone={attentionCount === 0 ? "green" : "amber"}>{attentionCount === 0 ? "All clear" : `${attentionCount} need attention`}</StatusPill>
            <span className="text-[12px] text-text-faint">Updated {now.toISOString().slice(0, 16).replace("T", " ")} UTC</span>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Organisations" value={totalOrgs} icon={Building2} spark={daily.map((d) => d.orgs)} hint={`${trialOrgs} on trial`} delta={<Delta value={pct(sum(last7, "orgs"), sum(prev7, "orgs"))} />} />
        <KpiCard label="Paying customers" value={payingOrgs.length} icon={CreditCard} tone="good" hint={`of ${totalOrgs} orgs`} sparkColor="var(--color-chart-positive)" />
        <KpiCard label="Est. monthly revenue" value={`$${mrr.toLocaleString()}`} icon={DollarSign} tone="good" hint="from plan prices" />
        <KpiCard label="Checks this month" value={checksThisMonthTotal.toLocaleString()} icon={Activity} spark={daily.map((d) => d.checks)} sparkColor="var(--color-engine-gemini)" hint={`${checksToday ?? 0} today`} delta={<Delta value={pct(sum(last7, "checks"), sum(prev7, "checks"))} />} />
        <KpiCard label="Signups (7d)" value={sum(last7, "signups")} icon={UserPlus} spark={daily.map((d) => d.signups)} sparkColor="var(--color-engine-grok)" delta={<Delta value={pct(sum(last7, "signups"), sum(prev7, "signups"))} />} hint="vs prior 7d" />
        <KpiCard label="Brands" value={totalProjects ?? 0} icon={FolderKanban} hint={`${newProjects ?? 0} new this week`} />
        <KpiCard label="Active prompts" value={(activePrompts ?? 0).toLocaleString()} icon={MessageSquare} hint={`of ${(totalPrompts ?? 0).toLocaleString()} total`} />
        <KpiCard label="Failed checks (7d)" value={failedChecksWeek ?? 0} icon={TriangleAlert} tone={(failedChecksWeek ?? 0) > 0 ? "bad" : "neutral"} hint={(failedChecksWeek ?? 0) > 0 ? "review in Checks" : "none"} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Checks per day" subtitle="Last 30 days, all customers" className="xl:col-span-2" action={<ChartLegend items={[{ label: "Checks", color: "var(--color-engine-gemini)" }]} />}>
          {daily.length > 1 ? (
            <AreaChart data={daily.map((d) => ({ label: d.day, value: d.checks }))} color="var(--color-engine-gemini)" ariaLabel="Checks per day over the last 30 days" />
          ) : (
            <EmptyState title="No activity yet" hint="Charts fill in as customers run checks." icon={Activity} />
          )}
        </Panel>
        <Panel title="Customers by plan" subtitle={`${totalOrgs} organisations`}>
          <Donut
            segments={[...byPlan.entries()].map(([plan, value]) => ({ label: plan.charAt(0).toUpperCase() + plan.slice(1), value, color: planColor[plan] ?? "var(--color-text-muted)" }))}
            center={<div><p className="text-[22px] leading-none font-bold text-text tabular-nums">{totalOrgs}</p><p className="mt-0.5 text-[10.5px] text-text-faint">orgs</p></div>}
          />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Needs attention" subtitle={attentionCount === 0 ? "Nothing pending" : `${attentionCount} item${attentionCount === 1 ? "" : "s"}`} className="xl:col-span-1">
          <ul className="space-y-3 text-[13px]">
            {unanalysed > 0 && (
              <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-red-wash px-3 py-2">
                <span className="text-text"><span className="font-semibold text-red">{unanalysed}</span> answers never analysed</span>
                <ReanalyseButton />
              </li>
            )}
            {suspendedOrgs.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3">
                <Link href={`${ADMIN_BASE}/organizations/${o.id}`} className={link}>{o.name}</Link>
                <StatusPill tone="amber">Suspended</StatusPill>
              </li>
            ))}
            {billingAttention.map((b) => (
              <li key={`b-${b.id}`} className="flex items-center justify-between gap-3">
                <Link href={`${ADMIN_BASE}/organizations/${b.id}?tab=billing`} className={link}>{orgById.get(b.id)?.name ?? b.id}</Link>
                <StatusPill tone={b.state.status === "expired" ? "red" : "amber"}>
                  {{ due_soon: "Payment due soon", grace: "In grace period", expired: "Lapsed", active: "", none: "" }[b.state.status]}
                </StatusPill>
              </li>
            ))}
            {unusualOrgs.map((u) => (
              <li key={`u-${u.org_id}`} className="flex items-center justify-between gap-3">
                <Link href={`${ADMIN_BASE}/organizations/${u.org_id}?tab=usage`} className={link}>{orgById.get(u.org_id)?.name ?? u.org_id}</Link>
                <StatusPill tone="amber">{u.checks_used} checks</StatusPill>
              </li>
            ))}
            {attentionCount === 0 && <EmptyState title="All clear" hint="No suspended, overdue or unusual accounts." icon={ShieldCheck} />}
            {atCapOrgs.length > 0 && (
              <li className="border-t border-line pt-3">
                <p className="mb-2 text-[11px] font-semibold tracking-[0.1em] text-text-faint uppercase">Ready to upgrade</p>
                <ul className="space-y-2.5">
                  {atCapOrgs.map((o) => (
                    <li key={`c-${o.id}`} className="flex items-center justify-between gap-3">
                      <Link href={`${ADMIN_BASE}/organizations/${o.id}`} className={link}>{o.name}</Link>
                      <StatusPill tone="blue">Using all brands on {o.plan}</StatusPill>
                    </li>
                  ))}
                </ul>
              </li>
            )}
          </ul>
        </Panel>

        <Panel title="Engine health" subtitle="This month" flush className="xl:col-span-2">
          <TableWrap>
            <table className={tableClass}>
              <thead className={theadClass}>
                <tr><th className={thClass}>Engine</th><th className={`${thClass} text-right`}>Checks</th><th className={`${thClass} text-right`}>Failed</th><th className={thClass}>Success rate</th></tr>
              </thead>
              <tbody className={tbodyClass}>
                {engineMonth.map((e) => {
                  const rate = e.n ? Math.round(((e.n - e.failed) / e.n) * 100) : null;
                  return (
                    <tr key={e.engine} className={trClass}>
                      <td className={tdClass}><span className="inline-flex items-center gap-2 capitalize"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: engineColor[e.engine] ?? "var(--color-text-muted)" }} />{e.engine}</span></td>
                      <td className={`${tdClass} text-right tabular-nums`}>{e.n.toLocaleString()}</td>
                      <td className={`${e.failed ? "text-red" : "text-text-muted"} px-4 py-3 text-right tabular-nums`}>{e.failed}</td>
                      <td className={tdMutedClass}>
                        {rate === null ? <span className="text-text-faint">No runs</span> : (
                          <span className="flex items-center gap-2.5">
                            <span className="h-1.5 w-28 overflow-hidden rounded-full bg-canvas"><span className="block h-full rounded-full" style={{ width: `${rate}%`, background: rate >= 95 ? "var(--color-chart-positive)" : rate >= 80 ? "var(--color-amber)" : "var(--color-red)" }} /></span>
                            <span className="text-[12.5px] font-medium text-text tabular-nums">{rate}%</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Recent signups" action={<Link href={`${ADMIN_BASE}/users`} className="font-medium text-text-muted hover:text-text">View all</Link>} flush className="xl:col-span-2">
          {recentSignups.length === 0 ? (
            <EmptyState title="No signups yet" icon={UserPlus} />
          ) : (
            <TableWrap>
              <table className={tableClass}>
                <thead className={theadClass}><tr><th className={thClass}>User</th><th className={thClass}>Joined</th><th className={thClass}>Status</th></tr></thead>
                <tbody className={tbodyClass}>
                  {recentSignups.map((u) => (
                    <tr key={u.id} className={trClass}>
                      <td className={tdClass}><Link href={`${ADMIN_BASE}/users/${u.id}`} className="flex items-center gap-2.5 hover:underline"><Avatar name={u.email ?? "?"} /><span className="truncate">{u.email}</span></Link></td>
                      <td className={`${tdMutedClass} tabular-nums`}>{new Date(u.created_at).toISOString().slice(0, 10)}</td>
                      <td className={tdClass}>{u.email_confirmed_at ? <StatusPill tone="green">Confirmed</StatusPill> : <StatusPill tone="gray">Unconfirmed</StatusPill>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Panel>
        <Panel title="Most active this period" subtitle="By checks run">
          {mostActiveOrgs.length === 0 ? (
            <EmptyState title="No usage yet" hint="Shows once customers run checks." icon={Activity} />
          ) : (
            <BarList
              color="var(--color-engine-gemini)"
              rows={mostActiveOrgs.map((u) => ({ label: <Link href={`${ADMIN_BASE}/organizations/${u.org_id}`} className="hover:underline">{orgById.get(u.org_id)?.name ?? u.org_id}</Link>, value: u.checks_used }))}
            />
          )}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Recent checks" subtitle="Platform-wide" flush className="xl:col-span-2">
          {(recentChecksRaw ?? []).length === 0 ? (
            <EmptyState title="No checks run yet" icon={Activity} />
          ) : (
            <TableWrap>
              <table className={tableClass}>
                <thead className={theadClass}><tr><th className={thClass}>Brand</th><th className={thClass}>Engine</th><th className={thClass}>Status</th><th className={thClass}>When</th></tr></thead>
                <tbody className={tbodyClass}>
                  {(recentChecksRaw ?? []).map((c, i) => {
                    const proj = projectByPromptId.get(c.prompt_id);
                    return (
                      <tr key={i} className={trClass}>
                        <td className={tdClass}>{proj ? <Link href={`${ADMIN_BASE}/organizations/${proj.org_id}`} className={link}>{proj.brand_name}</Link> : "-"}</td>
                        <td className={`${tdMutedClass} capitalize`}>{c.engine_id}</td>
                        <td className={tdClass}><StatusPill tone={c.status === "error" ? "red" : "green"}>{c.status === "error" ? "Failed" : "Success"}</StatusPill></td>
                        <td className={`${tdMutedClass} tabular-nums`}>{new Date(c.run_at).toISOString().slice(0, 16).replace("T", " ")}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Panel>

        <Panel title="Admin activity" action={<Link href={`${ADMIN_BASE}/security/audit`} className="font-medium text-text-muted hover:text-text">Audit log</Link>}>
          {(auditLog ?? []).length === 0 ? (
            <EmptyState title="No admin activity yet" icon={ShieldCheck} />
          ) : (
            <ol className="relative space-y-4 border-l border-line pl-4">
              {(auditLog ?? []).slice(0, 7).map((a, i) => (
                <li key={i} className="relative text-[12.5px]">
                  <span className="absolute top-1.5 -left-[21px] h-2 w-2 rounded-full bg-text-faint ring-4 ring-paper" />
                  <p className="text-text"><span className="font-medium">{a.actor_email.split("@")[0]}</span> {a.action.replace(/_/g, " ")}{a.org_id && orgById.get(a.org_id) ? <span className="text-text-muted"> · {orgById.get(a.org_id)?.name}</span> : null}</p>
                  <p className="mt-0.5 text-[11.5px] text-text-faint tabular-nums">{new Date(a.created_at).toISOString().slice(0, 16).replace("T", " ")}</p>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </div>
  );
}
