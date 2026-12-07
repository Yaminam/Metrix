import type { RealMetrics } from "@/lib/metrics/real-metrics";
import type { RankingRow } from "@/lib/metrics/ranking";
import type { ReadinessReport } from "@/server/readiness/check";
import { planExtrasDefault } from "@/lib/billing/plan-extras";

/**
 * "What you do better": a scorecard of what the brand already does well, from its own data. Every area
 * is always listed with a plain-words status, what it means, how it is measured and what would turn it
 * into a strength, so the page explains itself even when there is little data yet. Pure, for tests.
 */

export type StrengthGroup = "Showing up in AI answers" | "How AI talks about you" | "Your prompts" | "Sources" | "Your website (SEO & GEO)" | "Setup";
export type StrengthStatus = "strong" | "building" | "not-yet" | "not-checked";

export type Strength = {
  id: string;
  group: StrengthGroup;
  status: StrengthStatus;
  title: string;
  /** The number, e.g. "64%", with what it is out of. */
  stat?: string;
  statLabel?: string;
  /** 0-100 fill for the progress bar under the number, when the stat is a share. */
  meter?: number;
  /** One sentence: what this is, in plain words. */
  meaning: string;
  /** One sentence: how we worked it out. */
  measure: string;
  /** What this result says about the brand right now. */
  verdict: string;
  /** What would make it a strength (shown unless it already is one). */
  tip?: string;
  items?: { label: string; value?: string }[];
};

export type StrengthsInput = {
  brandName: string;
  metrics: RealMetrics;
  ranking: RankingRow[];
  readiness: ReadinessReport | null;
  visibility: { current: number | null; previous: number | null };
  /** Domains cited in answers that named the brand, with how often. */
  mentionSources: { domain: string; citations: number }[];
  setup: { hasDomain: boolean; hasCategory: boolean; hasDescription: boolean; aliases: number; prompts: number; engines: number; competitors: number };
  windowDays: number;
};

export const GROUP_ORDER: StrengthGroup[] = ["Showing up in AI answers", "How AI talks about you", "Your prompts", "Sources", "Your website (SEO & GEO)", "Setup"];

export const STATUS_LABEL: Record<StrengthStatus, string> = {
  strong: "Strong",
  building: "Getting there",
  "not-yet": "Not yet",
  "not-checked": "Not checked",
};

/** Minimum answers before a rate means anything. */
const MIN_ANSWERS = 5;
const pct = (n: number) => `${Math.round(n)}%`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Plans with at least one extra workspace (Competitor Strength of 1 or more): Pro, Advanced, Agency. */
export function strengthsAllowed(plan: string | null | undefined): boolean {
  if (!plan) return false;
  const max = planExtrasDefault(plan).max_orgs;
  return max === null || max > 1;
}

export const STRENGTHS_UPGRADE_MESSAGE = "What you do better is included on Pro, Advanced and Agency. Talk to us to upgrade.";

export function buildStrengths(input: StrengthsInput): Strength[] {
  const { brandName: b, metrics: m, ranking, readiness, visibility, mentionSources, setup, windowDays } = input;
  const out: Strength[] = [];
  const answers = m.resultsTotal;
  const named = m.mentionedTotal;
  const period = `the last ${windowDays} days`;

  // ── Showing up in AI answers ─────────────────────────────────────────────
  {
    const v = m.visibilityScore ?? 0;
    const status: StrengthStatus = answers === 0 ? "not-checked" : answers >= MIN_ANSWERS && v >= 40 ? "strong" : named > 0 ? "building" : "not-yet";
    out.push({
      id: "visibility",
      group: "Showing up in AI answers",
      status,
      title: "AI assistants mention you",
      stat: answers ? pct(v) : undefined,
      statLabel: answers ? `named in ${named} of ${answers} answers` : undefined,
      meter: answers ? v : undefined,
      meaning: "When people ask AI assistants the questions you track, how often your brand appears in the answer.",
      measure: `Every answer from ${period} is read, and we count the ones that name ${b}.`,
      verdict:
        status === "not-checked" ? "No answers yet, so there is nothing to measure."
        : status === "strong" ? `${b} comes up in ${pct(v)} of answers. That is a strong presence: buyers asking AI are likely to hear about you.`
        : status === "building" ? `${b} comes up in ${pct(v)} of answers. You are on the radar, but most answers still leave you out.`
        : `None of the ${plural(answers, "answer")} named ${b} yet.`,
      tip: status === "strong" ? undefined : "Get listed on the sites AI cites for your prompts (see Sources), and publish clear pages that answer those questions directly.",
    });
  }
  {
    const tested = m.engineBreakdown.filter((e) => e.sampleSize > 0);
    const strong = tested.filter((e) => e.sampleSize >= MIN_ANSWERS && e.visibility >= 50).sort((a, b2) => b2.visibility - a.visibility);
    const some = tested.filter((e) => e.visibility > 0);
    const status: StrengthStatus = tested.length === 0 ? "not-checked" : strong.length ? "strong" : some.length ? "building" : "not-yet";
    out.push({
      id: "engines",
      group: "Showing up in AI answers",
      status,
      title: "AI engines that know you",
      stat: tested.length ? `${strong.length || some.length}/${tested.length}` : undefined,
      statLabel: tested.length ? (strong.length ? "engines name you in half their answers" : "engines have named you") : undefined,
      meter: tested.length ? ((strong.length || some.length) / tested.length) * 100 : undefined,
      meaning: "Each assistant (ChatGPT, Gemini, Claude, Perplexity, Grok) learns from different sources, so a brand can be well known to one and invisible to another.",
      measure: `Your mention rate per engine over ${period}. 50% or more counts as strong.`,
      verdict:
        status === "not-checked" ? "No engine has answered yet."
        : status === "strong" ? `${strong.map((e) => e.label).join(", ")} name ${b} in at least half of their answers.`
        : status === "building" ? `${some.map((e) => e.label).join(", ")} have named ${b}, but not yet in half of their answers.`
        : `None of the ${plural(tested.length, "engine")} checked so far has named ${b}.`,
      tip: status === "strong" ? undefined : "Run checks on all five engines (Quick or Full runs use every engine) to see where you already land.",
      items: tested.map((e) => ({ label: e.label, value: `${pct(e.visibility)} · ${e.mentions} of ${e.sampleSize} answers` })),
    });
  }
  {
    const own = ranking.find((r) => r.kind === "own");
    const others = ranking.filter((r) => r.kind !== "own");
    const status: StrengthStatus = !ranking.length ? "not-checked" : own && own.visibilityPct > 0 && own.rank <= 3 ? "strong" : own && own.visibilityPct > 0 ? "building" : "not-yet";
    out.push({
      id: "ranking",
      group: "Showing up in AI answers",
      status,
      title: "Your place among the brands AI names",
      stat: own && own.visibilityPct > 0 ? `#${own.rank}` : undefined,
      statLabel: own && own.visibilityPct > 0 ? `of ${ranking.length} brands` : undefined,
      meaning: "AI answers usually name several brands. This ranks every brand it named across your prompts by how often it appears.",
      measure: `Brands are ranked by the share of answers that name them over ${period}. Top 3 counts as strong.`,
      verdict:
        status === "not-checked" ? "No brands have been named yet."
        : status === "strong" ? `${b} is the #${own!.rank} most-named brand, ahead of ${plural(ranking.length - own!.rank, "other brand")}.`
        : status === "building" ? `${b} is #${own!.rank} of ${ranking.length}. You are in the conversation, below the leaders.`
        : `AI names ${plural(others.length, "other brand")} for these questions, but not ${b} yet.`,
      tip: status === "strong" ? undefined : "Add the brands you compete with in Competitors, so you can see exactly who AI recommends instead of you.",
      items: others.slice(0, 5).map((r) => ({ label: r.name, value: `named in ${pct(r.visibilityPct)} of answers` })),
    });
  }

  // ── How AI talks about you ───────────────────────────────────────────────
  {
    const status: StrengthStatus = named === 0 ? "not-checked" : (m.positivePct ?? 0) >= 60 ? "strong" : (m.negativePct ?? 0) <= 10 ? "building" : "not-yet";
    out.push({
      id: "sentiment",
      group: "How AI talks about you",
      status,
      title: "AI describes you positively",
      stat: named ? pct(m.positivePct ?? 0) : undefined,
      statLabel: named ? `positive · ${pct(m.negativePct ?? 0)} negative` : undefined,
      meter: named ? (m.positivePct ?? 0) : undefined,
      meaning: "Being mentioned is half of it. This is whether AI recommends you or warns people off.",
      measure: "Each answer that names you is read for tone: positive, neutral or negative. 60% positive or more counts as strong.",
      verdict:
        status === "not-checked" ? `AI has not named ${b} yet, so there is no tone to read.`
        : status === "strong" ? `${pct(m.positivePct ?? 0)} of mentions are positive. AI speaks well of ${b}.`
        : status === "building" ? "Mentions are mostly neutral, with few negatives."
        : `${pct(m.negativePct ?? 0)} of mentions are negative.`,
      tip: status === "strong" ? undefined : "Reviews, case studies and clear proof points on your site and on review sites shape how AI describes you.",
    });
  }
  {
    const status: StrengthStatus = named === 0 || m.avgPosition === null ? "not-checked" : m.avgPosition <= 2 ? "strong" : m.avgPosition <= 4 ? "building" : "not-yet";
    out.push({
      id: "position",
      group: "How AI talks about you",
      status,
      title: "Named early in the answer",
      stat: m.avgPosition !== null && named ? `#${m.avgPosition.toFixed(1)}` : undefined,
      statLabel: m.avgPosition !== null && named ? "average position" : undefined,
      meaning: "Brands named first get read first. Being third in a list of ten is very different from being first.",
      measure: "When AI names several brands, your position in that order, averaged. Position 2 or better counts as strong.",
      verdict:
        status === "not-checked" ? "Appears once AI starts naming you."
        : status === "strong" ? `${b} is usually among the first brands named (position ${m.avgPosition!.toFixed(1)} on average).`
        : `${b} tends to come up at position ${m.avgPosition!.toFixed(1)}, after other brands.`,
      tip: status === "strong" ? undefined : "Pages that answer the exact question in their first lines, and mentions on the top cited sites, move you up the list.",
    });
  }

  // ── Your prompts ─────────────────────────────────────────────────────────
  {
    const measured = m.promptMetrics.filter((p) => p.outOf > 0);
    const owned = measured.filter((p) => p.outOf >= 3 && (p.visibility ?? 0) >= 60).sort((a, b2) => (b2.visibility ?? 0) - (a.visibility ?? 0));
    const any = measured.filter((p) => p.hits > 0).sort((a, b2) => (b2.visibility ?? 0) - (a.visibility ?? 0));
    const status: StrengthStatus = measured.length === 0 ? "not-checked" : owned.length ? "strong" : any.length ? "building" : "not-yet";
    out.push({
      id: "prompts",
      group: "Your prompts",
      status,
      title: "Questions where AI picks you",
      stat: measured.length ? `${(owned.length || any.length)}/${measured.length}` : undefined,
      statLabel: measured.length ? (owned.length ? "prompts you show up for reliably" : "prompts that have named you") : undefined,
      meter: measured.length ? ((owned.length || any.length) / measured.length) * 100 : undefined,
      meaning: "Your tracked prompts are the questions your buyers ask. These are the ones where AI already includes you.",
      measure: "For each prompt, the share of its answers that name you. Showing up in 60% or more (over at least 3 answers) counts as owning it.",
      verdict:
        status === "not-checked" ? "Your prompts have not been answered yet."
        : status === "strong" ? `${b} shows up reliably for ${plural(owned.length, "prompt")}.`
        : status === "building" ? `${b} has come up for ${plural(any.length, "prompt")}, not reliably yet.`
        : `None of the ${plural(measured.length, "prompt")} has named ${b} yet.`,
      tip: status === "strong" ? undefined : "Check each prompt's answers to see which brands and pages AI used, then create or improve the page that should win it.",
      items: (owned.length ? owned : any.length ? any : measured).slice(0, 8).map((p) => ({ label: p.text, value: `${pct(p.visibility ?? 0)} · ${p.hits}/${p.outOf}` })),
    });
  }

  // ── Sources ──────────────────────────────────────────────────────────────
  {
    const status: StrengthStatus = answers === 0 ? "not-checked" : mentionSources.length >= 3 ? "strong" : mentionSources.length ? "building" : "not-yet";
    out.push({
      id: "mention-sources",
      group: "Sources",
      status,
      title: "Sites that bring you into answers",
      stat: answers ? String(mentionSources.length) : undefined,
      statLabel: answers ? "sites cited when AI named you" : undefined,
      meaning: "AI assistants back their answers with sources. These are the sites cited in answers that named you, so they are helping you get recommended.",
      measure: `Only answers from ${period} that named ${b} are counted; we list the sites those answers cited.`,
      verdict:
        status === "not-checked" ? "No answers yet."
        : status === "strong" ? `${plural(mentionSources.length, "site")} are cited when AI recommends ${b}. Keep your presence on them up to date.`
        : status === "building" ? `${plural(mentionSources.length, "site")} so far.`
        : `AI has not named ${b} yet, so no site is bringing you in.`,
      tip: status === "strong" ? undefined : "Open Sources to see which sites AI cites for your prompts and work on getting mentioned there.",
      items: mentionSources.slice(0, 8).map((s) => ({ label: s.domain, value: plural(s.citations, "citation") })),
    });
  }
  {
    const own = m.ownDomainPct ?? 0;
    const status: StrengthStatus = answers === 0 ? "not-checked" : own >= 10 ? "strong" : own > 0 ? "building" : "not-yet";
    out.push({
      id: "own-site",
      group: "Sources",
      status,
      title: "AI cites your own website",
      stat: answers ? pct(own) : undefined,
      statLabel: answers ? "of all cited sources are your pages" : undefined,
      meter: answers ? Math.min(100, own * 5) : undefined,
      meaning: "When AI quotes your own pages, it repeats your own words and facts about you.",
      measure: `Of every source cited in answers over ${period}, the share that are pages on your domain. 10% or more counts as strong.`,
      verdict:
        status === "not-checked" ? "No answers yet."
        : status === "strong" ? `${pct(own)} of the sources AI cites are your own pages.`
        : status === "building" ? `Your pages are cited, but rarely (${pct(own)}).`
        : "AI has not cited your website yet.",
      tip: status === "strong" ? undefined : "Make sure AI crawlers can read your site (run AI readiness) and add pages that directly answer your prompts.",
    });
  }

  // ── Your website (SEO & GEO) ──────────────────────────────────────────────
  if (!readiness || readiness.unreachable || readiness.blocked) {
    out.push({
      id: "readiness",
      group: "Your website (SEO & GEO)",
      status: "not-checked",
      title: "Your site is ready for AI",
      meaning: "Whether AI crawlers can find, read and understand your website: robots.txt, sitemap, llms.txt, page titles and structured data.",
      measure: "The AI readiness check fetches your site and scores 4 areas out of 100.",
      verdict: readiness?.blocked ? "Your site blocked our checker, so nothing could be scored." : readiness?.unreachable ? "We could not reach your site." : "Your site has not been checked yet.",
      tip: "Run the AI readiness check (Growth → AI readiness). It takes about a minute.",
    });
  } else {
    out.push({
      id: "readiness",
      group: "Your website (SEO & GEO)",
      status: readiness.score >= 70 ? "strong" : readiness.score >= 40 ? "building" : "not-yet",
      title: "Your site is ready for AI",
      stat: String(readiness.score),
      statLabel: `out of 100 · ${readiness.grade}`,
      meter: readiness.score,
      meaning: "Whether AI crawlers can find, read and understand your website.",
      measure: "The AI readiness check scores access, discovery, page quality and structured data. 70 or more counts as strong.",
      verdict: readiness.score >= 70 ? "Your site gives AI what it needs to understand you." : "Some basics are missing; see which checks did not pass on the AI readiness page.",
      tip: readiness.score >= 70 ? undefined : "Fix the failing checks on the AI readiness page, starting with access.",
      items: readiness.checks.filter((c) => c.status === "pass").map((c) => ({ label: c.label, value: c.detail })),
    });
    const allowed = readiness.crawlers.filter((c) => c.status === "allowed");
    out.push({
      id: "crawlers",
      group: "Your website (SEO & GEO)",
      status: readiness.crawlers.length && allowed.length === readiness.crawlers.length ? "strong" : allowed.length ? "building" : "not-yet",
      title: "AI crawlers can read your site",
      stat: `${allowed.length}/${readiness.crawlers.length}`,
      statLabel: "AI crawlers allowed",
      meter: readiness.crawlers.length ? (allowed.length / readiness.crawlers.length) * 100 : 0,
      meaning: "Each AI company has a crawler (GPTBot, ClaudeBot, PerplexityBot…). If your robots.txt blocks it, that assistant can't read your pages.",
      measure: "Read from your robots.txt during the AI readiness check.",
      verdict: allowed.length === readiness.crawlers.length ? "Every major AI crawler can read your site." : `${plural(readiness.crawlers.length - allowed.length, "crawler")} blocked or partly blocked.`,
      tip: allowed.length === readiness.crawlers.length ? undefined : "Allow the blocked crawlers in robots.txt unless you block them on purpose.",
      items: readiness.crawlers.map((c) => ({ label: c.label, value: c.status })),
    });
  }

  // ── Momentum (only when there is a previous period to compare) ────────────
  if (visibility.current !== null && visibility.previous !== null) {
    const up = visibility.current - visibility.previous;
    out.push({
      id: "momentum",
      group: "Showing up in AI answers",
      status: up >= 3 ? "strong" : up > 0 ? "building" : "not-yet",
      title: "Your visibility is rising",
      stat: `${up >= 0 ? "+" : ""}${up.toFixed(1)}`,
      statLabel: "points vs the previous period",
      meaning: "Whether AI is naming you more often than before.",
      measure: `Your mention rate over ${period} compared with the ${windowDays} days before.`,
      verdict: up >= 3 ? `Up from ${pct(visibility.previous)} to ${pct(visibility.current)}: your work is paying off.` : up > 0 ? "Slightly up." : `Not up yet (${pct(visibility.previous)} → ${pct(visibility.current)}).`,
      tip: up >= 3 ? undefined : "Keep running checks after each change you make, so you can see what moves the number.",
    });
  }

  // ── Setup you've done well ────────────────────────────────────────────────
  {
    const profileParts = [
      ["Website", setup.hasDomain],
      ["Category", setup.hasCategory],
      ["Description", setup.hasDescription],
      ["Other names (aliases)", setup.aliases > 0],
    ] as const;
    const done = profileParts.filter(([, ok]) => ok).length;
    out.push({
      id: "profile",
      group: "Setup",
      status: done === profileParts.length ? "strong" : done >= 2 ? "building" : "not-yet",
      title: "Your brand profile is complete",
      stat: `${done}/${profileParts.length}`,
      statLabel: "profile details filled in",
      meter: (done / profileParts.length) * 100,
      meaning: "Your website, category, description and other names help us recognise every mention of you correctly.",
      measure: "Read from Brand settings.",
      verdict: done === profileParts.length ? "Everything is filled in, so mentions are matched accurately." : `${plural(profileParts.length - done, "detail")} missing.`,
      tip: done === profileParts.length ? undefined : "Fill in the missing details in Brand settings; aliases catch mentions like abbreviations or old names.",
      items: profileParts.map(([label, ok]) => ({ label, value: ok ? "Done" : "Missing" })),
    });
    out.push({
      id: "coverage",
      group: "Setup",
      status: setup.prompts >= 10 && setup.engines >= 5 ? "strong" : setup.prompts >= 5 && setup.engines >= 2 ? "building" : "not-yet",
      title: "You track enough questions and engines",
      stat: `${setup.prompts} · ${setup.engines}`,
      statLabel: "prompts · engines",
      meaning: "More prompts and engines give a truer picture of how AI sees you.",
      measure: "10 or more prompts on all 5 engines counts as strong.",
      verdict: `${plural(setup.prompts, "prompt")} tracked on ${plural(setup.engines, "engine")}.`,
      tip: setup.prompts >= 10 && setup.engines >= 5 ? undefined : "Add prompts your buyers really ask (Prompts → Add) and switch on every engine on the Engines page.",
    });
    out.push({
      id: "competitors",
      group: "Setup",
      status: setup.competitors >= 3 ? "strong" : setup.competitors > 0 ? "building" : "not-yet",
      title: "You track your competitors",
      stat: String(setup.competitors),
      statLabel: setup.competitors === 1 ? "competitor tracked" : "competitors tracked",
      meaning: "Tracked competitors let you see share of voice and who AI recommends instead of you.",
      measure: "Read from Competitors. 3 or more counts as strong.",
      verdict: setup.competitors ? `${plural(setup.competitors, "competitor")} tracked.` : "No competitors added yet.",
      tip: setup.competitors >= 3 ? undefined : "Add your main competitors on the Competitors page, or promote brands from the Ranking page.",
    });
  }

  return out;
}

export function strengthCounts(list: Strength[]): Record<StrengthStatus, number> {
  const c: Record<StrengthStatus, number> = { strong: 0, building: 0, "not-yet": 0, "not-checked": 0 };
  for (const s of list) c[s.status] += 1;
  return c;
}

/** 0-100: strong areas count fully, "getting there" half; areas with no data are left out. */
export function strengthScore(list: Strength[]): number | null {
  const judged = list.filter((s) => s.status !== "not-checked");
  if (!judged.length) return null;
  const pts = judged.reduce((sum, s) => sum + (s.status === "strong" ? 1 : s.status === "building" ? 0.5 : 0), 0);
  return Math.round((pts / judged.length) * 100);
}
