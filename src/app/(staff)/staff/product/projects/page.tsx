import { ADMIN_BASE } from "@/server/staff/admin-path";
import Link from "next/link";
import { createServiceClient } from "@/server/supabase/service";
import { selectInChunks } from "@/lib/supabase/in-chunks";
import { FolderKanban, Globe2, Layers, Search } from "lucide-react";
import { Avatar, EmptyState, KpiCard, PageHeader, Panel, TableWrap, tableClass, tbodyClass, tdClass, tdMutedClass, theadClass, thClass, trClass } from "@/features/staff/components/ui";
import { Pager, SortTh } from "@/features/staff/components/table-bits";
import { requireStaffPage } from "@/server/staff/staff";

export const metadata = {
  title: "Projects / Brands - Staff",
  robots: { index: false, follow: false },
};

const SORTS = ["brand_name", "country", "created_at"];
const PAGE_SIZE = 25;

export default async function StaffProjectsPage(props: {
  searchParams: Promise<{ q?: string; country?: string; engine?: string; sort?: string; dir?: string; page?: string }>;
}) {
  await requireStaffPage();
  const { q, country, engine, sort: sortParam, dir: dirParam, page: pageParam } = await props.searchParams;
  const sort = sortParam && SORTS.includes(sortParam) ? sortParam : "created_at";
  const dir: "asc" | "desc" = dirParam === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number(pageParam) || 1);
  const supabase = createServiceClient();

  // Engine filter resolves to a project-id set first (small: one row per enabled engine).
  let engineProjectIds: string[] | null = null;
  if (engine) {
    const { data } = await supabase.from("project_engines").select("project_id").eq("engine_id", engine);
    engineProjectIds = (data ?? []).map((r) => r.project_id);
  }

  let query = supabase
    .from("projects")
    .select("id, org_id, brand_name, domain, country, language, created_at", { count: "exact" })
    .order(sort, { ascending: dir === "asc" })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  const term = q?.trim().replace(/[,()%]/g, " ");
  if (term) query = query.or(`brand_name.ilike.%${term}%,domain.ilike.%${term}%`);
  if (country) query = query.eq("country", country.toUpperCase());
  if (engineProjectIds) query = query.in("id", engineProjectIds.length ? engineProjectIds : ["00000000-0000-0000-0000-000000000000"]);

  const { data: projects, count } = await query;
  const projectIds = (projects ?? []).map((p) => p.id);
  const orgIds = [...new Set((projects ?? []).map((p) => p.org_id))];

  const [{ data: orgs }, { data: engineRows }, promptRows] = await Promise.all([
    orgIds.length ? supabase.from("orgs").select("id, name").in("id", orgIds) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    projectIds.length ? supabase.from("project_engines").select("project_id, engine_id").in("project_id", projectIds) : Promise.resolve({ data: [] as { project_id: string; engine_id: string }[] }),
    selectInChunks<{ id: string; project_id: string }>(projectIds, (ids) => supabase.from("prompts").select("id, project_id").in("project_id", ids)),
  ]);

  const orgNameById = new Map((orgs ?? []).map((o) => [o.id, o.name]));
  const engineCount = new Map<string, number>();
  for (const e of engineRows ?? []) engineCount.set(e.project_id, (engineCount.get(e.project_id) ?? 0) + 1);
  const promptCount = new Map<string, number>();
  for (const p of promptRows) promptCount.set(p.project_id, (promptCount.get(p.project_id) ?? 0) + 1);

  const total = count ?? 0;
  const base = `${ADMIN_BASE}/product/projects`;
  const params = { q, country, engine, sort: sortParam, dir: dirParam };
  const ENGINES = ["chatgpt", "gemini", "claude", "perplexity", "grok"];

  const pageProjects = projects ?? [];
  const pageEngines = pageProjects.reduce((a, p) => a + (engineCount.get(p.id) ?? 0), 0);
  const pagePrompts = pageProjects.reduce((a, p) => a + (promptCount.get(p.id) ?? 0), 0);
  const countries = new Set(pageProjects.map((p) => p.country).filter(Boolean)).size;
  const filtered = Boolean(q || country || engine);
  const inputClass = "h-9 rounded-lg border border-line bg-paper px-3 text-[13px] text-text placeholder:text-text-faint";

  return (
    <div className="space-y-6">
      <PageHeader title="Projects / Brands" description="Every tracked brand, platform-wide." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label={filtered ? "Matching brands" : "Total brands"} value={total} icon={FolderKanban} />
        <KpiCard label="Prompts on this page" value={pagePrompts} icon={Search} hint={`${pageProjects.length} brands shown`} />
        <KpiCard label="Engine links on this page" value={pageEngines} icon={Layers} />
        <KpiCard label="Countries on this page" value={countries} icon={Globe2} />
      </div>

      <form className="flex flex-wrap items-center gap-2.5" action={base}>
        <input type="text" name="q" defaultValue={q} placeholder="Search brand or domain..." className={`${inputClass} min-w-[220px] flex-1`} />
        <input type="text" name="country" defaultValue={country} placeholder="Country (US)" maxLength={2} className={`${inputClass} w-28 uppercase placeholder:normal-case`} />
        <select name="engine" defaultValue={engine ?? ""} className={`${inputClass} px-2.5 capitalize`}>
          <option value="">Any engine</option>
          {ENGINES.map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>
        <button type="submit" className="h-9 rounded-lg bg-text px-4 text-[13px] font-medium text-paper hover:opacity-90">
          Apply
        </button>
        {filtered && (
          <Link href={base} className="text-[13px] text-text-muted hover:text-text">
            Clear
          </Link>
        )}
      </form>

      <Panel flush>
        <TableWrap>
          <table className={`${tableClass} min-w-[820px]`}>
            <thead className={theadClass}>
              <tr>
                <SortTh label="Brand" field="brand_name" base={base} params={params} sort={sort} dir={dir} className={thClass} />
                <th className={thClass}>Organisation</th>
                <SortTh label="Country" field="country" base={base} params={params} sort={sort} dir={dir} className={thClass} />
                <th className={thClass}>Language</th>
                <th className={thClass}>Engines</th>
                <th className={thClass}>Prompts</th>
                <SortTh label="Created" field="created_at" base={base} params={params} sort={sort} dir={dir} className={thClass} />
              </tr>
            </thead>
            <tbody className={tbodyClass}>
              {pageProjects.map((p) => (
                <tr key={p.id} className={trClass}>
                  <td className={tdClass}>
                    <div className="flex items-center gap-3">
                      <Avatar name={p.brand_name} size={32} />
                      <div className="min-w-0">
                        <Link href={`${base}/${p.id}`} className="block truncate font-medium text-text hover:underline">
                          {p.brand_name}
                        </Link>
                        <p className="truncate text-[12px] text-text-faint">{p.domain ?? "-"}</p>
                      </div>
                    </div>
                  </td>
                  <td className={tdClass}>
                    <Link href={`${ADMIN_BASE}/organizations/${p.org_id}`} className="text-text hover:underline">
                      {orgNameById.get(p.org_id) ?? p.org_id}
                    </Link>
                  </td>
                  <td className={tdMutedClass}>{p.country}</td>
                  <td className={`${tdMutedClass} uppercase`}>{p.language}</td>
                  <td className={`${tdClass} tabular-nums`}>{engineCount.get(p.id) ?? 0}</td>
                  <td className={`${tdClass} tabular-nums`}>{promptCount.get(p.id) ?? 0}</td>
                  <td className={`${tdMutedClass} whitespace-nowrap`}>{new Date(p.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pageProjects.length === 0 && <EmptyState title={filtered ? "No brands match these filters" : "No brands yet"} hint={filtered ? "Try clearing a filter or searching a different term." : "Brands appear here once customers add them."} icon={FolderKanban} />}
        </TableWrap>
      </Panel>
      <Pager base={base} params={params} page={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} total={total} pageSize={PAGE_SIZE} />
    </div>
  );
}
