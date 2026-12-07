// TEMPORARY design preview (development only): the signed-in shell and the main brand views with fictional
// sample data, so they can be screenshotted without signing in. ?view=overview|visibility|sov|citations|
// prompts|runs, &dark=1 for the dark theme. Remove before shipping.
import { notFound } from "next/navigation";
import { AppShellFrame } from "@/features/workspace/components/shell/app-shell";
import { CreditsMeterCard } from "@/features/workspace/components/shell/credits-meter";
import { OverviewDashboard } from "@/features/dashboard/components/overview-dashboard";
import { VisibilityView } from "@/features/dashboard/components/visibility-view";
import { ShareOfVoiceView } from "@/features/dashboard/components/share-of-voice-view";
import { CitationsView } from "@/features/dashboard/components/citations-view";
import { PromptsView } from "@/features/dashboard/components/prompts-view";
import { RunHistoryList } from "@/features/runs/components/run-history-list";
import * as S from "../_sample/northwind";

const TITLES: Record<string, string> = {
  overview: "Overview",
  visibility: "Visibility",
  sov: "Share of Voice",
  citations: "Citations",
  prompts: "Prompts",
  runs: "Run History",
};

const PATHS: Record<string, string> = { sov: "share-of-voice" };

function View({ view }: { view: string }) {
  const common = { orgId: S.ORG.id, projectId: S.BRAND.id, brandName: S.BRAND.name };
  switch (view) {
    case "visibility":
      return (
        <VisibilityView
          {...common}
          domain={S.BRAND.domain}
          country={S.BRAND.country}
          promptsCount={8}
          days={30}
          windowOptions={[7, 30, 90]}
          metrics={S.VISIBILITY}
          comparison={S.COMPARISON}
        />
      );
    case "sov":
      return <ShareOfVoiceView {...common} competitorCount={4} domains={S.SOV_DOMAINS} days={30} windowOptions={[7, 30, 90]} previous={S.SOV_PREVIOUS} metrics={S.SOV} />;
    case "citations":
      return (
        <CitationsView
          {...common}
          domain={S.BRAND.domain}
          ownDomains={[S.BRAND.domain]}
          days={30}
          windowOptions={[7, 30, 90]}
          ownDomainDelta={2.4}
          metrics={S.CITATIONS}
        />
      );
    case "prompts":
      return (
        <PromptsView
          {...common}
          domain={S.BRAND.domain}
          metrics={S.PROMPTS_PAGE}
          enabledEngines={S.ENGINE_ROWS.filter((e) => e.enabled).map((e) => ({ id: e.id, label: e.label, colorVar: e.colorVar }))}
          isTrial={false}
          atLimit={false}
          effectiveLimit={150}
          orgPromptCount={8}
          windowDays={30}
        />
      );
    case "runs":
      return (
        <RunHistoryList
          runGroups={S.RUN_GROUPS}
          brandName={S.BRAND.name}
          brandNames={[S.BRAND.name]}
          competitorNames={["Pacer Athletics", "Stridewell"]}
          orgId={S.ORG.id}
          projectId={S.BRAND.id}
        />
      );
    default:
      return (
        <OverviewDashboard
          {...common}
          domain={S.BRAND.domain}
          country={S.BRAND.country}
          plan={S.ORG.plan}
          promptsCount={8}
          metrics={S.METRICS}
          dates={S.DATES}
          trendByEngine={S.TREND_BY_ENGINE}
          trendAll={S.TREND_ALL}
          extras={S.EXTRAS}
          trialDaysLeft={null}
          engineWidgetRows={S.ENGINE_ROWS}
          maxEngines={4}
          competitorCount={4}
          evaluations30d={236}
          sinceLastRun={{
            at: S.EXTRAS.lastCheckedAt!,
            lines: [
              "Visibility rose from 61% to 64%",
              "Now mentioned in “Best lightweight trail running shoes for beginners”",
              "Average position moved from #2.6 to #2.3",
              "New sources: runjournal.co",
              "Stridewell now appears in “Most durable running shoes under $150”",
            ],
          }}
          questions={S.METRICS.promptMetrics.slice(0, 3).map((p) => p.text)}
        />
      );
  }
}

export default async function Page(props: { searchParams: Promise<{ view?: string; dark?: string }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { view = "overview", dark } = await props.searchParams;
  return (
    <div className={dark === "1" ? "dark" : ""}>
      <AppShellFrame
        workspace={S.ORG}
        workspaces={S.WORKSPACES}
        activeBrandId={S.BRAND.id}
        brands={S.BRANDS}
        breadcrumbs={[{ label: S.BRAND.name, href: S.BASE }, ...(view === "overview" ? [] : [{ label: TITLES[view] ?? view }])]}
        userEmail={S.USER_EMAIL}
        trialDaysLeft={null}
        credits={<CreditsMeterCard orgId={S.ORG.id} data={S.CREDITS} />}
        currentPath={view === "overview" ? S.BASE : `${S.BASE}/${PATHS[view] ?? view}`}
      >
        <View view={view} />
      </AppShellFrame>
    </div>
  );
}
