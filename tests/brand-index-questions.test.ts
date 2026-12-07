import { describe, expect, it } from "vitest";
import { questionsNamingBrands } from "@/lib/brand-index/questions";

const brands = [
  { name: "Zoho CRM", aliases: ["Zoho"] },
  { name: "Freshsales", aliases: ["Freshworks"] },
  { name: "NoPaperForms", aliases: ["NPF"] },
];

describe("questionsNamingBrands", () => {
  it("finds a brand by name or other name, any casing", () => {
    expect(
      questionsNamingBrands(["Is zoho better than Freshsales for startups?", "Which CRM do Freshworks users switch to?", "Is npf good for colleges?"], brands),
    ).toEqual([
      { question: "Is zoho better than Freshsales for startups?", brand: "Zoho CRM" },
      { question: "Which CRM do Freshworks users switch to?", brand: "Freshsales" },
      { question: "Is npf good for colleges?", brand: "NoPaperForms" },
    ]);
  });

  it("leaves brand-free questions alone, including words that only contain a name", () => {
    expect(questionsNamingBrands(["What is the best CRM for a small business in India?", "Which CRM has the freshest interface?", "Best CRM for NPFL clubs?"], brands)).toEqual([]);
  });
});
