import { ADMIN_BASE } from "@/server/staff/admin-path";
import { notFound } from "next/navigation";
import Link from "next/link";
import { createServiceClient } from "@/server/supabase/service";
import { Activity, Cpu, ListChecks, Users } from "lucide-react";
import { Avatar, BarList, EmptyState, KpiCard, PageHeader, Panel, StatusPill, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { Breadcrumbs, Pager, Tabs } from "@/features/staff/components/table-bits";
import { RevokeShareButton } from "./revoke-button";
import { requireStaffPage } from "@/server/staff/staff";
import { listNicheOptions } from "@/server/brand-index/data";
import { ProjectIndexPanel } from "../../brand-index/link-editors";

export const metadata = {
  robots: { index: false, follow: false },
};

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "profile", label: "Brand profile" },
  { key: "prompts", label: "Prompts" },
  { key: "engines", label: "Engines" },
  { key: "competitors", label: "Competitors" },
  { key: "checks", label: "Checks" },
  { key: "results", label: "Results" },
  { key: "reports", label: "Report shares" },
  { key: "opportunities", label: "Opportunities & plans" },
  { key: "brand-index", label: "Brand Index" },
];
const PAGE = 25;

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-text-muted">{k}</dt>
      <dd className="min-w-0 text-right break-words text-text">{v ?? "-"}</dd>
    </div>
  );
}

export default async function StaffProjectDetailPage(props: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ tab?: string; page?: string }>;
}) {
  await requireStaffPage();
  const { projectId } = await props.params;
  const { tab: tabParam, page: pageParam } = await props.searchParams;
  const tab = TABS.some((t) => t.key === tabParam) ? (tabParam as string) : "overview";
  const page = Math.max(1, Number(pageParam) || 1);
  const supabase = createServiceClient();

  const { data: project } = await supabase.from("projects").select("*").eq("id", projectId).maybeSingle();
  if (!project) notFound();

  const [{ data: org }, { data: prompts }, { data: engines }, { data: competitors }] = await Promise.all([
    supabase.from("orgs").select("id, name").eq("id", project.org_id).maybeSingle(),
    supabase.from("prompts").select("id, text, is_active, category, created_at").eq("project_id", projectId).order("created_at", { ascending: false }),
    supabase.from("project_engines").select("engine_id, enabled_at, model_tier").eq("project_id", projectId),
    supabase.from("competitors").select("id, name, website, description, created_at").eq("project_id", projectId).order("created_at", { ascending: false }),
  ]);

  const promptIds = (prompts ?? []).map((p) => p.id);
  const promptTextById = new Map((prompts ?? []).map((p) => [p.id, p.text]));

  let checkRows: { id: string; prompt_id: string; engine_id: string; status: string; cost_usd: number | null; run_at: string }[] = [];
  let checkTotal = 0;
  let lastCheckAt: string | null = null;
  if (promptIds.length && (tab === "checks" || tab === "overview")) {
    const size = tab === "checks" ? PAGE : 1;
    const from = tab === "checks" ? (page - 1) * PAGE : 0;
    const res = await supabase
      .from("checks")
      .select("id, prompt_id, engine_id, status, cost_usd, run_at", { count: "exact" })
      .in("prompt_id", promptIds)
      .order("run_at", { ascending: false })
      .range(from, from + size - 1);
    checkRows = res.data ?? [];
    checkTotal = res.count ?? 0;
    lastCheckAt = checkRows[0]?.run_at ?? null;
  }

  // Results tab: mention/position/sentiment across the project's 200 most recent checks, per engine.
  const resultsByEngine = new Map<string, { n: number; mentioned: number; posSum: number; posN: number; sentiments: Record<string, number> }>();
  if (tab === "results" && promptIds.length) {
    const { data: recent } = await supabase.from("checks").select("id, engine_id").in("prompt_id", promptIds).order("run_at", { ascending: false }).limit(200);
    const engineByCheck = new Map((recent ?? []).map((c) => [c.id, c.engine_id]));
    const ids = [...engineByCheck.keys()];
    const { data: results } = ids.length
      ? await supabase.from("check_results").select("check_id, mentioned, position, sentiment").in("check_id", ids)
      : { data: [] as { check_id: string; mentioned: boolean; position: number | null; sentiment: string | null }[] };
    for (const r of results ?? []) {
      const engine = engineByCheck.get(r.check_id);
      if (!engine) continue;
      const e = resultsByEngine.get(engine) ?? { n: 0, mentioned: 0, posSum: 0, posN: 0, sentiments: {} };
      e.n++;
      if (r.mentioned) e.mentioned++;
      if (r.position != null) {
        e.posSum += r.position;
        e.posN++;
      }
      if (r.sentiment) e.sentiments[r.sentiment] = (e.sentiments[r.sentiment] ?? 0) + 1;
      resultsByEngine.set(engine, e);
    }
  }

  const shares =
    tab === "reports"
      ? (await supabase.from("report_shares").select("id, token, window_days, created_at, revoked_at").eq("project_id", projectId).order("created_at", { ascending: false })).data ?? []
      : [];

  const analyses =
    tab === "opportunities" && promptIds.length
      ? (
          await supabase
            .from("opportunity_analyses")
            .select("id, prompt_id, competitor_name, summary, likely_reason, recommended_action, cost_usd, created_at")
            .in("prompt_id", promptIds)
            .order("created_at", { ascending: false })
            .limit(25)
        ).data ?? []
      : [];
  const plans =
    tab === "opportunities"
      ? (await supabase.from("improvement_plans").select("id, summary, actions, cost_usd, created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(10)).data ?? []
      : [];

  const base = `${ADMIN_BASE}/product/projects/${projectId}`;
  const activePrompts = (prompts ?? []).filter((p) => p.is_active).length;
  const aliases = (project.brand_aliases as string[] | null) ?? [];

  const statusTone = (s: string) => (s === "error" ? "red" : s === "success" ? "green" : s === "running" ? "blue" : "gray");
  const engineColor: Record<string, string> = { chatgpt: "var(--color-engine-chatgpt)", gemini: "var(--color-engine-gemini)", claude: "var(--color-engine-claude)", perplexity: "var(--color-engine-perplexity)", grok: "var(--color-engine-grok)" };

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs
          trail={[
            { label: "Projects", href: `${ADMIN_BASE}/product/projects` },
            ...(org ? [{ label: org.name, href: `${ADMIN_BASE}/organizations/${org.id}` }] : []),
            { label: project.brand_name },
          ]}
        />
        <div className="flex items-center gap-4">
          <Avatar name={project.brand_name} size={48} />
          <div className="min-w-0 flex-1">
            <PageHeader
              title={project.brand_name}
              description={
                <>
                  {project.domain ?? "no domain"} · <span className="font-mono text-[12px]">{project.id}</span> · created {new Date(project.created_at).toLocaleDateString()}
                </>
              }
              meta={
                <>
                  {project.country && <StatusPill tone="gray" dot={false}>{project.country}</StatusPill>}
                  {project.language && <StatusPill tone="gray" dot={false}>{String(project.language).toUpperCase()}</StatusPill>}
                </>
              }
            />
          </div>
        </div>
      </div>

      <Tabs tabs={TABS} active={tab} base={base} />

      {tab === "overview" && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Prompts" value={activePrompts} icon={ListChecks} hint={`of ${(prompts ?? []).length} total`} />
            <KpiCard label="Engines" value={(engines ?? []).length} icon={Cpu} />
            <KpiCard label="Competitors" value={(competitors ?? []).length} icon={Users} />
            <KpiCard label="Total checks" value={checkTotal} icon={Activity} hint={lastCheckAt ? `Last ${new Date(lastCheckAt).toLocaleDateString()}` : "never run"} />
          </div>
          <p className="text-[12.5px] text-text-faint">Last check: {lastCheckAt ? new Date(lastCheckAt).toLocaleString() : "never run"}</p>
        </div>
      )}

      {tab === "brand-index" && (
        <ProjectIndexPanel
          projectId={projectId}
          nicheId={project.index_niche_id ?? null}
          brandId={project.index_brand_id ?? null}
          niches={await listNicheOptions(supabase)}
          brands={
            project.index_niche_id
              ? ((await supabase.from("index_brands").select("id, name").eq("niche_id", project.index_niche_id).eq("active", true).order("name")).data ?? [])
              : []
          }
          nicheBase={`${ADMIN_BASE}/product/brand-index`}
        />
      )}

      {tab === "profile" && (
        <Panel title="Brand profile">
          <dl className="divide-y divide-line text-[13.5px]">
            <Row k="Brand name" v={project.brand_name} />
            <Row k="Domain" v={project.domain} />
            <Row k="Category" v={project.category} />
            <Row k="Description" v={project.description} />
            <Row k="Aliases" v={aliases.length ? aliases.join(", ") : null} />
            <Row k="Country" v={project.country} />
            <Row k="Language" v={project.language} />
            <Row k="Timezone" v={project.timezone} />
            <Row k="Check frequency" v="On demand (customer starts each run)" />
          </dl>
        </Panel>
      )}

      {tab === "prompts" && (
        <Panel title="Prompts" subtitle={`${activePrompts} active of ${(prompts ?? []).length}`} flush>
          {(prompts ?? []).length === 0 ? (
            <EmptyState title="No prompts" icon={ListChecks} />
          ) : (
            <ul className="divide-y divide-line">
              {(prompts ?? []).map((p) => (
                <li key={p.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 px-5 py-3 text-[13.5px]">
                  <span className="min-w-0 flex-1 text-text">{p.text}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-[12px] text-text-faint">{p.category ?? "no topic"}</span>
                    <StatusPill tone={p.is_active ? "green" : "gray"}>{p.is_active ? "Active" : "Paused"}</StatusPill>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {tab === "engines" && (
        <Panel title="Engines" flush>
          {(engines ?? []).length === 0 ? (
            <EmptyState title="No engines enabled" icon={Cpu} />
          ) : (
            <ul className="divide-y divide-line">
              {(engines ?? []).map((e) => (
                <li key={e.engine_id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[13.5px]">
                  <span className="flex items-center gap-2 text-text capitalize">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: engineColor[e.engine_id] ?? "var(--color-text-faint)" }} />
                    {e.engine_id}
                  </span>
                  <span className="text-text-muted">
                    tier: {e.model_tier ?? "plan default"} · enabled {new Date(e.enabled_at).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {tab === "competitors" && (
        <Panel title="Competitors" flush>
          {(competitors ?? []).length === 0 ? (
            <EmptyState title="No competitors tracked" icon={Users} />
          ) : (
            <ul className="divide-y divide-line">
              {(competitors ?? []).map((c) => (
                <li key={c.id} className="flex items-start gap-3 px-5 py-3 text-[13.5px]">
                  <Avatar name={c.name} size={30} />
                  <div className="min-w-0">
                    <p className="font-medium text-text">
                      {c.name} {c.website && <span className="font-normal text-text-faint">· {c.website}</span>}
                    </p>
                    {c.description && <p className="text-[12.5px] text-text-muted">{c.description}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {tab === "checks" && (
        <div className="space-y-4">
          <Panel title="Checks" subtitle={`${checkTotal} total`} flush>
            {checkRows.length === 0 ? (
              <EmptyState title="No checks run yet" icon={Activity} />
            ) : (
              <TableWrap>
                <table className={`${tableClass} min-w-[640px]`}>
                  <thead className={theadClass}>
                    <tr>
                      <th className={thClass}>Prompt</th>
                      <th className={thClass}>Engine</th>
                      <th className={thClass}>Status</th>
                      <th className={thClass}>Cost</th>
                      <th className={thClass}>Run</th>
                    </tr>
                  </thead>
                  <tbody className={tbodyClass}>
                    {checkRows.map((c) => (
                      <tr key={c.id} className={trClass}>
                        <td className={`${tdMutedClass} max-w-[280px] truncate`} title={promptTextById.get(c.prompt_id)}>
                          {promptTextById.get(c.prompt_id) ?? "-"}
                        </td>
                        <td className={tdClass}>
                          <span className="flex items-center gap-2 capitalize">
                            <span className="h-2 w-2 rounded-full" style={{ background: engineColor[c.engine_id] ?? "var(--color-text-faint)" }} />
                            {c.engine_id}
                          </span>
                        </td>
                        <td className={tdClass}>
                          <Link href={`${ADMIN_BASE}/product/checks/${c.id}`} className="hover:opacity-80">
                            <StatusPill tone={statusTone(c.status)}>{c.status}</StatusPill>
                          </Link>
                        </td>
                        <td className={`${tdMutedClass} tabular-nums`}>{c.cost_usd ? `$${Number(c.cost_usd).toFixed(4)}` : "-"}</td>
                        <td className={`${tdMutedClass} whitespace-nowrap`}>{new Date(c.run_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            )}
          </Panel>
          <Pager base={base} params={{ tab: "checks" }} page={page} totalPages={Math.max(1, Math.ceil(checkTotal / PAGE))} total={checkTotal} pageSize={PAGE} />
        </div>
      )}

      {tab === "results" && (
        <Panel title="Per engine" subtitle="Over the project's 200 most recent checks">
          {resultsByEngine.size === 0 ? (
            <EmptyState title="No extracted results yet" icon={Activity} />
          ) : (
            <div className="space-y-5">
              <BarList
                unit="%"
                rows={[...resultsByEngine.entries()].map(([engine, e]) => ({
                  label: <span className="capitalize">{engine}</span>,
                  value: Math.round((e.mentioned / e.n) * 100),
                  sub: `${e.mentioned}/${e.n} mentioned`,
                  color: engineColor[engine],
                }))}
              />
              <ul className="divide-y divide-line border-t border-line">
                {[...resultsByEngine.entries()].map(([engine, e]) => (
                  <li key={engine} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
                    <span className="text-text capitalize">{engine}</span>
                    <span className="text-text-muted tabular-nums">
                      {e.posN ? `avg position ${(e.posSum / e.posN).toFixed(1)}` : "no position data"}
                      {Object.keys(e.sentiments).length ? ` · ${Object.entries(e.sentiments).map(([s, n]) => `${s} ${n}`).join(", ")}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      )}

      {tab === "reports" && (
        <Panel title="Report shares" subtitle="Tokens are credentials and are never shown here, only status." flush>
          {shares.length === 0 ? (
            <EmptyState title="No share links created" />
          ) : (
            <ul className="divide-y divide-line">
              {shares.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[13.5px]">
                  <span className="text-text-muted">
                    …{s.token.slice(-4)} · {s.window_days}-day window · created {new Date(s.created_at).toLocaleDateString()}
                  </span>
                  {s.revoked_at ? (
                    <StatusPill tone="gray">Revoked {new Date(s.revoked_at).toLocaleDateString()}</StatusPill>
                  ) : (
                    <RevokeShareButton shareId={s.id} projectId={projectId} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {tab === "opportunities" && (
        <div className="space-y-5">
          <Panel title="Opportunity analyses" flush>
            {analyses.length === 0 ? (
              <EmptyState title="None generated" />
            ) : (
              <ul className="divide-y divide-line">
                {analyses.map((a) => (
                  <li key={a.id} className="px-5 py-3.5 text-[13px]">
                    <p className="font-medium text-text">
                      vs {a.competitor_name} <span className="font-normal text-text-faint">· {promptTextById.get(a.prompt_id) ?? ""}</span>
                    </p>
                    <p className="mt-1 text-text-muted">{a.summary}</p>
                    <p className="mt-1 text-text-faint">Likely reason: {a.likely_reason}</p>
                    <p className="text-text-faint">Recommended: {a.recommended_action}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Improvement plans" flush>
            {plans.length === 0 ? (
              <EmptyState title="None generated" />
            ) : (
              <ul className="divide-y divide-line">
                {plans.map((p) => (
                  <li key={p.id} className="px-5 py-3.5 text-[13px]">
                    <p className="text-text">{p.summary}</p>
                    <p className="mt-1 text-text-faint">
                      {Array.isArray(p.actions) ? p.actions.length : 0} actions · {new Date(p.created_at).toLocaleDateString()}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
