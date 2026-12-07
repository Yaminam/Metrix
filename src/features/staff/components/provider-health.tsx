import { KeyRound } from "lucide-react";
import { Panel, StatusPill } from "@/features/staff/components/ui";
import type { HealthPill, ProviderHealth } from "@/server/spend/provider-budget";
import { BudgetForm } from "@/app/(staff)/staff/spend/budget-form";

const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (iso: string) => new Date(iso).toISOString().slice(0, 16).replace("T", " ") + " UTC";

const PILL: Record<HealthPill, { tone: "green" | "amber" | "red" | "gray"; label: string }> = {
  ok: { tone: "green", label: "OK" },
  low: { tone: "amber", label: "Budget low" },
  exhausted: { tone: "red", label: "Budget used up" },
  test_failed: { tone: "red", label: "Last test failed" },
  not_configured: { tone: "gray", label: "Not configured" },
};

/** Worst-first list of providers needing attention, for a banner. */
export function attentionItems(rows: ProviderHealth[]) {
  return rows.filter((r) => r.pill === "exhausted" || r.pill === "low" || r.pill === "test_failed");
}

export function ProviderHealthGrid({ rows, editable }: { rows: ProviderHealth[]; editable: boolean }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {rows.map((r) => {
        const p = PILL[r.pill];
        const b = r.budget;
        return (
          <Panel key={r.provider} title={r.label} subtitle={r.configured ? "API key set" : "API key missing"} action={<StatusPill tone={p.tone}>{p.label}</StatusPill>}>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
              <dt className="flex items-center gap-1.5 text-text-muted">
                <KeyRound className="h-3.5 w-3.5" aria-hidden /> Key
              </dt>
              <dd className="text-right">{r.configured ? "Configured" : "Missing"}</dd>
              <dt className="text-text-muted">Last live test</dt>
              <dd className="text-right">{r.lastTest ? `${r.lastTest.ok ? "Passed" : "Failed"} ${when(r.lastTest.at)}` : "Never tested"}</dd>
              {r.lastTest && !r.lastTest.ok && r.lastTest.lastOkAt && (
                <>
                  <dt className="text-text-muted">Last success</dt>
                  <dd className="text-right">{when(r.lastTest.lastOkAt)}</dd>
                </>
              )}
              <dt className="text-text-muted">Spend this month</dt>
              <dd className="text-right tabular-nums">{usd(r.monthSpendUsd)}</dd>
              <dt className="text-text-muted">Prepaid remaining</dt>
              <dd className="text-right tabular-nums">{b ? `${usd(Math.max(0, r.status.remainingUsd))} of ${usd(b.prepaidUsd)}` : "No cap set"}</dd>
              {b && (
                <>
                  <dt className="text-text-muted">Counting since</dt>
                  <dd className="text-right">{when(b.since)}</dd>
                  <dt className="text-text-muted">When used up</dt>
                  <dd className="text-right">{b.hardStop ? "Calls are stopped" : "Warning only"}</dd>
                </>
              )}
            </dl>
            {b && (
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(r.status.pctRemaining)} aria-label={`${r.label} budget remaining`}>
                <div className={`h-full rounded-full ${r.status.state === "exhausted" ? "bg-red" : r.status.state === "low" ? "bg-amber" : "bg-chart-positive"}`} style={{ width: `${Math.min(100, r.status.pctRemaining)}%` }} />
              </div>
            )}
            {editable && (
              <div className="mt-4 border-t border-line pt-4">
                <BudgetForm provider={r.provider} prepaidUsd={b?.prepaidUsd ?? null} lowAlertPct={b?.lowAlertPct ?? 20} hardStop={b?.hardStop ?? true} />
              </div>
            )}
          </Panel>
        );
      })}
    </div>
  );
}
