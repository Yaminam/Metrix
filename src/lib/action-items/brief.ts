// Source-driven fix briefs (Delta 3). Built from stored answers, no AI call: which sites the assistants
// cite in the answers where the competitor appears and the brand does not, and whether the brand's own
// site is cited at all. Every suggestion carries the count it is based on.
import type { FixType } from "./rules";

export type BriefItem = { kind: "source" | "own_site"; fixType: FixType; text: string; domain?: string; count?: number };

export type BriefAnswer = {
  promptId: string;
  brandMentioned: boolean;
  competitorMentioned: boolean;
  sources: { domain: string; type: string | null }[];
};

const MAX_SOURCES = 3;

function sourceText(domain: string, type: string | null, competitor: string | null, count: number, total: number): { text: string; fixType: FixType } {
  const where = competitor ? `${count} of ${total} answers where ${competitor} appears and you don't` : `${count} of ${total} answers that leave you out`;
  switch (type) {
    case "review":
      return { fixType: "get_listed", text: `Get listed and reviewed on ${domain}. It is cited in ${where}.` };
    case "ugc":
      return { fixType: "content", text: `Take part in the discussions on ${domain}. It is cited in ${where}.` };
    case "editorial":
      return { fixType: "content", text: `Pitch ${domain} for coverage or a mention. It is cited in ${where}.` };
    case "reference":
      return { fixType: "content", text: `Make sure ${domain} has accurate information about you. It is cited in ${where}.` };
    default:
      return { fixType: "get_listed", text: `Get mentioned on ${domain}. It is cited in ${where}.` };
  }
}

/** Pure. `promptText` names the prompt used in the own-site suggestion. */
export function buildBrief(answers: BriefAnswer[], competitor: string | null, promptText: (id: string) => string): BriefItem[] {
  if (answers.length === 0) return [];
  const items: BriefItem[] = [];

  const gaps = answers.filter((a) => !a.brandMentioned && (competitor ? a.competitorMentioned : true));
  const counts = new Map<string, { type: string | null; count: number }>();
  for (const a of gaps) {
    for (const d of new Set(a.sources.filter((s) => s.type !== "you").map((s) => s.domain.toLowerCase()))) {
      const type = a.sources.find((s) => s.domain.toLowerCase() === d)?.type ?? null;
      const c = counts.get(d) ?? { type, count: 0 };
      c.count++;
      counts.set(d, c);
    }
  }
  const top = [...counts.entries()].sort((x, y) => y[1].count - x[1].count || x[0].localeCompare(y[0])).slice(0, MAX_SOURCES);
  for (const [domain, { type, count }] of top) {
    const s = sourceText(domain, type, competitor, count, gaps.length);
    items.push({ kind: "source", fixType: s.fixType, text: s.text, domain, count });
  }

  const ownCited = answers.some((a) => a.sources.some((s) => s.type === "you"));
  if (!ownCited) {
    const byPrompt = new Map<string, number>();
    for (const a of gaps) byPrompt.set(a.promptId, (byPrompt.get(a.promptId) ?? 0) + 1);
    const worst = [...byPrompt.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? answers[0].promptId;
    items.push({
      kind: "own_site",
      fixType: "page_change",
      text: `Your site is not cited in any of these ${answers.length} answers. Publish or improve a page that directly answers "${promptText(worst)}".`,
      count: answers.length,
    });
  }
  return items;
}
