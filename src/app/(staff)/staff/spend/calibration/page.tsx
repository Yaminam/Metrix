import Link from "next/link";
import { ADMIN_BASE } from "@/server/staff/admin-path";
import { Gauge, Scale, TriangleAlert } from "lucide-react";
import { createServiceClient } from "@/server/supabase/service";
import { requireStaffPage } from "@/server/staff/staff";
import { CREDIT_USD } from "@/lib/billing/credits";
import { calibrate, DRIFT_FLAG_PCT, MIN_ANSWERS, type EngineFlag } from "@/lib/spend/calibration";
import { ENGINE_META } from "@/config/engines";
import { EmptyState, KpiCard, PageHeader, Panel, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";

export const metadata = {
  title: "Cost calibration - Staff",
  robots: { index: false, follow: false },
};

const WINDOWS = [7, 30] as const;
const usd = (n: number, d = 2) => `$${n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
const signed = (n: number | null) => (n === null ? "-" : `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`);

const FLAG: Record<EngineFlag, { tone: "green" | "red" | "amber" | "gray"; label: string }> = {
  ok: { tone: "green", label: "On estimate" },
  over: { tone: "red", label: "Costs more" },
  under: { tone: "amber", label: "Costs less" },
  low_sample: { tone: "gray", label: `Under ${MIN_ANSWERS} answers` },
};

export default async function CalibrationPage(props: { searchParams: Promise<{ days?: string }> }) {
  await requireStaffPage();
  const { days: daysParam } = await props.searchParams;
  const days = (WINDOWS as readonly number[]).includes(Number(daysParam)) ? Number(daysParam) : 30;
  const now = new Date();
  const from = new Date(now.getTime() - days * 86_400_000).toISOString();

  const db = createServiceClient();
  const { data, error } = await db.rpc("admin_calibration_by_engine", { p_from: from });
  if (error) console.error("admin_calibration_by_engine failed:", error.message);
  const cal = calibrate((data ?? []) as never);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cost calibration"
        description="What an answer really costs against what the credit estimates assume. Credits are charged from real cost, so drift does not cost margin directly, but it makes the advertised run counts on the pricing page wrong."
        meta={cal.answers === 0 ? <StatusPill tone="gray">No data</StatusPill> : cal.redFlag ? <StatusPill tone="red">Drift over {DRIFT_FLAG_PCT}%</StatusPill> : <StatusPill tone="green">Within {DRIFT_FLAG_PCT}%</StatusPill>}
        actions={
          <div className="flex gap-1.5 text-[12.5px]">
            {WINDOWS.map((w) => (
              <Link key={w} href={`${ADMIN_BASE}/spend/calibration?days=${w}`} className={`rounded-lg px-3 py-1.5 font-medium ${w === days ? "bg-text text-paper" : "bg-canvas text-text-muted hover:text-text"}`}>
                {w} days
              </Link>
            ))}
          </div>
        }
      />

      <p className={`rounded-xl px-4 py-2.5 text-[13px] font-medium ${cal.redFlag ? "bg-red-wash text-red" : "bg-canvas text-text-muted"}`}>{cal.recommendation}</p>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Answers measured" value={cal.answers.toLocaleString("en-US")} icon={Gauge} hint={`last ${days} days, successful answers that charged credits`} />
        <KpiCard
          label="Cost per credit"
          value={cal.costPerCredit === null ? "No data" : `$${cal.costPerCredit.toFixed(4)}`}
          icon={Scale}
          tone={cal.costPerCreditFlag ? "bad" : "neutral"}
          hint={cal.costPerCredit === null ? "needs answers" : `assumed $${CREDIT_USD.toFixed(2)} (${signed(cal.costPerCreditDriftPct)})`}
        />
        <KpiCard
          label="Answer mix vs estimate"
          value={signed(cal.mixVariancePct)}
          icon={TriangleAlert}
          tone={cal.mixVariancePct !== null && cal.mixVariancePct > DRIFT_FLAG_PCT ? "bad" : "neutral"}
          hint={cal.shrinkPct > 0 ? `advertised runs ~${cal.shrinkPct}% too high` : "credits used vs credits estimated"}
        />
      </div>

      <Panel title="By engine" subtitle={`Estimate is in src/lib/billing/credits.ts. Flagged at more than ${DRIFT_FLAG_PCT}% away, judged from ${MIN_ANSWERS}+ answers.`} flush>
        {cal.engines.length ? (
          <TableWrap>
            <table className={tableClass}>
              <thead className={theadClass}>
                <tr>
                  <th className={thClass}>Engine</th>
                  <th className={`${thClass} text-right`}>Answers</th>
                  <th className={`${thClass} text-right`}>Avg cost</th>
                  <th className={`${thClass} text-right`}>Real credits</th>
                  <th className={`${thClass} text-right`}>Estimate</th>
                  <th className={`${thClass} text-right`}>Variance</th>
                  <th className={thClass}>Status</th>
                </tr>
              </thead>
              <tbody className={tbodyClass}>
                {cal.engines.map((e) => (
                  <tr key={e.engine} className={trClass}>
                    <td className={`${tdClass} font-medium`}>{ENGINE_META[e.engine].label}</td>
                    <td className={`${tdMutedClass} text-right tabular-nums`}>{e.answers.toLocaleString("en-US")}</td>
                    <td className={`${tdMutedClass} text-right tabular-nums`}>{usd(e.avgCostUsd, 4)}</td>
                    <td className={`${tdMutedClass} text-right tabular-nums`}>{e.actualCredits.toFixed(2)}</td>
                    <td className={`${tdMutedClass} text-right tabular-nums`}>{e.estimateCredits.toFixed(2)}</td>
                    <td className={`${tdClass} text-right font-semibold tabular-nums`}>{signed(e.variancePct)}</td>
                    <td className={tdClass}>
                      <StatusPill tone={FLAG[e.flag].tone}>{FLAG[e.flag].label}</StatusPill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : (
          <div className="p-5">
            <EmptyState title="No answers in this window" hint="Numbers appear once customers run checks with credits." />
          </div>
        )}
      </Panel>

      <p className="text-[12.5px] text-text-muted">
        Back to <Link href={`${ADMIN_BASE}/spend`} className="underline underline-offset-4 hover:text-text">Spend</Link>.
      </p>
    </div>
  );
}
