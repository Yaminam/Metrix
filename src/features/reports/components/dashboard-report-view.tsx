import { PrintLineChart } from "@/components/charts/print-line-chart";
import { PromptReportView } from "./prompt-report-view";
import { ReportSection, ReportStatGrid, ReportTable, ReportEmpty } from "./report-ui";
import type { DashboardReportData } from "@/server/reports/dashboard-report";

function pct(v: number | null): string {
  return v === null ? "-" : `${v}%`;
}

const SENTIMENT = [
  { key: "positivePct", label: "Positive", color: "var(--color-chart-positive)" },
  { key: "neutralPct", label: "Neutral", color: "var(--color-chart-neutral)" },
  { key: "negativePct", label: "Negative", color: "var(--color-chart-negative)" },
] as const;

export function DashboardReportView({
  data,
  brandNames,
  competitorNames,
}: {
  data: DashboardReportData;
  brandNames: string[];
  competitorNames: string[];
}) {
  if (!data.hasData) {
    return (
      <ReportSection title="No data yet">
        <ReportEmpty text="This brand hasn't completed any checks in the selected period yet. Run checks from the Overview page, then generate this report again." />
      </ReportSection>
    );
  }

  const hiddenPromptCount = data.promptDetailsTotalActive - data.promptDetails.length;

  return (
    <>
      <ReportSection title="Key metrics">
        <ReportStatGrid
          stats={[
            { label: "Visibility score", value: pct(data.visibilityScore) },
            { label: "Answers analysed", value: String(data.resultsTotal) },
            { label: "Top 3 visibility", value: pct(data.top3Rate) },
            { label: "Avg position", value: data.avgPosition !== null ? String(data.avgPosition) : "-" },
            { label: "Total mentions", value: String(data.totalMentions) },
            { label: "Own-domain citations", value: pct(data.ownDomainPct) },
            { label: "Active prompts", value: String(data.activePromptsCount) },
            { label: "Checks run", value: String(data.checksTotal) },
          ]}
        />
      </ReportSection>

      <ReportSection title="Response sentiment" subtitle="Across every response where the brand was mentioned">
        <div className="rounded-[14px] border border-line p-4">
          <div aria-hidden className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-canvas">
            {SENTIMENT.map(({ key, color }) => (
              <span key={key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${data.sentiment[key] ?? 0}%`, backgroundColor: color }} />
            ))}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            {SENTIMENT.map(({ key, label, color }) => (
              <div key={key}>
                <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-text-faint">
                  <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: color }} />
                  {label}
                </p>
                <p className="mt-1 font-display text-[22px] font-extrabold leading-none tracking-[-0.03em] tabular-nums text-text">{pct(data.sentiment[key])}</p>
              </div>
            ))}
          </div>
        </div>
      </ReportSection>

      <ReportSection title="Visibility trend" subtitle={`Daily mention rate per AI platform, last ${data.windowDays} days`}>
        {data.trend.dates.length > 0 ? (
          <PrintLineChart dates={data.trend.dates} series={data.trend.byEngine} height={200} />
        ) : (
          <ReportEmpty text="No trend data for the selected period." />
        )}
      </ReportSection>

      <ReportSection title="Visibility per AI platform">
        {data.engineBreakdown.length > 0 ? (
          <ReportTable
            columns={[
              { key: "label", label: "Platform" },
              { key: "sample", label: "Checks", align: "right" },
              { key: "mentions", label: "Mentions", align: "right" },
              { key: "visibility", label: "Visibility", align: "right", bar: true },
              { key: "avgPosition", label: "Avg. position", align: "right" },
              { key: "sentiment", label: "Sentiment", align: "right" },
            ]}
            rows={data.engineBreakdown.map((e) => ({
              label: e.label,
              sample: e.sampleSize,
              mentions: e.mentions,
              visibility: `${e.visibility}%`,
              avgPosition: e.avgPosition !== null ? e.avgPosition.toFixed(1) : "-",
              sentiment: e.sentiment ? e.sentiment[0].toUpperCase() + e.sentiment.slice(1) : "-",
            }))}
          />
        ) : (
          <ReportEmpty text="No per-platform data for the selected period." />
        )}
      </ReportSection>

      <ReportSection title="Share of voice" subtitle="Your brand vs. tracked competitors">
        {data.shareOfVoice.length > 0 ? (
          <ReportTable
            columns={[
              { key: "name", label: "Brand" },
              { key: "pct", label: "Share", align: "right", bar: true },
            ]}
            rows={data.shareOfVoice.map((s) => ({ name: s.name, pct: `${s.pct}%` }))}
          />
        ) : (
          <ReportEmpty text="Not enough data yet to compute share of voice." />
        )}
      </ReportSection>

      <ReportSection title="Cited domains" subtitle="Domains AI platforms cited as sources">
        {data.citationLeaderboard.length > 0 ? (
          <ReportTable
            columns={[
              { key: "domain", label: "Domain" },
              { key: "citations", label: "Citations", align: "right" },
              { key: "pct", label: "Share", align: "right" },
            ]}
            rows={data.citationLeaderboard.map((c) => ({ domain: c.domain, citations: c.citations, pct: `${c.pct}%` }))}
          />
        ) : (
          <ReportEmpty text="No citations tracked yet - only some platforms return them." />
        )}
      </ReportSection>

      <ReportSection
        title="How to improve"
        subtitle="Grounded in real response and citation evidence from your top visibility gaps, not generic advice"
        breakBefore
      >
        {data.improvementPlan ? (
          <div className="break-inside-avoid overflow-hidden rounded-[14px] border border-line">
            <p className="border-b border-line bg-canvas/70 px-4 py-3.5 text-[14.5px] leading-relaxed text-text">{data.improvementPlan.summary}</p>
            <ol className="divide-y divide-line">
              {data.improvementPlan.actions.map((action, i) => (
                <li key={i} className="flex items-start gap-3.5 px-4 py-3.5 text-sm leading-relaxed text-text">
                  <span className="grid h-7 w-8 shrink-0 place-items-center rounded-lg bg-signal-wash font-display text-[12px] font-extrabold text-signal-strong">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="pt-0.5">{action}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <ReportEmpty text="Not enough visibility-gap data yet to generate an improvement plan for this period." />
        )}
      </ReportSection>

      <ReportSection title="Opportunities" subtitle="Prompts where a competitor is meaningfully ahead, with why and what to do about it">
        {data.opportunities.length > 0 ? (
          <div className="space-y-3">
            {data.opportunities.map((o, i) => (
              <div key={i} className="break-inside-avoid rounded-[14px] border border-line p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <p className="font-display text-[15px] font-bold tracking-[-0.01em] text-text">“{o.promptText}”</p>
                  {o.gap !== null && (
                    <span className="shrink-0 rounded-full bg-red-wash px-2.5 py-1 text-xs font-semibold tabular-nums text-red">−{o.gap}% gap</span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-4 text-xs text-text-muted">
                  <span>
                    Your brand: <span className="font-mono font-medium text-text">{o.brandMentionRate}%</span>
                  </span>
                  {o.topCompetitorName && (
                    <span>
                      Competitor <span className="font-medium text-text">{o.topCompetitorName}</span>:{" "}
                      <span className="font-mono font-medium text-text">{o.topCompetitorRate}%</span>
                    </span>
                  )}
                </div>
                {o.analysis ? (
                  <div className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
                    <div className="flex items-start gap-3 px-2.5 text-text-muted">
                      <span className="mt-0.5 w-7 shrink-0 text-[10.5px] font-bold uppercase tracking-[0.12em] text-text-faint">Why</span>
                      <span>{o.analysis.likelyReason}</span>
                    </div>
                    <div className="flex items-start gap-3 rounded-[10px] bg-signal-wash p-2.5 text-text">
                      <span className="mt-0.5 w-7 shrink-0 text-[10.5px] font-bold uppercase tracking-[0.12em] text-signal-strong">Do</span>
                      <span>{o.analysis.recommendedAction}</span>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-text-faint">Not enough response evidence yet to explain this gap in detail.</p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <ReportEmpty text="No meaningful visibility gaps found in the selected period." />
        )}
      </ReportSection>

      <ReportSection title="Prompts overview" subtitle="Every tracked prompt and its visibility this period" breakBefore>
        {data.promptMetrics.length > 0 ? (
          <ReportTable
            columns={[
              { key: "text", label: "Prompt" },
              { key: "hits", label: "Mentions", align: "right" },
              { key: "visibility", label: "Visibility", align: "right", bar: true },
            ]}
            rows={data.promptMetrics.map((p) => ({
              text: p.text,
              hits: `${p.hits} / ${p.outOf}`,
              visibility: p.visibility !== null ? `${p.visibility}%` : "-",
            }))}
          />
        ) : (
          <ReportEmpty text="No prompts tracked yet." />
        )}
      </ReportSection>

      {data.promptDetails.length > 0 && (
        <ReportSection
          title="Prompt-by-prompt detail"
          subtitle={
            hiddenPromptCount > 0
              ? `Full analytics for the first ${data.promptDetails.length} of ${data.promptDetailsTotalActive} tracked prompts`
              : "Full analytics for every tracked prompt"
          }
        >
          <div className="space-y-8">
            {data.promptDetails.map((p) => (
              <div key={p.id} className="break-before-page space-y-4 border-t border-line pt-6 first:border-t-0 first:pt-0">
                <h4 className="font-serif text-[21px] leading-snug text-text">“{p.text}”</h4>
                <PromptReportView metrics={p.metrics} brandNames={brandNames} competitorNames={competitorNames} />
              </div>
            ))}
          </div>
          {hiddenPromptCount > 0 && (
            <p className="mt-4 text-xs text-text-faint">
              {hiddenPromptCount} more prompt{hiddenPromptCount === 1 ? "" : "s"} not shown in full detail here - open its
              individual prompt report from the Reports page for its full analytics.
            </p>
          )}
        </ReportSection>
      )}
    </>
  );
}
