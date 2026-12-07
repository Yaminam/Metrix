import { findFirstMentionIndex } from "@/lib/text-match";

// Index questions must not name a brand: "Is Zoho better than Freshsales?" puts both in every answer and
// skews the ranking. Matching is the same word-bounded, case-insensitive rule the runner uses.

export type QuestionProblem = { question: string; brand: string };

/** Each question that names a brand on the list (by name or any other name), with the first brand found. */
export function questionsNamingBrands(questions: string[], brands: { name: string; aliases: string[] }[]): QuestionProblem[] {
  const problems: QuestionProblem[] = [];
  for (const question of questions) {
    const hit = brands.find((b) => [b.name, ...b.aliases].some((n) => n.trim() && findFirstMentionIndex(question, n) !== -1));
    if (hit) problems.push({ question, brand: hit.name });
  }
  return problems;
}
