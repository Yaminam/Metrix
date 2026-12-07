// check_results.competitor_mentions changed shape from `Record<string, boolean>`
// to `Record<string, {mentioned, sentiment}>` (see src/server/engines/extract.ts).
// Rows written before that change still store the old plain-boolean value -
// every reader of this column, in TS as much as in SQL, needs to handle both
// shapes rather than assume the new one, or it silently mis-reads either old
// data (undefined) or new data (always-truthy object) as evidenced by a real
// code-review catch that found exactly both directions of this bug.
type RawCompetitorMentionValue = boolean | { mentioned: boolean; sentiment?: string | null } | null | undefined;

export function isCompetitorMentioned(value: RawCompetitorMentionValue): boolean {
  if (typeof value === "boolean") return value;
  return Boolean(value?.mentioned);
}

export function competitorMentionSentiment(value: RawCompetitorMentionValue): string | null {
  if (typeof value === "boolean") return null;
  return value?.sentiment ?? null;
}
