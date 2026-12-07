"use server";

import { normalizePathList, parseBrandUrl } from "@/lib/brand-url";
import { normalizeDomain as safeNormalizeDomain } from "@/server/readiness/net";
import { userError } from "@/lib/user-error";
import { createClient } from "@/server/supabase/server";
import { readPlanExtrasFor } from "@/lib/billing/plan-extras";
import { scrapeSiteMeta } from "@/server/onboarding/scrape";
import { countryFromDomain, draftBrandProfile, draftPromptCandidates, type BrandProfileDraft, type CompetitorDraft } from "@/server/onboarding/draft";
import { SUGGESTION_SELECT_LIMIT, ONBOARDING_CATEGORY } from "@/lib/prompts/templates";
import { dedupeSuggestions, suggestPrompts, type PromptSuggestion } from "@/server/prompts/suggest";
import {
  cleanOnboardingPrompts,
  defaultPersonas,
  defaultTopics,
  onboardingCalls,
  toOnboardingCandidates,
  type OnboardingCandidate,
} from "@/lib/prompts/onboarding-plan";
import { resolveTopicIds } from "@/lib/prompts/topics";
import { marketPhrase } from "@/config/countries";
import { defaultTimezoneForCountry } from "@/config/countries";
import { sortByEngineOrder, ENGINE_META, TRIAL_ENGINE_IDS, type EngineId } from "@/config/engines";
import { displayModelName, effectiveTier } from "@/lib/engines/model-tiers";
import { shownTier } from "@/server/engines/shown-tier";
import { llmCallAllowed, orgLlmAllowed, requireOrgMember, requireProjectAccess } from "@/server/auth/action-guards";
import { cleanProfile } from "@/lib/onboarding/flow";

function normalizeDomain(raw: string) {
  return safeNormalizeDomain(raw.trim().toLowerCase().replace(/^www\./, "").replace(/^https?:\/\/www\./, "https://"));
}

/** AI calls per workspace per day for onboarding drafts (several brands, Back and retry included). */
const ONBOARDING_LLM_PER_ORG_PER_DAY = 40;

/** The unaided, domain-only guess (no AI call), as draftBrandProfile returns when the AI draft fails. */
function domainOnlyProfile(domain: string, path = ""): BrandProfileDraft {
  const country = countryFromDomain(domain);
  // A brand inside a parent site is named by its page ("/caprese" -> "Caprese"), not by the parent's domain.
  const label = path.split("/").filter(Boolean).pop() ?? domain.split(".")[0] ?? domain;
  return {
    companyName: label.charAt(0).toUpperCase() + label.slice(1),
    category: "",
    description: "",
    country,
    language: "en",
    timezone: defaultTimezoneForCountry(country),
    aliases: [],
  };
}

export async function analyzeDomain(orgId: string, rawDomain: string) {
  const supabase = await createClient();
  const access = await requireOrgMember(supabase, orgId);
  if (!access.ok) return { ok: false as const, error: access.error };

  // Public hostnames only: this value is fetched server-side.
  // A brand can be one section of a larger site (vipbags.com/caprese): the host is fetched, the path scopes the brand.
  const parsed = parseBrandUrl(String(rawDomain ?? ""));
  const domain = parsed ? normalizeDomain(parsed.host) : null;
  if (!parsed || !domain) {
    return { ok: false as const, error: "Enter a valid domain, e.g. yourbrand.com" };
  }
  const paths = normalizePathList([parsed.path]);
  const path = paths[0] ?? ""

  // An ended or refused trial, a billing hold or the workspace's daily cap: no AI call. Onboarding still
  // works with the plain domain-only guess (aiGenerated: false), so the customer can fill it in by hand.
  const orgGate = await orgLlmAllowed(orgId, "onboarding", ONBOARDING_LLM_PER_ORG_PER_DAY);
  if (!orgGate.ok) return { ok: true as const, domain, paths, profile: domainOnlyProfile(domain, path), competitors: [] as CompetitorDraft[], aiGenerated: false };

  const gate = await llmCallAllowed(access.userId, "analyze", 20);
  if (!gate.ok) return { ok: false as const, error: gate.error };

  const scraped = await scrapeSiteMeta(domain, path);
  const { profile, competitors, aiGenerated } = await draftBrandProfile(domain, scraped, path);

  return { ok: true as const, domain, paths, profile, competitors, aiGenerated };
}

const MAX_COMPETITORS = 20;

// The wizard's list is user-editable now, so treat it as untrusted input:
// trim, cap lengths and count, drop rows without a usable domain, dedupe.
function cleanCompetitors(list: CompetitorDraft[]): CompetitorDraft[] {
  const seen = new Set<string>();
  const out: CompetitorDraft[] = [];
  for (const c of list ?? []) {
    const domain = String(c.domain ?? "").trim().toLowerCase().slice(0, 120);
    const name = String(c.name ?? "").trim().slice(0, 80);
    if (!domain || !name || seen.has(domain)) continue;
    seen.add(domain);
    out.push({ name, domain, description: String(c.description ?? "").trim().slice(0, 300) });
    if (out.length >= MAX_COMPETITORS) break;
  }
  return out;
}

export async function createDraftProject(
  orgId: string,
  domain: string,
  profile: BrandProfileDraft,
  competitors: CompetitorDraft[] = [],
  // Set when the user went Back to the profile step after the brand was
  // already created: update that brand instead of inserting a second one.
  existingProjectId?: string,
  // True once the user has added/removed a competitor themselves. Then the
  // list they see is the truth - including an empty one - instead of "none in
  // memory, keep whatever is saved" (which is only right for a resumed setup).
  replaceCompetitors = false,
  // Pages of the site that are this brand ("/caprese"), when it is not the whole site. Empty = the whole host.
  brandPaths: string[] = [],
) {
  const supabase = await createClient();
  const access = await requireOrgMember(supabase, orgId);
  if (!access.ok) return { ok: false as const, error: access.error };
  competitors = cleanCompetitors(competitors);
  // Lengths, control characters and duplicate aliases are settled here, not trusted from the form.
  profile = cleanProfile(profile);

  if (!profile.companyName) {
    return { ok: false as const, error: "Brand name can't be empty." };
  }

  const { data: org } = await supabase.from("orgs").select("plan").eq("id", orgId).single();
  const plan = org?.plan ?? "trial";

  const fields = {
    brand_name: profile.companyName,
    domain: domain || null,
    country: profile.country || "IN",
    language: profile.language || "en",
    timezone: profile.timezone || defaultTimezoneForCountry(profile.country || "IN"),
    category: profile.category || null,
    description: profile.description || null,
    brand_aliases: profile.aliases,
    brand_paths: normalizePathList(brandPaths),
  };

  const competitorRows = (projectId: string) =>
    competitors.map((c) => ({
      project_id: projectId,
      name: c.name,
      website: c.domain,
      description: c.description || null,
    }));

  if (existingProjectId) {
    const { data: updated, error } = await supabase
      .from("projects")
      .update(fields)
      .eq("id", existingProjectId)
      .eq("org_id", orgId)
      .select("id")
      .single();

    if (error || !updated) {
      return { ok: false as const, error: userError(error?.message ?? "", "Could not update brand") };
    }

    // Only replace competitors when this pass found some (e.g. the domain was
    // changed); a resumed setup has none in memory and must keep what's saved.
    if (competitors.length > 0 || replaceCompetitors) {
      const { error: clearError } = await supabase.from("competitors").delete().eq("project_id", existingProjectId);
      const { error: insertError } = clearError
        ? { error: clearError }
        : competitors.length === 0
          ? { error: null }
          : await supabase.from("competitors").insert(competitorRows(existingProjectId));
      if (insertError) {
        console.error(`Competitor refresh failed for project ${existingProjectId}:`, insertError);
      }
    }

    return { ok: true as const, projectId: existingProjectId, plan };
  }

  const [{ data: limits }, { count: projectCount }] = await Promise.all([
    supabase.from("plan_limits").select("max_projects").eq("plan", plan).single(),
    supabase.from("projects").select("id", { count: "exact", head: true }).eq("org_id", orgId),
  ]);

  // Each workspace tracks one brand (Agency: no per-workspace cap). The account-wide total is checked
  // by the database trigger, which also covers the brands in the person's other workspaces.
  const perWorkspace = (await readPlanExtrasFor(supabase, plan)).max_projects_per_org ?? limits?.max_projects ?? null;
  if (perWorkspace !== null && (projectCount ?? 0) >= perWorkspace) {
    return {
      ok: false as const,
      error:
        perWorkspace === 1
          ? "Each workspace tracks one brand. Create another workspace to track another brand or competitor."
          : `This workspace already tracks ${perWorkspace} brands.`,
    };
  }

  const { data: project, error } = await supabase
    .from("projects")
    .insert({ org_id: orgId, ...fields })
    .select("id")
    .single();

  if (error || !project) {
    return { ok: false as const, error: userError(error?.message ?? "", "Could not create brand") };
  }

  // Best-effort: the brand exists either way, so a competitor insert failure
  // should never take the whole onboarding step down with it.
  if (competitors.length > 0) {
    const { error: competitorError } = await supabase.from("competitors").insert(competitorRows(project.id));
    if (competitorError) {
      console.error(`Auto-discovered competitor insert failed for project ${project.id}:`, competitorError);
    }
  }

  return { ok: true as const, projectId: project.id as string, plan };
}

export async function generatePromptCandidates(orgId: string, projectId: string) {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false as const, error: access.error };
  const gate = await llmCallAllowed(access.userId, "prompts", 30);
  if (!gate.ok) return { ok: false as const, error: gate.error };

  const [{ data: project }, { data: org }] = await Promise.all([
    supabase.from("projects").select("brand_name, domain, category, description, country").eq("id", projectId).single(),
    supabase.from("orgs").select("plan").eq("id", orgId).single(),
  ]);

  if (!project) return { ok: false as const, error: "Brand not found" };

  // An ended or refused trial, a billing hold or the workspace's daily cap: no AI call, only the
  // plain template suggestions ("trial" makes draftPromptCandidates skip its AI path).
  const orgGate = await orgLlmAllowed(orgId, "onboarding", ONBOARDING_LLM_PER_ORG_PER_DAY);
  if (!orgGate.ok) {
    const templated = await draftPromptCandidates("trial", {
      companyName: project.brand_name,
      domain: project.domain ?? null,
      category: project.category ?? "",
      description: project.description ?? "",
      country: project.country,
    });
    return { ok: true as const, ...templated, candidates: templated.candidates.map((c) => ({ text: c.text, category: c.category, topic: null, persona: null, intent: null })) };
  }

  // First choice: buyer questions written for the brand's topics, two personas and a
  // mix of intents, framed for its market. A few small calls run side by side; any that
  // fail are skipped, and if nothing usable comes back the older draft below is used.
  // With no category there is nothing to anchor the questions to and the model would invent one, so an empty
  // category goes straight to the plain templates below.
  const hasCategory = Boolean((project.category ?? "").trim());
  const suggested = hasCategory
    ? await draftOnboardingSuggestions(supabase, projectId, {
        brandName: project.brand_name,
        domain: project.domain ?? null,
        category: project.category ?? "",
        description: project.description ?? "",
        country: project.country || "IN",
      })
    : [];
  if (suggested.length > 0) {
    return {
      ok: true as const,
      candidates: suggested as OnboardingCandidate[],
      isTemplateBased: false,
      maxSelectable: SUGGESTION_SELECT_LIMIT,
    };
  }

  const result = await draftPromptCandidates(org?.plan ?? "trial", {
    companyName: project.brand_name,
    domain: project.domain ?? null,
    category: project.category ?? "",
    description: project.description ?? "",
    country: project.country,
  });

  const candidates: OnboardingCandidate[] = result.candidates.map((c) => ({
    text: c.text,
    category: c.category,
    topic: null,
    persona: null,
    intent: null,
  }));
  return { ok: true as const, ...result, candidates };
}

async function draftOnboardingSuggestions(
  supabase: Awaited<ReturnType<typeof createClient>>,
  projectId: string,
  p: { brandName: string; domain: string | null; category: string; description: string; country: string },
): Promise<OnboardingCandidate[]> {
  try {
    const { data: existingRows } = await supabase.from("prompts").select("text").eq("project_id", projectId).limit(200);
    // Prompts saved earlier in onboarding are replaced on save, so they must not block a re-draft.
    const { data: onboardingRows } = await supabase
      .from("prompts")
      .select("text")
      .eq("project_id", projectId)
      .eq("category", ONBOARDING_CATEGORY)
      .limit(200);
    const replaced = new Set((onboardingRows ?? []).map((r) => r.text as string));
    const existing = (existingRows ?? []).map((r) => r.text as string).filter((t) => !replaced.has(t));

    const profile = {
      brandName: p.brandName,
      domain: p.domain,
      category: p.category,
      description: p.description,
      market: marketPhrase(p.country),
    };
    const topics = defaultTopics(p.category);
    const calls = onboardingCalls(p.country, defaultPersonas(p.category, p.description));

    const settled = await Promise.allSettled(
      calls.map((c) => suggestPrompts(profile, { topics, persona: c.persona, intent: c.intent, count: c.count }, existing)),
    );
    const merged: PromptSuggestion[] = [];
    for (const r of settled) {
      if (r.status === "fulfilled") merged.push(...r.value.suggestions);
    }
    return toOnboardingCandidates(dedupeSuggestions(merged, existing));
  } catch (err) {
    console.error("onboarding suggestions failed:", err instanceof Error ? err.message : err);
    return [];
  }
}

export async function saveSelectedPrompts(
  orgId: string,
  projectId: string,
  prompts: { text: string; category: string | null; topic?: string | null; persona?: string | null; intent?: string | null }[],
) {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false as const, error: access.error };
  const { data: org } = await supabase.from("orgs").select("plan").eq("id", orgId).single();
  const plan = org?.plan ?? "trial";

  const cleaned = cleanOnboardingPrompts(prompts);
  const capped = cleaned.slice(0, SUGGESTION_SELECT_LIMIT);

  // Free workspaces may write their own questions too (the Prompts page
  // already allows it); the plan's prompt limit is what bounds them.
  if (capped.some((p) => p.text.length < 8)) {
    return { ok: false as const, error: "Each prompt should be a full question or sentence." };
  }

  if (capped.length === 0) {
    return { ok: false as const, error: "Select at least one prompt to run your first check." };
  }

  // Onboarding can be revisited with Back: replace the prompts saved earlier
  // in onboarding for this brand instead of adding duplicates. The old ones are
  // read first so the limit can be checked BEFORE anything is deleted, and so a
  // failure further down can put them back instead of leaving the brand empty.
  const { data: previous, error: readError } = await supabase
    .from("prompts")
    .select("*")
    .eq("project_id", projectId)
    .eq("category", ONBOARDING_CATEGORY);
  if (readError) return { ok: false as const, error: userError(readError.message) };
  const previousRows = previous ?? [];

  const { data: limits } = await supabase.from("plan_limits").select("max_prompts").eq("plan", plan).single();
  if (limits) {
    const { data: orgProjects } = await supabase.from("projects").select("id").eq("org_id", orgId);
    const projectIds = (orgProjects ?? []).map((p) => p.id);
    const { count: existingCount } = await supabase
      .from("prompts")
      .select("id", { count: "exact", head: true })
      .in("project_id", projectIds);

    // The prompts about to be replaced don't count against the plan.
    const kept = Math.max(0, (existingCount ?? 0) - previousRows.length);
    if (kept + capped.length > limits.max_prompts) {
      return {
        ok: false as const,
        error: `Your plan allows up to ${limits.max_prompts} prompts across all brands.`,
      };
    }
  }

  if (previousRows.length > 0) {
    const { error: clearError } = await supabase
      .from("prompts")
      .delete()
      .eq("project_id", projectId)
      .eq("category", ONBOARDING_CATEGORY);
    if (clearError) return { ok: false as const, error: userError(clearError.message) };
  }

  // The topic each candidate was drafted around (Recommendation, Comparison,
  // …) only served to vary the generation angle - every prompt saved here
  // came from the onboarding wizard, so it's stamped with that as its
  // category rather than the topic, keeping onboarding-created prompts
  // grouped together on the Prompts page.
  let topicIds = new Map<string, string>();
  try {
    topicIds = await resolveTopicIds(supabase, projectId, capped.map((p) => p.topic).filter((t): t is string => Boolean(t)));
  } catch {
    // Topics are a nicety; the prompts still save without them.
  }
  const { error } = await supabase.from("prompts").insert(
    capped.map((p) => ({
      project_id: projectId,
      text: p.text,
      category: ONBOARDING_CATEGORY,
      topic_id: p.topic ? (topicIds.get(p.topic.toLowerCase()) ?? null) : null,
      persona: p.persona,
      intent: p.intent,
      is_active: true,
    })),
  );

  if (error) {
    // Best effort: put back what was there so a failed save never leaves the brand with no prompts.
    if (previousRows.length > 0) {
      const { error: restoreError } = await supabase.from("prompts").insert(previousRows);
      if (restoreError) console.error(`Could not restore onboarding prompts for project ${projectId}:`, restoreError.message);
    }
    return { ok: false as const, error: userError(error.message) };
  }

  return { ok: true as const, count: capped.length };
}

export async function getEngineOptions(orgId: string) {
  const supabase = await createClient();
  const access = await requireOrgMember(supabase, orgId);
  if (!access.ok) throw new Error(access.error);
  const [{ data: org }, { data: engines }] = await Promise.all([
    supabase.from("orgs").select("plan").eq("id", orgId).single(),
    supabase.from("engines").select("id, display_name").eq("is_active", true),
  ]);

  const plan = org?.plan ?? "trial";
  const { data: limits } = await supabase
    .from("plan_limits")
    .select("max_engines_per_project")
    .eq("plan", plan)
    .single();

  const tier = effectiveTier(plan);
  const ordered = sortByEngineOrder(engines ?? []);

  return {
    plan,
    // Plans reserve a slot for an engine that is not live yet (Google AI Mode); only count what can be picked.
    maxEngines: Math.min(limits?.max_engines_per_project ?? 1, ordered.length),
    tier,
    engines: ordered.map((e) => {
      const id = e.id as EngineId;
      return {
        id: e.id,
        label: ENGINE_META[id]?.label ?? e.display_name,
        colorVar: ENGINE_META[id]?.colorVar ?? "currentColor",
        model: displayModelName(id, shownTier(plan)),
        upgradedModel: displayModelName(id, shownTier(plan)),
        locked: plan === "trial" && !TRIAL_ENGINE_IDS.includes(e.id as EngineId),
      };
    }),
  };
}

export async function saveSelectedEngines(orgId: string, projectId: string, engineIds: string[]) {
  const supabase = await createClient();
  // The plan below is read from orgId, so it must be the org that owns this brand.
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false as const, error: access.error };
  const { data: org } = await supabase.from("orgs").select("plan").eq("id", orgId).single();
  const plan = org?.plan ?? "trial";
  const { data: limits } = await supabase
    .from("plan_limits")
    .select("max_engines_per_project")
    .eq("plan", plan)
    .single();

  const isTrial = plan === "trial";
  const cleaned = Array.from(new Set(engineIds));

  if (isTrial && cleaned.some((id) => !TRIAL_ENGINE_IDS.includes(id as EngineId))) {
    return { ok: false as const, error: "The free trial only includes ChatGPT." };
  }

  const max = limits?.max_engines_per_project ?? 1;
  if (cleaned.length === 0) {
    return { ok: false as const, error: "Choose at least one AI engine to check." };
  }
  if (cleaned.length > max) {
    return { ok: false as const, error: `Your plan allows up to ${max} engine(s) per brand.` };
  }

  // Replace, don't append: stepping back through the wizard and saving again
  // must set the selection, not collide with the rows from the first pass.
  const { data: previous } = await supabase.from("project_engines").select("*").eq("project_id", projectId);
  const { error: clearError } = await supabase.from("project_engines").delete().eq("project_id", projectId);
  if (clearError) return { ok: false as const, error: userError(clearError.message) };
  const { error } = await supabase
    .from("project_engines")
    .insert(cleaned.map((engine_id) => ({ project_id: projectId, engine_id })));

  if (error) {
    // Put the earlier selection back, so a failed save doesn't leave the brand with no engines.
    if (previous && previous.length > 0) {
      const { error: restoreError } = await supabase.from("project_engines").insert(previous);
      if (restoreError) console.error(`Could not restore engines for project ${projectId}:`, restoreError.message);
    }
    return { ok: false as const, error: userError(error.message) };
  }

  return { ok: true as const };
}
