import { matchPathPrefix, scopedKey, urlHostAndPath } from "@/lib/brand-url";
import { ownCitationKeys } from "@/lib/metrics/own-keys";
import type { SupabaseClient } from "@supabase/supabase-js";
import { selectInChunks } from "@/lib/supabase/in-chunks";
import { isCompetitorMentioned } from "@/lib/competitor-mentions";

export type OpportunitySnippet = { engineId: string; text: string };
export type CitedDomain = { domain: string; count: number; owner: "brand" | "competitor" | "other" };

export type OpportunityEvidence = {
  promptId: string;
  promptText: string;
  brandName: string;
  competitorName: string;
  brandMentionRate: number;
  competitorMentionRate: number;
  competitorSnippets: OpportunitySnippet[];
  citedDomains: CitedDomain[];
};

function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
}

const MAX_SNIPPETS = 4;
const SNIPPET_CHARS = 500;

// Pulls exactly what actually happened on this prompt in the last
// `windowDays` - real response text where the competitor was mentioned, and
// real cited domains - so an LLM analysis has something concrete to reason
// from instead of inventing a plausible-sounding reason. Returns null when
// there's genuinely nothing to ground an analysis in, so the caller can be
// honest about that rather than asking the model to guess.
export async function gatherOpportunityEvidence(
  supabase: SupabaseClient,
  projectId: string,
  promptId: string,
  competitorName: string,
  brandMentionRate: number,
  competitorMentionRate: number,
  windowDays = 30,
): Promise<OpportunityEvidence | null> {
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString();

  const [{ data: prompt }, { data: project }, { data: competitor }, { data: domainAliasRows }] = await Promise.all([
    supabase.from("prompts").select("text").eq("id", promptId).single(),
    supabase.from("projects").select("brand_name, domain, brand_paths").eq("id", projectId).single(),
    supabase.from("competitors").select("website").eq("project_id", projectId).eq("name", competitorName).maybeSingle(),
    supabase.from("project_domain_aliases").select("domain").eq("project_id", projectId),
  ]);

  if (!prompt || !project) return null;

  const { data: checks } = await supabase
    .from("checks")
    .select("id, engine_id, raw_response")
    .eq("prompt_id", promptId)
    .eq("status", "success")
    .gte("run_at", since)
    .order("run_at", { ascending: false });

  const checkRows = checks ?? [];
  if (checkRows.length === 0) return null;

  const checkIds = checkRows.map((c) => c.id as string);
  // Chunked: a single .in() with hundreds of ids exceeds the URL limit.
  const results = await selectInChunks<{ check_id: string; competitor_mentions: unknown; citations: unknown }>(
    checkIds,
    (ids) => supabase.from("check_results").select("check_id, competitor_mentions, citations").in("check_id", ids),
  );

  const resultByCheckId = new Map(results.map((r) => [r.check_id as string, r]));

  // A brand scoped to part of a site ("/caprese") owns those pages, not the whole host: cited URLs under
  // them are keyed "host/path" so they are told apart from the parent site's other pages.
  const brandPaths = ((project.brand_paths as string[] | null) ?? []).filter((p) => typeof p === "string" && p.startsWith("/"));
  const ownHost = project.domain ? normalizeDomain(project.domain as string) : null;
  const ownDomains = ownCitationKeys(project.domain as string | null, (domainAliasRows ?? []).map((r) => r.domain as string), brandPaths);
  const citationKey = (url: string): string => {
    const hp = urlHostAndPath(url);
    if (!hp) return "";
    if (ownHost && brandPaths.length && (hp.host === ownHost || hp.host.endsWith(`.${ownHost}`))) {
      const prefix = matchPathPrefix(hp.path, brandPaths);
      if (prefix) return scopedKey(ownHost, prefix);
    }
    return hp.host;
  };
  const competitorDomain = competitor?.website ? normalizeDomain(competitor.website as string) : null;

  const snippets: OpportunitySnippet[] = [];
  const domainCounts = new Map<string, number>();

  for (const check of checkRows) {
    const result = resultByCheckId.get(check.id as string);
    if (!result) continue;

    const competitorMentions =
      (result.competitor_mentions as Record<string, boolean | { mentioned: boolean }> | null) ?? {};
    if (isCompetitorMentioned(competitorMentions[competitorName]) && snippets.length < MAX_SNIPPETS) {
      const text = (check.raw_response as { text?: string } | null)?.text ?? "";
      if (text.trim()) {
        snippets.push({ engineId: check.engine_id as string, text: text.slice(0, SNIPPET_CHARS) });
      }
    }

    const citations = (result.citations as { url: string }[] | null) ?? [];
    for (const c of citations) {
      const domain = citationKey(c.url ?? "");
      if (!domain) continue;
      domainCounts.set(domain, (domainCounts.get(domain) ?? 0) + 1);
    }
  }

  const citedDomains: CitedDomain[] = Array.from(domainCounts.entries())
    .map(([domain, count]) => ({
      domain,
      count,
      owner: (ownDomains.has(domain)
        ? "brand"
        : competitorDomain && domain === competitorDomain
          ? "competitor"
          : "other") as CitedDomain["owner"],
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  if (snippets.length === 0 && citedDomains.length === 0) return null;

  return {
    promptId,
    promptText: prompt.text,
    brandName: project.brand_name,
    competitorName,
    brandMentionRate,
    competitorMentionRate,
    competitorSnippets: snippets,
    citedDomains,
  };
}
