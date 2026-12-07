import { PrintLineChart } from "@/components/charts/print-line-chart";
import { FormattedResponse } from "@/components/answer/formatted-response";
import { ENGINE_META, type EngineId } from "@/config/engines";
import { ReportSection, ReportStatGrid, ReportTable, ReportEmpty } from "./report-ui";
import type { PromptDetailMetrics } from "@/lib/metrics/prompt-detail";

function pct(v: number | null): string {
  return v === null ? "-" : `${v}%`;
}

const SAMPLE_RUN_COUNT = 3;

export function PromptReportView({
  metrics,
  brandNames,
  competitorNames,
}: {
  metrics: PromptDetailMetrics;
  brandNames: string[];
  competitorNames: string[];
}) {
  if (metrics.runsCount === 0) {
    return (
      <ReportSection title="No runs yet">
        <ReportEmpty text="This prompt hasn't run any checks in the selected period yet." />
      </ReportSection>
    );
  }

  const sampleRuns = metrics.runs.filter((r) => r.rawText).slice(0, SAMPLE_RUN_COUNT);

  return (
    <>
      <ReportSection title="Key metrics">
        <ReportStatGrid
          stats={[
            { label: "Visibility score", value: pct(metrics.detectionRate) },
            { label: "Answer quality score", value: metrics.visibilityScore !== null ? String(metrics.visibilityScore) : "-" },
            { label: "Top 3 visibility", value: pct(metrics.top3Rate) },
            { label: "Avg position", value: metrics.avgPosition !== null ? String(metrics.avgPosition) : "-" },
            { label: "Total mentions", value: String(metrics.totalMentions) },
          ]}
        />
      </ReportSection>

      <ReportSection title="Visibility trend">
        {metrics.trend.length > 0 ? (
          <PrintLineChart
            dates={metrics.trend.map((t) => t.date)}
            series={[{ id: "visibility", label: "Visibility", color: "var(--color-signal)", values: metrics.trend.map((t) => t.value), emphasize: true }]}
            height={180}
          />
        ) : (
          <ReportEmpty text="No trend data for the selected period." />
        )}
      </ReportSection>

      <ReportSection title="Visibility per AI platform">
        {metrics.perEngine.length > 0 ? (
          <ReportTable
            columns={[
              { key: "label", label: "Platform" },
              { key: "sample", label: "Checks", align: "right" },
              { key: "visibility", label: "Visibility", align: "right", bar: true },
            ]}
            rows={metrics.perEngine.map((e) => ({ label: e.label, sample: e.sampleSize, visibility: `${e.visibility}%` }))}
          />
        ) : (
          <ReportEmpty text="No per-platform data for the selected period." />
        )}
      </ReportSection>

      <div className="grid gap-8 sm:grid-cols-2 print:grid-cols-2">
        <ReportSection title="Competitors on this prompt">
          {metrics.competitors.length > 0 ? (
            <ReportTable
              columns={[
                { key: "name", label: "Brand" },
                { key: "mentions", label: "Mentions", align: "right" },
              ]}
              rows={metrics.competitors.map((c) => ({ name: c.name, mentions: c.mentions }))}
            />
          ) : (
            <ReportEmpty text="No other brands found in responses." />
          )}
        </ReportSection>

        <ReportSection title="Cited domains">
          {metrics.citedDomains.length > 0 ? (
            <ReportTable
              columns={[
                { key: "domain", label: "Domain" },
                { key: "count", label: "Citations", align: "right" },
              ]}
              rows={metrics.citedDomains.map((d) => ({ domain: d.domain, count: d.count }))}
            />
          ) : (
            <ReportEmpty text="No citations found for this prompt." />
          )}
        </ReportSection>
      </div>

      <ReportSection
        title="Sample responses"
        subtitle={`${sampleRuns.length} of ${metrics.runsCount} runs shown, brand and competitor mentions highlighted`}
        breakBefore
      >
        {sampleRuns.length > 0 ? (
          <div className="space-y-5">
            {sampleRuns.map((run) => {
              const meta = run.engineId in ENGINE_META ? ENGINE_META[run.engineId as EngineId] : null;
              return (
                <div key={run.id} className="break-inside-avoid overflow-hidden rounded-[14px] border border-line">
                  <div className="flex items-center justify-between gap-3 border-b border-line bg-canvas/70 px-4 py-2.5 text-xs text-text-muted">
                    <span className="flex items-center gap-2 font-medium">
                      <span className="size-2 rounded-full" style={{ backgroundColor: meta?.colorVar }} />
                      {meta?.label ?? run.engineId} · {new Date(run.runAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </span>
                    <span
                      className={
                        run.mentioned
                          ? "rounded-full bg-signal-wash px-2 py-0.5 font-semibold text-signal-strong"
                          : "rounded-full bg-paper px-2 py-0.5 text-text-faint ring-1 ring-line"
                      }
                    >
                      {run.mentioned ? `Mentioned${run.position ? ` · #${run.position}` : ""}` : "Not mentioned"}
                    </span>
                  </div>
                  <div className="p-4">
                    <FormattedResponse text={run.rawText} brandNames={brandNames} competitorNames={competitorNames} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <ReportEmpty text="No response text stored for this prompt yet." />
        )}
      </ReportSection>
    </>
  );
}
