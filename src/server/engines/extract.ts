import { findFirstMentionIndex } from "@/lib/text-match";
import type { EngineId } from "@/config/engines";
import { callWithFallback, parseJsonLoose, type Provider, type StructuredCaller } from "@/server/analysis/llm";
import type { RawBrand } from "@/lib/analysis/brands";

export type Sentiment = "positive" | "neutral" | "negative";

export type CompetitorMention = { mentioned: boolean; sentiment: Sentiment | null };

export type RelatedEntity = { name: string; relationship: string };

export type EntityConfusion = { name: string; relationship: string; confused: boolean; evidence: string | null };

export type ExtractedSignals = {
  mentioned: boolean;
  position: number | null;
  sentiment: Sentiment | null;
  competitorMentions: Record<string, CompetitorMention>;
  entityConfusion: EntityConfusion[];
  visibilityScore: number;
};

type RawSignals = {
  mentioned: boolean;
  position: number | null;
  sentiment: Sentiment | null;
  competitor_mentions: { name: string; mentioned: boolean; sentiment: Sentiment | null }[];
  entity_confusion?: { name: string; confused: boolean; evidence: string | null }[];
  brands?: RawBrand[];
};

const SYSTEM_INSTRUCTION =
  "You are analyzing a single AI assistant's response for a GEO visibility tracker. You'll be given the response text, the brand being tracked (with any known aliases it may be called), and its known competitors. Record the signals exactly once. 'Mentioned' must be true if the brand's name, any of its listed aliases, or an unambiguous variant of one (different capitalization, punctuation, or a missing/extra possessive like \"Brand's\" vs \"Brands\") appears anywhere in the text - check carefully, including inside lists and side mentions, not just the main recommendation. Do not infer a mention purely from unrelated context (e.g. the category being discussed) when the name itself never actually appears. Also list every brand, company, product or service provider the response names as an option, recommendation or example (the tracked brand and competitors included), in order of first appearance. Do not list AI assistants or search engines (ChatGPT, Gemini, Google, Perplexity...), review or directory sites used as sources (Clutch, G2, Reddit...), or generic words. Give a website only if the response states one.";

function userMessage(rawText: string, brandNames: string[], competitorNames: string[], relatedEntities: RelatedEntity[]) {
  const [primary, ...aliases] = brandNames;
  const brandLine = aliases.length
    ? `Brand to track: ${primary} (also known as: ${aliases.join(", ")})`
    : `Brand to track: ${primary}`;
  const relatedLine = relatedEntities.length
    ? `\nRelated entities the brand is sometimes confused with (not competitors - e.g. a parent company, JV partner, licensor, distributor, or former name): ${relatedEntities.map((e) => `${e.name} (${e.relationship})`).join(", ")}. For each, check whether the response appears to credit that entity for something that is actually the tracked brand's own product, service, or capability - not merely both being mentioned near each other.`
    : "";
  return `${brandLine}
Known competitors: ${competitorNames.length ? competitorNames.join(", ") : "(none tracked)"}${relatedLine}

AI response to analyze:
"""
${rawText}
"""`;
}

// A model that says "not mentioned" when the name is sitting right there in
// the text is the single biggest trust problem a visibility tracker can
// have. This is a deterministic safety net underneath the LLM's judgment -
// it can't catch an oblique mention that never actually names the brand
// (still the LLM's job), but it guarantees a literal mention is never
// silently dropped.
type LiteralMentions = {
  brandMatched: boolean;
  order: { label: string; index: number }[];
  competitorMatched: Record<string, boolean>;
};

const BRAND_LABEL = "__brand__";

function detectLiteralMentions(text: string, brandNames: string[], competitorNames: string[]): LiteralMentions {
  let brandIndex = -1;
  for (const name of brandNames) {
    const idx = findFirstMentionIndex(text, name);
    if (idx !== -1 && (brandIndex === -1 || idx < brandIndex)) brandIndex = idx;
  }

  const competitorMatched: Record<string, boolean> = {};
  const order: { label: string; index: number }[] = [];
  if (brandIndex !== -1) order.push({ label: BRAND_LABEL, index: brandIndex });

  for (const name of competitorNames) {
    const idx = findFirstMentionIndex(text, name);
    competitorMatched[name] = idx !== -1;
    if (idx !== -1) order.push({ label: name, index: idx });
  }

  order.sort((a, b) => a.index - b.index);
  return { brandMatched: brandIndex !== -1, order, competitorMatched };
}

export function computeVisibilityScore(mentioned: boolean, position: number | null, sentiment: Sentiment | null): number {
  if (!mentioned) return 0;
  const positionScore = position ? Math.max(100 - (position - 1) * 25, 10) : 50;
  const sentimentMultiplier = sentiment === "positive" ? 1.0 : sentiment === "negative" ? 0.6 : 0.85;
  return Math.round(positionScore * sentimentMultiplier * 100) / 100;
}

// Merges the LLM's judgment with the deterministic literal-match pass:
// mentioned is true if EITHER says so (the LLM catches oblique mentions that
// never literally name the brand; the literal pass catches literal mentions
// the LLM missed). When the brand does literally appear, position is
// recomputed mechanically from first-appearance order against every other
// tracked name that also literally appears - more reliable than trusting an
// LLM to count - falling back to the LLM's own position only for a
// non-literal mention, where there's no text offset to rank by.
function combineSignals(raw: RawSignals, literal: LiteralMentions, relatedEntities: RelatedEntity[]): ExtractedSignals {
  const mentioned = raw.mentioned || literal.brandMatched;

  const competitorMentions: Record<string, CompetitorMention> = {};
  for (const entry of raw.competitor_mentions ?? []) {
    const isMentioned = entry.mentioned || Boolean(literal.competitorMatched[entry.name]);
    competitorMentions[entry.name] = { mentioned: isMentioned, sentiment: isMentioned ? entry.sentiment : null };
  }
  for (const [name, matched] of Object.entries(literal.competitorMatched)) {
    if (matched && !(name in competitorMentions)) competitorMentions[name] = { mentioned: true, sentiment: null };
  }

  let position = raw.position;
  if (literal.brandMatched) {
    const rank = literal.order.findIndex((o) => o.label === BRAND_LABEL);
    position = rank + 1;
  }
  if (!mentioned) position = null;

  const rawByName = new Map((raw.entity_confusion ?? []).map((e) => [e.name, e]));
  const entityConfusion: EntityConfusion[] = relatedEntities.map((e) => {
    const r = rawByName.get(e.name);
    return { name: e.name, relationship: e.relationship, confused: r?.confused ?? false, evidence: r?.confused ? (r.evidence ?? null) : null };
  });

  return {
    mentioned,
    position,
    sentiment: raw.sentiment,
    competitorMentions,
    entityConfusion,
    visibilityScore: computeVisibilityScore(mentioned, position, raw.sentiment),
  };
}

const SENTIMENT_ANYOF = { anyOf: [{ type: "string", enum: ["positive", "neutral", "negative"] }, { type: "null" }] };

function buildClaudeSchema(relatedEntities: RelatedEntity[]): Record<string, unknown> {
  const properties: Record<string, unknown> = {
    mentioned: { type: "boolean", description: "Whether the brand is explicitly named anywhere in the response." },
    position: {
      type: ["integer", "null"],
      description:
        "1-indexed rank of the brand's first mention among all distinct brand names (tracked brand + competitors) that appear in the response, in the order they first appear. Null if not mentioned.",
    },
    sentiment: {
      // anyOf, not `type: [string, null]` + enum: strict tool schemas reject an
      // enum whose declared type is a union, which failed every extraction.
      ...SENTIMENT_ANYOF,
      description: "Overall sentiment of the response toward the brand where mentioned; null if not mentioned.",
    },
    competitor_mentions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          mentioned: { type: "boolean" },
          sentiment: {
            ...SENTIMENT_ANYOF,
            description: "Sentiment of the response toward this competitor where mentioned; null if not mentioned.",
          },
        },
        required: ["name", "mentioned", "sentiment"],
        additionalProperties: false,
      },
      description: "One entry per competitor name provided, indicating whether each is mentioned in the response and, if so, the sentiment toward it.",
    },
    brands: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "Brand or company name as commonly written, without legal suffixes." },
          website: { type: ["string", "null"], description: "Website or domain if the response states one; otherwise null." },
          mentions: { type: "integer", description: "How many times the response names it." },
          snippet: { type: ["string", "null"], description: "Short sentence (max 200 characters) from the response describing it." },
          sentiment: { ...SENTIMENT_ANYOF, description: "Sentiment of the response toward this brand." },
        },
        required: ["name", "website", "mentions", "snippet", "sentiment"],
        additionalProperties: false,
      },
      description: "Every brand the response names, in order of first appearance, tracked brand and competitors included. At most 25.",
    },
  };
  const required = ["mentioned", "position", "sentiment", "competitor_mentions", "brands"];

  if (relatedEntities.length) {
    properties.entity_confusion = {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          confused: { type: "boolean" },
          evidence: {
            type: ["string", "null"],
            description: "A short quote from the response showing the conflation; null if not confused.",
          },
        },
        required: ["name", "confused", "evidence"],
        additionalProperties: false,
      },
      description:
        "One entry per related entity provided, indicating whether the response conflates it with the tracked brand (e.g. crediting the related entity for the brand's own product/service).",
    };
    required.push("entity_confusion");
  }

  return { type: "object", properties, required, additionalProperties: false };
}

function buildGeminiSchema(relatedEntities: RelatedEntity[]) {
  const sentiment = { type: "STRING", enum: ["positive", "neutral", "negative"], nullable: true };
  const properties: Record<string, unknown> = {
    mentioned: { type: "BOOLEAN", description: "Whether the brand is explicitly named anywhere in the response." },
    position: {
      type: "INTEGER",
      nullable: true,
      description:
        "1-indexed rank of the brand's first mention among all distinct brand names (tracked brand + competitors) that appear in the response, in the order they first appear. Null if not mentioned.",
    },
    sentiment: {
      ...sentiment,
      description: "Overall sentiment of the response toward the brand where mentioned; null if not mentioned.",
    },
    competitor_mentions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          mentioned: { type: "BOOLEAN" },
          sentiment: {
            ...sentiment,
            description: "Sentiment of the response toward this competitor where mentioned; null if not mentioned.",
          },
        },
        required: ["name", "mentioned", "sentiment"],
      },
      description: "One entry per competitor name provided, indicating whether each is mentioned in the response and, if so, the sentiment toward it.",
    },
    brands: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          website: { type: "STRING", nullable: true },
          mentions: { type: "INTEGER" },
          snippet: { type: "STRING", nullable: true },
          sentiment,
        },
        required: ["name", "website", "mentions", "snippet", "sentiment"],
      },
      description: "Every brand the response names, in order of first appearance, tracked brand and competitors included. At most 25.",
    },
  };
  const required = ["mentioned", "position", "sentiment", "competitor_mentions", "brands"];

  if (relatedEntities.length) {
    properties.entity_confusion = {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          confused: { type: "BOOLEAN" },
          evidence: {
            type: "STRING",
            nullable: true,
            description: "A short quote from the response showing the conflation; null if not confused.",
          },
        },
        required: ["name", "confused", "evidence"],
      },
      description:
        "One entry per related entity provided, indicating whether the response conflates it with the tracked brand (e.g. crediting the related entity for the brand's own product/service).",
    };
    required.push("entity_confusion");
  }

  return { type: "OBJECT", properties, required };
}

function asSentiment(v: unknown): Sentiment | null {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  return s === "positive" || s === "neutral" || s === "negative" ? s : null;
}

function asBool(v: unknown): boolean {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") return v.trim().toLowerCase() === "true";
  return false;
}

/** Tolerant parse of whatever the model returned (object, JSON string, fenced JSON) into RawSignals. */
export function parseRawSignals(data: unknown): RawSignals {
  const obj = parseJsonLoose(data);
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error("Model did not return a JSON object");
  const o = obj as Record<string, unknown>;
  const posNum = Number(o.position);
  const arr = (v: unknown): Record<string, unknown>[] =>
    Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === "object") : [];
  return {
    mentioned: asBool(o.mentioned),
    position: Number.isFinite(posNum) && posNum >= 1 ? Math.round(posNum) : null,
    sentiment: asSentiment(o.sentiment),
    competitor_mentions: arr(o.competitor_mentions)
      .filter((c) => typeof c.name === "string")
      .map((c) => ({ name: c.name as string, mentioned: asBool(c.mentioned), sentiment: asSentiment(c.sentiment) })),
    entity_confusion: arr(o.entity_confusion)
      .filter((c) => typeof c.name === "string")
      .map((c) => ({ name: c.name as string, confused: asBool(c.confused), evidence: typeof c.evidence === "string" ? c.evidence : null })),
    brands: arr(o.brands)
      .filter((b) => typeof b.name === "string" && (b.name as string).trim())
      .map((b) => ({
        name: b.name as string,
        website: typeof b.website === "string" && b.website.trim() ? b.website : null,
        mentions: Number.isFinite(Number(b.mentions)) ? Math.max(1, Math.round(Number(b.mentions))) : 1,
        snippet: typeof b.snippet === "string" && b.snippet.trim() ? b.snippet.trim().slice(0, 200) : null,
        sentiment: asSentiment(b.sentiment),
      })),
  };
}

export type AnswerExtraction = {
  signals: ExtractedSignals;
  brands: RawBrand[];
  costUsd: number;
  provider: Provider;
};

/**
 * ONE model call per answer: the existing signals plus every brand named.
 * Provider order comes from ANALYSIS_PRIMARY (default claude) with automatic
 * fallback to the other. `caller` is injectable for tests.
 */
export async function extractAnswerSignals(args: {
  rawText: string;
  brandNames: string[];
  competitorNames: string[];
  relatedEntities?: RelatedEntity[];
  caller?: StructuredCaller;
  primary?: Provider;
}): Promise<AnswerExtraction> {
  const { rawText, brandNames, competitorNames } = args;
  const relatedEntities = args.relatedEntities ?? [];
  const literal = detectLiteralMentions(rawText, brandNames, competitorNames);

  const res = await callWithFallback(
    {
      toolName: "record_check_signals",
      toolDescription: "Record how a specific brand is represented in an AI assistant's response, and every brand the response names.",
      system: SYSTEM_INSTRUCTION,
      user: userMessage(rawText, brandNames, competitorNames, relatedEntities),
      claudeSchema: buildClaudeSchema(relatedEntities),
      geminiSchema: buildGeminiSchema(relatedEntities),
      maxTokens: 4096,
    },
    { caller: args.caller, primary: args.primary },
  );
  const raw = parseRawSignals(res.data);
  return { signals: combineSignals(raw, literal, relatedEntities), brands: raw.brands ?? [], costUsd: res.costUsd, provider: res.provider };
}

/** Legacy entry point (used by the check runner and re-analysis); behaviour for the existing signals is unchanged. */
export async function extractCheckSignals(
  _engineId: EngineId,
  rawText: string,
  brandNames: string[],
  competitorNames: string[],
  relatedEntities: RelatedEntity[] = [],
): Promise<{ signals: ExtractedSignals; costUsd: number }> {
  const { signals, costUsd } = await extractAnswerSignals({ rawText, brandNames, competitorNames, relatedEntities });
  return { signals, costUsd };
}
