import { notFound } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import { readPlanExtrasFor } from "@/lib/billing/plan-extras";
import { OnboardingWizard } from "@/features/onboarding/components/onboarding-wizard";

export default async function NewBrandPage(props: {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ resume?: string }>;
}) {
  const { orgId } = await props.params;
  const { resume } = await props.searchParams;
  const supabase = await createClient();

  const { data: org } = await supabase.from("orgs").select("id, name, plan, billing_account_id").eq("id", orgId).single();
  if (!org) notFound();

  const [{ data: limits }, { data: projects }] = await Promise.all([
    supabase.from("plan_limits").select("max_projects").eq("plan", org.plan).single(),
    supabase
      .from("projects")
      .select("id, brand_name, domain, country, language, timezone, category, description, brand_aliases, brand_paths, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
  ]);

  const projectList = projects ?? [];
  const projectIds = projectList.map((p) => p.id);

  // A brand created by this wizard but abandoned before finishing every
  // step (e.g. a refresh mid-flow) would otherwise permanently lock a trial
  // user out of ever finishing it - the brand-count limit is already used up
  // by their own incomplete draft. The wizard always ends with an engine
  // selected, so zero project_engines rows is a strong "never finished"
  // signal - but on its own it's not safe: a real, long-since-onboarded
  // brand can also sit at zero engines if someone later disabled all of
  // them from Settings. Requiring zero checks too (its check history could
  // only exist post-onboarding) is what tells the two apart, so an
  // established brand never gets mistaken for an abandoned draft.
  const [{ data: promptRows }, { data: engineRows }] = projectIds.length
    ? await Promise.all([
        supabase.from("prompts").select("id, project_id").in("project_id", projectIds),
        supabase.from("project_engines").select("project_id").in("project_id", projectIds),
      ])
    : [{ data: [] as { id: string; project_id: string }[] }, { data: [] }];

  const promptIds = (promptRows ?? []).map((r) => r.id);
  const promptIdToProjectId = new Map((promptRows ?? []).map((r) => [r.id, r.project_id]));

  const { data: checkRows } = promptIds.length
    ? await supabase.from("checks").select("prompt_id").in("prompt_id", promptIds)
    : { data: [] as { prompt_id: string }[] };

  const projectsWithPrompts = new Set((promptRows ?? []).map((r) => r.project_id));
  const projectsWithEngines = new Set((engineRows ?? []).map((r) => r.project_id));
  const projectsWithChecks = new Set(
    (checkRows ?? []).map((r) => promptIdToProjectId.get(r.prompt_id)).filter((id): id is string => Boolean(id)),
  );
  const isResumable = (p: { id: string }) => !projectsWithEngines.has(p.id) && !projectsWithChecks.has(p.id);
  // "Continue setup" on the Brands page links here with ?resume=<id> so the
  // right draft opens when more than one is unfinished; otherwise fall back
  // to the most recent one.
  const resumable =
    (resume ? projectList.find((p) => p.id === resume && isResumable(p)) : undefined) ?? projectList.find(isResumable);
  const resumeStep = resumable && projectsWithPrompts.has(resumable.id) ? "engines" : "prompts";

  const perWorkspace = (await readPlanExtrasFor(supabase, org.plan)).max_projects_per_org ?? limits?.max_projects ?? null;
  const atLimit = Boolean(perWorkspace !== null && projectList.length >= perWorkspace && !resumable);

  // The very first brand on the account (no finished brand here or in any other workspace the same
  // person pays for) gets asked whether to run its first check straight away.
  const finishedHere = projectList.filter((p) => !isResumable(p)).length;
  const { data: siblingOrgs } = org.billing_account_id
    ? await supabase.from("orgs").select("id").eq("billing_account_id", org.billing_account_id).neq("id", orgId)
    : { data: [] as { id: string }[] };
  const siblingIds = (siblingOrgs ?? []).map((o) => o.id as string);
  const { count: brandsElsewhere } = siblingIds.length
    ? await supabase.from("projects").select("id", { count: "exact", head: true }).in("org_id", siblingIds)
    : { count: 0 };
  const firstBrand = finishedHere === 0 && (brandsElsewhere ?? 0) === 0;
  const singleBrand = projectList.length === 1 ? projectList[0] : null;

  // atLimit/resumeProject are only meaningful as of THIS request. Every
  // server action the wizard calls afterward (saving engines, running the
  // first check, ...) makes Next.js re-render this server component in the
  // background - if that recompute swapped which top-level element gets
  // returned here, the OnboardingWizard instance would unmount mid-flow and
  // lose all its state. Passing everything down as props to a component
  // that ALWAYS renders <OnboardingWizard/> avoids that: React keeps the
  // same component instance across the prop update, and the wizard itself
  // only consults these values once, at mount (see its useRef/useState
  // initializers), so a later recompute here can't yank the rug out.
  return (
    <OnboardingWizard
      orgId={orgId}
      plan={org.plan}
      atLimit={atLimit}
      maxProjects={perWorkspace ?? limits?.max_projects ?? 1}
      firstBrand={firstBrand}
      singleBrand={singleBrand ? { id: singleBrand.id, brandName: singleBrand.brand_name } : null}
      resumeProject={
        resumable
          ? {
              id: resumable.id,
              brandName: resumable.brand_name,
              domain: resumable.domain,
              country: resumable.country,
              language: resumable.language,
              timezone: resumable.timezone,
              category: resumable.category,
              description: resumable.description,
              aliases: resumable.brand_aliases ?? [],
              brandPaths: resumable.brand_paths ?? [],
              resumeStep,
            }
          : undefined
      }
    />
  );
}
