import { ADMIN_BASE } from "@/server/staff/admin-path";
import Link from "next/link";
import { createServiceClient } from "@/server/supabase/service";
import { Activity, Building2, CircleAlert } from "lucide-react";
import { Avatar, BarList, Donut, EmptyState, KpiCard, PageHeader, Panel, PlanPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { ENGINE_ORDER } from "@/config/engines";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "Usage - Staff",
  robots: { index: false, follow: false },
};

const PLANS = ["trial", "starter", "pro", "advanced", "agency"];

function monthOptions(n = 12) {
  const out: string[] = [];
  const d = new Date();
  for (let i = 0; i < n; i++) {
    out.push(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  }
  return out;
}

export default async function StaffUsagePage(props: { searchParams: Promise<{ period?: string; plan?: string; org?: string }> }) {
  await requireStaffPage();
  const { period: periodParam, plan, org: orgQ } = await props.searchParams;
  const months = monthOptions();
  const period = periodParam && months.includes(periodParam) ? periodParam : months[0];
  const [y, m] = period.split("-").map(Number);
  const periodStart = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
  const nextStartIso = new Date(Date.UTC(y, m, 1)).toISOString();
  const startIso = `${periodStart}T00:00:00.000Z`;

  const supabase = createServiceClient();
  const [{ data: usage }, { data: orgs }, { data: planLimits }] = await Promise.all([
    supabase.from("usage_counters").select("org_id, checks_used").eq("period_start", periodStart),
    supabase.from("orgs").select("id, name, plan"),
    supabase.from("plan_limits").select("plan, max_prompts, max_engines_per_project, max_projects"),
  ]);

  // Per-engine totals for the period as exact counts - never a row scan over checks.
  const engineStats = await Promise.all(
    ENGINE_ORDER.map(async (e) => {
      const [{ count: total }, { count: failed }] = await Promise.all([
        supabase.from("checks").select("id", { count: "exact", head: true }).eq("engine_id", e).gte("run_at", startIso).lt("run_at", nextStartIso),
        supabase.from("checks").select("id", { count: "exact", head: true }).eq("engine_id", e).eq("status", "error").gte("run_at", startIso).lt("run_at", nextStartIso),
      ]);
      return { engine: e, total: total ?? 0, failed: failed ?? 0 };
    }),
  );

  const orgById = new Map((orgs ?? []).map((o) => [o.id, o]));
  const term = orgQ?.trim().toLowerCase();
  const rows = [...(usage ?? [])]
    .filter((u) => {
      const o = orgById.get(u.org_id);
      if (plan && o?.plan !== plan) return false;
      if (term && !o?.name.toLowerCase().includes(term)) return false;
      return true;
    })
    .sort((a, b) => b.checks_used - a.checks_used);

  const total = rows.reduce((s, u) => s + u.checks_used, 0);
  const byPlan = new Map<string, number>();
  for (const u of rows) {
    const p = orgById.get(u.org_id)?.plan ?? "unknown";
    byPlan.set(p, (byPlan.get(p) ?? 0) + u.checks_used);
  }
  const engineTotal = engineStats.reduce((s, e) => s + e.total, 0);
  const base = `${ADMIN_BASE}/product/usage`;

  const failedTotal = engineStats.reduce((s, e) => s + e.failed, 0);
  const maxUsed = Math.max(1, ...rows.map((u) => u.checks_used));
  const engineColor: Record<string, string> = { chatgpt: "var(--color-engine-chatgpt)", gemini: "var(--color-engine-gemini)", claude: "var(--color-engine-claude)", perplexity: "var(--color-engine-perplexity)", grok: "var(--color-engine-grok)" };
  const planColor: Record<string, string> = { trial: "var(--color-text-faint)", starter: "var(--color-engine-gemini)", pro: "var(--color-engine-grok)", advanced: "var(--color-chart-positive)", agency: "var(--color-amber)" };
  const topOrgs = rows.filter((u) => u.checks_used > 0).slice(0, 6);
  const inputClass = "h-9 rounded-lg border border-line bg-paper px-2.5 text-[13px] text-text";

  return (
    <div className="space-y-6">
      <PageHeader title="Usage" description="Checks per period, from usage_counters, the same table the customer billing page reads." />

      <form className="flex flex-wrap items-center gap-2.5" action={base}>
        <select name="period" defaultValue={period} className={inputClass}>
          {months.map((mo) => (
            <option key={mo} value={mo}>
              {mo}
            </option>
          ))}
        </select>
        <select name="plan" defaultValue={plan ?? ""} className={`${inputClass} capitalize`}>
          <option value="">All plans</option>
          {PLANS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <input name="org" defaultValue={orgQ} placeholder="Organisation name..." className={`${inputClass} min-w-[180px] px-3 placeholder:text-text-faint`} />
        <button type="submit" className="h-9 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90">
          Apply
        </button>
        {(plan || orgQ || periodParam) && (
          <Link href={base} className="text-[13px] text-text-muted hover:text-text">
            Clear
          </Link>
        )}
      </form>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label={`Checks (${period})`} value={total} icon={Activity} />
        <KpiCard label="Orgs with usage" value={rows.filter((u) => u.checks_used > 0).length} icon={Building2} />
        <KpiCard label={`Failed checks (${period})`} value={failedTotal} icon={CircleAlert} tone={failedTotal ? "bad" : "neutral"} hint={engineTotal ? `${Math.round((failedTotal / engineTotal) * 100)}% of ${engineTotal}` : undefined} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title="By engine" subtitle="All orgs">
          <BarList
            rows={engineStats.map((e) => ({
              label: <span className="capitalize">{e.engine}</span>,
              value: e.total,
              sub: e.failed ? <span className="text-red">{e.failed} failed</span> : engineTotal ? `${Math.round((e.total / engineTotal) * 100)}%` : undefined,
              color: engineColor[e.engine],
            }))}
          />
        </Panel>
        <Panel title="By plan">
          {byPlan.size === 0 ? (
            <EmptyState title="No usage in this period" icon={Activity} />
          ) : (
            <Donut
              segments={[...byPlan.entries()].map(([p, n]) => ({ label: p.charAt(0).toUpperCase() + p.slice(1), value: n, color: planColor[p] ?? "var(--color-text-muted)" }))}
              center={<span className="text-[18px] font-bold text-text tabular-nums">{total}</span>}
            />
          )}
        </Panel>
        <Panel title="Top organisations">
          {topOrgs.length === 0 ? (
            <EmptyState title="No usage recorded" icon={Building2} />
          ) : (
            <BarList rows={topOrgs.map((u) => ({ label: orgById.get(u.org_id)?.name ?? u.org_id, value: u.checks_used }))} />
          )}
        </Panel>
      </div>

      <Panel title="Usage by organisation" subtitle="Bar shows share of the busiest organisation in this view" flush>
        <TableWrap>
          <table className={`${tableClass} min-w-[600px]`}>
            <thead className={theadClass}>
              <tr>
                <th className={thClass}>Organisation</th>
                <th className={thClass}>Plan</th>
                <th className={thClass}>Checks</th>
                <th className={`${thClass} w-[34%]`}>Relative usage</th>
              </tr>
            </thead>
            <tbody className={tbodyClass}>
              {rows.map((u) => {
                const o = orgById.get(u.org_id);
                return (
                  <tr key={u.org_id} className={trClass}>
                    <td className={tdClass}>
                      <div className="flex items-center gap-3">
                        <Avatar name={o?.name ?? u.org_id} size={28} />
                        <Link href={`${ADMIN_BASE}/organizations/${u.org_id}?tab=usage`} className="font-medium text-text hover:underline">
                          {o?.name ?? u.org_id}
                        </Link>
                      </div>
                    </td>
                    <td className={tdMutedClass}>{o?.plan ? <PlanPill plan={o.plan} /> : "-"}</td>
                    <td className={`${tdClass} font-semibold tabular-nums`}>{u.checks_used}</td>
                    <td className={tdClass}>
                      <div className="h-1.5 overflow-hidden rounded-full bg-canvas">
                        <div className="h-full rounded-full bg-text" style={{ width: `${u.checks_used === 0 ? 0 : Math.max(2, (u.checks_used / maxUsed) * 100)}%` }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && <EmptyState title="No usage recorded for these filters" hint="Pick another period or clear the filters." icon={Activity} />}
        </TableWrap>
      </Panel>

      <Panel title="Plan caps" subtitle="Prompts / engines per brand / brands">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(planLimits ?? []).map((p) => (
            <li key={p.plan} className="rounded-xl border border-line bg-canvas/50 p-3.5">
              <PlanPill plan={p.plan} />
              <p className="mt-2 text-[15px] font-semibold text-text tabular-nums">
                {p.max_prompts} / {p.max_engines_per_project} / {p.max_projects}
              </p>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
