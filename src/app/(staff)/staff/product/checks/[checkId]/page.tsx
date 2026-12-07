import { ADMIN_BASE } from "@/server/staff/admin-path";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createServiceClient } from "@/server/supabase/service";
import { EmptyState, KpiCard, PageHeader, Panel, StatusPill } from "@/features/staff/components/ui";
import { CheckCircle2, Eye, Hash, Smile } from "lucide-react";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function StaffCheckDetailPage(props: { params: Promise<{ checkId: string }> }) {
  await requireStaffPage();
  const { checkId } = await props.params;
  const supabase = createServiceClient();

  const { data: check } = await supabase
    .from("checks")
    .select("id, prompt_id, engine_id, status, cost_usd, raw_response, error_message, run_at, completed_at, locale_country")
    .eq("id", checkId)
    .single();

  if (!check) notFound();

  const [{ data: prompt }, { data: result }] = await Promise.all([
    supabase.from("prompts").select("id, project_id, text").eq("id", check.prompt_id).single(),
    supabase
      .from("check_results")
      .select("mentioned, position, sentiment, citations, competitor_mentions, entity_confusion, visibility_score")
      .eq("check_id", checkId)
      .maybeSingle(),
  ]);

  const { data: project } = prompt
    ? await supabase.from("projects").select("id, org_id, brand_name").eq("id", prompt.project_id).single()
    : { data: null };

  const rawText = (check.raw_response as { text?: string } | null)?.text ?? null;

  const tone = check.status === "error" ? "red" : check.status === "success" ? "green" : check.status === "running" ? "blue" : "gray";
  const dtClass = "text-text-muted";
  const meta = (k: string, v: React.ReactNode) => (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className={dtClass}>{k}</dt>
      <dd className="min-w-0 text-right break-words text-text">{v}</dd>
    </div>
  );

  return (
    <div className="space-y-6">
      <Link href={`${ADMIN_BASE}/product/checks`} className="inline-flex items-center gap-1.5 text-[13px] text-text-muted transition-colors hover:text-text">
        <ArrowLeft className="h-3.5 w-3.5" />
        All checks
      </Link>

      <PageHeader
        title={`${check.engine_id.charAt(0).toUpperCase()}${check.engine_id.slice(1)} check`}
        description={
          project ? (
            <>
              <Link href={`${ADMIN_BASE}/organizations/${project.org_id}`} className="hover:underline">
                {project.brand_name}
              </Link>{" "}
              · {new Date(check.run_at).toLocaleString()}
            </>
          ) : (
            new Date(check.run_at).toLocaleString()
          )
        }
        meta={<StatusPill tone={tone}>{check.status}</StatusPill>}
      />

      {result && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Mentioned" value={result.mentioned ? "Yes" : "No"} icon={CheckCircle2} tone={result.mentioned ? "good" : "warn"} />
          <KpiCard label="Position" value={result.position ?? "-"} icon={Hash} />
          <KpiCard label="Sentiment" value={<span className="capitalize">{result.sentiment ?? "-"}</span>} icon={Smile} />
          <KpiCard label="Visibility score" value={result.visibility_score ?? "-"} icon={Eye} />
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Metadata">
          <dl className="divide-y divide-line text-[13.5px]">
            {meta("Cost", <span className="tabular-nums">{check.cost_usd ? `$${Number(check.cost_usd).toFixed(4)}` : "-"}</span>)}
            {meta("Locale", check.locale_country ?? "-")}
            {meta("Completed", check.completed_at ? new Date(check.completed_at).toLocaleString() : "-")}
            {check.error_message && meta("Error", <span className="text-red">{check.error_message}</span>)}
          </dl>
        </Panel>

        <Panel title="Prompt">
          <p className="text-[13.5px] leading-relaxed text-text">{prompt?.text ?? "-"}</p>
        </Panel>
      </div>

      {result && (Array.isArray(result.citations) || Array.isArray(result.competitor_mentions)) && (
        <Panel title="Extracted detail">
          {Array.isArray(result.citations) && result.citations.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold tracking-[0.08em] text-text-muted uppercase">Citations</p>
              <ul className="mt-2 space-y-1">
                {(result.citations as { url: string }[]).map((c, i) => (
                  <li key={i} className="truncate text-[12.5px] text-text-muted">
                    {c.url}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {Array.isArray(result.competitor_mentions) && result.competitor_mentions.length > 0 && (
            <div className="mt-4">
              <p className="text-[11px] font-semibold tracking-[0.08em] text-text-muted uppercase">Competitor mentions</p>
              <p className="mt-2 text-[12.5px] break-words text-text-muted">{JSON.stringify(result.competitor_mentions)}</p>
            </div>
          )}
          {!(Array.isArray(result.citations) && result.citations.length > 0) && !(Array.isArray(result.competitor_mentions) && result.competitor_mentions.length > 0) && (
            <EmptyState title="No citations or competitor mentions" />
          )}
        </Panel>
      )}

      <Panel title="Raw response">
        <pre className="max-h-[50vh] overflow-auto rounded-lg bg-canvas p-4 text-[12.5px] whitespace-pre-wrap text-text">{rawText ?? "No raw response stored."}</pre>
      </Panel>
    </div>
  );
}
