"use server";

import { userError } from "@/lib/user-error";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/server/supabase/server";
import { loadTemplates } from "@/server/prompts/templates-db";
import { ALL_PROMPT_CATEGORIES, categoryForText, TRIAL_TEMPLATE_LIMIT } from "@/lib/prompts/templates";
import { marketPhrase } from "@/config/countries";
import { LABEL_REASON_TEXT, isIntent, normalizeText, sanitizeLabel, sanitizeSuggestOptionsDetailed, type PromptIntent } from "@/lib/prompts/labels";
import { isEmptyProfile, suggestPrompts, type PromptSuggestion } from "@/server/prompts/suggest";
import { getSuggestSeeds } from "@/server/prompts/suggest-seeds";
import { ENGINE_META, TRIAL_ENGINE_IDS, type EngineId } from "@/config/engines";
import { displayModelName, effectiveTier } from "@/lib/engines/model-tiers";
import { shownTier } from "@/server/engines/shown-tier";
import { runCheck } from "@/server/engines/run-check";
import { getAppStaffUser } from "@/server/staff/staff";
import { llmCallAllowed, orgLlmAllowed, requireOrgMember, requireProjectAccess } from "@/server/auth/action-guards";

function basePath(orgId: string, projectId: string) {
  return `/orgs/${orgId}/projects/${projectId}`;
}

function normalizeWebsite(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
  return cleaned || null;
}

export async function addCompetitor(
  orgId: string,
  projectId: string,
  formData: FormData,
) {
  const name = String(formData.get("name") ?? "").trim().slice(0, 200);
  const website = normalizeWebsite(String(formData.get("website") ?? ""));
  const description = String(formData.get("description") ?? "").trim().slice(0, 140) || null;
  const supabase = await createClient();
  const path = `${basePath(orgId, projectId)}/competitors`;
  if (!name) redirect(`${path}?error=${encodeURIComponent("Enter a competitor name.")}`);

  const { error } = await supabase
    .from("competitors")
    .insert({ project_id: projectId, name, website, description });

  if (error) {
    redirect(`${path}?error=${encodeURIComponent(userError(error.message))}`);
  }

  revalidatePath(path);
}

export async function deleteCompetitor(
  orgId: string,
  projectId: string,
  competitorId: string,
) {
  const supabase = await createClient();
  await supabase.from("competitors").delete().eq("id", competitorId);
  revalidatePath(`${basePath(orgId, projectId)}/competitors`);
}

export async function addRelatedEntity(
  orgId: string,
  projectId: string,
  formData: FormData,
) {
  const name = String(formData.get("name") ?? "").trim();
  const relationship = String(formData.get("relationship") ?? "other");
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 140) || null;
  const supabase = await createClient();
  const path = `${basePath(orgId, projectId)}/entity-clarity`;

  const { error } = await supabase
    .from("brand_related_entities")
    .insert({ project_id: projectId, name, relationship, notes });

  if (error) {
    redirect(`${path}?error=${encodeURIComponent(userError(error.message))}`);
  }

  revalidatePath(path);
}

export async function deleteRelatedEntity(
  orgId: string,
  projectId: string,
  entityId: string,
) {
  const supabase = await createClient();
  await supabase.from("brand_related_entities").delete().eq("id", entityId);
  revalidatePath(`${basePath(orgId, projectId)}/entity-clarity`);
}

export type AddPromptResult = { ok: true; text: string } | { ok: false; error: string } | null;

/**
 * "Write your own" and template prompts. Returns the outcome instead of redirecting
 * so the add page can confirm it in place (used with useActionState).
 */
export async function addPrompt(
  orgId: string,
  projectId: string,
  _prev: AddPromptResult,
  formData: FormData,
): Promise<AddPromptResult> {
  const text = normalizeText(String(formData.get("text") ?? "")).slice(0, 300);
  if (!text) return { ok: false, error: "Write a question before adding it." };

  const supabase = await createClient();
  const path = `${basePath(orgId, projectId)}/prompts`;
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false, error: access.error };

  const { data: org } = await supabase
    .from("orgs")
    .select("plan")
    .eq("id", orgId)
    .single();

  const plan = org?.plan ?? "trial";
  const isTrial = plan === "trial";

  const { data: limits } = await supabase
    .from("plan_limits")
    .select("max_prompts")
    .eq("plan", plan)
    .single();

  const { data: orgProjects } = await supabase
    .from("projects")
    .select("id")
    .eq("org_id", orgId);

  const projectIds = (orgProjects ?? []).map((p) => p.id);

  const { count: promptCount } = await supabase
    .from("prompts")
    .select("id", { count: "exact", head: true })
    .in("project_id", projectIds);

  const effectiveLimit = isTrial
    ? Math.min(limits?.max_prompts ?? TRIAL_TEMPLATE_LIMIT, TRIAL_TEMPLATE_LIMIT)
    : limits?.max_prompts;

  if (effectiveLimit !== undefined && (promptCount ?? 0) >= effectiveLimit) {
    return {
      ok: false,
      error: isTrial
        ? `Trial workspaces are limited to ${TRIAL_TEMPLATE_LIMIT} template prompts. Upgrade to add more.`
        : `Your plan allows up to ${effectiveLimit} prompts across all brands. Upgrade to add more.`,
    };
  }

  const { data: existing } = await supabase
    .from("prompts")
    .select("id")
    .eq("project_id", projectId)
    .eq("text", text)
    .limit(1);
  if (existing && existing.length > 0) {
    return { ok: false, error: "You're already tracking this prompt for this brand." };
  }

  const { error } = await supabase
    .from("prompts")
    .insert({ project_id: projectId, text, category: categoryForText(text, await loadTemplates()) });

  if (error) return { ok: false, error: userError(error.message) };

  // The list, and the add page's own "slots available" count.
  revalidatePath(path);
  revalidatePath(`${path}/new`);
  return { ok: true, text };
}

/**
 * "Suggest prompts": buyer questions for chosen topics, a persona and an intent.
 * Paid plans only (trial prompts must come from the template library). Every call
 * is membership-checked, rate limited per user and stopped by the global spend cap.
 * Nothing is saved here; the customer picks which suggestions to add.
 */
export async function suggestPromptsByProfile(
  orgId: string,
  projectId: string,
  raw: { topics?: unknown; persona?: unknown; intent?: unknown; count?: unknown },
): Promise<{ ok: true; suggestions: PromptSuggestion[] } | { ok: false; error: string }> {
  const supabase = await createClient();
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false, error: access.error };

  const [{ data: org }, { data: project }] = await Promise.all([
    supabase.from("orgs").select("plan").eq("id", orgId).single(),
    supabase.from("projects").select("brand_name, domain, category, description, country").eq("id", projectId).single(),
  ]);
  if (!project) return { ok: false, error: "Brand not found" };
  if ((org?.plan ?? "trial") === "trial") {
    return { ok: false, error: "Suggested prompts are available on paid plans. Use the template library on the free trial." };
  }

  // A topic or persona we cannot use is reported, not silently dropped: the customer typed it and should know.
  const { opts, rejected } = sanitizeSuggestOptionsDetailed(raw);
  if (rejected.length > 0) {
    const r = rejected[0];
    return { ok: false, error: `The ${r.field} "${r.value}" ${LABEL_REASON_TEXT[r.reason]}.` };
  }
  // Nothing to write questions about: say what is missing instead of spending a call on a guess.
  if (isEmptyProfile({ category: project.category ?? "", description: project.description ?? "" }, opts)) {
    return { ok: false, error: "Add a category or description to this brand in Brand settings, or pick a topic, so we know what to write questions about." };
  }
  const orgGate = await orgLlmAllowed(orgId, "suggest-profile", 60);
  if (!orgGate.ok) return { ok: false, error: orgGate.error };
  const gate = await llmCallAllowed(access.userId, "suggest-profile", 20);
  if (!gate.ok) return { ok: false, error: gate.error };

  const { data: existingRows } = await supabase
    .from("prompts")
    .select("text")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(500);
  const existing = (existingRows ?? []).map((r) => r.text as string);

  // Optional idea source (off unless GOOGLE_SUGGEST=on). Returns [] on any problem.
  const seedTopic = opts.topics[0] || project.category || "";
  const seeds = seedTopic ? await getSuggestSeeds(seedTopic, { brandName: project.brand_name, market: project.country || "IN" }) : [];

  try {
    const { suggestions } = await suggestPrompts(
      {
        brandName: project.brand_name,
        domain: project.domain,
        category: project.category ?? "",
        description: project.description ?? "",
        market: marketPhrase(project.country || "IN"),
      },
      opts,
      existing,
      { seeds },
    );
    if (suggestions.length === 0) {
      return { ok: false, error: "We couldn't draft new prompts for that combination. Try a different topic or intent." };
    }
    return { ok: true, suggestions };
  } catch (err) {
    console.error("suggestPromptsByProfile failed:", err instanceof Error ? err.message : err);
    return { ok: false, error: "We couldn't draft prompts right now. Please try again in a moment." };
  }
}

export async function addSuggestedPrompts(
  orgId: string,
  projectId: string,
  prompts: { text: string; category: string; topic?: string | null; persona?: string | null; intent?: string | null }[],
) {
  const supabase = await createClient();
  const path = `${basePath(orgId, projectId)}/prompts`;
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) return { ok: false as const, error: access.error };

  const { data: org } = await supabase.from("orgs").select("plan").eq("id", orgId).single();
  const plan = org?.plan ?? "trial";

  const seen = new Set<string>();
  // Everything from the client is re-validated: the category must be one the table
  // accepts, and topic, persona and intent are cleaned or dropped.
  const cleaned = prompts
    .map((p) => ({
      text: normalizeText(String(p.text ?? "")).slice(0, 300),
      category: (ALL_PROMPT_CATEGORIES as readonly string[]).includes(p.category) ? p.category : null,
      topic: sanitizeLabel(p.topic),
      persona: sanitizeLabel(p.persona),
      intent: (isIntent(p.intent) ? p.intent : null) as PromptIntent | null,
    }))
    .filter((p) => p.text && !seen.has(p.text) && seen.add(p.text));

  if (cleaned.length === 0) {
    return { ok: false as const, error: "Select at least one prompt to add." };
  }

  const { data: limits } = await supabase.from("plan_limits").select("max_prompts").eq("plan", plan).single();
  const { data: orgProjects } = await supabase.from("projects").select("id").eq("org_id", orgId);
  const projectIds = (orgProjects ?? []).map((p) => p.id);
  const { count: promptCount } = await supabase
    .from("prompts")
    .select("id", { count: "exact", head: true })
    .in("project_id", projectIds);

  const effectiveLimit = limits?.max_prompts;
  const remaining =
    effectiveLimit !== undefined ? Math.max(0, effectiveLimit - (promptCount ?? 0)) : cleaned.length;
  const capped = cleaned.slice(0, remaining);

  if (capped.length === 0) {
    return {
      ok: false as const,
      error: `Your plan allows up to ${effectiveLimit} prompts across all brands. Upgrade to add more.`,
    };
  }

  // Topics are per brand: reuse an existing one (any casing) or create it.
  const topicIds = new Map<string, string>();
  const wanted = [...new Set(capped.map((p) => p.topic).filter((t): t is string => Boolean(t)))];
  if (wanted.length > 0) {
    const { data: known } = await supabase.from("topics").select("id, name").eq("project_id", projectId);
    for (const t of known ?? []) topicIds.set((t.name as string).toLowerCase(), t.id as string);
    const missing = wanted.filter((name) => !topicIds.has(name.toLowerCase()));
    if (missing.length > 0) {
      const { data: created } = await supabase
        .from("topics")
        .insert(missing.map((name) => ({ project_id: projectId, name })))
        .select("id, name");
      for (const t of created ?? []) topicIds.set((t.name as string).toLowerCase(), t.id as string);
    }
  }

  const { error } = await supabase.from("prompts").insert(
    capped.map((p) => ({
      project_id: projectId,
      text: p.text,
      category: p.category,
      is_active: true,
      intent: p.intent,
      persona: p.persona,
      topic_id: p.topic ? (topicIds.get(p.topic.toLowerCase()) ?? null) : null,
    })),
  );

  if (error) return { ok: false as const, error: userError(error.message) };

  revalidatePath(path);
  return { ok: true as const, count: capped.length, skipped: cleaned.length - capped.length };
}

export async function toggleActivePrompt(
  orgId: string,
  projectId: string,
  promptId: string,
  currentlyActive: boolean,
) {
  const supabase = await createClient();
  await supabase
    .from("prompts")
    .update({ is_active: !currentlyActive })
    .eq("id", promptId)
    .eq("project_id", projectId);
  revalidatePath(`${basePath(orgId, projectId)}/prompts`);
}

/**
 * Star or un-star a prompt as a priority prompt. Priority prompts are what a
 * Quick run checks. The cap per plan is enforced by a database trigger, whose
 * message (starting "plan_limit_priority:") is passed through so the screen
 * can offer an upgrade.
 */
export async function setPromptPriority(
  orgId: string,
  projectId: string,
  promptId: string,
  isPriority: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("prompts")
    .update({ is_priority: isPriority })
    .eq("id", promptId)
    .eq("project_id", projectId);
  if (error) return { ok: false, error: userError(error.message, "We couldn't update that prompt. Please try again in a moment.") };
  revalidatePath(`${basePath(orgId, projectId)}/prompts`);
  return { ok: true };
}

export async function deletePrompt(
  orgId: string,
  projectId: string,
  promptId: string,
) {
  const supabase = await createClient();
  await supabase.from("prompts").delete().eq("id", promptId);
  revalidatePath(`${basePath(orgId, projectId)}/prompts`);
}

export async function toggleEngine(
  orgId: string,
  projectId: string,
  engineId: string,
  currentlyEnabled: boolean,
) {
  const supabase = await createClient();
  const path = `${basePath(orgId, projectId)}/engines`;

  // The plan gates below read the org the client sent; make sure it owns the project.
  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) redirect(`${path}?error=${encodeURIComponent(access.error)}`);

  if (currentlyEnabled) {
    await supabase
      .from("project_engines")
      .delete()
      .eq("project_id", projectId)
      .eq("engine_id", engineId);
    revalidatePath(path);
    return;
  }

  const { data: org } = await supabase
    .from("orgs")
    .select("plan")
    .eq("id", orgId)
    .single();

  if ((org?.plan ?? "trial") === "trial" && !TRIAL_ENGINE_IDS.includes(engineId as EngineId)) {
    redirect(
      `${path}?error=${encodeURIComponent(
        "The free trial only includes ChatGPT. Upgrade to unlock the other engines.",
      )}`,
    );
  }

  const { data: limits } = await supabase
    .from("plan_limits")
    .select("max_engines_per_project")
    .eq("plan", org?.plan ?? "trial")
    .single();

  const { count: enabledCount } = await supabase
    .from("project_engines")
    .select("engine_id", { count: "exact", head: true })
    .eq("project_id", projectId);

  if (limits && (enabledCount ?? 0) >= limits.max_engines_per_project) {
    redirect(
      `${path}?error=${encodeURIComponent(
        `Your plan allows up to ${limits.max_engines_per_project} engines per brand.`,
      )}`,
    );
  }

  const { error } = await supabase
    .from("project_engines")
    .insert({ project_id: projectId, engine_id: engineId });

  if (error) {
    redirect(`${path}?error=${encodeURIComponent(userError(error.message))}`);
  }

  revalidatePath(path);
}

// A brand at its engine limit (e.g. trial's 1 engine) can't enable another,
// so this swaps one enabled engine for a different one in a single step
// instead of making the user disable first and briefly have nothing to check.
export async function switchEngine(orgId: string, projectId: string, fromEngineId: string, toEngineId: string) {
  const supabase = await createClient();
  const path = `${basePath(orgId, projectId)}/engines`;

  const access = await requireProjectAccess(supabase, orgId, projectId);
  if (!access.ok) redirect(`${path}?error=${encodeURIComponent(access.error)}`);

  const { data: org } = await supabase.from("orgs").select("plan").eq("id", orgId).single();
  if ((org?.plan ?? "trial") === "trial" && !TRIAL_ENGINE_IDS.includes(toEngineId as EngineId)) {
    redirect(
      `${path}?error=${encodeURIComponent(
        "The free trial only includes ChatGPT. Upgrade to unlock the other engines.",
      )}`,
    );
  }

  const { data: current } = await supabase
    .from("project_engines")
    .select("engine_id, model_tier")
    .eq("project_id", projectId);

  if ((current ?? []).some((pe) => pe.engine_id === toEngineId)) {
    revalidatePath(path);
    return;
  }

  const from = (current ?? []).find((pe) => pe.engine_id === fromEngineId);
  if (!from) {
    redirect(
      `${path}?error=${encodeURIComponent("That engine is no longer enabled for this brand. Refresh and try again.")}`,
    );
  }

  const { error: removeError } = await supabase
    .from("project_engines")
    .delete()
    .eq("project_id", projectId)
    .eq("engine_id", fromEngineId);
  if (removeError) {
    redirect(`${path}?error=${encodeURIComponent(userError(removeError.message))}`);
  }

  const { error: addError } = await supabase
    .from("project_engines")
    .insert({ project_id: projectId, engine_id: toEngineId });
  if (addError) {
    // Restore the original engine so the brand isn't left with nothing to check.
    await supabase
      .from("project_engines")
      .insert({ project_id: projectId, engine_id: fromEngineId, model_tier: from.model_tier });
    redirect(`${path}?error=${encodeURIComponent(userError(addError.message))}`);
  }

  revalidatePath(path);
}

export async function testEngineAvailability(
  orgId: string,
  engineId: string,
): Promise<{ ok: true; model: string; latencyMs: number } | { ok: false; error: string }> {
  // A real provider call, so: members only, known engine, a small hourly budget per user (staff are
  // exempt from the limit), and the global spend cap. The model is the one the workspace's plan runs.
  const supabase = await createClient();
  const access = await requireOrgMember(supabase, orgId);
  if (!access.ok) return { ok: false, error: access.error };
  if (!(engineId in ENGINE_META)) return { ok: false, error: "Unknown engine." };
  const { data: org } = await supabase.from("orgs").select("plan").eq("id", orgId).maybeSingle();
  const orgPlan = (org?.plan as string | undefined) ?? "trial";
  const tier = effectiveTier(orgPlan);
  if (!(await getAppStaffUser())) {
    // Only what the workspace's plan could actually run, so a trial cannot ping every engine for free.
    const orgGate = await orgLlmAllowed(orgId, "engine-test", 30);
    if (!orgGate.ok) return { ok: false, error: orgGate.error };
    const plan = orgGate.plan;
    if (plan === "trial" && !TRIAL_ENGINE_IDS.includes(engineId as EngineId)) return { ok: false, error: "The free trial only includes ChatGPT." };
    const { data: limits } = await supabase.from("plan_limits").select("allowed_engines").eq("plan", plan).maybeSingle();
    const allowed = limits?.allowed_engines as string[] | null | undefined;
    if (allowed && !allowed.includes(engineId)) return { ok: false, error: "Your plan doesn't include this engine. Upgrade to unlock it." };
    const gate = await llmCallAllowed(access.userId, "engine-test", 12);
    if (!gate.ok) return { ok: false, error: gate.error };
  }
  const startedAt = Date.now();
  try {
    // A throwaway ping, not a real check - not written to `checks`, not
    // billed against the org's usage, and using a fixed neutral locale since
    // it isn't testing anything brand-specific.
    await runCheck(engineId as EngineId, "Reply with only the word: ok", tier, {
      country: "US",
      language: "en",
      timezone: "UTC",
    });
    return { ok: true, model: displayModelName(engineId as EngineId, shownTier(orgPlan)), latencyMs: Date.now() - startedAt };
  } catch (err) {
    console.error("engine test failed:", err instanceof Error ? err.message : err);
    return { ok: false, error: "This engine isn't responding right now. Please try again in a few minutes." };
  }
}
