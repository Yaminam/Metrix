import type { EngineId } from "@/config/engines";

/** The answer model a plan runs: fast on Trial/Starter, better on Pro, latest on Advanced and Agency. */
export type ModelTier = "cheap" | "upgraded" | "latest";

export const PLAN_TIER: Record<string, ModelTier> = {
  trial: "cheap",
  starter: "cheap",
  pro: "upgraded",
  advanced: "latest",
  agency: "latest",
};

export function tierForPlan(plan: string): ModelTier {
  return PLAN_TIER[plan] ?? "cheap";
}

/**
 * Plan-based models are switched off for now: every plan RUNS the fast (Starter) models, whatever the
 * pricing page lists for Pro and Advanced. Set PLAN_MODEL_TIERS=on to run each plan's own models.
 */
export function planModelsEnabled(): boolean {
  return (process.env.PLAN_MODEL_TIERS ?? "").trim().toLowerCase() === "on";
}

/**
 * The tier a check really runs on: the plan's tier when plan models are on, otherwise the fast tier.
 * The old per-brand override (project_engines.model_tier) was retired in 0088 and is ignored.
 * tierForPlan stays the plan's advertised tier (pricing, plan cards); use this for anything that runs.
 */
export function effectiveTier(plan: string, override?: ModelTier | null): ModelTier {
  void override;
  return planModelsEnabled() ? tierForPlan(plan) : "cheap";
}

export type ModelInfo ={ model: string; inputPerM: number; outputPerM: number };

// Trial/Starter run the cheap/fast tier per engine (cost control on
// low-revenue plans), Pro a stronger model per engine, Advanced and Agency the
// latest models (chosen Oct 2026 to keep a full Standard run inside the plan's
// credits: GPT-6.1 Sol and Claude Opus 5.5 rather than GPT-6 Astra / Fable 5.1).
// "-latest"-style aliases are preferred over pinned version numbers where a
// provider offers them (numbered models get deprecated fast - gemini-2.0-flash
// already died mid-project). Pricing is approximate published-rate estimates;
// confirm against each provider's current rate card before relying on exact
// margin numbers.
export const ENGINE_MODELS: Record<EngineId, Record<ModelTier, ModelInfo>> = {
  chatgpt: {
    cheap: { model: "gpt-4o-mini", inputPerM: 0.15, outputPerM: 0.6 },
    upgraded: { model: "gpt-4o", inputPerM: 2.5, outputPerM: 10.0 },
    // https://developers.openai.com/api/docs/models (Oct 2026)
    latest: { model: "gpt-6.1-sol", inputPerM: 2.0, outputPerM: 10.0 },
  },
  gemini: {
    cheap: { model: "gemini-flash-lite-latest", inputPerM: 0.1, outputPerM: 0.4 },
    upgraded: { model: "gemini-flash-latest", inputPerM: 0.3, outputPerM: 2.5 },
    // https://ai.google.dev/gemini-api/docs/pricing : $0.75 / $3.75 through Dec 31, 2026, then $1.50 / $7.50.
    latest: { model: "gemini-3.8-flash", inputPerM: 0.75, outputPerM: 3.75 },
  },
  claude: {
    cheap: { model: "claude-haiku-4-5", inputPerM: 1.0, outputPerM: 5.0 },
    upgraded: { model: "claude-sonnet-5", inputPerM: 3.0, outputPerM: 15.0 },
    // https://platform.claude.com/docs/en/models/overview (Oct 2026). Adaptive thinking is always on.
    latest: { model: "claude-opus-5-5", inputPerM: 4.0, outputPerM: 20.0 },
  },
  perplexity: {
    // Agent API model ids (POST /v1/responses). Verified 2026-09-26: perplexity/sonar is $0.25 / $2.50
    // per 1M. sonar-pro is no longer routable, so "upgraded" maps to the same model.
    cheap: { model: "perplexity/sonar", inputPerM: 0.25, outputPerM: 2.5 },
    upgraded: { model: "perplexity/sonar", inputPerM: 0.25, outputPerM: 2.5 },
    latest: { model: "perplexity/sonar", inputPerM: 0.25, outputPerM: 2.5 },
  },
  google_ai_mode: {
    // Priced per request, not per token (GOOGLE_AI_MODE_COST_USD); there is one "model".
    cheap: { model: "google-ai-mode", inputPerM: 0, outputPerM: 0 },
    upgraded: { model: "google-ai-mode", inputPerM: 0, outputPerM: 0 },
    latest: { model: "google-ai-mode", inputPerM: 0, outputPerM: 0 },
  },
  grok: {
    // Legacy (search off). With search on, searchModelForTier uses grok-4.3.
    cheap: { model: "grok-3-mini", inputPerM: 0.3, outputPerM: 0.5 },
    upgraded: { model: "grok-3", inputPerM: 3.0, outputPerM: 15.0 },
    latest: { model: "grok-4.7", inputPerM: 2.0, outputPerM: 6.0 },
  },
};

// Customer-facing model names per tier (pricing, onboarding, engines page, landing).
export const DISPLAY_MODEL_NAMES: Record<EngineId, Record<ModelTier, string>> = {
  chatgpt: { cheap: "GPT-4o mini", upgraded: "GPT-4o", latest: "GPT-6.1 Sol" },
  gemini: { cheap: "Gemini Flash-Lite", upgraded: "Gemini Flash", latest: "Gemini 3.8 Flash" },
  claude: { cheap: "Claude Haiku 4.5", upgraded: "Claude Sonnet 5", latest: "Claude Opus 5.5" },
  perplexity: { cheap: "Perplexity Sonar", upgraded: "Perplexity Sonar", latest: "Perplexity Sonar" },
  google_ai_mode: { cheap: "Google AI Mode", upgraded: "Google AI Mode", latest: "Google AI Mode" },
  grok: { cheap: "Grok 4.3", upgraded: "Grok 4.7", latest: "Grok 4.7" },
};

/** The model name a tier shows. Landing and marketing surfaces default to the top tier. */
export function displayModelName(engineId: EngineId, tier: ModelTier = "latest"): string {
  return DISPLAY_MODEL_NAMES[engineId][tier];
}

export function modelForTier(engineId: EngineId, tier: ModelTier): ModelInfo {
  return ENGINE_MODELS[engineId][tier];
}

// Models used when WEB_SEARCH_MODE=on, only where the ENGINE_MODELS entry
// cannot use the provider's search tool. Verified 2026-09-26:
// - xAI: grok-3-mini / grok-3 are not in the current catalog; server-side web
//   search is documented on grok-4.x. grok-4.3 ($1.25 / $2.50 per 1M, prompts
//   under 200k) is the cheapest, grok-4.7 ($2 / $6) the upgraded one.
//   https://docs.x.ai/docs/models
const SEARCH_MODEL_OVERRIDES: Partial<Record<EngineId, Partial<Record<ModelTier, ModelInfo>>>> = {
  grok: {
    cheap: { model: "grok-4.3", inputPerM: 1.25, outputPerM: 2.5 },
    upgraded: { model: "grok-4.7", inputPerM: 2.0, outputPerM: 6.0 },
    latest: { model: "grok-4.7", inputPerM: 2.0, outputPerM: 6.0 },
  },
};

export function searchModelForTier(engineId: EngineId, tier: ModelTier): ModelInfo {
  return SEARCH_MODEL_OVERRIDES[engineId]?.[tier] ?? ENGINE_MODELS[engineId][tier];
}

// Search / tool fees in USD, verified 2026-09-26.
export const SEARCH_FEES = {
  // https://developers.openai.com/api/docs/pricing : Web search tool $10 per 1k calls
  openaiPerCall: 0.01,
  // https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool : $10 per 1,000 searches
  anthropicPerSearch: 0.01,
  // https://ai.google.dev/gemini-api/docs/pricing : Gemini 3 grounding $14 per 1,000 search queries
  // (5,000 free per month is ignored: we budget the paid rate)
  geminiPerQuery: 0.014,
  // https://docs.x.ai/developers/pricing : web search $5 per 1,000 calls
  xaiPerCall: 0.005,
  // https://docs.perplexity.ai/docs/getting-started/pricing : Agent API web_search $0.0025 per call
  perplexityPerSearch: 0.0025,
} as const;
