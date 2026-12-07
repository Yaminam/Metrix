// Brand Index scoring, locked 2026-10-19. Pure functions: the monthly runner feeds them the month's answers
// and writes the result to index_scores; the UI only reads what they produced.
//
//   score     share of the month's answers (questions x AIs x runs) that name the brand, 0-100.
//             A brand named twice in one answer counts once. Position in the answer does not matter.
//   rank      brands sorted by score; ties share a rank.
//   change    score points vs the previous published month, only when both months used the same
//             question version (otherwise null, shown as "New").
//   byAi      the same share using only that AI's answers.
//   middle    "middle of the pack" in History: the median score of the month's top 10 brands, so adding
//             or removing small brands from the list does not move it.

export type ScoredAnswer<Ai extends string = string> = { ai: Ai; brandIds: readonly string[] };

export type BrandScore<Ai extends string = string> = {
  brandId: string;
  rank: number;
  score: number;
  byAi: Record<Ai, number>;
};

export const MIDDLE_OF_PACK_TOP_N = 10;

const pct = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10);

/** Score every brand named at least once in the month's answers, best first. */
export function scoreMonth<Ai extends string>(answers: readonly ScoredAnswer<Ai>[], ais: readonly Ai[]): BrandScore<Ai>[] {
  const perAiTotal = new Map<Ai, number>(ais.map((ai) => [ai, 0]));
  const named = new Map<string, { total: number; perAi: Map<Ai, number> }>();

  for (const answer of answers) {
    perAiTotal.set(answer.ai, (perAiTotal.get(answer.ai) ?? 0) + 1);
    for (const brandId of new Set(answer.brandIds)) {
      const entry = named.get(brandId) ?? { total: 0, perAi: new Map<Ai, number>() };
      entry.total += 1;
      entry.perAi.set(answer.ai, (entry.perAi.get(answer.ai) ?? 0) + 1);
      named.set(brandId, entry);
    }
  }

  const scored = [...named].map(([brandId, { total, perAi }]) => ({
    brandId,
    score: pct(total, answers.length),
    byAi: Object.fromEntries(ais.map((ai) => [ai, pct(perAi.get(ai) ?? 0, perAiTotal.get(ai) ?? 0)])) as Record<Ai, number>,
  }));
  scored.sort((a, b) => b.score - a.score || a.brandId.localeCompare(b.brandId));

  let rank = 0;
  return scored.map((s, i) => {
    if (i === 0 || scored[i - 1].score !== s.score) rank = i + 1;
    return { ...s, rank };
  });
}

/** Score points vs last month; null when there is no comparable previous month. */
export function scoreChange(current: number, previous: number | null | undefined, sameQuestions: boolean): number | null {
  if (previous === null || previous === undefined || !sameQuestions) return null;
  return Math.round((current - previous) * 10) / 10;
}

/** Median score of the top brands (scores in any order). */
export function middleOfPack(scores: readonly number[], topN = MIDDLE_OF_PACK_TOP_N): number {
  const top = [...scores].sort((a, b) => b - a).slice(0, topN);
  if (top.length === 0) return 0;
  const mid = Math.floor(top.length / 2);
  const median = top.length % 2 ? top[mid] : (top[mid - 1] + top[mid]) / 2;
  return Math.round(median * 10) / 10;
}
