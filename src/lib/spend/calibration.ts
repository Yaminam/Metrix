import { CREDIT_USD, ENGINE_CREDITS_PER_ANSWER } from "@/lib/billing/credits";
import { ENGINE_ORDER, type EngineId } from "@/config/engines";

/**
 * Compares what we ASSUME an answer costs (ENGINE_CREDITS_PER_ANSWER, used for the cost
 * preview and to hold credits) with what answers REALLY cost. Credits are charged from real
 * cost, so drift never costs margin directly; it makes the advertised run counts wrong.
 */
export const DRIFT_FLAG_PCT = 20;
/** Fewer answers than this per engine is too little to judge. */
export const MIN_ANSWERS = 20;

export type EngineCostRow = { engine_id: string; answers: number | string; cost_usd: number | string; credits: number | string };
export type EngineFlag = "ok" | "over" | "under" | "low_sample";

export type EngineCalibration = {
  engine: EngineId;
  answers: number;
  costUsd: number;
  avgCostUsd: number;
  /** Real credits per answer, from measured cost. */
  actualCredits: number;
  estimateCredits: number;
  /** (actual - estimate) / estimate, in percent. Positive means answers cost more than assumed. */
  variancePct: number | null;
  flag: EngineFlag;
};

export type Calibration = {
  engines: EngineCalibration[];
  answers: number;
  costUsd: number;
  credits: number;
  /** Measured USD per credit charged. */
  costPerCredit: number | null;
  costPerCreditDriftPct: number | null;
  /** Actual credits versus what the estimates predicted for the same answer mix. */
  mixVariancePct: number | null;
  costPerCreditFlag: boolean;
  redFlag: boolean;
  /** Percent by which advertised run counts are too high (0 when estimates hold). */
  shrinkPct: number;
  recommendation: string;
};

const num = (v: unknown) => Number(v) || 0;
const round1 = (n: number) => Math.round(n * 10) / 10;
const isEngine = (id: string): id is EngineId => (ENGINE_ORDER as readonly string[]).includes(id);

export function calibrate(rows: EngineCostRow[], opts: { minAnswers?: number } = {}): Calibration {
  const minAnswers = opts.minAnswers ?? MIN_ANSWERS;
  const engines: EngineCalibration[] = [];
  let answers = 0;
  let costUsd = 0;
  let credits = 0;
  let expectedCredits = 0;
  let judgedActual = 0;

  for (const id of ENGINE_ORDER) {
    const row = rows.find((r) => r.engine_id === id);
    if (!row) continue;
    const n = num(row.answers);
    if (n <= 0) continue;
    const cost = num(row.cost_usd);
    const est = ENGINE_CREDITS_PER_ANSWER[id];
    const actual = cost / CREDIT_USD / n;
    const variance = est > 0 ? ((actual - est) / est) * 100 : null;
    const enough = n >= minAnswers;
    let flag: EngineFlag = "low_sample";
    if (enough && variance !== null) flag = variance > DRIFT_FLAG_PCT ? "over" : variance < -DRIFT_FLAG_PCT ? "under" : "ok";
    engines.push({ engine: id, answers: n, costUsd: cost, avgCostUsd: cost / n, actualCredits: actual, estimateCredits: est, variancePct: variance === null ? null : round1(variance), flag });
    answers += n;
    costUsd += cost;
    credits += num(row.credits);
    if (enough) {
      expectedCredits += est * n;
      judgedActual += actual * n;
    }
  }
  // Rows for engines we do not know still count toward totals.
  for (const r of rows) {
    if (isEngine(r.engine_id) || num(r.answers) <= 0) continue;
    answers += num(r.answers);
    costUsd += num(r.cost_usd);
    credits += num(r.credits);
  }

  const costPerCredit = credits > 0 ? costUsd / credits : null;
  const drift = costPerCredit === null ? null : round1(((costPerCredit - CREDIT_USD) / CREDIT_USD) * 100);
  const mixVariance = expectedCredits > 0 ? round1(((judgedActual - expectedCredits) / expectedCredits) * 100) : null;
  const costPerCreditFlag = drift !== null && drift > DRIFT_FLAG_PCT;
  const anyOver = engines.some((e) => e.flag === "over");
  const redFlag = costPerCreditFlag || anyOver || (mixVariance !== null && mixVariance > DRIFT_FLAG_PCT);

  // If answers cost (1 + v) times the estimate, a plan delivers 1 / (1 + v) of the runs it advertises.
  const shrinkPct = mixVariance !== null && mixVariance > DRIFT_FLAG_PCT ? Math.round((mixVariance / (100 + mixVariance)) * 100) : 0;

  let recommendation: string;
  if (answers === 0 || (engines.every((e) => e.flag === "low_sample") && costPerCredit === null)) {
    recommendation = "Not enough answers yet to judge. Check again after a few runs.";
  } else if (shrinkPct > 0) {
    const worst = [...engines].filter((e) => e.flag === "over").sort((a, b) => (b.variancePct ?? 0) - (a.variancePct ?? 0))[0];
    recommendation = `Answers cost about ${mixVariance}% more than estimated${worst ? ` (worst: ${worst.engine}, +${worst.variancePct}%)` : ""}. Advertised run counts are about ${shrinkPct}% too high: shrink allowances by about ${shrinkPct}%, or raise the per-answer estimates in src/lib/billing/credits.ts.`;
  } else if (costPerCreditFlag) {
    recommendation = `Measured cost per credit is ${drift}% above the $${CREDIT_USD.toFixed(2)} assumption. Shrink allowances by about ${Math.round(((drift ?? 0) / (100 + (drift ?? 0))) * 100)}% or raise the price of a credit.`;
  } else if (engines.some((e) => e.flag === "under")) {
    recommendation = "Some engines cost well under the estimate. Margins are safe; you could lower those estimates so previews are tighter.";
  } else {
    recommendation = "Estimates match real cost. No change needed.";
  }

  return { engines, answers, costUsd, credits, costPerCredit, costPerCreditDriftPct: drift, mixVariancePct: mixVariance, costPerCreditFlag, redFlag, shrinkPct, recommendation };
}
