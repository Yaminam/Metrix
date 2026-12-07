import { ADMIN_BASE } from "@/server/staff/admin-path";
import Link from "next/link";
import { createServiceClient } from "@/server/supabase/service";
import { CircleDollarSign, Gauge, PauseCircle, Scale } from "lucide-react";
import { AreaChart, BarList, EmptyState, KpiCard, PageHeader, Panel, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { CREDIT_USD } from "@/lib/billing/credits";
import { costPerCredit, spendAlert, spendPercent } from "@/lib/billing/commercials";
import { SpendForm } from "./spend-form";
import { requireStaffPage } from "@/server/staff/staff";
import { readProviderHealth } from "@/server/spend/provider-budget";
import { attentionItems, ProviderHealthGrid } from "@/features/staff/components/provider-health";

export const metadata = {
  title: "Spend - Staff",
  robots: { index: false, follow: false },
};

type EngineRow = { engine_id: string; answers: number; cost_usd: number };
type OrgRow = { org_id: string; org_name: string; plan: string; answers: number; cost_usd: number; credits: number };
type DayRow = { day: string; answers: number; cost_usd: number };

const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const ALERT = {
  ok: { tone: "green", label: "Under 50% of cap", bar: "bg-chart-positive" },
  warn50: { tone: "amber", label: "Over 50% of cap", bar: "bg-amber" },
  warn80: { tone: "amber", label: "Over 80% of cap", bar: "bg-amber" },
  capped: { tone: "red", label: "Cap reached", bar: "bg-red" },
} as const;

export default async function StaffSpendPage() {
  await requireStaffPage();
  const supabase = createServiceClient();
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();

  const [{ data: engines }, { data: orgs }, { data: daily }, { data: calib }, { data: setting }] = await Promise.all([
    supabase.rpc("provider_spend", { p_from: monthStart }),
    supabase.rpc("admin_spend_by_org", { p_from: monthStart, p_limit: 10 }),
    supabase.rpc("admin_spend_daily", { p_from: monthStart }),
    supabase.rpc("admin_cost_calibration", { p_from: monthStart }),
    supabase.from("app_settings").select("value, updated_by, updated_at").eq("key", "spend").maybeSingle(),
  ]);

  const engineRows = ((engines ?? []) as EngineRow[]).map((r) => ({ ...r, answers: Number(r.answers), cost_usd: Number(r.cost_usd) })).sort((a, b) => b.cost_usd - a.cost_usd);
  const orgRows = ((orgs ?? []) as OrgRow[]).map((r) => ({ ...r, answers: Number(r.answers), cost_usd: Number(r.cost_usd), credits: Number(r.credits) }));
  const dayMap = new Map(((daily ?? []) as DayRow[]).map((d) => [d.day, Number(d.cost_usd)]));
  const dayCount = now.getUTCDate();
  const chart = Array.from({ length: dayCount }, (_, i) => {
    const key = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), i + 1)).toISOString().slice(0, 10);
    return { label: key, value: Math.round((dayMap.get(key) ?? 0) * 100) / 100 };
  });

  const health = await readProviderHealth(supabase, now);

  // Credits granted without being paid for (an extra allowance, or a grant outside every paid cycle).
  const { data: auditData, error: auditError } = await supabase.rpc("credits_audit");
  const auditRows = (auditData ?? []) as { org_id: string; problem: string; detail: string; period_start: string; expected: number; actual: number }[];
  const { data: reviewOrgs } = await supabase.from("orgs").select("id, name, billing_review_reason").eq("billing_review", true).limit(20);
  const attention = attentionItems(health);

  const cfg = (setting?.value ?? {}) as { monthly_cap_usd?: number; paused?: boolean };
  const cap = Number(cfg.monthly_cap_usd ?? 150);
  const paused = Boolean(cfg.paused);
  const total = engineRows.reduce((s, r) => s + r.cost_usd, 0);
  const pct = spendPercent(total, cap);
  const alert = spendAlert(total, cap);
  const a = ALERT[alert];

  const calRow = ((calib ?? []) as { answers: number; cost_usd: number; credits: number }[])[0];
  const perCredit = calRow ? costPerCredit(Number(calRow.cost_usd), Number(calRow.credits)) : null;
  const drift = perCredit === null ? null : ((perCredit - CREDIT_USD) / CREDIT_USD) * 100;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Spend"
        description="Provider cost this calendar month (UTC), against the monthly cap. Nothing runs on a timer: every dollar here came from a customer clicking Run."
        meta={paused ? <StatusPill tone="red">Runs paused</StatusPill> : <StatusPill tone="green">Runs allowed</StatusPill>}
      />

      {alert !== "ok" && (
        <p className={`rounded-xl px-4 py-2.5 text-[13px] font-medium ${alert === "capped" ? "bg-red-wash text-red" : "bg-amber-wash text-amber"}`}>
          {alert === "capped"
            ? `The monthly cap of ${usd(cap)} has been reached. New runs are blocked until the cap is raised or the month rolls over.`
            : `Spend is at ${Math.round(pct)}% of the ${usd(cap)} cap.`}
        </p>
      )}

      {attention.length > 0 && (
        <p className={`rounded-xl px-4 py-2.5 text-[13px] font-medium ${attention.some((a) => a.pill === "exhausted" || a.pill === "test_failed") ? "bg-red-wash text-red" : "bg-amber-wash text-amber"}`}>
          Provider attention: {attention.map((a) => `${a.label} (${a.pill === "exhausted" ? "budget used up" : a.pill === "low" ? "budget low" : "last test failed"})`).join(", ")}.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Spend this month" value={usd(total)} icon={CircleDollarSign} tone={alert === "capped" ? "bad" : alert === "ok" ? "neutral" : "warn"} hint={`${engineRows.reduce((s, r) => s + r.answers, 0).toLocaleString("en-US")} answers`} />
        <KpiCard label="Monthly cap" value={usd(cap)} icon={Gauge} hint={`${Math.round(pct)}% used`} />
        <KpiCard label="Runs" value={paused ? "Paused" : "Allowed"} icon={PauseCircle} tone={paused ? "bad" : "good"} hint="switch below" />
        <KpiCard
          label="Cost per credit"
          value={perCredit === null ? "No data" : `$${perCredit.toFixed(4)}`}
          icon={Scale}
          tone={drift === null ? "neutral" : drift > 20 ? "bad" : drift > 5 ? "warn" : "good"}
          hint={perCredit === null ? "needs answers that charged credits" : `assumed $${CREDIT_USD.toFixed(2)} (${drift! >= 0 ? "+" : ""}${drift!.toFixed(1)}%)`}
        />
      </div>

      <p className="text-[12.5px] text-text-muted">
        Compare real cost per answer with the estimates on the{" "}
        <Link href={`${ADMIN_BASE}/spend/calibration`} className="underline underline-offset-4 hover:text-text">
          calibration report
        </Link>
        .
      </p>

      <Panel title="Cap usage" subtitle={a.label}>
        <div className="h-2.5 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(pct))} aria-label="Percent of monthly cap used">
          <div className={`h-full rounded-full ${a.bar}`} style={{ width: `${Math.min(100, pct)}%` }} />
        </div>
        <div className="mt-2 flex justify-between text-[11.5px] text-text-faint tabular-nums">
          <span>0</span>
          <span>50%</span>
          <span>80%</span>
          <span>100% ({usd(cap)})</span>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2" title="Daily spend" subtitle="Provider cost per day, this month">
          {chart.some((d) => d.value > 0) ? <AreaChart data={chart} unit=" USD" ariaLabel="Daily provider spend this month" /> : <EmptyState title="No spend yet this month" hint="Costs appear once customers run checks." />}
        </Panel>
        <Panel title="By engine" subtitle="Month to date">
          {engineRows.length ? (
            <BarList rows={engineRows.map((r) => ({ label: r.engine_id, value: Math.round(r.cost_usd * 100) / 100, sub: `${r.answers} answers` }))} unit=" USD" />
          ) : (
            <EmptyState title="No spend yet" />
          )}
        </Panel>
      </div>

      <Panel title="Top 10 organisations by cost" subtitle="This month, successful answers only" flush>
        {orgRows.length ? (
          <TableWrap>
            <table className={tableClass}>
              <thead className={theadClass}>
                <tr>
                  <th className={thClass}>Organisation</th>
                  <th className={thClass}>Plan</th>
                  <th className={`${thClass} text-right`}>Answers</th>
                  <th className={`${thClass} text-right`}>Credits charged</th>
                  <th className={`${thClass} text-right`}>Cost</th>
                  <th className={`${thClass} text-right`}>Share</th>
                </tr>
              </thead>
              <tbody className={tbodyClass}>
                {orgRows.map((o) => (
                  <tr key={o.org_id} className={trClass}>
                    <td className={tdClass}>
                      <Link href={`${ADMIN_BASE}/organizations/${o.org_id}?tab=credits`} className="font-medium hover:underline">
                        {o.org_name}
                      </Link>
                    </td>
                    <td className={`${tdMutedClass} capitalize`}>{o.plan}</td>
                    <td className={`${tdMutedClass} text-right tabular-nums`}>{o.answers.toLocaleString("en-US")}</td>
                    <td className={`${tdMutedClass} text-right tabular-nums`}>{o.credits.toLocaleString("en-US", { maximumFractionDigits: 1 })}</td>
                    <td className={`${tdClass} text-right font-semibold tabular-nums`}>{usd(o.cost_usd)}</td>
                    <td className={`${tdMutedClass} text-right tabular-nums`}>{total > 0 ? `${Math.round((o.cost_usd / total) * 100)}%` : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : (
          <div className="p-5">
            <EmptyState title="No organisation spend yet" />
          </div>
        )}
      </Panel>

      <div>
        <h2 className="text-[15px] font-semibold text-text">Provider budgets and health</h2>
        <p className="mt-1 text-[12.5px] text-text-muted">
          Providers do not report a balance, so record each top-up here. Remaining is the amount minus what answers have cost since then. With the stop switch on, calls to that provider are refused once it is used up, and runs skip that engine without charging credits.
        </p>
      </div>
      <ProviderHealthGrid rows={health} editable />

      <Panel title="Credit ledger audit" subtitle="Checks that every allowance was paid for: no more grants than a term covers, one grant per cycle, no add-on spent below zero." flush={auditRows.length > 0}>
        {auditError ? (
          <div className="p-5"><EmptyState title="Audit unavailable" hint="The credit audit function is not installed on this database yet." /></div>
        ) : auditRows.length === 0 ? (
          <div className="p-5"><p className="text-[13px] text-text-muted">No drift found.</p></div>
        ) : (
          <TableWrap>
            <table className={tableClass}>
              <thead className={theadClass}>
                <tr>
                  <th className={thClass}>Problem</th>
                  <th className={thClass}>Organisation</th>
                  <th className={thClass}>Detail</th>
                  <th className={`${thClass} text-right`}>Expected</th>
                  <th className={`${thClass} text-right`}>Actual</th>
                </tr>
              </thead>
              <tbody className={tbodyClass}>
                {auditRows.map((r, i) => (
                  <tr key={`${r.org_id}-${r.problem}-${i}`} className={trClass}>
                    <td className={tdClass}><StatusPill tone="red">{r.problem.replace(/_/g, " ")}</StatusPill></td>
                    <td className={tdMutedClass}><Link className="underline underline-offset-2" href={`${ADMIN_BASE}/organizations/${r.org_id}`}>{r.org_id.slice(0, 8)}</Link></td>
                    <td className={tdMutedClass}>{r.detail}</td>
                    <td className={`${tdMutedClass} text-right tabular-nums`}>{Number(r.expected).toLocaleString("en-US")}</td>
                    <td className={`${tdClass} text-right tabular-nums`}>{Number(r.actual).toLocaleString("en-US")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Panel>

      {(reviewOrgs ?? []).length > 0 && (
        <Panel title="Workspaces needing billing review" subtitle="A refund or dispute touched these. Open each one to decide the plan and clear the flag.">
          <ul className="space-y-1.5 text-[13px]">
            {(reviewOrgs ?? []).map((o) => (
              <li key={o.id}>
                <Link className="font-medium text-text underline underline-offset-2" href={`${ADMIN_BASE}/organizations/${o.id}`}>{o.name}</Link>
                <span className="text-text-muted"> {o.billing_review_reason ? `- ${o.billing_review_reason}` : ""}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Cap and pause" subtitle={setting?.updated_by ? `Last changed by ${setting.updated_by} on ${new Date(setting.updated_at).toLocaleString("en-GB")}` : "Not changed yet"}>
        <SpendForm capUsd={cap} paused={paused} />
      </Panel>
    </div>
  );
}
