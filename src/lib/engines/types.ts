export type { ModelTier } from "./model-tiers";
import type { ModelTier } from "./model-tiers";

export type Citation = { url: string; title?: string; domain?: string };

export type EngineCheckResult = {
  rawText: string;
  citations: Citation[];
  /** Total provider cost for this answer in USD: tokens plus any search/tool fees. Analysis cost is tracked separately. */
  costUsd: number;
  /** Portion of costUsd that is search/tool fees (0 when search was not used). */
  searchCostUsd?: number;
  /** Background searches the engine ran to build the answer ("query fan-out"). */
  searchQueries?: string[];
  webSearchUsed?: boolean;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
};

// The brand's real market - every connector uses this to steer its answer
// toward that country instead of a US/global-default response. See
// ./localize.ts for how it's turned into an actual instruction.
export type CheckLocale = {
  country: string;
  language: string;
  timezone: string;
};

export type EngineConnector = (promptText: string, tier: ModelTier, locale: CheckLocale) => Promise<EngineCheckResult>;

export class EngineConfigError extends Error {}
export class EngineApiError extends Error {
  /**
   * Estimated provider cost of the failed call(s) when the provider likely billed them (timeout, 5xx,
   * dropped connection; see failure-cost.ts), counting every retry. 0 when nothing was likely billed.
   * An estimate, never a reported cost.
   */
  readonly estimatedCostUsd: number;
  constructor(message: string, estimatedCostUsd = 0) {
    super(message);
    this.estimatedCostUsd = Math.max(Number(estimatedCostUsd) || 0, 0);
  }
}
