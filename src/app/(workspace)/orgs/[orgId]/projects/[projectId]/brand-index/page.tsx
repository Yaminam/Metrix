import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { BrandIndexView } from "@/features/dashboard/components/brand-index-view";
import { getProjectContext } from "@/server/workspace/project-context";
import { createServiceClient } from "@/server/supabase/service";
import { indexAccess, redactForAccess } from "@/lib/brand-index/access";
import { loadPublishedIndex, marketLabel } from "@/server/brand-index/data";
import { methodologyNotes } from "@/server/brand-index/methodology";

export const metadata = { title: "Brand Index", robots: { index: false } };

export default async function BrandIndexPage(props: { params: Promise<{ orgId: string; projectId: string }> }) {
  const { orgId, projectId } = await props.params;
  // Membership is checked here (it 404s otherwise) and the project is read as the signed-in user; the Brand Index
  // tables have no browser access, so they are read with the service role.
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);
  const { data: row } = await supabase.from("projects").select("index_niche_id, index_brand_id").eq("id", projectId).maybeSingle();
  const nicheId: string | null = row?.index_niche_id ?? null;
  const db = createServiceClient();
  const published = nicheId ? await loadPublishedIndex(db, nicheId, row?.index_brand_id ?? null) : null;
  // Only what the plan may see is rendered: locked panels are blurred in the browser, not hidden.
  const access = indexAccess(org.plan);
  const shown = published ? redactForAccess(published.niche, published.myBrand, access) : null;
  const { data: pending } =
    nicheId && !published ? await db.from("index_niches").select("sector, industry, name, market, question_version").eq("id", nicheId).maybeSingle() : { data: null };

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="brand-index"
      breadcrumbs={[{ label: project.brand_name, href: `/orgs/${orgId}/projects/${projectId}` }, { label: "Brand Index" }]}
      userEmail={user?.email ?? ""}
    >
      <BrandIndexView
        orgId={orgId}
        brandName={project.brand_name}
        rankedAs={shown?.rankedAs ?? null}
        niche={shown?.niche ?? null}
        pending={pending ? { ...pending, market: marketLabel(pending.market), questionVersion: pending.question_version } : null}
        access={access}
        notes={shown ? methodologyNotes(shown.niche, shown.niche.answers ?? 0) : []}
      />
    </AppShell>
  );
}
