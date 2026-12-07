import { Building2, FileWarning, Fingerprint, MessageSquareText, Quote } from "lucide-react";
import { getProjectContext } from "@/server/workspace/project-context";
import { getEntityClarityMetrics } from "@/lib/metrics/entity-clarity";
import { addRelatedEntity, deleteRelatedEntity } from "../actions";
import { AppShell } from "@/features/workspace/components/shell/app-shell";
import { Card, EmptyState, ErrorBanner } from "@/components/ui/app-kit";
import { panelClass } from "@/features/dashboard/components/metric-bits";
import { AddEntityButton, RemoveEntityButton } from "@/features/dashboard/components/entity-form-buttons";
import { ENGINE_META, type EngineId } from "@/config/engines";
import { EntityFactsCard } from "@/features/dashboard/components/entity-facts-card";
import { readEntityFacts } from "@/server/entity/facts";
import { refreshEntityFactsAction } from "./facts-actions";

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

const RELATIONSHIP_LABELS: Record<string, string> = {
  parent: "Parent company",
  subsidiary: "Subsidiary",
  jv_partner: "JV partner",
  licensor: "Licensor",
  licensee: "Licensee",
  former_name: "Former name",
  distributor: "Distributor",
  other: "Other",
};

export default async function EntityClarityPage(props: {
  params: Promise<{ orgId: string; projectId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { orgId, projectId } = await props.params;
  const { error } = await props.searchParams;
  const { supabase, user, org, project, workspaces } = await getProjectContext(orgId, projectId);

  const [metrics, entityFacts] = await Promise.all([getEntityClarityMetrics(supabase, projectId, 30), readEntityFacts(supabase, projectId)]);
  const refreshFacts = refreshEntityFactsAction.bind(null, orgId, projectId);
  const addEntityHere = addRelatedEntity.bind(null, orgId, projectId);
  const base = `/orgs/${orgId}/projects/${projectId}`;

  return (
    <AppShell
      workspace={org}
      workspaces={workspaces}
      activeBrandId={projectId}
      activeNav="entity-clarity"
      breadcrumbs={[
        { label: project.brand_name, href: base },
        { label: "Entity Clarity" },
      ]}
      userEmail={user?.email ?? ""}
    >
      <div className="space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-text">
            <Fingerprint className="h-5 w-5 text-text-faint" />
            Entity Clarity
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-text-muted">
            {project.brand_name} isn&apos;t a competitor to itself - but a parent company, JV partner, licensor, or former name can
            get credited by an AI response for something that&apos;s actually {project.brand_name}&apos;s own product or service. Add
            those related entities here to see when that happens.
          </p>
        </div>

        {error && <ErrorBanner message={error} />}

        <EntityFactsCard brandName={project.brand_name} facts={entityFacts} refresh={refreshFacts} />

        {/* Add form */}
        <div className={`${panelClass} p-4 sm:p-5`}>
          <form action={addEntityHere} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,180px)_auto]">
            <Field icon={Building2} type="text" name="name" placeholder="Entity name" required aria-label="Entity name" />
            <div className="relative">
              <select
                name="relationship"
                required
                aria-label="Relationship"
                defaultValue="jv_partner"
                className="h-11 w-full appearance-none rounded-xl border border-line bg-canvas/60 px-3.5 text-sm text-text transition-colors hover:border-text-faint/60 focus:border-text-faint focus:bg-paper focus:outline-none"
              >
                {Object.entries(RELATIONSHIP_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <AddEntityButton />
            <Field
              icon={MessageSquareText}
              type="text"
              name="notes"
              placeholder="Notes - e.g. how they're related (optional)"
              maxLength={140}
              aria-label="Notes"
              className="md:col-span-3"
            />
          </form>
        </div>

        {/* Configured entities */}
        <div className={`${panelClass} overflow-hidden`}>
          {metrics.entities.length === 0 ? (
            <div className="p-4 sm:p-6">
              <EmptyState
                title="No related entities added"
                description="Add a related entity above to start checking for brand confusion in AI responses."
              />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {metrics.entities.map((e) => {
                const remove = deleteRelatedEntity.bind(null, orgId, projectId, e.id);
                return (
                  <li key={e.id} className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-canvas/40 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-text">
                        {e.name}
                        <span className="ml-2 rounded-full border border-line bg-canvas px-2 py-0.5 text-[11px] font-medium text-text-muted">
                          {RELATIONSHIP_LABELS[e.relationship] ?? e.relationship}
                        </span>
                      </p>
                      {e.notes && <p className="mt-0.5 truncate text-[13px] text-text-muted">{e.notes}</p>}
                    </div>
                    <form action={remove}>
                      <RemoveEntityButton name={e.name} />
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Confusion instances */}
        <div>
          <h2 className="text-sm font-semibold text-text">Confusion found in the last 30 days</h2>
          <p className="mt-0.5 text-[13px] text-text-muted">
            {metrics.entities.length === 0
              ? "Add a related entity above - new checks after that will start looking for this."
              : metrics.checksAnalyzed === 0
                ? "No checks have run since these entities were added."
                : `Checked ${metrics.checksAnalyzed} response${metrics.checksAnalyzed === 1 ? "" : "s"} for conflation.`}
          </p>

          {metrics.entities.length > 0 && metrics.instances.length === 0 && metrics.checksAnalyzed > 0 && (
            <Card className="mt-3 p-4 sm:p-6">
              <EmptyState
                title="No conflation found"
                description="None of the analyzed responses appeared to credit a related entity for this brand's own product or service."
              />
            </Card>
          )}

          {metrics.instances.length > 0 && (
            <div className="mt-3 space-y-3">
              {metrics.instances.map((inst, i) => {
                const engineLabel = ENGINE_META[inst.engineId as EngineId]?.label ?? inst.engineId;
                return (
                  <Card key={i} className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-text-muted">
                      <span className="flex items-center gap-1.5 font-medium text-text">
                        <FileWarning className="h-3.5 w-3.5 text-amber" />
                        {inst.entityName}
                        <span className="rounded-full border border-line bg-canvas px-2 py-0.5 text-[11px] font-normal text-text-muted">
                          {RELATIONSHIP_LABELS[inst.relationship] ?? inst.relationship}
                        </span>
                      </span>
                      <span>
                        {engineLabel} · {new Date(inst.runAt).toLocaleDateString("en-US", { timeZone: "UTC" })}
                      </span>
                    </div>
                    <p className="mt-2 text-[13px] text-text-muted">
                      On: <span className="text-text">{inst.promptText}</span>
                    </p>
                    {inst.evidence && (
                      <p className="mt-2 flex gap-2 rounded-lg bg-canvas/60 p-3 text-[13px] text-text-muted italic">
                        <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-faint" />
                        &ldquo;{inst.evidence}&rdquo;
                      </p>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
