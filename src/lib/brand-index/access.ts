import { INDEX_AIS, type IndexAi, type IndexRow, type NicheView } from "./model";

// Who sees what in the Brand Index (decided 2026-10-16):
//   Trial            -> locked: blurred preview with the niche size only
//   Starter          -> basic: own rank and the full ranking
//   Pro and above    -> full: plus results by AI, movers, cited websites and history
export type IndexAccess = "locked" | "basic" | "full";

export function indexAccess(plan: string | null | undefined): IndexAccess {
  if (!plan || plan === "trial") return "locked";
  if (plan === "starter") return "basic";
  return "full";
}

export const INDEX_UPGRADE_MESSAGE = "See your rank with Starter. Pro adds results by AI, cited websites and history.";

const zeroByAi = () => Object.fromEntries(INDEX_AIS.map((ai) => [ai, 0])) as Record<IndexAi, number>;

/** Made-up rows shaped like a ranking, so a locked table still looks like one under the blur. */
function placeholderRows(count: number): IndexRow[] {
  return Array.from({ length: count }, (_, i) => ({ brand: `Brand ${i + 1}`, score: Math.round(90 * 0.82 ** i), change: null, byAi: zeroByAi() }));
}

/**
 * What a plan is allowed to receive. Locked panels are only blurred in the browser, so anything a plan may not
 * see is replaced HERE, on the server, before rendering: the real values never reach the page.
 *   locked: placeholder ranking (only the number of brands is real), no per-AI, sites or history
 *   basic:  the real ranking (brand, score, change), placeholders for the Pro panels
 *   full:   everything
 * Pass the result's `rankedAs` on to the page instead of the real one: a locked plan must not learn its row.
 */
export function redactForAccess(niche: NicheView, rankedAs: string | null, access: IndexAccess): { niche: NicheView; rankedAs: string | null } {
  if (access === "full") return { niche, rankedAs };
  const proPlaceholders = {
    citedSites: [60, 45, 30, 20, 12].map((share, i) => ({ domain: `Website ${i + 1}`, share })),
    history: niche.history.length >= 2 ? niche.history.map((h, i) => ({ month: h.month, leader: 60 + i, middle: 30, you: 15 + i })) : [],
  };
  if (access === "basic") {
    return { niche: { ...niche, ...proPlaceholders, rows: niche.rows.map((r) => ({ ...r, byAi: zeroByAi() })) }, rankedAs };
  }
  return { niche: { ...niche, ...proPlaceholders, rows: placeholderRows(niche.rows.length), history: [] }, rankedAs: null };
}
