import Link from "next/link";
import { ArrowRight, Building2, Link2, MessageSquareText, Users } from "lucide-react";
import { getProjectContext } from "@/server/workspace/project-context";
import { addCompetitor, deleteCompetitor } from "../actions";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { EmptyState, ErrorBanner } from "@/components/ui/app-kit";
import { LogoMark } from "@/components/brand/logo";
import { BrandLogo, panelClass } from "@/features/dashboard/components/metric-bits";
import { AddCompetitorButton, RemoveCompetitorButton } from "@/features/dashboard/components/competitor-form-buttons";
import { hostOf } from "@/lib/host";

const inputClass =
  "h-11 w-full rounded-xl border border-line bg-canvas/60 pr-3.5 pl-10 text-sm text-text transition-colors placeholder:text-text-faint hover:border-text-faint/60 focus:border-text-faint focus:bg-paper focus:outline-none";

function Field({ icon: Icon, className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement> & { icon: React.ComponentType<{ className?: string }> }) {
  return (
    <div className={`relative ${className}`}>
      <Icon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-faint" />
      <input {...props} className={inputClass} />
    </div>
  );
}

export default async function CompetitorsPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { error } = await props.searchParams;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const { data: competitors } = await supabase
    .from("competitors")
    .select("id, name, website, description")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });

  const list = competitors ?? [];
  const addCompetitorHere = addCompetitor.bind(null, orgId, projectId);
  const base = `/orgs/${orgId}/projects/${projectId}`;

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="competitors"
      breadcrumbs={[
        { label: project.brand_name, href: base },
        { label: "Competitors" },
      ]}
      userEmail={user?.email ?? ""}
    >
      <div className="space-y-5">
        {/* Header band */}
        <div className="relative overflow-hidden rounded-2xl border border-line bg-[linear-gradient(120deg,var(--color-paper)_0%,var(--color-paper)_45%,#e9e9ee_100%)] dark:bg-[linear-gradient(120deg,var(--color-paper)_0%,var(--color-canvas)_100%)]">
          <LogoMark accent={false} className="pointer-events-none absolute right-24 -bottom-20 hidden h-64 w-auto text-text/[0.04] sm:block" />
          <div className="relative flex flex-wrap items-center justify-between gap-4 sm:gap-6 px-4 sm:px-6 py-6 sm:px-8 sm:py-7">
            <div className="min-w-0 max-w-3xl">
              <h1 className="font-display text-2xl sm:text-3xl leading-tight font-bold tracking-tight text-text">Competitors</h1>
              <p className="mt-1 text-sm text-text-muted">
                Named competitors show up in <span className="font-medium text-text">{project.brand_name}</span>&apos;s share-of-voice comparison. A
                few are usually found automatically when a brand is created, from its domain.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-text-muted">
                  <Users className="h-3.5 w-3.5" />
                  <span className="font-semibold text-text tabular-nums">{list.length}</span> tracked
                </span>
                <Link
                  href={`${base}/share-of-voice`}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-2.5 py-1 font-medium text-text-muted transition-colors hover:text-text"
                >
                  View share of voice
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
            <BrandLogo name={project.brand_name} domain={hostOf(project.domain)} size="lg" />
          </div>
        </div>

        {error && <ErrorBanner message={error} />}

        {/* Add form */}
        <div className={`${panelClass} p-4 sm:p-5`}>
          <form action={addCompetitorHere} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <Field icon={Building2} type="text" name="name" placeholder="Competitor name" required aria-label="Competitor name" />
            <Field icon={Link2} type="text" name="website" placeholder="Website (optional)" aria-label="Website" />
            <AddCompetitorButton />
            <Field
              icon={MessageSquareText}
              type="text"
              name="description"
              placeholder="What do they do? (optional)"
              maxLength={140}
              aria-label="Description"
              className="md:col-span-3"
            />
          </form>
        </div>

        {/* List */}
        <div className={`${panelClass} overflow-hidden`}>
          {list.length === 0 ? (
            <div className="p-4 sm:p-6">
              <EmptyState title="No competitors added" description="Add competitors to compare share of voice against them." />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {list.map((c) => {
                const remove = deleteCompetitor.bind(null, orgId, projectId, c.id);
                const site = hostOf(c.website);
                return (
                  <li key={c.id} className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-canvas/40 sm:px-5">
                    <BrandLogo name={c.name} domain={site} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-text">{c.name}</p>
                      {(site || c.description) && (
                        <p className="mt-0.5 truncate text-[13px] text-text-muted">
                          {site && (
                            <a href={`https://${site}`} target="_blank" rel="noopener noreferrer" className="hover:text-text hover:underline">
                              {site}
                            </a>
                          )}
                          {site && c.description && <span className="text-text-faint"> · </span>}
                          {c.description}
                        </p>
                      )}
                    </div>
                    <form action={remove}>
                      <RemoveCompetitorButton name={c.name} />
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </AppShell>
  );
}
