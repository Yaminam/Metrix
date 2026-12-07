import Link from "next/link";
import { ArrowRight, Eye, FileText, Globe, Lightbulb, Sparkles, Target, TrendingDown, TrendingUp, TriangleAlert, Trophy } from "lucide-react";
import { EmptyState } from "@/components/ui/app-kit";
import { EngineLogo } from "@/components/brand/engine-logo";
import type { EngineId } from "@/config/engines";
import type { RecommendationsPageMetrics } from "@/lib/metrics/recommendations";
import { BrandLogo, Eyebrow, SelectMenu, panelClass } from "@/features/dashboard/components/metric-bits";
import { hostOf } from "@/lib/host";

type Tone = "good" | "mid" | "low";

function assessment(visibility: number): { label: string; tone: Tone } {
  if (visibility >= 70) return { label: "Strong visibility - keep monitoring for regressions", tone: "good" };
  if (visibility >= 40) return { label: "Moderate visibility - room to improve", tone: "mid" };
  return { label: "Low visibility - this engine needs attention", tone: "low" };
}

const TONE_STYLES: Record<Tone, { pill: string; bar: string; color: string; accent: string }> = {
  good: { pill: "bg-chart-positive/10 text-chart-positive", bar: "bg-chart-positive", color: "var(--color-chart-positive)", accent: "bg-chart-positive" },
  mid: { pill: "bg-amber-wash text-amber", bar: "bg-amber", color: "var(--color-amber)", accent: "bg-amber" },
  low: { pill: "bg-red-wash text-red", bar: "bg-red", color: "var(--color-red)", accent: "bg-red" },
};

const SHORT_LABEL: Record<Tone, string> = { good: "Strong", mid: "Moderate", low: "Needs attention" };

/** Visibility as a ring in the status colour, so strong and weak engines read apart at a glance. */
function VisibilityRing({ value, tone, size = 64 }: { value: number; tone: Tone; size?: number }) {
  const inner = size - 10;
  return (
    <span
      className="relative grid shrink-0 place-items-center rounded-full"
      style={{ width: size, height: size, background: `conic-gradient(${TONE_STYLES[tone].color} ${Math.min(100, value) * 3.6}deg, var(--color-line) 0)` }}
      role="img"
      aria-label={`${value}% visibility`}
    >
      <span className="grid place-items-center rounded-full bg-paper text-[14px] font-bold text-text tabular-nums" style={{ width: inner, height: inner }}>
        {value}%
      </span>
    </span>
  );
}

function engineAction(id: EngineId, base: string) {
  // Perplexity's tip is about third-party sources, so point it at Citations.
  return id === "perplexity"
    ? { label: "Open citations", href: `${base}/citations` }
    : { label: "View visibility", href: `${base}/visibility` };
}

function SummaryStat({
  icon: Icon,
  label,
  value,
  caption,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
  caption: React.ReactNode;
}) {
  return (
    <div className={`${panelClass} p-5`}>
      <p className="flex items-center gap-2.5 text-[11px] font-semibold tracking-[0.12em] text-text-muted uppercase">
        <span className="grid h-7 w-7 place-items-center rounded-lg border border-line text-text">
          <Icon className="h-3.5 w-3.5" />
        </span>
        {label}
      </p>
      <div className="font-display mt-3 text-2xl sm:text-3xl leading-none font-bold tracking-tight text-text tabular-nums">{value}</div>
      <p className="mt-2 text-xs text-text-muted">{caption}</p>
    </div>
  );
}

export function RecommendationsView({
  orgId,
  projectId,
  brandName,
  domain,
  days,
  windowOptions,
  metrics,
}: {
  orgId: string;
  projectId: string;
  brandName: string;
  domain: string | null;
  days: number;
  windowOptions: number[];
  metrics: RecommendationsPageMetrics;
}) {
  const base = `/orgs/${orgId}/projects/${projectId}`;
  const host = hostOf(domain);

  // Weakest engine first - that's where effort pays off soonest.
  const engines = [...metrics.engines].sort((a, b) => a.visibility - b.visibility);
  const avgVisibility = engines.length ? Math.round(engines.reduce((s, e) => s + e.visibility, 0) / engines.length) : null;
  const needsAttention = engines.filter((e) => e.visibility < 70).length;
  const weakPromptCount = new Set(engines.flatMap((e) => e.weakPrompts.map((p) => p.id))).size;
  const strongest = engines.at(-1);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <BrandLogo name={brandName} domain={host} size="md" />
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl leading-tight font-bold tracking-tight text-text">Recommendations</h1>
            <p className="mt-1 text-sm text-text-muted">
              Practical, engine-specific ways to improve how often {brandName} shows up in AI answers.
            </p>
          </div>
        </div>
        <SelectMenu
          label={`Last ${days} days`}
          value={String(days)}
          options={windowOptions.map((d) => ({ value: String(d), label: `Last ${d} days`, href: `?days=${d}` }))}
        />
      </div>

      {!metrics.hasData ? (
        <div className={`${panelClass} p-4 sm:p-6`}>
          <EmptyState
            title="No data yet"
            description="Run checks from the Overview page - recommendations build up from real check results, not guesswork."
          />
        </div>
      ) : (
        <>
          {engines.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryStat icon={Eye} label="Avg. visibility" value={`${avgVisibility}%`} caption={`Across ${engines.length} engine${engines.length === 1 ? "" : "s"}`} />
              <SummaryStat
                icon={Target}
                label="Needs attention"
                value={
                  <>
                    {needsAttention}
                    <span className="text-lg font-semibold text-text-faint"> / {engines.length}</span>
                  </>
                }
                caption="Engines below 70% visibility"
              />
              <SummaryStat icon={FileText} label="Weak prompts" value={weakPromptCount} caption="Prompts where you're often missing" />
              <SummaryStat
                icon={Trophy}
                label="Strongest engine"
                value={
                  strongest ? (
                    <span className="flex items-center gap-2.5">
                      <EngineLogo id={strongest.id} variant="brand" className="h-6 w-6 text-text" />
                      {strongest.visibility}%
                    </span>
                  ) : (
                    "-"
                  )
                }
                caption={strongest ? `${strongest.label} mentions ${brandName} most` : "No engine data yet"}
              />
            </div>
          )}

          {metrics.noDataEngineLabels.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-line bg-paper px-4 py-3 text-sm text-text-muted">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-text-faint" />
              <span>
                Not enough data yet for <span className="font-medium text-text">{metrics.noDataEngineLabels.join(", ")}</span>. Run more
                checks to get recommendations for {metrics.noDataEngineLabels.length === 1 ? "it" : "them"}.
              </span>
            </div>
          )}

          {engines.length === 0 && metrics.noDataEngineLabels.length === 0 && (
            <div className={`${panelClass} p-4 sm:p-6`}>
              <EmptyState title="No engines enabled right now" description="Enable at least one engine from the LLMs page to get per-engine recommendations.">
                <Link href={`${base}/engines`} className="inline-flex items-center gap-1 text-sm font-medium text-text hover:underline">
                  Go to LLMs
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </EmptyState>
            </div>
          )}

          {engines.length > 0 && (
            <section className={`${panelClass} p-5 sm:p-6`} aria-labelledby="engine-compare">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="engine-compare" className="text-[15px] font-semibold text-text">
                  Where you stand on each assistant
                </h2>
                <p className="text-xs text-text-muted">Weakest first. Fix the top of this list first.</p>
              </div>
              <ul className="mt-4 space-y-3">
                {engines.map((engine, i) => {
                  const a = assessment(engine.visibility);
                  const tone = TONE_STYLES[a.tone];
                  return (
                    <li key={engine.id} className="flex items-center gap-3">
                      <span className="w-4 text-[11px] font-medium text-text-faint tabular-nums">{i + 1}</span>
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-paper">
                        <EngineLogo id={engine.id} variant="brand" className="h-4 w-4 text-text" />
                      </span>
                      <span className="w-24 shrink-0 truncate text-[13.5px] font-medium text-text sm:w-32">{engine.label}</span>
                      <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-canvas">
                        <span className={`block h-full rounded-full ${tone.bar}`} style={{ width: `${Math.max(2, Math.min(100, engine.visibility))}%` }} />
                      </span>
                      <span className="w-11 text-right text-[13.5px] font-semibold text-text tabular-nums">{engine.visibility}%</span>
                      <span className={`hidden w-32 shrink-0 justify-center rounded-full px-2 py-0.5 text-[11.5px] font-medium sm:inline-flex ${tone.pill}`}>{SHORT_LABEL[a.tone]}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {engines.map((engine) => {
              const a = assessment(engine.visibility);
              const tone = TONE_STYLES[a.tone];
              const action = engineAction(engine.id, base);
              return (
                <article key={engine.id} className={`${panelClass} flex flex-col overflow-hidden`}>
                  <span aria-hidden className={`h-1 w-full ${tone.accent}`} />
                  <div className="flex-1 p-5">
                    <div className="flex items-center gap-4">
                      <VisibilityRing value={engine.visibility} tone={a.tone} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="grid h-6 w-6 place-items-center rounded-md border border-line bg-paper">
                            <EngineLogo id={engine.id} variant="brand" className="h-3.5 w-3.5 text-text" />
                          </span>
                          <h2 className="text-[16px] leading-tight font-semibold tracking-tight text-text">{engine.label}</h2>
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium ${tone.pill}`}>
                            {a.tone === "low" ? <TrendingDown className="h-3 w-3" /> : <TrendingUp className="h-3 w-3" />}
                            {SHORT_LABEL[a.tone]}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[13px] text-text-muted">
                          Named in <span className="font-medium text-text tabular-nums">{engine.mentions}</span> of <span className="tabular-nums">{engine.sampleSize}</span> answers
                        </p>
                      </div>
                    </div>

                    {engine.weakPrompts.length > 0 ? (
                      <div className="mt-4">
                        <Eyebrow>Questions where {brandName} is missing</Eyebrow>
                        <ul className="mt-2 space-y-1">
                          {engine.weakPrompts.map((p) => (
                            <li key={p.id}>
                              <Link
                                href={`${base}/prompts/${p.id}`}
                                className="group -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-canvas/70"
                              >
                                <span className="min-w-0 text-[13px] leading-snug text-text">&ldquo;{p.text}&rdquo;</span>
                                <span className="flex shrink-0 items-center gap-2">
                                  <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold tabular-nums ${TONE_STYLES[assessment(p.rate).tone].pill}`}>{p.rate}%</span>
                                  <ArrowRight className="h-3.5 w-3.5 text-text-faint opacity-0 transition-opacity group-hover:opacity-100" />
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="mt-4 flex items-center gap-2 rounded-lg bg-chart-positive/8 px-3 py-2 text-[13px] text-text">
                        <Sparkles className="h-4 w-4 shrink-0 text-chart-positive" aria-hidden />
                        Named in every question we asked. Keep monitoring for regressions.
                      </p>
                    )}
                  </div>

                  <div className="border-t border-line bg-canvas/60 px-5 py-3.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.1em] text-text-muted uppercase">
                      <Lightbulb className="h-3.5 w-3.5" aria-hidden />
                      What to do
                    </p>
                    <p className="mt-1 text-[13px] leading-relaxed text-text-muted">{engine.tip}</p>
                    <Link href={action.href} className="mt-2 inline-flex items-center gap-1 text-[13px] font-medium text-text underline-offset-4 hover:underline">
                      {action.label}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className={`${panelClass} flex flex-col p-4 sm:p-6`}>
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl border border-line text-text">
                  <Globe className="h-4 w-4" />
                </span>
                <h3 className="text-[15px] font-semibold text-text">Content &amp; citations</h3>
              </div>
              {metrics.ownDomainPct === null ? (
                <p className="mt-3 text-sm text-text-muted">No citations tracked yet - only some engines (e.g. Perplexity) return them.</p>
              ) : (
                <>
                  <div className="mt-4 flex items-center gap-3">
                    <BrandLogo name={brandName} domain={host} size="sm" />
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-canvas">
                      <div className="h-full rounded-full bg-signal" style={{ width: `${Math.min(100, metrics.ownDomainPct)}%` }} />
                    </div>
                    <span className="text-sm font-semibold text-text tabular-nums">{metrics.ownDomainPct}%</span>
                  </div>
                  <p className="mt-3 text-sm text-text-muted">
                    <span className="text-text">{host ?? "Your own domain"}</span> appears in{" "}
                    <span className="font-semibold text-text">{metrics.ownDomainPct}%</span> of tracked citations.{" "}
                    {metrics.ownDomainPct < 15 && "Building more authoritative content and backlinks would help."}
                  </p>
                </>
              )}
              <Link href={`${base}/citations`} className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-medium text-text hover:underline">
                View citations
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className={`${panelClass} flex flex-col p-4 sm:p-6`}>
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl border border-line text-text">
                  {metrics.opportunityCount === 0 ? <Sparkles className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                </span>
                <h3 className="text-[15px] font-semibold text-text">Competitor gaps</h3>
                {metrics.opportunityCount > 0 && (
                  <span className="rounded-full bg-red-wash px-2 py-0.5 text-xs font-semibold text-red tabular-nums">{metrics.opportunityCount}</span>
                )}
              </div>
              <p className="mt-3 text-sm text-text-muted">
                {metrics.opportunityCount === 0
                  ? "No prompts where a competitor is meaningfully ahead of you right now."
                  : `${metrics.opportunityCount} prompt${metrics.opportunityCount === 1 ? "" : "s"} where a competitor currently outranks you.`}
              </p>
              <Link href={`${base}/opportunities`} className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-medium text-text hover:underline">
                View opportunities
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
