"use client";

import { PlanLimitWatcher } from "@/components/billing/upgrade-prompt";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Lightbulb, ListChecks, Loader2, Plus, RefreshCw, Sparkles, TrendingDown } from "lucide-react";
import { Card, DeltaBadge } from "@/components/ui/app-kit";
import { analyzeOpportunity, generateProjectImprovementPlan } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/opportunity-actions";
import { createActionFromOpportunity } from "@/app/(workspace)/orgs/[orgId]/projects/[projectId]/actions/action-actions";

export type Opportunity = {
  prompt_id: string;
  prompt_text: string;
  sample_size: number;
  brand_mention_rate: number;
  top_competitor_name: string | null;
  top_competitor_rate: number | null;
  gap: number | null;
};

export type CachedAnalysis = {
  prompt_id: string;
  competitor_name: string;
  summary: string;
  likely_reason: string;
  recommended_action: string;
  created_at: string;
};

type Analysis = { summary: string; likelyReason: string; recommendedAction: string; generatedAt: string };
type Plan = { summary: string; actions: string[]; generatedAt: string | null };

function timeAgo(iso: string): string {
  const hours = (Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60);
  if (hours < 1) return "less than an hour ago";
  if (hours < 24) return `${Math.round(hours)}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function analysisKey(promptId: string, competitorName: string) {
  return `${promptId}:${competitorName}`;
}

export function OpportunitiesView({
  orgId,
  projectId,
  opportunities,
  analysesByKey,
  initialPlan,
}: {
  orgId: string;
  projectId: string;
  opportunities: Opportunity[];
  analysesByKey: Record<string, CachedAnalysis>;
  initialPlan: { summary: string; actions: string[]; created_at: string } | null;
}) {
  const [analyses, setAnalyses] = useState<Record<string, Analysis>>(() => {
    const init: Record<string, Analysis> = {};
    for (const [key, a] of Object.entries(analysesByKey)) {
      init[key] = {
        summary: a.summary,
        likelyReason: a.likely_reason,
        recommendedAction: a.recommended_action,
        generatedAt: a.created_at,
      };
    }
    return init;
  });
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [plan, setPlan] = useState<Plan | null>(
    initialPlan ? { summary: initialPlan.summary, actions: initialPlan.actions, generatedAt: initialPlan.created_at } : null,
  );
  const [planPending, setPlanPending] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const [, startTransition] = useTransition();
  const router = useRouter();
  const [creatingFor, setCreatingFor] = useState<string | null>(null);

  function handleCreateAction(row: Opportunity) {
    setCreatingFor(row.prompt_id);
    setErrors((prev) => ({ ...prev, [`action:${row.prompt_id}`]: "" }));
    startTransition(async () => {
      const res = await createActionFromOpportunity(orgId, projectId, row.prompt_id, row.top_competitor_name);
      if (res.ok) router.push(`/orgs/${orgId}/projects/${projectId}/actions`);
      else {
        setErrors((prev) => ({ ...prev, [`action:${row.prompt_id}`]: res.error }));
        setCreatingFor(null);
      }
    });
  }

  function handleAnalyze(row: Opportunity) {
    if (!row.top_competitor_name) return;
    const key = analysisKey(row.prompt_id, row.top_competitor_name);
    setPendingKey(key);
    setErrors((prev) => ({ ...prev, [key]: "" }));
    startTransition(async () => {
      const res = await analyzeOpportunity(
        orgId,
        projectId,
        row.prompt_id,
        row.top_competitor_name as string,
      );
      if (res.ok) {
        setAnalyses((prev) => ({
          ...prev,
          [key]: { ...res.analysis, generatedAt: new Date().toISOString() },
        }));
      } else {
        setErrors((prev) => ({ ...prev, [key]: res.error }));
      }
      setPendingKey(null);
    });
  }

  function handleGeneratePlan() {
    setPlanPending(true);
    setPlanError(null);
    startTransition(async () => {
      const res = await generateProjectImprovementPlan(orgId, projectId);
      if (res.ok) {
        setPlan({ ...res.plan, generatedAt: new Date().toISOString() });
      } else {
        setPlanError(res.error);
      }
      setPlanPending(false);
    });
  }

  return (
    <div className="space-y-6">
      <Card className="p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-signal-strong" />
            <div>
              <p className="text-sm font-semibold text-text">Improvement plan</p>
              <p className="mt-0.5 text-xs text-text-muted">
                A prioritized plan across your current gaps, grounded in real response and citation evidence.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleGeneratePlan}
            disabled={planPending}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-text-muted hover:border-signal/40 hover:text-text disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${planPending ? "animate-spin" : ""}`} />
            {planPending ? "Analyzing…" : plan ? "Refresh plan" : "Generate plan"}
          </button>
        </div>

        {planError && (
          <>
            <PlanLimitWatcher message={planError} />
            <p className="mt-3 text-xs text-red">{planError}</p>
          </>
        )}

        {plan ? (
          <div className="mt-4 border-t border-line pt-4">
            <p className="text-sm text-text">{plan.summary}</p>
            <ul className="mt-3 space-y-2">
              {plan.actions.map((action, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-text-muted">
                  <span className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-signal-wash font-mono text-[10px] font-semibold text-signal-strong">
                    {i + 1}
                  </span>
                  {action}
                </li>
              ))}
            </ul>
            {plan.generatedAt && <p suppressHydrationWarning className="mt-3 text-[11px] text-text-faint">Generated {timeAgo(plan.generatedAt)}</p>}
          </div>
        ) : (
          !planPending && (
            <p className="mt-3 text-xs text-text-faint">
              Not generated yet - pulls from your top {Math.min(3, opportunities.length)} gap
              {opportunities.length === 1 ? "" : "s"} below.
            </p>
          )
        )}
      </Card>

      <div className="space-y-3">
        {opportunities.map((row) => {
          const key = row.top_competitor_name ? analysisKey(row.prompt_id, row.top_competitor_name) : null;
          const analysis = key ? analyses[key] : undefined;
          const isPending = key ? pendingKey === key : false;
          const error = key ? errors[key] : undefined;

          return (
            <Card key={row.prompt_id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-2">
                  <TrendingDown className="mt-0.5 h-4 w-4 shrink-0 text-red" />
                  <div>
                    <p className="text-sm font-medium text-text">{row.prompt_text}</p>
                    <p className="mt-1 text-xs text-text-muted">
                      Based on {row.sample_size} check{Number(row.sample_size) === 1 ? "" : "s"} in the last 30 days
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {row.gap !== null && <DeltaBadge value={-row.gap} />}
                  <button
                    type="button"
                    onClick={() => handleCreateAction(row)}
                    disabled={creatingFor !== null}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-text px-3 py-1.5 text-xs font-medium text-paper disabled:cursor-wait disabled:opacity-60"
                  >
                    {creatingFor === row.prompt_id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                    Create action
                  </button>
                </div>
              </div>
              {errors[`action:${row.prompt_id}`] && <p className="mt-2 text-xs text-red">{errors[`action:${row.prompt_id}`]}</p>}

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-line pt-3.5 text-sm">
                <div>
                  <p className="text-xs text-text-faint">Your brand</p>
                  <p className="mt-0.5 font-mono font-semibold text-text">{row.brand_mention_rate}%</p>
                </div>
                <div>
                  <p className="text-xs text-text-faint">{row.top_competitor_name}</p>
                  <p className="mt-0.5 font-mono font-semibold text-text">{row.top_competitor_rate}%</p>
                </div>
              </div>

              {key && (
                <div className="mt-3.5 border-t border-line pt-3.5">
                  {!analysis && !isPending && (
                    <button
                      type="button"
                      onClick={() => handleAnalyze(row)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-text-muted hover:border-signal/40 hover:text-text"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Analyze this gap
                    </button>
                  )}

                  {isPending && (
                    <p className="flex items-center gap-1.5 text-xs text-text-faint">
                      <Sparkles className="h-3.5 w-3.5 animate-spin" />
                      Reading recent responses and citations…
                    </p>
                  )}

                  {error && (
                    <>
                      <PlanLimitWatcher message={error} />
                      <p className="text-xs text-red">{error}</p>
                    </>
                  )}

                  {analysis && !isPending && (
                    <div className="space-y-2.5">
                      <p className="text-sm font-medium text-text">{analysis.summary}</p>
                      <div className="flex items-start gap-2 text-sm text-text-muted">
                        <span className="mt-0.5 shrink-0 font-mono text-[10px] font-medium uppercase tracking-widest text-text-faint">
                          Why
                        </span>
                        <span>{analysis.likelyReason}</span>
                      </div>
                      <div className="flex items-start gap-2 rounded-lg bg-canvas p-3 text-sm text-text-muted">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-text-faint" />
                        {analysis.recommendedAction}
                      </div>
                      <div className="flex items-center justify-between">
                        <p suppressHydrationWarning className="text-[11px] text-text-faint">Generated {timeAgo(analysis.generatedAt)}</p>
                        <button
                          type="button"
                          onClick={() => handleAnalyze(row)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-text-faint hover:text-text"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Re-analyze
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
