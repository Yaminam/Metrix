import "server-only";
import { modelForTier, searchModelForTier } from "@/lib/engines/model-tiers";
import { searchEnabled } from "@/server/engines/search-mode";
import { INDEX_ENGINES } from "./runner";
import { INDEX_AIS, QUESTIONS_PER_NICHE, RUNS_PER_MONTH, STEADY_BELOW_POINTS } from "@/lib/brand-index/model";

// The "How the Brand Index works" note, built from the settings the runner really uses (fast models, the
// WEB_SEARCH_MODE switch), so it can't drift from what was run. Shown on the customer page and meant for the
// public ranking page. If these settings change mid-month, that month's answers mix both: change them between
// months.

// Perplexity's connector always sends its web search tool, whatever WEB_SEARCH_MODE says.
const ALWAYS_SEARCHES = new Set(["perplexity"]);

export function methodologyNotes(niche: { name: string; market: string }, answers: number): string[] {
  const search = searchEnabled();
  const models = INDEX_ENGINES.map((e, i) => `${INDEX_AIS[i]} (${(search ? searchModelForTier(e, "cheap") : modelForTier(e, "cheap")).model})`);
  const searching = INDEX_ENGINES.filter((e) => search || ALWAYS_SEARCHES.has(e)).map((e) => INDEX_AIS[INDEX_ENGINES.indexOf(e)]);
  const notSearching = INDEX_AIS.filter((ai) => !searching.includes(ai));

  return [
    `Every month we ask the same ${QUESTIONS_PER_NICHE} questions a buyer of ${niche.name} in ${niche.market} would ask, ${RUNS_PER_MONTH} times each, to ${models.join(", ")}: ${answers} answers this month. Each assistant is told the buyer is in ${niche.market}.`,
    notSearching.length === 0
      ? "Every assistant searches the web while it answers."
      : `${searching.length ? `${searching.join(" and ")} searches the web while it answers. ` : ""}${notSearching.join(", ")} answer from what they learned in training, without a live web search, so a recent launch or change can take time to show.`,
    "A brand's score is the share of those answers that name it, counted once per answer wherever it appears. Our team reviews every name the assistants mention: products that aren't brands in this industry are left out, and other names for the same brand are merged.",
    "The questions never name a brand. Change is in score points against the previous month, shown only when both months used the same questions.",
    `Answers vary a little from run to run, so a change under ${STEADY_BELOW_POINTS} point shows as steady.`,
    "Nobody can pay for a better rank, and being a Metrix customer doesn't affect it. Plans unlock more detail and tools to improve, never a position.",
  ];
}
