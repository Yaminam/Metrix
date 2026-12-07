import type { EngineId } from "@/config/engines";
import type { Citation } from "@/lib/engines/types";

/** What the analysis step learns from ONE stored answer. */
export type SentimentLabel = "positive" | "neutral" | "negative";

export type BrandMention = {
  name: string; // canonical display name
  domain: string | null; // website if known, no scheme or www
  position: number | null; // 1-based order of first appearance among brands listed in the answer
  sentiment: SentimentLabel | null;
  mentions: number; // times named in the answer
  snippet: string | null; // short sentence that describes it (max ~200 chars)
  isOwn: boolean; // matched the customer's own brand (name, alias or domain)
};

export type SourceRow = {
  url: string;
  domain: string; // normalised: lower case, no www
  title: string | null;
  position: number | null; // order in the citation list
  urlType: string | null; // homepage | listicle | article | product_page | profile | category_page | how_to_guide | comparison | other
  domainType: string | null; // corporate | ugc | editorial | reference | institutional | review | you | other
};

export type AnswerAnalysis = {
  /** Existing per-answer signals stored in check_results (unchanged meaning). */
  mentioned: boolean;
  position: number | null;
  sentiment: SentimentLabel | null;
  visibilityScore: number; // 0-100 as today
  entityConfusion: unknown;
  competitorMentions: Record<string, unknown>; // shape unchanged from today's check_results.competitor_mentions
  brands: BrandMention[]; // every brand named, own brand included
  sources: SourceRow[];
  costUsd: number; // cost of the analysis call(s), USD
};

export type AnalyseInput = {
  engineId: EngineId;
  rawText: string;
  citations: Citation[];
  own: { names: string[]; domain: string | null; aliasesDomains?: string[]; paths?: string[] };
  trackedCompetitors: string[];
  related: { name: string; relationship: string }[];
};
